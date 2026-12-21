package com.holdyngs.agrootechhss.service;

import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.net.URI;
import java.net.URL;
import java.time.Duration;

/**
 * Hands out short-lived download links for the PDFs the worker uploads.
 *
 * The bucket stays private: the worker writes {@code reports/<analysisId>.pdf} and the API
 * signs a time-limited GET when the owner asks for it. Signing itself is a local
 * computation; {@link #exists(String)} is the one call that touches object storage.
 */
@Service
public class ReportStorageService {

    private static final Logger log = LoggerFactory.getLogger(ReportStorageService.class);

    private final S3Presigner presigner;
    private final S3Client client;
    private final String bucket;
    private final Duration ttl;

    public ReportStorageService(@Value("${app.storage.endpoint}") String endpoint,
                                @Value("${app.storage.region}") String region,
                                @Value("${app.storage.bucket}") String bucket,
                                @Value("${app.storage.access-key}") String accessKey,
                                @Value("${app.storage.secret-key}") String secretKey,
                                @Value("${app.storage.url-ttl-minutes}") long ttlMinutes) {
        this.bucket = bucket;
        this.ttl = Duration.ofMinutes(ttlMinutes);

        var credentials = StaticCredentialsProvider.create(
                AwsBasicCredentials.create(accessKey, secretKey));
        // MinIO serves buckets as a path, not a subdomain.
        var pathStyle = software.amazon.awssdk.services.s3.S3Configuration.builder()
                .pathStyleAccessEnabled(true)
                .build();

        this.presigner = S3Presigner.builder()
                .region(Region.of(region))
                .endpointOverride(URI.create(endpoint))
                .serviceConfiguration(pathStyle)
                .credentialsProvider(credentials)
                .build();
        this.client = S3Client.builder()
                .region(Region.of(region))
                .endpointOverride(URI.create(endpoint))
                .serviceConfiguration(pathStyle)
                .credentialsProvider(credentials)
                .build();
    }

    /**
     * Whether the object is really there.
     *
     * Signing never fails, so without this check a dangling {@code report.pdf_url} sends the
     * customer to a URL that answers with S3's raw NoSuchKey XML — a broken download with no
     * explanation. A storage outage is deliberately *not* treated as "missing": we say yes and
     * let the redirect proceed rather than telling someone their report is gone.
     */
    public boolean exists(String key) {
        try {
            client.headObject(b -> b.bucket(bucket).key(key));
            return true;
        } catch (NoSuchKeyException e) {
            log.warn("Report object {} is referenced in the database but absent from bucket {}",
                     key, bucket);
            return false;
        } catch (S3Exception e) {
            if (e.statusCode() == 404) {
                log.warn("Report object {} is missing from bucket {}", key, bucket);
                return false;
            }
            log.error("Could not check report object {}: {}", key, e.getMessage());
            return true;
        } catch (Exception e) {
            log.error("Object storage is unreachable while checking {}: {}", key, e.getMessage());
            return true;
        }
    }

    /** How long a signed download URL stays valid. */
    public Duration ttl() { return ttl; }

    /** A URL the customer's browser can follow directly, valid for {@link #ttl}. */
    public URL downloadUrl(String key, String downloadFilename) {
        GetObjectRequest get = GetObjectRequest.builder()
                .bucket(bucket)
                .key(key)
                // Make the browser save it under a friendly name instead of the UUID key.
                .responseContentDisposition(
                        "attachment; filename=\"" + downloadFilename + "\"")
                .responseContentType("application/pdf")
                .build();

        return presigner.presignGetObject(GetObjectPresignRequest.builder()
                .signatureDuration(ttl)
                .getObjectRequest(get)
                .build()).url();
    }

    @PreDestroy
    void close() {
        presigner.close();
        client.close();
    }
}

package com.holdyngs.agrootechhss;

import com.holdyngs.agrootechhss.domain.Report;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.ReportRepository;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.*;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MinIOContainer;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Report downloads against a real object store.
 *
 * A dangling {@code report.pdf_url} used to redirect the customer to the storage
 * provider's NoSuchKey XML, which reads as "the file will not download". These tests pin
 * both halves: a present object downloads, a missing one gives a clean 404.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ReportDownloadTest extends AbstractIntegrationTest {

    private static final String BUCKET = "holdyngs";

    static final MinIOContainer MINIO = new MinIOContainer("minio/minio:RELEASE.2024-08-29T01-40-52Z");

    static S3Client s3;

    @BeforeAll
    static void startStorage() {
        if (!MINIO.isRunning()) MINIO.start();
        s3 = S3Client.builder()
                .region(Region.US_EAST_1)
                .endpointOverride(URI.create(MINIO.getS3URL()))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(MINIO.getUserName(), MINIO.getPassword())))
                .build();
        s3.createBucket(b -> b.bucket(BUCKET));
    }

    @DynamicPropertySource
    static void storageProperties(DynamicPropertyRegistry registry) {
        if (!MINIO.isRunning()) MINIO.start();
        registry.add("app.storage.endpoint", MINIO::getS3URL);
        registry.add("app.storage.access-key", MINIO::getUserName);
        registry.add("app.storage.secret-key", MINIO::getPassword);
        registry.add("app.storage.bucket", () -> BUCKET);
        registry.add("app.storage.region", () -> "us-east-1");
    }

    @Autowired
    ReportRepository reports;

    @Test
    void aStoredReportDownloadsThroughTheSignedUrl() throws Exception {
        HttpHeaders auth = registerAndAuth();
        String analysisId = createAnalysis(auth);

        byte[] pdf = "%PDF-1.7\nreport body\n%%EOF".getBytes();
        String key = "reports/" + analysisId + ".pdf";
        s3.putObject(b -> b.bucket(BUCKET).key(key), RequestBody.fromBytes(pdf));
        storeReportRow(analysisId, key);

        ResponseEntity<Void> redirect = rest.exchange("/api/analyses/" + analysisId + "/report",
                HttpMethod.GET, new HttpEntity<>(auth), Void.class);
        assertThat(redirect.getStatusCode()).isEqualTo(HttpStatus.FOUND);

        // Follow it exactly as a browser would — no credentials, just the signature.
        java.net.HttpURLConnection conn =
                (java.net.HttpURLConnection) redirect.getHeaders().getLocation().toURL().openConnection();
        assertThat(conn.getResponseCode()).isEqualTo(200);
        assertThat(conn.getInputStream().readAllBytes()).isEqualTo(pdf);
        assertThat(conn.getHeaderField("Content-Disposition")).contains("attachment");
    }

    /** The regression: the row survives but the object doesn't. */
    @Test
    void aDanglingReportReferenceGivesACleanNotFound() {
        HttpHeaders auth = registerAndAuth();
        String analysisId = createAnalysis(auth);
        storeReportRow(analysisId, "reports/mock-report.pdf");   // never uploaded

        ResponseEntity<String> resp = rest.exchange("/api/analyses/" + analysisId + "/report",
                HttpMethod.GET, new HttpEntity<>(auth), String.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(resp.getBody()).contains("no longer available");
    }

    /** ...and a browser lands on the frontend's error page, not the provider's NoSuchKey XML. */
    @Test
    void aDanglingReportReferenceRedirectsABrowserToTheErrorPage() {
        HttpHeaders auth = registerAndAuth();
        auth.set("Sec-Fetch-Mode", "navigate");
        String analysisId = createAnalysis(auth);
        storeReportRow(analysisId, "reports/mock-report.pdf");   // never uploaded

        ResponseEntity<String> resp = rest.exchange("/api/analyses/" + analysisId + "/report?lang=fr",
                HttpMethod.GET, new HttpEntity<>(auth), String.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FOUND);
        assertThat(resp.getHeaders().getLocation()).hasToString(
                "http://localhost:3000/fr/report-unavailable?analysisId=" + analysisId + "&reason=missing");
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private void storeReportRow(String analysisId, String key) {
        Report report = reports.findByAnalysisId(UUID.fromString(analysisId)).orElseGet(Report::new);
        report.setAnalysisId(UUID.fromString(analysisId));
        report.setPdfUrl(key);
        reports.save(report);
    }

    private HttpHeaders registerAndAuth() {
        String email = "dl-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/register",
                new RegisterRequest("Download User", email, "password123", "+22670000050", "fr"),
                AuthResponse.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        markEmailVerified(email);

        HttpHeaders h = new HttpHeaders();
        h.add(HttpHeaders.AUTHORIZATION, "Bearer " + resp.getBody().accessToken());
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    private String createAnalysis(HttpHeaders auth) {
        FarmRequest farmReq = new FarmRequest("Champ", "MAP",
                List.of(new double[]{-1.53, 12.36}, new double[]{-1.52, 12.36},
                        new double[]{-1.52, 12.37}, new double[]{-1.53, 12.37}), 4.2);
        String farmId = rest.exchange("/api/farms", HttpMethod.POST,
                new HttpEntity<>(farmReq, auth), FarmView.class).getBody().id();
        return rest.exchange("/api/analyses", HttpMethod.POST,
                new HttpEntity<>(new CreateAnalysisRequest(farmId, List.of("Maize")), auth),
                AnalysisSummary.class).getBody().id();
    }
}

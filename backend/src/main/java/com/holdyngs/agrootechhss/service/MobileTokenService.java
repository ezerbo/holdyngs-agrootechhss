package com.holdyngs.agrootechhss.service;

import com.holdyngs.agrootechhss.domain.RefreshToken;
import com.holdyngs.agrootechhss.domain.User;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.RefreshTokenRepository;
import com.holdyngs.agrootechhss.repo.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Cookieless sessions for native clients (the mobile app).
 *
 * Credentials are still checked by {@link AuthService}; this only adds a long-lived, rotating
 * refresh token next to the usual 15-minute access JWT. Each refresh consumes the presented
 * token and returns a new one. Presenting a token that was already rotated or revoked means it
 * leaked (or the client raced itself), so the whole login family is revoked.
 */
@Service
public class MobileTokenService {
    private static final Logger log = LoggerFactory.getLogger(MobileTokenService.class);
    private static final SecureRandom RNG = new SecureRandom();

    private final AuthService auth;
    private final JwtService jwt;
    private final UserRepository users;
    private final RefreshTokenRepository tokens;
    private final long accessTtlMin;
    private final long slidingDays;
    private final long maxDays;

    public MobileTokenService(AuthService auth, JwtService jwt, UserRepository users,
                              RefreshTokenRepository tokens,
                              @Value("${app.jwt.access-ttl-min}") long accessTtlMin,
                              @Value("${app.jwt.refresh-ttl-days:30}") long slidingDays,
                              @Value("${app.jwt.refresh-max-days:60}") long maxDays) {
        this.auth = auth; this.jwt = jwt; this.users = users; this.tokens = tokens;
        this.accessTtlMin = accessTtlMin; this.slidingDays = slidingDays; this.maxDays = maxDays;
    }

    @Transactional
    public TokenPairResponse login(LoginRequest req) {
        return startSession(auth.login(req));
    }

    @Transactional
    public TokenPairResponse register(RegisterRequest req) {
        return startSession(auth.register(req));
    }

    /** Reuse detection must commit the revocation even though the call then fails with 401. */
    @Transactional(noRollbackFor = ResponseStatusException.class)
    public TokenPairResponse refresh(String rawToken) {
        RefreshToken t = tokens.findByTokenHash(sha256(rawToken))
                .orElseThrow(MobileTokenService::invalid);
        OffsetDateTime now = OffsetDateTime.now();

        if (t.getUsedAt() != null || t.getRevokedAt() != null) {
            int n = tokens.revokeFamily(t.getFamilyId(), now);
            log.warn("Refresh token reuse for user {} — revoked {} token(s) of family {}",
                     t.getUserId(), n, t.getFamilyId());
            throw invalid();
        }
        if (!t.getExpiresAt().isAfter(now) || !t.getFamilyExpiresAt().isAfter(now)) throw invalid();

        User u = users.findById(t.getUserId()).orElseThrow(MobileTokenService::invalid);
        t.setUsedAt(now);
        tokens.save(t);
        String refresh = issue(u.getId(), t.getFamilyId(), t.getFamilyExpiresAt());
        return new TokenPairResponse(jwt.issueAccessToken(u), refresh, accessTtlMin * 60,
                u.getRole().name(), u.getEmail(), u.getEmailVerifiedAt() != null);
    }

    /** Ends the login session on this device. Silent for unknown tokens. */
    @Transactional
    public void revoke(String rawToken) {
        tokens.findByTokenHash(sha256(rawToken))
                .ifPresent(t -> tokens.revokeFamily(t.getFamilyId(), OffsetDateTime.now()));
    }

    private TokenPairResponse startSession(AuthResponse res) {
        UUID userId = UUID.fromString(jwt.parse(res.accessToken()).getSubject());
        String refresh = issue(userId, UUID.randomUUID(), OffsetDateTime.now().plusDays(maxDays));
        return new TokenPairResponse(res.accessToken(), refresh, accessTtlMin * 60,
                res.role(), res.email(), res.emailVerified());
    }

    private String issue(UUID userId, UUID familyId, OffsetDateTime familyExpiresAt) {
        byte[] raw = new byte[32];
        RNG.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        OffsetDateTime sliding = OffsetDateTime.now().plusDays(slidingDays);
        tokens.save(RefreshToken.builder()
                .userId(userId)
                .familyId(familyId)
                .tokenHash(sha256(token))
                .expiresAt(sliding.isBefore(familyExpiresAt) ? sliding : familyExpiresAt)
                .familyExpiresAt(familyExpiresAt)
                .build());
        return token;
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session expired, please sign in again");
    }

    static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}

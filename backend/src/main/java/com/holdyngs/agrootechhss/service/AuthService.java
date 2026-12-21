package com.holdyngs.agrootechhss.service;

import com.holdyngs.agrootechhss.config.PhoneUtil;
import com.holdyngs.agrootechhss.domain.AuthToken;
import com.holdyngs.agrootechhss.domain.User;
import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.repo.AuthTokenRepository;
import com.holdyngs.agrootechhss.repo.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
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

@Service
public class AuthService {
    private static final SecureRandom RNG = new SecureRandom();
    private static final int VERIFY_TTL_HOURS = 24;
    private static final int RESET_TTL_HOURS = 1;

    private final UserRepository users;
    private final AuthTokenRepository tokens;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final MailService mail;

    public AuthService(UserRepository users, AuthTokenRepository tokens, PasswordEncoder encoder,
                       JwtService jwt, MailService mail) {
        this.users = users; this.tokens = tokens; this.encoder = encoder;
        this.jwt = jwt; this.mail = mail;
    }

    @Transactional
    public AuthResponse register(RegisterRequest r) {
        if (users.existsByEmail(r.email().toLowerCase()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        String phone = PhoneUtil.normalizeAfrican(r.phone());
        User u = new User();
        u.setName(r.name());
        u.setEmail(r.email().toLowerCase());
        u.setPhone(phone);
        u.setPasswordHash(encoder.encode(r.password()));
        if (r.preferredLocale() != null) u.setPreferredLocale(r.preferredLocale());
        users.save(u);

        // The account can log in immediately but cannot launch an analysis until verified.
        mail.sendVerification(u, issue(u, AuthToken.Purpose.EMAIL_VERIFY, VERIFY_TTL_HOURS));
        return new AuthResponse(jwt.issueAccessToken(u), u.getRole().name(), u.getEmail(), false);
    }

    public AuthResponse login(LoginRequest r) {
        User u = users.findByEmail(r.email().toLowerCase())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));
        if (!encoder.matches(r.password(), u.getPasswordHash()))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        return new AuthResponse(jwt.issueAccessToken(u), u.getRole().name(), u.getEmail(),
                u.getEmailVerifiedAt() != null);
    }

    public MeResponse getMe(UUID userId) {
        User u = users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        return toMe(u);
    }

    @Transactional
    public MeResponse updateMe(UUID userId, UpdateMeRequest req) {
        User u = users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        u.setPreferredLocale(req.preferredLocale());
        return toMe(users.save(u));
    }

    private static MeResponse toMe(User u) {
        return new MeResponse(u.getEmail(), u.getRole().name(), u.getEmailVerifiedAt() != null,
                u.getName(), u.getPreferredLocale());
    }

    // ---- email verification ----

    @Transactional
    public MeResponse verifyEmail(String rawToken) {
        AuthToken t = consume(rawToken, AuthToken.Purpose.EMAIL_VERIFY);
        User u = users.findById(t.getUserId()).orElseThrow();
        if (u.getEmailVerifiedAt() == null) {
            u.setEmailVerifiedAt(OffsetDateTime.now());
            users.save(u);
        }
        return toMe(u);
    }

    /** Always succeeds from the caller's point of view — it must not reveal who has an account. */
    @Transactional
    public void resendVerification(String email) {
        users.findByEmail(email.toLowerCase())
                .filter(u -> u.getEmailVerifiedAt() == null)
                .ifPresent(u -> mail.sendVerification(u,
                        issue(u, AuthToken.Purpose.EMAIL_VERIFY, VERIFY_TTL_HOURS)));
    }

    // ---- password reset ----

    /** Same here: a silent no-op for unknown addresses. */
    @Transactional
    public void forgotPassword(String email) {
        users.findByEmail(email.toLowerCase())
                .ifPresent(u -> mail.sendPasswordReset(u,
                        issue(u, AuthToken.Purpose.PASSWORD_RESET, RESET_TTL_HOURS)));
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        AuthToken t = consume(rawToken, AuthToken.Purpose.PASSWORD_RESET);
        User u = users.findById(t.getUserId()).orElseThrow();
        u.setPasswordHash(encoder.encode(newPassword));
        // Receiving the mail proves control of the address.
        if (u.getEmailVerifiedAt() == null) u.setEmailVerifiedAt(OffsetDateTime.now());
        users.save(u);
    }

    // ---- tokens ----

    private String issue(User u, AuthToken.Purpose purpose, int ttlHours) {
        tokens.deleteByUserIdAndPurpose(u.getId(), purpose);   // only the newest link stays valid
        byte[] raw = new byte[32];
        RNG.nextBytes(raw);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);

        AuthToken t = new AuthToken();
        t.setUserId(u.getId());
        t.setTokenHash(sha256(rawToken));
        t.setPurpose(purpose);
        t.setExpiresAt(OffsetDateTime.now().plusHours(ttlHours));
        tokens.save(t);
        return rawToken;
    }

    private AuthToken consume(String rawToken, AuthToken.Purpose purpose) {
        if (rawToken == null || rawToken.isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Missing token");
        AuthToken t = tokens.findByTokenHash(sha256(rawToken))
                .filter(x -> x.getPurpose() == purpose)
                .filter(AuthToken::isUsable)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "This link is invalid or has expired"));
        t.setUsedAt(OffsetDateTime.now());
        tokens.save(t);
        return t;
    }

    static String sha256(String s) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}

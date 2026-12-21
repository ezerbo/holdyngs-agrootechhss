package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.AuthService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/register")
    public AuthResponse register(@Valid @RequestBody RegisterRequest req, HttpServletResponse response) {
        AuthResponse res = auth.register(req);
        setAuthCookies(response, res.accessToken(), res.email());
        return res;
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req, HttpServletResponse response) {
        AuthResponse res = auth.login(req);
        setAuthCookies(response, res.accessToken(), res.email());
        return res;
    }

    @GetMapping("/me")
    public MeResponse me(@AuthenticationPrincipal String userId) {
        if (userId == null)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        return auth.getMe(UUID.fromString(userId));
    }

    @PatchMapping("/me")
    public MeResponse updateMe(@AuthenticationPrincipal String userId,
                               @Valid @RequestBody UpdateMeRequest req) {
        return auth.updateMe(UUID.fromString(userId), req);
    }

    @PostMapping("/logout")
    public void logout(HttpServletResponse response) {
        response.addHeader(HttpHeaders.SET_COOKIE,
                ResponseCookie.from("hss_token", "").httpOnly(true).sameSite("Lax").path("/").maxAge(0).build().toString());
        response.addHeader(HttpHeaders.SET_COOKIE,
                ResponseCookie.from("hss_ui", "").sameSite("Lax").path("/").maxAge(0).build().toString());
    }

    private void setAuthCookies(HttpServletResponse response, String token, String email) {
        response.addHeader(HttpHeaders.SET_COOKIE,
                ResponseCookie.from("hss_token", token)
                        .httpOnly(true).sameSite("Lax").path("/").maxAge(Duration.ofDays(7)).build().toString());
        response.addHeader(HttpHeaders.SET_COOKIE,
                ResponseCookie.from("hss_ui", email)
                        .httpOnly(false).sameSite("Lax").path("/").maxAge(Duration.ofDays(7)).build().toString());
    }

    @PostMapping("/verify-email")
    public MeResponse verifyEmail(@Valid @RequestBody TokenRequest req) {
        return auth.verifyEmail(req.token());
    }

    @PostMapping("/resend-verification")
    public void resendVerification(@Valid @RequestBody EmailRequest req) {
        auth.resendVerification(req.email());
    }

    @PostMapping("/forgot-password")
    public void forgotPassword(@Valid @RequestBody EmailRequest req) {
        auth.forgotPassword(req.email());
    }

    @PostMapping("/reset-password")
    public void resetPassword(@Valid @RequestBody ResetPasswordRequest req) {
        auth.resetPassword(req.token(), req.password());
    }
}

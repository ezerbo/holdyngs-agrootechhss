package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.*;
import com.holdyngs.agrootechhss.service.MobileTokenService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * Cookieless auth for native clients. Unlike {@code /api/auth/login} these endpoints never set
 * {@code hss_token}: a native HTTP stack keeps its own cookie jar, so a cookie would keep the
 * device signed in after the app "logs out". The web cookie flow is unchanged.
 */
@RestController
@RequestMapping("/api/auth")
public class MobileAuthController {
    private final MobileTokenService tokens;

    public MobileAuthController(MobileTokenService tokens) {
        this.tokens = tokens;
    }

    @PostMapping("/token")
    public TokenPairResponse token(@Valid @RequestBody LoginRequest req) {
        return tokens.login(req);
    }

    @PostMapping("/token/register")
    public TokenPairResponse register(@Valid @RequestBody RegisterRequest req) {
        return tokens.register(req);
    }

    @PostMapping("/refresh")
    public TokenPairResponse refresh(@Valid @RequestBody RefreshRequest req) {
        return tokens.refresh(req.refreshToken());
    }

    @PostMapping("/revoke")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@Valid @RequestBody RefreshRequest req) {
        tokens.revoke(req.refreshToken());
    }
}

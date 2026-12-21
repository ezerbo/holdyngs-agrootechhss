package com.holdyngs.agrootechhss.config;

import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
public class SecurityConfig {

    private final JwtAuthFilter jwtFilter;
    private final String corsOrigins;

    public SecurityConfig(JwtAuthFilter jwtFilter,
                          @Value("${app.cors-origins}") String corsOrigins) {
        this.jwtFilter = jwtFilter;
        this.corsOrigins = corsOrigins;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(c -> c.configurationSource(corsSource()))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                // A controller that throws (e.g. 401 on bad credentials) is re-dispatched to
                // /error; without this the anonymous forward is denied and the caller sees 403.
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                // Only the anonymous auth entry points are public; /api/auth/me needs a token
                // (otherwise it is reached with the "anonymousUser" principal instead of a user id).
                .requestMatchers("/api/auth/register", "/api/auth/login", "/api/auth/logout",
                                 "/api/auth/verify-email", "/api/auth/resend-verification",
                                 "/api/auth/forgot-password", "/api/auth/reset-password",
                                 // Cookieless native-client sessions (MobileAuthController).
                                 "/api/auth/token", "/api/auth/token/register",
                                 "/api/auth/refresh", "/api/auth/revoke").permitAll()
                // Crop catalogue for the customer's picker (web and mobile); not sensitive.
                .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/crops").permitAll()
                // Report download: anonymous only so a signed-out browser can be redirected to
                // the login page; the controller itself refuses anyone but the owner.
                .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/analyses/*/report").permitAll()
                .requestMatchers("/api/pricing/current", "/api/webhooks/**",
                                 "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                .requestMatchers("/internal/**").permitAll()   // secured by service-token header (see InternalJobController)
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            // The SPA needs 401 (log in) to be distinguishable from 403 (wrong role).
            .exceptionHandling(e -> e.authenticationEntryPoint(
                new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean public PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }

    private CorsConfigurationSource corsSource() {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOrigins(Arrays.stream(corsOrigins.split(",")).map(String::trim).toList());
        cfg.setAllowedMethods(List.of("GET","POST","PUT","DELETE","PATCH","OPTIONS"));
        cfg.setAllowedHeaders(List.of("*"));
        cfg.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        src.registerCorsConfiguration("/**", cfg);
        return src;
    }
}

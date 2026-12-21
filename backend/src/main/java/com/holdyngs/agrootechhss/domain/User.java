package com.holdyngs.agrootechhss.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "app_user")
public class User {
    @Id
    @GeneratedValue
    private UUID id;

    private String name;

    @Column(unique = true)
    private String email;

    private String phone;

    @ToString.Exclude
    @Column(name = "password_hash")
    private String passwordHash;

    @Builder.Default
    @Column(name = "auth_provider")
    private String authProvider = "LOCAL";

    @Column(name = "email_verified_at")
    private OffsetDateTime emailVerifiedAt;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    private Enums.Role role = Enums.Role.CUSTOMER;

    @Builder.Default
    @Column(name = "preferred_locale")
    private String preferredLocale = "fr";

    @Builder.Default
    @Column(name = "created_at")
    private OffsetDateTime createdAt = OffsetDateTime.now();
}

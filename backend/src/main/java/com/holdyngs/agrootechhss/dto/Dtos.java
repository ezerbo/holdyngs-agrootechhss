package com.holdyngs.agrootechhss.dto;

import jakarta.validation.constraints.*;
import java.util.List;

public final class Dtos {
    // ---- paging ----
    /**
     * One page of a list endpoint. {@code page} is zero-based; {@code totalElements} counts
     * every matching row, not just this page, so the UI can show "My analyses (07)".
     */
    public record PageResponse<T>(List<T> items, int page, int size,
                                  long totalElements, int totalPages) {
        public static <E, T> PageResponse<T> of(org.springframework.data.domain.Page<E> p,
                                                java.util.function.Function<E, T> map) {
            return new PageResponse<>(p.getContent().stream().map(map).toList(),
                    p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages());
        }
    }

    // ---- auth ----
    public record RegisterRequest(
            @NotBlank String name,
            @Email @NotBlank String email,
            @NotBlank @Size(min = 8) String password,
            @NotBlank String phone,
            String preferredLocale) {}
    public record LoginRequest(@Email @NotBlank String email, @NotBlank String password) {}

    public record AuthResponse(String accessToken, String role, String email, boolean emailVerified) {}

    /** {@code name} is the display name shown in the header's user menu. */
    public record MeResponse(String email, String role, boolean emailVerified, String name,
                             String preferredLocale) {}

    /** PATCH /api/auth/me: the header's FR/EN switch; also drives emails and the PDF language. */
    public record UpdateMeRequest(@NotBlank @Pattern(regexp = "fr|en") String preferredLocale) {}

    public record TokenRequest(@NotBlank String token) {}

    public record EmailRequest(@Email @NotBlank String email) {}

    public record ResetPasswordRequest(@NotBlank String token,
                                       @NotBlank @Size(min = 8) String password) {}

    // ---- pricing ----
    public record SetPriceRequest(@Positive int amountFcfa, String note) {}
    public record PriceView(int amountFcfa, String currency, String note, String setBy, String effectiveFrom) {}

    // ---- farms ----
    // ring = ordered [lng, lat] pairs of the outer boundary; areaHa computed client-side while drawing/walking.
    public record FarmRequest(@NotBlank String name, @NotNull String source,
                              @NotNull List<double[]> ring, @Positive double areaHa) {}
    public record FarmView(String id, String name, double areaHa, String source) {}

    // ---- analyses ----
    public record CreateAnalysisRequest(@NotBlank String farmId, List<String> desiredCrops) {}

    public record AnalysisSummary(String id, String farmName, double areaHa, String status,
                                  String requestedAt, String paymentStatus) {}
    public record RecoView(String crop, String category, double score, String verdict,
                           String rationale, int rank, boolean isDesired) {}
    public record AnalysisDetail(String id, String status, String farmName, double areaHa,
                                 String requestedAt, String completedAt,
                                 // The parcel boundary the customer drew, so the UI can render
                                 // the worker's zones against it and never show a zone floating
                                 // outside the field the customer actually selected.
                                 String farmGeojson,
                                 String zonesGeojson, String propertiesJson,
                                 Double modelR2, Double modelRmse,
                                 List<RecoView> recommendations, String reportUrl,
                                 int amountFcfa, String paymentStatus, String orangeTxnRef) {}

    // ---- payments ----
    /** Signed report link for native clients that can't follow the browser redirect. */
    public record ReportUrlResponse(String url, String expiresAt) {}

    public record PaySessionResponse(String paymentUrl, String orangeTxnRef, int amountFcfa) {}
    public record OrangeWebhook(String orangeTxnRef, String status) {} // signed header validated separately

    // ---- worker <-> internal ----
    public record JobView(String id, String analysisId, String payloadJson) {}
    public record RecoIn(String cropName, double score, String verdict, String rationale,
                         int rank, boolean isDesired) {}
    public record JobCallback(@NotBlank String status,
                              String zonesGeojson, String propertiesJson,
                              Double modelR2, Double modelRmse,
                              List<RecoIn> recos, String pdfUrl, String error) {}

    // ---- admin reference data ----
    public record ThresholdView(String id, String element, String unit, double lowMax,
                                double acceptableMax, String direction, Double optimalMin, Double optimalMax) {}
    public record ThresholdUpdate(@NotNull Double lowMax, @NotNull Double acceptableMax,
                                  @NotBlank String direction, Double optimalMin, Double optimalMax) {}
    public record CropView(String id, String name, String category,
                           double phMin, double phMax, String water,
                           Double tempMinC, Double tempMaxC) {}
    public record CropUpsert(@NotBlank String name, @NotBlank String category,
                             @NotNull @DecimalMin("0") @DecimalMax("14") Double phMin,
                             @NotNull @DecimalMin("0") @DecimalMax("14") Double phMax,
                             @NotBlank String water,
                             Double tempMinC, Double tempMaxC) {}
    public record CustomerView(String id, String name, String email, String phone,
                               long analyses, String createdAt) {}
    /** Snapshot the worker pulls before scoring a job. */
    public record ReferenceData(List<ThresholdView> thresholds, List<CropView> crops) {}

    // ---- native (mobile) sessions: cookieless, rotating refresh token ----
    public record RefreshRequest(@NotBlank String refreshToken) {}
    /** {@code expiresIn} is the access token lifetime in seconds. */
    public record TokenPairResponse(String accessToken, String refreshToken, long expiresIn,
                                    String role, String email, boolean emailVerified) {}

    private Dtos() {}
}

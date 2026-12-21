package com.holdyngs.agrootechhss.domain;

public final class Enums {
    public enum Role { CUSTOMER, ADMIN }
    public enum AuthProvider { LOCAL }
    public enum FarmSource { MAP, GPS_WALK }
    public enum AnalysisStatus { AWAITING_PAYMENT, QUEUED, RUNNING, DONE, FAILED }
    public enum JobStatus { QUEUED, RUNNING, DONE, FAILED }
    public enum PaymentStatus { PENDING, PAID, FAILED, REFUNDED }
    public enum PaymentProvider { ORANGE_MONEY }
    public enum Rating { LOW, ACCEPTABLE, GOOD }          // Faible / Passable / Bon
    public enum CropCategory { CEREAL, LEGUME, MARKET_GARDEN, FRUIT }
    public enum WaterNeed { LOW, MODERATE, HIGH }
    public enum CropVerdict { RECOMMENDED, POSSIBLE_WITH_AMENDMENTS, NOT_ADVISED }
    public enum ThresholdDirection { HIGHER, LOWER, RANGE }
    private Enums() {}
}

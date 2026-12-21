# Backend: Spring Boot API

Spring Boot 3.3.4, Java 21, Maven. Package root: `com.holdyngs.agrootechhss`.
It handles auth, farms, analyses, pricing, payments, admin, and the internal job API the worker uses.

## Commands
```bash
mvn spring-boot:run    # API on :8080, Swagger UI at /swagger-ui.html
mvn test               # Testcontainers integration tests (Postgres + PostGIS)
```
- There is no `mvnw`. Use `mvn`.
- Tests need Docker. The Docker API version is pinned in `pom.xml` (surefire `api.version`)
  because Testcontainers otherwise falls back to an API version this Docker daemon rejects.
- When running tests from Claude Code, turn the bash sandbox off. Sandboxed runs intercept
  loopback HTTP and return fake 403s that look like security bugs.

## Layout (`src/main/java/com/holdyngs/agrootechhss/`)
| Package | Contents |
|---|---|
| `web/` | Controllers: `Auth`, `Farm`, `Analysis`, `Pricing`, `Admin`, `Webhook`, `InternalJob`, `InternalReference`, `Crop` (public catalogue), plus `ApiExceptionHandler` |
| `service/` | Business logic: `AuthService`, `AnalysisService`, `FarmService`, `JobService`, `PaymentService`, `PricingService`, `AdminService`, `MailService`, `JwtService`, `ReportStorageService` |
| `domain/` | JPA entities: User, Farm, Analysis, AnalysisJob, AnalysisPrice, Payment, SoilResult, CropReco, Crop, Threshold, Report, AuthToken; `Enums.java` |
| `repo/` | Spring Data repositories |
| `dto/` | All request/response records in `Dtos.java` |
| `payment/` | `PaymentGateway` with `MockPaymentGateway` and `OrangeMoneyPaymentGateway` |
| `config/` | `SecurityConfig`, `JwtAuthFilter`, `GeoUtil`, `PhoneUtil` |

Enforce the following coding conventions for domain classes:
- Use @Data instead of getters/setters annotations.
- Use @Builder, @NoArgsConstructor, and @AllArgsConstructor
- Stack annotations.
- At the class level, put annotations in the following order: @Data, @Builder, @NoArgsConstructor, @AllArgsConstructor, @Entity, @Table. Put any other annotations (e.g., @JsonIgnoreProperties) after @Table.
- Annotations should be stacked on fields as well

## Database
- Migrations live in `src/main/resources/db/migration/` and Flyway reads `classpath:db/migration`,
  so the app finds them from any working directory (IDE, `mvn`, jar).
- `ddl-auto: validate`: entities must match the SQL schema. Change the schema with a new migration.
- PostGIS geometry is handled through hibernate-spatial.

## Config
Everything is in `application.yml` and driven by env vars (see the root `.env.example`): DB, JWT,
CORS, `WORKER_SERVICE_TOKEN`, S3/MinIO, SMTP, `PAYMENT_GATEWAY` (`mock` | `orange`), Orange Money credentials.

## Key behaviour
- **Auth**: JWT. Unauthenticated requests get 401, forbidden ones get 403. Email verification and
  password reset use hashed single-use tokens (`auth_token`). Reset and resend responses never reveal whether an account exists.
- **Internal API** (`/internal/**`) is protected by the `X-Service-Token` header.
  `GET /internal/jobs/next` leases jobs with `FOR UPDATE SKIP LOCKED`, reclaims expired leases, caps at 3 attempts,
  and accepts a RUNNING heartbeat. `GET /internal/reference` serves thresholds and crops to the worker.
- **Payments**: only the webhook marks a payment PAID. When `ORANGE_MONEY_WEBHOOK_SECRET` is set,
  the webhook checks an HMAC-SHA256 `X-Signature` over the raw body. The `orange` gateway refuses to start without its credentials.
- **Reports**: `GET /api/analyses/{id}/report` sends the owner a 302 to a 15-minute presigned S3 URL. Other users get a 404.
  A browser navigation (`Sec-Fetch-Mode: navigate` or `Accept: text/html`) that can't be served is instead redirected to
  `<FRONTEND_BASE_URL>/<fr|en>/report-unavailable?analysisId=&reason=not-found|not-ready|no-report|missing` (signed out: to
  `/<locale>/login?next=`). `GET /api/analyses/{id}/report-url` returns `{url, expiresAt}` for native clients.
- **Lists** return `PageResponse {items, page, size, totalElements, totalPages}` (`?page=` zero-based, `?size=` default 20, max 100,
  fixed sort per endpoint, see `web/Paging`). `/internal/reference` stays unpaged for the worker.
- **Ownership**: `GET /api/analyses/{id}` is scoped to the owner.

## Tests (`src/test/java/...`)
All tests extend `AbstractIntegrationTest` (Testcontainers). The suites are AnalysisFlow, Auth, CropCatalogue, EmailVerification,
FarmAndAnalysis, OrangeMoneyGatewayConfig, Pagination, PaymentAndReport, ReferenceRules, ReportDownload, SeededAccounts, and WebhookSignature.

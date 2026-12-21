# HOLDYNGS AGROOTECHHSS — project overview

Satellite soil-analysis platform for agriculture, launching in Burkina Faso. A farmer outlines
a plot (map or GPS walk), picks the crops they want to grow, pays with Orange Money, and gets
a satellite-based soil analysis with management zones, crop recommendations and a PDF report.

## Brand hierarchy
- **HOLDYNGS AGROOTECHHSS**: parent brand (marketing home, footer, admin).
- **HAGROTECHHS**: the soil-analysis product (customer app).

## Monorepo layout
| Path | What | Details |
|---|---|---|
| `backend/` | Spring Boot 3.3 API, Java 21 | `backend/CLAUDE.md` |
| `worker/` | Python FastAPI worker: satellite pipeline, ML, PDF | `worker/CLAUDE.md` |
| `frontend/` | Next.js 14 app (FR/EN) | `frontend/CLAUDE.md` |
| `backend/src/main/resources/db/migration/` | Flyway SQL migrations (PostgreSQL + PostGIS), the single source of the schema | |
| `docs/` | `HANDOFF.md` (done / still to build), `prototype-holdyngs-ui.html` (UI design reference) | |
| `docker-compose.yml` | Local infra: Postgres/PostGIS, MinIO (S3), MailHog | |

## How the pieces fit
1. Frontend calls the backend REST API (`NEXT_PUBLIC_API_BASE`, default `:8080`). Auth uses an httpOnly JWT cookie.
2. Customer creates a farm (polygon), then an analysis, then starts a payment.
3. Payment is marked PAID **only** by the Orange Money webhook (`POST /api/webhooks/orange-money`). That enqueues an `analysis_job`.
4. The worker polls `GET /internal/jobs/next` (header `X-Service-Token`), runs the pipeline, uploads `reports/<analysisId>.pdf` to S3, and posts the results back.
5. The customer downloads the report through `GET /api/analyses/{id}/report` (302 to a short-lived presigned URL; the bucket stays private).

## Running locally
```bash
cp .env.example .env
docker compose up -d                                   # Postgres :5432, MinIO :9000/:9001, MailHog :1025/:8025
cd backend  && mvn spring-boot:run                     # API :8080, Swagger /swagger-ui.html
cd worker   && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8100
cd frontend && npm install && npm run dev              # :3000
```
Note: there is no `mvnw` in `backend/`, even though the README says `./mvnw`; use `mvn`.

Dev defaults let the whole journey run without external services: `PAYMENT_GATEWAY=mock`
(the `/pay/mock` screen posts the same webhook the aggregator would), and the worker's
`MOCK_MODE=true` (a synthetic satellite scene). Emails go to MailHog.

Seeded accounts (Flyway V4/V5, pre-verified): `admin@holdyngsagrootechhss.com` / `admin1234`,
`customer@holdyngsagrootechhss.com` / `customer1234`. `SeededAccountsTest` depends on them.

## Tests
```bash
cd backend && mvn test     # Testcontainers integration tests (needs Docker)
cd worker  && pytest -q    # pipeline / scoring / report tests, no network
```

## Domain rules (keep these intact)
- Price changes are append-only. A paid analysis keeps the amount it was charged.
- Thresholds have a direction: HIGHER / LOWER / RANGE (pH and moisture are RANGE).
- A phone number is required at signup: E.164, African country codes only.
- An analysis can only be launched from a verified email address.
- Farm area is recomputed server-side with PostGIS. The client's number is never trusted.
- Customers can only see their own analyses. Admins use `/api/admin/...`.

## Still to build (see `docs/HANDOFF.md`)
- Confirm the Orange Money aggregator's field names and signature scheme against a real sandbox.
- Train the soil models (`worker/app/train.py`) so the worker stops using the uncalibrated baseline.
- Exercise the real Copernicus fetch with credentials.
- Show zones as a proper Leaflet overlay on the results screen.

## Conventions
- UI text is bilingual (French first, English). Add strings to both `frontend/messages/fr.json` and `en.json`.
- Schema changes go in a new `backend/src/main/resources/db/migration/V<n>__*.sql`. Never edit an applied migration.
- Secrets live in `.env` (gitignored). `.env.example` documents every variable.

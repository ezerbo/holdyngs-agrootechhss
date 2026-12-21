# HOLDYNGS AGROOTECHHSS

Satellite soil-analysis platform for agriculture (launch: Burkina Faso).
Farmers outline a plot, pay by Orange Money, and receive a satellite-based
soil analysis with crop recommendations and a PDF report.

This repository is a **foundation scaffold** generated from the consolidated
design document. It contains the pieces that are fully specified and
deterministic; the remaining UI screens and integrations are meant to be
completed with Claude Code (see `docs/HANDOFF.md`).

## Monorepo layout

```
db/            PostgreSQL + PostGIS schema (Flyway) and seed data
backend/       Spring Boot 3 API (Java 21) — auth, CRUD, admin, orchestration
worker/        Python FastAPI worker — satellite pipeline, ML, PDF report
frontend/      Next.js app (design reference: prototype-holdyngs-ui.html)
docs/          Handoff notes for Claude Code
docker-compose.yml   Local infra: Postgres/PostGIS + MinIO (S3) + MailHog
```

## Brand hierarchy
- **HOLDYNGS AGROOTECHHSS** — parent brand (marketing home, footer, admin).
- **HAGROTECHHS** — the satellite soil-analysis product (customer app).

## Run locally

1. Copy env: `cp .env.example .env`
2. Start infra: `docker compose up -d`  (Postgres, MinIO, MailHog)
3. Backend: `cd backend && ./mvnw spring-boot:run`  (Flyway applies backend/src/main/resources/db/migration)
4. Worker: `cd worker && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8100`
5. Frontend: `cd frontend && npm install && npm run dev`

### Native prerequisites (worker)

The PDF renderer and the XGBoost soil models need native libraries:

```bash
brew install pango libomp        # macOS
# Debian/Ubuntu: apt install libpango-1.0-0 libpangoft2-1.0-0 libomp-dev
```

Without pango the pipeline still runs and stores results — it just reports the analysis
without a PDF. `pydyf` is pinned to 0.10.0 because WeasyPrint 62.x breaks on 0.11+.

### Payments in dev

`PAYMENT_GATEWAY=mock` (the default) means no Orange Money call is made and no money moves.
"Payer avec Orange Money" sends you to the app's own `/pay/mock` screen, where **Confirmer
le paiement** posts exactly the webhook the real aggregator would — so the analysis is
queued, the worker runs, and the PDF is produced for real.

Set `PAYMENT_GATEWAY=orange` with `ORANGE_MONEY_BASE_URL`, `ORANGE_MONEY_MERCHANT_ID`,
`ORANGE_MONEY_API_KEY` and `ORANGE_MONEY_WEBHOOK_SECRET` to call the live API in
production. The app refuses to start if that mode is selected without its credentials.

You can walk the whole journey locally: register → confirm the emailed link (MailHog on
:8025) → draw a parcel → pick crops → pay on the mock screen → the worker completes the
analysis within ~10s → **Télécharger le rapport PDF** downloads the report from MinIO.

### Seeded accounts

| Role | Email | Password | Lands on |
|---|---|---|---|
| Administrator | `admin@holdyngsagrootechhss.com` | `admin1234` | `/fr/admin` — all analyses, customers, thresholds, pricing |
| Customer | `customer@holdyngsagrootechhss.com` | `customer1234` | `/fr/dashboard` — own analyses, can order a new one |

Both are seeded by Flyway (`V4__fix_admin_password.sql`, `V5__seed_customer.sql`) and both
are pre-verified, so the customer can order an analysis straight away without going through
the email-confirmation step. **Change or remove them before any deployment.**

`SeededAccountsTest` signs in with exactly these credentials, so the table above cannot
silently drift from what the database actually contains.

## Tests

```bash
cd backend && mvn test     # 28 integration tests on Testcontainers (Postgres + PostGIS)
cd worker  && pytest -q    # 20 pipeline / scoring / report tests, no network needed
```

Local services:
- API:        http://localhost:8080  (Swagger UI at /swagger-ui.html)
- Worker:     http://localhost:8100
- Frontend:   http://localhost:3000
- MinIO:      http://localhost:9001  (console; S3 API on 9000)
- MailHog:    http://localhost:8025  (catches all outbound email)

Data is stored in Docker volumes (`pgdata`, `miniodata`). `docker compose down -v`
wipes them — re-run the seed to repopulate reference data.

## End-to-end smoke test (local, MOCK_MODE)

With infra + backend + worker running, the full loop works without satellite data:

```bash
API=http://localhost:8080
# 1) register + capture token
TOKEN=$(curl -s $API/api/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Awa","email":"awa@example.bf","password":"secret12","phone":"+22670000000"}' \
  | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')
# 1b) confirm the address — analyses cannot be launched otherwise.
#     Open http://localhost:8025, click the newest mail and follow its link, or:
VERIFY=$(curl -s 'http://localhost:8025/api/v2/messages?limit=1' \
  | python3 -c "import sys,json,quopri,re;b=quopri.decodestring(json.load(sys.stdin)['items'][0]['Content']['Body']).decode();print(re.search(r'token=(\S+)',b).group(1))")
curl -s -X POST $API/api/auth/verify-email -H 'Content-Type: application/json' \
  -d "{\"token\":\"$VERIFY\"}"
# 2) create a farm (polygon ring = [lng,lat] pairs; area is recomputed by PostGIS)
FARM=$(curl -s $API/api/farms -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Champ","source":"GPS_WALK","areaHa":4.2,
       "ring":[[-1.53,12.36],[-1.52,12.36],[-1.52,12.37],[-1.53,12.37]]}' \
  | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
# 3) create an analysis with desired crops
AN=$(curl -s $API/api/analyses -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"farmId\":\"$FARM\",\"desiredCrops\":[\"Maize\",\"Tomato\",\"Soybean\"]}" \
  | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
# 4) start payment -> get the Orange txn ref
REF=$(curl -s -X POST $API/api/analyses/$AN/pay -H "Authorization: Bearer $TOKEN" \
  | sed -n 's/.*"orangeTxnRef":"\([^"]*\)".*/\1/p')
# 5) simulate the Orange Money webhook -> enqueues the job
curl -s -X POST $API/api/webhooks/orange-money -H 'Content-Type: application/json' \
  -d "{\"orangeTxnRef\":\"$REF\",\"status\":\"PAID\"}"
# 6) the worker (MOCK_MODE) picks up the job and posts results; then:
sleep 12
curl -s $API/api/analyses/$AN -H "Authorization: Bearer $TOKEN"   # -> DONE with soil + crop recos
```

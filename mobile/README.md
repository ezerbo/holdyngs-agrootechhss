# HAGROTECHHS mobile (Android first, iOS next)

The customer app for HAGROTECHHS, by HOLDYNGS AGROOTECHHSS. It covers everything a customer can
do on the web: sign up, outline a plot (tap on the map or walk it with GPS), choose crops, pay
with Orange Money, follow the analysis, read the zones and recommendations, and open the PDF
report. French comes first, with English as the second language. Admin screens are out of scope.

## Stack, and why

| Choice | Why |
|---|---|
| **React Native + Expo SDK 58 (TypeScript)**, expo-router | One codebase for Android now and iOS later. Expo Go runs the app with no native toolchain, so the full flow below was driven on an emulator without the NDK. EAS or `expo run:*` builds the store apps later. TypeScript lets the API types mirror the backend DTOs. |
| **Map: Leaflet 1.9 in a `react-native-webview`**, behind one `FieldMap` component (`src/map/`) | Needs no API key and no paid plan on either platform. It runs in Expo Go, so no dev client or NDK is needed. It uses OSM street tiles plus an Esri World Imagery satellite layer (both configurable). Vertex markers can be dragged. The web app also uses Leaflet. |
| expo-location + expo-keep-awake | GPS walk in the foreground only, with the screen kept awake. The app never asks for background location. |
| expo-secure-store / expo-sqlite | The refresh token lives in the Keystore/Keychain. Drafts and GPS fixes are kept in SQLite so they survive a crash. |
| expo-file-system + expo-sharing | Downloads the PDF, checks that it really is a PDF, and opens it in the system viewer (Android intent, iOS Quick Look) or the share sheet. |

**Why not MapLibre (or react-native-maps) yet.** MapLibre Native is the long-term target: vector
tiles, offline packs and smoother gestures. It needs a dev client, which means a native build.
This machine's Android SDK has no NDK or CMake, so the native build could not run here.
react-native-maps would need a Google Maps key on Android. Every map call goes through
`FieldMap` (`points`, `boundary`, `zones`, `me`, `onTap`, `onMove`, `follow`, `fitKey`), so
replacing the WebView later only touches `src/map/`.

## Layout

```
app.config.ts           Expo config: bundle ids, FR/EN permission strings, no background location
src/app/                expo-router routes (thin: each one renders a screen)
src/screens/            Login, Register, Dashboard, Farms, NewFarm, NewAnalysis, AnalysisDetail, MockCheckout, Account
src/components/         ui.tsx (design system from frontend/tailwind + globals.css), common.tsx, FarmEditor.tsx
src/map/                FieldMap (WebView) + leafletHtml (the page inside it)
src/api/                client.ts (fetch wrapper, framework-free), types.ts, paging.ts, checkout.ts
src/auth/session.ts     token handling: access token in memory, refresh token in SecureStore, single-flight refresh
src/geo/                polygon.ts (area, self-intersection, RDP), gpsWalk.ts (walk reducer + filters), zones.ts
src/lib/                phone (E.164, African codes), crops, payments, report, localStore (SQLite), checkoutNav
src/i18n/               fr.ts (source of keys), en.ts (typed against fr), translate.ts
scripts/integration.ts  end-to-end run against a real backend, using the same client/session code
__tests__/              Jest + React Native Testing Library
```

## Running it

Prerequisites: Node 22, plus the backend, worker, Postgres, MinIO and MailHog from the repo root
README. The dev backend runs on **:8081**, so Metro uses **:8082**.

```bash
cd mobile
npm install
cp .env.example .env              # optional: change EXPO_PUBLIC_API_BASE etc.
adb reverse tcp:9000 tcp:9000     # emulator -> MinIO, needed for the presigned PDF URL (localhost:9000)
npm run android                   # Metro on :8082, opens in Expo Go on the running emulator
```

Configuration (`EXPO_PUBLIC_*`, inlined at bundle time; nothing in it is secret):

| Variable | Default | Notes |
|---|---|---|
| `EXPO_PUBLIC_API_BASE` | Android `http://10.0.2.2:8081`, iOS `http://localhost:8081` | Physical device: `http://<LAN IP>:8081`. The Account screen shows which URL is in use. |
| `EXPO_PUBLIC_TILE_URL` / `_ATTRIBUTION` | OSM | Use your own provider in production (OSM's tile policy rules out heavy use). |
| `EXPO_PUBLIC_SATELLITE_TILE_URL` / `_ATTRIBUTION` | Esri World Imagery | Set it to empty to hide the satellite toggle. |
| `EXPO_PUBLIC_POLL_MS` | 6000 | How often analysis status is polled. |

Cleartext HTTP is turned on in the Android manifest only when the API base is `http://...`
(`expo-build-properties` in `app.config.ts`).

## Tests

```bash
npm test              # Jest + RNTL: API client, paging, session/refresh, geo + GPS walk, phone, screens
npm run typecheck     # tsc --noEmit
npm run doctor        # expo-doctor
API_BASE=http://localhost:8081 npm run integration   # real backend: 17 end-to-end checks
```

The integration script needs `PAYMENT_GATEWAY=mock` with no webhook secret, and the worker in
mock mode. It signs in as the seeded customer by default; override with `EMAIL`/`PASSWORD`. The
downloaded PDF goes to `OUT_DIR` (default `.integration-out/`, which is gitignored).

## Authentication

The web app keeps its httpOnly cookie. The mobile app sends `Authorization: Bearer`, which
`JwtAuthFilter` already accepted. A cookie jar on a phone is fragile, and a 15-minute access
token with no refresh would force users to log in again in the field. So the backend gained a
small cookieless token API (additive; the web flow is unchanged):

| Endpoint | What it does |
|---|---|
| `POST /api/auth/token` | Log in. Returns `{accessToken, refreshToken, expiresIn, role, email, emailVerified}`. No Set-Cookie. |
| `POST /api/auth/token/register` | Sign up and get the same pair. Same validation as `/register`, so the phone must be an African E.164 number. |
| `POST /api/auth/refresh` | Rotates the token. Replaying a used or revoked token revokes the whole token family (reuse detection). |
| `POST /api/auth/revoke` | Revokes the family on sign-out. Returns 204, including for unknown tokens. |

Refresh tokens are 32 random bytes; only their SHA-256 hash is stored (`refresh_token` table,
migration V8). They have a sliding lifetime of `app.jwt.refresh-ttl-days` (`JWT_REFRESH_TTL_DAYS`, 14 in `application.yml`/`.env.example`; set it to 30 for a monthly field cycle) and an
absolute cap of `app.jwt.refresh-max-days` (60). A database trigger revokes every refresh token
of a user whose `password_hash` changes, so a password reset signs out every phone.

On the device:
- The access token is held only in memory.
- The refresh token is kept in SecureStore.
- Every request uses `credentials: 'omit'`.
- A 401 triggers one single-flight refresh and a replay of the request.
- If there is no connection, the refresh token is kept. If the server rejects it, the user is
  sent back to the login screen with a "session expired" notice.

If an older backend answers 404 or a bare 401 on `/token`, the client falls back to `/login`
with the `accessToken` from the body (no refresh).

## Design notes

- **Area is only an estimate on the device.** The app shows "≈ x ha (estimation, recalculée
  par le serveur)". The server recomputes the area with PostGIS and the app displays the
  server's number everywhere after saving. The integration check sends 999 ha and gets 0.48 back.
- **Polygon checks:** at least 3 points, no self-intersection, and at least 10 m² (0.001 ha). Map
  drawing supports undo, reset and dragging a vertex.
- **GPS walk:**
  - Uses `watchPositionAsync` in the foreground and keeps the screen awake.
  - Ignores fixes worse than 15 m or less than 2 m from the previous kept point.
  - Writes every kept fix to SQLite (`walk_fix`), so a crash or app kill offers "Relevé
    précédent restauré".
  - Closes the ring and simplifies it with Douglas-Peucker (1.5 m).
  - Keeps the walker in view on the map.
- **Payment:**
  - "Pay" is disabled until the email is verified, matching the backend rule.
  - The app calls `/pay` once per analysis and stores the session (`pay:<id>`). Coming back
    offers "Reprendre le paiement" rather than a second charge; a new session needs an explicit
    confirmation.
  - Creates and payments are never retried automatically. A ref keeps the created farm and
    analysis ids, so a retry after a network error does not create duplicates.
  - Paying needs a connection, and the payment screen says so.
  - With the mock gateway the app opens its own `/pay/mock` screen, which posts the same
    webhook as the web page. With the real gateway it opens the aggregator URL in an in-app
    browser and then polls the analysis.
  - The app never trusts the redirect: only the webhook marks an analysis PAID.
- **Report:**
  - Uses `GET /api/analyses/{id}/report-url` → `{url, expiresAt}`, so the bearer token is never
    sent to S3.
  - Downloads to the cache folder, checks the `%PDF` header, then opens the file.
  - Falls back to the legacy 302 endpoint on older backends.
- **Lists** use `PageResponse{items,page,size,totalElements,totalPages}` with "load more".
  `normalizePage` also accepts a bare array or a Spring `Page`.
- **Language:** French by default. The choice is saved on the device and sent to the server
  with `PATCH /api/auth/me {preferredLocale}`, which the backend uses for its emails.
- **Errors:** the API error body is `{status,error,message[,code]}`. Screens map status codes to
  translated text, and network failures and timeouts (20 s) have their own messages. A FAILED
  analysis shows a card with its reference.

## Feature parity (web → mobile)

| Web feature (customer) | Mobile | Notes |
|---|---|---|
| Sign up with name, email, password, phone (E.164, African codes only) | ✅ | Country picker (BF first) and the same length rules. The leading 0 is kept for +225/+229 (see open issues). |
| Log in / log out | ✅ | Bearer + refresh token. Logging out revokes the refresh token. |
| Forgot password | ✅ | Sends the reset email from the login screen. The reset link opens the web `/reset-password` page. |
| Reset password page | ↗ web | Opened from the email link in the browser. All mobile sessions are revoked when the password changes. |
| Email verification status, resend | ✅ | Banner with "Renvoyer l'e-mail" and "J'ai confirmé" (re-checks `/me`). |
| Verify-email page (link in the email) | ↗ web | The link opens in the browser. The app picks up the result on "J'ai confirmé" or the next refresh. |
| Dashboard: list of analyses with status | ✅ | Paged, pull to refresh, refreshes when the screen is focused. |
| Farms: list and create | ✅ | Farms tab, plus "Analyser" on each farm. |
| Draw the plot on a map | ✅ | Tap to add a point, drag to move it, undo or clear, satellite or street layer, centred on the device position. |
| GPS walk of the boundary | ✅ (mobile only) | Not on the web. |
| New analysis: plot, crops, payment | ✅ | Same four-step stepper. Crops come from `GET /api/crops`, with a fallback list. |
| Orange Money payment (mock `/pay/mock`) | ✅ | Native mock checkout screen posting the same webhook. |
| Orange Money payment (real aggregator) | ⚠️ ready, untested | Opens `paymentUrl` in the in-app browser, then polls. No real sandbox yet. |
| Status polling and FAILED state | ✅ | Polls while QUEUED/RUNNING, or while a PENDING payment session exists. |
| Results: management zones on a map | ✅ | Zone points over satellite imagery, with legend and area per zone. |
| Results: soil properties per zone and score bars | ✅ | |
| Results: crop recommendations (desired + all) | ✅ | |
| PDF report download | ✅ | Opens in the system PDF viewer. A "report unavailable" state is handled. |
| FR/EN | ✅ | French first, synced to `preferredLocale`. |
| Marketing pages (`/`, `/hagrotechhs`) | ➖ | Not needed in the app. The login screen carries the brand. |
| Admin | ➖ | Out of scope. |

## Offline and drafts

- **Built:** the plot draft (name, mode, points) and the GPS track survive app restarts. Lists
  show translated "offline" and "timeout" errors.
- **Not built:** an outbox that queues a farm or analysis made offline and sends it later.
  `LocalStore` is the place for it. It should carry an `Idempotency-Key`, and the backend does not
  accept one yet. Payment will always need a connection.

## Building a native app (later)

`expo run:android` and EAS builds compile native code. This machine's SDK has platforms,
build-tools and the emulator, but **no NDK, no CMake and no cmdline-tools**. When needed,
install them (several GB):

```bash
# Android Studio > SDK Manager > SDK Tools: NDK (Side by side), CMake, Command-line Tools
# or, once cmdline-tools exist:
sdkmanager "ndk;27.1.12297006" "cmake;3.22.1"
export ANDROID_HOME=~/Library/Android/sdk
npm run run:android
```

Alternatively, `eas build -p android --profile preview` builds in the cloud with no local NDK.

## iOS: open items

- `NSLocationWhenInUseUsageDescription` is set in French and English (`locales/*.json`), and
  `CFBundleDevelopmentRegion` is `fr`. The app never asks for "Always" location.
- The Leaflet WebView needs no Google Maps iOS key. If the map moves to MapLibre, there is still
  no key to set up.
- The simulator reaches the host at `localhost`. A physical iPhone needs the LAN IP, and **HTTPS
  in practice**: ATS blocks plain HTTP unless an exception is added for dev builds.
- The presigned report URL points at `localhost:9000` in dev. A phone can't reach it, so deployed
  environments need a public S3 or MinIO host (`S3_PUBLIC_ENDPOINT` or equivalent).
- Payment return: the aggregator redirects to the web frontend. To bring the user straight back
  to the app, add a `channel=mobile` flag on `/pay` that makes the backend use a
  `hagrotechhs://analyses/<id>` return URL, or a universal link. Then switch to
  `WebBrowser.openAuthSessionAsync`. Universal links need an `apple-app-site-association` file on
  the web domain, and `assetlinks.json` for Android App Links. Polling stays the source of truth.
- File preview uses Quick Look through `File.preview`. Check it on a device.
- Testing on iOS needs a Mac with Xcode for the simulator (Expo Go), or an EAS build for
  TestFlight.

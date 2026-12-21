# Frontend: Next.js app

Next.js 14 (App Router), React 18, TypeScript, Tailwind 3, next-intl (FR/EN), Leaflet / react-leaflet for maps.

## Commands
```bash
npm run dev           # :3000
npm run build:check   # production build into .next-build, so it doesn't break the running dev server's .next
npm run lint
```
Env: `NEXT_PUBLIC_API_BASE` (default `http://localhost:8080`, see `.env.local.example`).

## Layout (`src/`)
- `app/[locale]/`: every route is locale-prefixed (`/fr/...`, `/en/...`). `src/middleware.ts` handles locale routing.
  - Public: home (`page.tsx`), `hagrotechhs` (product page), `login`, `register`, `verify-email`,
    `forgot-password`, `reset-password`, `pay/mock` (dev stand-in for Orange Money checkout).
  - `(app)/`: signed-in area. `dashboard`, `analyses/new`, `analyses/[id]`, and `admin/` (analyses, analysis detail,
    customers, reference data with threshold/crop CRUD, pricing history).
- `components/`: `Navbar` (white public header or dark-green app bar when signed in), `Footer`, `FarmMap` (draw the parcel), `ZoneMap`.
- `lib/api.ts`: typed fetch wrapper (`credentials: 'include'`) grouped by domain (`authApi`, ...). Types are in `lib/types.ts`.
- `lib/auth.ts`: reads the non-httpOnly `hss_ui` cookie only to know whether the user is signed in.
  The JWT itself rides on the httpOnly `hss_token` cookie.
- `i18n/request.ts` loads `messages/{locale}.json` (the repo's `frontend/messages/`).

## Rules
- **No browser storage** (localStorage/sessionStorage) for auth or anything else. Use cookies only.
- **Bilingual**: every user-facing string goes in both `messages/fr.json` and `messages/en.json`. French is primary.
- **Design**: match `docs/prototype-holdyngs-ui.html`. Use the Tailwind theme colours (`foret`, `vert`, `vert-clair`,
  `om`, `fond`, `ligne`) and the component classes in `app/globals.css` (`.btn`, `.btn-vert`, `.btn-om`, `.card`,
  `.pick`, `.chip-*`, `.eyebrow`, `.score-bar`, ...). Buttons are pill-shaped, cards are `rounded-2xl`.
- Auth state starts as `false` on render to avoid SSR hydration mismatches.
- Leaflet is browser-only. Load map components dynamically, without SSR.

# Frontend (Next.js)

The **visual design is fully specified** by the interactive prototype at
`docs/prototype-holdyngs-ui.html` (open it in a browser). It contains every
screen — parent home (HOLDYNGS AGROOTECHHSS), the HAGROTECHHS product landing,
sign-up, dashboard, the new-analysis flow with a 4-step stepper, Orange Money
payment, results, and the admin screens (analyses, detail, reference data,
pricing) — in both French and English.

## Build order (for Claude Code)
1. Scaffold `next dev` + Tailwind + `next-intl` (config started here; messages
   in `messages/{fr,en}.json`).
2. Recreate each prototype screen as a React route/component, pulling copy from
   the message catalogs. Keep the two-brand structure: parent = HOLDYNGS
   AGROOTECHHSS, product = HAGROTECHHS.
3. Wire pages to the Spring API (`NEXT_PUBLIC_API_BASE`): auth, farms, analyses,
   `/api/pricing/current`, admin endpoints.
4. Map drawing + walk-the-field GPS: `react-leaflet` + the browser Geolocation
   API (HTTPS required).
5. Persist the language choice to the user profile (`preferredLocale`).

Do NOT use browser localStorage for app state — use React state / server data.

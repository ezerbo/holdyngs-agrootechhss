import { Platform } from 'react-native';

/**
 * Runtime configuration. Expo inlines `EXPO_PUBLIC_*` variables at bundle time, so set them
 * in `mobile/.env` (gitignored; see `.env.example`) or the shell before `expo start`.
 * Nothing secret belongs here: anything in the bundle is readable by whoever has the app.
 */

// The Android emulator reaches the host machine at 10.0.2.2; the iOS simulator at localhost.
const DEV_API = Platform.OS === 'android' ? 'http://10.0.2.2:8081' : 'http://localhost:8081';

export const config = {
  apiBase: process.env.EXPO_PUBLIC_API_BASE || DEV_API,
  /** Street map tiles. OSM's public servers forbid bulk/offline use: set your own provider in production. */
  streetTiles: process.env.EXPO_PUBLIC_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  streetAttribution: process.env.EXPO_PUBLIC_TILE_ATTRIBUTION || '© OpenStreetMap contributors',
  /** Satellite imagery (farmers recognise their field far better on imagery). Empty disables the toggle. */
  satelliteTiles: process.env.EXPO_PUBLIC_SATELLITE_TILE_URL ??
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  satelliteAttribution: process.env.EXPO_PUBLIC_SATELLITE_ATTRIBUTION || 'Imagery © Esri, Maxar, Earthstar Geographics',
  /** Polling interval for an analysis being processed (the web app uses 6 s). */
  pollMs: Number(process.env.EXPO_PUBLIC_POLL_MS) || 6000,
};

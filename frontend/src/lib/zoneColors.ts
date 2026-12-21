/**
 * Assigns each zone letter a stable colour, shared between the map (ZoneMap.tsx) and its
 * legend (the results pages).
 *
 * Deliberately its own module with no react-leaflet import: react-leaflet touches `window`
 * at module load, so anything statically importing it — even just for a constant — pulls
 * it into the server render and crashes with "window is not defined". ZoneMap itself is
 * safe because pages load it through `next/dynamic(..., { ssr: false })`, but that
 * protection only covers the dynamic default import, not a named import taken from the
 * same file.
 */
export const ZONE_COLORS = ['#1E7A3C', '#F5A623', '#66BB6A', '#FBC02D', '#2E7D32', '#A5D6A7'];

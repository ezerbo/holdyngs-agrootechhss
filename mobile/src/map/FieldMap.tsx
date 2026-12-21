/**
 * The one map component the screens use. Today it is Leaflet in a WebView: no API key, runs in
 * Expo Go, identical on Android and iOS, and the same rendering as the web app. Swapping in a
 * native renderer (e.g. @maplibre/maplibre-react-native, which needs a dev-client build) only
 * means re-implementing this component against the same props.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview';
import { config } from '../config';
import type { LatLng } from '../geo/polygon';
import type { LngLat } from '../geo/zones';
import { colors } from '../theme';
import { leafletHtml } from './leafletHtml';

// react-native-webview 14's WebViewProps (an iOS & Android & Windows intersection) collapses to
// `never` under RN 0.88's types, so give the component the props we actually use.
type WebViewHandle = { injectJavaScript(js: string): void };
const WebView = RNWebView as unknown as React.ComponentType<{
  ref?: React.Ref<WebViewHandle>;
  originWhitelist?: string[];
  source: { html: string; baseUrl?: string };
  onMessage?: (e: WebViewMessageEvent) => void;
  javaScriptEnabled?: boolean;
  domStorageEnabled?: boolean;
  setSupportMultipleWindows?: boolean;
  nestedScrollEnabled?: boolean;
  style?: object;
  testID?: string;
}>;

export type MapMode = 'draw' | 'walk' | 'view';
export type MePosition = LatLng & { accuracy: number | null };

export type FieldMapProps = {
  mode: MapMode;
  points?: LatLng[];
  /** Draw the points as a closed polygon (otherwise a line). */
  closed?: boolean;
  me?: MePosition | null;
  boundary?: LatLng[] | null;
  zones?: { color: string; points: LngLat[] }[];
  /** Change `key` to recentre (e.g. "Locate me"). */
  flyTo?: { lat: number; lng: number; zoom?: number; key: number } | null;
  /** Keep the user's position in view (GPS walk). */
  follow?: boolean;
  /** Change to fit the view to the boundary (or the points). */
  fitKey?: number;
  onTap?: (p: LatLng) => void;
  onMove?: (index: number, p: LatLng) => void;
  height?: number;
  labels: { satellite: string; street: string };
  testID?: string;
};

/** The JSON pushed into the page. Exported for tests. */
export function mapState(p: FieldMapProps, layer: 'street' | 'satellite') {
  return {
    mode: p.mode,
    points: p.points ?? [],
    closed: !!p.closed,
    me: p.me ?? null,
    boundary: p.boundary ?? null,
    zones: p.zones ?? [],
    flyTo: p.flyTo ?? null,
    fitKey: p.fitKey ?? null,
    follow: !!p.follow,
    layer,
  };
}

export function parseMapMessage(data: string):
  | { type: 'ready' } | { type: 'tap'; lat: number; lng: number }
  | { type: 'move'; index: number; lat: number; lng: number } | { type: 'error'; message: string } | null {
  try {
    const m = JSON.parse(data);
    if (m?.type === 'ready') return m;
    if (m?.type === 'tap' && Number.isFinite(m.lat) && Number.isFinite(m.lng)) return m;
    if (m?.type === 'move' && Number.isInteger(m.index) && Number.isFinite(m.lat) && Number.isFinite(m.lng)) return m;
    if (m?.type === 'error') return m;
  } catch { /* ignore foreign messages */ }
  return null;
}

export default function FieldMap(props: FieldMapProps) {
  const ref = useRef<WebViewHandle>(null);
  const ready = useRef(false);
  const hasSatellite = !!config.satelliteTiles;
  // Farmers recognise their own field on imagery far more easily than on a street map.
  const [layer, setLayer] = useState<'street' | 'satellite'>(hasSatellite ? 'satellite' : 'street');

  const html = useMemo(() => leafletHtml({
    street: config.streetTiles, streetAttribution: config.streetAttribution,
    satellite: config.satelliteTiles, satelliteAttribution: config.satelliteAttribution,
  }, hasSatellite ? 'satellite' : 'street'), [hasSatellite]);

  const state = JSON.stringify(mapState(props, layer));

  const push = useCallback(() => {
    if (ready.current) ref.current?.injectJavaScript(`window.__hss && window.__hss.update(${state}); true;`);
  }, [state]);

  useEffect(push, [push]);

  const onMessage = (e: WebViewMessageEvent) => {
    const m = parseMapMessage(e.nativeEvent.data);
    if (!m) return;
    if (m.type === 'ready') { ready.current = true; push(); }
    else if (m.type === 'tap') props.onTap?.({ lat: m.lat, lng: m.lng });
    else if (m.type === 'move') props.onMove?.(m.index, { lat: m.lat, lng: m.lng });
  };

  return (
    <View style={[s.wrap, { height: props.height ?? 320 }]} testID={props.testID}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        // A stable origin gives tile servers a meaningful Referer (OSM's usage policy asks for one).
        source={{ html, baseUrl: 'https://app.hagrotechhs.com/' }}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        nestedScrollEnabled
        style={{ flex: 1, backgroundColor: colors.vertClair }}
      />
      {hasSatellite && (
        <Pressable
          accessibilityRole="button"
          testID="map-layer-toggle"
          onPress={() => setLayer(l => (l === 'satellite' ? 'street' : 'satellite'))}
          style={s.toggle}
        >
          <Text style={s.toggleText}>{layer === 'satellite' ? props.labels.street : props.labels.satellite}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.ligne, backgroundColor: colors.vertClair },
  toggle: { position: 'absolute', right: 10, top: 10, backgroundColor: colors.white, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: colors.ligne },
  toggleText: { fontWeight: '700', color: colors.foret, fontSize: 13 },
});

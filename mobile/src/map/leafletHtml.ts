/**
 * The page rendered inside the WebView. Leaflet draws; React Native owns all state and
 * pushes it in with `window.__hss.update(state)`. Leaflet reports taps and vertex drags back
 * with `ReactNativeWebView.postMessage`.
 */
export type MapTiles = { street: string; streetAttribution: string; satellite: string; satelliteAttribution: string };

export function leafletHtml(tiles: MapTiles, initialLayer: 'street' | 'satellite'): string {
  const cfg = JSON.stringify({ tiles, initialLayer });
  return `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; background: #E8F3EA; }
  .v { background: #14532D; color: #fff; border: 2px solid #fff; border-radius: 50%; width: 26px; height: 26px;
       display: flex; align-items: center; justify-content: center; font: 700 12px system-ui; box-shadow: 0 1px 4px rgba(0,0,0,.4); }
  .v.walk { width: 12px; height: 12px; font-size: 0; background: #1E7A3C; }
  #err { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; font: 14px system-ui; color: #5B6672; padding: 16px; text-align: center; }
</style>
</head><body>
<div id="map"></div><div id="err">Map unavailable (no connection?)</div>
<script>
(function () {
  var RN = window.ReactNativeWebView;
  function post(m) { if (RN) RN.postMessage(JSON.stringify(m)); }
  if (!window.L) { document.getElementById('err').style.display = 'flex'; post({ type: 'error', message: 'leaflet' }); return; }
  var CFG = ${cfg};
  var map = L.map('map', { zoomControl: true, preferCanvas: true }).setView([12.3, -1.5], 6);
  var layers = {
    street: L.tileLayer(CFG.tiles.street, { maxZoom: 19, attribution: CFG.tiles.streetAttribution }),
    satellite: CFG.tiles.satellite ? L.tileLayer(CFG.tiles.satellite, { maxZoom: 19, attribution: CFG.tiles.satelliteAttribution }) : null
  };
  var current = null;
  function setLayer(name) {
    var next = layers[name] || layers.street;
    if (current === next) return;
    if (current) map.removeLayer(current);
    next.addTo(map); current = next;
  }
  setLayer(CFG.initialLayer);

  var overlay = L.layerGroup().addTo(map);
  var state = { mode: 'view' };
  var lastFit = null, lastFly = null;

  map.on('click', function (e) {
    if (state.mode === 'draw') post({ type: 'tap', lat: e.latlng.lat, lng: e.latlng.lng });
  });

  function ll(p) { return [p.lat, p.lng]; }

  function render() {
    overlay.clearLayers();
    var s = state;
    if (s.boundary && s.boundary.length > 2) {
      L.polygon(s.boundary.map(ll), { color: '#14532D', weight: 2.5, dashArray: '6 4', fill: false, interactive: false }).addTo(overlay);
    }
    (s.zones || []).forEach(function (z) {
      z.points.forEach(function (p) {
        L.circleMarker([p[1], p[0]], { radius: 4, color: z.color, fillColor: z.color, fillOpacity: 0.75, weight: 0, interactive: false }).addTo(overlay);
      });
    });
    var pts = s.points || [];
    if (pts.length > 1) {
      if (s.closed && pts.length > 2) {
        L.polygon(pts.map(ll), { color: '#14532D', fillColor: '#1E7A3C', fillOpacity: 0.25, weight: 2, interactive: false }).addTo(overlay);
      } else {
        L.polyline(pts.map(ll), { color: '#14532D', weight: 3, dashArray: s.mode === 'walk' ? '4 4' : null, interactive: false }).addTo(overlay);
      }
    }
    var walk = s.mode === 'walk';
    pts.forEach(function (p, i) {
      if (walk && i !== 0 && i !== pts.length - 1) return; // a walk shows only its ends
      var m = L.marker(ll(p), {
        draggable: s.mode === 'draw',
        icon: L.divIcon({ className: '', html: '<div class="v' + (walk ? ' walk' : '') + '">' + (i + 1) + '</div>', iconSize: walk ? [12, 12] : [26, 26], iconAnchor: walk ? [6, 6] : [13, 13] })
      }).addTo(overlay);
      if (s.mode === 'draw') {
        m.on('dragend', function (e) { var q = e.target.getLatLng(); post({ type: 'move', index: i, lat: q.lat, lng: q.lng }); });
      }
    });
    if (s.me) {
      L.circle([s.me.lat, s.me.lng], { radius: Math.max(s.me.accuracy || 5, 5), color: '#1D4ED8', fillColor: '#3B82F6', fillOpacity: 0.15, weight: 1, interactive: false }).addTo(overlay);
      L.circleMarker([s.me.lat, s.me.lng], { radius: 7, color: '#fff', fillColor: '#1D4ED8', fillOpacity: 1, weight: 3, interactive: false }).addTo(overlay);
    }
    // GPS walk: keep the walker in view without fighting the user's own pan/zoom too much.
    if (s.follow && s.me) {
      var here = L.latLng(s.me.lat, s.me.lng);
      if (!map.getBounds().pad(-0.2).contains(here)) map.setView(here, Math.max(map.getZoom(), 17));
    }
    if (s.fitKey != null && s.fitKey !== lastFit) {
      lastFit = s.fitKey;
      var all = (s.boundary && s.boundary.length ? s.boundary : pts).map(ll);
      if (all.length > 1) map.fitBounds(all, { padding: [24, 24], maxZoom: 18 });
    }
    if (s.flyTo && s.flyTo.key !== lastFly) {
      lastFly = s.flyTo.key;
      map.setView([s.flyTo.lat, s.flyTo.lng], s.flyTo.zoom || 17);
    }
    if (s.layer) setLayer(s.layer);
  }

  window.__hss = { update: function (s) { state = s || { mode: 'view' }; render(); } };
  post({ type: 'ready' });
})();
</script>
</body></html>`;
}

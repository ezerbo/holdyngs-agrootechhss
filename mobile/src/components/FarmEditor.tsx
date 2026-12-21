import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { FarmSource } from '../api/types';
import { useApp } from '../AppContext';
import { initialWalk, walkOutline, walkReducer, walkStats, type Fix, type WalkAction, type WalkState } from '../geo/gpsWalk';
import { checkPolygon, type LatLng, type PolygonCheck } from '../geo/polygon';
import { useLocation } from '../hooks/useLocation';
import { formatNumber } from '../i18n/translate';
import FieldMap from '../map/FieldMap';
import { colors } from '../theme';
import { Banner, Button, Field, Muted, Pick, Row } from './ui';

export type FarmDraft = { name: string; source: FarmSource; points: LatLng[]; check: PolygonCheck };

type Saved = { name: string; mode: 'map' | 'gps'; points: LatLng[] };

/**
 * Outline a parcel: tap the corners on the map (drag to adjust), or walk the boundary with
 * GPS. Work in progress is kept on the device, so leaving the screen or a crash loses nothing.
 */
export default function FarmEditor({ onChange, draftKey = 'farm', mapHeight = 340 }: {
  onChange: (d: FarmDraft) => void; draftKey?: string; mapHeight?: number;
}) {
  const { t, locale, services } = useApp();
  const { local } = services;
  const loc = useLocation();
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'map' | 'gps'>('map');
  const [points, setPoints] = useState<LatLng[]>([]);
  const [walk, dispatch] = useReducer((s: WalkState, a: WalkAction) => walkReducer(s, a), initialWalk);
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number; zoom: number; key: number } | null>(null);
  const [restoredN, setRestoredN] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const walkId = `walk:${draftKey}`;
  const trackLen = useRef(0);

  // Restore the draft and any interrupted walk.
  useEffect(() => {
    (async () => {
      const saved = await local.getDraft<Saved>(`draft:${draftKey}`).catch(() => null);
      if (saved) { setName(saved.name); setMode(saved.mode); setPoints(saved.points ?? []); }
      const fixes = await local.loadFixes(walkId).catch(() => [] as Fix[]);
      if (fixes.length) {
        dispatch({ type: 'restore', track: fixes.map(f => ({ lat: f.lat, lng: f.lng })) });
        trackLen.current = fixes.length;
        setRestoredN(fixes.length);
      }
      setLoaded(true);
    })();
  }, [local, draftKey, walkId]);

  // Centre on the farmer once, unless they already have points.
  useEffect(() => {
    (async () => {
      const fix = await loc.locate();
      if (fix) setFlyTo(f => f ?? { lat: fix.lat, lng: fix.lng, zoom: 17, key: 1 });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist each accepted walk point immediately.
  useEffect(() => {
    if (walk.track.length > trackLen.current && walk.last) {
      const p = walk.track[walk.track.length - 1];
      void local.appendFix(walkId, { ...p, accuracy: walk.last.accuracy, timestamp: walk.last.timestamp });
    }
    trackLen.current = walk.track.length;
  }, [walk.track, walk.last, local, walkId]);

  useEffect(() => {
    if (loaded) void local.setDraft(`draft:${draftKey}`, { name, mode, points } satisfies Saved);
  }, [loaded, name, mode, points, local, draftKey]);

  // Keep the screen on while walking; stop GPS when not walking.
  useEffect(() => {
    if (walk.status === 'walking') {
      void activateKeepAwakeAsync('gps-walk');
      void loc.watch(fix => dispatch({ type: 'fix', fix }));
      return () => { loc.stopWatch(); void deactivateKeepAwake('gps-walk'); };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk.status]);

  const outline = useMemo(() => (mode === 'map' ? points : walkOutline(walk)), [mode, points, walk]);
  const check = useMemo(() => checkPolygon(outline), [outline]);
  const walkDone = walk.status === 'done';

  useEffect(() => {
    const usable = mode === 'map' || walkDone;
    onChange({
      name: name.trim(),
      source: mode === 'map' ? 'MAP' : 'GPS_WALK',
      points: outline,
      check: usable ? check : { ok: false, reason: 'tooFewPoints' },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, mode, outline, check, walkDone]);

  const onTap = useCallback((p: LatLng) => setPoints(prev => [...prev, p]), []);
  const onMove = useCallback((i: number, p: LatLng) =>
    setPoints(prev => prev.map((q, j) => (j === i ? p : q))), []);

  const resetWalk = () => {
    dispatch({ type: 'reset' });
    void local.clearFixes(walkId);
    setRestoredN(0);
  };

  const locateHint = {
    idle: '',
    locating: t('map.locating'),
    located: loc.position ? t('map.here', { m: Math.round(loc.position.accuracy ?? 0) }) : '',
    denied: t('map.denied'),
    unavailable: t('map.unavailable'),
  }[loc.status];

  const stats = walkStats(walk);
  const fmtArea = (ha: number) => formatNumber(locale, ha, 2);
  const errKey = !check.ok ? (`map.err.${check.reason}` as const) : null;

  return (
    <View style={{ gap: 12 }}>
      <Field label={t('field.name')} placeholder={t('field.namePlaceholder')} value={name} onChangeText={setName} testID="farm-name" />

      <Row>
        <Pick label={t('field.mode.map')} on={mode === 'map'} onPress={() => setMode('map')} testID="mode-map"
          disabled={walk.status === 'walking'} />
        <Pick label={t('field.mode.gps')} on={mode === 'gps'} onPress={() => setMode('gps')} testID="mode-gps" />
      </Row>

      {mode === 'map' ? <Muted>{t('map.hint')}</Muted> : <Muted>{t('walk.intro')}</Muted>}

      <FieldMap
        testID="farm-map"
        mode={mode === 'map' ? 'draw' : 'walk'}
        points={mode === 'map' ? points : walkDone ? outline : walk.track}
        closed={mode === 'map' ? points.length > 2 : walkDone}
        me={loc.position}
        flyTo={flyTo}
        follow={mode === 'gps' && walk.status === 'walking'}
        fitKey={walkDone ? walk.track.length : undefined}
        onTap={mode === 'map' ? onTap : undefined}
        onMove={mode === 'map' ? onMove : undefined}
        height={mapHeight}
        labels={{ satellite: t('map.satellite'), street: t('map.street') }}
      />

      {!!locateHint && (
        <Text style={{ fontSize: 12, color: loc.status === 'denied' || loc.status === 'unavailable' ? colors.warnFg : colors.muted }}
          testID="locate-hint">{locateHint}</Text>
      )}

      {mode === 'map' ? (
        <>
          <Text style={{ color: colors.muted }} testID="draw-status">
            {points.length < 3 ? t('map.needMore', { n: 3 - points.length })
              : `${t('field.estimate', { area: fmtArea(check.ok ? check.areaHa : 0) })} · ${t('map.points', { n: points.length })}`}
          </Text>
          <Row>
            <Pick label={t('map.locate')} testID="locate" disabled={loc.status === 'locating'} onPress={async () => {
              const f = await loc.locate();
              if (f) setFlyTo({ lat: f.lat, lng: f.lng, zoom: 17, key: Date.now() });
            }} />
            <Pick label={t('map.undo')} testID="undo" disabled={!points.length} onPress={() => setPoints(p => p.slice(0, -1))} />
            <Pick label={t('map.reset')} testID="reset" disabled={!points.length} onPress={() => setPoints([])} />
          </Row>
        </>
      ) : (
        <View style={{ gap: 8 }}>
          {restoredN > 0 && walk.status !== 'done' && <Banner tone="run" text={t('walk.restored', { n: restoredN })} />}
          {walk.status !== 'idle' && (
            <Text style={{ color: colors.ink, fontWeight: '700' }} testID="walk-stats">
              {t('walk.stats', { n: stats.points, m: Math.round(stats.walkedM) })}
              {stats.toStartM != null && walk.status !== 'done' ? ` · ${t('walk.toStart', { m: Math.round(stats.toStartM) })}` : ''}
            </Text>
          )}
          {walk.status === 'walking' && walk.last?.accuracy != null && walk.last.accuracy > 15 && (
            <Banner tone="run" text={t('walk.weak', { m: Math.round(walk.last.accuracy) })} />
          )}
          {walk.rejected > 0 && <Muted>{t('walk.rejected', { n: walk.rejected })}</Muted>}
          {walkDone && check.ok && <Text style={{ color: colors.vert, fontWeight: '700' }}>{t('field.estimate', { area: fmtArea(check.areaHa) })}</Text>}

          {walk.status === 'idle' && <Button title={t('walk.start')} onPress={() => { void local.clearFixes(walkId); setRestoredN(0); dispatch({ type: 'start' }); }} testID="walk-start" />}
          {walk.status === 'walking' && (
            <Row>
              <Button title={t('walk.pause')} variant="ghost" onPress={() => dispatch({ type: 'pause' })} testID="walk-pause" />
              <Button title={t('walk.finish')} onPress={() => dispatch({ type: 'finish' })} disabled={walk.track.length < 3} testID="walk-finish" />
            </Row>
          )}
          {walk.status === 'paused' && (
            <Row>
              <Button title={t('walk.resume')} onPress={() => dispatch({ type: 'resume' })} testID="walk-resume" />
              <Button title={t('walk.finish')} variant="ghost" onPress={() => dispatch({ type: 'finish' })} disabled={walk.track.length < 3} testID="walk-finish" />
            </Row>
          )}
          {walk.status !== 'idle' && (
            <Row>
              {walk.status !== 'done' && <Pick label={t('walk.undo')} disabled={!walk.track.length} onPress={() => dispatch({ type: 'undo' })} testID="walk-undo" />}
              <Pick label={t('walk.reset')} onPress={resetWalk} testID="walk-reset" />
            </Row>
          )}
        </View>
      )}

      {errKey && (mode === 'map' ? points.length >= 3 : walkDone) && <Banner text={t(errKey)} testID="polygon-error" />}
    </View>
  );
}

/** Called after the farm is created on the server: the draft and walk are no longer needed. */
export async function clearFarmDraft(local: ReturnType<typeof useApp>['services']['local'], draftKey = 'farm') {
  await local.deleteDraft(`draft:${draftKey}`).catch(() => undefined);
  await local.clearFixes(`walk:${draftKey}`).catch(() => undefined);
}

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import type { AnalysisDetail, RecoView } from '../api/types';
import { errorText, useApp } from '../AppContext';
import { StatusChip, VerifyBanner } from '../components/common';
import { Banner, Button, Card, Chip, Eyebrow, Muted, Row, Screen, ScoreBar, Spinner, Stepper, Title } from '../components/ui';
import { parseProperties, parseRing, parseZones } from '../geo/zones';
import { usePolling } from '../hooks/usePolling';
import { config } from '../config';
import { formatDate, formatNumber, type MessageKey } from '../i18n/translate';
import { openCheckout } from '../lib/checkoutNav';
import { cropLabel } from '../lib/crops';
import { forgetSession, getStoredSession, startCheckout, type StoredSession } from '../lib/payments';
import { openReport, ReportUnavailable } from '../lib/report';
import FieldMap from '../map/FieldMap';
import { colors, ratingChip, verdictChip } from '../theme';

const STEP: Record<string, number> = { AWAITING_PAYMENT: 2, QUEUED: 3, RUNNING: 3, FAILED: 3, DONE: 4 };

export default function AnalysisDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale, services, me } = useApp();
  const { api, local } = services;
  const router = useRouter();
  const [a, setA] = useState<AnalysisDetail | null>(null);
  const [error, setError] = useState('');
  const [session, setSession] = useState<StoredSession | null>(null);
  const [paying, setPaying] = useState(false);
  const [report, setReport] = useState<{ busy: boolean; msg?: string }>({ busy: false });

  const load = useCallback(async () => {
    try {
      const d = await api.analyses.get(id);
      setA(d);
      setError('');
      if (d.status !== 'AWAITING_PAYMENT') { await forgetSession(local, id); setSession(null); }
      else setSession(await getStoredSession(local, id));
    } catch (e) {
      setError(errorText(t, e));
    }
  }, [api, local, id, t]);

  useEffect(() => { void load(); }, [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const processing = a?.status === 'QUEUED' || a?.status === 'RUNNING';
  // After a checkout we wait for the webhook: poll while a payment is pending too.
  const awaitingWebhook = a?.status === 'AWAITING_PAYMENT' && !!session && a.paymentStatus === 'PENDING';
  usePolling(load, processing || awaitingWebhook, config.pollMs);

  const pay = async (forceNew = false) => {
    setPaying(true);
    setError('');
    try {
      const s = await startCheckout(api, local, id, { forceNew });
      setSession(s);
      await openCheckout(router, s);
    } catch (e) {
      setError(errorText(t, e, 'pay'));
    } finally {
      setPaying(false);
    }
  };
  const confirmNewPayment = () => Alert.alert(t('pay.restart'), t('pay.restartConfirm'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('pay.restart'), onPress: () => pay(true) },
  ]);

  const download = async () => {
    setReport({ busy: true, msg: t('detail.reportOpening') });
    try {
      const r = await openReport(api, id);
      setReport({ busy: false, msg: r === 'noViewer' ? t('detail.reportNoViewer') : undefined });
    } catch (e) {
      setReport({ busy: false, msg: e instanceof ReportUnavailable ? t('detail.reportMissing') : errorText(t, e) });
    }
  };

  const ring = useMemo(() => parseRing(a?.farmGeojson), [a?.farmGeojson]);
  const zones = useMemo(() => parseZones(a?.zonesGeojson, ring), [a?.zonesGeojson, ring]);
  const props = useMemo(() => parseProperties(a?.propertiesJson), [a?.propertiesJson]);

  if (!a) {
    return <Screen>{error ? <><Banner text={error} /><Button title={t('common.retry')} onPress={load} /></> : <Spinner />}</Screen>;
  }

  const zoneKeys = props ? Object.keys(props) : [];
  const elements = props ? Object.keys(Object.values(props)[0]?.elements ?? {}) : [];
  const recos = [...(a.recommendations ?? [])].sort((x, y) => x.rank - y.rank);
  const desired = recos.filter(r => r.isDesired);

  return (
    <Screen testID="analysis-detail">
      <Stepper steps={[t('steps.field'), t('steps.crops'), t('steps.payment'), t('steps.results')]} current={STEP[a.status] ?? 3} />
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flexShrink: 1 }}>
          <Title>{a.farmName}</Title>
          <Muted>{formatNumber(locale, a.areaHa, 2)} {t('common.ha')} · {formatDate(locale, a.requestedAt)}</Muted>
        </View>
        <StatusChip status={a.status} testID="detail-status" />
      </Row>
      {!!error && <Banner text={error} />}

      {a.status === 'AWAITING_PAYMENT' && (
        <Card style={{ alignItems: 'center' }} testID="awaiting-payment">
          <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: colors.om, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.white, fontWeight: '900', fontSize: 22 }}>OM</Text>
          </View>
          <Title>{t('pay.complete')}</Title>
          <Muted>{t('pay.awaiting')}</Muted>
          {a.paymentStatus === 'FAILED' && <Banner text={t('pay.failed')} />}
          {awaitingWebhook && <Banner tone="run" text={t('pay.waiting')} testID="waiting-webhook" />}
          {!me?.emailVerified && <VerifyBanner compact />}
          <Muted style={{ fontSize: 12 }}>{t('pay.needsNetwork')}</Muted>
          {session && a.paymentStatus === 'PENDING' ? (
            <>
              <Button variant="om" title={t('pay.resume')} onPress={() => openCheckout(router, session)} style={{ alignSelf: 'stretch' }} testID="resume-pay" />
              <Button variant="link" title={t('pay.restart')} onPress={confirmNewPayment} testID="restart-pay" />
            </>
          ) : (
            <Button variant="om" title={t('pay.button')} onPress={() => pay(a.paymentStatus === 'FAILED')} loading={paying}
              disabled={!me?.emailVerified} style={{ alignSelf: 'stretch' }} testID="detail-pay" />
          )}
        </Card>
      )}

      {processing && (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }} testID="processing">
          <Spinner />
          <Text style={{ fontWeight: '900', color: colors.foret, fontSize: 17 }}>{t('detail.running.title')}</Text>
          <Muted style={{ textAlign: 'center' }}>{t('detail.running.body')}</Muted>
          <Button variant="ghost" title={t('common.refresh')} onPress={load} />
        </Card>
      )}

      {a.status === 'FAILED' && (
        <Card testID="failed">
          <Text style={{ fontWeight: '900', color: colors.dangerFg, fontSize: 17 }}>{t('detail.failed.title')}</Text>
          <Muted>{t('detail.failed.body')}</Muted>
          <Muted style={{ fontSize: 12 }}>{t('detail.ref', { ref: a.orangeTxnRef ?? a.id })}</Muted>
        </Card>
      )}

      {a.status === 'DONE' && (
        <>
          <Card testID="zones">
            <Eyebrow>{t('detail.zoneMap')}</Eyebrow>
            {ring ? (
              <FieldMap mode="view" boundary={ring.map(([lng, lat]) => ({ lat, lng }))} zones={zones} fitKey={1} height={280}
                labels={{ satellite: t('map.satellite'), street: t('map.street') }} />
            ) : <Muted>{t('map.unavailableBoundary')}</Muted>}
            <Row>
              {zoneKeys.map((k, i) => (
                <Row key={k} style={{ gap: 4 }}>
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: zones[i]?.color ?? colors.vert }} />
                  <Muted style={{ fontSize: 12 }}>{k} · {formatNumber(locale, props![k].areaHa, 1)} ha</Muted>
                </Row>
              ))}
            </Row>
            {a.modelR2 != null && (
              <Text style={{ fontStyle: 'italic', color: colors.muted, borderLeftWidth: 4, borderLeftColor: colors.vert, paddingLeft: 10 }}>
                {t('detail.accuracy', { r2: a.modelR2.toFixed(3), rmse: a.modelRmse?.toFixed(3) ?? '—' })}
              </Text>
            )}
          </Card>

          {props && elements.length > 0 && (
            <Card testID="soil">
              <Eyebrow>{t('detail.soil')}</Eyebrow>
              <ScrollView horizontal>
                <View>
                  <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.ligne }}>
                    <Text style={[cell, { fontWeight: '700', color: colors.muted }]}>{t('detail.index')}</Text>
                    {zoneKeys.map(z => <Text key={z} style={[cell, { fontWeight: '700', color: colors.muted }]}>{z}</Text>)}
                  </View>
                  {elements.map(el => (
                    <View key={el} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.ligne }}>
                      <Text style={[cell, { fontWeight: '700', textTransform: 'capitalize' }]}>{el}</Text>
                      {zoneKeys.map(z => {
                        const e = props[z]?.elements[el];
                        return (
                          <View key={z} style={[cell, { gap: 3 }]}>
                            <Text style={{ fontSize: 12 }}>{e ? `${e.value}${e.unit ? ` ${e.unit}` : ''}` : '—'}</Text>
                            {e && <Chip tone={ratingChip[e.rating] ?? 'run'} label={t(`rating.${e.rating}` as MessageKey)} />}
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </Card>
          )}

          {desired.length > 0 && (
            <Card testID="desired">
              <Eyebrow>{t('detail.desired')}</Eyebrow>
              {desired.map(r => (
                <View key={r.crop} style={{ gap: 4 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text style={{ fontWeight: '700' }}>{cropLabel(r.crop, locale)}</Text>
                    <Text style={{ fontWeight: '900', color: colors.foret }}>{Math.round(r.score * 100)}%</Text>
                  </Row>
                  <ScoreBar value={r.score} />
                </View>
              ))}
            </Card>
          )}

          {recos.length > 0 && (
            <Card testID="recos">
              <Eyebrow>{t('detail.allRecos')}</Eyebrow>
              {recos.map((r: RecoView) => (
                <View key={`${r.rank}-${r.crop}`} style={{ gap: 4, paddingVertical: 4 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text style={{ fontWeight: '700' }}>{r.rank}. {cropLabel(r.crop, locale)}</Text>
                    <Chip tone={verdictChip[r.verdict] ?? 'run'} label={t(`verdict.${r.verdict}` as MessageKey)} />
                  </Row>
                  <Row style={{ flexWrap: 'nowrap' }}>
                    <ScoreBar value={r.score} />
                    <Text style={{ width: 40, textAlign: 'right', fontWeight: '700', color: colors.foret }}>{Math.round(r.score * 100)}%</Text>
                  </Row>
                  {!!r.rationale && <Muted style={{ fontSize: 12 }}>{r.rationale}</Muted>}
                </View>
              ))}
            </Card>
          )}

          {!!a.reportUrl && (
            <>
              <Button title={`↓ ${t('detail.report')}`} onPress={download} loading={report.busy} testID="report" />
              {!!report.msg && !report.busy && <Banner tone="run" text={report.msg} testID="report-msg" />}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const cell = { width: 96, paddingVertical: 8, paddingRight: 8 } as const;

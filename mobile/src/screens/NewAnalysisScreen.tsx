import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { CropView, FarmView } from '../api/types';
import { errorText, useApp } from '../AppContext';
import { VerifyBanner } from '../components/common';
import FarmEditor, { clearFarmDraft, type FarmDraft } from '../components/FarmEditor';
import { Banner, Button, Card, Cat, Eyebrow, Muted, Pick, Row, Screen, Stepper, Title } from '../components/ui';
import { formatNumber, type MessageKey } from '../i18n/translate';
import { openCheckout } from '../lib/checkoutNav';
import { cropLabel, groupByCategory, loadCrops } from '../lib/crops';
import { startCheckout } from '../lib/payments';
import { colors } from '../theme';

const DRAFT = 'farm-analysis';

export default function NewAnalysisScreen() {
  const { t, locale, services, me } = useApp();
  const { api, local } = services;
  const router = useRouter();
  const params = useLocalSearchParams<{ farmId?: string; farmName?: string; areaHa?: string }>();

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [farms, setFarms] = useState<FarmView[]>([]);
  const [chosen, setChosen] = useState<FarmView | null>(
    params.farmId ? { id: params.farmId, name: params.farmName ?? '', areaHa: Number(params.areaHa) || 0, source: 'MAP' } : null);
  const [draft, setDraft] = useState<FarmDraft | null>(null);
  const [crops, setCrops] = useState<CropView[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [price, setPrice] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // POST /farms and /analyses are not idempotent: remember what already succeeded so a retry
  // after a network error continues from there instead of creating duplicates.
  const created = useRef<{ farmId?: string; analysisId?: string }>({});

  useEffect(() => {
    api.farms.list({ page: 0, size: 20 }).then(p => setFarms(p.items)).catch(() => undefined);
    loadCrops(api).then(setCrops);
    // The flat fee is set by an admin: never derive a price from the area.
    api.pricing.current().then(p => setPrice(p.amountFcfa)).catch(() => setPrice(null));
  }, [api]);

  const toggle = (name: string) => setSelected(prev => {
    const s = new Set(prev);
    if (s.has(name)) s.delete(name); else s.add(name);
    return s;
  });

  const fieldOk = !!chosen || (!!draft?.check.ok && !!draft.name);
  const fieldName = chosen?.name ?? draft?.name ?? '';
  const fieldArea = chosen?.areaHa ?? (draft?.check.ok ? draft.check.areaHa : 0);
  const verified = !!me?.emailVerified;

  const pay = async () => {
    setError('');
    setLoading(true);
    try {
      let farmId = chosen?.id ?? created.current.farmId;
      if (!farmId) {
        if (!draft?.check.ok) return;
        const farm = await api.farms.create({ name: draft.name, source: draft.source, ring: draft.check.ring, areaHa: draft.check.areaHa });
        farmId = created.current.farmId = farm.id;
        await clearFarmDraft(local, DRAFT);
      }
      let analysisId = created.current.analysisId;
      if (!analysisId) {
        analysisId = created.current.analysisId = (await api.analyses.create(farmId, [...selected])).id;
      }
      const session = await startCheckout(api, local, analysisId);
      await openCheckout(router, session);
    } catch (e) {
      setError(errorText(t, e, 'pay'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen testID="new-analysis">
      <Stepper steps={[t('steps.field'), t('steps.crops'), t('steps.payment'), t('steps.results')]} current={step} />

      {step === 0 && (
        <>
          <Eyebrow>{t('field.step')}</Eyebrow>
          <Title>{t('field.title')}</Title>
          {chosen ? (
            <Card testID="chosen-farm">
              <Text style={{ fontWeight: '700', color: colors.foret }}>
                ✓ {t('field.chosen', { name: chosen.name, area: formatNumber(locale, chosen.areaHa, 2) })}
              </Text>
              <Button variant="link" title={t('field.change')} onPress={() => setChosen(null)} testID="change-farm" />
            </Card>
          ) : (
            <>
              {farms.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Muted>{t('field.existing')}</Muted>
                  <Row>
                    {farms.map(f => (
                      <Pick key={f.id} label={`${f.name} · ${formatNumber(locale, f.areaHa, 2)} ha`} onPress={() => setChosen(f)} testID={`pick-farm-${f.id}`} />
                    ))}
                  </Row>
                  <Cat>{t('field.newOne')}</Cat>
                </View>
              )}
              <FarmEditor onChange={setDraft} draftKey={DRAFT} />
            </>
          )}
          <Button title={t('common.continue')} disabled={!fieldOk} onPress={() => setStep(1)} testID="to-crops" />
        </>
      )}

      {step === 1 && (
        <>
          <Eyebrow>{t('crops.step')}</Eyebrow>
          <Title>{t('crops.title')}</Title>
          {groupByCategory(crops).map(([cat, list]) => (
            <View key={cat}>
              <Cat>{t(`crops.cat.${cat}` as MessageKey) === `crops.cat.${cat}` ? cat : t(`crops.cat.${cat}` as MessageKey)}</Cat>
              <Row>
                {list.map(c => (
                  <Pick key={c.name} label={cropLabel(c.name, locale)} on={selected.has(c.name)} onPress={() => toggle(c.name)} testID={`crop-${c.name}`} />
                ))}
              </Row>
            </View>
          ))}
          {selected.size > 0 && <Text style={{ color: colors.vert, fontWeight: '700' }}>{t('crops.selected', { n: selected.size })}</Text>}
          <Row>
            <Button variant="ghost" title={t('common.back')} onPress={() => setStep(0)} />
            <Button title={t('crops.toPayment')} onPress={() => setStep(2)} testID="to-payment" />
          </Row>
        </>
      )}

      {step === 2 && (
        <>
          {!verified && <VerifyBanner />}
          <Card style={{ alignItems: 'center' }}>
            <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: colors.om, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.white, fontWeight: '900', fontSize: 22 }}>OM</Text>
            </View>
            <Title>Orange Money</Title>
            <Muted>{t('pay.secure')}</Muted>
            <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
              <SummaryRow label={t('pay.field')} value={fieldName} />
              <SummaryRow label={t('pay.area')} value={`${formatNumber(locale, fieldArea, 2)} ha`} />
              <SummaryRow label={t('pay.crops')} value={t('pay.cropsCount', { n: selected.size })} />
              <SummaryRow label={t('pay.price')} bold value={price == null ? '…' : `${formatNumber(locale, price)} FCFA`} />
            </View>
            {!!error && <Banner text={error} testID="pay-error" />}
            <Muted style={{ fontSize: 12 }}>{t('pay.needsNetwork')}</Muted>
            <Button variant="om" title={t('pay.button')} onPress={pay} loading={loading} disabled={!verified}
              style={{ alignSelf: 'stretch' }} testID="pay" />
          </Card>
          <Button variant="link" title={`← ${t('pay.editField')}`} onPress={() => setStep(0)} />
        </>
      )}
    </Screen>
  );
}

function SummaryRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.ligne, paddingVertical: 10 }}>
      <Text style={{ color: colors.muted }}>{label}</Text>
      <Text style={{ fontWeight: bold ? '900' : '700', color: bold ? colors.foret : colors.ink, fontSize: bold ? 16 : 14 }}>{value}</Text>
    </View>
  );
}

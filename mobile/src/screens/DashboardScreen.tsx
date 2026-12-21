import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useRef } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import type { AnalysisSummary } from '../api/types';
import { errorText, useApp } from '../AppContext';
import { StatusChip, VerifyBanner } from '../components/common';
import { Banner, Button, Card, Eyebrow, Muted, Row, Screen, Spinner, Title } from '../components/ui';
import { usePagedList } from '../hooks/usePagedList';
import { formatDate, formatNumber } from '../i18n/translate';
import { colors } from '../theme';

export default function DashboardScreen() {
  const { t, locale, services } = useApp();
  const router = useRouter();
  const list = usePagedList<AnalysisSummary>(p => services.api.analyses.list(p));

  // Statuses move on (payment, processing): refresh when coming back to the tab.
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    void list.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));

  const action = (s: string) =>
    s === 'DONE' ? t('dash.viewResults') : s === 'AWAITING_PAYMENT' ? t('dash.completePayment') : t('dash.track');

  return (
    <Screen testID="dashboard" refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => list.refresh(true)} />}>
      <VerifyBanner compact />
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <Eyebrow>{t('dash.eyebrow')}</Eyebrow>
          <Title>{t('dash.title')}{list.total ? ` (${String(list.total).padStart(2, '0')})` : ''}</Title>
        </View>
        <Button title={t('dash.new')} onPress={() => router.push('/analyses/new')} testID="new-analysis" />
      </Row>

      {list.loading && <Spinner />}
      {!!list.error && <Banner text={errorText(t, list.error)} />}

      {!list.loading && !list.error && list.items.length === 0 && (
        <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
          <Text style={{ fontSize: 36 }}>🌱</Text>
          <Muted>{t('dash.empty')}</Muted>
          <Button title={t('dash.emptyCta')} onPress={() => router.push('/analyses/new')} />
        </Card>
      )}

      {list.items.map(a => (
        <Card key={a.id} testID={`analysis-${a.id}`}>
          <View style={{ height: 64, borderRadius: 12, flexDirection: 'row', overflow: 'hidden' }}>
            {['#1E7A3C', '#66BB6A', '#F5A623', '#FBC02D', '#2E7D32'].map((c, i) => (
              <View key={c} style={{ flex: [3, 2.5, 1.5, 1.5, 1.5][i], backgroundColor: c }} />
            ))}
          </View>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '700', fontSize: 16, color: colors.ink, flexShrink: 1 }}>{a.farmName}</Text>
            <StatusChip status={a.status} />
          </Row>
          <Muted>{formatNumber(locale, a.areaHa, 2)} {t('common.ha')} · {formatDate(locale, a.requestedAt)}</Muted>
          <Button variant="ghost" title={action(a.status)} onPress={() => router.push(`/analyses/${a.id}`)} testID={`open-${a.id}`} />
        </Card>
      ))}

      {list.canLoadMore && <Button variant="ghost" title={t('common.loadMore')} onPress={list.loadMore} loading={list.loadingMore} testID="load-more" />}
    </Screen>
  );
}

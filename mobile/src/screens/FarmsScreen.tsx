import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useRef } from 'react';
import { RefreshControl, Text } from 'react-native';
import type { FarmView } from '../api/types';
import { errorText, useApp } from '../AppContext';
import { Banner, Button, Card, Eyebrow, Muted, Row, Screen, Spinner, Title } from '../components/ui';
import { usePagedList } from '../hooks/usePagedList';
import { formatNumber, type MessageKey } from '../i18n/translate';
import { colors } from '../theme';

export default function FarmsScreen() {
  const { t, locale, services } = useApp();
  const router = useRouter();
  const list = usePagedList<FarmView>(p => services.api.farms.list(p));
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    void list.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));

  return (
    <Screen testID="farms" refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => list.refresh(true)} />}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Title>{t('farms.title')}</Title>
        <Button title={t('farms.new')} onPress={() => router.push('/farms/new')} testID="new-farm" />
      </Row>
      {list.loading && <Spinner />}
      {!!list.error && <Banner text={errorText(t, list.error)} />}
      {!list.loading && !list.error && !list.items.length && <Card><Muted>{t('farms.empty')}</Muted></Card>}
      {list.items.map(f => (
        <Card key={f.id} testID={`farm-${f.id}`}>
          <Eyebrow>{t(`farms.source.${f.source}` as MessageKey)}</Eyebrow>
          <Text style={{ fontWeight: '700', fontSize: 16, color: colors.ink }}>{f.name}</Text>
          <Muted>{formatNumber(locale, f.areaHa, 2)} {t('common.ha')}</Muted>
          <Button variant="ghost" title={t('farms.analyse')}
            onPress={() => router.push({ pathname: '/analyses/new', params: { farmId: f.id, farmName: f.name, areaHa: String(f.areaHa) } })} />
        </Card>
      ))}
      {list.canLoadMore && <Button variant="ghost" title={t('common.loadMore')} onPress={list.loadMore} loading={list.loadingMore} />}
    </Screen>
  );
}

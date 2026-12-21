import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Banner, Button, Card, Eyebrow, Muted, Row, Screen, Title } from '../components/ui';
import { formatNumber } from '../i18n/translate';
import { colors } from '../theme';

/**
 * Native twin of the web `/pay/mock` page (dev, PAYMENT_GATEWAY=mock): it posts the same
 * webhook the Orange Money aggregator would. Only works when the backend has no webhook secret.
 */
export default function MockCheckoutScreen() {
  const { t, locale, services } = useApp();
  const router = useRouter();
  const { ref = '', analysis, amount } = useLocalSearchParams<{ ref?: string; analysis?: string; amount?: string }>();
  const [state, setState] = useState<'idle' | 'sending' | 'paid' | 'failed' | 'error'>('idle');

  const send = async (status: 'PAID' | 'FAILED') => {
    setState('sending');
    try {
      await services.api.payments.mockWebhook(ref, status);
      setState(status === 'PAID' ? 'paid' : 'failed');
    } catch {
      setState('error');
    }
  };
  const back = () => (analysis ? router.replace(`/analyses/${analysis}`) : router.replace('/'));

  return (
    <Screen testID="mock-checkout">
      <Card>
        <Eyebrow>{t('mock.eyebrow')}</Eyebrow>
        <Title>{t('mock.title')}</Title>
        <Muted>{t('mock.body')}</Muted>
        <View style={{ borderWidth: 1, borderColor: colors.ligne, borderRadius: 12 }}>
          <Row style={{ justifyContent: 'space-between', padding: 12 }}>
            <Muted>{t('mock.ref')}</Muted><Text style={{ fontWeight: '700' }} testID="mock-ref">{ref || '—'}</Text>
          </Row>
          {!!amount && (
            <Row style={{ justifyContent: 'space-between', padding: 12, borderTopWidth: 1, borderTopColor: colors.ligne }}>
              <Muted>{t('mock.amount')}</Muted><Text style={{ fontWeight: '700' }}>{formatNumber(locale, Number(amount))} FCFA</Text>
            </Row>
          )}
        </View>
        {state === 'paid' || state === 'failed' ? (
          <>
            <Banner tone={state === 'paid' ? 'done' : 'wait'} text={t(state === 'paid' ? 'mock.paid' : 'mock.failedSent')} testID="mock-result" />
            <Button title={t('mock.track')} onPress={back} testID="mock-track" />
          </>
        ) : (
          <>
            {state === 'error' && <Banner text={t('mock.error')} />}
            <Button variant="om" title={state === 'sending' ? t('mock.processing') : t('mock.confirm')} disabled={!ref}
              loading={state === 'sending'} onPress={() => send('PAID')} testID="mock-confirm" />
            <Button variant="ghost" title={t('mock.fail')} disabled={!ref || state === 'sending'} onPress={() => send('FAILED')} testID="mock-fail" />
          </>
        )}
      </Card>
    </Screen>
  );
}

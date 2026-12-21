import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Text } from 'react-native';
import { useApp } from '../AppContext';
import { LanguageToggle, VerifyBanner } from '../components/common';
import { Banner, Button, Card, Eyebrow, Muted, Screen, Title } from '../components/ui';
import { colors } from '../theme';

export default function AccountScreen() {
  const { t, me, logout, services } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const doLogout = async () => {
    setBusy(true);
    await logout();
    router.replace('/login');
  };
  const confirmLogout = () =>
    Alert.alert(t('auth.logout'), t('auth.logoutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('auth.logout'), style: 'destructive', onPress: doLogout },
    ]);

  return (
    <Screen testID="account">
      <Title>{t('account.title')}</Title>
      <Card>
        {!!me?.name && <Text style={{ fontWeight: '900', fontSize: 18, color: colors.ink }}>{me.name}</Text>}
        <Eyebrow>{t('account.email')}</Eyebrow>
        <Text style={{ color: colors.ink }} testID="account-email">{me?.email}</Text>
        {me?.emailVerified && <Banner tone="done" text={`✓ ${t('verify.verified')}`} testID="verified" />}
      </Card>
      <VerifyBanner />
      <Card>
        <Eyebrow>{t('lang.label')}</Eyebrow>
        <LanguageToggle />
      </Card>
      <Button variant="danger" title={t('auth.logout')} onPress={confirmLogout} loading={busy} testID="logout" />
      <Muted style={{ fontSize: 11, textAlign: 'center' }}>{t('account.server')}: {services.api.baseUrl}</Muted>
      <Muted style={{ fontSize: 11, textAlign: 'center' }}>{t('app.name')} · {t('app.parent')}</Muted>
    </Screen>
  );
}

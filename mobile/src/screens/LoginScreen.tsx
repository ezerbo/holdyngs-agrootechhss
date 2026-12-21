import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { errorText, useApp } from '../AppContext';
import { LanguageToggle } from '../components/common';
import { Banner, Button, Card, Eyebrow, Field, Muted, Screen, Title } from '../components/ui';
import { colors } from '../theme';

export default function LoginScreen() {
  const { t, login, notice, clearNotice, services } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState('');

  const forgot = async () => {
    setError(''); setInfo('');
    if (!email.trim()) { setError(t('auth.forgot.needEmail')); return; }
    try {
      await services.api.auth.forgotPassword(email.trim().toLowerCase());
      setInfo(t('auth.forgot.sent'));
    } catch (e) {
      setError(errorText(t, e));
    }
  };

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) { setError(t('auth.err.required')); return; }
    setLoading(true);
    try {
      await login(email, password);
      router.replace('/');
    } catch (e) {
      setError(errorText(t, e, 'login'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen testID="login-screen">
      <Brand />
      <Card>
        <Eyebrow>{t('auth.welcome')}</Eyebrow>
        <Title>{t('auth.login.title')}</Title>
        {notice && <Banner text={t(notice)} tone="run" testID="notice" />}
        {!!error && <Banner text={error} testID="login-error" />}
        {!!info && <Banner text={info} tone="run" testID="forgot-sent" />}
        <Field label={t('auth.field.email')} value={email} onChangeText={v => { setEmail(v); clearNotice(); }}
          autoCapitalize="none" keyboardType="email-address" autoComplete="email" testID="login-email" />
        <Field label={t('auth.field.password')} value={password} onChangeText={setPassword}
          secureTextEntry autoComplete="password" testID="login-password" onSubmitEditing={submit} />
        <Button title={t('auth.login.submit')} onPress={submit} loading={loading} testID="login-submit" />
        <Button variant="link" title={t('auth.forgot.link')} onPress={forgot} testID="forgot-password" />
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 6 }}>
          <Muted>{t('auth.login.noAccount')}</Muted>
          <Button variant="link" title={t('auth.login.toRegister')} onPress={() => router.push('/register')} testID="to-register" />
        </View>
      </Card>
      <LanguageToggle />
    </Screen>
  );
}

export function Brand() {
  const { t } = useApp();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 18, gap: 2 }}>
      <Text style={{ fontSize: 28, fontWeight: '900', color: colors.foret, letterSpacing: 1 }}>{t('app.name')}</Text>
      <Text style={{ color: colors.muted }}>{t('app.tagline')}</Text>
      <Text style={{ fontSize: 11, color: colors.vert, fontWeight: '700', letterSpacing: 1.5 }}>{t('app.parent')}</Text>
    </View>
  );
}

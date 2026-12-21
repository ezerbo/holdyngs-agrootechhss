import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { errorText, useApp } from '../AppContext';
import { LanguageToggle } from '../components/common';
import { Banner, Button, Card, Eyebrow, Field, Muted, Pick, Screen, Title } from '../components/ui';
import type { MessageKey } from '../i18n/translate';
import { checkPhone, COUNTRIES } from '../lib/phone';
import { Brand } from './LoginScreen';

type Errors = Partial<Record<'name' | 'email' | 'phone' | 'password', string>>;

export default function RegisterScreen() {
  const { t, register } = useApp();
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [dial, setDial] = useState(COUNTRIES[0].code);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    const errs: Errors = {};
    if (!form.name.trim()) errs.name = t('auth.err.required');
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errs.email = t('auth.err.email');
    if (form.password.length < 8) errs.password = t('auth.err.password');
    const phone = checkPhone(dial, form.phone);
    if (!phone.ok) errs.phone = t(`auth.err.phone.${phone.reason}` as MessageKey);
    setErrors(errs);
    setError('');
    if (Object.keys(errs).length || !phone.ok) return;

    setLoading(true);
    try {
      await register({ name: form.name.trim(), email: form.email, password: form.password, phone: phone.e164 });
      router.replace('/');
    } catch (e) {
      setError(errorText(t, e, 'register'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen testID="register-screen">
      <Brand />
      <Card>
        <Eyebrow>{t('auth.welcome')}</Eyebrow>
        <Title>{t('auth.register.title')}</Title>
        {!!error && <Banner text={error} testID="register-error" />}
        <Field label={t('auth.field.name')} value={form.name} onChangeText={set('name')} error={errors.name} testID="reg-name" autoComplete="name" />
        <Field label={t('auth.field.email')} value={form.email} onChangeText={set('email')} error={errors.email}
          autoCapitalize="none" keyboardType="email-address" testID="reg-email" autoComplete="email" />
        <Muted style={{ fontWeight: '700', color: '#1F2937' }}>{t('auth.field.phone')}</Muted>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {COUNTRIES.map(c => (
            <Pick key={c.code} label={`${c.flag} ${c.code}`} on={dial === c.code} onPress={() => setDial(c.code)} testID={`dial-${c.iso}`} />
          ))}
        </ScrollView>
        <Field label={`${COUNTRIES.find(c => c.code === dial)?.name ?? ''} (${dial})`} value={form.phone} onChangeText={set('phone')}
          error={errors.phone} keyboardType="phone-pad" placeholder="70 12 34 56" testID="reg-phone" autoComplete="tel" />
        <Field label={t('auth.field.password')} value={form.password} onChangeText={set('password')} error={errors.password}
          hint={t('auth.field.passwordHint')} secureTextEntry testID="reg-password" autoComplete="new-password" />
        <Button title={t('auth.register.submit')} onPress={submit} loading={loading} testID="reg-submit" />
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
          <Muted>{t('auth.register.hasAccount')}</Muted>
          <Button variant="link" title={t('auth.register.toLogin')} onPress={() => router.replace('/login')} />
        </View>
      </Card>
      <LanguageToggle />
    </Screen>
  );
}

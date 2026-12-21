import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { errorText, useApp } from '../AppContext';
import type { MessageKey } from '../i18n/translate';
import { colors, statusChip } from '../theme';
import { Banner, Button, Card, Chip, Pick, Row } from './ui';

export function StatusChip({ status, testID }: { status: string; testID?: string }) {
  const { t } = useApp();
  const key = `status.${status}` as MessageKey;
  const label = ['DONE', 'RUNNING', 'QUEUED', 'AWAITING_PAYMENT', 'FAILED'].includes(status) ? t(key) : status;
  return <Chip label={label} tone={statusChip[status] ?? 'run'} testID={testID} />;
}

export function LanguageToggle() {
  const { t, locale, setLocale } = useApp();
  return (
    <Row>
      <Pick label={t('lang.fr')} on={locale === 'fr'} onPress={() => setLocale('fr')} testID="lang-fr" />
      <Pick label={t('lang.en')} on={locale === 'en'} onPress={() => setLocale('en')} testID="lang-en" />
    </Row>
  );
}

/**
 * Analyses can only be launched (paid) from a confirmed address. The link in the email opens
 * the web app; back here, "I have confirmed" re-reads the account.
 */
export function VerifyBanner({ compact }: { compact?: boolean }) {
  const { t, me, services, refreshMe } = useApp();
  const [msg, setMsg] = useState<{ text: string; tone: 'done' | 'run' | 'wait' } | null>(null);
  const [busy, setBusy] = useState<'resend' | 'check' | null>(null);
  if (!me || me.emailVerified) return null;

  const resend = async () => {
    setBusy('resend');
    try {
      await services.api.auth.resendVerification(me.email);
      setMsg({ text: t('verify.resent'), tone: 'done' });
    } catch (e) {
      setMsg({ text: errorText(t, e), tone: 'wait' });
    } finally { setBusy(null); }
  };
  const check = async () => {
    setBusy('check');
    const m = await refreshMe();
    if (!m?.emailVerified) setMsg({ text: t('verify.stillPending'), tone: 'run' });
    setBusy(null);
  };

  return (
    <Card style={{ borderColor: colors.warnFg, backgroundColor: colors.warnBg }} testID="verify-banner">
      <Text style={{ fontWeight: '900', color: colors.warnFg }}>{t('verify.unverified.title')}</Text>
      {!compact && <Text style={{ color: colors.ink }}>{t('verify.unverified.body')}</Text>}
      <Text style={{ color: colors.muted, fontSize: 13 }}>{me.email}</Text>
      {msg && <Banner text={msg.text} tone={msg.tone} />}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button title={t('verify.check')} onPress={check} loading={busy === 'check'} testID="verify-check" />
        <Button title={t('verify.resend')} variant="ghost" onPress={resend} loading={busy === 'resend'} testID="verify-resend" />
      </View>
    </Card>
  );
}

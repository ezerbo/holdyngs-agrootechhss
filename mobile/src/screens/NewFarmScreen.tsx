import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { errorText, useApp } from '../AppContext';
import FarmEditor, { clearFarmDraft, type FarmDraft } from '../components/FarmEditor';
import { Banner, Button, Screen } from '../components/ui';

/** Save a parcel on its own (Farms tab). The server recomputes its area with PostGIS. */
export default function NewFarmScreen() {
  const { t, services } = useApp();
  const router = useRouter();
  const [draft, setDraft] = useState<FarmDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!draft?.check.ok || !draft.name) return;
    setSaving(true);
    setError('');
    try {
      await services.api.farms.create({
        name: draft.name, source: draft.source, ring: draft.check.ring, areaHa: draft.check.areaHa,
      });
      await clearFarmDraft(services.local, 'farm-standalone');
      router.back();
    } catch (e) {
      setError(errorText(t, e));
      setSaving(false);
    }
  };

  return (
    <Screen testID="new-farm-screen">
      <FarmEditor onChange={setDraft} draftKey="farm-standalone" />
      {!!error && <Banner text={error} />}
      <Button title={t('farms.save')} onPress={save} loading={saving}
        disabled={!draft?.check.ok || !draft?.name} testID="save-farm" />
    </Screen>
  );
}

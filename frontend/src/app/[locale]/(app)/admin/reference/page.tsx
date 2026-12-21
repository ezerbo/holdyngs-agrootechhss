'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { adminApi } from '@/lib/api';
import type { CropUpsert, CropView, ThresholdView } from '@/lib/types';

const DIRECTIONS = ['HIGHER', 'LOWER', 'RANGE'];
const CATEGORIES = ['CEREAL', 'LEGUME', 'MARKET_GARDEN', 'FRUIT'];
const WATER_LEVELS = ['LOW', 'MODERATE', 'HIGH'];

const LABELS: Record<string, Record<string, string>> = {
  fr: {
    PH: 'pH', CARBON: 'Carbone organique', N: 'Azote (N)', P: 'Phosphore (P)',
    K: 'Potassium (K)', SALINITY: 'Salinité', MOISTURE: 'Humidité',
    HIGHER: 'Plus = mieux', LOWER: 'Moins = mieux', RANGE: 'Plage optimale',
    CEREAL: 'Céréale', LEGUME: 'Légumineuse', MARKET_GARDEN: 'Maraîchage', FRUIT: 'Fruit',
    LOW: 'Faible', MODERATE: 'Modéré', HIGH: 'Élevé',
  },
  en: {
    PH: 'pH', CARBON: 'Organic carbon', N: 'Nitrogen (N)', P: 'Phosphorus (P)',
    K: 'Potassium (K)', SALINITY: 'Salinity', MOISTURE: 'Moisture',
    HIGHER: 'Higher is better', LOWER: 'Lower is better', RANGE: 'Optimal range',
    CEREAL: 'Cereal', LEGUME: 'Legume', MARKET_GARDEN: 'Market garden', FRUIT: 'Fruit',
    LOW: 'Low', MODERATE: 'Moderate', HIGH: 'High',
  },
};

type CropDraft = {
  name: string;
  category: string;
  phMin: number;
  phMax: number;
  water: string;
  tempMinC: number | '';
  tempMaxC: number | '';
};

const BLANK_CROP: CropDraft = {
  name: '', category: 'CEREAL', phMin: 5.5, phMax: 7.5, water: 'MODERATE', tempMinC: '', tempMaxC: '',
};

function draftFromCrop(crop: CropView): CropDraft {
  return {
    name: crop.name,
    category: crop.category,
    phMin: crop.phMin,
    phMax: crop.phMax,
    water: crop.water,
    tempMinC: crop.tempMinC ?? '',
    tempMaxC: crop.tempMaxC ?? '',
  };
}

function upsertFromDraft(draft: CropDraft): CropUpsert {
  return {
    ...draft,
    tempMinC: draft.tempMinC === '' ? null : draft.tempMinC,
    tempMaxC: draft.tempMaxC === '' ? null : draft.tempMaxC,
  };
}

export default function ReferenceDataPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const label = (key: string) => LABELS[fr ? 'fr' : 'en'][key] ?? key;

  const [thresholds, setThresholds] = useState<ThresholdView[]>([]);
  const [crops, setCrops] = useState<CropView[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [editingCrop, setEditingCrop] = useState<string | null>(null);
  const [cropDraft, setCropDraft] = useState(BLANK_CROP);

  const [selectedThresholdId, setSelectedThresholdId] = useState<string | null>(null);
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);

  useEffect(() => {
    adminApi.thresholds().then(setThresholds).catch(e => setError(e.message));
    adminApi.crops().then(setCrops).catch(e => setError(e.message));
  }, []);

  const flash = (text: string) => {
    setMessage(text);
    setTimeout(() => setMessage(''), 2500);
  };

  const saveThreshold = async (t: ThresholdView) => {
    setError('');
    try {
      const saved = await adminApi.updateThreshold(t.id, {
        lowMax: t.lowMax, acceptableMax: t.acceptableMax, direction: t.direction,
        optimalMin: t.optimalMin, optimalMax: t.optimalMax,
      });
      setThresholds(list => list.map(x => (x.id === saved.id ? saved : x)));
      flash(fr ? 'Seuil enregistré. Les prochaines analyses l’utiliseront.'
               : 'Threshold saved. The next analyses will use it.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const submitCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const payload = upsertFromDraft(cropDraft);
    try {
      if (editingCrop) {
        const saved = await adminApi.updateCrop(editingCrop, payload);
        setCrops(list => list.map(c => (c.id === saved.id ? saved : c)));
      } else {
        const created = await adminApi.createCrop(payload);
        setCrops(list => [...list, created]);
      }
      setEditingCrop(null);
      setCropDraft(BLANK_CROP);
      flash(fr ? 'Catalogue mis à jour.' : 'Catalogue updated.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const removeCrop = async (crop: CropView) => {
    setError('');
    try {
      await adminApi.deleteCrop(crop.id);
      setCrops(list => list.filter(c => c.id !== crop.id));
      setSelectedCropId(id => (id === crop.id ? null : id));
      flash(fr ? 'Culture supprimée.' : 'Crop deleted.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const editSelectedCrop = () => {
    const crop = crops.find(c => c.id === selectedCropId);
    if (!crop) return;
    setEditingCrop(crop.id);
    setCropDraft(draftFromCrop(crop));
  };

  const deleteSelectedCrop = () => {
    const crop = crops.find(c => c.id === selectedCropId);
    if (crop) removeCrop(crop);
  };

  const saveSelectedThreshold = () => {
    const threshold = thresholds.find(t => t.id === selectedThresholdId);
    if (threshold) saveThreshold(threshold);
  };

  return (
    <>
      <h1 className="text-2xl font-black text-ink mb-1">
        {fr ? 'Seuils & cultures' : 'Thresholds & crops'}
      </h1>
      <p className="text-muted mb-6">
        {fr ? "Ces valeurs pilotent la notation du sol et le score des cultures : le worker les relit à chaque analyse."
            : 'These values drive the soil ratings and crop scores: the worker re-reads them for every analysis.'}
      </p>

      {message && (
        <p className="rounded-xl bg-vert-clair text-foret font-semibold px-4 py-3 mb-4">{message}</p>
      )}
      {error && (
        <p className="rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3 mb-4">{error}</p>
      )}

      <section className="mb-10">
        <h2 className="text-lg font-black text-ink mb-3">
          {fr ? 'Seuils agronomiques' : 'Agronomic thresholds'}
        </h2>

        <div className="flex items-center gap-3 mb-3">
          <button className="btn btn-vert" disabled={!selectedThresholdId} onClick={saveSelectedThreshold}>
            {fr ? 'Enregistrer' : 'Save'}
          </button>
          {!selectedThresholdId && (
            <span className="text-xs text-muted">
              {fr ? 'Sélectionnez une ligne pour l’enregistrer.' : 'Select a row to save it.'}
            </span>
          )}
        </div>

        <div className="card p-0 overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead>
              <tr className="bg-foret text-white text-left">
                <th className="px-4 py-3" />
                <th className="px-4 py-3 font-bold">{fr ? 'Élément' : 'Element'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Unité' : 'Unit'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Faible ≤' : 'Low ≤'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Passable ≤' : 'Acceptable ≤'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Sens' : 'Direction'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Optimum min' : 'Optimal min'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Optimum max' : 'Optimal max'}</th>
              </tr>
            </thead>
            <tbody>
              {thresholds.map(threshold => (
                <tr key={threshold.id}
                  className={`border-b border-ligne last:border-0 ${selectedThresholdId === threshold.id ? 'bg-vert-clair' : ''}`}>
                  <td className="px-4 py-3">
                    <input type="radio" name="threshold-select" aria-label={fr ? 'Sélectionner' : 'Select'}
                      checked={selectedThresholdId === threshold.id}
                      onChange={() => setSelectedThresholdId(threshold.id)} />
                  </td>
                  <td className="px-4 py-3 font-bold text-ink">{label(threshold.element)}</td>
                  <td className="px-4 py-3 text-muted">{threshold.unit || '—'}</td>
                  <td className="px-4 py-3">
                    <Num value={threshold.lowMax}
                      onChange={v => patch(setThresholds, threshold.id, { lowMax: v })} />
                  </td>
                  <td className="px-4 py-3">
                    <Num value={threshold.acceptableMax}
                      onChange={v => patch(setThresholds, threshold.id, { acceptableMax: v })} />
                  </td>
                  <td className="px-4 py-3">
                    <select
                      className="border border-ligne rounded-lg px-2 py-1 text-sm"
                      value={threshold.direction}
                      onChange={e => patch(setThresholds, threshold.id, { direction: e.target.value })}
                    >
                      {DIRECTIONS.map(d => <option key={d} value={d}>{label(d)}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <Num value={threshold.optimalMin} nullable
                      onChange={v => patch(setThresholds, threshold.id, { optimalMin: v })} />
                  </td>
                  <td className="px-4 py-3">
                    <Num value={threshold.optimalMax} nullable
                      onChange={v => patch(setThresholds, threshold.id, { optimalMax: v })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-black text-ink mb-3">
          {fr ? 'Catalogue de cultures' : 'Crop catalogue'}
        </h2>

        <form onSubmit={submitCrop} className="card mb-4 grid gap-4 md:grid-cols-4 items-end">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">{fr ? 'Nom' : 'Name'}</span>
            <input required value={cropDraft.name}
              onChange={e => setCropDraft(d => ({ ...d, name: e.target.value }))}
              className="border border-ligne rounded-xl px-3 py-2 text-sm" placeholder="Sorghum" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">{fr ? 'Catégorie' : 'Category'}</span>
            <select value={cropDraft.category}
              onChange={e => setCropDraft(d => ({ ...d, category: e.target.value }))}
              className="border border-ligne rounded-xl px-3 py-2 text-sm">
              {CATEGORIES.map(c => <option key={c} value={c}>{label(c)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">{fr ? 'pH min' : 'pH min'}</span>
            <input required type="number" step="0.1" value={cropDraft.phMin}
              onChange={e => setCropDraft(d => ({ ...d, phMin: Number(e.target.value) }))}
              className="border border-ligne rounded-xl px-3 py-2 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">{fr ? 'pH max' : 'pH max'}</span>
            <input required type="number" step="0.1" value={cropDraft.phMax}
              onChange={e => setCropDraft(d => ({ ...d, phMax: Number(e.target.value) }))}
              className="border border-ligne rounded-xl px-3 py-2 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">{fr ? 'Besoin en eau' : 'Water need'}</span>
            <select value={cropDraft.water}
              onChange={e => setCropDraft(d => ({ ...d, water: e.target.value }))}
              className="border border-ligne rounded-xl px-3 py-2 text-sm">
              {WATER_LEVELS.map(w => <option key={w} value={w}>{label(w)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">{fr ? 'Temp. min (°C)' : 'Min temp (°C)'}</span>
            <input type="number" value={cropDraft.tempMinC}
              onChange={e => setCropDraft(d => ({ ...d, tempMinC: e.target.value === '' ? '' : Number(e.target.value) }))}
              className="border border-ligne rounded-xl px-3 py-2 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">{fr ? 'Temp. max (°C)' : 'Max temp (°C)'}</span>
            <input type="number" value={cropDraft.tempMaxC}
              onChange={e => setCropDraft(d => ({ ...d, tempMaxC: e.target.value === '' ? '' : Number(e.target.value) }))}
              className="border border-ligne rounded-xl px-3 py-2 text-sm" />
          </label>
          <div className="flex gap-2 md:col-span-4">
            <button className="btn btn-vert">
              {editingCrop ? (fr ? 'Mettre à jour' : 'Update') : (fr ? '+ Ajouter' : '+ Add')}
            </button>
            {editingCrop && (
              <button type="button" className="btn btn-ghost"
                onClick={() => { setEditingCrop(null); setCropDraft(BLANK_CROP); }}>
                {fr ? 'Annuler' : 'Cancel'}
              </button>
            )}
          </div>
        </form>

        <div className="flex items-center gap-3 mb-3">
          <button className="btn btn-ghost" disabled={!selectedCropId} onClick={editSelectedCrop}>
            {fr ? 'Modifier la sélection' : 'Edit selection'}
          </button>
          <button className="text-[#B3261E] font-bold hover:underline disabled:opacity-40 disabled:hover:no-underline"
            disabled={!selectedCropId} onClick={deleteSelectedCrop}>
            {fr ? 'Supprimer la sélection' : 'Delete selection'}
          </button>
          {!selectedCropId && (
            <span className="text-xs text-muted">
              {fr ? 'Sélectionnez une culture pour la modifier ou la supprimer.'
                  : 'Select a crop to edit or delete it.'}
            </span>
          )}
        </div>

        <div className="card p-0 overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead>
              <tr className="bg-foret text-white text-left">
                <th className="px-4 py-3" />
                <th className="px-4 py-3 font-bold">{fr ? 'Culture' : 'Crop'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Catégorie' : 'Category'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'pH min' : 'pH min'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'pH max' : 'pH max'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Eau' : 'Water'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Temp. min' : 'Min temp'}</th>
                <th className="px-4 py-3 font-bold">{fr ? 'Temp. max' : 'Max temp'}</th>
              </tr>
            </thead>
            <tbody>
              {crops.map(crop => (
                  <tr key={crop.id}
                    className={`border-b border-ligne last:border-0 ${selectedCropId === crop.id ? 'bg-vert-clair' : ''}`}>
                    <td className="px-4 py-3">
                      <input type="radio" name="crop-select" aria-label={fr ? 'Sélectionner' : 'Select'}
                        checked={selectedCropId === crop.id}
                        onChange={() => setSelectedCropId(crop.id)} />
                    </td>
                    <td className="px-4 py-3 font-bold text-ink">{crop.name}</td>
                    <td className="px-4 py-3">{label(crop.category)}</td>
                    <td className="px-4 py-3 text-muted">{crop.phMin}</td>
                    <td className="px-4 py-3 text-muted">{crop.phMax}</td>
                    <td className="px-4 py-3 text-muted">{label(crop.water)}</td>
                    <td className="px-4 py-3 text-muted">{crop.tempMinC ?? '—'}</td>
                    <td className="px-4 py-3 text-muted">{crop.tempMaxC ?? '—'}</td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function patch(
  setter: React.Dispatch<React.SetStateAction<ThresholdView[]>>,
  id: string,
  changes: Partial<ThresholdView>,
) {
  setter(list => list.map(item => (item.id === id ? { ...item, ...changes } : item)));
}

function Num({ value, onChange, nullable }: {
  value: number | null; onChange: (v: any) => void; nullable?: boolean;
}) {
  return (
    <input
      type="number" step="0.001"
      value={value ?? ''}
      onChange={e => {
        const raw = e.target.value;
        if (raw === '') { onChange(nullable ? null : 0); return; }
        onChange(Number(raw));
      }}
      className="border border-ligne rounded-lg px-2 py-1 w-24 text-sm"
    />
  );
}

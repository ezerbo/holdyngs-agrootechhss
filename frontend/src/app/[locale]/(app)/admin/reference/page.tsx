'use client';
import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { adminApi } from '@/lib/api';
import type { CropUpsert, CropView, Page, ThresholdView } from '@/lib/types';
import Modal from '@/components/ui/Modal';
import Pagination from '@/components/ui/Pagination';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { usePageParam } from '@/lib/usePageParam';

const PAGE_SIZE = 10;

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

/** Mirrors AdminService.validate on the server; returns the message key of the broken rule. */
function thresholdProblem(d: ThresholdView): string | null {
  if (d.direction === 'RANGE') {
    if (d.optimalMin == null || d.optimalMax == null) return 'ruleRangeNeedsOptimum';
    if (!(d.lowMax <= d.optimalMin && d.optimalMin <= d.optimalMax && d.optimalMax <= d.acceptableMax))
      return 'ruleRangeOrder';
    return null;
  }
  return d.lowMax < d.acceptableMax ? null : 'ruleLowBelowAcceptable';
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
  const t = useTranslations('reference');
  const c = useTranslations('common');

  const [thresholds, setThresholds] = useState<Page<ThresholdView> | null>(null);
  const [crops, setCrops] = useState<Page<CropView> | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [selectedThresholdId, setSelectedThresholdId] = useState<string | null>(null);
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);

  // Dialog state: the row being edited (a copy, so cancelling leaves the table untouched).
  const [thresholdDraft, setThresholdDraft] = useState<ThresholdView | null>(null);
  const [cropDialog, setCropDialog] = useState<{ id: string | null; draft: CropDraft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<CropView | null>(null);
  const [thresholdPage, setThresholdPage] = usePageParam('thresholds');
  const [cropPage, setCropPage] = usePageParam('crops');

  const loadThresholds = useCallback((page: number) => {
    adminApi.thresholds({ page, size: PAGE_SIZE }).then(setThresholds).catch(e => setError(e.message));
  }, []);
  const loadCrops = useCallback((page: number) => {
    adminApi.crops({ page, size: PAGE_SIZE }).then(setCrops).catch(e => setError(e.message));
  }, []);

  useEffect(() => { loadThresholds(thresholdPage); }, [loadThresholds, thresholdPage]);
  useEffect(() => { loadCrops(cropPage); }, [loadCrops, cropPage]);

  const flash = (text: string) => {
    setMessage(text);
    setTimeout(() => setMessage(''), 2500);
  };

  // ---- thresholds ----
  const openThreshold = (id: string | null = selectedThresholdId) => {
    const row = thresholds?.items.find(x => x.id === id);
    if (!row) return;
    setSelectedThresholdId(row.id);
    setDialogError('');
    setThresholdDraft({ ...row });
  };

  const saveThreshold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thresholdDraft) return;
    const problem = thresholdProblem(thresholdDraft);
    if (problem) { setDialogError(t(problem)); return; }
    setSaving(true);
    setDialogError('');
    try {
      const saved = await adminApi.updateThreshold(thresholdDraft.id, {
        lowMax: thresholdDraft.lowMax, acceptableMax: thresholdDraft.acceptableMax,
        direction: thresholdDraft.direction,
        optimalMin: thresholdDraft.optimalMin, optimalMax: thresholdDraft.optimalMax,
      });
      setThresholds(p => p && { ...p, items: p.items.map(x => (x.id === saved.id ? saved : x)) });
      setThresholdDraft(null);
      flash(t('thresholdSaved'));
    } catch (err) {
      setDialogError(apiMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ---- crops ----
  const openNewCrop = () => {
    setDialogError('');
    setCropDialog({ id: null, draft: BLANK_CROP });
  };

  const openCrop = (id: string | null = selectedCropId) => {
    const crop = crops?.items.find(x => x.id === id);
    if (!crop) return;
    setSelectedCropId(crop.id);
    setDialogError('');
    setCropDialog({ id: crop.id, draft: draftFromCrop(crop) });
  };

  const setDraft = (changes: Partial<CropDraft>) =>
    setCropDialog(d => d && { ...d, draft: { ...d.draft, ...changes } });

  const submitCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cropDialog) return;
    setSaving(true);
    setDialogError('');
    const payload = upsertFromDraft(cropDialog.draft);
    try {
      if (cropDialog.id) {
        const saved = await adminApi.updateCrop(cropDialog.id, payload);
        setCrops(p => p && { ...p, items: p.items.map(x => (x.id === saved.id ? saved : x)) });
      } else {
        await adminApi.createCrop(payload);
        loadCrops(cropPage);   // the server decides where it sorts
      }
      setCropDialog(null);
      flash(t('cropSaved'));
    } catch (err) {
      setDialogError(apiMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const deleteCrop = async () => {
    const crop = confirmDelete;
    if (!crop) return;
    setError('');
    setSaving(true);
    try {
      await adminApi.deleteCrop(crop.id);
      setSelectedCropId(null);
      // Step back a page if this emptied the last one.
      if (crops && crops.items.length === 1 && crops.page > 0) setCropPage(crops.page - 1);
      else loadCrops(cropPage);
      flash(t('cropDeleted'));
    } catch (e) {
      setError(apiMessage(e));
    } finally {
      setSaving(false);
      setConfirmDelete(null);
    }
  };

  // Selection only counts if the row is on the page being shown.
  const selectedCrop = crops?.items.find(x => x.id === selectedCropId) ?? null;
  const selectedThreshold = thresholds?.items.find(x => x.id === selectedThresholdId) ?? null;

  const cancelButton = (onClick: () => void) => (
    <button type="button" className="btn btn-ghost btn-icon" onClick={onClick}>
      <X size={16} aria-hidden /> {c('cancel')}
    </button>
  );
  const saveButton = (form: string) => (
    <button type="submit" form={form} className="btn btn-vert btn-icon" disabled={saving}>
      <Save size={16} aria-hidden /> {saving ? c('saving') : c('save')}
    </button>
  );

  const rowClass = (selected: boolean) =>
    `border-b border-ligne last:border-0 cursor-pointer select-none hover:bg-fond ${selected ? '!bg-vert-clair' : ''}`;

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
        <p role="status" className="rounded-xl bg-vert-clair text-foret font-semibold px-4 py-3 mb-4">{message}</p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3 mb-4">{error}</p>
      )}

      <section className="mb-10">
        <h2 className="text-lg font-black text-ink mb-3">
          {fr ? 'Seuils agronomiques' : 'Agronomic thresholds'}
        </h2>

        <div className="flex items-center gap-3 mb-3 flex-wrap">
          <button className="btn btn-vert btn-icon" disabled={!selectedThreshold} onClick={() => openThreshold()}>
            <Pencil size={16} aria-hidden /> {c('edit')}
          </button>
          <span className="text-xs text-muted">{t('thresholdsHint')}</span>
        </div>

        <div className="card p-0 overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead>
              <tr className="bg-foret text-white text-left">
                <th className="px-4 py-3 w-10"><span className="sr-only">{c('select')}</span></th>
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
              {thresholds?.items.map(threshold => (
                <tr key={threshold.id} className={rowClass(selectedThresholdId === threshold.id)}
                  aria-selected={selectedThresholdId === threshold.id}
                  onClick={() => setSelectedThresholdId(threshold.id)}
                  onDoubleClick={() => openThreshold(threshold.id)}>
                  <td className="px-4 py-3">
                    <input type="radio" name="threshold-select" aria-label={`${c('select')} ${label(threshold.element)}`}
                      checked={selectedThresholdId === threshold.id}
                      onChange={() => setSelectedThresholdId(threshold.id)} />
                  </td>
                  <td className="px-4 py-3 font-bold text-ink">{label(threshold.element)}</td>
                  <td className="px-4 py-3 text-muted">{threshold.unit || '—'}</td>
                  <td className="px-4 py-3">{threshold.lowMax}</td>
                  <td className="px-4 py-3">{threshold.acceptableMax}</td>
                  <td className="px-4 py-3">{label(threshold.direction)}</td>
                  <td className="px-4 py-3 text-muted">{threshold.optimalMin ?? '—'}</td>
                  <td className="px-4 py-3 text-muted">{threshold.optimalMax ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination data={thresholds} onChange={p => { setSelectedThresholdId(null); setThresholdPage(p); }} className="mt-3" />
      </section>

      <section>
        <h2 className="text-lg font-black text-ink mb-3">
          {fr ? 'Catalogue de cultures' : 'Crop catalogue'}
        </h2>

        <div className="flex items-center gap-3 mb-3 flex-wrap">
          <button className="btn btn-vert btn-icon" onClick={openNewCrop}>
            <Plus size={16} aria-hidden /> {c('add')}
          </button>
          <button className="btn btn-ghost btn-icon" disabled={!selectedCrop} onClick={() => openCrop()}>
            <Pencil size={16} aria-hidden /> {c('edit')}
          </button>
          <button className="btn btn-danger btn-icon" disabled={!selectedCrop}
            onClick={() => setConfirmDelete(selectedCrop)}>
            <Trash2 size={16} aria-hidden /> {c('delete')}
          </button>
          {!selectedCrop && <span className="text-xs text-muted">{t('cropsHint')}</span>}
        </div>

        <div className="card p-0 overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead>
              <tr className="bg-foret text-white text-left">
                <th className="px-4 py-3 w-10"><span className="sr-only">{c('select')}</span></th>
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
              {crops?.items.map(crop => (
                <tr key={crop.id} className={rowClass(selectedCropId === crop.id)}
                  aria-selected={selectedCropId === crop.id}
                  onClick={() => setSelectedCropId(crop.id)}
                  onDoubleClick={() => openCrop(crop.id)}>
                  <td className="px-4 py-3">
                    <input type="radio" name="crop-select" aria-label={`${c('select')} ${crop.name}`}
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
        <Pagination data={crops} onChange={p => { setSelectedCropId(null); setCropPage(p); }} className="mt-3" />
      </section>

      <ConfirmDialog open={!!confirmDelete} busy={saving}
        title={t('deleteTitle')}
        message={confirmDelete ? t('confirmDelete', { name: confirmDelete.name }) : ''}
        onConfirm={deleteCrop} onCancel={() => setConfirmDelete(null)} />

      {/* ---- threshold dialog ---- */}
      <Modal open={!!thresholdDraft} onClose={() => setThresholdDraft(null)}
        title={thresholdDraft ? t('editThreshold', { element: label(thresholdDraft.element) }) : ''}
        footer={<>{cancelButton(() => setThresholdDraft(null))}{saveButton('threshold-form')}</>}>
        {thresholdDraft && (
          <form id="threshold-form" onSubmit={saveThreshold} className="grid gap-4 sm:grid-cols-2">
            {dialogError && <DialogError text={dialogError} />}
            {thresholdDraft.direction === 'RANGE' && (
              <p className="sm:col-span-2 text-xs text-muted">{t('rangeHint')}</p>
            )}
            <label className="field">
              <span>{fr ? 'Faible ≤' : 'Low ≤'}{thresholdDraft.unit ? ` (${thresholdDraft.unit})` : ''}</span>
              <Num value={thresholdDraft.lowMax} required
                onChange={v => setThresholdDraft(d => d && { ...d, lowMax: v })} />
            </label>
            <label className="field">
              <span>{fr ? 'Passable ≤' : 'Acceptable ≤'}{thresholdDraft.unit ? ` (${thresholdDraft.unit})` : ''}</span>
              <Num value={thresholdDraft.acceptableMax} required
                onChange={v => setThresholdDraft(d => d && { ...d, acceptableMax: v })} />
            </label>
            <label className="field sm:col-span-2">
              <span>{fr ? 'Sens' : 'Direction'}</span>
              <select className="input" value={thresholdDraft.direction}
                onChange={e => setThresholdDraft(d => d && { ...d, direction: e.target.value })}>
                {DIRECTIONS.map(d => <option key={d} value={d}>{label(d)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{fr ? 'Optimum min' : 'Optimal min'}</span>
              <Num value={thresholdDraft.optimalMin} nullable required={thresholdDraft.direction === 'RANGE'}
                onChange={v => setThresholdDraft(d => d && { ...d, optimalMin: v })} />
            </label>
            <label className="field">
              <span>{fr ? 'Optimum max' : 'Optimal max'}</span>
              <Num value={thresholdDraft.optimalMax} nullable required={thresholdDraft.direction === 'RANGE'}
                onChange={v => setThresholdDraft(d => d && { ...d, optimalMax: v })} />
            </label>
          </form>
        )}
      </Modal>

      {/* ---- crop dialog (add + edit) ---- */}
      <Modal open={!!cropDialog} onClose={() => setCropDialog(null)} wide
        title={cropDialog?.id ? t('editCrop', { name: cropDialog.draft.name }) : t('addCrop')}
        footer={<>{cancelButton(() => setCropDialog(null))}{saveButton('crop-form')}</>}>
        {cropDialog && (
          <form id="crop-form" onSubmit={submitCrop} className="grid gap-4 sm:grid-cols-2">
            {dialogError && <DialogError text={dialogError} />}
            {cropDialog.id && cropDialog.draft.name !== crops?.items.find(x => x.id === cropDialog.id)?.name && (
              <p role="status" className="sm:col-span-2 rounded-xl bg-[#FFF4E0] text-[#B26A00] font-semibold px-4 py-3 text-sm">
                {t('renameWarning')}
              </p>
            )}
            <label className="field">
              <span>{fr ? 'Nom' : 'Name'}</span>
              <input required value={cropDialog.draft.name} className="input" placeholder="Sorghum"
                onChange={e => setDraft({ name: e.target.value })} />
            </label>
            <label className="field">
              <span>{fr ? 'Catégorie' : 'Category'}</span>
              <select value={cropDialog.draft.category} className="input"
                onChange={e => setDraft({ category: e.target.value })}>
                {CATEGORIES.map(x => <option key={x} value={x}>{label(x)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>pH min</span>
              <input required type="number" step="0.1" min={0} max={14} value={cropDialog.draft.phMin} className="input"
                onChange={e => setDraft({ phMin: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>pH max</span>
              <input required type="number" step="0.1" min={0} max={14} value={cropDialog.draft.phMax} className="input"
                onChange={e => setDraft({ phMax: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>{fr ? 'Besoin en eau' : 'Water need'}</span>
              <select value={cropDialog.draft.water} className="input"
                onChange={e => setDraft({ water: e.target.value })}>
                {WATER_LEVELS.map(w => <option key={w} value={w}>{label(w)}</option>)}
              </select>
            </label>
            <span className="hidden sm:block" />
            <label className="field">
              <span>{fr ? 'Temp. min (°C)' : 'Min temp (°C)'}</span>
              <input type="number" value={cropDialog.draft.tempMinC} className="input"
                onChange={e => setDraft({ tempMinC: e.target.value === '' ? '' : Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>{fr ? 'Temp. max (°C)' : 'Max temp (°C)'}</span>
              <input type="number" value={cropDialog.draft.tempMaxC} className="input"
                onChange={e => setDraft({ tempMaxC: e.target.value === '' ? '' : Number(e.target.value) })} />
            </label>
          </form>
        )}
      </Modal>
    </>
  );
}

function apiMessage(e: unknown): string {
  return (e as Error).message;
}

function DialogError({ text }: { text: string }) {
  return (
    <p role="alert" className="sm:col-span-2 rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3 text-sm">
      {text}
    </p>
  );
}

function Num({ value, onChange, nullable, required }: {
  value: number | null; onChange: (v: any) => void; nullable?: boolean; required?: boolean;
}) {
  return (
    <input
      type="number" step="any" required={required}
      value={value ?? ''}
      onChange={e => {
        const raw = e.target.value;
        if (raw === '') { onChange(nullable ? null : 0); return; }
        onChange(Number(raw));
      }}
      className="input"
    />
  );
}

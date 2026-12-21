import type { ApiClient } from '../api/client';
import type { CropView } from '../api/types';
import type { Locale } from '../i18n/translate';

/**
 * The catalogue comes from GET /api/crops (admin-managed). This copy of the web app's list
 * is only a fallback for an older backend or a failed request, so the form still works.
 */
export const FALLBACK_CROPS: CropView[] = [
  { name: 'Maize', category: 'CEREAL' }, { name: 'Sorghum', category: 'CEREAL' },
  { name: 'Millet', category: 'CEREAL' }, { name: 'Rice', category: 'CEREAL' },
  { name: 'Cowpea', category: 'LEGUME' }, { name: 'Groundnut', category: 'LEGUME' },
  { name: 'Soybean', category: 'LEGUME' }, { name: 'Common Bean', category: 'LEGUME' },
  { name: 'Tomato', category: 'MARKET_GARDEN' }, { name: 'Onion', category: 'MARKET_GARDEN' },
  { name: 'Cabbage', category: 'MARKET_GARDEN' }, { name: 'Lettuce', category: 'MARKET_GARDEN' },
  { name: 'Mango', category: 'FRUIT' }, { name: 'Cashew', category: 'FRUIT' },
  { name: 'Citrus', category: 'FRUIT' }, { name: 'Papaya', category: 'FRUIT' },
];

export const CATEGORY_ORDER = ['CEREAL', 'LEGUME', 'MARKET_GARDEN', 'FRUIT'];

/** French display names (crop names are stored in English, as the web app sends them). */
const FR: Record<string, string> = {
  Maize: 'Maïs', Sorghum: 'Sorgho', Millet: 'Mil', Rice: 'Riz', Cowpea: 'Niébé',
  Groundnut: 'Arachide', Soybean: 'Soja', 'Common Bean': 'Haricot', Tomato: 'Tomate',
  Onion: 'Oignon', Cabbage: 'Chou', Lettuce: 'Laitue', Mango: 'Manguier',
  Cashew: 'Anacardier', Citrus: 'Agrumes', Papaya: 'Papayer', Okra: 'Gombo',
  Sesame: 'Sésame', Cotton: 'Coton', Cassava: 'Manioc', Yam: 'Igname', Pepper: 'Piment',
  Eggplant: 'Aubergine', Watermelon: 'Pastèque', 'Sweet Potato': 'Patate douce',
};

export const cropLabel = (name: string, locale: Locale) => (locale === 'fr' ? FR[name] ?? name : name);

export async function loadCrops(api: ApiClient): Promise<CropView[]> {
  try {
    const list = await api.crops.list();
    return list.length ? list : FALLBACK_CROPS;
  } catch {
    return FALLBACK_CROPS;
  }
}

export function groupByCategory(crops: CropView[]): [string, CropView[]][] {
  const groups = new Map<string, CropView[]>();
  for (const c of crops) groups.set(c.category, [...(groups.get(c.category) ?? []), c]);
  const known = CATEGORY_ORDER.filter(k => groups.has(k));
  const other = [...groups.keys()].filter(k => !CATEGORY_ORDER.includes(k));
  return [...known, ...other].map(k => [k, groups.get(k)!]);
}

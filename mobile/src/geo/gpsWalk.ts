import { areaHa, distanceM, perimeterM, simplify, type LatLng } from './polygon';

/**
 * GPS walk: the farmer walks the boundary and the phone records positions.
 * A pure reducer so the filtering rules are unit-tested without a device.
 */
export type Fix = LatLng & { accuracy: number | null; timestamp: number };

export type WalkState = {
  status: 'idle' | 'walking' | 'paused' | 'done';
  track: LatLng[];       // accepted fixes, in walking order
  rejected: number;      // fixes dropped for poor accuracy
  last: Fix | null;      // most recent fix, accepted or not (for the "you are here" dot)
};

export type WalkConfig = {
  /** Ignore fixes less accurate than this (metres). Phones in open fields usually do 3–10 m; worse than 15 m is noise at field scale. */
  maxAccuracyM: number;
  /** Only record a new vertex after moving at least this far (metres) — suppresses jitter. */
  minStepM: number;
};

export const DEFAULT_WALK: WalkConfig = { maxAccuracyM: 15, minStepM: 2 };

export type WalkAction =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'fix'; fix: Fix }
  | { type: 'undo' }
  | { type: 'finish' }
  | { type: 'reset' }
  /** Resume a walk persisted on the device (crash, app killed, phone call...). */
  | { type: 'restore'; track: LatLng[] };

export const initialWalk: WalkState = { status: 'idle', track: [], rejected: 0, last: null };

export function walkReducer(state: WalkState, action: WalkAction, cfg: WalkConfig = DEFAULT_WALK): WalkState {
  switch (action.type) {
    case 'start':
      return { ...initialWalk, status: 'walking', last: state.last };
    case 'pause':
      return state.status === 'walking' ? { ...state, status: 'paused' } : state;
    case 'resume':
      return state.status === 'paused' ? { ...state, status: 'walking' } : state;
    case 'fix': {
      const fix = action.fix;
      if (state.status !== 'walking') return { ...state, last: fix };
      if (fix.accuracy != null && fix.accuracy > cfg.maxAccuracyM) {
        return { ...state, last: fix, rejected: state.rejected + 1 };
      }
      const prev = state.track[state.track.length - 1];
      const point = { lat: fix.lat, lng: fix.lng };
      if (prev && distanceM(prev, point) < cfg.minStepM) return { ...state, last: fix };
      return { ...state, last: fix, track: [...state.track, point] };
    }
    case 'undo':
      return { ...state, track: state.track.slice(0, -1) };
    case 'finish':
      return state.track.length ? { ...state, status: 'done' } : state;
    case 'reset':
      return { ...initialWalk, last: state.last };
    case 'restore':
      return action.track.length ? { ...initialWalk, status: 'paused', track: action.track, last: state.last } : state;
  }
}

/** Live figures shown while walking. */
export function walkStats(state: WalkState) {
  const t = state.track;
  return {
    points: t.length,
    walkedM: perimeterM(t, false),
    areaHa: areaHa(t),
    /** How far the farmer still is from where they started (to close the loop). */
    toStartM: t.length > 1 && state.last ? distanceM(state.last, t[0]) : null,
  };
}

/** The outline sent to the API: corners only, so the polygon stays small and clean. */
export function walkOutline(state: WalkState, toleranceM = 1.5): LatLng[] {
  return simplify(state.track, toleranceM);
}

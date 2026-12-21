/** Design tokens from frontend/tailwind.config.js and frontend/src/app/globals.css. */
export const colors = {
  foret: '#14532D',
  vert: '#1E7A3C',
  vertClair: '#E8F3EA',
  om: '#FF7900',
  soleil: '#F5A623',
  fond: '#F4F7F4',
  ligne: '#E1E8E1',
  ink: '#1F2937',
  muted: '#5B6672',
  white: '#FFFFFF',
  dangerBg: '#FDECEC',
  dangerFg: '#B3261E',
  warnBg: '#FFF4E0',
  warnFg: '#B26A00',
  me: '#1D4ED8',
};

/** `.chip-*` from globals.css: done = green, run = amber, wait = red. */
export const chip = {
  done: { bg: colors.vertClair, fg: colors.foret },
  run: { bg: colors.warnBg, fg: colors.warnFg },
  wait: { bg: colors.dangerBg, fg: colors.dangerFg },
};

export const statusChip: Record<string, keyof typeof chip> = {
  DONE: 'done', RUNNING: 'run', QUEUED: 'run', AWAITING_PAYMENT: 'wait', FAILED: 'wait',
};
export const ratingChip: Record<string, keyof typeof chip> = { GOOD: 'done', ACCEPTABLE: 'run', LOW: 'wait' };
export const verdictChip: Record<string, keyof typeof chip> = {
  RECOMMENDED: 'done', POSSIBLE_WITH_AMENDMENTS: 'run', NOT_ADVISED: 'wait',
};

export const radius = { card: 16, input: 12, pill: 999 };

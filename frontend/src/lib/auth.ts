const ok = () => typeof document !== 'undefined';

function getCookie(name: string): string | null {
  if (!ok()) return null;
  const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}

export const getEmail  = (): string | null => getCookie('hss_ui') || null;
export const isAuthed  = (): boolean => !!getCookie('hss_ui');

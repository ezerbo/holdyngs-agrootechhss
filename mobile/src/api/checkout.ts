/**
 * The mock gateway (PAYMENT_GATEWAY=mock) returns a URL to the web app's `/pay/mock`
 * screen. The mobile app shows its own native equivalent instead of a browser page.
 * Any other URL is a real aggregator checkout and is opened in the system browser.
 */
export type MockCheckout = { ref: string; analysisId: string | null; amount: number | null };

export function parseMockCheckout(paymentUrl: string): MockCheckout | null {
  const m = /^[a-z]+:\/\/[^/]+\/(?:[a-z]{2}\/)?pay\/mock(?:\?(.*))?$/i.exec(paymentUrl.trim());
  if (!m) return null;
  const params = new Map<string, string>();
  for (const pair of (m[1] ?? '').split('&')) {
    if (!pair) continue;
    const [k, v = ''] = pair.split('=');
    params.set(decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' ')));
  }
  const ref = params.get('ref');
  if (!ref) return null;
  const amount = params.has('amount') ? Number(params.get('amount')) : NaN;
  return {
    ref,
    analysisId: params.get('analysis') ?? null,
    amount: Number.isFinite(amount) ? amount : null,
  };
}

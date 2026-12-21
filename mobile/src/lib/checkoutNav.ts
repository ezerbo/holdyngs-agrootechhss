import * as WebBrowser from 'expo-web-browser';
import { parseMockCheckout } from '../api/checkout';
import type { StoredSession } from './payments';

type Nav = { push: (href: any) => void; replace: (href: any) => void };

/**
 * Sends the farmer to the checkout. The dev mock gateway gets the app's native stand-in for
 * the web `/pay/mock` page; a real aggregator URL opens in the system browser. Either way
 * the analysis screen then polls: only the server-side webhook marks a payment PAID, so
 * nothing the browser returns is trusted.
 */
export async function openCheckout(router: Nav, s: StoredSession) {
  const mock = parseMockCheckout(s.paymentUrl);
  if (mock) {
    router.push({
      pathname: '/pay/mock',
      params: { ref: mock.ref, analysis: mock.analysisId ?? s.analysisId, amount: String(mock.amount ?? s.amountFcfa) },
    });
    return;
  }
  await WebBrowser.openBrowserAsync(s.paymentUrl).catch(() => undefined);
  router.replace(`/analyses/${s.analysisId}`);
}

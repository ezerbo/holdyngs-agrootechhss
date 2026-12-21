import { parseMockCheckout } from '../src/api/checkout';
import { checkPhone, toE164 } from '../src/lib/phone';

describe('phone (signup)', () => {
  it('builds E.164 from the dial code, stripping spaces and the trunk 0', () => {
    expect(toE164('+226', '70 12 34 56')).toBe('+22670123456');
    expect(toE164('+225', '07 07-12.34.56')).toBe('+2250707123456'); // CI keeps its leading 0
    expect(checkPhone('+225', '07 07 12 34 56')).toEqual({ ok: true, e164: '+2250707123456' });
    expect(checkPhone('+226', '7012')).toEqual({ ok: false, reason: 'length' });
    expect(toE164('+226', '+221 77 123 45 67')).toBe('+221771234567');
  });
  it('accepts African numbers and rejects others', () => {
    expect(checkPhone('+226', '70123456')).toEqual({ ok: true, e164: '+22670123456' });
    expect(checkPhone('+226', '+33612345678')).toEqual({ ok: false, reason: 'notAfrican' });
    expect(checkPhone('+226', '+1 202 555 0100')).toEqual({ ok: false, reason: 'notAfrican' });
    expect(checkPhone('+226', '')).toEqual({ ok: false, reason: 'empty' });
    expect(checkPhone('+226', '70')).toEqual({ ok: false, reason: 'format' });
    expect(checkPhone('+226', '701234567')).toEqual({ ok: false, reason: 'length' });
  });
});

describe('mock checkout URL', () => {
  it('recognises the mock gateway URL (with or without locale)', () => {
    expect(parseMockCheckout('http://localhost:3000/fr/pay/mock?ref=OM-AB12&analysis=a-1&amount=45000'))
      .toEqual({ ref: 'OM-AB12', analysisId: 'a-1', amount: 45000 });
    expect(parseMockCheckout('http://x/pay/mock?ref=R')).toEqual({ ref: 'R', analysisId: null, amount: null });
  });
  it('treats anything else as a real checkout', () => {
    expect(parseMockCheckout('https://pay.orange.example/checkout?token=1')).toBeNull();
    expect(parseMockCheckout('http://localhost:3000/fr/pay/mock')).toBeNull();
  });
});

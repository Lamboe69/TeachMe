import { describe, expect, it } from 'vitest';
import { checkMobileMoneyPhone, networkForPhone, normalizeUgandanPhone, parseUgxAmount } from './mobileMoney';
import { csvCell, toCsv } from './csv';

describe('normalizeUgandanPhone', () => {
  it('accepts local, international and +international forms', () => {
    expect(normalizeUgandanPhone('0772123456')).toBe('+256772123456');
    expect(normalizeUgandanPhone('256772123456')).toBe('+256772123456');
    expect(normalizeUgandanPhone('+256 772-123 456')).toBe('+256772123456');
  });

  it('rejects malformed numbers', () => {
    expect(normalizeUgandanPhone('077212345')).toBeNull();
    expect(normalizeUgandanPhone('0412123456')).toBeNull();
    expect(normalizeUgandanPhone('+254712345678')).toBeNull();
  });
});

describe('checkMobileMoneyPhone', () => {
  it('detects the network from the prefix', () => {
    expect(networkForPhone('+256772123456')).toBe('MTN');
    expect(networkForPhone('+256752123456')).toBe('AIRTEL');
    expect(networkForPhone('+256712123456')).toBeNull();
  });

  it('rejects a clear network mismatch but stays permissive for unknown prefixes', () => {
    expect(checkMobileMoneyPhone('0752123456', 'MTN').ok).toBe(false);
    expect(checkMobileMoneyPhone('0772123456', 'AIRTEL').ok).toBe(false);
    expect(checkMobileMoneyPhone('0712123456', 'MTN')).toEqual({ ok: true, phone: '+256712123456' });
    expect(checkMobileMoneyPhone('0702123456', 'AIRTEL')).toEqual({ ok: true, phone: '+256702123456' });
  });
});

describe('parseUgxAmount', () => {
  it('strips thousands separators', () => {
    expect(parseUgxAmount('1,000')).toBe(1000);
    expect(parseUgxAmount('1.000')).toBe(1000);
    expect(parseUgxAmount('50 000')).toBe(50000);
    expect(parseUgxAmount('UGX 1,250,000')).toBe(1250000);
  });

  it('rejects decimals and junk', () => {
    expect(parseUgxAmount('1000.50')).toBeNull();
    expect(parseUgxAmount('1.5')).toBeNull();
    expect(parseUgxAmount('abc')).toBeNull();
    expect(parseUgxAmount('')).toBeNull();
  });
});

describe('csv', () => {
  it('neutralises formula injection', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+1')).toBe('"\'+1"');
    expect(csvCell('-5')).toBe('"\'-5"');
    expect(csvCell('@SUM')).toBe('"\'@SUM"');
    expect(csvCell('Mary')).toBe('"Mary"');
  });

  it('joins rows with CRLF', () => {
    expect(toCsv(['a', 'b'], [[1, null]])).toBe('"a","b"\r\n"1",""');
  });
});

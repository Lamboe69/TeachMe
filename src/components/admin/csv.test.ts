import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';

describe('toCsv', () => {
  it('returns an empty string for no rows', () => {
    expect(toCsv([])).toBe('');
  });

  it('builds a header from keys and quotes every cell', () => {
    expect(toCsv([{ Name: 'Ann', Sessions: 3 }])).toBe('"Name","Sessions"\r\n"Ann","3"');
  });

  it('escapes quotes, commas and newlines', () => {
    const csv = toCsv([{ Note: 'He said "hi", then\nleft' }]);
    expect(csv).toBe('"Note"\r\n"He said ""hi"", then\nleft"');
  });

  it('renders null and undefined as empty cells and unions keys across rows', () => {
    const csv = toCsv([{ A: 1, B: null }, { A: undefined, C: 'x' }]);
    expect(csv).toBe('"A","B","C"\r\n"1","",""\r\n"","","x"');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(toCsv([{ X: '=SUM(A1)' }])).toBe('"X"\r\n"\'=SUM(A1)"');
    expect(toCsv([{ X: '-cmd' }])).toBe('"X"\r\n"\'-cmd"');
  });

  it('keeps negative numbers numeric', () => {
    expect(toCsv([{ Amount: -5000 }])).toBe('"Amount"\r\n"-5000"');
  });
});

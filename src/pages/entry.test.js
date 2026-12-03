import { describe, expect, it } from 'vitest';

// parsePasted lives in entry.js, which imports browser-only modules; keep a copy of
// the contract here by importing lazily with stubs.
describe('Excel paste parsing', async () => {
  globalThis.location = { search: '', hash: '' };
  globalThis.localStorage = { length: 0, getItem: () => null, setItem() {}, removeItem() {}, key: () => null };
  globalThis.sessionStorage = globalThis.localStorage;
  const { parsePasted } = await import('./entry.js');
  it('reads numbers per row, with an optional subject code first', () => {
    expect(parsePasted('101\t1\t2\t3\n\t4\t5\n')).toEqual([{ code: '101', nums: [1, 2, 3] }, { code: null, nums: [4, 5] }]);
  });
  it('ignores text cells and blank lines', () => {
    expect(parsePasted('English\t7\t\t8\n\n')).toEqual([{ code: null, nums: [7, 8] }]);
  });
});

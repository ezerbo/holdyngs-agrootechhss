import { fetchAll, hasMore, normalizePage, pageQuery } from '../src/api/paging';

describe('paging', () => {
  it('wraps a bare array as a single page', () => {
    expect(normalizePage([1, 2])).toEqual({ items: [1, 2], page: 0, size: 2, totalElements: 2, totalPages: 1 });
  });
  it('reads the backend PageResponse', () => {
    const p = normalizePage({ items: [1], page: 0, size: 20, totalElements: 41, totalPages: 3 });
    expect(p.totalPages).toBe(3);
    expect(hasMore(p)).toBe(true);
  });
  it('reads a raw Spring Data page', () => {
    expect(normalizePage({ content: [1], number: 2, size: 1, totalElements: 3, totalPages: 3 }))
      .toEqual({ items: [1], page: 2, size: 1, totalElements: 3, totalPages: 3 });
  });
  it('rejects anything else', () => {
    expect(() => normalizePage({ foo: 1 })).toThrow();
  });
  it('builds the query string', () => {
    expect(pageQuery()).toBe('');
    expect(pageQuery({ page: 0, size: 20 })).toBe('?page=0&size=20');
  });
  it('walks every page', async () => {
    const pages = [[1, 2], [3, 4], [5]];
    const all = await fetchAll(async ({ page = 0 }) => ({ items: pages[page], page, size: 2, totalElements: 5, totalPages: 3 }), 2);
    expect(all).toEqual([1, 2, 3, 4, 5]);
  });
});

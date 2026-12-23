import { describe, expect, it } from 'vitest';
import { folderItems, type FolderRequirement } from './order';

const req = (id: string, stage: FolderRequirement['stage'], sortOrder: number, docs: ('PENDING' | 'ACCEPTED' | 'REJECTED')[] = [], required = true): FolderRequirement => ({
  id,
  stage,
  title: { az: id, de: id, en: id, ru: id },
  description: null,
  required,
  sortOrder,
  documents: docs.map((status) => ({ status })),
});

describe('folderItems', () => {
  const reqs = [req('b', 'INITIAL', 2), req('e1', 'EMBASSY', 1), req('a', 'INITIAL', 1, ['ACCEPTED']), req('c', 'INITIAL', 3, ['PENDING']), req('x', 'CONTRACT', 1)];

  it('orders by stage then sortOrder and numbers from 1', () => {
    const items = folderItems(reqs, 'EMBASSY_DOCUMENTS');
    expect(items.map((i) => [i.n, i.id])).toEqual([[1, 'a'], [2, 'b'], [3, 'c'], [4, 'e1']]);
  });

  it('hides embassy documents while they are locked for the client', () => {
    const items = folderItems(reqs, 'DOCUMENTS_PENDING');
    expect(items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('marks accepted documents and leaves the rest pending', () => {
    const items = folderItems(reqs, 'DOCUMENTS_REVIEW');
    expect(items.find((i) => i.id === 'a')?.accepted).toBe(true);
    expect(items.find((i) => i.id === 'c')?.accepted).toBe(false);
    expect(items.find((i) => i.id === 'c')?.state).toBe('review');
    expect(items.find((i) => i.id === 'b')?.state).toBe('waiting');
  });

  it('keeps the original order for equal sort orders and does not mutate the input', () => {
    const input = [req('p', 'INITIAL', 1), req('q', 'INITIAL', 1)];
    const copy = [...input];
    expect(folderItems(input, 'DOCUMENTS_PENDING').map((i) => i.id)).toEqual(['p', 'q']);
    expect(input).toEqual(copy);
  });

  it('returns an empty list when there are no requirements', () => {
    expect(folderItems([], 'DOCUMENTS_PENDING')).toEqual([]);
  });
});

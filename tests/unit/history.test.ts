import { describe, expect, it } from 'vitest';
import { listHistory, removeItems, savePaper, type Area } from '../../src/store/history';
import { nature } from './helpers';

const memory = (): Area => {
  const data: Record<string, any> = {};
  return { get: async (k) => ({ [k]: structuredClone(data[k]) }), set: async (v) => void Object.assign(data, structuredClone(v)) };
};

describe('history', () => {
  it('dedupes by id, newest first', async () => {
    const a = memory();
    await savePaper(nature, undefined, a);
    await savePaper({ ...nature, id: 'two' }, undefined, a);
    await savePaper(nature, undefined, a);
    expect((await listHistory(a)).map((i) => i.id)).toEqual([nature.id, 'two']);
  });
  it('caps at 500', async () => {
    const a = memory();
    for (let i = 0; i < 505; i++) await savePaper({ ...nature, id: `p${i}` }, undefined, a);
    const items = await listHistory(a);
    expect(items).toHaveLength(500);
    expect(items[0]!.id).toBe('p504');
  });
  it('never overwrites an edited entry with lookup data', async () => {
    const a = memory();
    await savePaper({ ...nature, title: 'My fix', edited: true }, undefined, a);
    await savePaper(nature, undefined, a);
    expect((await listHistory(a))[0]!.title).toBe('My fix');
  });
  it('replaces the old entry when an edit changes the id, and removes', async () => {
    const a = memory();
    await savePaper(nature, undefined, a);
    await savePaper({ ...nature, id: 'new', edited: true }, nature.id, a);
    expect((await listHistory(a)).map((i) => i.id)).toEqual(['new']);
    expect(await removeItems(['new'], a)).toEqual([]);
  });
});

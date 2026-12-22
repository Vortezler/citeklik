import { browser } from 'wxt/browser';
import type { HistoryItem, Paper } from '../types';

export const SCHEMA_VERSION = 1;
export const MAX_ITEMS = 500;

export type Area = {
  get(key: string): Promise<Record<string, any>>;
  set(items: Record<string, unknown>): Promise<void>;
};

const local = (): Area => browser.storage.local as unknown as Area;

export async function listHistory(area: Area = local()): Promise<HistoryItem[]> {
  const stored = (await area.get('history')).history;
  return Array.isArray(stored?.items) ? stored.items : [];
}

const write = (items: HistoryItem[], area: Area) =>
  area.set({ history: { schemaVersion: SCHEMA_VERSION, items: items.slice(0, MAX_ITEMS) } });

/**
 * Newest first, one entry per id. A hand-edited entry is never replaced by lookup data.
 * `previousId` drops the old entry when an edit changed the DOI.
 */
export async function savePaper(paper: Paper, previousId?: string, area: Area = local()): Promise<HistoryItem> {
  const items = await listHistory(area);
  const existing = items.find((i) => i.id === paper.id);
  const item: HistoryItem = { ...(existing?.edited && !paper.edited ? existing : paper), savedAt: Date.now() };
  await write([item, ...items.filter((i) => i.id !== paper.id && i.id !== previousId)], area);
  return item;
}

export async function removeItems(ids: string[], area: Area = local()): Promise<HistoryItem[]> {
  const items = (await listHistory(area)).filter((i) => !ids.includes(i.id));
  await write(items, area);
  return items;
}

export const clearHistory = (area: Area = local()) => write([], area);

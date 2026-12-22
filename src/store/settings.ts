import { browser } from 'wxt/browser';
import type { Settings } from '../types';

export const DEFAULTS: Settings = {
  style: 'apa',
  autoCopy: true,
  saveHistory: true,
  findFreeCopy: true,
  contactEmail: '',
};

export async function getSettings(): Promise<Settings> {
  const stored = (await browser.storage.local.get('settings')).settings as Partial<Settings> | undefined;
  return { ...DEFAULTS, ...stored };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ settings: { ...settings, schemaVersion: 1 } });
}

export function contactEmail(settings: Settings): string {
  return settings.contactEmail.trim() || (import.meta.env.WXT_CONTACT_EMAIL ?? '');
}

import type { FreeCopy } from '../types';
import { encodeDoi, fetchJson } from './fetchJson';

const VERSIONS: Record<string, FreeCopy['version']> = {
  publishedVersion: 'published',
  acceptedVersion: 'accepted',
  submittedVersion: 'preprint',
};

export function isWebUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

export function parseUnpaywall(data: any): FreeCopy | undefined {
  const loc = data?.best_oa_location;
  const url = [loc?.url_for_landing_page, loc?.url_for_pdf, loc?.url].find(isWebUrl);
  return url ? { url, version: VERSIONS[loc.version] ?? 'unknown' } : undefined;
}

/** Unpaywall requires a contact email; without one the lookup is skipped. */
export async function unpaywall(doi: string, email: string): Promise<FreeCopy | undefined> {
  if (!email) return;
  const res = await fetchJson(`https://api.unpaywall.org/v2/${encodeDoi(doi)}?email=${encodeURIComponent(email)}`);
  return res.kind === 'ok' ? parseUnpaywall(res.data) : undefined;
}

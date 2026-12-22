export type Fetched =
  | { kind: 'ok'; data: any }
  | { kind: 'not-found' }
  | { kind: 'error' }; // network failure, timeout or server error

export const TIMEOUT_MS = 5000;

/** 5 s timeout, one retry on 429/5xx, no cookies. */
export async function fetchJson(url: string, headers?: Record<string, string>): Promise<Fetched> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { credentials: 'omit', headers, signal: controller.signal });
      if (res.status === 404) return { kind: 'not-found' };
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      if (!res.ok) return { kind: 'error' };
      return { kind: 'ok', data: await res.json() };
    } catch {
      return { kind: 'error' };
    } finally {
      clearTimeout(timer);
    }
  }
  return { kind: 'error' };
}

export function encodeDoi(doi: string): string {
  return encodeURIComponent(doi).replace(/%2F/gi, '/');
}

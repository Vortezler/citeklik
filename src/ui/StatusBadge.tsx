import type { Paper } from '../types';

export type LookupState = 'checking' | 'done' | 'offline' | 'failed';

export function statusLabel(paper: Paper, lookup: LookupState): [tone: 'ok' | 'warn' | 'bad', label: string] {
  if (lookup === 'checking') return ['warn', 'Checking…'];
  if (paper.status === 'incomplete') return ['bad', `Incomplete: missing ${paper.missing.join(', ')}`];
  if (paper.edited) return ['warn', 'Edited by you'];
  if (lookup === 'offline') return ['warn', 'Offline, not verified'];
  if (lookup === 'failed') return ['warn', 'Lookup failed, not verified'];
  if (paper.status === 'verified') return ['ok', 'Verified'];
  return ['warn', 'From page only. Not verified, check details'];
}

export function StatusBadge({ paper, lookup }: { paper: Paper; lookup: LookupState }) {
  const [tone, label] = statusLabel(paper, lookup);
  return (
    <span class={`badge ${tone}`} role="status">
      {label}
    </span>
  );
}

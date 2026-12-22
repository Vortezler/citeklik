import { useEffect, useState } from 'preact/hooks';
import { copy } from '../clipboard';
import { Icon } from './icons';

type Props = { text: string; html?: string; what: string; onCopied?: () => void };

export function CopyButton({ text, html, what, onCopied }: Props) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => setState('idle'), [text]);

  return (
    <button
      type="button"
      class="small"
      disabled={!text}
      aria-label={`Copy ${what}`}
      onClick={async () => {
        const ok = await copy(text, html);
        setState(ok ? 'copied' : 'failed');
        if (ok) onCopied?.();
        setTimeout(() => setState('idle'), 1600);
      }}
    >
      <Icon key={state} name={state === 'copied' ? 'check' : 'copy'} draw={state === 'copied'} />
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Failed' : 'Copy'}</span>
    </button>
  );
}

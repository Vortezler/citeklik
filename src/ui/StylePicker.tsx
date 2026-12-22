import { STYLES } from '../cite/styles';
import type { StyleId } from '../types';

type Props = { value: StyleId; label: string; onChange: (id: StyleId) => void };

export function StylePicker({ value, label, onChange }: Props) {
  return (
    <label class="field">
      {label}
      <select value={value} onChange={(e) => onChange(e.currentTarget.value as StyleId)}>
        {STYLES.map((s) => (
          <option value={s.id} key={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}

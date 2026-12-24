import type { BodyProps } from '../types';
import './note.css';

export function NoteWidget({ spec, onChange }: BodyProps<'note'>) {
  return (
    <textarea
      className="note"
      aria-label="Not metni"
      placeholder="Buraya yaz"
      maxLength={2000}
      value={spec.text}
      onChange={(event) => onChange({ ...spec, text: event.target.value })}
    />
  );
}

import { X } from '@phosphor-icons/react';
import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { MAX_TODO_ITEMS } from '../schema';
import type { BodyProps } from '../types';
import './todo.css';

const SUMMARY_ITEMS = 8;

export function TodoWidget({ spec, onChange }: BodyProps<'todo'>) {
  const [draft, setDraft] = useState('');
  const [expanded, setExpanded] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const shown = expanded ? spec.items : spec.items.slice(0, SUMMARY_ITEMS);

  function showAll() {
    flushSync(() => setExpanded(true));
    // Basılan düğme kalkar; odak açılan ilk maddeye geçer.
    list.current?.querySelectorAll<HTMLInputElement>('input')[SUMMARY_ITEMS]?.focus();
  }

  const setItems = (items: typeof spec.items) => onChange({ ...spec, items });

  function remove(index: number) {
    setItems(spec.items.filter((_, i) => i !== index));
    // Basılan düğme satırla birlikte kalkar.
    field.current?.focus();
  }

  function add(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || spec.items.length >= MAX_TODO_ITEMS) return;
    setItems([...spec.items, { text, done: false }]);
    // Yeni madde özetin dışında kalıp kaybolmuş gibi görünmesin.
    if (spec.items.length >= SUMMARY_ITEMS) setExpanded(true);
    setDraft('');
  }

  return (
    <div className="todo">
      <ul ref={list}>
        {shown.map((item, index) => (
          <li key={`${index}-${item.text}`}>
            <label>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => setItems(spec.items.map((old, i) => (i === index ? { ...old, done: !old.done } : old)))}
              />
              <span>{item.text}</span>
            </label>
            <button
              type="button"
              className="button button-quiet button-icon todo-remove"
              aria-label={`${item.text} maddesini sil`}
              onClick={() => remove(index)}
            >
              <X aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {shown.length < spec.items.length && (
        <button type="button" className="button button-quiet todo-more" onClick={showAll}>
          Tümünü göster
        </button>
      )}
      <form onSubmit={add}>
        <input
          ref={field}
          aria-label="Yeni madde"
          placeholder={spec.items.length >= MAX_TODO_ITEMS ? 'Liste dolu' : 'Yeni madde'}
          maxLength={200}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </form>
    </div>
  );
}

// Small form controls of the text and subtitle inspectors. A field keeps a LOCAL draft while the user types and hands the value to the
// project once (after a pause of `delayMs`, or when the field loses focus), so a sentence is a few undo steps, not one per keystroke.
// When the project's value changes from outside (undo, another selection) the draft follows it.
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { getLocale, useT } from '../../i18n/i18n';
import { formatNumber, parseNumber } from '../../i18n/number-format';

const DELAY_MS = 400;

/** [draft, set (schedules the commit), flush (commits now), reset (back to the project's value)]. A pending value is flushed on unmount. */
function useDraft<T>(value: T, commit: (v: T) => void, delayMs = DELAY_MS) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const pending = useRef<{ v: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  });
  if (!Object.is(value, seen)) {
    setSeen(value); // the project changed under us: show it
    setDraft(value);
  }
  const flush = useCallback((): void => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (p !== null) latest.current(p.v);
  }, []);
  const set = useCallback(
    (v: T): void => {
      setDraft(v);
      pending.current = { v };
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, delayMs);
    },
    [flush, delayMs],
  );
  useEffect(() => flush, [flush]);
  const reset = (): void => {
    clearTimeout(timer.current);
    pending.current = null;
    setDraft(value);
  };
  return { draft, set, flush, reset };
}

interface Labelled {
  label: ReactNode;
  testId?: string;
}

export function TextAreaField({ label, testId, value, onCommit, maxLength }: Labelled & { value: string; onCommit: (v: string) => void; maxLength?: number }) {
  const { draft, set, flush } = useDraft(value, onCommit);
  return (
    <label className="tx-field">
      <span>{label}</span>
      <textarea data-testid={testId} value={draft} maxLength={maxLength} rows={3} onChange={(e) => set(e.target.value)} onBlur={flush} />
    </label>
  );
}

interface LineFieldProps extends Labelled {
  value: string;
  onCommit: (v: string) => void;
  isValid: (v: string) => boolean;
  placeholder?: string;
  /** Shown under the field once the user left it (or pressed Enter) with text `isValid` refuses. */
  invalidText: string;
  /** A message from the caller about this field (a refused edit), shown under it. */
  error?: string | null;
}

/**
 * One-line text (a timecode): commits on blur, Enter or after a pause when `isValid` accepts it; Escape puts the project's value back.
 * Text that is not valid is NOT silently replaced (UI review H3): it stays as typed, marked invalid, with `invalidText` under it.
 * Both the mark and the message wait until the user has left the field once (rule R9, UI review N2): no "invalid" mid-typing.
 */
export function LineField({ label, testId, value, onCommit, isValid, placeholder, invalidText, error }: LineFieldProps) {
  const id = useId();
  const { draft, set, flush, reset } = useDraft(value, (v) => (isValid(v) ? onCommit(v) : undefined));
  const [checked, setChecked] = useState(false);
  const invalid = !isValid(draft);
  const message = invalid && checked ? invalidText : (error ?? null);
  const leave = (): void => {
    setChecked(true);
    flush();
    if (!invalid) reset(); // a refused valid time shows the project's value again; the caller says why in `error`
  };
  return (
    <div className="tx-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        data-testid={testId}
        value={draft}
        placeholder={placeholder}
        aria-invalid={invalid && checked}
        aria-describedby={message ? `${id}-msg` : undefined}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') leave();
          else if (e.key === 'Escape') reset();
        }}
        onBlur={leave}
      />
      {message && (
        <span id={`${id}-msg`} role="alert" className="tx-field-error">
          {message}
        </span>
      )}
    </div>
  );
}

/**
 * A number in [min, max], shown the way the language writes it (vi "1,5", en "1.5") and read with either decimal separator (D4).
 * Text that is not a number snaps back to the project's value; out of range is clamped; never sent as is. `step` is kept for the
 * callers: the field is plain text now, so the up/down keys do not step (Q3, deferred).
 */
export function NumberField({ label, testId, value, min, max, onCommit }: Labelled & { value: number; min: number; max: number; step?: number; onCommit: (v: number) => void }) {
  useT(); // re-render when the language changes, so the separator follows it at once
  const { draft, set, flush, reset } = useDraft(formatNumber(value, getLocale()), (text) => {
    const n = parseNumber(text);
    if (n !== null) onCommit(Math.min(max, Math.max(min, n)));
  });
  return (
    <label className="tx-field tx-field-number">
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        data-testid={testId}
        value={draft}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && flush()}
        onBlur={() => {
          flush();
          reset();
        }}
      />
    </label>
  );
}

export function SelectField<V extends string>({ label, testId, value, options, onCommit }: Labelled & { value: V; options: { value: V; label: string }[]; onCommit: (v: V) => void }) {
  return (
    <label className="tx-field">
      <span>{label}</span>
      <select data-testid={testId} value={value} onChange={(e) => { const picked = options.find((o) => o.value === e.target.value); if (picked) onCommit(picked.value); }}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CheckField({ label, testId, checked, onCommit }: Labelled & { checked: boolean; onCommit: (v: boolean) => void }) {
  return (
    <label className="tx-field tx-field-check">
      <input type="checkbox" data-testid={testId} checked={checked} onChange={(e) => onCommit(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** `#RRGGBBAA` as a colour picker plus an opacity slider (0-100%). */
export function ColorField({ label, opacityLabel, testId, value, onCommit }: Labelled & { opacityLabel: string; value: string; onCommit: (v: string) => void }) {
  const id = useId();
  const { draft, set, flush } = useDraft(value, onCommit);
  const rgb = draft.slice(0, 7);
  const alpha = Math.round((parseInt(draft.slice(7, 9), 16) / 255) * 100);
  const hexAlpha = (percent: number): string =>
    Math.round((Math.min(100, Math.max(0, percent)) / 100) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return (
    <div className="tx-field tx-field-color">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="color" data-testid={testId} value={rgb.toLowerCase()} onChange={(e) => set(`${e.target.value.toUpperCase()}${draft.slice(7, 9)}`)} onBlur={flush} />
      <input type="range" min={0} max={100} value={alpha} aria-label={opacityLabel} aria-valuetext={`${alpha}%`} onChange={(e) => set(`${rgb.toUpperCase()}${hexAlpha(Number(e.target.value))}`)} onBlur={flush} onPointerUp={flush} />
      <span className="tx-field-value" aria-hidden="true">{alpha}%</span>
    </div>
  );
}

// S-01: checks a whole `-filter_complex` string against FILTER_OPTION_SCHEMA before it can reach ffmpeg. Fails closed: a quote or a
// backslash only protects a separator while splitting, the value is then compared with the schema like any other, and the
// compiler never writes one that matches. Pure, no I/O (it lives in shared/ because the compiler does).
import { fail, ok } from '../app-error';
import type { Result } from '../ipc-contract';
import { FILTER_OPTION_SCHEMA } from './filter-option-schema';
import type { FilterOptionKind } from './filter-option-schema';

type Reason = 'filter-not-allowed' | 'option-not-allowed' | 'value-not-allowed' | 'label-not-allowed';
const LABEL = /^\[([0-9]+:[va]|[a-z0-9_]+)\]$/;
const OPTION_NAME = /^[a-z][a-z0-9_]*$/;
const NUMBER = /^-?\d+(\.\d+)?$/;
const SIZE = /^\d+x\d+$/;
// P12a colour (lutyuv `y=`): exactly `(val-128)*C±K`, both 1-3 digits + 6 decimals. No quote, comma, colon, other name or function.
const LUTYUV_LINEAR = /^\(val-128\)\*\d{1,3}\.\d{6}[+-]\d{1,3}\.\d{6}$/;
// T-065 `adelay=delays=`: a sample count and the `S` suffix, 1..999 999 999 (5.8 h at 48 kHz; the product limit is 172 800 000). No `|` (one delay per
// channel), no `.`, no `s`/`ms` (a bare number or `s` means milliseconds to ffmpeg), no leading zero, no sign, no exponent.
const ADELAY_SAMPLES = /^[1-9]\d{0,8}S$/;

const refuse = (reason: Reason): Result<Record<string, never>> => fail('VALIDATION_ERROR', 'The export filter graph is not allowed', { reason });

/** Splits at `sep` outside '...' and outside [...]; a backslash keeps the next character. */
function split(text: string, sep: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quoted = false;
  let bracket = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (ch === '\\') {
      current += ch + text.charAt(i + 1);
      i += 1;
      continue;
    }
    if (ch === "'") quoted = !quoted;
    else if (!quoted && ch === '[') bracket = true;
    else if (!quoted && ch === ']') bracket = false;
    if (ch === sep && !quoted && !bracket) {
      parts.push(current);
      current = '';
    } else current += ch;
  }
  parts.push(current);
  return parts;
}

/** `[a][b]body[c]` -> labels in front, labels behind, and what is between. */
function peelLabels(statement: string): { labels: string[]; body: string } {
  const labels: string[] = [];
  let body = statement.trim();
  while (body.startsWith('[')) {
    const end = body.indexOf(']');
    if (end < 0) break;
    labels.push(body.slice(0, end + 1));
    body = body.slice(end + 1);
  }
  while (body.endsWith(']')) {
    const start = body.lastIndexOf('[');
    if (start < 0) break;
    labels.push(body.slice(start));
    body = body.slice(0, start);
  }
  return { labels, body };
}

function valueAllowed(kind: FilterOptionKind, value: string): boolean {
  if (kind === 'number') return NUMBER.test(value);
  if (kind === 'size') return SIZE.test(value);
  if (kind === 'lutyuv-linear') return LUTYUV_LINEAR.test(value);
  if (kind === 'adelay-samples') return ADELAY_SAMPLES.test(value);
  if (typeof kind !== 'string') return kind.includes(value); // an enum: the literals the compiler writes
  // Fail closed (S-01, audit L-01): a string kind with no branch above is a compile error here (`never`), and still refuses at run time.
  const unhandled: never = kind;
  void unhandled;
  return false;
}

export function validateFilterScript(graph: string): Result<Record<string, never>> {
  for (const statement of split(graph, ';')) {
    const { labels, body } = peelLabels(statement);
    if (labels.some((l) => !LABEL.test(l))) return refuse('label-not-allowed');
    if (body === '') return refuse('filter-not-allowed');
    for (const filter of split(body, ',')) {
      const eq = filter.indexOf('=');
      const name = eq < 0 ? filter : filter.slice(0, eq);
      const options = Object.hasOwn(FILTER_OPTION_SCHEMA, name) ? FILTER_OPTION_SCHEMA[name] : undefined;
      if (!options) return refuse('filter-not-allowed');
      if (eq < 0) continue; // a filter without options (apad, null-like)
      for (const option of split(filter.slice(eq + 1), ':')) {
        const at = option.indexOf('=');
        if (at < 0) return refuse('option-not-allowed'); // positional value
        const optionName = option.slice(0, at);
        const kind = OPTION_NAME.test(optionName) && Object.hasOwn(options, optionName) ? options[optionName] : undefined;
        if (kind === undefined) return refuse('option-not-allowed');
        if (!valueAllowed(kind, option.slice(at + 1))) return refuse('value-not-allowed');
      }
    }
  }
  return ok({});
}

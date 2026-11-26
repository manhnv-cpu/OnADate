// Source scan helper: finds log calls (`log.warn(...)`, `deps.log?.error(...)`) whose arguments hand over a raw error, a message,
// a stack, a path or a URL. What may be logged about a caught error is its code only (docs/DEVELOPMENT_GUIDELINES.md, errorCode /
// errnoCode). The logger itself drops an Error's message and stack (logger.ts serialise), so a raw Error VALUE is harmless on
// disk; the scan still flags it as the early signal, and flags the shapes serialise cannot see: strings and spread copies.
export interface LogCall {
  index: number;
  text: string;
}

const CALL_START = /\blog\??\.(?:info|warn|error)\(/g;
const ERRISH = '(?:err|error|e|ex|exception|reason|cause|caught)';
const RAW_ERROR = [
  new RegExp(`[{,]\\s*${ERRISH}\\s*(?=[,}])`), // shorthand member: { err }
  new RegExp(`\\b\\w+\\s*:\\s*${ERRISH}\\s*(?=[,}])`), // an error under any key: { detail: err }
  /\b(?:err|error|ex|exception|cause)\s*:\s*(?!errorCode\(|errnoCode\()/, // an error key with any other value: { err: caught }
  /\??\.(?:message|stack)\b/, // err.message, err?.message, (err as Error).message, anything.stack
  new RegExp(`\\.\\.\\.\\s*${ERRISH}\\b`), // { ...err } copies path, syscall and errno of a system error
  new RegExp(`\\$\\{\\s*${ERRISH}\\b`),
  new RegExp(`\\bString\\(\\s*${ERRISH}\\s*\\)`),
  /[{,]\s*url\s*(?=[,}])/, // a URL of an untrusted page: path, query and credentials; log urlLogFields() instead
  /\burl\s*:/,
  /[{,]\s*\w*(?:path|Path|dir|Dir|file|File)\w*\s*(?=[,}:])/, // a path-like member: { path }, { filePath: p }
];

/** Arguments of the call whose "(" is at `open`, comments removed; string and template contents are kept. */
function balanced(src: string, open: number): string {
  let depth = 0;
  let quote = '';
  let out = '';
  for (let i = open; i < src.length; i++) {
    const c = src.charAt(i);
    if (quote) {
      out += c;
      if (c === '\\') out += src.charAt(++i);
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '/' && src.charAt(i + 1) === '/') {
      while (i < src.length && src.charAt(i) !== '\n') i += 1;
      out += '\n';
      continue;
    }
    if (c === '/' && src.charAt(i + 1) === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? src.length : end + 1;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '(') depth += 1;
    else if (c === ')' && --depth === 0) return out.slice(1);
    out += c;
  }
  return out.slice(1);
}

export function logCalls(src: string): LogCall[] {
  const calls: LogCall[] = [];
  for (const m of src.matchAll(CALL_START)) calls.push({ index: m.index, text: balanced(src, m.index + m[0].length - 1) });
  return calls;
}

/** Log calls in `src` that pass something raw. Strings are blanked first so the message text cannot trigger a match. */
export function rawErrorLogCalls(src: string): LogCall[] {
  return logCalls(src).filter((c) => {
    const code = c.text.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, "''");
    return RAW_ERROR.some((re) => re.test(code));
  });
}

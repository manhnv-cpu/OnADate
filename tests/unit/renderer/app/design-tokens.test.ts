// P14a (UI-01, UI-02, UI-03, UI-12): every renderer colour and motion duration comes from src/renderer/app/tokens.css, the single
// theme is the static [data-theme="dark"] block (D2), and the UI font is the system stack (D3). Textual scan over the CSS sources.
// Vitest returns an empty string for `?raw` CSS imports (css processing is off), so the files are read from disk; the Node calls are
// declared in tests/unit/renderer/text/node-shim.d.ts (this folder is compiled with browser typings only).
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('../../../../src/renderer/', import.meta.url);

/** Paths relative to src/renderer of every .css file below `dir` (a trailing-slash path or ''). */
function cssFiles(dir: string): string[] {
  return readdirSync(new URL(dir, ROOT)).flatMap((name) => {
    if (name.endsWith('.css')) return [dir + name];
    return name.includes('.') ? [] : cssFiles(`${dir}${name}/`);
  });
}

const css: Record<string, string> = Object.fromEntries(
  cssFiles('').map((rel) => [rel, new TextDecoder().decode(readFileSync(new URL(rel, ROOT)))]),
);

const TOKENS = 'app/tokens.css';
const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\(/;
const DURATION_LITERAL = /\b\d*\.?\d+m?s\b/;

const REQUIRED_TOKENS = [
  '--bg', '--s1', '--s2', '--s3', '--s-press', '--lane', '--line', '--line-strong', '--panel-edge',
  '--tx', '--tx2', '--tx3', '--primary', '--primary-hover', '--primary-press', '--on-primary',
  '--accent-tx', '--accent-soft', '--accent-line', '--select', '--playhead', '--focus',
  '--danger', '--danger-bg', '--danger-line', '--warn', '--warn-bg', '--warn-line', '--ok', '--ok-bg',
  '--video-black', '--deck-bg', '--deck-tx',
  '--v-body', '--v-edge', '--a-body', '--a-edge', '--t-body', '--t-edge', '--s-body', '--s-edge',
  '--item-tx', '--trim-handle', '--wave', '--gain-line', '--shadow-panel', '--shadow-pop', '--scrim',
  '--r-sm', '--r-md', '--r-lg', '--r-xl', '--dur-fast', '--dur-mid', '--ease-out', '--gutter', '--font-ui',
];

function darkBlock(): string {
  const m = /\[data-theme="dark"\]\s*\{([^}]*)\}/.exec(css[TOKENS] ?? '');
  return m?.[1] ?? '';
}

function tokenMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of darkBlock().matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) map.set(m[1] as string, (m[2] as string).trim());
  return map;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (lin[0] as number) + 0.7152 * (lin[1] as number) + 0.0722 * (lin[2] as number);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi as number) + 0.05) / ((lo as number) + 0.05);
}

function pair(fg: string, bg: string): number {
  const t = tokenMap();
  const f = t.get(fg);
  const b = t.get(bg);
  if (!f || !b || !/^#[0-9a-fA-F]{6}$/.test(f) || !/^#[0-9a-fA-F]{6}$/.test(b)) throw new Error(`token pair ${fg}/${bg} is not two hex colours`);
  return contrast(f, b);
}

describe('design tokens (P14a)', () => {
  it('test_designTokens_renderer_css_outside_tokens_file_has_no_colour_literal', () => {
    // Arrange
    const others = Object.entries(css).filter(([path]) => path !== TOKENS);
    // Act
    const offenders = others.flatMap(([path, text]) => text.split('\n').flatMap((line, i) => (COLOUR_LITERAL.test(line) ? [`${path}:${i + 1}`] : [])));
    // Assert
    expect(others.length).toBeGreaterThanOrEqual(9);
    expect(offenders).toEqual([]);
  });

  it('test_designTokens_tokens_are_scoped_under_data_theme_dark', () => {
    // Arrange
    const text = css[TOKENS] ?? '';
    const map = tokenMap();
    // Act
    const missing = REQUIRED_TOKENS.filter((name) => !map.has(name));
    // Assert
    expect(text).not.toBe('');
    expect(missing).toEqual([]);
    expect(text).not.toContain('[data-theme="light"]');
  });

  it('test_designTokens_every_defined_token_is_used_by_some_css_rule', () => {
    // Arrange: a token nobody reads is dead weight in the single source of colour (T-083 pruned five of them)
    const text = Object.values(css).join('\n');
    // Act
    const readByScript = ['--wave']; // ClipWaveform.tsx reads it with getComputedStyle (ui-wave-token.spec.ts guards that)
    const unused = [...tokenMap().keys()].filter((name) => !readByScript.includes(name) && !text.includes(`var(${name}`));
    // Assert
    expect(unused).toEqual([]);
  });

  it('test_designTokens_radius_motion_gutter_match_t075', () => {
    // Arrange
    const map = tokenMap();
    // Act
    const got = ['--r-sm', '--r-md', '--r-lg', '--r-xl', '--dur-fast', '--dur-mid', '--gutter', '--bg', '--video-black'].map((n) => [n, map.get(n)]);
    // Assert
    expect(Object.fromEntries(got)).toEqual({
      '--r-sm': '5px', '--r-md': '7px', '--r-lg': '12px', '--r-xl': '16px',
      '--dur-fast': '120ms', '--dur-mid': '180ms', '--gutter': '8px', '--bg': '#121110', '--video-black': '#000000',
    });
  });

  it('test_designTokens_dark_text_pairs_contrast_ge_4_5', () => {
    // Arrange
    const pairs: Array<[string, string]> = [
      ['--tx', '--s1'], ['--tx', '--s2'], ['--tx2', '--s1'], ['--tx2', '--s2'], ['--tx3', '--s1'], ['--tx3', '--s2'],
      ['--on-primary', '--primary'], ['--accent-tx', '--s1'], ['--danger', '--danger-bg'], ['--warn', '--warn-bg'],
      ['--ok', '--ok-bg'], ['--deck-tx', '--deck-bg'],
    ];
    // Act
    const low = pairs.map(([f, b]) => ({ pair: `${f}/${b}`, ratio: pair(f, b) })).filter((p) => p.ratio < 4.5);
    // Assert
    expect(low).toEqual([]);
  });

  it('test_designTokens_dark_control_border_and_focus_contrast_ge_3', () => {
    // Arrange
    const pairs: Array<[string, string]> = [['--line-strong', '--s1'], ['--focus', '--s1'], ['--playhead', '--bg']];
    // Act
    const low = pairs.map(([f, b]) => ({ pair: `${f}/${b}`, ratio: pair(f, b) })).filter((p) => p.ratio < 3);
    // Assert
    expect(low).toEqual([]);
  });

  it('test_designTokens_css_outside_tokens_has_no_duration_literal', () => {
    // Arrange
    const others = Object.entries(css).filter(([path]) => path !== TOKENS);
    // Act
    const offenders = others.flatMap(([path, text]) =>
      [...text.matchAll(/\b(?:transition|animation)[a-z-]*\s*:[^;}]*/g)].filter((m) => DURATION_LITERAL.test(m[0])).map((m) => `${path}: ${m[0]}`));
    // Assert
    expect(offenders).toEqual([]);
  });

  it('test_appCss_reduced_motion_disables_transition_and_animation', () => {
    // Arrange
    const app = css['app/app.css'] ?? '';
    // Act
    const block = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/.exec(app)?.[1] ?? '';
    // Assert
    // !important: the control and dialog rules are more specific than `*`; the behaviour itself is checked in tests/e2e/app/ui-controls-states.spec.ts
    expect(block).toMatch(/transition:\s*none\s*!important/);
    expect(block).toMatch(/animation:\s*none\s*!important/);
  });

  it('test_appCss_ui_font_stack_has_no_be_vietnam_pro', () => {
    // Arrange
    const app = css['app/app.css'] ?? '';
    const fontUi = tokenMap().get('--font-ui') ?? '';
    // Act / Assert
    expect(app).not.toContain('Be Vietnam Pro');
    expect(app).toContain('var(--font-ui)');
    expect(fontUi.startsWith('-apple-system')).toBe(true);
    expect(fontUi).not.toContain('Be Vietnam Pro');
  });
});

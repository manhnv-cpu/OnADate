import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IPC_CHANNEL_NAMES, IPC_CONTRACT_VERSION, IPC_EVENT_NAMES } from '@shared/ipc-contract';
import type { IpcChannels, WindowApi } from '@shared/ipc-contract';
import { ERROR_CODES, RETRYABLE_CODES } from '@shared/ipc-error-codes';
import { ipcRequestSchemas, validateRequest } from '@shared/ipc-schemas';
import { makeAsset } from '../../support/project-builder';

const DOC = readFileSync(resolve(__dirname, '../../../docs/API_CONTRACT.md'), 'utf8');

function section(from: string, to: string): string {
  const start = DOC.indexOf(from);
  const end = DOC.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw new Error(`doc section not found: ${from} .. ${to}`);
  return DOC.slice(start, end);
}

/** First backticked token of each markdown table row. */
function firstCellTokens(text: string, pattern: RegExp): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    if (!line.startsWith('|')) continue;
    const firstCell = line.split('|')[1] ?? '';
    for (const m of firstCell.matchAll(/`([^`]+)`/g)) {
      const token = m[1] ?? '';
      if (pattern.test(token)) out.push(token);
    }
  }
  return out;
}

const sorted = (xs: readonly string[]): string[] => [...new Set(xs)].sort();

describe('ipcContract', () => {
  it('test_ipcContract_channel_names_match_api_contract_doc', () => {
    // Arrange
    const docChannels = firstCellTokens(section('## Endpoints', '### Events (main'), /^[a-z]+:[A-Za-z]+$/);
    const docEvents = firstCellTokens(section('### Events (main', '### Error codes'), /^[a-z]+:[A-Za-z]+$/);
    // Act
    const expectedChannels = sorted(docChannels);
    // Assert
    expect(docChannels.length).toBeGreaterThan(25);
    expect(sorted(IPC_CHANNEL_NAMES)).toEqual(expectedChannels);
    expect(sorted(Object.keys(ipcRequestSchemas))).toEqual(expectedChannels);
    expect(sorted(IPC_EVENT_NAMES)).toEqual(sorted(docEvents));
  });

  it('test_ipcContract_error_codes_match_api_contract_doc', () => {
    // Arrange
    const docCodes = firstCellTokens(section('### Error codes', '## Changelog'), /^[A-Z][A-Z_]+$/);
    // Act + Assert
    expect(docCodes).toContain('VALIDATION_ERROR');
    expect(sorted(ERROR_CODES)).toEqual(sorted(docCodes));
  });

  it('test_ipcContract_dialog_registerDropped_is_documented', () => {
    expect(DOC).toContain('`dialog:registerDropped`');
    expect(IPC_CHANNEL_NAMES).toContain('dialog:registerDropped');
  });

  it('test_ipcContract_retryable_codes_match_api_contract_doc', () => {
    // Arrange: rows are `| \`A\` / \`B\` | meaning | false / true |`; the third column lists one flag per code, in order
    const expectedRetryable: string[] = [];
    for (const line of section('### Error codes', '## Changelog').split('\n')) {
      if (!line.startsWith('|')) continue;
      const cells = line.split('|');
      const codes = [...(cells[1] ?? '').matchAll(/`([A-Z][A-Z_]+)`/g)].map((m) => m[1] ?? '');
      const flags = (cells[3] ?? '').split('/').map((f) => f.trim());
      if (codes.length === 0 || !flags.every((f) => f === 'true' || f === 'false')) continue;
      const perCode = flags.length === 1 ? codes.map(() => flags[0]) : flags;
      expect(perCode.length).toBe(codes.length);
      codes.forEach((code, i) => perCode[i] === 'true' && expectedRetryable.push(code));
    }
    // Act + Assert
    expect(expectedRetryable.length).toBeGreaterThan(3);
    expect(sorted([...RETRYABLE_CODES])).toEqual(sorted(expectedRetryable));
  });

  it('test_ipcContract_version_5_still_lists_media_stillFrame', () => {
    // Arrange + Act
    const docVersion = /`IPC_CONTRACT_VERSION = (\d+)`/.exec(DOC)?.[1];
    const row = section('### Media', '### Subtitle').split('\n').find((l) => l.startsWith('| `media:stillFrame`')) ?? '';
    // Assert: code, doc header and the channel table agree
    expect(IPC_CONTRACT_VERSION).toBe(5);
    expect(docVersion).toBe(String(IPC_CONTRACT_VERSION));
    expect(IPC_CHANNEL_NAMES).toContain('media:stillFrame');
    expect(row).toContain('rgba');
    expect(row).toContain('MEDIA_NOT_FOUND');
  });

  it('test_ipcContract_version_is_5_and_openSubtitle_req_empty', () => {
    // Arrange
    const docVersion = /`IPC_CONTRACT_VERSION = (\d+)`/.exec(DOC)?.[1];
    const row = section('### App, dialog, settings', '### Project').split('\n').find((l) => l.startsWith('| `dialog:openSubtitle`')) ?? '';
    const req: IpcChannels['dialog:openSubtitle']['req'] = {};
    // Act
    const empty = validateRequest('dialog:openSubtitle', req);
    const extra = validateRequest('dialog:openSubtitle', { path: '/etc/passwd' });
    // Assert: version, doc and whitelist agree; the request carries nothing a renderer could aim at a path
    expect(IPC_CONTRACT_VERSION).toBe(5);
    expect(docVersion).toBe('5');
    expect(IPC_CHANNEL_NAMES).toContain('dialog:openSubtitle');
    expect(row).toContain('.srt');
    expect(empty).toEqual({ ok: true });
    expect(extra.ok).toBe(false);
  });

  it('test_ipcSchema_stillFrame_rejects_extra_property', () => {
    // Arrange
    const req = { asset: makeAsset(), sourceUs: 1_000_000, fps: 30, width: 1920, height: 1080 };
    // Act
    const valid = validateRequest('media:stillFrame', req);
    const extra = validateRequest('media:stillFrame', { ...req, path: '/etc/passwd' });
    const badFps = validateRequest('media:stillFrame', { ...req, fps: 24 });
    const fraction = validateRequest('media:stillFrame', { ...req, sourceUs: 1.5 });
    const huge = validateRequest('media:stillFrame', { ...req, width: 100_000 });
    // Assert: the renderer sends numbers and the asset only; anything else is refused before a handler runs
    expect(valid).toEqual({ ok: true });
    expect([extra.ok, badFps.ok, fraction.ok, huge.ok]).toEqual([false, false, false, false]);
  });

  it('test_ipcSchema_stillFrame_rejects_relative_or_overlong_originalPath', () => {
    // Arrange: the only channel with the strict asset (every pause and capture reaches the path guard); audit S-03, owner decision B
    const still = (originalPath: string) => validateRequest('media:stillFrame', { asset: makeAsset({ originalPath }), sourceUs: 1_000_000, fps: 30, width: 1920, height: 1080 });
    // Act
    const oneMegabyte = still(`/${'a'.repeat(1_000_000)}`);
    const justOver = still(`/${'a'.repeat(4096)}`);
    const relative = still('rel/x.mp4');
    const nul = still('/a\u0000b.mp4');
    const longest = still(`/${'a'.repeat(4095)}`);
    // Assert: the cap and the leading slash of every other path field of the contract; a path that fits still passes
    expect([oneMegabyte.ok, justOver.ok, relative.ok, nul.ok]).toEqual([false, false, false, false]);
    expect(longest).toEqual({ ok: true });
  });

  it.each(['media:relinkCheck', 'media:ensureDerived', 'media:relinkSearch'] as const)('test_ipcSchema_%s_accepts_relative_originalPath_for_relink_and_derived', (channel) => {
    // Arrange: owner decision B (S-03 narrowed): these channels keep the plain project MediaAsset. Relink exists to repair a bad stored
    // path, and ensureDerived skips an unusable path per asset instead of failing the whole batch.
    const bad = makeAsset({ originalPath: 'rel/x.mp4' });
    const good = makeAsset();
    const payload = {
      'media:relinkCheck': { asset: bad, candidatePath: '/c.mp4' },
      'media:ensureDerived': { assets: [good, bad], projectFps: 30 },
      'media:relinkSearch': { folder: '/f', assets: [good, bad] },
    }[channel];
    // Act
    const r = validateRequest(channel, payload);
    // Assert
    expect(r).toEqual({ ok: true });
  });

  it('test_ipcContract_changelog_has_a_row_for_the_current_version', () => {
    // Arrange: rows are `| date | version | change |`
    const rows = DOC.slice(DOC.indexOf('## Changelog')).split('\n');
    // Act
    const versions = rows.filter((l) => l.startsWith('| 20')).map((l) => (l.split('|')[2] ?? '').trim());
    // Assert
    expect(versions).toContain(String(IPC_CONTRACT_VERSION));
  });

  it('test_ipcContract_dialog_responses_declare_skipped_in_doc_and_in_types', () => {
    // Arrange: compile-time part, typecheck fails if `skipped` is missing from the response types
    const picked: IpcChannels['dialog:openMedia']['res'] = { paths: ['/a.mp4'], skipped: ['/b.txt'] };
    const dropped: IpcChannels['dialog:registerDropped']['res'] = { paths: [], skipped: [] };
    const viaApi: Awaited<ReturnType<WindowApi['registerDroppedFiles']>> = { ok: true, data: { paths: [], skipped: [] } };
    // Act
    const rows = section('### App, dialog, settings', '### Project').split('\n');
    const doc = (channel: string): string => rows.find((l) => l.startsWith(`| \`${channel}\``)) ?? '';
    // Assert
    expect([picked.skipped, dropped.skipped, viaApi.ok]).toEqual([['/b.txt'], [], true]);
    expect(doc('dialog:openMedia')).toContain('skipped: string[]');
    expect(doc('dialog:registerDropped')).toContain('skipped: string[]');
    expect(DOC).toContain('registerDroppedFiles(files: File[]): Promise<Result<{ paths: string[]; skipped: string[] }>>');
  });

  it('test_ipcContract_project_dialogs_document_the_beto_json_extension', () => {
    // Arrange
    const rows = section('### App, dialog, settings', '### Project').split('\n');
    // Act
    const open = rows.find((l) => l.startsWith('| `dialog:openProject`')) ?? '';
    const save = rows.find((l) => l.startsWith('| `dialog:saveProject`')) ?? '';
    // Assert
    expect(open).toContain('.beto.json');
    expect(save).toContain('.beto.json');
  });
});

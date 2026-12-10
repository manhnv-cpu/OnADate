// subtitle:importSrt / subtitle:exportSrt. Electron-free (unit tested with the real path guard).
//  - import reads ONLY a path the user picked in the open-subtitle dialog (read grant, `.srt`), caps the bytes, never trusts the name;
//  - export writes ONLY a path the save dialog granted (write grant, `.srt`), via a temp file in the same folder and a rename;
//  - errors are typed with fixed text; a path, the file's bytes or a cue's text never reach `details` or a log (subtitle text is user content).
import { randomBytes, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { open, rename, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fail, ok } from '@shared/app-error';
import type { Empty, IpcChannels, Result } from '@shared/ipc-contract';
import { decodeSrtBytes, parseSrt, serializeSrt } from '@shared/srt/srt';
import { SUBTITLE_EXTENSIONS, hasExtension } from '../dialog/allowed-extensions';
import { mapIoError } from '../project/io-errors';
import type { AccessMode } from '../security/path-guard';

/** A subtitle file is text: 10 MiB is ~250k cues. Bigger is refused before it is decoded. */
export const MAX_SRT_BYTES = 10 * 1024 * 1024;
/** Same ceiling as `subtitle:exportSrt` (ipc-schemas.ts): what can be imported can be saved back. Counts valid cues; bad ones are warnings. */
export const MAX_SRT_CUES = 20000;

export interface SubtitleServiceDeps {
  resolveAllowed: (path: string, mode: AccessMode) => string | null;
  /** Tests only. */
  newId?: () => string;
}

const denied = (reason: string): Result<never> => fail('IO_PERMISSION_DENIED', 'The subtitle file cannot be used', { reason });

/** At most MAX_SRT_BYTES + 1 bytes of a regular file (the extra byte tells "too big" without reading the rest). */
async function readCapped(path: string): Promise<Result<Uint8Array>> {
  // NOFOLLOW: a file swapped for a link after the grant is not followed. NONBLOCK: a named pipe swapped in must not block the open (fstat refuses it).
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    if (!info.isFile()) return denied('not-a-file');
    if (info.size > MAX_SRT_BYTES) return fail('VALIDATION_ERROR', 'The subtitle file is too large', { reason: 'srt-too-large' });
    const buffer = Buffer.alloc(Math.min(info.size, MAX_SRT_BYTES) + 1);
    let total = 0;
    while (total < buffer.length) {
      const { bytesRead } = await file.read(buffer, total, buffer.length - total, total);
      if (bytesRead === 0) break;
      total += bytesRead;
    }
    if (total > MAX_SRT_BYTES) return fail('VALIDATION_ERROR', 'The subtitle file is too large', { reason: 'srt-too-large' });
    return ok(buffer.subarray(0, total));
  } finally {
    await file.close();
  }
}

export function createSubtitleService(d: SubtitleServiceDeps) {
  const newId = d.newId ?? randomUUID;
  return {
    async importSrt({ path }: IpcChannels['subtitle:importSrt']['req']): Promise<Result<IpcChannels['subtitle:importSrt']['res']>> {
      const granted = d.resolveAllowed(path, 'read');
      if (granted === null) return denied('not-granted');
      if (!hasExtension(granted, SUBTITLE_EXTENSIONS)) return denied('extension-mismatch');
      try {
        const bytes = await readCapped(granted);
        if (!bytes.ok) return bytes;
        const text = decodeSrtBytes(bytes.data);
        if (!text.ok) return text;
        const { cues, warnings } = parseSrt(text.data);
        // the skipped blocks' line numbers + reasons (never their text) ride in `details` so the UI can list them (owner decision D8)
        if (cues.length === 0) return fail('SRT_PARSE_ERROR', 'The subtitle file has no usable cue', { warnings });
        if (cues.length > MAX_SRT_CUES) return fail('VALIDATION_ERROR', 'The subtitle file has too many cues', { reason: 'srt-too-many-cues' });
        // trackId '' = not on a track yet: the renderer puts the cues on a subtitle track when it adds them to the project
        return ok({ cues: cues.map((c) => ({ id: newId(), trackId: '', ...c })), warnings });
      } catch (err) {
        return mapIoError(err);
      }
    },

    async exportSrt({ path, cues }: IpcChannels['subtitle:exportSrt']['req']): Promise<Result<Empty>> {
      const target = d.resolveAllowed(path, 'write');
      if (target === null) return denied('not-granted');
      if (!hasExtension(target, SUBTITLE_EXTENSIONS)) return denied('extension-mismatch');
      const temp = join(dirname(target), `.${basename(target)}.beto-${randomBytes(6).toString('hex')}.tmp`);
      try {
        await writeFile(temp, serializeSrt(cues), { flag: 'wx', mode: 0o644 });
        await rename(temp, target);
        return ok({});
      } catch (err) {
        await unlink(temp).catch(() => undefined); // nothing to remove when the write itself failed
        return mapIoError(err);
      }
    },
  };
}

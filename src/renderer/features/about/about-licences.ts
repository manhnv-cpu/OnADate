// The licence table of the About dialog (AC-034, NFR-009). Plain data: tests/unit/renderer/about/about-licences.test.ts checks it
// against package.json, node_modules, licenses/ffmpeg/SOURCE.md and scripts/ffmpeg/ffmpeg-9.0.2.sha256.
export interface LicenceRow {
  name: string;
  licence: string;
  /** Licence text inside the licences folder (`<licensesDir>/<file>`). */
  file?: string;
  source?: string;
}

export const FFMPEG_SOURCE_URL = 'https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz';
export const FFMPEG_SOURCE_SHA256 = '8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e';

const OFL = { licence: 'OFL-1.1', file: 'fonts/OFL-1.1.txt' } as const;
const mit = (name: string): LicenceRow => ({ name, licence: 'MIT' });

export const LICENCE_ROWS: readonly LicenceRow[] = [
  { name: 'FFmpeg', licence: 'LGPL-2.1-or-later', file: 'ffmpeg/LGPL-2.1.txt', source: FFMPEG_SOURCE_URL },
  { name: 'Be Vietnam Pro', ...OFL },
  { name: 'Noto Sans', ...OFL },
  { name: 'Noto Serif', ...OFL },
  mit('electron'),
  mit('react'),
  mit('react-dom'),
  mit('immer'),
  mit('ajv'),
  mit('ajv-formats'),
];

// Stand-in for ffmpeg/ffprobe in unit tests (the runner treats it as the real binary). Behaviour is chosen with
// `--mode=<m>`; the arguments the spawn policy adds (-nostdin -hide_banner ...) are ignored.
//   ok               progress blocks every --every ms (default 300) for --ms ms (default 0), then exit 0
//   hang-ignore-term progress every --every ms forever, SIGTERM ignored (only SIGKILL ends it)
//   hang-silent      no output at all, SIGTERM ends it
//   die-signal       one progress block, then kills itself with SIGKILL
//   needs-progress   exits 3 unless argv has `-progress pipe:1` (the runner must ask for progress on stdout), else one block + exit 0
//   stdout-bytes     writes --bytes=<n> bytes to stdout (byte i = i % 251), exit 0 (a still frame on pipe:1)
//   fail-exit        25 noise lines + an echoed expression on stderr, exit --exit (default 1)
// Options valid in every mode: `--part=<file>` is created first so tests can check the runner deletes it;
// `--argvOut=<file>` receives the argv as JSON; `--log=<file>` gets one line per start (the last argv entry);
// `--writeLast=<n>` writes n bytes into the last argv entry (ffmpeg's output path) so a job can succeed for real.
import { Buffer } from 'node:buffer';
import { appendFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { setInterval, setTimeout } from 'node:timers';

const opts = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--') && a.includes('='))
    .map((a) => [a.slice(2, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]),
);
const mode = opts.mode ?? 'ok';
const every = Number(opts.every ?? 300);
const total = Number(opts.ms ?? 0);
if (opts.part) writeFileSync(opts.part, 'partial');
if (opts.argvOut) writeFileSync(opts.argvOut, JSON.stringify(process.argv.slice(2)));
if (opts.log) appendFileSync(opts.log, `${process.argv.at(-1)}\n`);
if (opts.writeLast) writeFileSync(process.argv.at(-1), 'x'.repeat(Number(opts.writeLast)));
const block = (us, end = false) => process.stdout.write(`out_time_us=${us}\nspeed=1.0x\nprogress=${end ? 'end' : 'continue'}\n`);

if (mode === 'ok') {
  let elapsed = 0;
  block(0);
  if (total === 0) process.exit(0);
  const timer = setInterval(() => {
    elapsed += every;
    if (elapsed >= total) {
      block(elapsed * 1000, true);
      process.exit(0);
    }
    block(elapsed * 1000);
  }, every);
  void timer;
} else if (mode === 'hang-ignore-term') {
  process.on('SIGTERM', () => undefined);
  let elapsed = 0;
  block(0);
  setInterval(() => block((elapsed += every) * 1000), every);
} else if (mode === 'needs-progress') {
  const at = process.argv.indexOf('-progress');
  if (at < 0 || process.argv[at + 1] !== 'pipe:1' || !process.argv.includes('-nostats')) process.exit(3);
  block(500_000);
  block(1_000_000, true);
  process.exit(0);
} else if (mode === 'hang-silent') {
  setInterval(() => undefined, 1000);
} else if (mode === 'die-signal') {
  block(1000);
  setTimeout(() => process.kill(process.pid, 'SIGKILL'), 20);
} else if (mode === 'stdout-bytes') {
  const bytes = Buffer.alloc(Number(opts.bytes ?? 0));
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  process.stdout.write(bytes, () => process.exit(0));
} else if (mode === 'fail-exit') {
  for (let i = 0; i < 25; i++) process.stderr.write(`noise line ${i} /Users/u/clip${i}.mp4\n`);
  process.stderr.write("Error when parsing the expression 'SECRET_LINE_1 top secret\n");
  process.stderr.write('Error opening input file /Users/u/private/a.mp4.\n');
  process.exit(Number(opts.exit ?? 1));
}

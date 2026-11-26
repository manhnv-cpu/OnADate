// Retry policy of captureFrame. A project or proxy update (setProject) re-seeks and supersedes the capture's own seek, so it
// is taken again a few times; a seek that finished without its frame (not superseded, `settle` false) is taken once more and
// then reported as a timeout instead of returning whatever was on the canvas (M4 of the code review).
const MAX_SUPERSEDED = 5;
const MAX_WITHOUT_FRAME = 2;

export interface CaptureAttempts {
  isDisposed(): boolean;
  /** Starts a new seek to the capture time (supersedes the previous one) and returns its sequence number. */
  begin(): number;
  isCurrent(seq: number): boolean;
  /** Parks everything on the capture time and draws; false when the frame did not arrive (or was superseded). */
  settle(seq: number): Promise<boolean>;
  capture(): Promise<string>;
}

export async function captureWithRetry(a: CaptureAttempts): Promise<string> {
  let withoutFrame = 0;
  for (let attempt = 0; attempt < MAX_SUPERSEDED + MAX_WITHOUT_FRAME; attempt++) {
    const seq = a.begin();
    const ready = await a.settle(seq);
    if (a.isDisposed()) throw new Error('PREVIEW_DISPOSED');
    if (!a.isCurrent(seq)) continue;
    if (ready) return a.capture();
    withoutFrame += 1;
    if (withoutFrame >= MAX_WITHOUT_FRAME) throw new Error('PREVIEW_FRAME_TIMEOUT');
  }
  throw new Error('PREVIEW_SUPERSEDED');
}

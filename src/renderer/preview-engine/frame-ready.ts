// Seeking a `<video>` is asynchronous and `seeked` can fire before the compositor holds the new picture. The reliable
// signal is requestVideoFrameCallback: its metadata carries the `mediaTime` of the frame that was just presented (P00 spike).
export const SEEK_TIMEOUT_MS = 2_000;

/**
 * Seeks `el` to `seconds` and resolves true once a frame within `tolSeconds` of it was presented, false after `timeoutMs`
 * (or when the element errors). The callback is registered BEFORE currentTime is assigned, because a paused element presents
 * the sought frame once and a late registration would never see it.
 */
export function seekAndWaitForFrame(el: HTMLVideoElement, seconds: number, tolSeconds: number, timeoutMs = SEEK_TIMEOUT_MS): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      el.removeEventListener('error', onError);
      resolve(ok);
    };
    const onError = (): void => finish(false);
    const timer = setTimeout(() => finish(false), timeoutMs);
    const onFrame = (_now: number, metadata: { mediaTime: number }): void => {
      if (settled) return;
      if (Math.abs(metadata.mediaTime - seconds) <= tolSeconds) finish(true);
      else el.requestVideoFrameCallback(onFrame);
    };
    el.addEventListener('error', onError);
    el.requestVideoFrameCallback(onFrame);
    el.currentTime = seconds;
  });
}

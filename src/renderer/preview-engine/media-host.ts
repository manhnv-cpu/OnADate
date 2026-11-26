// Pooled `<video>` elements live in a 1 px invisible host next to the canvas: kept in the document (so Chromium presents their
// frames and requestVideoFrameCallback fires) but never visible. The look comes from preview.css (the CSP forbids inline styles).
export const MEDIA_HOST_CLASS = 'preview-media-host';

export function createMediaHost(parent: HTMLElement): HTMLDivElement {
  const host = document.createElement('div');
  host.className = MEDIA_HOST_CLASS;
  host.setAttribute('aria-hidden', 'true');
  parent.appendChild(host);
  return host;
}

export function createVideoElement(host: HTMLElement): HTMLVideoElement {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous'; // before `src`: texImage2D of a cross-origin video without CORS throws SecurityError
  video.preload = 'auto';
  video.playsInline = true;
  video.muted = false; // sound goes through the Web Audio graph; muting the element makes it drift (P00 spike)
  video.disablePictureInPicture = true;
  host.appendChild(video);
  return video;
}

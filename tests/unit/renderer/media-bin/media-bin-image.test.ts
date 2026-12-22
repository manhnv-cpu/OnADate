// T-111 phase 05 s2: the media bin tells an image apart (badge IMAGE) and shows no duration for it (its probe duration is
// a 60 min stand-in, not a length the user should read).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MediaBinItem } from '../../../../src/renderer/features/media-bin/MediaBinItem';
import { assetBadges } from '../../../../src/renderer/features/media-bin/media-bin-model';
import { makeImageAsset } from '../../../support/image-asset';
import { makeAsset } from '../../../support/project-builder';

// import-actions wires the real window.api (absent in node); MediaBinItem only needs cancelJob, which this test never presses.
vi.mock('../../../../src/renderer/features/media-bin/import-actions', () => ({ cancelJob: vi.fn() }));

// useT subscribes with useSyncExternalStore, which has no server snapshot; the item only needs plain keys here.
vi.mock('../../../../src/renderer/i18n/i18n', () => ({ useT: () => (key: string) => key }));

const photo = () => makeImageAsset({ originalPath: '/media/photo.jpg' });

describe('media bin image', () => {
  it('test_assetBadges_image_returns_IMAGE', () => {
    // Arrange: a 4000x3000 picture (4K-wide, no VFR)
    const image = photo();
    // Act + Assert: only the kind badge, no 4K, no VFR
    expect(assetBadges(image)).toEqual(['IMAGE']);
    expect(assetBadges(makeAsset())).toEqual([]);
  });

  it('test_mediaBinItem_image_shows_no_duration', () => {
    // Arrange
    const image = photo();
    const video = makeAsset({ originalPath: '/media/clip.mp4' });
    // Act
    const imageHtml = renderToStaticMarkup(createElement(MediaBinItem, { asset: image, job: undefined }));
    const videoHtml = renderToStaticMarkup(createElement(MediaBinItem, { asset: video, job: undefined }));
    // Assert: no "60:00:00"-like duration for the image, the badge is there; the video keeps its 0:10
    expect(imageHtml).toContain('IMAGE');
    expect(imageHtml).toContain('photo.jpg');
    expect(imageHtml).not.toMatch(/\d+:\d{2}/);
    expect(videoHtml).toContain('0:10');
  });
});

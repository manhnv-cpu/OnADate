// When a pooled <video> may be drawn. Found in the e2e flake hunt: right after a seek Chromium can report seeking=true and
// readyState=1 (HAVE_METADATA) although requestVideoFrameCallback already delivered the sought frame; gating on readyState
// alone drew nothing (a black preview) in 6 of 8 runs.
import { describe, expect, it } from 'vitest';
import { contentTimelineUs, isDrawable } from '../../../../src/renderer/preview-engine/layers';

describe('layers', () => {
  it('test_layers_isDrawable_frame_presented_while_the_element_still_reports_seeking_is_drawable', () => {
    // Arrange: readyState 1, one frame presented (rVFC), 1280 px wide
    // Act + Assert
    expect(isDrawable({ readyState: 1, videoWidth: 1280 }, 1)).toBe(true);
  });

  it('test_layers_isDrawable_element_with_current_data_is_drawable_even_before_the_first_callback', () => {
    // Arrange + Act + Assert
    expect(isDrawable({ readyState: 2, videoWidth: 1280 }, 0)).toBe(true);
    expect(isDrawable({ readyState: 4, videoWidth: 1280 }, 0)).toBe(true);
  });

  it('test_layers_isDrawable_nothing_presented_and_no_data_is_not_drawable', () => {
    // Arrange + Act + Assert
    expect(isDrawable({ readyState: 1, videoWidth: 1280 }, 0)).toBe(false);
    expect(isDrawable({ readyState: 0, videoWidth: 0 }, 0)).toBe(false);
  });

  it('test_layers_isDrawable_unknown_video_size_is_not_drawable', () => {
    // Arrange + Act + Assert: no dimensions means no fit rectangle
    expect(isDrawable({ readyState: 4, videoWidth: 0 }, 5)).toBe(false);
  });

  it('test_layers_contentTimelineUs_maps_the_presented_mediaTime_to_the_timeline', () => {
    // Arrange: clip placed at 10 s on the timeline, playing the proxy from 2 s; the decoder presented the frame at 2.5 s
    const clip = { timelineStartUs: 10_000_000, sourceInUs: 2_000_000 };
    // Act + Assert
    expect(contentTimelineUs(clip, 2_500_000, 99)).toBe(10_500_000);
  });

  it('test_layers_contentTimelineUs_before_any_presented_frame_uses_the_fallback', () => {
    // Arrange + Act + Assert
    expect(contentTimelineUs({ timelineStartUs: 0, sourceInUs: 0 }, -1, 1_234)).toBe(1_234);
  });
});

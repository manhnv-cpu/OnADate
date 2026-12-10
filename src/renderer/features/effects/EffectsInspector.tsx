import { useId } from 'react';
import { colorParamsOf, isDefaultColor } from '@shared/color-adjust-formula';
import type { ColorParams } from '@shared/color-adjust-formula';
import type { Clip, ProjectV1, TransitionKind } from '@shared/project/project-types';
import { clipDurationUs } from '@shared/project/timeline-index';
import { activeCrossfadesByTo, fadeDurationUs } from '@shared/transition-geometry';
import { useT } from '../../i18n/i18n';
import { projectStore, useProjectStore } from '../../state/project-store';
import type { Selection } from '../../state/project-store';
import { NumberField } from '../text/fields';
import { applyEffectEdit } from './effects-actions';
import { resetColorAdjustCommand, setColorAdjustCommand } from './effects-commands';
import { nextAdjacentClip, setClipTransitionCommand } from './transition-commands';
import '../text/text.css';

const STEP = 0.05;
const US = 1_000_000;

/** Colour of one clip as the project holds it right now (a field commits after a delay: never merge into a stale render's values). */
function liveParams(clipId: string): ColorParams {
  return colorParamsOf(projectStore.getState().project?.clips.find((c) => c.id === clipId)?.effects ?? []);
}

const commit = (clipId: string, patch: Partial<ColorParams>): boolean => applyEffectEdit(setColorAdjustCommand(clipId, { ...liveParams(clipId), ...patch }));
const setTransition = (clipId: string, kind: TransitionKind, seconds: number): boolean => applyEffectEdit(setClipTransitionCommand(clipId, kind, Math.round(seconds * US)));

/** What the crossfade field shows and allows for `clip`: the crossfade in force (seconds, 0 = none), whether one can be set, and the longest allowed. */
function crossfadeOf(p: ProjectV1, clip: Clip): { seconds: number; enabled: boolean; maxSeconds: number } {
  const inForce = [...activeCrossfadesByTo(p).values()].find((x) => x.fromClipId === clip.id);
  const next = inForce ? p.clips.find((c) => c.id === inForce.toClipId) : nextAdjacentClip(p, clip.id);
  return { seconds: (inForce?.durationUs ?? 0) / US, enabled: next !== undefined, maxSeconds: next ? Math.min(clipDurationUs(clip), clipDurationUs(next)) / 2 / US : 0 };
}

/** The selected video clip's effects: colour (FR-023: brightness, contrast, saturation, Reset to (0, 1, 1)) and transitions (FR-024, FR-025). */
export function EffectsInspector({ selection }: { selection: Selection }) {
  const t = useT();
  const headingId = useId();
  const colorId = useId();
  const transitionId = useId();
  const project = useProjectStore((s) => s.project);
  const clip = project?.clips.find((c) => c.id === selection.id);
  if (!project || !clip) return null;
  const p = colorParamsOf(clip.effects);
  const crossfade = crossfadeOf(project, clip);
  const clipSeconds = clipDurationUs(clip) / US;
  return (
    <section className="tx-section" aria-labelledby={headingId} data-testid="effects-inspector">
      <h3 id={headingId}>{t('effects.inspector.title')}</h3>
      <h4 id={colorId}>{t('effects.color.title')}</h4>
      <div className="tx-group" role="group" aria-labelledby={colorId}>
        <NumberField label={t('effects.color.brightness')} testId="effects-brightness" value={p.brightness} min={-1} max={1} step={STEP} onCommit={(v) => commit(clip.id, { brightness: v })} />
        <NumberField label={t('effects.color.contrast')} testId="effects-contrast" value={p.contrast} min={0} max={2} step={STEP} onCommit={(v) => commit(clip.id, { contrast: v })} />
        <NumberField label={t('effects.color.saturation')} testId="effects-saturation" value={p.saturation} min={0} max={3} step={STEP} onCommit={(v) => commit(clip.id, { saturation: v })} />
        <div className="tx-notice-actions">
          <button type="button" data-testid="effects-reset" disabled={isDefaultColor(p)} onClick={() => applyEffectEdit(resetColorAdjustCommand(clip.id))}>
            {t('effects.color.reset')}
          </button>
        </div>
      </div>
      <h4 id={transitionId}>{t('effects.transition.title')}</h4>
      <div className="tx-group" role="group" aria-labelledby={transitionId}>
        <NumberField label={t('effects.transition.fadeIn')} testId="effects-fade-in" value={fadeDurationUs(project.transitions, clip.id, 'fadeFromBlack') / US} min={0} max={clipSeconds} step={0.1} onCommit={(v) => setTransition(clip.id, 'fadeFromBlack', v)} />
        <NumberField label={t('effects.transition.fadeOut')} testId="effects-fade-out" value={fadeDurationUs(project.transitions, clip.id, 'fadeToBlack') / US} min={0} max={clipSeconds} step={0.1} onCommit={(v) => setTransition(clip.id, 'fadeToBlack', v)} />
        <fieldset disabled={!crossfade.enabled} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <NumberField label={t('effects.transition.crossfade')} testId="effects-crossfade" value={crossfade.seconds} min={0} max={crossfade.maxSeconds} step={0.1} onCommit={(v) => setTransition(clip.id, 'crossfade', v)} />
        </fieldset>
      </div>
    </section>
  );
}

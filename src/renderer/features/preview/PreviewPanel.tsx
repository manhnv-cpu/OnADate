import { useCallback, useRef, useState } from 'react';
import type { ProjectV1 } from '@shared/project/project-types';
import { Panel } from '../../app/Panel';
import { useT } from '../../i18n/i18n';
import type { DerivedInfo } from '../../state/derived-store';
import { useProjectStore } from '../../state/project-store';
import { DerivedProbes } from './derived-probes';
import { Transport } from './Transport';
import { usePreviewEngine } from './use-preview-engine';

function PreviewStage({ project }: { project: ProjectV1 }) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [derived, setDerived] = useState<ReadonlyMap<string, DerivedInfo>>(new Map());
  const onInfo = useCallback((assetId: string, info: DerivedInfo | undefined): void => {
    setDerived((prev) => {
      if (prev.get(assetId) === info) return prev;
      const next = new Map(prev);
      if (info) next.set(assetId, info);
      else next.delete(assetId);
      return next;
    });
  }, []);
  usePreviewEngine(canvasRef, project, derived);
  const waitingForProxy = project.clips.some((c) => !derived.get(c.assetId)?.proxyUrl);
  const message = project.clips.length === 0 ? t('preview.empty') : waitingForProxy ? t('preview.proxyPending') : null;
  return (
    <>
      <div className="preview-stage">
        <canvas ref={canvasRef} className="preview-canvas" data-testid="preview-canvas" role="img" aria-label={t('preview.canvas')} />
        {message && (
          <p className="preview-message muted" role="status">
            {message}
          </p>
        )}
      </div>
      <Transport project={project} />
      <DerivedProbes assets={project.assets} onInfo={onInfo} />
    </>
  );
}

export function PreviewPanel() {
  const t = useT();
  const project = useProjectStore((s) => s.project);
  // keyed by project id: opening another project gets a fresh canvas, engine and media pool
  return <Panel titleKey="panel.preview" className="preview">{project ? <PreviewStage key={project.id} project={project} /> : <p className="muted">{t('preview.noProject')}</p>}</Panel>;
}

import { useEffect } from 'react';
import type { MediaAsset } from '@shared/project/project-types';
import { useDerived } from '../../state/derived-store';
import type { DerivedInfo } from '../../state/derived-store';

function Probe({ assetId, onInfo }: { assetId: string; onInfo(assetId: string, info: DerivedInfo | undefined): void }) {
  const info = useDerived(assetId);
  useEffect(() => onInfo(assetId, info), [assetId, info, onInfo]);
  return null;
}

/** The derived store can only be read per asset through a hook: one invisible probe per asset reports its proxy URL upward. */
export function DerivedProbes({ assets, onInfo }: { assets: MediaAsset[]; onInfo(assetId: string, info: DerivedInfo | undefined): void }) {
  return (
    <>
      {assets.map((a) => (
        <Probe key={a.id} assetId={a.id} onInfo={onInfo} />
      ))}
    </>
  );
}

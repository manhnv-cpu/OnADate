// electron-builder `afterPack` hook (runs before fuses and signing). With a custom `electronDist` electron-builder keeps Electron's
// `default_app.asar`; BETO never uses it, so it is removed from the bundle copy in `dist/` (never from node_modules).
import { rmSync } from 'node:fs';
import path from 'node:path';

/** Deletes `<appOutDir>/<productFilename>.app/Contents/Resources/default_app.asar`; absent file is fine. */
export function removeDefaultApp(appOutDir, productFilename) {
  if (!productFilename || productFilename !== path.basename(productFilename)) throw new Error(`unsafe product filename ${JSON.stringify(productFilename)}`);
  rmSync(path.join(appOutDir, `${productFilename}.app`, 'Contents', 'Resources', 'default_app.asar'), { force: true });
}

export async function afterPack(context) {
  if (context.electronPlatformName !== undefined && context.electronPlatformName !== 'darwin') return;
  removeDefaultApp(context.appOutDir, context.packager.appInfo.productFilename);
}

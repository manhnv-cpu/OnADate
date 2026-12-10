// afterPack hook: Electron's launcher fallback `default_app.asar` must not ship (verify-dist [asar-layout] rejects it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterPack, removeDefaultApp } from './after-pack-remove-default-app.mjs';

const dirs = [];
function makeOut() {
  const out = mkdtempSync(path.join(tmpdir(), 'after-pack-test-'));
  dirs.push(out);
  const resources = path.join(out, 'BETO.app', 'Contents', 'Resources');
  mkdirSync(resources, { recursive: true });
  writeFileSync(path.join(resources, 'app.asar'), 'a');
  writeFileSync(path.join(resources, 'default_app.asar'), 'd');
  return { out, resources };
}
test.after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

test('test_afterPack_default_app_asar_is_removed_and_app_asar_is_kept', async () => {
  // Arrange
  const { out, resources } = makeOut();
  // Act
  await afterPack({ appOutDir: out, packager: { appInfo: { productFilename: 'BETO' } } });
  // Assert
  assert.equal(existsSync(path.join(resources, 'default_app.asar')), false);
  assert.equal(existsSync(path.join(resources, 'app.asar')), true);
});
test('test_afterPack_missing_default_app_asar_is_not_an_error', () => {
  const { out, resources } = makeOut();
  removeDefaultApp(out, 'BETO');
  assert.doesNotThrow(() => removeDefaultApp(out, 'BETO'));
  assert.equal(existsSync(path.join(resources, 'app.asar')), true);
});
test('test_afterPack_product_name_with_path_separator_is_refused', () => {
  const { out } = makeOut();
  assert.throws(() => removeDefaultApp(out, '../BETO'), /product/);
});

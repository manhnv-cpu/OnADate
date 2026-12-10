// BETO is for personal use (owner 2026-12-06): no update feed. The two update:* channels answer with fixed results and never touch the network.
import { describe, expect, it } from 'vitest';
import { checkForUpdate, installUpdate } from '../../../../src/main/update/update-service';

describe('updateService', () => {
  it('test_updateService_check_returns_not_available', () => {
    // Arrange + Act
    const r = checkForUpdate();
    // Assert
    expect(r).toEqual({ ok: true, data: { available: false } });
  });

  it('test_updateService_install_returns_UPDATE_NOT_DOWNLOADED', () => {
    // Arrange + Act
    const r = installUpdate();
    // Assert
    expect(!r.ok && r.error.code).toBe('UPDATE_NOT_DOWNLOADED');
  });
});

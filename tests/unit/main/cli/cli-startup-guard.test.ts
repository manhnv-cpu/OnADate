// beto-cli started straight from Electron (`electron out/main/cli.js ...`, no launcher): a start without the launcher's `--` or with a switch ahead of it is refused, and an
// BETO_CLI_USER_DATA_DIR that is not a folder the launcher would have made (own, private, beto-cli-*, directly in the temp dir) is not used (P01 review L9, direct-run issue).
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startupRefusal, trustedScratchDir } from '../../../../src/main/cli/cli-startup-guard';

describe('cliStartupGuard', () => {
  const ENTRY = '/repo/out/main/cli.js';

  it('test_cliStartupGuard_launcher_argv_is_accepted', () => {
    // the user's own options after the `--` are not Chromium's
    expect(startupRefusal([ENTRY, '--', 'validate', 'x.beto.json', '--preset', 'a'])).toBeNull();
  });

  it('test_cliStartupGuard_switch_before_the_separator_is_refused_by_name', () => {
    expect(startupRefusal([ENTRY, '--remote-debugging-port=9222', '--inspect', '--', 'validate', 'x'])).toBe('switches before -- are not accepted: --remote-debugging-port --inspect');
  });

  it('test_cliStartupGuard_no_separator_refuses_a_switch_before_the_command', () => {
    expect(startupRefusal([ENTRY, '--remote-debugging-port=0', 'capabilities'])).toContain('--remote-debugging-port');
  });

  it('test_cliStartupGuard_no_separator_refuses_a_switch_after_the_command', () => {
    expect(startupRefusal([ENTRY, 'capabilities', '--remote-debugging-port=0'])).toContain('--remote-debugging-port');
  });

  it('test_cliStartupGuard_switch_before_the_entry_file_is_refused', () => {
    // `electron --inspect=0 out/main/cli.js -- capabilities`: Electron keeps the switch in argv[1], ahead of the entry
    expect(startupRefusal(['--inspect=0', ENTRY, '--', 'capabilities'])).toBe('switches before -- are not accepted: --inspect');
  });

  it('test_cliStartupGuard_no_separator_and_no_switch_is_refused_with_the_launcher_hint', () => {
    expect(startupRefusal([ENTRY, 'capabilities'])).toContain('scripts/cli/beto-cli.mjs');
  });

  describe('trustedScratchDir', () => {
    let root = '';
    let tmp = '';
    beforeAll(() => {
      root = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cli-guard-test-')));
      tmp = root; // stands in for os.tmpdir()
    });
    afterAll(() => rmSync(root, { recursive: true, force: true }));
    const make = (name: string, mode = 0o700): string => {
      const dir = join(tmp, name);
      mkdirSync(dir, { mode });
      chmodSync(dir, mode);
      return dir;
    };

    it('test_cliStartupGuard_private_beto_cli_folder_in_tmp_is_trusted', () => {
      expect(trustedScratchDir(make('beto-cli-aaaa'), tmp)).toBe(join(tmp, 'beto-cli-aaaa'));
    });

    it.each([
      ['undefined', undefined],
      ['empty', ''],
      ['relative', 'beto-cli-rel'],
    ])('test_cliStartupGuard_%s_value_is_not_trusted', (_n, value) => {
      expect(trustedScratchDir(value, tmp)).toBeNull();
    });

    it('test_cliStartupGuard_folder_with_another_name_is_not_trusted', () => {
      expect(trustedScratchDir(make('evil-dir'), tmp)).toBeNull();
    });

    it('test_cliStartupGuard_folder_open_to_the_group_is_not_trusted', () => {
      expect(trustedScratchDir(make('beto-cli-open', 0o755), tmp)).toBeNull();
    });

    it('test_cliStartupGuard_folder_outside_the_temp_dir_is_not_trusted', () => {
      const elsewhere = mkdtempSync(join(realpathSync(tmpdir()), 'beto-cli-elsewhere-'));
      try {
        expect(trustedScratchDir(elsewhere, tmp)).toBeNull();
      } finally {
        rmSync(elsewhere, { recursive: true, force: true });
      }
    });

    it('test_cliStartupGuard_symlink_named_beto_cli_pointing_elsewhere_is_not_trusted', () => {
      const target = mkdtempSync(join(realpathSync(tmpdir()), 'target-'));
      const link = join(tmp, 'beto-cli-link');
      symlinkSync(target, link);
      try {
        expect(trustedScratchDir(link, tmp)).toBeNull();
      } finally {
        rmSync(target, { recursive: true, force: true });
      }
    });

    it('test_cliStartupGuard_a_file_is_not_trusted', () => {
      const file = join(tmp, 'beto-cli-file');
      writeFileSync(file, 'x', { mode: 0o600 });
      expect(trustedScratchDir(file, tmp)).toBeNull();
    });
  });
});

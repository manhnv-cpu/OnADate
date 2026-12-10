// Audit 2026-12-08 S-02/R-01, owner Q-E: a packaged BETO refuses EVERY argv element that starts with `-` (Chromium/Electron
// switches such as --renderer-cmd-prefix or --remote-debugging-port), except the macOS `-psn_*` process serial number.
import { describe, expect, it } from 'vitest';
import { blockedStartupSwitches, switchNames } from '../../../src/main/security/startup-switch-guard';

describe('startupSwitchGuard', () => {
  it.each(['--renderer-cmd-prefix=x', '--utility-cmd-prefix=x', '--gpu-launcher=x', '--remote-debugging-port=9222', '--foo'])(
    'test_startupSwitchGuard_packaged_with_any_dash_switch_returns_it (%s)',
    (sw) => {
      // Arrange
      const argv = [sw];
      // Act
      const blocked = blockedStartupSwitches(true, argv);
      // Assert
      expect(blocked).toEqual([sw]);
    },
  );

  it('test_startupSwitchGuard_packaged_single_dash_switch_is_blocked', () => {
    // Arrange: `-AppleLanguages (vi)` is the accepted casualty of Q-E; `-psn` without the underscore is not a serial number
    const argv = ['-AppleLanguages', '(vi)', '-psn', '-'];
    // Act
    const blocked = blockedStartupSwitches(true, argv);
    // Assert
    expect(blocked).toEqual(['-AppleLanguages', '-psn', '-']);
  });

  it('test_startupSwitchGuard_packaged_psn_arg_is_allowed', () => {
    // Arrange
    const argv = ['-psn_0_123'];
    // Act
    const blocked = blockedStartupSwitches(true, argv);
    // Assert
    expect(blocked).toEqual([]);
  });

  it('test_startupSwitchGuard_packaged_double_dash_psn_or_mixed_args_returns_every_switch_in_order', () => {
    // Arrange: plain (non-dash) args pass; `--psn_` is not the macOS form; `--` ends nothing, it is itself a switch
    const argv = ['/Users/u/a.beto', '--psn_0_1', '-psn_0_9', '--', '--inspect=9229', 'x'];
    // Act
    const blocked = blockedStartupSwitches(true, argv);
    // Assert
    expect(blocked).toEqual(['--psn_0_1', '--', '--inspect=9229']);
  });

  it('test_startupSwitchGuard_packaged_without_args_returns_empty', () => {
    // Arrange
    const argv: string[] = [];
    // Act
    const blocked = blockedStartupSwitches(true, argv);
    // Assert
    expect(blocked).toEqual([]);
  });

  it('test_startupSwitchGuard_unpackaged_returns_empty', () => {
    // Arrange: the dev build and the unpackaged e2e launch keep every switch
    const argv = ['--remote-debugging-port=9222', '--renderer-cmd-prefix=x', '-AppleLanguages', '(en)', '--foo'];
    // Act
    const blocked = blockedStartupSwitches(false, argv);
    // Assert
    expect(blocked).toEqual([]);
  });

  describe('switchNames (review L1: the stderr line carries no path and no control character)', () => {
    it.each([
      ['path', '-/Users/me/secret.mov', '-'],
      ['colon_value', '--x:/p/q', '--x'],
      ['equals_value', '--remote-debugging-port=9222', '--remote-debugging-port'],
      ['escape_and_newline', '--a\u001b[31mred\nforged', '--a'],
      ['plain_single_dash', '-AppleLanguages', '-AppleLanguages'],
      ['bare_double_dash', '--', '--'],
    ])('test_startupSwitchGuard_switchNames_%s_prints_only_the_safe_name', (_label, arg, expected) => {
      // Arrange
      const blocked = [arg];
      // Act
      const names = switchNames(blocked);
      // Assert
      expect(names).toEqual([expected]);
    });

    it('test_startupSwitchGuard_switchNames_control_characters_never_reach_the_output', () => {
      // Arrange
      const blocked = ['--\u001b]0;pwned\u0007', '-\nERROR forged line', '--ok\r\n'];
      // Act
      const out = switchNames(blocked).join(' ');
      // Assert
      expect(out).not.toMatch(/\p{Cc}/u); // any C0/C1 control character
      expect(switchNames(blocked)).toEqual(['--', '-', '--ok']);
    });

    it('test_startupSwitchGuard_switchNames_long_name_is_capped_at_64_chars', () => {
      // Arrange
      const blocked = [`--${'a'.repeat(200)}`];
      // Act
      const [name] = switchNames(blocked);
      // Assert
      expect(name).toBe(`--${'a'.repeat(62)}`);
    });
  });
});

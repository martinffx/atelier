import { describe, test, expect, mock, beforeEach, afterEach } from 'bun:test';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import * as os from 'os';
import * as TOML from 'smol-toml';

let inquirerAnswers: Record<string, unknown> = {};

// Hoisted mock: prevents interactive hangs during tests
mock.module('inquirer', () => ({
  default: {
    prompt: async () => inquirerAnswers,
  },
}));

mock.module('os', () => ({
  ...os,
  homedir: () => tempDir,
}));

import '../adapters/index.js';
import { init } from './init.js';
import { update } from './update.js';
import { remove } from './remove.js';

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'atelier-update-remove-test-'));
  inquirerAnswers = {};
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe('update', () => {
  test('throws when no config exists', async () => {
    await expect(update({ harness: 'codex' })).rejects.toThrow('.atelier/config.json not found');
  });

  test('throws when invalid --harness is provided', async () => {
    await init({ yes: true, harness: 'claude' });
    await expect(update({ harness: 'foobar' })).rejects.toThrow(
       'Invalid harness "foobar". Must be claude, opencode, codex, antigravity, or miso.'
    );
  });

  test('throws when requested harness is not configured', async () => {
    await init({ yes: true, harness: 'claude' });
    await expect(update({ harness: 'codex' })).rejects.toThrow(
      "Harness 'codex' is not configured"
    );
  });

  test('regenerates codex files without touching claude files', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'codex' });

    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/config.toml'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(true);

    const claudeSettingsBefore = readFileSync(join(tempDir, '.claude/settings.json'), 'utf-8');

    // Delete a codex file to prove regeneration
    rmSync(join(tempDir, '.codex/agents/sentinel.toml'));
    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(false);

    inquirerAnswers = {
      default_model: 'gpt-6.1-terra',
      sentinel: 'gpt-6-luna',
      oracle: 'gpt-6-sol',
      architect: 'gpt-6-sol',
      confirm: true,
    };
    await update({ harness: 'codex' });

    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/agents/oracle.toml'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/agents/architect.toml'))).toBe(true);
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);

    const claudeSettingsAfter = readFileSync(join(tempDir, '.claude/settings.json'), 'utf-8');
    expect(claudeSettingsAfter).toBe(claudeSettingsBefore);
  });

  test('does not persist config when user cancels the confirm prompt', async () => {
    await init({ yes: true, harness: 'codex' });

    const configBefore = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));

    inquirerAnswers = {
      default_model: 'gpt-6-luna',
      sentinel: 'gpt-6-luna',
      oracle: 'gpt-6-luna',
      architect: 'gpt-6-luna',
      confirm: false,
    };
    await update({ harness: 'codex' });

    const configAfter = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(configAfter).toEqual(configBefore);
  });

  test('prompts for harness when none is provided', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'codex' });

    rmSync(join(tempDir, '.codex/agents/sentinel.toml'));

    inquirerAnswers = {
      harness: 'codex',
      default_model: 'gpt-6.1-terra',
      sentinel: 'gpt-6-luna',
      oracle: 'gpt-6-sol',
      architect: 'gpt-6-sol',
      confirm: true,
    };
    await update({});

    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(true);
  });

  test('regenerates antigravity files without touching claude files', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'antigravity' });

    const claudeSettingsBefore = readFileSync(join(tempDir, '.claude/settings.json'), 'utf-8');
    rmSync(join(tempDir, '.gemini/config/agents/sentinel.md'));

    inquirerAnswers = {
      default_model: 'gemini-4-carbon',
      build_thinking: 'high',
      sentinel: 'flash_lite',
      oracle: 'pro',
      architect: 'inherit',
      keymaker: 'pro',
      confirm: true,
    };
    await update({ harness: 'antigravity' });

    expect(existsSync(join(tempDir, '.gemini/config/agents/sentinel.md'))).toBe(true);
    expect(JSON.parse(readFileSync(join(tempDir, '.gemini/antigravity-cli/settings.json'), 'utf-8')).model).toBe('Gemini 4 Carbon (High)');
    expect(readFileSync(join(tempDir, '.claude/settings.json'), 'utf-8')).toBe(claudeSettingsBefore);
  });

});

describe('remove', () => {
  test('throws when no config exists', async () => {
    await expect(remove({ harness: 'codex' })).rejects.toThrow('.atelier/config.json not found');
  });

  test('throws when invalid --harness is provided', async () => {
    await init({ yes: true, harness: 'claude' });
    await expect(remove({ harness: 'foobar' })).rejects.toThrow(
       'Invalid harness "foobar". Must be claude, opencode, codex, antigravity, or miso.'
    );
  });

  test('throws when requested harness is not configured', async () => {
    await init({ yes: true, harness: 'claude' });
    await expect(remove({ harness: 'codex' })).rejects.toThrow(
      "Harness 'codex' is not configured"
    );
  });

  test('removes only codex files and section, leaving claude untouched', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'codex' });

    expect(existsSync(join(tempDir, '.claude'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(true);

    await remove({ harness: 'codex' });

    // Codex agent files removed
    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(false);
    expect(existsSync(join(tempDir, '.codex/agents/oracle.toml'))).toBe(false);
    expect(existsSync(join(tempDir, '.codex/agents/architect.toml'))).toBe(false);

    // Claude files untouched
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.claude/agents/sentinel.md'))).toBe(true);

    // Config: claude section preserved, codex section removed
    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.claude).toBeDefined();
    expect(config.codex).toBeUndefined();
  });

  test('preserves custom keys in .codex/config.toml when removing codex', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'codex' });

    const configTomlPath = join(tempDir, '.codex/config.toml');
    const existing = TOML.parse(readFileSync(configTomlPath, 'utf-8')) as Record<string, unknown>;
    existing.custom_field = 'preserved';
    writeFileSync(configTomlPath, TOML.stringify(existing));

    await remove({ harness: 'codex' });

    expect(existsSync(configTomlPath)).toBe(true);
    const after = TOML.parse(readFileSync(configTomlPath, 'utf-8')) as Record<string, unknown>;
    expect(after.custom_field).toBe('preserved');
    expect(after.model).toBeUndefined();
    expect(after.model_reasoning_effort).toBeUndefined();
  });

  test('preserves custom keys in .claude/settings.json when removing claude', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'codex' });

    const settingsPath = join(tempDir, '.claude/settings.json');
    const existing = JSON.parse(readFileSync(settingsPath, 'utf-8'));
    existing.custom_field = 'preserved';
    writeFileSync(settingsPath, JSON.stringify(existing, null, 2));

    await remove({ harness: 'claude' });

    expect(existsSync(settingsPath)).toBe(true);
    const after = JSON.parse(readFileSync(settingsPath, 'utf-8'));
    expect(after.custom_field).toBe('preserved');
    expect(after.model).toBeUndefined();
    expect(after.$schema).toBeUndefined();
  });

  test('preserves custom keys in opencode.json when removing opencode', async () => {
    await init({ yes: true, harness: 'opencode' });
    await init({ yes: true, harness: 'claude' });

    const opencodeJsonPath = join(tempDir, '.config', 'opencode', 'opencode.json');
    const existing = JSON.parse(readFileSync(opencodeJsonPath, 'utf-8'));
    existing.custom_field = 'preserved';
    existing.agent.plan = { mode: 'primary', model: 'opencode/glm-5.3', reasoningEffort: 'high' };
    writeFileSync(opencodeJsonPath, JSON.stringify(existing, null, 2));

    await remove({ harness: 'opencode' });

    expect(existsSync(opencodeJsonPath)).toBe(true);
    const after = JSON.parse(readFileSync(opencodeJsonPath, 'utf-8'));
    expect(after.custom_field).toBe('preserved');
    expect(after.agent?.build).toBeUndefined();
    expect(after.agent?.plan).toBeUndefined();
  });

  test('throws on malformed .claude/settings.json during removal', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'codex' });

    const settingsPath = join(tempDir, '.claude/settings.json');
    writeFileSync(settingsPath, 'not valid json');

    await expect(remove({ harness: 'claude' })).rejects.toThrow('Failed to parse');
  });

  test('throws on malformed .codex/config.toml during removal', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'codex' });

    const configTomlPath = join(tempDir, '.codex/config.toml');
    writeFileSync(configTomlPath, 'not valid toml');

    await expect(remove({ harness: 'codex' })).rejects.toThrow('Failed to parse');
  });

  test('prompts for harness when none is provided', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'codex' });

    inquirerAnswers = { harness: 'codex' };
    await remove({});

    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(false);
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);
  });

  test('removes antigravity preserving unrelated settings.json keys and other harnesses', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'antigravity' });

    const settingsPath = join(tempDir, '.gemini/antigravity-cli/settings.json');
    const existing = JSON.parse(readFileSync(settingsPath, 'utf-8'));
    existing.trustedWorkspaces = ['/repo'];
    writeFileSync(settingsPath, JSON.stringify(existing, null, 2));

    await remove({ harness: 'antigravity' });

    expect(existsSync(join(tempDir, '.gemini/config/agents/sentinel.md'))).toBe(false);
    expect(existsSync(settingsPath)).toBe(true);
    expect(JSON.parse(readFileSync(settingsPath, 'utf-8'))).toEqual({ trustedWorkspaces: ['/repo'] });
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.claude).toBeDefined();
    expect(config.antigravity).toBeUndefined();
  });

  test('throws on malformed antigravity settings.json during removal', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'antigravity' });

    writeFileSync(join(tempDir, '.gemini/antigravity-cli/settings.json'), 'not valid json');

    await expect(remove({ harness: 'antigravity' })).rejects.toThrow('Failed to parse');
  });

});

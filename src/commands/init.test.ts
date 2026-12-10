import { describe, test, expect, mock, beforeEach, afterEach } from 'bun:test';
import { mkdtempSync, rmSync, existsSync, readFileSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import * as os from 'os';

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
  tempDir = mkdtempSync(join(tmpdir(), 'atelier-init-test-'));
  inquirerAnswers = {};
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe('init', () => {
  test('creates claude config and files with --yes', async () => {
    await init({ yes: true, harness: 'claude' });

    expect(existsSync(join(tempDir, '.atelier/config.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.claude/agents/sentinel.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.claude/agents/oracle.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.claude/agents/architect.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.claude/agents/keymaker.md'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.claude).toBeDefined();
    expect(config.claude.provider).toBe('anthropic');
    expect(config.opencode).toBeUndefined();
    expect(config.codex).toBeUndefined();
    expect(config.claude.agents).toHaveLength(4);
  });

  test('creates opencode config and files with --yes', async () => {
    await init({ yes: true, harness: 'opencode' });

    const opencodeDir = join(tempDir, '.config', 'opencode');

    expect(existsSync(join(tempDir, '.atelier/config.json'))).toBe(true);
    expect(existsSync(join(opencodeDir, 'opencode.json'))).toBe(true);
    expect(existsSync(join(opencodeDir, 'agent/sentinel.md'))).toBe(true);
    expect(existsSync(join(opencodeDir, 'plugins/atelier.js'))).toBe(false);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.opencode).toBeDefined();
    expect(config.opencode.provider).toBe('opencode-zen');
  });

  test('creates commands for installed user-invocable skills', async () => {
    const skillsDir = join(tempDir, '.agents', 'skills', 'invocable-skill');
    mkdirSync(skillsDir, { recursive: true });
    writeFileSync(join(skillsDir, 'SKILL.md'), '---\nname: invocable-skill\ndescription: An invocable skill\nuser-invocable: true\n---\n# Invocable\n');

    await init({ yes: true, harness: 'opencode' });

    const command = join(tempDir, '.config', 'opencode', 'command', 'invocable-skill.md');
    expect(existsSync(command)).toBe(true);
    expect(readFileSync(command, 'utf-8')).toContain('Activate the invocable-skill skill');
  });

  test('creates codex config and files with --yes', async () => {
    await init({ yes: true, harness: 'codex' });

    expect(existsSync(join(tempDir, '.atelier/config.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/config.toml'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/agents/oracle.toml'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/agents/architect.toml'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/agents/keymaker.toml'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.codex).toBeDefined();
    expect(config.codex.provider).toBe('openai');
    expect(config.codex.default_model).toBe('gpt-6.2-sol');
    expect(config.codex.agents).toHaveLength(4);
  });

  test('creates agy config and files with --yes', async () => {
    await init({ yes: true, harness: 'agy' });

    expect(existsSync(join(tempDir, '.atelier/config.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/antigravity-cli/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/config/agents/sentinel.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/config/agents/oracle.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/config/agents/architect.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/config/agents/keymaker.md'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.agy).toBeDefined();
    expect(config.agy.provider).toBe('google');
    expect(config.agy.default_model).toBe('gemini-4-neon');
    expect(config.agy.build_thinking).toBe('medium');
    expect(config.agy.agents).toHaveLength(4);

    const settings = JSON.parse(readFileSync(join(tempDir, '.gemini/antigravity-cli/settings.json'), 'utf-8'));
    expect(settings.$schema).toBe('https://antigravity.google/schemas/v1/settings.json');
    expect(settings.model).toBe('Gemini 4 Neon (Medium)');
  });

  test('prompts interactively for agy and creates config', async () => {
    inquirerAnswers = {
      default_model: 'gemini-4-hydrogen',
      build_thinking: 'xhigh',
      sentinel: 'flash_lite',
      oracle: 'pro',
      architect: 'pro',
      keymaker: 'inherit',
      confirm: true,
    };

    await init({ harness: 'agy' });

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.agy.default_model).toBe('gemini-4-hydrogen');
    expect(config.agy.build_thinking).toBe('xhigh');
    expect(config.agy.agents.find((a: any) => a.name === 'keymaker').model).toBe('inherit');

    const settings = JSON.parse(readFileSync(join(tempDir, '.gemini/antigravity-cli/settings.json'), 'utf-8'));
    expect(settings.model).toBe('Gemini 4 Hydrogen (XHigh)');
  });

  test('coexists with claude when adding agy as a second harness', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'agy' });

    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/antigravity-cli/settings.json'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.claude).toBeDefined();
    expect(config.agy).toBeDefined();
  });

  test('adds a second harness without removing the first', async () => {
    await init({ yes: true, harness: 'claude' });
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);

    await init({ yes: true, harness: 'codex' });

    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/config.toml'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.claude).toBeDefined();
    expect(config.codex).toBeDefined();
    expect(config.claude.agents).toHaveLength(4);
    expect(config.codex.agents).toHaveLength(4);
  });

  test('creates agy config and files with --yes', async () => {
    await init({ yes: true, harness: 'agy' });

    expect(existsSync(join(tempDir, '.atelier/config.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/antigravity-cli/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/config/agents/sentinel.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/config/agents/oracle.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/config/agents/architect.md'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/config/agents/keymaker.md'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.agy).toBeDefined();
    expect(config.agy.provider).toBe('google');
    expect(config.agy.default_model).toBe('gemini-4-neon');
    expect(config.agy.build_thinking).toBe('medium');
    expect(config.agy.agents).toHaveLength(4);

    const settings = JSON.parse(readFileSync(join(tempDir, '.gemini/antigravity-cli/settings.json'), 'utf-8'));
    expect(settings.$schema).toBe('https://antigravity.google/schemas/v1/settings.json');
    expect(settings.model).toBe('Gemini 4 Neon (Medium)');
  });

  test('prompts interactively for agy and creates config', async () => {
    inquirerAnswers = {
      default_model: 'gemini-4-hydrogen',
      build_thinking: 'xhigh',
      sentinel: 'flash_lite',
      oracle: 'pro',
      architect: 'pro',
      keymaker: 'inherit',
      confirm: true,
    };

    await init({ harness: 'agy' });

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.agy.default_model).toBe('gemini-4-hydrogen');
    expect(config.agy.build_thinking).toBe('xhigh');
    expect(config.agy.agents.find((a: any) => a.name === 'keymaker').model).toBe('inherit');

    const settings = JSON.parse(readFileSync(join(tempDir, '.gemini/antigravity-cli/settings.json'), 'utf-8'));
    expect(settings.model).toBe('Gemini 4 Hydrogen (XHigh)');
  });

  test('coexists with claude when adding agy as a second harness', async () => {
    await init({ yes: true, harness: 'claude' });
    await init({ yes: true, harness: 'agy' });

    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/antigravity-cli/settings.json'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.claude).toBeDefined();
    expect(config.agy).toBeDefined();
  });

  test('defaults to opencode-zen provider in --yes mode', async () => {
    await init({ yes: true, harness: 'opencode' });

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.opencode.provider).toBe('opencode-zen');
  });

  test('prompts for provider and creates config', async () => {
    inquirerAnswers = {
      provider: 'opencode-go',
      default_model: 'opencode-go/kimi-k3.1-pro',
      sentinel: 'opencode-go/deepseek-v4-flash',
      oracle: 'opencode-go/kimi-k2.6',
      architect: 'opencode-go/deepseek-v4-pro',
      confirm: true,
    };

    await init({ harness: 'opencode' });

    const opencodeDir = join(tempDir, '.config', 'opencode');

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.opencode).toBeDefined();
    expect(config.opencode.provider).toBe('opencode-go');
    expect(existsSync(join(opencodeDir, 'agent/sentinel.md'))).toBe(true);
  });

  test('prints the OpenAI authentication command after initialization', async () => {
    inquirerAnswers = {
      provider: 'openai',
      default_model: 'openai/gpt-6-astra',
      sentinel: 'openai/gpt-6-luna',
      oracle: 'openai/gpt-6-sol',
      architect: 'openai/gpt-6-sol',
      confirm: true,
    };
    const logs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => logs.push(args.join(' '));

    try {
      await init({ harness: 'opencode' });
    } finally {
      console.log = originalLog;
    }

    expect(logs).toContain('  opencode auth login --provider openai  # connect your OpenAI account');
  });

  test('throws when --yes is used without --harness', async () => {
    await expect(init({ yes: true })).rejects.toThrow(
       '`--yes` requires `--harness` (claude, opencode, codex, or agy).'
    );
  });

  test('throws when invalid --harness is provided', async () => {
    await expect(init({ harness: 'foobar' })).rejects.toThrow(
       'Invalid harness "foobar". Must be claude, opencode, codex, or agy.'
    );
  });

  test('prompts for harness and creates config interactively', async () => {
    inquirerAnswers = {
      harness: 'codex',
      default_model: 'gpt-6.1-terra',
      sentinel: 'gpt-6-luna',
      oracle: 'gpt-6-sol',
      architect: 'gpt-6-sol',
      confirm: true,
    };

    await init({});

    expect(existsSync(join(tempDir, '.atelier/config.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.codex/config.toml'))).toBe(true);

    const config = JSON.parse(readFileSync(join(tempDir, '.atelier/config.json'), 'utf-8'));
    expect(config.codex).toBeDefined();
    expect(config.codex.default_model).toBe('gpt-6.1-terra');
  });

  test('cancels when confirm prompt is false', async () => {
    inquirerAnswers = {
      harness: 'claude',
      default_model: 'opus',
      sentinel: 'haiku',
      oracle: 'opus',
      architect: 'opus',
      confirm: false,
    };

    await init({});

    expect(existsSync(join(tempDir, '.atelier/config.json'))).toBe(false);
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(false);
    expect(existsSync(join(tempDir, '.claude/agents/sentinel.md'))).toBe(false);
  });
});

describe('update', () => {
  test('throws when no config exists', async () => {
    await expect(update({ harness: 'claude' })).rejects.toThrow(
      '.atelier/config.json not found'
    );
  });

  test('regenerates claude files', async () => {
    await init({ yes: true, harness: 'claude' });
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);

    // Delete a file to prove regeneration
    rmSync(join(tempDir, '.claude/settings.json'));
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(false);

    inquirerAnswers = {
      default_model: 'opus',
      sentinel: 'haiku',
      oracle: 'opus',
      architect: 'sonnet',
      confirm: true,
    };
    await update({ harness: 'claude' });
    expect(existsSync(join(tempDir, '.claude/settings.json'))).toBe(true);
  });

  test('regenerates opencode files', async () => {
    const opencodeDir = join(tempDir, '.config', 'opencode');

    await init({ yes: true, harness: 'opencode' });
    expect(existsSync(join(opencodeDir, 'opencode.json'))).toBe(true);

    rmSync(join(opencodeDir, 'opencode.json'));
    expect(existsSync(join(opencodeDir, 'opencode.json'))).toBe(false);

    inquirerAnswers = {
      provider: 'opencode-zen',
      default_model: 'opencode/kimi-k3',
      sentinel: 'opencode/minimax-m2.7',
      oracle: 'opencode/kimi-k2.6',
      architect: 'opencode/deepseek-v4-pro',
      confirm: true,
    };
    await update({ harness: 'opencode' });
    expect(existsSync(join(opencodeDir, 'opencode.json'))).toBe(true);
  });

  test('regenerates agy files', async () => {
    await init({ yes: true, harness: 'agy' });
    const settingsPath = join(tempDir, '.gemini/antigravity-cli/settings.json');
    expect(existsSync(settingsPath)).toBe(true);

    rmSync(settingsPath);
    expect(existsSync(settingsPath)).toBe(false);

    inquirerAnswers = {
      default_model: 'gemini-4-carbon',
      build_thinking: 'high',
      sentinel: 'flash_lite',
      oracle: 'pro',
      architect: 'flash',
      keymaker: 'flash',
      confirm: true,
    };
    await update({ harness: 'agy' });
    expect(existsSync(settingsPath)).toBe(true);
    expect(JSON.parse(readFileSync(settingsPath, 'utf-8')).model).toBe('Gemini 4 Carbon (High)');
  });
});

describe('remove', () => {
  test('throws when no config exists', async () => {
    await expect(remove({ harness: 'claude' })).rejects.toThrow(
      '.atelier/config.json not found'
    );
  });

  test('removes claude files', async () => {
    await init({ yes: true, harness: 'claude' });
    expect(existsSync(join(tempDir, '.claude/agents'))).toBe(true);
    expect(existsSync(join(tempDir, '.atelier'))).toBe(true);

    await remove({ harness: 'claude' });

    expect(existsSync(join(tempDir, '.claude/agents/sentinel.md'))).toBe(false);
    expect(existsSync(join(tempDir, '.claude/agents/oracle.md'))).toBe(false);
    expect(existsSync(join(tempDir, '.claude/agents/architect.md'))).toBe(false);
    expect(existsSync(join(tempDir, '.atelier'))).toBe(false);
  });

  test('removes opencode files', async () => {
    const opencodeDir = join(tempDir, '.config', 'opencode');

    await init({ yes: true, harness: 'opencode' });
    expect(existsSync(join(opencodeDir, 'agent'))).toBe(true);
    expect(existsSync(join(tempDir, '.atelier'))).toBe(true);

    await remove({ harness: 'opencode' });

    expect(existsSync(join(opencodeDir, 'agent/sentinel.md'))).toBe(false);
    expect(existsSync(join(opencodeDir, 'plugins/atelier.js'))).toBe(false);
    expect(existsSync(join(opencodeDir, 'opencode.json'))).toBe(false);
    expect(existsSync(join(tempDir, '.atelier'))).toBe(false);
  });

  test('removes codex files', async () => {
    await init({ yes: true, harness: 'codex' });
    expect(existsSync(join(tempDir, '.codex/agents'))).toBe(true);
    expect(existsSync(join(tempDir, '.atelier'))).toBe(true);

    await remove({ harness: 'codex' });

    expect(existsSync(join(tempDir, '.codex/agents/sentinel.toml'))).toBe(false);
    expect(existsSync(join(tempDir, '.codex/agents/oracle.toml'))).toBe(false);
    expect(existsSync(join(tempDir, '.codex/agents/architect.toml'))).toBe(false);
    expect(existsSync(join(tempDir, '.codex/config.toml'))).toBe(false);
    expect(existsSync(join(tempDir, '.atelier'))).toBe(false);
  });

  test('removes agy files', async () => {
    await init({ yes: true, harness: 'agy' });
    expect(existsSync(join(tempDir, '.gemini/config/agents'))).toBe(true);
    expect(existsSync(join(tempDir, '.gemini/antigravity-cli/settings.json'))).toBe(true);
    expect(existsSync(join(tempDir, '.atelier'))).toBe(true);

    await remove({ harness: 'agy' });

    expect(existsSync(join(tempDir, '.gemini/config/agents/sentinel.md'))).toBe(false);
    expect(existsSync(join(tempDir, '.gemini/config/agents/oracle.md'))).toBe(false);
    expect(existsSync(join(tempDir, '.gemini/config/agents/architect.md'))).toBe(false);
    expect(existsSync(join(tempDir, '.gemini/config/agents/keymaker.md'))).toBe(false);
    expect(existsSync(join(tempDir, '.gemini/config/agents'))).toBe(false);
    expect(existsSync(join(tempDir, '.gemini/antigravity-cli/settings.json'))).toBe(false);
    expect(existsSync(join(tempDir, '.atelier'))).toBe(false);
  });
});

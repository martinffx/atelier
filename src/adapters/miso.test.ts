import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import matter from 'gray-matter';
import * as TOML from 'smol-toml';
import { misoAdapter } from './miso.js';
import { AGENT_NAMES } from '../constants.js';
import { HarnessConfigError } from '../utils/errors.js';
import { thinkingChoices, recommendedThinkingFor } from '../utils/thinking.js';
import type { MisoConfig } from '../types.js';

// Frontmatter keys Miso accepts (deny_unknown_fields in src/agent/definitions.rs).
const MISO_KEYS = ['name', 'color', 'description', 'provider', 'model', 'reasoning_effort', 'tools'];

const section = (provider?: 'openai' | 'openrouter'): MisoConfig => misoAdapter.defaultSection(provider) as MisoConfig;

describe('miso adapter', () => {
  let basePath: string;
  const tomlPath = () => join(basePath, 'miso.toml');
  const agentFile = (name: string) => join(basePath, 'agents', `${name}.md`);

  const savedXdg = process.env.XDG_CONFIG_HOME;

  beforeEach(() => {
    basePath = mkdtempSync(join(tmpdir(), 'atelier-miso-'));
    // Keep defaultSection/promptSection off the real ~/.config/miso.
    process.env.XDG_CONFIG_HOME = join(basePath, 'xdg');
  });
  afterEach(() => {
    if (savedXdg === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = savedXdg;
    rmSync(basePath, { recursive: true, force: true });
  });

  it('defaults to openrouter with Gemini 4 Neon as the session model', () => {
    const defaults = section();
    expect(defaults.provider).toBe('openrouter');
    expect(defaults.default_model).toBe('openrouter/google/gemini-4-neon');
  });

  it('openai defaults use Miso-valid effort levels', () => {
    const defaults = section('openai');
    expect(defaults.default_model).toBe('openai/gpt-6.2-sol');
    for (const level of [defaults.build_thinking, ...defaults.agents.map(a => a.thinking)]) {
      expect(['default', 'low', 'medium', 'high']).toContain(level);
    }
    // Oracle's xhigh recommendation on Astra is clamped to high.
    expect(defaults.agents.find(a => a.name === 'oracle')!.thinking).toBe('high');
  });

  it('renders only Miso-valid frontmatter keys', () => {
    const config = section('openrouter');
    config.agents[0].thinking = 'default';
    misoAdapter.installAgents(config, basePath);
    for (const name of AGENT_NAMES) {
      const { data, content } = matter(readFileSync(agentFile(name), 'utf-8'));
      for (const key of Object.keys(data)) expect(MISO_KEYS).toContain(key);
      expect(data.name).toBe(name);
      expect(typeof data.description).toBe('string');
      expect(data.model).toBe(config.agents.find(a => a.name === name)!.model);
      expect(content.trim().length).toBeGreaterThan(0);
    }
  });

  it('restricts read-only agents to read/shell/skill and leaves keymaker unrestricted', () => {
    misoAdapter.installAgents(section(), basePath);
    for (const name of ['sentinel', 'oracle', 'architect']) {
      expect(matter(readFileSync(agentFile(name), 'utf-8')).data.tools).toEqual(['read', 'shell', 'skill']);
    }
    expect('tools' in matter(readFileSync(agentFile('keymaker'), 'utf-8')).data).toBe(false);
  });

  it('omits reasoning_effort for default thinking and writes it otherwise', () => {
    const config = section();
    config.agents = config.agents.map(a => ({ ...a, thinking: a.name === 'oracle' ? 'high' : 'default' }));
    misoAdapter.installAgents(config, basePath);
    expect(matter(readFileSync(agentFile('oracle'), 'utf-8')).data.reasoning_effort).toBe('high');
    expect('reasoning_effort' in matter(readFileSync(agentFile('sentinel'), 'utf-8')).data).toBe(false);
  });

  it('rejects thinking levels Miso does not accept', () => {
    const config = section();
    config.build_thinking = 'xhigh';
    expect(() => misoAdapter.installAgents(config, basePath)).toThrow();
  });

  describe('thinking', () => {
    it('intersects OpenCode model levels with Miso levels', () => {
      expect(thinkingChoices('miso', 'openai/gpt-6.2-sol')).toEqual(['default', 'low', 'medium', 'high']);
      expect(thinkingChoices('miso', 'openrouter/z-ai/glm-5.3')).toEqual(['default', 'low', 'high']);
      expect(thinkingChoices('miso', 'openrouter/xiaomi/mimo-v2.6-pro')).toEqual(['default']);
      expect(thinkingChoices('miso', 'openrouter/unknown/custom')).toEqual(['default']);
    });

    it('clamps recommendations Miso cannot express', () => {
      expect(recommendedThinkingFor('miso', 'openai/gpt-6.2-astra', 'oracle')).toEqual(['high']);
      expect(recommendedThinkingFor('miso', 'openai/gpt-6.2-sol', 'oracle')).toEqual(['high']);
      expect(recommendedThinkingFor('miso', 'openrouter/xiaomi/mimo-v2.6-pro', 'sentinel')).toEqual(['default']);
      expect(recommendedThinkingFor('opencode', 'openai/gpt-6.2-astra', 'oracle')).toEqual(['xhigh']);
    });
  });

  describe('mergeHarnessConfig', () => {
    it('creates miso.toml (and its directory) when missing', () => {
      const dir = join(basePath, 'nested');
      misoAdapter.mergeHarnessConfig(section('openai'), dir);
      const parsed = TOML.parse(readFileSync(join(dir, 'miso.toml'), 'utf-8'));
      expect(parsed.model).toBe('openai/gpt-6.2-sol');
      expect(parsed.reasoning_effort).toBe('medium');
    });

    it('preserves theme and [tools.limits]', () => {
      writeFileSync(tomlPath(), 'theme = "catppuccin"\nlog_level = "debug"\nmodel = "old/model"\nreasoning_effort = "low"\n\n[tools.limits]\nread_lines = 500\n');
      misoAdapter.mergeHarnessConfig(section('openai'), basePath);
      const parsed = TOML.parse(readFileSync(tomlPath(), 'utf-8')) as any;
      expect(parsed.theme).toBe('catppuccin');
      expect(parsed.log_level).toBe('debug');
      expect(parsed.tools.limits.read_lines).toBe(500);
      expect(parsed.model).toBe('openai/gpt-6.2-sol');
      expect(parsed.reasoning_effort).toBe('medium');
    });

    it('deletes reasoning_effort when thinking is default', () => {
      writeFileSync(tomlPath(), 'reasoning_effort = "high"\ntheme = "dracula"\n');
      const config = section();
      config.build_thinking = 'default';
      misoAdapter.mergeHarnessConfig(config, basePath);
      const parsed = TOML.parse(readFileSync(tomlPath(), 'utf-8'));
      expect('reasoning_effort' in parsed).toBe(false);
      expect(parsed.theme).toBe('dracula');
    });

    it('throws HarnessConfigError on malformed toml', () => {
      writeFileSync(tomlPath(), 'not = [valid');
      expect(() => misoAdapter.mergeHarnessConfig(section(), basePath)).toThrow(HarnessConfigError);
    });
  });

  describe('remove', () => {
    it('deletes agent files, the empty agents dir and unchanged model keys, keeping the rest', () => {
      writeFileSync(tomlPath(), 'theme = "dracula"\n');
      const config = section();
      misoAdapter.mergeHarnessConfig(config, basePath);
      misoAdapter.installAgents(config, basePath);
      misoAdapter.remove(config, basePath);
      for (const name of AGENT_NAMES) expect(existsSync(agentFile(name))).toBe(false);
      expect(existsSync(join(basePath, 'agents'))).toBe(false);
      expect(TOML.parse(readFileSync(tomlPath(), 'utf-8'))).toEqual({ theme: 'dracula' });
    });

    it('removes miso.toml when nothing else is left', () => {
      const config = section();
      misoAdapter.mergeHarnessConfig(config, basePath);
      misoAdapter.remove(config, basePath);
      expect(existsSync(tomlPath())).toBe(false);
    });

    it('leaves user-changed keys and user agent files alone', () => {
      const config = section();
      misoAdapter.mergeHarnessConfig(config, basePath);
      misoAdapter.installAgents(config, basePath);
      writeFileSync(join(basePath, 'agents', 'mine.md'), '---\ndescription: mine\n---\nbody\n');
      writeFileSync(tomlPath(), 'model = "openrouter/other/model"\nreasoning_effort = "low"\n');
      misoAdapter.remove(config, basePath);
      expect(TOML.parse(readFileSync(tomlPath(), 'utf-8'))).toEqual({ model: 'openrouter/other/model', reasoning_effort: 'low' });
      expect(existsSync(join(basePath, 'agents', 'mine.md'))).toBe(true);
    });

    it('is a no-op when nothing is installed', () => {
      mkdirSync(basePath, { recursive: true });
      expect(() => misoAdapter.remove(section(), basePath)).not.toThrow();
    });
  });

  describe('defaultSection with an existing miso.toml', () => {
    const withXdg = <T,>(fn: () => T): T => {
      const saved = process.env.XDG_CONFIG_HOME;
      process.env.XDG_CONFIG_HOME = basePath;
      try { return fn(); } finally {
        if (saved === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = saved;
      }
    };

    it('infers provider, model and effort from miso.toml', () => {
      mkdirSync(join(basePath, 'miso'));
      writeFileSync(join(basePath, 'miso', 'miso.toml'), 'model = "openrouter/google/gemini-4-argon"\nreasoning_effort = "medium"\n');
      const result = withXdg(() => section());
      expect(result.provider).toBe('openrouter');
      expect(result.default_model).toBe('openrouter/google/gemini-4-argon');
      expect(result.build_thinking).toBe('medium');
      expect(result.agents.find(a => a.name === 'oracle')!.model).toBe('openrouter/google/gemini-4-neon');
    });

    it('falls back to openrouter for an unknown prefix', () => {
      mkdirSync(join(basePath, 'miso'));
      writeFileSync(join(basePath, 'miso', 'miso.toml'), 'model = "other/x"\n');
      expect(withXdg(() => section()).provider).toBe('openrouter');
    });
  });

  describe('promptSection', () => {
    const run = async (xdg: string) => {
      const saved = process.env.XDG_CONFIG_HOME;
      process.env.XDG_CONFIG_HOME = xdg;
      const batches: any[][] = [];
      const prompt = {
        prompt: async (batch: any[]) => {
          batches.push(batch);
          const answers: Record<string, unknown> = {};
          for (const q of batch) answers[q.name] = q.type === 'search' ? (await q.source(undefined))[0]?.value : q.default;
          return answers;
        },
      } as any;
      try {
        return await misoAdapter.promptSection(prompt, section());
      } finally {
        if (saved === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = saved;
      }
    };

    it('preselects the session model and effort already in miso.toml', async () => {
      mkdirSync(join(basePath, 'miso'));
      writeFileSync(join(basePath, 'miso', 'miso.toml'), 'model = "openai/gpt-6.1-sol"\nreasoning_effort = "low"\n');
      const result = await run(basePath) as MisoConfig;
      expect(result.default_model).toBe('openai/gpt-6.1-sol');
      expect(result.build_thinking).toBe('low');
    });

    it('falls back to the provider default without a miso.toml', async () => {
      const result = await run(basePath) as MisoConfig;
      expect(result.default_model).toBe('openrouter/google/gemini-4-neon');
    });
  });

  it('fileList reports miso.toml and the four agent files', () => {
    const files = misoAdapter.fileList(basePath);
    expect(files.map(f => f.path)).toEqual([tomlPath(), ...AGENT_NAMES.map(agentFile)]);
    expect(files.every(f => !f.exists)).toBe(true);
  });
});

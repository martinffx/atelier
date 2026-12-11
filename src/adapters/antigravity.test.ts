import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import matter from 'gray-matter';
import { antigravityAdapter } from './antigravity.js';
import { ANTIGRAVITY_AGENT_MODELS } from '../utils/schemas.js';
import { FileWriteError, HarnessConfigError } from '../utils/errors.js';
import { readTemplate } from '../utils/templates.js';
import { AGENT_NAMES } from '../constants.js';
import type { AntigravityConfig } from '../types.js';
import type { Thinking } from '../utils/thinking.js';

type Prompter = typeof import('inquirer').default;

function scriptedPrompt(overrides: Record<string, unknown> = {}) {
  const batches: any[][] = [];
  const prompt = {
    prompt: async (batch: any[]) => {
      batches.push(batch);
      const answers: Record<string, unknown> = {};
      for (const q of batch) {
        if (q.type === 'search') answers[q.name] = (await q.source(undefined))[0]?.value;
        else answers[q.name] = q.default;
      }
      for (const [name, value] of Object.entries(overrides)) {
        if (!(name in answers)) continue;
        if (value === undefined) delete answers[name];
        else answers[name] = value;
      }
      return answers;
    },
  } as unknown as Prompter;
  return { prompt, batches };
}

const section = (): AntigravityConfig => antigravityAdapter.defaultSection() as AntigravityConfig;

describe('antigravity adapter', () => {
  let basePath: string;

  beforeEach(() => {
    basePath = mkdtempSync(join(tmpdir(), 'atelier-antigravity-'));
  });

  afterEach(() => {
    rmSync(basePath, { recursive: true, force: true });
  });

  const settingsFile = () => join(basePath, '.gemini', 'antigravity-cli', 'settings.json');
  const agentsDir = () => join(basePath, '.gemini', 'config', 'agents');

  it('defaultSection returns google defaults without plan or per-agent thinking', () => {
    const defaults = section();
    expect(defaults.provider).toBe('google');
    expect(defaults.default_model).toBe('gemini-pro-orchestrator-neon');
    expect(defaults.build_thinking).toBe('default');
    expect('plan_thinking' in defaults).toBe(false);
    expect(defaults.agents).toEqual([
      { template: 'sentinel', name: 'sentinel', model: 'flash_lite' },
      { template: 'oracle', name: 'oracle', model: 'inherit' },
      { template: 'architect', name: 'architect', model: 'pro' },
      { template: 'keymaker', name: 'keymaker', model: 'flash' },
    ]);
    for (const agent of defaults.agents) {
      expect('thinking' in agent).toBe(false);
    }
  });

  it('modelsForProvider returns the Gemini Antigravity catalog', () => {
    expect(antigravityAdapter.modelsForProvider()).toEqual([
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-4-hydrogen',
      'gemini-pro-orchestrator-neon',
      'gemini-pro-orchestrator',
      'gemini-pro-orchestrator-argon',
    ]);
  });

  describe('promptSection', () => {
    it('asks session model, skips thinking for Orchestrator default, then 4-item tier lists in order without per-agent thinking', async () => {
      const { prompt, batches } = scriptedPrompt();
      const result = await antigravityAdapter.promptSection(prompt, section()) as AntigravityConfig;
      const questions = batches.flat();

      expect(questions.map(q => q.name)).toEqual([
        'default_model',
        'sentinel',
        'oracle',
        'architect',
        'keymaker',
      ]);

      expect(questions[0].type).toBe('search');

      const expectedDefaults: Record<string, string> = {
        sentinel: 'flash_lite',
        oracle: 'inherit',
        architect: 'pro',
        keymaker: 'flash',
      };
      const tierHints: Record<string, string> = {
        inherit: 'uses session model',
        flash_lite: 'lightest tier (Antigravity-managed)',
        flash: 'mid tier (Antigravity-managed)',
        pro: 'high tier (Antigravity-managed)',
      };
      for (const name of AGENT_NAMES) {
        const q = questions.find(item => item.name === name);
        expect(q.type).toBe('list');
        expect(q.message).toBe(`Select model tier for ${name}`);
        expect(q.default).toBe(expectedDefaults[name]);
        expect(q.choices).toEqual(ANTIGRAVITY_AGENT_MODELS.map(value => ({
          name: value === expectedDefaults[name]
            ? `${value} (recommended) — ${tierHints[value]}`
            : `${value} — ${tierHints[value]}`,
          value,
        })));
      }

      expect(result).toEqual(section());
    });

    it('prompts build_thinking when an adjustable session model is selected', async () => {
      const { prompt, batches } = scriptedPrompt({ default_model: 'gemini-4-neon' });
      const result = await antigravityAdapter.promptSection(prompt, section()) as AntigravityConfig;
      const questions = batches.flat();

      expect(questions.map(q => q.name)).toEqual([
        'default_model',
        'build_thinking',
        'sentinel',
        'oracle',
        'architect',
        'keymaker',
      ]);
      expect(questions[1].type).toBe('list');
      expect(questions[1].message).toBe('Select thinking for session (gemini-4-neon)');
      expect(questions[1].default).toBe('medium');
      expect(result.default_model).toBe('gemini-4-neon');
      expect(result.build_thinking).toBe('medium');
    });

    it('skips build_thinking and resets it to default when switching to an Orchestrator model', async () => {
      const saved: AntigravityConfig = {
        ...section(),
        default_model: 'gemini-4-neon',
        build_thinking: 'high',
      };
      const { prompt, batches } = scriptedPrompt({ default_model: 'gemini-pro-orchestrator-neon' });
      const result = await antigravityAdapter.promptSection(prompt, saved) as AntigravityConfig;

      expect(batches.flat().map(q => q.name)).toEqual([
        'default_model',
        'sentinel',
        'oracle',
        'architect',
        'keymaker',
      ]);
      expect(result.default_model).toBe('gemini-pro-orchestrator-neon');
      expect(result.build_thinking).toBe('default');
    });

    it('preselects saved selections while marking defaults recommended', async () => {
      const saved: AntigravityConfig = {
        provider: 'google',
        default_model: 'gemini-4-carbon',
        build_thinking: 'high',
        agents: [
          { template: 'sentinel', name: 'sentinel', model: 'inherit' },
          { template: 'oracle', name: 'oracle', model: 'flash' },
          { template: 'architect', name: 'architect', model: 'pro' },
          { template: 'keymaker', name: 'keymaker', model: 'pro' },
        ],
      };
      const { prompt, batches } = scriptedPrompt();
      const result = await antigravityAdapter.promptSection(prompt, saved) as AntigravityConfig;
      const qs = batches.flat();

      const sessionChoices = await qs[0].source(undefined);
      expect(sessionChoices[0]).toEqual({ name: 'gemini-4-carbon', value: 'gemini-4-carbon' });
      expect(sessionChoices.find((c: any) => c.value === 'gemini-pro-orchestrator-neon').name).toBe('gemini-pro-orchestrator-neon (recommended)');

      expect(qs.map(q => q.name)).toEqual([
        'default_model',
        'build_thinking',
        'sentinel',
        'oracle',
        'architect',
        'keymaker',
      ]);
      expect(qs[1].message).toBe('Select thinking for session (gemini-4-carbon)');
      expect(qs[1].default).toBe('high');
      expect(qs.find(q => q.name === 'sentinel').default).toBe('inherit');
      expect(qs.find(q => q.name === 'oracle').default).toBe('flash');
      expect(qs.find(q => q.name === 'architect').default).toBe('pro');
      expect(qs.find(q => q.name === 'keymaker').default).toBe('pro');
      expect(result).toEqual(saved);
    });

    it('supports interactive custom model entry without duplicating exact matches', async () => {
      const { prompt, batches } = scriptedPrompt({ default_model: 'Claude Opus 5.5 (High)' });
      const result = await antigravityAdapter.promptSection(prompt, section()) as AntigravityConfig;
      const sessionQ = batches.flat().find(q => q.name === 'default_model');

      // Empty or whitespace input preserves catalog with no custom option
      expect((await sessionQ.source(undefined)).some((c: any) => c.name.startsWith('Use custom:'))).toBe(false);
      expect((await sessionQ.source('   ')).some((c: any) => c.name.startsWith('Use custom:'))).toBe(false);

      // Exact match (case-insensitive or with trailing (recommended)) does not append custom option
      expect(await sessionQ.source('gemini-pro-orchestrator-neon')).toEqual([
        { name: 'gemini-pro-orchestrator-neon (recommended)', value: 'gemini-pro-orchestrator-neon' },
      ]);
      expect(await sessionQ.source('GEMINI-PRO-ORCHESTRATOR-NEON')).toEqual([
        { name: 'gemini-pro-orchestrator-neon (recommended)', value: 'gemini-pro-orchestrator-neon' },
      ]);
      expect(await sessionQ.source('gemini-pro-orchestrator-neon (recommended)')).toEqual([
        { name: 'gemini-pro-orchestrator-neon (recommended)', value: 'gemini-pro-orchestrator-neon' },
      ]);

      // Partial substring match appends custom option after matches
      const partial = await sessionQ.source('neon');
      expect(partial.map((c: any) => c.value)).toEqual([
        'gemini-pro-orchestrator-neon',
        'gemini-4-neon',
        'neon',
      ]);
      expect(partial.at(-1)).toEqual({ name: 'Use custom: neon', value: 'neon' });

      // Unknown custom model trims whitespace and offers custom entry
      expect(await sessionQ.source('  Claude Opus 5.5 (High)  ')).toEqual([
        { name: 'Use custom: Claude Opus 5.5 (High)', value: 'Claude Opus 5.5 (High)' },
      ]);

      expect(result.default_model).toBe('Claude Opus 5.5 (High)');
      expect(result.build_thinking).toBe('default');
    });

    it('preserves a saved custom session model across updates', async () => {
      const saved: AntigravityConfig = {
        ...section(),
        default_model: 'Claude Opus 5.5 (High)',
        build_thinking: 'default',
      };
      const { prompt, batches } = scriptedPrompt();
      const result = await antigravityAdapter.promptSection(prompt, saved) as AntigravityConfig;
      const sessionQ = batches.flat().find(q => q.name === 'default_model');

      const choices = await sessionQ.source(undefined);
      expect(choices[0]).toEqual({ name: 'Claude Opus 5.5 (High)', value: 'Claude Opus 5.5 (High)' });
      expect(await sessionQ.source('claude opus 5.5 (high)')).toEqual([
        { name: 'Claude Opus 5.5 (High)', value: 'Claude Opus 5.5 (High)' },
      ]);
      expect(result.default_model).toBe('Claude Opus 5.5 (High)');
      expect(result.build_thinking).toBe('default');
    });

    it('handles partial configs, omitted answers, and does not mutate input', async () => {
      const original: AntigravityConfig = {
        default_model: 'gemini-4-hydrogen',
        build_thinking: 'xhigh',
        agents: [
          { template: 'oracle', name: 'oracle', model: 'inherit' },
        ],
      };
      const snapshot = structuredClone(original);

      const { prompt } = scriptedPrompt({
        default_model: undefined,
        build_thinking: undefined,
        sentinel: undefined,
        oracle: undefined,
        architect: 'pro',
        keymaker: undefined,
      });
      const result = await antigravityAdapter.promptSection(prompt, original) as AntigravityConfig;

      expect(original).toEqual(snapshot);
      expect(result.provider).toBe('google');
      expect(result.default_model).toBe('gemini-4-hydrogen');
      expect(result.build_thinking).toBe('xhigh');
      expect(result.agents).toEqual([
        { template: 'sentinel', name: 'sentinel', model: 'flash_lite' },
        { template: 'oracle', name: 'oracle', model: 'inherit' },
        { template: 'architect', name: 'architect', model: 'pro' },
        { template: 'keymaker', name: 'keymaker', model: 'flash' },
      ]);
    });
  });

  describe('installAgents', () => {
    it('writes four agent markdown files enforcing read-only vs write roles', () => {
      const cfg = section();
      antigravityAdapter.installAgents(cfg, basePath);

      for (const agent of cfg.agents) {
        const filePath = join(agentsDir(), `${agent.name}.md`);
        expect(existsSync(filePath)).toBe(true);
        const raw = readFileSync(filePath, 'utf-8');
        const template = readTemplate(agent.template);
        expect(raw).toContain(`description: ${JSON.stringify(template.description)}`);

        const parsed = matter(raw);
        expect(parsed.data.name).toBe(agent.name);
        expect(parsed.data.description).toBe(template.description);
        expect(parsed.data.model).toBe(agent.model);
        expect(parsed.data.mainAgent).toBe(false);
        expect(parsed.data.subagent).toBe(true);
        expect(parsed.content.trim()).toBe(template.body);

        if (agent.name === 'keymaker') {
          expect(parsed.data.tools).toEqual(['read_file', 'write_file', 'edit_file', 'run_command', 'search_web', 'send_message']);
          expect(parsed.data.commandExecutionPolicy).toBeUndefined();
        } else {
          expect(parsed.data.commandExecutionPolicy).toBe('sandbox');
          expect(parsed.data.tools).toEqual(['read_file', 'run_command', 'search_web', 'send_message']);
          expect(parsed.data.tools).not.toContain('write_file');
          expect(parsed.data.tools).not.toContain('edit_file');
        }
      }
    });

    it('wraps directory creation errors in FileWriteError', () => {
      mkdirSync(join(basePath, '.gemini', 'config'), { recursive: true });
      writeFileSync(agentsDir(), 'blocking file');
      expect(() => antigravityAdapter.installAgents(section(), basePath)).toThrow(FileWriteError);
    });
  });

  describe('mergeHarnessConfig', () => {
    const labelCases: Array<[string, Thinking | undefined, string]> = [
      ['gemini-4-neon', 'low', 'Gemini 4 Neon (Low)'],
      ['gemini-4-neon', 'medium', 'Gemini 4 Neon (Medium)'],
      ['gemini-4-neon', 'high', 'Gemini 4 Neon (High)'],
      ['gemini-4-neon', 'xhigh', 'Gemini 4 Neon (XHigh)'],
      ['gemini-4-neon', 'default', 'Gemini 4 Neon (Medium)'],
      ['gemini-4-neon', undefined, 'Gemini 4 Neon (Medium)'],
      ['gemini-4-carbon', 'low', 'Gemini 4 Carbon (Low)'],
      ['gemini-4-carbon', 'medium', 'Gemini 4 Carbon (Medium)'],
      ['gemini-4-carbon', 'high', 'Gemini 4 Carbon (High)'],
      ['gemini-4-carbon', 'default', 'Gemini 4 Carbon (Medium)'],
      ['gemini-4-carbon', undefined, 'Gemini 4 Carbon (Medium)'],
      ['gemini-4-hydrogen', 'low', 'Gemini 4 Hydrogen (Low)'],
      ['gemini-4-hydrogen', 'medium', 'Gemini 4 Hydrogen (Medium)'],
      ['gemini-4-hydrogen', 'high', 'Gemini 4 Hydrogen (High)'],
      ['gemini-4-hydrogen', 'xhigh', 'Gemini 4 Hydrogen (XHigh)'],
      ['gemini-4-hydrogen', 'default', 'Gemini 4 Hydrogen (Medium)'],
      ['gemini-4-hydrogen', undefined, 'Gemini 4 Hydrogen (Medium)'],
      ['gemini-pro-orchestrator-neon', 'default', 'Orchestrator (Neon)'],
      ['gemini-pro-orchestrator-neon', undefined, 'Orchestrator (Neon)'],
      ['gemini-pro-orchestrator', 'default', 'Orchestrator (Carbon)'],
      ['gemini-pro-orchestrator', undefined, 'Orchestrator (Carbon)'],
      ['gemini-pro-orchestrator-argon', 'default', 'Orchestrator (Argon)'],
      ['gemini-pro-orchestrator-argon', undefined, 'Orchestrator (Argon)'],
      ['Claude Opus 5.5 (High)', 'default', 'Claude Opus 5.5 (High)'],
      ['Claude Opus 5.5 (High)', undefined, 'Claude Opus 5.5 (High)'],
    ];

    for (const [model, thinking, expectedLabel] of labelCases) {
      it(`formats ${model} (${thinking ?? 'undefined'}) as "${expectedLabel}"`, () => {
        const cfg: AntigravityConfig = {
          ...section(),
          default_model: model,
          build_thinking: thinking,
        };
        antigravityAdapter.mergeHarnessConfig(cfg, basePath);
        const written = JSON.parse(readFileSync(settingsFile(), 'utf-8'));
        expect(written.$schema).toBe('https://antigravity.google/schemas/v1/settings.json');
        expect(written.model).toBe(expectedLabel);
      });
    }

    it('is idempotent and preserves unrelated user keys', () => {
      mkdirSync(join(basePath, '.gemini', 'antigravity-cli'), { recursive: true });
      writeFileSync(
        settingsFile(),
        JSON.stringify({ trustedWorkspaces: ['/repo'], agentMode: 'default' }, null, 2),
      );

      antigravityAdapter.mergeHarnessConfig(section(), basePath);
      const first = readFileSync(settingsFile(), 'utf-8');
      antigravityAdapter.mergeHarnessConfig(section(), basePath);
      const second = readFileSync(settingsFile(), 'utf-8');

      expect(second).toBe(first);
      expect(JSON.parse(second)).toEqual({
        trustedWorkspaces: ['/repo'],
        agentMode: 'default',
        $schema: 'https://antigravity.google/schemas/v1/settings.json',
        model: 'Orchestrator (Neon)',
      });
    });

    it('throws HarnessConfigError on malformed or non-object settings.json', () => {
      mkdirSync(join(basePath, '.gemini', 'antigravity-cli'), { recursive: true });
      for (const bad of ['not valid json', 'null', '[]', '"string"', '42']) {
        writeFileSync(settingsFile(), bad);
        expect(() => antigravityAdapter.mergeHarnessConfig(section(), basePath)).toThrow(HarnessConfigError);
      }
    });
  });

  describe('fileList and remove', () => {
    it('fileList reports the canonical 5 managed files', () => {
      const before = antigravityAdapter.fileList(basePath);
      expect(before.map(f => f.path)).toEqual([
        settingsFile(),
        join(agentsDir(), 'sentinel.md'),
        join(agentsDir(), 'oracle.md'),
        join(agentsDir(), 'architect.md'),
        join(agentsDir(), 'keymaker.md'),
      ]);
      expect(before.every(f => !f.exists)).toBe(true);

      antigravityAdapter.mergeHarnessConfig(section(), basePath);
      antigravityAdapter.installAgents(section(), basePath);

      const after = antigravityAdapter.fileList(basePath);
      expect(after.every(f => f.exists)).toBe(true);
    });

    it('remove deletes Atelier files and empty agents dir while leaving .gemini intact', () => {
      const cfg = section();
      antigravityAdapter.mergeHarnessConfig(cfg, basePath);
      antigravityAdapter.installAgents(cfg, basePath);

      antigravityAdapter.remove(cfg, basePath);

      for (const name of AGENT_NAMES) {
        expect(existsSync(join(agentsDir(), `${name}.md`))).toBe(false);
      }
      expect(existsSync(agentsDir())).toBe(false);
      expect(existsSync(settingsFile())).toBe(false);
      expect(existsSync(join(basePath, '.gemini', 'config'))).toBe(true);
      expect(existsSync(join(basePath, '.gemini'))).toBe(true);
    });

    it('remove preserves custom agents, unrelated settings keys, and non-Atelier $schema', () => {
      const cfg = section();
      antigravityAdapter.mergeHarnessConfig(cfg, basePath);
      antigravityAdapter.installAgents(cfg, basePath);

      const customAgent = join(agentsDir(), 'custom.md');
      writeFileSync(customAgent, '# custom agent');

      writeFileSync(settingsFile(), JSON.stringify({
        $schema: 'https://example.com/custom-schema.json',
        model: 'Orchestrator (Neon)',
        trustedWorkspaces: ['/repo'],
      }, null, 2));

      antigravityAdapter.remove(cfg, basePath);

      expect(existsSync(customAgent)).toBe(true);
      expect(existsSync(agentsDir())).toBe(true);
      expect(existsSync(join(agentsDir(), 'sentinel.md'))).toBe(false);
      expect(existsSync(settingsFile())).toBe(true);
      expect(JSON.parse(readFileSync(settingsFile(), 'utf-8'))).toEqual({
        $schema: 'https://example.com/custom-schema.json',
        trustedWorkspaces: ['/repo'],
      });
    });

    it('remove strips Atelier $schema while keeping user keys, and deletes all 4 managed agents even for a partial section', () => {
      const cfg = section();
      antigravityAdapter.mergeHarnessConfig(cfg, basePath);
      antigravityAdapter.installAgents(cfg, basePath);

      const content = JSON.parse(readFileSync(settingsFile(), 'utf-8'));
      content.trustedWorkspaces = ['/repo'];
      writeFileSync(settingsFile(), JSON.stringify(content, null, 2));

      const partial: AntigravityConfig = { ...cfg, agents: [cfg.agents[0]] };
      antigravityAdapter.remove(partial, basePath);

      for (const name of AGENT_NAMES) {
        expect(existsSync(join(agentsDir(), `${name}.md`))).toBe(false);
      }
      expect(existsSync(agentsDir())).toBe(false);
      expect(JSON.parse(readFileSync(settingsFile(), 'utf-8'))).toEqual({
        trustedWorkspaces: ['/repo'],
      });
    });

    it('remove is a no-op when files do not exist', () => {
      expect(() => antigravityAdapter.remove(section(), basePath)).not.toThrow();
    });

    it('remove throws HarnessConfigError on malformed or non-object settings.json', () => {
      mkdirSync(join(basePath, '.gemini', 'antigravity-cli'), { recursive: true });
      for (const bad of ['{broken', 'null', '[1, 2]', '"text"']) {
        writeFileSync(settingsFile(), bad);
        expect(() => antigravityAdapter.remove(section(), basePath)).toThrow(HarnessConfigError);
      }
    });
  });
});

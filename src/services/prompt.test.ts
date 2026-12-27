import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { formatFileList, promptForSimpleModels, promptForOpenCodeModels, guardProvider } from './prompt.js';
import type { HarnessAdapter, SimpleConfig, OpenCodeConfig } from '../types.js';
import { codexAdapter } from '../adapters/codex.js';
import { opencodeAdapter } from '../adapters/opencode.js';
import { claudeAdapter } from '../adapters/claude.js';

const values = (choices: Array<string | { value: string }>): string[] => choices.map(c => typeof c === 'string' ? c : c.value);

type Prompter = typeof import('inquirer').default;

// Answers each question: search prompts take their first unfiltered result (as pressing Enter does), other
// prompts take their default. Names in `overrides` win afterwards; an undefined override omits that answer.
function scriptedPrompt(overrides: Record<string, unknown> = {}) {
  const batches: any[][] = [];
  const prompt = { prompt: async (batch: any[]) => {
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
  } } as unknown as Prompter;
  return { prompt, batches };
}

const sourceValues = async (q: any, term?: string): Promise<string[]> => values(await q.source(term));
const thinkingQuestions = (batches: any[][]): any[] => batches.flat().filter(q => q.name.endsWith('_thinking'));

const simpleAdapter: HarnessAdapter = {
  name: 'claude',
  configSchema: {} as unknown as HarnessAdapter['configSchema'],
  defaultSection: () => ({ default_model: 'haiku', agents: [] } as unknown as SimpleConfig),
  modelsForProvider: () => ['haiku', 'sonnet', 'opus'],
  promptSection: async (inquirer, section) => promptForSimpleModels(inquirer, section as SimpleConfig, ['haiku', 'sonnet', 'opus']),
  installAgents: () => {},
  mergeHarnessConfig: () => {},
  fileList: () => [],
  remove: () => {},
};

const openCodeAdapter: HarnessAdapter = {
  name: 'opencode',
  providerChoices: [
    { name: 'Zen', value: 'opencode-zen' },
    { name: 'Go', value: 'opencode-go' },
  ],
  configSchema: {} as unknown as HarnessAdapter['configSchema'],
  defaultSection: () => ({ provider: 'opencode-zen', default_model: 'a', agents: [] } as unknown as OpenCodeConfig),
  modelsForProvider: () => ['a', 'b', 'c'],
  promptSection: async (inquirer, section) => {
    const current = (section as OpenCodeConfig).provider;
    const provider = guardProvider(await (async () => {
      const answer = await inquirer.prompt([{ type: 'list', name: 'provider', message: 'Which provider are you using?', choices: openCodeAdapter.providerChoices, default: current }]);
      return answer.provider as OpenCodeConfig['provider'];
    })());
    return promptForOpenCodeModels(inquirer, section as OpenCodeConfig, openCodeAdapter.modelsForProvider(provider), provider);
  },
  installAgents: () => {},
  mergeHarnessConfig: () => {},
  fileList: () => [],
  remove: () => {},
};

describe('prompt', () => {
  it('prompts for default model and agent models for simple config', async () => {
    const { prompt } = scriptedPrompt({ default_model: 'sonnet' });

    const section = await simpleAdapter.promptSection(prompt, {
      default_model: 'haiku',
      agents: [
        { template: 'sentinel', name: 'sentinel', model: 'haiku' },
        { template: 'oracle', name: 'oracle', model: 'opus' },
        { template: 'architect', name: 'architect', model: 'opus' },
        { template: 'keymaker', name: 'keymaker', model: 'haiku' },
      ],
    });

    expect(section.default_model).toBe('sonnet');
    expect(section.agents).toEqual([
      { template: 'sentinel', name: 'sentinel', model: 'haiku' },
      { template: 'oracle', name: 'oracle', model: 'opus' },
      { template: 'architect', name: 'architect', model: 'opus' },
      { template: 'keymaker', name: 'keymaker', model: 'haiku' },
    ]);
  });

  it('prompts for provider, session model, and agent models for opencode config', async () => {
    const { prompt } = scriptedPrompt({ provider: 'opencode-go', default_model: 'b' });

    const section = await openCodeAdapter.promptSection(prompt, {
      provider: 'opencode-zen',
      default_model: 'a',
      agents: [
        { template: 'sentinel', name: 'sentinel', model: 'a' },
        { template: 'oracle', name: 'oracle', model: 'b' },
        { template: 'architect', name: 'architect', model: 'c' },
        { template: 'keymaker', name: 'keymaker', model: 'a' },
      ],
    } as OpenCodeConfig);

    expect(section.provider).toBe('opencode-go');
    expect(section.default_model).toBe('b');
    expect(section.agents).toEqual([
      { template: 'sentinel', name: 'sentinel', model: 'a' },
      { template: 'oracle', name: 'oracle', model: 'b' },
      { template: 'architect', name: 'architect', model: 'c' },
      { template: 'keymaker', name: 'keymaker', model: 'a' },
    ]);
  });

  describe('paired model and thinking prompts', () => {
    const order = async (adapter: HarnessAdapter, section: SimpleConfig | OpenCodeConfig, overrides: Record<string, unknown> = {}) => {
      const { prompt, batches } = scriptedPrompt(overrides);
      await adapter.promptSection(prompt, section);
      return batches.flat().map(q => q.name);
    };

    it('asks each slot model then thinking, in order', async () => {
      expect(await order(claudeAdapter, claudeAdapter.defaultSection())).toEqual([
        'default_model', 'build_thinking', 'sentinel', 'sentinel_thinking', 'oracle', 'oracle_thinking',
        'architect', 'architect_thinking', 'keymaker', 'keymaker_thinking', 'disabled',
      ]);
      expect(await order(codexAdapter, codexAdapter.defaultSection())).toEqual([
        'default_model', 'build_thinking', 'plan_thinking', 'sentinel', 'sentinel_thinking', 'oracle', 'oracle_thinking',
        'architect', 'architect_thinking', 'keymaker', 'keymaker_thinking',
      ]);
      expect(await order(opencodeAdapter, opencodeAdapter.defaultSection('openrouter'), { provider: 'openrouter' })).toEqual([
        'provider', 'default_model', 'build_thinking', 'plan_thinking', 'sentinel', 'sentinel_thinking', 'oracle', 'oracle_thinking',
        'architect', 'architect_thinking', 'keymaker', 'keymaker_thinking', 'warming',
      ]);
    });

    it('offers thinking choices for the model just picked in that slot', async () => {
      const { prompt, batches } = scriptedPrompt({ sentinel: 'haiku' });
      const original = claudeAdapter.defaultSection() as SimpleConfig;
      original.agents = original.agents.map(a => a.name === 'sentinel' ? { ...a, model: 'opus', thinking: 'xhigh' } : a);
      await promptForSimpleModels(prompt, original, claudeAdapter.modelsForProvider(), 'claude', claudeAdapter.defaultSection());
      const q = batches.flat().find(x => x.name === 'sentinel_thinking');
      expect(q.message).toBe('Select thinking for sentinel (haiku)');
      expect(q.default).toBe('low');
    });

    it('marks each role default as recommended while keeping the saved model preselected', async () => {
      const { prompt, batches } = scriptedPrompt();
      const defaults = claudeAdapter.defaultSection() as SimpleConfig;
      const saved = { ...defaults, default_model: 'sonnet' } as SimpleConfig;
      await promptForSimpleModels(prompt, saved, claudeAdapter.modelsForProvider(), 'claude', defaults);
      const qs = batches.flat();
      const session = qs.find(q => q.name === 'default_model');
      expect(await session.source(undefined)).toEqual([
        { name: 'sonnet', value: 'sonnet' },
        { name: 'haiku', value: 'haiku' },
        { name: 'opus (recommended)', value: 'opus' },
        { name: 'fable', value: 'fable' },
        { name: 'best', value: 'best' },
      ]);
      const keymaker = qs.find(q => q.name === 'keymaker');
      expect((await keymaker.source(undefined)).find((c: any) => c.name === 'sonnet (recommended)').value).toBe('sonnet');
    });

    it('offers opusplan for the Claude session but not for agents', async () => {
      const { prompt, batches } = scriptedPrompt();
      await claudeAdapter.promptSection(prompt, claudeAdapter.defaultSection());
      const qs = batches.flat();
      expect(await sourceValues(qs.find(q => q.name === 'default_model'))).toContain('opusplan');
      for (const name of ['sentinel', 'oracle', 'architect', 'keymaker']) {
        expect(await sourceValues(qs.find(q => q.name === name))).not.toContain('opusplan');
      }
    });

    it('uses the new provider recommendations when OpenCode switches provider', async () => {
      const { prompt, batches } = scriptedPrompt({ provider: 'opencode-go' });
      await opencodeAdapter.promptSection(prompt, opencodeAdapter.defaultSection('openai'));
      const go = opencodeAdapter.defaultSection('opencode-go') as OpenCodeConfig;
      const session = batches.flat().find(q => q.name === 'default_model');
      const results = await session.source(undefined);
      expect(results.filter((c: any) => c.name.endsWith('(recommended)')).map((c: any) => c.value)).toEqual([go.default_model]);
    });

    it('filters model choices across providers with saved and recommended ordering', async () => {
      const { prompt, batches } = scriptedPrompt({ provider: 'openrouter' });
      await opencodeAdapter.promptSection(prompt, opencodeAdapter.defaultSection('openrouter'));
      const session = batches.flat().find(q => q.name === 'default_model');
      expect(await session.source('neon')).toEqual([
        { name: 'openrouter/google/gemini-4-neon (recommended)', value: 'openrouter/google/gemini-4-neon' },
        { name: 'opencode/gemini-4-neon', value: 'opencode/gemini-4-neon' },
        { name: 'google/gemini-4-neon', value: 'google/gemini-4-neon' },
      ]);
      expect(await sourceValues(session, 'NEON')).toEqual(['openrouter/google/gemini-4-neon', 'opencode/gemini-4-neon', 'google/gemini-4-neon']);
      expect(await sourceValues(session, 'neon (recommended)')).toEqual(['openrouter/google/gemini-4-neon', 'opencode/gemini-4-neon', 'google/gemini-4-neon']);
      const glm = await sourceValues(session, 'glm');
      expect(glm.length).toBeGreaterThan(0);
      expect(glm.every(id => id.toLowerCase().includes('glm'))).toBe(true);
      expect(new Set(glm.map(id => id.split('/')[0])).size).toBeGreaterThan(1);
      expect(await sourceValues(session, 'no-such-model')).toEqual([]);
    });

    it('selects claude-agent and opencode-go models across slots in one config', async () => {
      const { prompt, batches } = scriptedPrompt({
        provider: 'claude-agent',
        default_model: 'claude-agent/opus',
        sentinel: 'opencode-go/deepseek-v4.1-flash',
      });
      const result = await opencodeAdapter.promptSection(prompt, opencodeAdapter.defaultSection('openai')) as OpenCodeConfig;
      expect(result.provider).toBe('claude-agent');
      expect(result.default_model).toBe('claude-agent/opus');
      expect(result.agents.find(a => a.name === 'sentinel')!.model).toBe('opencode-go/deepseek-v4.1-flash');
      expect(result.agents.find(a => a.name === 'architect')!.model).toBe('claude-agent/sonnet');
      const session = batches.flat().find(q => q.name === 'default_model');
      const choices = await sourceValues(session);
      expect(choices).toContain('claude-agent/opus');
      expect(choices).toContain('opencode-go/deepseek-v4.1-flash');
    });

    it('keeps a saved cross-provider model selectable alongside the full catalog', async () => {
      const { prompt, batches } = scriptedPrompt({ provider: 'claude-agent' });
      const base = opencodeAdapter.defaultSection('claude-agent') as OpenCodeConfig;
      const saved = {
        ...base,
        agents: base.agents.map(a => a.name === 'oracle' ? { ...a, model: 'opencode-go/deepseek-v4.1-flash' } : a),
      } as OpenCodeConfig;
      const result = await opencodeAdapter.promptSection(prompt, saved) as OpenCodeConfig;
      const choices = await sourceValues(batches.flat().find(q => q.name === 'oracle'));
      expect(choices[0]).toBe('opencode-go/deepseek-v4.1-flash');
      expect(choices).toContain('claude-agent/opus');
      expect(choices).toContain('openrouter/google/gemini-4-neon');
      expect(result.agents.find(a => a.name === 'oracle')!.model).toBe('opencode-go/deepseek-v4.1-flash');
    });

    it('puts the saved model first so Enter keeps it, while still marking the recommendation', async () => {
      const { prompt, batches } = scriptedPrompt({ provider: 'openrouter' });
      const saved = { ...opencodeAdapter.defaultSection('openrouter'), default_model: 'openrouter/google/gemini-4-carbon' } as OpenCodeConfig;
      const result = await opencodeAdapter.promptSection(prompt, saved) as OpenCodeConfig;
      const session = batches.flat().find(q => q.name === 'default_model');
      const results = await session.source(undefined);
      expect(results[0]).toEqual({ name: 'openrouter/google/gemini-4-carbon', value: 'openrouter/google/gemini-4-carbon' });
      expect(results.find((c: any) => c.value === 'openrouter/google/gemini-4-neon').name).toBe('openrouter/google/gemini-4-neon (recommended)');
      expect(result.default_model).toBe('openrouter/google/gemini-4-carbon');
    });
  });

  it('throws when provider is undefined for opencode', () => {
    expect(() => guardProvider(undefined)).toThrow();
    expect(() => guardProvider('claude' as unknown as import('../types.js').Provider)).toThrow();
  });

  it('accepts OpenAI as an opencode provider', () => {
    expect(guardProvider('openai')).toBe('openai');
  });

  it('accepts Claude Agent as an opencode provider', () => {
    expect(guardProvider('claude-agent')).toBe('claude-agent');
  });

  it('formatFileList renders exists marker', () => {
    const files = [
      { path: '~/.claude/settings.json', exists: true },
      { path: '~/.claude/agents/sentinel.md', exists: false },
    ];
    expect(formatFileList(files)).toBe('  ~ ~/.claude/settings.json\n  + ~/.claude/agents/sentinel.md');
  });

  it('keeps saved custom models and implicit thinking when accepting defaults', async () => {
    const { prompt, batches } = scriptedPrompt();
    const original: SimpleConfig = {
      default_model: 'custom-model',
      agents: ['sentinel', 'oracle', 'architect', 'keymaker'].map(name => ({ name, template: name, model: 'custom-agent' })) as SimpleConfig['agents'],
    };
    const result = await codexAdapter.promptSection(prompt, original) as SimpleConfig;
    const questions = batches.flat();
    expect(result.default_model).toBe('custom-model');
    expect(result.agents.map(a => a.model)).toEqual(['custom-agent', 'custom-agent', 'custom-agent', 'custom-agent']);
    expect(result.build_thinking).toBeUndefined();
    expect(result.agents.every(a => a.thinking === undefined)).toBe(true);
    expect(await sourceValues(questions.find(q => q.name === 'default_model'))).toContain('custom-model');
    expect(original.agents.every(a => a.thinking === undefined)).toBe(true);
  });

  it('keeps a saved model that the catalog no longer lists selectable', async () => {
    const { prompt, batches } = scriptedPrompt();
    expect(codexAdapter.modelsForProvider()).not.toContain('gpt-5.6-sol');
    const original: SimpleConfig = {
      default_model: 'gpt-5.6-sol',
      agents: ['sentinel', 'oracle', 'architect', 'keymaker'].map(name => ({ name, template: name, model: name === 'oracle' ? 'gpt-5.6-sol' : 'gpt-6-luna' })) as SimpleConfig['agents'],
    };
    const result = await codexAdapter.promptSection(prompt, original) as SimpleConfig;
    const questions = batches.flat();
    expect(await sourceValues(questions.find(q => q.name === 'default_model'))).toContain('gpt-5.6-sol');
    expect(await sourceValues(questions.find(q => q.name === 'oracle'))).toContain('gpt-5.6-sol');
    expect(result.default_model).toBe('gpt-5.6-sol');
    expect(result.agents.find(a => a.name === 'oracle')!.model).toBe('gpt-5.6-sol');
  });

  it('asks for build and plan thinking on Codex and OpenCode, and one session thinking on Claude', async () => {
    const run = async (adapter: HarnessAdapter, section: SimpleConfig | OpenCodeConfig, provider?: string) => {
      const { prompt, batches } = scriptedPrompt(provider ? { provider } : {});
      await adapter.promptSection(prompt, section);
      return batches.flat().filter(q => q.name.endsWith('_thinking'));
    };
    const codex = await run(codexAdapter, codexAdapter.defaultSection());
    expect(codex.map(q => q.name).slice(0, 2)).toEqual(['build_thinking', 'plan_thinking']);
    expect(codex[0].message).toBe('Select thinking for build (gpt-6.2-sol)');
    expect(codex[1].message).toBe('Select thinking for plan (gpt-6.2-sol)');
    for (const [role, level] of Object.entries({ build: 'medium', plan: 'xhigh', sentinel: 'medium', oracle: 'high', architect: 'medium', keymaker: 'medium' })) {
      const question = codex.find(q => q.name === `${role}_thinking`);
      expect(question.default).toBe(level);
      expect(question.choices.find((c: any) => c.value === level).name).toBe(`${level} (recommended)`);
    }

    const opencode = await run(opencodeAdapter, opencodeAdapter.defaultSection('opencode-zen'), 'opencode-zen');
    expect(opencode.map(q => q.name).slice(0, 2)).toEqual(['build_thinking', 'plan_thinking']);
    expect(Object.fromEntries(opencode.map(q => [q.name, q.default]))).toMatchObject({ build_thinking: 'medium', plan_thinking: 'high' });

    const claude = await run(claudeAdapter, claudeAdapter.defaultSection());
    expect(claude.map(q => q.name)).not.toContain('plan_thinking');
    expect(claude.find(q => q.name === 'build_thinking').message).toBe('Select thinking for session (opus)');
  });

  it('re-preselects plan thinking when the session model changes, and keeps it otherwise', async () => {
    const run = async (model: string) => {
      const { prompt, batches } = scriptedPrompt({ default_model: model });
      const base = opencodeAdapter.defaultSection('opencode-go') as OpenCodeConfig;
      const original = { ...base, default_model: 'opencode-go/glm-5.3', build_thinking: 'low', plan_thinking: 'low' } as OpenCodeConfig;
      const result = await promptForOpenCodeModels(prompt, original, ['opencode-go/glm-5.3', 'opencode-go/kimi-k3.1-pro'], 'opencode-go');
      return { result, original, plan: batches.flat().find(q => q.name === 'plan_thinking') };
    };
    const changed = await run('opencode-go/kimi-k3.1-pro');
    expect(changed.plan.default).toBe('high');
    expect(changed.result.plan_thinking).toBe('high');
    expect(changed.original.plan_thinking).toBe('low');
    const unchanged = await run('opencode-go/glm-5.3');
    expect(unchanged.plan.default).toBe('low');
    expect(unchanged.result.plan_thinking).toBe('low');
  });

  it('offers thinking for the newly selected model and drops incompatible saved thinking', async () => {
    const { prompt, batches } = scriptedPrompt({ oracle: 'opencode-go/glm-5.3' });
    const original = opencodeAdapter.defaultSection('opencode-go') as OpenCodeConfig;
    const result = await promptForOpenCodeModels(prompt, original, opencodeAdapter.modelsForProvider('opencode-go'), 'opencode-go');
    expect(result.agents[1].model).toBe('opencode-go/glm-5.3');
    expect(result.agents[1].thinking).toBe('high');
    expect(original.agents[1].thinking).toBe('on');
    expect(values(batches.flat().find(q => q.name === 'oracle_thinking').choices)).toEqual(['default', 'low', 'high', 'max']);
  });

  describe('openrouter warming question', () => {
    const run = async (provider: 'openrouter' | 'openai', saved?: boolean, answer?: boolean) => {
      const { prompt, batches } = scriptedPrompt(answer === undefined ? {} : { warming: answer });
      const original = { ...opencodeAdapter.defaultSection(provider), ...(saved === undefined ? {} : { warming: saved }) } as OpenCodeConfig;
      const result = await promptForOpenCodeModels(prompt, original, opencodeAdapter.modelsForProvider(provider), provider);
      return { result, question: batches.flat().find(q => q.name === 'warming') };
    };

    it('is asked for OpenRouter only', async () => {
      const or = await run('openrouter');
      expect(or.question.type).toBe('confirm');
      expect(or.question.message).toContain('keep-alive');
      expect(or.question.message).toContain('money');
      expect((await run('openai')).question).toBeUndefined();
    });

    it('defaults to no', async () => {
      const { question, result } = await run('openrouter');
      expect(question.default).toBe(false);
      expect(result.warming).toBe(false);
    });

    it('keeps a saved answer', async () => {
      const { question, result } = await run('openrouter', true);
      expect(question.default).toBe(true);
      expect(result.warming).toBe(true);
    });

    it('keeps the saved value when the answer is missing', async () => {
      const { prompt } = scriptedPrompt({ warming: undefined });
      const original = { ...opencodeAdapter.defaultSection('openrouter'), warming: true } as OpenCodeConfig;
      const result = await promptForOpenCodeModels(prompt, original, opencodeAdapter.modelsForProvider('openrouter'), 'openrouter');
      expect(result.warming).toBe(true);
    });

    it('is asked when the chosen session model is OpenRouter under another seed provider', async () => {
      const { prompt, batches } = scriptedPrompt({ provider: 'opencode-go', default_model: 'openrouter/anthropic/claude-opus-5.5' });
      const result = await opencodeAdapter.promptSection(prompt, opencodeAdapter.defaultSection('opencode-go')) as OpenCodeConfig;
      expect(batches.flat().find(q => q.name === 'warming')).toBeDefined();
      expect(result.provider).toBe('opencode-go');
      expect(result.default_model).toBe('openrouter/anthropic/claude-opus-5.5');
    });

    it('is not asked when the chosen session model is not OpenRouter under an OpenRouter seed provider', async () => {
      const { prompt, batches } = scriptedPrompt({ provider: 'openrouter', default_model: 'opencode-go/deepseek-v4.1-flash' });
      const result = await opencodeAdapter.promptSection(prompt, opencodeAdapter.defaultSection('openrouter')) as OpenCodeConfig;
      expect(batches.flat().find(q => q.name === 'warming')).toBeUndefined();
      expect(result.provider).toBe('openrouter');
      expect(result.default_model).toBe('opencode-go/deepseek-v4.1-flash');
    });
  });

  it('carries session thinking when the session model is unchanged', async () => {
    const { prompt, batches } = scriptedPrompt();
    const original = { ...opencodeAdapter.defaultSection('opencode-go'), default_model: 'opencode-go/glm-5.3', build_thinking: 'high' } as OpenCodeConfig;
    const result = await promptForOpenCodeModels(prompt, original, ['opencode-go/glm-5.3'], 'opencode-go');
    expect(result.build_thinking).toBe('high');
    const session = batches.flat().find(q => q.name === 'build_thinking');
    expect(session.message).toBe('Select thinking for build (opencode-go/glm-5.3)');
    expect(values(session.choices)).toEqual(['default', 'low', 'high', 'max']);
    expect(original.build_thinking).toBe('high');
  });

  it('resets session thinking to the family default when the session model changes', async () => {
    const { prompt, batches } = scriptedPrompt({ default_model: 'opencode-go/deepseek-v4-pro' });
    const original = { ...opencodeAdapter.defaultSection('opencode-go'), default_model: 'opencode-go/glm-5.3', build_thinking: 'high' } as OpenCodeConfig;
    const result = await promptForOpenCodeModels(prompt, original, ['opencode-go/glm-5.3', 'opencode-go/deepseek-v4-pro'], 'opencode-go');
    expect(result.default_model).toBe('opencode-go/deepseek-v4-pro');
    expect(result.build_thinking).toBe('high');
    expect(batches.flat().find(q => q.name === 'build_thinking').message).toBe('Select thinking for build (opencode-go/deepseek-v4-pro)');
    expect(original.build_thinking).toBe('high');
  });

  for (const kimi of ['opencode-go/kimi-k3.1-pro', 'openrouter/moonshotai/kimi-k3.1-pro']) {
    it(`preselects slot-specific thinking when changing to ${kimi}`, async () => {
      const { prompt, batches } = scriptedPrompt(Object.fromEntries(['default_model', 'sentinel', 'oracle', 'architect', 'keymaker'].map(name => [name, kimi])));
      const base = opencodeAdapter.defaultSection('opencode-go') as OpenCodeConfig;
      const original = { ...base, default_model: 'opencode-go/glm-5.3', build_thinking: 'max', agents: base.agents.map(a => ({ ...a, model: 'opencode-go/glm-5.3', thinking: 'max' as const })) } as OpenCodeConfig;
      const result = await promptForOpenCodeModels(prompt, original, ['opencode-go/glm-5.3', kimi], 'opencode-go');
      const defaults = Object.fromEntries(thinkingQuestions(batches).map(q => [q.name, q.default]));
      expect(defaults).toEqual({ build_thinking: 'low', plan_thinking: 'high', sentinel_thinking: 'low', oracle_thinking: 'high', architect_thinking: 'high', keymaker_thinking: 'low' });
      expect(result.build_thinking).toBe('low');
      expect(result.agents.map(a => a.thinking)).toEqual(['low', 'high', 'high', 'low']);
    });
  }

  it('keeps default thinking for changed models outside the table', async () => {
    const { prompt, batches } = scriptedPrompt({ default_model: 'opencode-go/minimax-m3' });
    const original = { ...opencodeAdapter.defaultSection('opencode-go'), default_model: 'opencode-go/glm-5.3' } as OpenCodeConfig;
    await promptForOpenCodeModels(prompt, original, ['opencode-go/glm-5.3', 'opencode-go/minimax-m3'], 'opencode-go');
    const session = batches.flat().find(q => q.name === 'build_thinking');
    expect(session.default).toBe('default');
    expect(session.choices.every((c: any) => typeof c === 'string' || !c.name.includes('recommended'))).toBe(true);
  });

  it('preselects slot values rather than default when changing to Kimi K3', async () => {
    const { prompt, batches } = scriptedPrompt(Object.fromEntries(['default_model', 'sentinel', 'oracle', 'architect', 'keymaker'].map(name => [name, 'opencode/kimi-k3'])));
    const original = { ...opencodeAdapter.defaultSection('opencode-go'), default_model: 'opencode-go/glm-5.3' } as OpenCodeConfig;
    await promptForOpenCodeModels(prompt, original, ['opencode-go/glm-5.3', 'opencode/kimi-k3'], 'opencode-go');
    expect(Object.fromEntries(thinkingQuestions(batches).map(q => [q.name, q.default]))).toEqual({ build_thinking: 'low', plan_thinking: 'high', sentinel_thinking: 'low', oracle_thinking: 'high', architect_thinking: 'high', keymaker_thinking: 'low' });
  });

  it('marks both split-cell levels as recommended for a Kimi Keymaker', async () => {
    const { prompt, batches } = scriptedPrompt();
    const kimi = 'opencode-go/kimi-k3.1-pro';
    const base = opencodeAdapter.defaultSection('opencode-go') as OpenCodeConfig;
    const original = { ...base, agents: base.agents.map(a => a.name === 'keymaker' ? { ...a, model: kimi, thinking: 'low' as const } : a) } as OpenCodeConfig;
    await promptForOpenCodeModels(prompt, original, [...opencodeAdapter.modelsForProvider('opencode-go'), kimi], 'opencode-go');
    const q = batches.flat().find(x => x.name === 'keymaker_thinking');
    expect(q.default).toBe('low');
    expect(q.choices).toEqual([
      { name: 'default', value: 'default' },
      { name: 'low (recommended)', value: 'low' },
      { name: 'high (recommended)', value: 'high' },
      { name: 'max', value: 'max' },
    ]);
  });

  it('keeps a saved default on an unchanged non-Kimi model', async () => {
    const { prompt } = scriptedPrompt();
    const base = opencodeAdapter.defaultSection('opencode-go') as OpenCodeConfig;
    const original = { ...base, default_model: 'opencode-go/glm-5.3', build_thinking: 'default', agents: base.agents.map(a => a.name === 'architect' ? { ...a, thinking: 'default' as const } : a) } as OpenCodeConfig;
    const result = await promptForOpenCodeModels(prompt, original, opencodeAdapter.modelsForProvider('opencode-go'), 'opencode-go');
    expect(result.build_thinking).toBe('default');
    expect(result.agents.find(a => a.name === 'architect')!.thinking).toBe('default');
  });

  it('excludes max from Claude session recommendations and choices', async () => {
    const { prompt, batches } = scriptedPrompt();
    const original = claudeAdapter.defaultSection() as SimpleConfig;
    await promptForSimpleModels(prompt, original, claudeAdapter.modelsForProvider(), 'claude');
    const session = batches.flat().find(q => q.name === 'build_thinking');
    expect(values(session.choices)).not.toContain('max');
    expect(session.default).toBe('medium');
  });

  for (const [saved, expected] of [['default', 'low'], ['max', 'max'], ['low', 'low']] as const) {
    it(`unchanged Kimi K3.1 Pro session with saved ${saved} gives ${expected}`, async () => {
      const { prompt } = scriptedPrompt();
      const original = { ...opencodeAdapter.defaultSection('opencode-go'), default_model: 'opencode-go/kimi-k3.1-pro', build_thinking: saved } as OpenCodeConfig;
      const result = await promptForOpenCodeModels(prompt, original, ['opencode-go/kimi-k3.1-pro'], 'opencode-go');
      expect(result.build_thinking).toBe(expected);
    });
  }

  it('preselects the slot default for a saved default on an unchanged Kimi Oracle', async () => {
    const { prompt } = scriptedPrompt();
    const base = opencodeAdapter.defaultSection('opencode-go') as OpenCodeConfig;
    const kimi = 'opencode-go/kimi-k3.1-pro';
    const original = { ...base, agents: base.agents.map(a => a.name === 'oracle' ? { ...a, model: kimi, thinking: 'default' as const } : a) } as OpenCodeConfig;
    const result = await promptForOpenCodeModels(prompt, original, [...opencodeAdapter.modelsForProvider('opencode-go'), kimi], 'opencode-go');
    expect(result.agents.find(a => a.name === 'oracle')!.thinking).toBe('high');
  });

  it('uses the new provider defaults rather than carrying models across providers', async () => {
    const { prompt } = scriptedPrompt({ provider: 'opencode-go' });
    const result = await opencodeAdapter.promptSection(prompt, opencodeAdapter.defaultSection('openai')) as OpenCodeConfig;
    expect(result).toEqual(opencodeAdapter.defaultSection('opencode-go'));
    expect(result.agents.every(a => a.model.startsWith('opencode-go/'))).toBe(true);
  });
});

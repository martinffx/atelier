import { writeFileSync, mkdirSync, readFileSync, rmSync, rmdirSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import type inquirer from 'inquirer';
import * as TOML from 'smol-toml';
import { readTemplate } from '../utils/templates.js';
import type { AgentName, MisoConfig, FileEntry, HarnessAdapter, HarnessSection, Provider, ProviderChoice } from '../types.js';
import { AGENT_NAMES } from '../constants.js';
import { FileWriteError, HarnessConfigError, InvalidConfigError } from '../utils/errors.js';
import { shortPath, getGlobalMisoDir } from '../services/paths.js';
import { MisoConfigSchema } from '../utils/schemas.js';
import { defaultThinking, thinkingChoices, type Thinking } from '../utils/thinking.js';
import { promptForOpenCodeProvider, promptForMisoModels } from '../services/prompt.js';
import { OPENAI_MODELS, OPENROUTER_MODELS, OPENAI_DEFAULTS, OPENROUTER_DEFAULTS } from './openai-compatible-catalog.js';

type MisoProvider = MisoConfig['provider'];

const MISO_PROVIDERS: ProviderChoice[] = [
  { name: 'OpenAI', value: 'openai' },
  { name: 'OpenRouter', value: 'openrouter' },
];

const PROVIDER_MODELS: Record<MisoProvider, readonly string[]> = {
  openai: OPENAI_MODELS,
  openrouter: OPENROUTER_MODELS,
};

const DEFAULT_MODELS: Record<MisoProvider, Record<'default' | AgentName, string>> = {
  openai: OPENAI_DEFAULTS,
  openrouter: OPENROUTER_DEFAULTS,
};

// Read-only agents get a fixed tool allowlist; keymaker omits `tools` and inherits everything.
const READ_ONLY_TOOLS = ['read', 'shell', 'skill'] as const;
const WRITABLE_AGENTS: readonly string[] = ['keymaker'];

const configPathFor = (basePath: string): string => join(basePath, 'miso.toml');
const agentsDirFor = (basePath: string): string => join(basePath, 'agents');
const agentPathsFor = (basePath: string): string[] => AGENT_NAMES.map(name => join(agentsDirFor(basePath), `${name}.md`));

export const misoAdapter: HarnessAdapter = {
  name: 'miso',
  providerChoices: MISO_PROVIDERS,
  configSchema: MisoConfigSchema,
  defaultSection,
  modelsForProvider,
  promptSection,
  installAgents,
  mergeHarnessConfig,
  fileList,
  remove,
};

function defaultSection(provider?: Provider): MisoConfig {
  const existing = readExistingToml(configPathFor(getGlobalMisoDir()));
  const selected: MisoProvider = provider === 'openrouter' || provider === 'openai' ? provider : providerOf(existing.model) ?? 'openai';
  const defaults = DEFAULT_MODELS[selected];
  return seedFromToml({
    provider: selected,
    default_model: defaults.default,
    build_thinking: defaultThinking(defaults.default, 'session', 'miso'),
    agents: AGENT_NAMES.map(name => ({
      template: name,
      name,
      model: defaults[name],
      thinking: defaultThinking(defaults[name], name, 'miso'),
    })),
  }, existing);
}

function providerOf(model: unknown): MisoProvider | undefined {
  return typeof model !== 'string' ? undefined : model.startsWith('openai/') ? 'openai' : model.startsWith('openrouter/') ? 'openrouter' : undefined;
}

// An existing miso.toml session model/effort for the section's provider wins over the section's own.
function seedFromToml(section: MisoConfig, existing: Record<string, unknown>): MisoConfig {
  if (providerOf(existing.model) !== section.provider) return section;
  const model = existing.model as string;
  const effort = existing.reasoning_effort;
  const thinking = typeof effort === 'string' && (thinkingChoices('miso', model, true) as string[]).includes(effort) ? effort as Thinking : 'default';
  return { ...section, default_model: model, build_thinking: thinking };
}

function modelsForProvider(provider?: Provider): readonly string[] {
  return [...PROVIDER_MODELS[provider === 'openrouter' ? 'openrouter' : 'openai']];
}

async function promptSection(prompt: typeof inquirer, section: HarnessSection): Promise<HarnessSection> {
  const previous = section as MisoConfig;
  const answer = await promptForOpenCodeProvider(prompt, MISO_PROVIDERS, previous.provider);
  if (answer !== 'openai' && answer !== 'openrouter') {
    throw new InvalidConfigError('A valid provider must be selected for Miso');
  }
  const provider: MisoProvider = answer;
  const base = provider === previous.provider ? previous : defaultSection(provider);

  const seeded = seedFromToml(base, readExistingToml(configPathFor(getGlobalMisoDir())));

  return promptForMisoModels(prompt, seeded, modelsForProvider(provider), provider, defaultSection(provider));
}

function renderAgentFile(name: AgentName, model: string, thinking: Thinking | undefined, description: string, body: string): string {
  const lines = ['---', `name: ${name}`, `description: ${JSON.stringify(description)}`, `model: ${JSON.stringify(model)}`];
  if (thinking && thinking !== 'default') lines.push(`reasoning_effort: ${thinking}`);
  if (!WRITABLE_AGENTS.includes(name)) lines.push(`tools: [${READ_ONLY_TOOLS.join(', ')}]`);
  lines.push('---', '');
  return lines.join('\n') + body + '\n';
}

function installAgents(section: HarnessSection, basePath: string): void {
  const config = MisoConfigSchema.parse(section);
  const agentsDir = agentsDirFor(basePath);

  try {
    mkdirSync(agentsDir, { recursive: true });
  } catch (err) {
    throw new FileWriteError(agentsDir, err instanceof Error ? err.message : String(err));
  }

  for (const agent of config.agents) {
    const template = readTemplate(agent.template);
    const content = renderAgentFile(agent.name, agent.model, agent.thinking, template.description, template.body);
    const agentPath = join(agentsDir, `${agent.name}.md`);
    try {
      writeFileSync(agentPath, content);
    } catch (err) {
      throw new FileWriteError(agentPath, err instanceof Error ? err.message : String(err));
    }
    console.log(`Created ${shortPath(agentPath)}`);
  }
}

function mergeHarnessConfig(section: HarnessSection, basePath: string): void {
  const config = MisoConfigSchema.parse(section);
  const tomlPath = configPathFor(basePath);
  const isNew = !existsSync(tomlPath);
  const settings = readExistingToml(tomlPath);

  settings.model = config.default_model;
  if (config.build_thinking && config.build_thinking !== 'default') {
    settings.reasoning_effort = config.build_thinking;
  } else {
    delete settings.reasoning_effort;
  }

  writeToml(tomlPath, settings);
  console.log(`${isNew ? 'Created' : 'Updated'} ${shortPath(tomlPath)}`);
}

function fileList(basePath: string): FileEntry[] {
  return [configPathFor(basePath), ...agentPathsFor(basePath)].map(path => ({ path, exists: existsSync(path) }));
}

function remove(section: HarnessSection, basePath: string): void {
  for (const file of agentPathsFor(basePath)) {
    if (!existsSync(file)) continue;
    try {
      rmSync(file, { force: true });
    } catch (err) {
      throw new FileWriteError(file, err instanceof Error ? err.message : String(err));
    }
  }
  removeDirIfEmpty(agentsDirFor(basePath));
  removeAtelierSettings(MisoConfigSchema.parse(section), configPathFor(basePath));
}

function removeDirIfEmpty(dir: string): void {
  if (!existsSync(dir)) return;
  try {
    if (readdirSync(dir).length === 0) rmdirSync(dir);
  } catch (err) {
    throw new FileWriteError(dir, err instanceof Error ? err.message : String(err));
  }
}

// Only keys that still hold the values Atelier wrote are removed; anything the user changed stays.
function removeAtelierSettings(config: MisoConfig, tomlPath: string): void {
  if (!existsSync(tomlPath)) return;
  const settings = readExistingToml(tomlPath);

  if (settings.model === config.default_model) delete settings.model;
  if (config.build_thinking && config.build_thinking !== 'default' && settings.reasoning_effort === config.build_thinking) {
    delete settings.reasoning_effort;
  }

  try {
    if (Object.keys(settings).length === 0) {
      rmSync(tomlPath, { force: true });
    } else {
      writeToml(tomlPath, settings);
    }
  } catch (err) {
    if (err instanceof FileWriteError) throw err;
    throw new FileWriteError(tomlPath, err instanceof Error ? err.message : String(err));
  }
}

function writeToml(tomlPath: string, settings: Record<string, unknown>): void {
  try {
    mkdirSync(join(tomlPath, '..'), { recursive: true });
    writeFileSync(tomlPath, TOML.stringify(settings) + '\n');
  } catch (err) {
    throw new FileWriteError(tomlPath, err instanceof Error ? err.message : String(err));
  }
}

function readExistingToml(tomlPath: string): Record<string, unknown> {
  if (!existsSync(tomlPath)) return {};
  try {
    return TOML.parse(readFileSync(tomlPath, 'utf-8')) as Record<string, unknown>;
  } catch (err) {
    throw new HarnessConfigError(tomlPath, err instanceof Error ? err.message : String(err));
  }
}

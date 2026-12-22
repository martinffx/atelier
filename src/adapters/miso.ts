import { writeFileSync, mkdirSync, readFileSync, rmSync, rmdirSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import type inquirer from 'inquirer';
import * as TOML from 'smol-toml';
import { readTemplate } from '../utils/templates.js';
import type { AgentName, MisoConfig, FileEntry, HarnessAdapter, HarnessSection, Provider, ProviderChoice } from '../types.js';
import { AGENT_NAMES } from '../constants.js';
import { FileWriteError, HarnessConfigError, InvalidConfigError } from '../utils/errors.js';
import { shortPath, getGlobalMisoDir } from '../services/paths.js';
import { MISO_PROVIDERS, MisoConfigSchema } from '../utils/schemas.js';
import { openCodeModelProvider } from '../utils/opencode-models.js';
import { defaultThinking, thinkingChoices, type Thinking } from '../utils/thinking.js';
import { promptForOpenCodeProvider, promptForMisoModels } from '../services/prompt.js';
import { OPENAI_MODELS, OPENROUTER_MODELS, CLAUDE_AGENT_MODELS, OPENAI_DEFAULTS, OPENROUTER_DEFAULTS, CLAUDE_AGENT_DEFAULTS, OPENCODE_GO_DEFAULTS } from './provider-catalog.js';

type MisoProvider = MisoConfig['provider'];

const PROVIDER_CHOICES: ProviderChoice[] = [
  { name: 'OpenRouter', value: 'openrouter' },
  { name: 'OpenAI', value: 'openai' },
  { name: 'Claude Agent', value: 'claude-agent' },
  { name: 'OpenCode Zen', value: 'opencode-zen' },
  { name: 'OpenCode Go', value: 'opencode-go' },
];

// Zen and Go are custom Provider Profiles in miso.toml, named as on models.dev (`opencode`, `opencode-go`). A profile
// speaks one endpoint, Chat Completions here, so models Zen and Go serve only through another API are left out.
const ZEN_CHAT_MODELS = [
  'glm-5.3', 'glm-5.3-flash', 'kimi-k3.1-pro', 'kimi-k3', 'deepseek-v4.1-flash', 'deepseek-v4-pro',
  'minimax-m3.1-flash', 'minimax-m3', 'qwen3.8-max', 'mimo-v2.6-flash-free', 'mistral-large-4', 'hy4',
  'nemotron-3.5-super-vl-free', 'nemotron-3.5-lightning-free',
].map(id => `opencode/${id}`);

const GO_CHAT_MODELS = [
  'glm-5.4', 'glm-5.3', 'glm-5.3-flash', 'kimi-k3.1-pro', 'kimi-k3', 'deepseek-v4.1-flash', 'deepseek-v4-pro',
  'minimax-m4', 'minimax-m3.1-flash', 'mimo-v2.6-pro', 'mimo-v2.6-flash', 'hy4', 'step-5',
].map(id => `opencode-go/${id}`);

const PROVIDER_MODELS: Record<MisoProvider, readonly string[]> = {
  openai: OPENAI_MODELS,
  openrouter: OPENROUTER_MODELS,
  'claude-agent': CLAUDE_AGENT_MODELS,
  'opencode-zen': ZEN_CHAT_MODELS,
  'opencode-go': GO_CHAT_MODELS,
};

const DEFAULT_MODELS: Record<MisoProvider, Record<'default' | AgentName, string>> = {
  openai: OPENAI_DEFAULTS,
  openrouter: OPENROUTER_DEFAULTS,
  'claude-agent': CLAUDE_AGENT_DEFAULTS,
  // OpenCode's Zen defaults use Gemini, which Zen does not serve over Chat Completions.
  'opencode-zen': {
    sentinel: 'opencode/deepseek-v4.1-flash', oracle: 'opencode/kimi-k3.1-pro', architect: 'opencode/glm-5.3',
    keymaker: 'opencode/deepseek-v4.1-flash',
    default: 'opencode/kimi-k3.1-pro',
  },
  'opencode-go': OPENCODE_GO_DEFAULTS,
};

// Read-only agents get a fixed tool allowlist; keymaker omits `tools` and inherits everything.
const READ_ONLY_TOOLS = ['read', 'shell', 'skill'] as const;
const WRITABLE_AGENTS: readonly string[] = ['keymaker'];

const configPathFor = (basePath: string): string => join(basePath, 'miso.toml');
const agentsDirFor = (basePath: string): string => join(basePath, 'agents');
const agentPathsFor = (basePath: string): string[] => AGENT_NAMES.map(name => join(agentsDirFor(basePath), `${name}.md`));

export const misoAdapter: HarnessAdapter = {
  name: 'miso',
  providerChoices: PROVIDER_CHOICES,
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
  return seedFromToml(providerDefaults(asMisoProvider(provider) ?? providerOf(sessionFromToml(existing)) ?? 'openrouter'), existing);
}

function providerDefaults(provider: MisoProvider): MisoConfig {
  const defaults = DEFAULT_MODELS[provider];
  return {
    provider,
    default_model: defaults.default,
    build_thinking: defaultThinking(defaults.default, 'session', 'miso'),
    agents: AGENT_NAMES.map(name => ({
      template: name,
      name,
      model: defaults[name],
      thinking: defaultThinking(defaults[name], name, 'miso'),
    })),
  };
}

function asMisoProvider(value: unknown): MisoProvider | undefined {
  return MISO_PROVIDERS.find(provider => provider === value);
}

function providerOf(model: string | undefined): MisoProvider | undefined {
  const prefix = model && openCodeModelProvider(model);
  return prefix === 'opencode' ? 'opencode-zen' : asMisoProvider(prefix);
}

// The session model as a Model ID. Any provider is kept, since miso.toml can define its own; a bare model takes the
// legacy `provider` key, or Miso's own fallback, openai.
function sessionFromToml(existing: Record<string, unknown>): string | undefined {
  const { model, provider } = existing;
  if (typeof model !== 'string' || !model.trim()) return undefined;
  if (typeof provider !== 'string') return model.includes('/') ? model : `openai/${model}`;
  const legacy = provider === 'openai_oauth' || provider === 'openai_api_key' ? 'openai' : provider;
  return providerOf(model) || model.startsWith(`${legacy}/`) ? model : `${legacy}/${model}`;
}

// An existing miso.toml session model/effort wins over the section's own, whichever provider seeds the agents. An
// effort Atelier does not offer for the model is left unset, so merging keeps the user's value.
function seedFromToml(section: MisoConfig, existing: Record<string, unknown>): MisoConfig {
  const model = sessionFromToml(existing);
  if (!model) return section;
  const effort = existing.reasoning_effort;
  if (effort === undefined) return { ...section, default_model: model, build_thinking: 'default' };
  const offered = thinkingChoices('miso', model, true).find(level => level === effort);
  return { ...section, default_model: model, build_thinking: offered };
}

function modelsForProvider(provider?: Provider): readonly string[] {
  return [...PROVIDER_MODELS[asMisoProvider(provider) ?? 'openrouter']];
}

async function promptSection(prompt: typeof inquirer, section: HarnessSection): Promise<HarnessSection> {
  const previous = section as MisoConfig;
  const provider = asMisoProvider(await promptForOpenCodeProvider(prompt, PROVIDER_CHOICES, previous.provider));
  if (!provider) throw new InvalidConfigError('A valid provider must be selected for Miso');

  const defaults = providerDefaults(provider);
  const seeded = seedFromToml(provider === previous.provider ? previous : defaults, readExistingToml(configPathFor(getGlobalMisoDir())));
  // The provider only seeds defaults: Miso resolves each agent's own Model ID, so every slot offers every provider.
  const models = PROVIDER_CHOICES.flatMap(({ value }) => modelsForProvider(value));

  return promptForMisoModels(prompt, seeded, models, provider, defaults);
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
  // With the legacy `provider` key Miso reads `model` as a bare name for that provider; the Model ID replaces both.
  delete settings.provider;
  if (config.build_thinking === 'default') delete settings.reasoning_effort;
  else if (config.build_thinking) settings.reasoning_effort = config.build_thinking;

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

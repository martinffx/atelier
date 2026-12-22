import { writeFileSync, mkdirSync, readFileSync, existsSync, rmSync, rmdirSync, readdirSync, lstatSync, realpathSync, statSync } from 'fs';
import { basename, join } from 'path';
import inquirer from 'inquirer';
import { readTemplate, readUserInvocableSkills } from '../utils/templates.js';
import type { OpenCodeConfig, HarnessAdapter, FileEntry, Provider, OpenCodeProvider, HarnessSection, SharedConfig } from '../types.js';
import { AGENT_NAMES, LEGACY_AGENT_NAME } from '../constants.js';
import { FileWriteError, HarnessConfigError } from '../utils/errors.js';
import { shortPath, getGlobalOpencodeDir, resolveSkillsPath } from '../services/paths.js';
import { OpenCodeConfigSchema } from '../utils/schemas.js';
import { defaultThinking, openCodeThinkingOptions, OPENCODE_THINKING_KEYS } from '../utils/thinking.js';
import { openCodeModelProvider, openCodeModelSelector, openCodeUsesProvider } from '../utils/opencode-models.js';
import { promptForOpenCodeProvider, promptForOpenCodeModels, guardProvider } from '../services/prompt.js';

const OPENCODE_PROVIDERS: { name: string; value: OpenCodeProvider }[] = [
  { name: 'OpenCode Zen', value: 'opencode-zen' },
  { name: 'OpenCode Go', value: 'opencode-go' },
  { name: 'Amazon Bedrock', value: 'amazon-bedrock' },
  { name: 'OpenAI', value: 'openai' },
  { name: 'OpenRouter', value: 'openrouter' },
  { name: 'Google Gemini', value: 'google' },
  { name: 'Claude Agent', value: 'claude-agent' },
];

const PROVIDER_MODELS: Record<OpenCodeProvider, readonly string[]> = {
  'opencode-zen': [
    'gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-sol', 'gpt-6-astra', 'gpt-6-sol', 'gpt-6-luna',
    'claude-opus-5-6', 'claude-fable-5-2', 'claude-sonnet-5-6', 'claude-haiku-5-5',
    'glm-5.3', 'glm-5.3-flash', 'kimi-k3.1-pro', 'kimi-k3',
    'deepseek-v4.1-flash', 'deepseek-v4-pro', 'minimax-m3.1-flash', 'minimax-m3',
    'qwen3.8-max', 'qwen3.8-flash', 'mimo-v2.6-flash-free',
    'gemini-helium', 'gemini-4-argon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-3.8-flash', 'grok-4.7', 'mistral-large-4',
    'muse-spark-1.3', 'muse-wonder-1.0',
    'hy4', 'nemotron-3.5-super-vl-free', 'nemotron-3.5-lightning-free',
  ].map(id => `opencode/${id}`),
  'opencode-go': [
    'glm-5.4', 'glm-5.3', 'glm-5.3-flash', 'kimi-k3.1-pro', 'kimi-k3',
    'deepseek-v4.1-flash', 'deepseek-v4-pro', 'minimax-m4', 'minimax-m3.1-flash', 'minimax-m3',
    'qwen4-max', 'qwen3.8-max', 'qwen3.8-flash', 'mimo-v2.6-pro', 'mimo-v2.6-flash',
    'gpt-6-luna', 'claude-haiku-5-5', 'gemini-4-argon', 'grok-4.7',
    'hy4', 'step-5',
  ].map(id => `opencode-go/${id}`),
  'amazon-bedrock': [
    'global.anthropic.claude-opus-5-6', 'global.anthropic.claude-sonnet-5-6',
    'us.anthropic.claude-opus-5-5', 'us.anthropic.claude-fable-5-2',
    'us.anthropic.claude-sonnet-5-5', 'us.anthropic.claude-haiku-5-5',
  ].map(id => `amazon-bedrock/${id}`),
  openai: ['gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-sol', 'gpt-6.1-terra', 'gpt-6-astra', 'gpt-6-sol', 'gpt-6-luna'].map(id => `openai/${id}`),
  openrouter: [
    'anthropic/claude-opus-5.6', 'anthropic/claude-fable-5.2', 'anthropic/claude-sonnet-5.6', 'anthropic/claude-haiku-5.5',
    'openai/gpt-6.3-astra', 'openai/gpt-6.2-astra', 'openai/gpt-6.2-sol', 'openai/gpt-6.1-sol', 'openai/gpt-6.1-terra', 'openai/gpt-6-astra', 'openai/gpt-6-sol', 'openai/gpt-6-luna',
    'google/gemini-helium', 'google/gemini-4-argon', 'google/gemini-4-neon', 'google/gemini-4-hydrogen', 'google/gemini-4-carbon', 'google/gemini-3.8-flash',
    'z-ai/glm-5.4', 'z-ai/glm-5.3', 'z-ai/glm-5.3-flash',
    'moonshotai/kimi-k3.1-pro', 'moonshotai/kimi-k3',
    'deepseek/deepseek-v4.1-flash-1214', 'deepseek/deepseek-v4.1-flash-1017', 'deepseek/deepseek-v4.1-flash', 'deepseek/deepseek-v4-pro',
    'x-ai/grok-4.7', 'minimax/minimax-m4', 'minimax/minimax-m3.1-flash', 'minimax/minimax-m3',
    'qwen/qwen4-max', 'qwen/qwen3.8-flash', 'qwen/qwen3.8-max-0902', 'qwen/qwen3.8-max-prime', 'xiaomi/mimo-v2.6-pro', 'mistralai/mistral-large-4-0',
    'thinkingmachines/inkling-2-small', 'thinkingmachines/inkling',
    'nvidia/nemotron-3.5-super-vl', 'nvidia/nemotron-3.5-lightning',
    'tencent/hy4', 'stepfun/step-5', 'inclusionai/ling-3.2-flash', 'inclusionai/ling-3.1-flash', 'reflection/beam-1.0-501b-a23b',
    'meta/muse-spark-1.3', 'meta/muse-spark-open', 'meta/muse-wonder',
  ].map(id => `openrouter/${id}`),
  google: ['gemini-helium', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'].map(id => `google/${id}`),
  'claude-agent': ['haiku', 'sonnet', 'opus', 'fable', 'best'].map(id => `claude-agent/${id}`),
};

const DEFAULT_MODELS: Record<OpenCodeProvider, Record<'default' | typeof AGENT_NAMES[number], string>> = {
  'opencode-zen': {
    sentinel: 'opencode/deepseek-v4.1-flash', oracle: 'opencode/gemini-4-neon', architect: 'opencode/gemini-4-hydrogen',
    keymaker: 'opencode/deepseek-v4.1-flash',
    default: 'opencode/gemini-4-neon',
  },
  'opencode-go': {
    sentinel: 'opencode-go/deepseek-v4.1-flash', oracle: 'opencode-go/mimo-v2.6-pro', architect: 'opencode-go/glm-5.3',
    keymaker: 'opencode-go/deepseek-v4.1-flash',
    default: 'opencode-go/kimi-k3.1-pro',
  },
  'amazon-bedrock': {
    sentinel: 'amazon-bedrock/us.anthropic.claude-haiku-5-5',
    oracle: 'amazon-bedrock/us.anthropic.claude-opus-5-5',
    architect: 'amazon-bedrock/us.anthropic.claude-sonnet-5-5',
    keymaker: 'amazon-bedrock/us.anthropic.claude-sonnet-5-5',
    default: 'amazon-bedrock/us.anthropic.claude-opus-5-5',
  },
  openai: {
    sentinel: 'openai/gpt-6.1-terra', oracle: 'openai/gpt-6.3-astra', architect: 'openai/gpt-6.2-sol',
    keymaker: 'openai/gpt-6.2-sol',
    default: 'openai/gpt-6.2-sol',
  },
  openrouter: {
    sentinel: 'openrouter/deepseek/deepseek-v4.1-flash-1214', oracle: 'openrouter/google/gemini-4-neon', architect: 'openrouter/google/gemini-4-hydrogen',
    keymaker: 'openrouter/deepseek/deepseek-v4.1-flash-1214',
    default: 'openrouter/google/gemini-4-neon',
  },
  google: {
    sentinel: 'google/gemini-3.5-flash-lite', oracle: 'google/gemini-4-neon', architect: 'google/gemini-4-hydrogen',
    keymaker: 'google/gemini-4-hydrogen',
    default: 'google/gemini-4-neon',
  },
  'claude-agent': {
    sentinel: 'claude-agent/haiku', oracle: 'claude-agent/opus', architect: 'claude-agent/sonnet',
    keymaker: 'claude-agent/sonnet',
    default: 'claude-agent/opus',
  },
};

const COMMAND_MARKER = '<!-- Generated by Atelier -->';

export const opencodeAdapter: HarnessAdapter = {
  name: 'opencode',
  providerChoices: OPENCODE_PROVIDERS,
  configSchema: OpenCodeConfigSchema,
  defaultSection,
  modelsForProvider,
  promptSection,
  installAgents,
  mergeHarnessConfig,
  fileList,
  remove,
};

function defaultSection(provider?: Provider): OpenCodeConfig {
  const selectedProvider = (provider as OpenCodeProvider) || 'opencode-zen';
  const defaults = DEFAULT_MODELS[selectedProvider];
  return {
    provider: selectedProvider,
    default_model: defaults.default,
    build_thinking: defaultThinking(defaults.default, 'session'),
    plan_thinking: defaultThinking(defaults.default, 'plan'),
    agents: AGENT_NAMES.map(name => ({
      template: name,
      name,
      model: defaults[name],
      thinking: defaultThinking(defaults[name], name),
    })),
  };
}

function modelsForProvider(provider?: Provider): readonly string[] {
  const selectedProvider = (provider as OpenCodeProvider) || 'opencode-zen';
  return [...PROVIDER_MODELS[selectedProvider]];
}

async function promptSection(prompt: typeof inquirer, section: HarnessSection): Promise<HarnessSection> {
  const openCodeSection = section as OpenCodeConfig;
  const provider = guardProvider(
    await promptForOpenCodeProvider(prompt, OPENCODE_PROVIDERS, openCodeSection.provider)
  );
  const models = OPENCODE_PROVIDERS.flatMap(({ value }) => PROVIDER_MODELS[value]);
  return promptForOpenCodeModels(prompt, provider === openCodeSection.provider ? openCodeSection : defaultSection(provider), models, provider, defaultSection(provider));
}

function installAgents(section: HarnessSection, basePath: string, sharedConfig?: SharedConfig): void {
  const config = OpenCodeConfigSchema.parse(section);
  const opencodeRoot = getOpencodeRoot(basePath);
  const agentsDir = join(opencodeRoot, 'agent');

  try {
    mkdirSync(agentsDir, { recursive: true });
  } catch (err) {
    throw new FileWriteError(agentsDir, err instanceof Error ? err.message : String(err));
  }
  rmSync(join(agentsDir, `${LEGACY_AGENT_NAME}.md`), { force: true });

  for (const agent of config.agents) {
    const template = readTemplate(agent.template);
    const options = Object.entries(openCodeThinkingOptions(agent.model, agent.thinking)).map(([key, value]) => `${key}: ${JSON.stringify(value)}\n`).join('');
    const frontmatter = `---\nname: ${agent.name}\ndescription: ${template.description}\nmode: subagent\nmodel: ${JSON.stringify(openCodeModelSelector(agent.model, agent.thinking))}\n${options}---\n`;
    const content = frontmatter + template.body;

    const agentPath = join(agentsDir, `${agent.name}.md`);
    writeFileSync(agentPath, content);
    console.log(`Created ${shortPath(agentPath)}`);
  }

  if (sharedConfig) {
    installCommands(opencodeRoot, sharedConfig);
  }
}

function installCommands(opencodeRoot: string, sharedConfig: SharedConfig): void {
  const discovery = readUserInvocableSkills(resolveSkillsPath(sharedConfig.skills_path));
  reportSkillWarnings(discovery.warnings);
  const commandsDir = getCommandsDir(opencodeRoot, discovery.skills.length > 0);
  if (!commandsDir) {
    return;
  }

  const desiredCommands = new Map(discovery.skills.map(skill => [skill.name, skill]));
  for (const path of managedCommandPaths(commandsDir)) {
    if (!desiredCommands.has(basename(path, '.md'))) {
      rmSync(path, { force: true });
      console.log(`Removed ${shortPath(path)}`);
    }
  }

  for (const skill of discovery.skills) {
    const commandPath = join(commandsDir, `${skill.name}.md`);
    if (commandStatus(commandPath) === 'custom') {
      console.log(`Skipped ${shortPath(commandPath)} because it is not managed by Atelier.`);
      continue;
    }
    const content = `---\ndescription: ${JSON.stringify(skill.description)}\n---\n${COMMAND_MARKER}\nActivate the ${skill.name} skill and follow its instructions precisely.\n\nUser request: $ARGUMENTS\n`;
    writeFileSync(commandPath, content);
    console.log(`Created ${shortPath(commandPath)}`);
  }
}

function mergeHarnessConfig(section: HarnessSection, basePath: string): void {
  const config = OpenCodeConfigSchema.parse(section);
  const opencodeJsonPath = join(basePath, 'opencode.json');
  const existing = readExistingOpenCodeJson(opencodeJsonPath);
  const isNew = Object.keys(existing).length === 0;

  try {
    mkdirSync(basePath, { recursive: true });
  } catch (err) {
    throw new FileWriteError(basePath, err instanceof Error ? err.message : String(err));
  }

  // Explicit thinking selections replace stale settings from the previous model.
  const existingAgents = existing.agent as Record<string, Record<string, unknown>> | undefined;
  if (config.build_thinking !== undefined && existingAgents?.build) {
    for (const key of OPENCODE_THINKING_KEYS) delete existingAgents.build[key];
  }

  // agent.plan is Atelier's only when marked mode 'primary'; any other entry belongs to the user and is untouched.
  const existingPlan = existingAgents?.plan;
  const userOwnsPlan = existingPlan !== undefined && !isAtelierPlan(existingPlan);
  if (config.plan_thinking !== undefined && userOwnsPlan) {
    console.log(`Skipped agent.plan in ${shortPath(opencodeJsonPath)} because it is not managed by Atelier.`);
  }
  if (config.plan_thinking === undefined) {
    // No plan setting: drop a stale Atelier entry (its model may differ from the session model), keep user keys.
    if (existingAgents && typeof existingAgents === 'object' && !Array.isArray(existingAgents)) stripModeEntry(existingAgents, 'plan');
  } else if (!userOwnsPlan && existingAgents?.plan) {
    for (const key of OPENCODE_THINKING_KEYS) delete existingAgents.plan[key];
  }

  // Top-level model is what every agent without its own model falls back to, so the
  // session model must be set there too or "one model" doesn't hold.
  const atelierFields: Record<string, unknown> = {
    model: config.default_model,
    agent: {
      build: {
        mode: 'primary',
        model: openCodeModelSelector(config.default_model, config.build_thinking),
        ...openCodeThinkingOptions(config.default_model, config.build_thinking),
      },
      ...(config.plan_thinking === undefined || userOwnsPlan ? {} : {
        plan: {
          mode: 'primary',
          model: openCodeModelSelector(config.default_model, config.plan_thinking),
          ...openCodeThinkingOptions(config.default_model, config.plan_thinking),
        },
      }),
    },
  };

  if (openCodeUsesProvider(config, 'amazon-bedrock')) {
    if (!hasBedrockRegion(existing)) {
      atelierFields.provider = {
        'amazon-bedrock': {
          options: {
            region: 'us-east-1',
          },
        },
      };
    }
  } else {
    removeAtelierBedrockRegion(existing);
  }

  const legacyProvider = existing.provider;
  const hasLegacyOpenrouter = !!legacyProvider && typeof legacyProvider === 'object' && !Array.isArray(legacyProvider)
    && (legacyProvider as Record<string, unknown>).openrouter !== undefined;
  const sessionOpenrouter = openCodeModelProvider(config.default_model) === 'openrouter';

  if (sessionOpenrouter && config.warming === true && hasLegacyOpenrouter) {
    // OpenCode replaces a legacy provider.openrouter block wholesale when warming is set; that block is the user's.
    removeWarming(existing);
    console.log(`Skipped providers.openrouter.settings.cache.warming in ${shortPath(opencodeJsonPath)} because provider.openrouter is present; warming was not applied.`);
  } else if (sessionOpenrouter && config.warming === true) {
    const warming = ['providers', 'openrouter', 'settings', 'cache', 'warming'].reduce<unknown>((node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined), existing);
    // A custom object value (for example an interval) is the user's own; do not overwrite it.
    if (typeof warming !== 'object' || warming === null) atelierFields.providers = { openrouter: { settings: { cache: { warming: true } } } };
  } else if (!sessionOpenrouter || config.warming === false) {
    removeWarming(existing);
  }

  const merged = deepMerge(existing, atelierFields);

  try {
    writeFileSync(opencodeJsonPath, JSON.stringify(merged, null, 2) + '\n');
  } catch (err) {
    throw new FileWriteError(opencodeJsonPath, err instanceof Error ? err.message : String(err));
  }
  console.log(`${isNew ? 'Created' : 'Updated'} ${shortPath(opencodeJsonPath)}`);
}

function fileList(basePath: string, sharedConfig?: SharedConfig): FileEntry[] {
  const files: FileEntry[] = [
    { path: join(basePath, 'opencode.json'), exists: existsSync(join(basePath, 'opencode.json')) },
  ];
  const opencodeRoot = getOpencodeRoot(basePath);
  for (const name of AGENT_NAMES) {
    const path = join(opencodeRoot, 'agent', `${name}.md`);
    files.push({ path, exists: existsSync(path) });
  }
  if (sharedConfig) {
    const discovery = readUserInvocableSkills(resolveSkillsPath(sharedConfig.skills_path));
    reportSkillWarnings(discovery.warnings);
    const commandsDir = getCommandsDir(opencodeRoot, discovery.skills.length > 0);
    if (!commandsDir) {
      return files;
    }
    const desiredNames = new Set(discovery.skills.map(skill => skill.name));
    for (const path of managedCommandPaths(commandsDir)) {
      if (!desiredNames.has(basename(path, '.md'))) {
        files.push({ path, exists: true, action: 'delete' });
      }
    }
    for (const skill of discovery.skills) {
      const path = join(opencodeRoot, 'command', `${skill.name}.md`);
      const commandPath = join(commandsDir, `${skill.name}.md`);
      if (commandStatus(commandPath) !== 'custom') {
        files.push({ path, exists: existsSync(commandPath) });
      }
    }
  }
  return files;
}

function remove(section: HarnessSection, basePath: string): void {
  const config = section as OpenCodeConfig;
  const opencodeRoot = getOpencodeRoot(basePath);

  removeAgentFiles(opencodeRoot, config);
  removeLegacyFiles(opencodeRoot);
  writeOrDeleteOpenCodeJson(basePath, config);
}

function removeAgentFiles(opencodeRoot: string, config: OpenCodeConfig): void {
  const agentsDir = join(opencodeRoot, 'agent');

  for (const agent of config.agents) {
    const file = join(agentsDir, `${agent.name}.md`);
    if (existsSync(file)) {
      rmSync(file, { force: true });
    }
  }
  rmSync(join(agentsDir, `${LEGACY_AGENT_NAME}.md`), { force: true });

  removeDirIfEmpty(agentsDir);
}

function removeDirIfEmpty(dir: string): void {
  if (!existsSync(dir)) {
    return;
  }
  try {
    if (readdirSync(dir).length === 0) {
      rmdirSync(dir);
    }
  } catch (err) {
    throw new FileWriteError(dir, err instanceof Error ? err.message : String(err));
  }
}

function removeLegacyFiles(opencodeRoot: string): void {
  const pluginPath = join(opencodeRoot, 'plugins', 'atelier.js');
  if (existsSync(pluginPath)) {
    rmSync(pluginPath, { force: true });
  }

  const commandsDir = getCommandsDir(opencodeRoot, false);
  if (!commandsDir) {
    return;
  }
  for (const path of managedCommandPaths(commandsDir)) {
    rmSync(path, { force: true });
  }
  if (!lstatSync(join(opencodeRoot, 'command')).isSymbolicLink()) {
    removeDirIfEmpty(commandsDir);
  }
}

function reportSkillWarnings(warnings: string[]): void {
  for (const warning of warnings) {
    console.warn(warning);
  }
}

function getCommandsDir(opencodeRoot: string, create: boolean): string | undefined {
  const commandsDir = join(opencodeRoot, 'command');
  if (!existsSync(commandsDir)) {
    if (!create) {
      return undefined;
    }
    try {
      mkdirSync(commandsDir, { recursive: true });
      return commandsDir;
    } catch (err) {
      throw new FileWriteError(commandsDir, err instanceof Error ? err.message : String(err));
    }
  }

  try {
    const stat = lstatSync(commandsDir);
    if (stat.isSymbolicLink()) {
      const target = realpathSync(commandsDir);
      if (!statSync(target).isDirectory()) {
        throw new Error('symbolic link target is not a directory');
      }
      return target;
    }
    if (!stat.isDirectory()) {
      throw new Error('path is not a directory');
    }
    return commandsDir;
  } catch (err) {
    throw new FileWriteError(commandsDir, err instanceof Error ? err.message : String(err));
  }
}

function managedCommandPaths(commandsDir: string): string[] {
  try {
    return readdirSync(commandsDir, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
      .map(entry => join(commandsDir, entry.name))
      .filter(path => readFileSync(path, 'utf-8').includes(COMMAND_MARKER));
  } catch (err) {
    throw new FileWriteError(commandsDir, err instanceof Error ? err.message : String(err));
  }
}

function commandStatus(path: string): 'missing' | 'managed' | 'custom' {
  try {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error('command path must be a regular file');
    }
    return readFileSync(path, 'utf-8').includes(COMMAND_MARKER) ? 'managed' : 'custom';
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return 'missing';
    }
    throw new FileWriteError(path, err instanceof Error ? err.message : String(err));
  }
}

function writeOrDeleteOpenCodeJson(basePath: string, config: OpenCodeConfig): void {
  const opencodeJsonPath = join(basePath, 'opencode.json');
  if (!existsSync(opencodeJsonPath)) {
    return;
  }

  const content = stripOpenCodeConfig(readExistingOpenCodeJson(opencodeJsonPath), config);

  try {
    if (Object.keys(content).length === 0) {
      rmSync(opencodeJsonPath, { force: true });
    } else {
      writeFileSync(opencodeJsonPath, JSON.stringify(content, null, 2) + '\n');
    }
  } catch (err) {
    throw new FileWriteError(opencodeJsonPath, err instanceof Error ? err.message : String(err));
  }
}

function readExistingOpenCodeJson(opencodeJsonPath: string): Record<string, unknown> {
  if (!existsSync(opencodeJsonPath)) {
    return {};
  }
  try {
    const content = readFileSync(opencodeJsonPath, 'utf-8');
    return JSON.parse(content) as Record<string, unknown>;
  } catch (err) {
    throw new HarnessConfigError(opencodeJsonPath, err instanceof Error ? err.message : String(err));
  }
}

// agent.plan is Atelier's only when marked mode 'primary'; any other entry belongs to the user.
function isAtelierPlan(entry: unknown): boolean {
  return typeof entry === 'object' && entry !== null && !Array.isArray(entry) && (entry as Record<string, unknown>).mode === 'primary';
}

// agent.build is always Atelier's. agent.plan is Atelier's only when marked mode 'primary';
// any other agent.plan belongs to the user and is left intact.
function stripModeEntry(agent: Record<string, unknown>, mode: 'build' | 'plan'): void {
  const entry = agent[mode];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
  const record = entry as Record<string, unknown>;
  if (mode === 'plan' && !isAtelierPlan(record)) return;
  for (const key of ['mode', 'model', ...OPENCODE_THINKING_KEYS]) delete record[key];
  if (!Object.keys(record).length) delete agent[mode];
}

function stripOpenCodeConfig(content: Record<string, unknown>, config: OpenCodeConfig): Record<string, unknown> {
  // Only clear the top-level model while it still holds the value Atelier wrote.
  if (content.model === config.default_model) delete content.model;

  if (content.agent && typeof content.agent === 'object' && !Array.isArray(content.agent)) {
    const agent = content.agent as Record<string, unknown>;
    for (const mode of ['build', 'plan'] as const) {
      stripModeEntry(agent, mode);
    }
    if (Object.keys(agent).length === 0) {
      delete content.agent;
    }
  }

  if (openCodeUsesProvider(config, 'amazon-bedrock')) {
    removeAtelierBedrockRegion(content);
  }

  removeWarming(content);

  return content;
}

// Whether opencode.json already sets a Bedrock region; merge keeps the user's value instead of writing us-east-1.
function hasBedrockRegion(content: Record<string, unknown>): boolean {
  const provider = content.provider;
  if (!isRecord(provider)) return false;
  const bedrock = provider['amazon-bedrock'];
  if (!isRecord(bedrock)) return false;
  const options = bedrock.options;
  return isRecord(options) && options.region !== undefined;
}

// Removes the region only when it is the exact value Atelier writes; a custom region is the user's.
function removeAtelierBedrockRegion(content: Record<string, unknown>): void {
  const provider = content.provider;
  if (!isRecord(provider)) return;
  const bedrock = provider['amazon-bedrock'];
  if (!isRecord(bedrock)) return;
  const options = bedrock.options;
  if (!isRecord(options) || options.region !== 'us-east-1') return;
  delete options.region;
  if (!Object.keys(options).length) delete bedrock.options;
  if (!Object.keys(bedrock).length) delete provider['amazon-bedrock'];
  if (!Object.keys(provider).length) delete content.provider;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Removes providers.openrouter.settings.cache.warming only when it is exactly true (an object is a
// user's custom interval), then prunes parents left empty. Tolerates non-object values at any level.
function removeWarming(content: Record<string, unknown>): void {
  const path = ['providers', 'openrouter', 'settings', 'cache'];
  const chain: Record<string, unknown>[] = [content];
  for (const key of path) {
    const next = chain[chain.length - 1][key];
    if (!next || typeof next !== 'object' || Array.isArray(next)) return;
    chain.push(next as Record<string, unknown>);
  }
  const cache = chain[chain.length - 1];
  if (cache.warming !== true) return;
  delete cache.warming;
  for (let i = chain.length - 1; i > 0 && !Object.keys(chain[i]).length; i--) {
    delete chain[i - 1][path[i - 1]];
  }
}

export function getOpencodeRoot(basePath: string): string {
  return basePath === getGlobalOpencodeDir() ? basePath : join(basePath, '.opencode');
}

function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (
      typeof source[key] === 'object' &&
      source[key] !== null &&
      !Array.isArray(source[key])
    ) {
      result[key] = deepMerge(
        (result[key] as Record<string, unknown>) || {},
        source[key] as Record<string, unknown>
      );
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

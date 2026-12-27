import { writeFileSync, mkdirSync, readFileSync, rmSync, rmdirSync, existsSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import type inquirer from 'inquirer';
import { readTemplate } from '../utils/templates.js';
import type { AgentName, AntigravityConfig, FileEntry, HarnessAdapter, HarnessSection, Provider } from '../types.js';
import { FileWriteError, HarnessConfigError } from '../utils/errors.js';
import { shortPath } from '../services/paths.js';
import { ANTIGRAVITY_AGENT_MODELS, AntigravityConfigSchema } from '../utils/schemas.js';
import { defaultThinking, thinkingChoices, type Thinking } from '../utils/thinking.js';
import { modelSource, promptThinking } from '../services/prompt.js';
import { AGENT_NAMES } from '../constants.js';

type AntigravityAgentModel = typeof ANTIGRAVITY_AGENT_MODELS[number];

const ANTIGRAVITY_SCHEMA_URL = 'https://antigravity.google/schemas/v1/settings.json';

const ANTIGRAVITY_MODELS = [
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-hydrogen',
  'gemini-pro-orchestrator-neon',
  'gemini-pro-orchestrator',
  'gemini-pro-orchestrator-argon',
] as const;

const DEFAULT_SESSION_MODEL = 'gemini-pro-orchestrator-neon';

const DEFAULT_AGENT_MODELS: Record<AgentName, AntigravityAgentModel> = {
  sentinel: 'flash_lite',
  oracle: 'pro',
  architect: 'inherit',
  keymaker: 'flash',
};

const TIER_HINTS: Record<AntigravityAgentModel, string> = {
  inherit: 'uses session model',
  flash_lite: 'lightest tier (Antigravity-managed)',
  flash: 'mid tier (Antigravity-managed)',
  pro: 'high tier (Antigravity-managed)',
};

const WRITABLE_AGENTS: readonly string[] = ['keymaker'];
const READ_ONLY_TOOLS = ['read_file', 'run_command', 'search_web', 'send_message'] as const;
// Antigravity withholds write_file, edit_file, and run_command when a subagent omits tools.
const WRITABLE_TOOLS = ['read_file', 'write_file', 'edit_file', 'run_command', 'search_web', 'send_message'] as const;

// Antigravity matches settings.json "model" by exact display label from `agy models`.
const ADJUSTABLE_MODEL_LABELS: Record<string, string> = {
  'gemini-4-neon': 'Gemini 4 Neon',
  'gemini-4-carbon': 'Gemini 4 Carbon',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
};

const FIXED_MODEL_LABELS: Record<string, string> = {
  'gemini-pro-orchestrator-neon': 'Orchestrator (Neon)',
  'gemini-pro-orchestrator': 'Orchestrator (Carbon)',
  'gemini-pro-orchestrator-argon': 'Orchestrator (Argon)',
};

const EFFORT_LABELS: Partial<Record<Thinking, string>> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'XHigh',
};

const settingsPathFor = (basePath: string): string => join(basePath, '.gemini', 'antigravity-cli', 'settings.json');
const agentsDirFor = (basePath: string): string => join(basePath, '.gemini', 'config', 'agents');
const agentPathsFor = (basePath: string): string[] => AGENT_NAMES.map(name => join(agentsDirFor(basePath), `${name}.md`));

export const antigravityAdapter: HarnessAdapter = {
  name: 'antigravity',
  configSchema: AntigravityConfigSchema,
  defaultSection,
  modelsForProvider,
  promptSection,
  installAgents,
  mergeHarnessConfig,
  fileList,
  remove,
};

function defaultSection(): AntigravityConfig {
  return {
    provider: 'google',
    default_model: DEFAULT_SESSION_MODEL,
    build_thinking: defaultThinking(DEFAULT_SESSION_MODEL, 'session'),
    agents: AGENT_NAMES.map(name => ({
      template: name,
      name,
      model: DEFAULT_AGENT_MODELS[name],
    })),
  };
}

function modelsForProvider(_provider?: Provider): readonly string[] {
  return [...ANTIGRAVITY_MODELS];
}

function antigravityModelSource(saved?: string, recommended?: string) {
  const base = modelSource(modelsForProvider(), saved, recommended);
  return (term?: string) => {
    const trimmed = term?.trim();
    const results = base(trimmed);
    if (!trimmed) return results;
    const needle = trimmed.replace(/ \(recommended\)$/i, '').toLowerCase();
    const hasExact = results.some(choice => choice.value.toLowerCase() === needle);
    return hasExact ? results : [...results, { name: `Use custom: ${trimmed}`, value: trimmed }];
  };
}

async function promptSection(prompt: typeof inquirer, section: HarnessSection): Promise<HarnessSection> {
  const previous = section as AntigravityConfig;
  const defaults = defaultSection();
  const result: AntigravityConfig = {
    provider: previous.provider ?? defaults.provider,
    default_model: previous.default_model,
    build_thinking: previous.build_thinking,
    agents: [],
  };

  const sessionAnswer = await prompt.prompt([{
    type: 'search',
    name: 'default_model',
    message: 'Select default model',
    source: antigravityModelSource(previous.default_model, defaults.default_model),
  }]);
  result.default_model = sessionAnswer.default_model || previous.default_model || defaults.default_model;

  if (thinkingChoices('antigravity', result.default_model, true).length > 1) {
    await promptThinking(prompt, [{
      name: 'build_thinking',
      role: 'session',
      label: 'session',
      model: result.default_model,
      oldModel: previous.default_model,
      saved: previous.build_thinking,
      session: true,
      set: value => { result.build_thinking = value; },
    }], 'antigravity');
  } else {
    result.build_thinking = 'default';
  }

  const agents: AntigravityConfig['agents'] = [];
  for (const name of AGENT_NAMES) {
    const old = previous.agents?.find(a => a.name === name);
    const roleDefault = DEFAULT_AGENT_MODELS[name];
    const answer = await prompt.prompt([{
      type: 'list',
      name,
      message: `Select model tier for ${name}`,
      choices: ANTIGRAVITY_AGENT_MODELS.map(value => ({
        name: value === roleDefault
          ? `${value} (recommended) — ${TIER_HINTS[value]}`
          : `${value} — ${TIER_HINTS[value]}`,
        value,
      })),
      default: old?.model ?? roleDefault,
    }]);
    agents.push({ template: name, name, model: (answer[name] || old?.model || roleDefault) as AntigravityAgentModel });
  }
  result.agents = agents;
  return result;
}

function formatSessionModel(model: string, thinking?: Thinking): string {
  const adjustable = ADJUSTABLE_MODEL_LABELS[model];
  if (adjustable) {
    const effort = (thinking && EFFORT_LABELS[thinking]) ?? 'Medium';
    return `${adjustable} (${effort})`;
  }
  return FIXED_MODEL_LABELS[model] ?? model;
}

function renderAgentFile(name: AgentName, templateName: AgentName, model: AntigravityAgentModel, description: string, body: string): string {
  const isWritable = WRITABLE_AGENTS.includes(templateName);
  const tools = isWritable ? WRITABLE_TOOLS : READ_ONLY_TOOLS;
  const lines = [
    '---',
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`,
    `model: ${model}`,
    'mainAgent: false',
    'subagent: true',
  ];
  if (!isWritable) {
    lines.push('commandExecutionPolicy: sandbox');
  }
  lines.push('tools:', ...tools.map(tool => `  - ${tool}`), '---', '');
  return lines.join('\n') + body;
}

function installAgents(section: HarnessSection, basePath: string): void {
  const config = AntigravityConfigSchema.parse(section);
  const agentsDir = agentsDirFor(basePath);

  try {
    mkdirSync(agentsDir, { recursive: true });
  } catch (err) {
    throw new FileWriteError(agentsDir, err instanceof Error ? err.message : String(err));
  }

  for (const agent of config.agents) {
    const template = readTemplate(agent.template);
    const content = renderAgentFile(agent.name, agent.template, agent.model, template.description, template.body);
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
  const config = AntigravityConfigSchema.parse(section);
  const settingsPath = settingsPathFor(basePath);
  const isNew = !existsSync(settingsPath);
  const existing = isNew ? {} : readSettingsJson(settingsPath);

  const settings: Record<string, unknown> = {
    ...existing,
    $schema: ANTIGRAVITY_SCHEMA_URL,
    model: formatSessionModel(config.default_model, config.build_thinking),
  };

  try {
    mkdirSync(dirname(settingsPath), { recursive: true });
    writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
  } catch (err) {
    throw new FileWriteError(settingsPath, err instanceof Error ? err.message : String(err));
  }
  console.log(`${isNew ? 'Created' : 'Updated'} ${shortPath(settingsPath)}`);
}

function fileList(basePath: string): FileEntry[] {
  return [settingsPathFor(basePath), ...agentPathsFor(basePath)].map(path => ({
    path,
    exists: existsSync(path),
  }));
}

function remove(_section: HarnessSection, basePath: string): void {
  for (const file of agentPathsFor(basePath)) {
    if (existsSync(file)) {
      try {
        rmSync(file, { force: true });
      } catch (err) {
        throw new FileWriteError(file, err instanceof Error ? err.message : String(err));
      }
    }
  }

  removeDirIfEmpty(agentsDirFor(basePath));
  removeAtelierSettings(settingsPathFor(basePath));
}

function removeDirIfEmpty(dir: string): void {
  if (!existsSync(dir)) return;
  try {
    if (readdirSync(dir).length === 0) {
      rmdirSync(dir);
    }
  } catch (err) {
    throw new FileWriteError(dir, err instanceof Error ? err.message : String(err));
  }
}

function removeAtelierSettings(settingsPath: string): void {
  if (!existsSync(settingsPath)) return;

  const content = readSettingsJson(settingsPath);
  if (content.$schema === ANTIGRAVITY_SCHEMA_URL) delete content.$schema;
  delete content.model;

  try {
    if (Object.keys(content).length === 0) {
      rmSync(settingsPath, { force: true });
    } else {
      writeFileSync(settingsPath, JSON.stringify(content, null, 2) + '\n');
    }
  } catch (err) {
    throw new FileWriteError(settingsPath, err instanceof Error ? err.message : String(err));
  }
}

function readSettingsJson(settingsPath: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(settingsPath, 'utf-8'));
  } catch (err) {
    throw new HarnessConfigError(settingsPath, err instanceof Error ? err.message : String(err));
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new HarnessConfigError(settingsPath, 'Expected a JSON object');
  }
  return parsed as Record<string, unknown>;
}

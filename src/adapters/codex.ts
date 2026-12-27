import { writeFileSync, mkdirSync, readFileSync, existsSync, rmSync, rmdirSync, readdirSync } from 'fs';
import { join } from 'path';
import inquirer from 'inquirer';
import * as TOML from 'smol-toml';
import { readTemplate } from '../utils/templates.js';
import type { CodexConfig, HarnessAdapter, FileEntry, Provider, HarnessSection } from '../types.js';
import { AGENT_NAMES, LEGACY_AGENT_NAME } from '../constants.js';
import { FileWriteError, HarnessConfigError } from '../utils/errors.js';
import { shortPath } from '../services/paths.js';
import { CodexConfigSchema } from '../utils/schemas.js';
import { codexThinking, defaultThinking } from '../utils/thinking.js';
import { promptForSimpleModels } from '../services/prompt.js';

const OPENAI_MODELS = [
  'gpt-6.3-astra',
  'gpt-6.2-astra',
  'gpt-6.2-sol',
  'gpt-6.1-sol',
  'gpt-6.1-terra',
  'gpt-6-astra',
  'gpt-6-sol',
  'gpt-6-luna',
] as const;

const DEFAULT_MODELS = {
  default_model: 'gpt-6.2-sol',
  sentinel: 'gpt-6-luna',
  oracle: 'gpt-6.3-astra',
  architect: 'gpt-6.3-astra',
  keymaker: 'gpt-6.2-sol',
} as const;

const WRITABLE_AGENTS: readonly string[] = ['keymaker'];

const MANAGED_CODEX_KEYS: Array<{ key: string; nested?: Record<string, string[]> }> = [
  { key: 'model' },
  { key: 'model_reasoning_effort' },
  { key: 'plan_mode_reasoning_effort' },
  { key: 'sandbox_mode' },
  { key: 'approval_policy' },
  {
    key: 'features',
    nested: { features: ['multi_agent'] },
  },
  {
    key: 'agents',
    nested: { agents: ['max_threads', 'max_depth'] },
  },
];

export const codexAdapter: HarnessAdapter = {
  name: 'codex',
  configSchema: CodexConfigSchema,
  defaultSection,
  modelsForProvider,
  promptSection,
  installAgents,
  mergeHarnessConfig,
  fileList,
  remove,
};

function defaultSection(): CodexConfig {
  return {
    provider: 'openai',
    default_model: DEFAULT_MODELS.default_model,
    build_thinking: defaultThinking(DEFAULT_MODELS.default_model, 'session', 'codex'),
    plan_thinking: defaultThinking(DEFAULT_MODELS.default_model, 'plan', 'codex'),
    agents: AGENT_NAMES.map(name => ({
      template: name,
      name,
      model: DEFAULT_MODELS[name],
      thinking: defaultThinking(DEFAULT_MODELS[name], name, 'codex'),
    })),
  };
}

function modelsForProvider(_provider?: Provider): readonly string[] {
  return [...OPENAI_MODELS];
}

async function promptSection(prompt: typeof inquirer, section: HarnessSection): Promise<HarnessSection> {
  return promptForSimpleModels(prompt, section as CodexConfig, modelsForProvider(), 'codex', defaultSection());
}

function installAgents(section: HarnessSection, basePath: string): void {
  const config = CodexConfigSchema.parse(section);
  const codexDir = join(basePath, '.codex');
  const agentsDir = join(codexDir, 'agents');

  try {
    mkdirSync(agentsDir, { recursive: true });
  } catch (err) {
    throw new FileWriteError(agentsDir, err instanceof Error ? err.message : String(err));
  }
  rmSync(join(agentsDir, `${LEGACY_AGENT_NAME}.toml`), { force: true });

  for (const agent of config.agents) {
    const template = readTemplate(agent.template);
    const content = {
      name: agent.name,
      description: template.description,
      model: agent.model,
      ...effortField('model_reasoning_effort', codexThinking(agent.thinking, 'medium')),
      sandbox_mode: WRITABLE_AGENTS.includes(agent.template) ? 'workspace-write' : 'read-only',
      developer_instructions: template.body,
    };

    const agentPath = join(agentsDir, `${agent.name}.toml`);
    writeFileSync(agentPath, TOML.stringify(content));
    console.log(`Created ${shortPath(agentPath)}`);
  }
}

function mergeHarnessConfig(section: HarnessSection, basePath: string): void {
  const config = CodexConfigSchema.parse(section);
  const codexDir = join(basePath, '.codex');
  const configPath = join(codexDir, 'config.toml');
  let existing: Record<string, unknown> = {};

  if (existsSync(configPath)) {
    try {
      existing = TOML.parse(readFileSync(configPath, 'utf-8')) as Record<string, unknown>;
    } catch (err) {
      throw new FileWriteError(configPath, err instanceof Error ? err.message : String(err));
    }
  }

  if (config.build_thinking === 'default') delete existing.model_reasoning_effort;
  if (config.plan_thinking === 'default') delete existing.plan_mode_reasoning_effort;
  const merged = {
    ...existing,
    model: config.default_model,
    ...effortField('model_reasoning_effort', codexThinking(config.build_thinking, 'medium')),
    // An unset plan_thinking leaves any existing plan_mode_reasoning_effort alone.
    ...effortField('plan_mode_reasoning_effort', codexThinking(config.plan_thinking)),
    sandbox_mode: 'danger-full-access',
    approval_policy: 'on-request',
    features: {
      ...(isObject(existing.features) ? existing.features : {}),
      multi_agent: true,
    },
    agents: {
      ...(isObject(existing.agents) ? existing.agents : {}),
      max_threads: 6,
      max_depth: 1,
    },
  };

  try {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(configPath, TOML.stringify(merged));
  } catch (err) {
    throw new FileWriteError(configPath, err instanceof Error ? err.message : String(err));
  }
  console.log(`Updated ${shortPath(configPath)}`);
}

function effortField(key: string, value: string | undefined): Record<string, string> {
  return value === undefined ? {} : { [key]: value };
}

function fileList(basePath: string): FileEntry[] {
  const files: FileEntry[] = [
    { path: join(basePath, '.codex', 'config.toml'), exists: existsSync(join(basePath, '.codex', 'config.toml')) },
  ];
  for (const name of AGENT_NAMES) {
    const path = join(basePath, '.codex', 'agents', `${name}.toml`);
    files.push({ path, exists: existsSync(path) });
  }
  return files;
}

function remove(section: HarnessSection, basePath: string): void {
  const config = section as CodexConfig;
  const codexDir = join(basePath, '.codex');
  const agentsDir = join(codexDir, 'agents');

  for (const agent of config.agents) {
    const file = join(agentsDir, `${agent.name}.toml`);
    if (existsSync(file)) {
      rmSync(file, { force: true });
    }
  }
  rmSync(join(agentsDir, `${LEGACY_AGENT_NAME}.toml`), { force: true });

  removeDirIfEmpty(agentsDir);
  cleanCodexConfig(codexDir);
  removeEmptyCodexDir(codexDir);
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

function cleanCodexConfig(codexDir: string): void {
  const configPath = join(codexDir, 'config.toml');
  if (!existsSync(configPath)) {
    return;
  }

  const content = parseCodexConfig(configPath);
  removeManagedKeys(content);
  writeOrDeleteCodexConfig(configPath, content);
}

function parseCodexConfig(configPath: string): Record<string, unknown> {
  try {
    return TOML.parse(readFileSync(configPath, 'utf-8')) as Record<string, unknown>;
  } catch (err) {
    throw new HarnessConfigError(configPath, err instanceof Error ? err.message : String(err));
  }
}

function removeManagedKeys(content: Record<string, unknown>): void {
  for (const { key, nested } of MANAGED_CODEX_KEYS) {
    if (nested) {
      for (const [table, subKeys] of Object.entries(nested)) {
        const tableValue = content[table];
        if (isObject(tableValue)) {
          for (const subKey of subKeys) {
            delete tableValue[subKey];
          }
          if (Object.keys(tableValue).length === 0) {
            delete content[table];
          }
        }
      }
    } else {
      delete content[key];
    }
  }
}

function writeOrDeleteCodexConfig(configPath: string, content: Record<string, unknown>): void {
  try {
    if (Object.keys(content).length === 0) {
      rmSync(configPath, { force: true });
    } else {
      writeFileSync(configPath, TOML.stringify(content));
    }
  } catch (err) {
    throw new FileWriteError(configPath, err instanceof Error ? err.message : String(err));
  }
}

function removeEmptyCodexDir(codexDir: string): void {
  if (!existsSync(codexDir)) {
    return;
  }
  try {
    const entries = readdirSync(codexDir);
    if (entries.length === 0) {
      rmSync(codexDir, { recursive: true, force: true });
    }
  } catch (err) {
    throw new FileWriteError(codexDir, err instanceof Error ? err.message : String(err));
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

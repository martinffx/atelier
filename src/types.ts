import type { z } from 'zod';
import type inquirer from 'inquirer';
import { AGENT_NAMES, Harness } from './constants.js';
import { SimpleConfigSchema, ClaudeConfigSchema, CodexConfigSchema, OpenCodeConfigSchema, AntigravityConfigSchema, MisoConfigSchema } from './utils/schemas.js';

export type Harness = typeof Harness[number];
export type AgentName = typeof AGENT_NAMES[number];

export type Provider = 'anthropic' | 'opencode-zen' | 'opencode-go' | 'amazon-bedrock' | 'openai' | 'openrouter' | 'google';
export type OpenCodeProvider = 'opencode-zen' | 'opencode-go' | 'amazon-bedrock' | 'openai' | 'openrouter' | 'google';

export interface ProviderChoice {
  name: string;
  value: Provider;
}

export type AgentConfig = z.infer<typeof SimpleConfigSchema>['agents'][number];
export type SimpleConfig = z.infer<typeof SimpleConfigSchema>;

// Claude extends the simple config shape with its optional built-in opt-outs; Codex adds plan_thinking.
export type ClaudeConfig = z.infer<typeof ClaudeConfigSchema>;
export type CodexConfig = z.infer<typeof CodexConfigSchema>;

export type OpenCodeConfig = z.infer<typeof OpenCodeConfigSchema>;
export type AntigravityConfig = z.infer<typeof AntigravityConfigSchema>;

export type MisoConfig = z.infer<typeof MisoConfigSchema>;

export type HarnessSection = SimpleConfig | ClaudeConfig | CodexConfig | OpenCodeConfig | AntigravityConfig | MisoConfig;

export type AtelierConfig = {
  version: string;
  skills_source: string;
  skills_path: string;
} & Partial<Record<Harness, HarnessSection>>;

export type SharedConfig = Pick<AtelierConfig, 'version' | 'skills_source' | 'skills_path'>;

export interface FileEntry {
  path: string;
  exists: boolean;
  action?: 'delete';
}

export interface HarnessAdapter {
  name: Harness;
  providerChoices?: ProviderChoice[];
  configSchema: z.ZodSchema;
  defaultSection(provider?: Provider): HarnessSection;
  modelsForProvider(provider?: Provider): readonly string[];
  promptSection(prompt: typeof inquirer, section: HarnessSection): Promise<HarnessSection>;
  installAgents(section: HarnessSection, basePath: string, sharedConfig?: SharedConfig): void;
  mergeHarnessConfig(section: HarnessSection, basePath: string): void;
  fileList(basePath: string, sharedConfig?: SharedConfig): FileEntry[];
  remove(section: HarnessSection, basePath: string): void;
}

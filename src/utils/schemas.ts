import { z } from 'zod';
import { AGENT_NAMES } from '../constants.js';
import { THINKING_LEVELS, thinkingChoices, } from './thinking.js';
import type { Harness } from '../types.js';

export const ThinkingSchema = z.enum(THINKING_LEVELS);

const AgentSchema = z.object({
  template: z.enum(AGENT_NAMES),
  name: z.enum(AGENT_NAMES),
  model: z.string().min(1),
  thinking: ThinkingSchema.optional(),
});

export const SimpleConfigSchema = z.object({
  provider: z.string().optional(),
  default_model: z.string().min(1),
  build_thinking: ThinkingSchema.optional(),
  agents: z.array(AgentSchema).min(1),
});

export const OPENCODE_PROVIDERS = ['opencode-zen', 'opencode-go', 'amazon-bedrock', 'openai', 'openrouter', 'google', 'claude-agent'] as const;

export const OpenCodeConfigSchema = z.object({
  provider: z.enum(OPENCODE_PROVIDERS),
  default_model: z.string().min(1),
  build_thinking: ThinkingSchema.optional(),
  plan_thinking: ThinkingSchema.optional(),
  agents: z.array(AgentSchema).min(1),
  warming: z.boolean().optional(),
}).superRefine((config, ctx) => checkThinking('opencode', config, ctx));

export const CLAUDE_OPTIONAL_BUILTINS = ['cron', 'chrome', 'remote-trigger'] as const;

export const ClaudeConfigSchema = SimpleConfigSchema.extend({
  disabled_builtins: z.array(z.enum(CLAUDE_OPTIONAL_BUILTINS)).optional(),
}).superRefine((config, ctx) => checkThinking('claude', config, ctx));
export const CodexConfigSchema = SimpleConfigSchema.extend({
  plan_thinking: ThinkingSchema.optional(),
}).superRefine((config, ctx) => checkThinking('codex', config, ctx));

export const MISO_PROVIDERS = ['openrouter', 'openai', 'claude-agent', 'opencode-zen', 'opencode-go'] as const;

export const MisoConfigSchema = z.object({
  provider: z.enum(MISO_PROVIDERS),
  default_model: z.string().min(1),
  build_thinking: ThinkingSchema.optional(),
  agents: z.array(AgentSchema).min(1),
}).superRefine((config, ctx) => checkThinking('miso', config, ctx));

export const ANTIGRAVITY_AGENT_MODELS = ['inherit', 'flash_lite', 'flash', 'pro'] as const;

const AntigravityAgentSchema = z.object({
  template: z.enum(AGENT_NAMES),
  name: z.enum(AGENT_NAMES),
  model: z.enum(ANTIGRAVITY_AGENT_MODELS),
});

export const AntigravityConfigSchema = z.object({
  provider: z.string().optional(),
  default_model: z.string().min(1),
  build_thinking: ThinkingSchema.optional(),
  agents: z.array(AntigravityAgentSchema).min(1),
}).superRefine((config, ctx) => checkThinking('antigravity', config, ctx));

function checkThinking(harness: Harness, config: { default_model: string; build_thinking?: z.infer<typeof ThinkingSchema>; plan_thinking?: z.infer<typeof ThinkingSchema>; agents: z.infer<typeof AgentSchema>[] }, ctx: z.RefinementCtx): void {
  const check = (model: string, thinking: z.infer<typeof ThinkingSchema> | undefined, path: (string | number)[], session = false) => {
    if (thinking !== undefined && !thinkingChoices(harness, model, session).includes(thinking)) {
      ctx.addIssue({ code: 'custom', path, message: `${model} does not support ${thinking} thinking` });
    }
  };
  check(config.default_model, config.build_thinking, ['build_thinking'], true);
  check(config.default_model, config.plan_thinking, ['plan_thinking']);
  config.agents.forEach((agent, i) => check(agent.model, agent.thinking, ['agents', i, 'thinking']));
}

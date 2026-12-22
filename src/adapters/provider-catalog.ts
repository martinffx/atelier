// Model lists and per-role defaults for the providers shared by the OpenCode and Miso adapters.

export const OPENAI_MODELS: readonly string[] = ['gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-sol', 'gpt-6.1-terra', 'gpt-6-astra', 'gpt-6-sol', 'gpt-6-luna'].map(id => `openai/${id}`);

export const OPENROUTER_MODELS: readonly string[] = [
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
].map(id => `openrouter/${id}`);

export const OPENAI_DEFAULTS = {
  sentinel: 'openai/gpt-6.1-terra', oracle: 'openai/gpt-6.3-astra', architect: 'openai/gpt-6.2-sol',
  keymaker: 'openai/gpt-6.2-sol',
  default: 'openai/gpt-6.2-sol',
} as const;

export const OPENROUTER_DEFAULTS = {
  sentinel: 'openrouter/deepseek/deepseek-v4.1-flash-1214', oracle: 'openrouter/google/gemini-4-neon', architect: 'openrouter/google/gemini-4-hydrogen',
  keymaker: 'openrouter/deepseek/deepseek-v4.1-flash-1214',
  default: 'openrouter/google/gemini-4-neon',
} as const;

// Claude Code aliases both harnesses pass through to Claude Code.
export const CLAUDE_AGENT_MODELS: readonly string[] = ['haiku', 'sonnet', 'opus', 'fable'].map(id => `claude-agent/${id}`);

export const CLAUDE_AGENT_DEFAULTS = {
  sentinel: 'claude-agent/haiku', oracle: 'claude-agent/opus', architect: 'claude-agent/sonnet',
  keymaker: 'claude-agent/sonnet',
  default: 'claude-agent/opus',
} as const;

export const OPENCODE_GO_DEFAULTS = {
  sentinel: 'opencode-go/deepseek-v4.1-flash', oracle: 'opencode-go/mimo-v2.6-pro', architect: 'opencode-go/glm-5.3',
  keymaker: 'opencode-go/deepseek-v4.1-flash',
  default: 'opencode-go/kimi-k3.1-pro',
} as const;

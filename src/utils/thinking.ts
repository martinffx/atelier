import type { Harness } from '../types.js';
import { AGENT_NAMES } from '../constants.js';
import { InvalidConfigError } from './errors.js';

export const THINKING_LEVELS = ['default', 'off', 'on', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type Thinking = typeof THINKING_LEVELS[number];

// Miso accepts only these reasoning_effort values; `default` omits the key.
const MISO_LEVELS: readonly Thinking[] = ['default', 'low', 'medium', 'high'];

// Unknown/custom models remain usable without guessing their capabilities.
export function thinkingChoices(harness: Harness, model: string, session = false): Thinking[] {
  // Miso shares OpenCode's model rows, narrowed to the levels Miso accepts.
  if (harness === 'miso') {
    // Miso sends no effort over Chat Completions, which its OpenCode Zen and Go profiles use.
    if (/^opencode(-go)?\//.test(model)) return ['default'];
    return modelThinkingChoices('opencode', model, session).filter(level => MISO_LEVELS.includes(level));
  }
  return modelThinkingChoices(harness, model, session);
}

function modelThinkingChoices(harness: Harness, model: string, session: boolean): Thinking[] {
  if (harness === 'antigravity') {
    if (model === 'gemini-4-neon' || model === 'gemini-4-hydrogen') return ['default', 'low', 'medium', 'high', 'xhigh'];
    if (model === 'gemini-4-carbon') return ['default', 'low', 'medium', 'high'];
    return ['default'];
  }
  const id = modelId(model);
  if (/gpt-6(\.[123])?-(astra|sol|luna|terra)$/.test(id)) {
    // Astra and GPT 6.1/6.2 Sol reason on every request, so they cannot be switched off.
    return ['default', ...(/astra$|6\.[12]-sol$/.test(id) ? [] : ['off'] as const), 'low', 'medium', 'high', 'xhigh', 'max'];
  }
  if (/^(opus|opusplan|sonnet|haiku|fable|best)$/.test(id) || /claude-(opus-5[-.][56]|fable-5[-.][12]|sonnet-5[-.][56]|haiku-5[-.]5)$/.test(id)) {
    return ['default', 'low', 'medium', 'high', 'xhigh', ...(harness === 'claude' && session ? [] : ['max'] as const)];
  }
  if (harness === 'opencode') {
    if (/^(glm-5\.[34](-flash)?|kimi-k3(\.1-pro)?|deepseek-v4(\.1-flash(-1017|-1214)?|-pro))$/.test(id)) return ['default', 'low', 'high', 'max'];
    if (/^(mimo-v2\.6-(pro|flash)(-free)?|minimax-m3(-free)?)$/.test(id)) return ['default', 'off', 'on'];
    if (/^(minimax-m(3\.1-flash|4)|step-5)$/.test(id)) return ['default', 'low', 'medium', 'high', 'xhigh', 'max'];
    if (/^(gemini-4-(argon|carbon)(-contributor)?|gemini-3\.[5-8]-flash(-lite)?)$/.test(id)) return ['default', 'low', 'medium', 'high'];
    if (/^gemini-(4-(neon|hydrogen)|helium)$/.test(id)) return ['default', 'low', 'medium', 'high', 'xhigh'];
    if (id === 'grok-4.7') return ['default', 'low', 'medium', 'high', 'xhigh'];
    if (/^mistral-large-4(-0)?$/.test(id)) return ['default', 'off', 'high'];
    if (id === 'inkling-2-small') return ['default', 'low', 'medium', 'high', 'max'];
    if (/^inkling(-2)?(-small)?(-free)?$/.test(id)) return ['default', 'off', 'low', 'medium', 'high', 'max'];
    if (/^muse-(spark-1\.3(-contributor)?|wonder(-1\.0)?)$/.test(id)) return ['default', 'low', 'medium', 'high', 'xhigh', 'max'];
    if (id === 'muse-spark-open') return ['default', 'low', 'medium', 'high', 'xhigh'];
    if (/^nemotron-3\.5-super-vl(-free)?$/.test(id)) return ['default', 'off', 'low', 'medium', 'high', 'xhigh'];
    if (id === 'qwen4-max') return ['default', 'off', 'low', 'high', 'xhigh'];
    if (id === 'qwen3.8-max') return ['default', 'off', 'low', 'medium', 'xhigh'];
    if (/^qwen3\.8-max-(0902|prime)$/.test(id)) return ['default', 'low', 'medium', 'high', 'xhigh'];
    if (id === 'hy4') return ['default', 'off', 'high'];
    if (id === 'step-5-preview') return ['default', 'low', 'medium', 'high'];
    if (/^ling-3\.[12]-flash$/.test(id)) return ['default', 'off', 'on'];
    if (/^beam-(free|1\.0-501b-a23b)$/.test(id)) return ['default', 'low', 'medium', 'high', 'xhigh', 'max'];
  }
  return ['default'];
}

type Role = 'session' | typeof AGENT_NAMES[number];
export type Slot = Role | 'plan';
const ROLES: readonly Role[] = ['session', ...AGENT_NAMES];

// Families whose provider default is max; shared by their rows below and avoidsProviderDefault.
const KIMI = /^kimi-k3(\.1-pro)?$/;
const BEAM = /^beam-(free|1\.0-501b-a23b)$/;

// Recommended levels per family, in role order: session, sentinel, oracle, architect, keymaker.
// Where a cell has two levels, the first is the preselected default and the second the alternate.
const RECOMMENDED: Array<[RegExp, Thinking[][]]> = [
  [KIMI, [['low'], ['low'], ['high'], ['high'], ['low', 'high']]],
  [/^gemini-(helium|4-(argon|carbon|neon|hydrogen)(-contributor)?|\d(\.\d)?-flash(-lite)?)$/, [['medium'], ['low'], ['high'], ['high'], ['high', 'medium']]],
  [/^deepseek-v4(\.1-flash(-1017|-1214)?|-pro)$/, [['high'], ['low'], ['high'], ['high'], ['high']]],
  [/^gpt-6(\.[123])?-sol$/, [['medium'], ['low'], ['xhigh', 'high'], ['high'], ['medium']]],
  [/^gpt-6(\.[123])?-(terra|luna)$/, [['medium'], ['low'], ['high'], ['high'], ['medium']]],
  [/^gpt-6(\.[123])?-astra$/, [['high'], ['low'], ['xhigh'], ['high'], ['medium']]],
  [/^(opus|opusplan|fable|best)$|(^|\.)claude-(opus|fable)-/, [['medium'], ['low'], ['xhigh'], ['high'], ['medium']]],
  [/^(sonnet|haiku)$|(^|\.)claude-(sonnet|haiku)-/, [['medium'], ['low', 'default'], ['high'], ['high'], ['default']]],
  [/^glm-5\.[34](-flash)?$/, [['high'], ['low'], ['high'], ['high'], ['high']]],
  [/^muse-(wonder(-1\.0)?|spark-1\.3(-contributor)?)$/, [['medium'], ['low'], ['xhigh', 'high'], ['high'], ['high', 'medium']]],
  [/^grok-4\.7$/, [['medium'], ['low'], ['high'], ['high'], ['medium']]],
  [/^inkling(-2)?-small(-free)?$/, [['medium'], ['low'], ['high'], ['high'], ['high']]],
  [/^mimo-v2\.6-(pro|flash)(-free)?$/, [['on'], ['off'], ['on'], ['on'], ['on']]],
  [/^minimax-m(3\.1-flash|4)$/, [['medium'], ['low'], ['high'], ['high'], ['high']]],
  [/^mistral-large-4(-0)?$/, [['high'], ['off'], ['high'], ['high'], ['high']]],
  [/^nemotron-3\.5-super-vl(-free)?$/, [['medium'], ['low'], ['high'], ['high'], ['high']]],
  [/^qwen4-max$/, [['high'], ['low'], ['xhigh'], ['high', 'xhigh'], ['high']]],
  [/^qwen3\.8-max(-0902|-prime)?$/, [['medium'], ['low'], ['xhigh'], ['high', 'xhigh'], ['medium']]],
  [/^hy4$/, [['high'], ['off'], ['high'], ['high'], ['high']]],
  [/^step-5(-preview)?$/, [['medium'], ['low'], ['high'], ['high'], ['high', 'medium']]],
  [/^ling-3\.[12]-flash$/, [['on'], ['off'], ['on'], ['on'], ['on']]],
  [BEAM, [['low'], ['low'], ['high'], ['high'], ['low', 'high']]],
];

const modelId = (model: string): string => model.split('/').at(-1)!.toLowerCase();

// Levels recommended for a model in a slot; the first is the default. Empty when the model has no recommendation.
// Plan is design work, so it follows the architect column.
export function recommendedThinking(model: string, slot: Slot): Thinking[] {
  const index = ROLES.indexOf(slot === 'plan' ? 'architect' : slot);
  const id = modelId(model);
  return RECOMMENDED.find(([pattern]) => pattern.test(id))?.[1][index] ?? [];
}

// Codex tunes its default assignments independently. Miso clamps xhigh/max to high and off/on to default.
export function recommendedThinkingFor(harness: Harness, model: string, slot: Slot): Thinking[] {
  if (harness === 'codex') {
    if (model === 'gpt-6.2-sol' && slot === 'plan') return ['xhigh'];
    if (model === 'gpt-6-luna' && slot === 'sentinel') return ['medium'];
    if (model === 'gpt-6.3-astra' && slot === 'oracle') return ['high'];
    if (model === 'gpt-6.3-astra' && slot === 'architect') return ['medium'];
  }
  const levels = recommendedThinking(model, slot);
  if (harness !== 'miso') return levels;
  const clamp = (level: Thinking): Thinking => level === 'xhigh' || level === 'max' ? 'high' : level === 'off' || level === 'on' ? 'default' : level;
  const choices = thinkingChoices('miso', model);
  return [...new Set(levels.map(clamp))].filter(level => choices.includes(level));
}

// Thinking preselected for a fixed default section (not filtered by harness support). The model-switch path is prompt.ts, which filters by harness.
export function defaultThinking(model: string, slot: Slot, harness?: Harness): Thinking {
  return (harness ? recommendedThinkingFor(harness, model, slot) : recommendedThinking(model, slot))[0] ?? 'default';
}

// Kimi's and Beam's provider default is max, so a saved `default` there is replaced rather than kept.
export function avoidsProviderDefault(model: string): boolean {
  const id = modelId(model);
  return KIMI.test(id) || BEAM.test(id);
}

export function assertThinking(harness: Harness, model: string, thinking?: Thinking, session = false): void {
  if (thinking !== undefined && !thinkingChoices(harness, model, session).includes(thinking)) {
    throw new InvalidConfigError(`${model} does not support ${thinking} thinking in ${harness}${session ? ' sessions' : ''}`);
  }
}

export function codexThinking(thinking: Thinking | undefined, legacy?: string): string | undefined {
  if (thinking === undefined) return legacy;
  if (thinking === 'default') return undefined;
  return thinking === 'off' ? 'none' : thinking;
}

export function claudeModel(model: string): string {
  return ({ opus: 'claude-opus-5-6', fable: 'claude-fable-5-2', best: 'claude-opus-5-6', sonnet: 'claude-sonnet-5-6', haiku: 'claude-haiku-5-5' } as Record<string, string>)[model] ?? model;
}

// The id earlier Atelier versions wrote session effort under for an alias; undefined when it has not moved.
export function previousClaudeModel(model: string): string | undefined {
  return ({ opus: 'claude-opus-5-5', fable: 'claude-fable-5-1', best: 'claude-fable-5-1', sonnet: 'claude-sonnet-5-5' } as Record<string, string>)[model];
}

export const OPENCODE_THINKING_KEYS = ['reasoningEffort', 'thinking', 'effort', 'reasoningConfig', 'reasoning', 'thinkingConfig'] as const;

export function openCodeThinkingOptions(model: string, thinking?: Thinking): Record<string, unknown> {
  assertThinking('opencode', model, thinking);
  if (!thinking || thinking === 'default') return {};
  // Claude Agent effort is a selector variant, not request options; check before the generic claude- fallback.
  if (model.startsWith('claude-agent/')) return {};
  if (model.startsWith('amazon-bedrock/')) {
    return { reasoningConfig: { type: 'adaptive', maxReasoningEffort: thinking, display: 'summarized' } };
  }
  if (model.startsWith('openrouter/')) {
    if (thinking === 'on' || thinking === 'off') return { reasoning: { enabled: thinking === 'on' } };
    return { reasoning: { effort: thinking } };
  }
  if (model.startsWith('google/')) return { thinkingConfig: { thinkingLevel: thinking } };
  if (model.includes('claude-')) return { effort: thinking };
  if (thinking === 'on' || thinking === 'off') {
    if (/gpt-6|mistral-large|inkling|nemotron|hy4/.test(model)) return { reasoningEffort: 'none' };
    return { thinking: { type: thinking === 'off' ? 'disabled' : model.includes('minimax') ? 'adaptive' : 'enabled' } };
  }
  return { reasoningEffort: thinking };
}

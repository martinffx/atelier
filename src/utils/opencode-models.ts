import type { Thinking } from './thinking.js';

// OpenCode model IDs are "provider/model"; the first segment owns the model.
export function openCodeModelProvider(model: string): string {
  return model.split('/')[0];
}

// review-decision: openCodeModels is exported despite having no external production callers — the approved module contract includes selected-model enumeration and its ordering tests. Reconsider if that contract changes and equivalent interface-level coverage replaces the direct tests.
export function openCodeModels(config: { default_model: string; agents?: readonly { model: string }[] }): string[] {
  return [config.default_model, ...(config.agents ?? []).map(a => a.model)];
}

export function openCodeUsesProvider(config: { default_model: string; agents?: readonly { model: string }[] }, provider: string): boolean {
  return openCodeModels(config).some(model => openCodeModelProvider(model) === provider);
}

// Claude Agent carries effort as a selector variant; other providers use request options.
export function openCodeModelSelector(model: string, thinking?: Thinking): string {
  if (openCodeModelProvider(model) !== 'claude-agent' || thinking === undefined || thinking === 'default') return model;
  return `${model}#${thinking}`;
}

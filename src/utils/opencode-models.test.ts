import { describe, test, expect } from 'bun:test';
import { openCodeModelProvider, openCodeModels, openCodeUsesProvider, openCodeModelSelector } from './opencode-models.js';

describe('openCodeModelProvider', () => {
  test('extracts the first segment of a nested model ID', () => {
    expect(openCodeModelProvider('openrouter/anthropic/claude-opus-5.5')).toBe('openrouter');
  });

  test('extracts the provider of a simple model ID', () => {
    expect(openCodeModelProvider('claude-agent/opus')).toBe('claude-agent');
  });

  test('returns the whole string when there is no slash', () => {
    expect(openCodeModelProvider('opus')).toBe('opus');
  });
});

describe('openCodeModels', () => {
  test('lists the session model then agent models in order', () => {
    const models = openCodeModels({
      default_model: 'claude-agent/opus',
      agents: [{ model: 'opencode-go/deepseek-v4.1-flash' }, { model: 'claude-agent/sonnet' }],
    });
    expect(models).toEqual(['claude-agent/opus', 'opencode-go/deepseek-v4.1-flash', 'claude-agent/sonnet']);
  });

  test('lists only the session model when there are no agents', () => {
    expect(openCodeModels({ default_model: 'claude-agent/opus' })).toEqual(['claude-agent/opus']);
  });
});

describe('openCodeUsesProvider', () => {
  const config = {
    default_model: 'claude-agent/opus',
    agents: [{ model: 'opencode-go/deepseek-v4.1-flash' }, { model: 'amazon-bedrock/anthropic.claude-opus-5-5' }],
  };

  test('detects the session model provider', () => {
    expect(openCodeUsesProvider(config, 'claude-agent')).toBe(true);
  });

  test('detects an agent model provider', () => {
    expect(openCodeUsesProvider(config, 'opencode-go')).toBe(true);
    expect(openCodeUsesProvider(config, 'amazon-bedrock')).toBe(true);
  });

  test('rejects providers no slot uses', () => {
    expect(openCodeUsesProvider(config, 'openrouter')).toBe(false);
    expect(openCodeUsesProvider({ default_model: 'claude-agent/opus' }, 'openai')).toBe(false);
  });
});

describe('openCodeModelSelector', () => {
  test('appends the thinking level as a variant for claude-agent models', () => {
    expect(openCodeModelSelector('claude-agent/opus', 'high')).toBe('claude-agent/opus#high');
  });

  test('leaves the base ID for default or undefined thinking', () => {
    expect(openCodeModelSelector('claude-agent/opus', 'default')).toBe('claude-agent/opus');
    expect(openCodeModelSelector('claude-agent/opus')).toBe('claude-agent/opus');
  });

  test('leaves non-claude-agent models unchanged', () => {
    expect(openCodeModelSelector('opencode/claude-opus-5-5', 'high')).toBe('opencode/claude-opus-5-5');
    expect(openCodeModelSelector('openrouter/anthropic/claude-opus-5.5', 'high')).toBe('openrouter/anthropic/claude-opus-5.5');
  });
});

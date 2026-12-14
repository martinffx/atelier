import { describe, it, expect } from 'bun:test';
import { homedir } from 'os';
import { join } from 'path';
import { shortPath, getGlobalOpencodeDir, resolveBasePath } from './paths.js';

describe('paths', () => {
  it('shortPath replaces home with ~', () => {
    expect(shortPath(homedir())).toBe('~');
    expect(shortPath(join(homedir(), '.claude'))).toBe('~/.claude');
  });

  it('shortPath leaves other paths unchanged', () => {
    expect(shortPath('/tmp/foo')).toBe('/tmp/foo');
  });

  it('getGlobalOpencodeDir returns ~/.config/opencode', () => {
    expect(getGlobalOpencodeDir()).toBe(join(homedir(), '.config', 'opencode'));
  });

  it('resolveBasePath uses homedir for claude, codex, and antigravity', () => {
    expect(resolveBasePath('claude')).toBe(homedir());
    expect(resolveBasePath('codex')).toBe(homedir());
    expect(resolveBasePath('antigravity')).toBe(homedir());
  });

  it('resolveBasePath uses XDG_CONFIG_HOME/miso, else ~/.config/miso, for miso', () => {
    const saved = process.env.XDG_CONFIG_HOME;
    try {
      delete process.env.XDG_CONFIG_HOME;
      expect(resolveBasePath('miso')).toBe(join(homedir(), '.config', 'miso'));
      process.env.XDG_CONFIG_HOME = '/tmp/xdg';
      expect(resolveBasePath('miso')).toBe('/tmp/xdg/miso');
    } finally {
      if (saved === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = saved;
    }
  });

  it('resolveBasePath uses global opencode dir for opencode', () => {
    expect(resolveBasePath('opencode')).toBe(getGlobalOpencodeDir());
  });
});

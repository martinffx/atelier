import { homedir } from 'os';
import { isAbsolute, join, resolve } from 'path';
import type { Harness } from '../types.js';

export function shortPath(p: string): string {
  const home = homedir();
  if (p === home || p.startsWith(home + '/')) {
    return '~' + p.slice(home.length);
  }
  return p;
}

export function getGlobalOpencodeDir(): string {
  return join(homedir(), '.config', 'opencode');
}

// Miso reads miso.toml and agents/ from $XDG_CONFIG_HOME/miso, else ~/.config/miso.
export function getGlobalMisoDir(): string {
  const xdg = process.env.XDG_CONFIG_HOME;
  return join(xdg && isAbsolute(xdg) ? xdg : join(homedir(), '.config'), 'miso');
}

export function resolveSkillsPath(skillsPath: string): string {
  if (skillsPath === '~') {
    return homedir();
  }
  if (skillsPath.startsWith('~/')) {
    return join(homedir(), skillsPath.slice(2));
  }
  return isAbsolute(skillsPath) ? skillsPath : resolve(skillsPath);
}

export function resolveBasePath(harness: Harness): string {
  if (harness === 'opencode') return getGlobalOpencodeDir();
  if (harness === 'miso') return getGlobalMisoDir();
  return homedir();
}

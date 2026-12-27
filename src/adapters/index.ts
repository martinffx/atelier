import { registerAdapter } from '../registry.js';
import { claudeAdapter } from './claude.js';
import { opencodeAdapter } from './opencode.js';
import { codexAdapter } from './codex.js';
import { antigravityAdapter } from './antigravity.js';
import { misoAdapter } from './miso.js';

registerAdapter(claudeAdapter);
registerAdapter(opencodeAdapter);
registerAdapter(codexAdapter);
registerAdapter(antigravityAdapter);
registerAdapter(misoAdapter);

export { claudeAdapter, opencodeAdapter, codexAdapter, antigravityAdapter, misoAdapter };

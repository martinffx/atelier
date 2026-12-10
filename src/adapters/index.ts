import { registerAdapter } from '../registry.js';
import { claudeAdapter } from './claude.js';
import { opencodeAdapter } from './opencode.js';
import { codexAdapter } from './codex.js';
import { agyAdapter } from './agy.js';

registerAdapter(claudeAdapter);
registerAdapter(opencodeAdapter);
registerAdapter(codexAdapter);
registerAdapter(agyAdapter);

export { claudeAdapter, opencodeAdapter, codexAdapter, agyAdapter };

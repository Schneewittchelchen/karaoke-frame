// Pfade und Umgebung, gleich fuer macOS, Windows und Linux.
import { existsSync } from 'node:fs';
import path from 'node:path';

// npm startet immer im Projektordner; import.meta.url waere im gebauten Server falsch
export const ROOT = process.cwd();
const win = process.platform === 'win32';
export const tool = (env, name) => path.join(ROOT, env, win ? 'Scripts' : 'bin', win ? `${name}.exe` : name);
export const hasEnv = env => existsSync(tool(env, 'python'));
export const modelEnv = {
  TORCH_HOME: path.join(ROOT, 'models'), HF_HOME: path.join(ROOT, 'models', 'hf'),
  PYTHONUTF8: '1', PYTHONWARNINGS: 'ignore',
};

// Startet ein Python-Skript in der Projektumgebung, z. B. fuer die Tests.
import { spawnSync } from 'node:child_process';
import { modelEnv, ROOT, tool } from './env.mjs';

process.exit(spawnSync(tool('.venv', 'python'), process.argv.slice(2), { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...modelEnv } }).status ?? 1);

// Einmalige Einrichtung: Python-Umgebungen und Audio-Modelle, alles im Projektordner.
// Aufruf: npm run setup   (mit "-- --no-models" ohne Modelle, z. B. fuer automatische Tests)
import { spawnSync } from 'node:child_process';
import { hasEnv, modelEnv, ROOT, tool } from './env.mjs';

const fail = text => { console.error(`\n${text}`); process.exit(1); };
const works = (cmd, args) => spawnSync(cmd, args, { stdio: 'ignore' }).status === 0;
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...modelEnv } });
  if (r.status !== 0) fail(`Setup stopped at: ${[cmd, ...args].join(' ').slice(0, 200)}\n${r.error?.message || 'See the message above. You can run "npm run setup" again.'}`);
};

if (parseInt(process.versions.node) < 22) fail(`Karaoke Frame needs Node 22 or newer (found ${process.version}).`);
if (!works('ffmpeg', ['-version'])) fail('ffmpeg is missing. Install it as described in the README, then open a new terminal.');
const python = ['python3', 'python', 'py'].find(p => works(p, ['-c', 'import sys, venv; sys.exit(sys.version_info < (3, 9))']));
if (!python) fail('Python 3 is missing. Install it as described in the README, then open a new terminal.');

if (!hasEnv('.uvenv')) run(python, ['-m', 'venv', '.uvenv']);
run(tool('.uvenv', 'python'), ['-m', 'pip', '-q', 'install', 'uv==0.14.0']);
const uv = tool('.uvenv', 'uv');
// Auf dem Mac ist die Grafikeinheit immer dabei, sonst sucht uv die passende Torch-Version (NVIDIA oder CPU)
const torch = process.platform === 'darwin' ? [] : ['--torch-backend=auto'];
for (const [env, packages] of [['.venv', ['-r', 'audio/requirements.txt']], ['.sepvenv', ['audio-separator[cpu]==0.49.2']]]) {
  if (!hasEnv(env)) run(uv, ['venv', '--python', '3.12', env]);
  run(uv, ['pip', 'install', '--python', tool(env, 'python'), ...torch, ...packages]);
}
if (!process.argv.includes('--no-models')) {
  console.log('\nDownloading the audio models (about 5 GB). This takes a while.');
  run(tool('.sepvenv', 'audio-separator'), ['--download_model_only', '--model_file_dir', 'models/separator', '-m', 'vocals_mel_band_roformer.ckpt']);
  run(tool('.venv', 'python'), ['audio/download.py']);
}
console.log('\nDone. Start Karaoke Frame with: npm start');

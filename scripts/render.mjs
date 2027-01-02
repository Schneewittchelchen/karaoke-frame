// Aufruf: render.mjs <projektordner> [von bis datei]  (mit von/bis: nur ein Teilstueck)
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync, rmSync, renameSync, mkdtempSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { createRenderer } from '../shared/renderer.mjs';
import { introOf } from '../shared/timing.mjs';

const W = 1920, H = 1080, FPS = 30;
const [dir, from, to, file] = process.argv.slice(2);
const p = JSON.parse(readFileSync(path.join(dir, 'project.json'), 'utf8'));
const intro = introOf(p), total = Math.ceil((p.duration + intro) * FPS);
const say = o => process.stdout.write(JSON.stringify(o) + '\n');
const children = new Set();
const stop = () => { for (const c of children) c.kill('SIGKILL'); };
process.on('SIGTERM', () => { stop(); process.exit(143); });

function run(cmd, args, opts) {
  const c = spawn(cmd, args, opts);
  children.add(c);
  c.done = new Promise((ok, no) => {
    c.on('error', no);
    c.on('close', code => { children.delete(c); code ? no(new Error(`${path.basename(cmd)} endete mit Code ${code}`)) : ok(); });
  });
  return c;
}

async function segment() {
  const enc = process.platform === 'darwin'
    ? ['-c:v', 'h264_videotoolbox', '-b:v', '10M', '-allow_sw', '1'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18'];
  const ff = run('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    ...enc, '-g', '60', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'ignore', 'inherit'] });
  ff.stdin.on('error', () => {});
  ff.done.catch(() => process.exit(1));
  const canvas = createCanvas(W, H), ctx = canvas.getContext('2d'), draw = createRenderer(createCanvas);
  for (let f = +from; f < +to; f++) {
    draw(ctx, W, H, f / FPS - intro, p);
    if (!ff.stdin.write(Buffer.from(canvas.data()))) await once(ff.stdin, 'drain');
    if ((f - from) % 15 === 14) say({ frames: 15 });
  }
  ff.stdin.end();
  await ff.done;
}

async function main() {
  const tmp = mkdtempSync(path.join(dir, 'render-'));
  process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
  try {
    const n = total < 300 ? 1 : 3;
    let done = 0;
    const files = [];
    await Promise.all(Array.from({ length: n }, (_, i) => {
      const out = path.join(tmp, `${i}.mp4`);
      files.push(out);
      const c = run(process.execPath, [fileURLToPath(import.meta.url), dir, Math.floor(total * i / n), Math.floor(total * (i + 1) / n), out],
        { stdio: ['ignore', 'pipe', 'inherit'] });
      c.stdout.on('data', b => {
        done += 15 * (String(b).match(/frames/g) || []).length;
        say({ step: 'render', pct: Math.min(0.97, done / total) });
      });
      return c.done;
    }));
    writeFileSync(path.join(tmp, 'list.txt'), files.map(f => `file '${path.basename(f)}'`).join('\n'));
    const result = path.join(tmp, 'karaoke.mp4');
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', path.join(tmp, 'list.txt'),
      '-i', path.join(dir, 'instrumental.flac'), '-i', path.join(dir, 'vocals.flac'),
      '-filter_complex', `[2:a]volume=${Number(p.guide) || 0}[v];[1:a][v]amix=inputs=2:normalize=0,alimiter=limit=0.97:level=false,adelay=${intro * 1000}:all=1[a]`,
      '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', result],
      { stdio: ['ignore', 'ignore', 'inherit'] }).done;
    renameSync(result, path.join(dir, 'karaoke.mp4'));
    say({ step: 'render', pct: 1 });
  } catch (e) { stop(); throw e; }
}

(file ? segment() : main()).catch(e => { console.error(e.message); process.exit(1); });

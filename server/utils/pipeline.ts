import { spawn, spawnSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { cleanDesign } from '../../shared/design.mjs'
import { hasEnv, modelEnv, tool } from '../../scripts/env.mjs'
import { guessLang, parseLyrics, splitLong } from '../../shared/lyrics.mjs'

function run(id: string, cmd: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const job = jobs.get(id)
    if (!job) return reject(new Error('Abgebrochen'))
    const c = spawn(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: {
      ...process.env, ...modelEnv, HF_HUB_OFFLINE: '1' } })
    job.child = c
    let buf = '', err = '', message = ''
    c.stdout.on('data', b => {
      buf += b
      const rows = buf.split('\n')
      buf = rows.pop()!
      for (const r of rows) {
        try {
          const m = JSON.parse(r)
          if (m.error) message = m.error
          else Object.assign(job, m)
        } catch {}
      }
    })
    c.stderr.on('data', b => err = (err + b).slice(-2000))
    c.on('error', reject)
    c.on('close', code => {
      if (code === 0) return resolve()
      if (err) console.error(err)
      reject(new Error(job.cancelled ? 'Abgebrochen' : message || err.trim().split('\n').pop() || `${cmd} ist fehlgeschlagen`))
    })
  })
}

// Immer nur eine schwere Aufgabe gleichzeitig, sonst wird der Speicher knapp.
let queue: Promise<unknown> = Promise.resolve()
function enqueue(id: string, work: () => Promise<void>, failed: (msg: string) => void) {
  const job: any = { step: 'queued', pct: 0 }
  jobs.set(id, job)
  queue = queue.then(async () => {
    try {
      if (job.cancelled) throw new Error('Abgebrochen')
      await work()
    } catch (e: any) { failed(e.message) } finally { jobs.delete(id) }
  }).catch(e => console.error(e))
}

export function startAnalysis(id: string) {
  update(id, { status: 'processing', error: null })
  const dir = dirOf(id)
  enqueue(id, async () => {
    const python = tool('.venv', 'python')
    if (!hasEnv('.venv')) throw new Error('Bitte zuerst "npm run setup" ausfuehren.')
    const p = load(id), lines = parseLyrics(p.lyrics)
    jobs.get(id).step = 'separate'
    try {
      await run(id, 'ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, 'input'), '-map', '0:a:0', '-t', '900', '-ar', '44100', '-ac', '2', path.join(dir, 'mix.wav')])
    } catch { throw new Error('Die Audiodatei konnte nicht gelesen werden.') }
    writeFileSync(path.join(dir, 'words.json'), JSON.stringify({ lang: p.lang === 'auto' ? guessLang(lines) : p.lang, lines }))
const audio = (name: string) => path.join(ROOT, 'audio', name), mix = path.join(dir, 'mix.wav')
    // Jeder Schritt ist ein eigener Prozess: Sein Modell gibt den Speicher danach sofort frei.
    if (p.quality !== 'fast' && hasEnv('.sepvenv')) await run(id, tool('.sepvenv', 'python'), [audio('separate.py'), mix, dir, path.join(ROOT, 'models/separator')])
    else await run(id, python, [audio('analyze.py'), 'separate', mix, dir])
    Object.assign(jobs.get(id), { step: 'listen', pct: 0 })
    rmSync(path.join(dir, 'heard.json'), { force: true })
    try {
      await run(id, python, [audio('listen.py'), path.join(dir, 'vocals.flac'), path.join(dir, 'heard.json'), p.lang])
    } catch (e) {
      if (jobs.get(id).cancelled) throw e
      console.error('Ohne Transkription weiter:', e)
    }
    await run(id, python, [audio('analyze.py'), 'align', dir])
    const a = JSON.parse(readFileSync(path.join(dir, 'alignment.json'), 'utf8'))
    const flat = lines.flat(), named = ({ i, ...w }: any) => ({ text: flat[i], ...w })
    const words = a.words.map(named), echo = a.echo.map(named), original: number[] = []
    let at = 0
    for (const l of lines) {
      const k = a.words.findIndex((w: any) => w.i >= at && w.i < at + l.length)
      if (k >= 0) original.push(k)
      at += l.length
    }
    const song = { ...p, words, echo, echoStarts: a.echoStarts, lineStarts: original, duration: a.duration, levels: a.levels }

    update(id, { ...song, status: 'ready', lineStarts: splitLong(original, words), design: cleanDesign(p.design), rev: p.rev + 1 })
  }, error => update(id, { status: 'error', error }))
}

export function startRender(id: string) {
  update(id, { renderError: null })
  enqueue(id, async () => {
    jobs.get(id).step = 'render'
    const rev = load(id).rev
    await run(id, process.execPath, [path.join(ROOT, 'scripts/render.mjs'), dirOf(id)])
    update(id, { video: { at: Date.now(), rev } })
  }, renderError => update(id, { renderError: renderError === 'Abgebrochen' ? null : renderError }))
}

export function cancel(id: string) {
  const job = jobs.get(id)
  if (!job) return
  job.cancelled = true
  // Windows beendet Unterprozesse nicht von selbst mit
  if (process.platform === 'win32' && job.child) spawnSync('taskkill', ['/pid', String(job.child.pid), '/T', '/F'])
  else job.child?.kill('SIGTERM')
}

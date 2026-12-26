// Spielt Instrumental und Gesang exakt synchron ab.
export function usePlayer() {
  const playing = ref(false), loaded = ref(false)
  let ctx: AudioContext | null = null, guide: GainNode, buffers: AudioBuffer[] = [], sources: AudioBufferSourceNode[] = []
  let offset = 0, startedAt = 0, duration = 0
  const peaks = shallowRef<Float32Array>(new Float32Array())

  async function load(id: string, volume: number) {
    ctx = new AudioContext()
    guide = ctx.createGain()
    guide.gain.value = volume
    guide.connect(ctx.destination)
    buffers = await Promise.all(['instrumental', 'vocals'].map(async (n) => {
      const r = await fetch(`/api/projects/${id}/file/${n}.flac`)
      if (!r.ok) throw new Error(t('Audio konnte nicht geladen werden'))
      return ctx!.decodeAudioData(await r.arrayBuffer())
    }))
    duration = buffers[0]!.duration
    const v = buffers[1]!, data = v.getChannelData(0), hop = Math.floor(v.sampleRate / 100)
    const p = new Float32Array(Math.floor(data.length / hop))
    let max = 0.01
    for (let i = 0; i < p.length; i++) {
      let m = 0
      for (let k = i * hop; k < (i + 1) * hop; k += 4) m = Math.max(m, Math.abs(data[k]!))
      p[i] = m
      max = Math.max(max, m)
    }
    peaks.value = p.map(x => x / max)
    loaded.value = true
  }
  function time() {
    if (!playing.value || !ctx) return offset
    // Ausgabeverzoegerung (z. B. Bluetooth) abziehen, damit Bild und Ton zusammenpassen
    return Math.min(duration, Math.max(0, offset + ctx.currentTime - startedAt - (ctx.outputLatency || 0)))
  }
  function halt() {
    for (const s of sources) { s.onended = null; s.stop(); s.disconnect() }
    sources = []
  }
  function pause() { const t = time(); halt(); playing.value = false; offset = t }
  async function play() {
    if (!ctx || !loaded.value || playing.value) return
    await ctx.resume()
    if (offset >= duration - 0.05) offset = 0
    const at = ctx.currentTime + 0.03
    sources = buffers.map((b, i) => {
      const s = ctx!.createBufferSource()
      s.buffer = b
      s.connect(i ? guide : ctx!.destination)
      s.start(at, offset)
      return s
    })
    startedAt = at
    playing.value = true
    sources[0]!.onended = () => { halt(); playing.value = false; offset = duration }
  }
  function seek(t: number) {
    const was = playing.value
    if (was) { halt(); playing.value = false }
    offset = Math.min(Math.max(t, 0), duration)
    if (was) play()
  }
  const setGuide = (v: number) => { if (ctx) guide.gain.setTargetAtTime(v, ctx.currentTime, 0.02) }
  onBeforeUnmount(() => { halt(); ctx?.close() })
  return { playing, loaded, peaks, load, time, play, pause, seek, setGuide }
}

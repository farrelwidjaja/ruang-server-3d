import { useStore } from '../state/store.ts'

let ctx: AudioContext | null = null

/** Bunyi pendek, hanya kalau pengguna sendiri menyalakan suara. */
export function beep(ok: boolean) {
  if (!useStore.getState().sound) return
  try {
    ctx ??= new AudioContext()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = ok ? 880 : 220
    g.gain.setValueAtTime(0.08, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.26)
  } catch {
    // perangkat tanpa audio: diam saja
  }
}

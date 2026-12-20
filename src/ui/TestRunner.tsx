// Halaman uji kamera otomatis (hanya aktif dengan ?uji3d&jalankan=kamera).
// Menyorot setiap perangkat, setiap langkah tur, dan setiap langkah misi, lalu mengukur dari gambar:
// apakah subjek terlihat utuh, tidak terhalang, dan berada di tengah area layar yang tidak tertutup panel.
import { useEffect, useState } from 'react'
import { useStore } from '../state/store.ts'
import { DEVICES, DEVICE_MAP } from '../data/devices.ts'
import { TOUR } from '../data/learn.ts'
import { MISSIONS } from '../data/missions.ts'
import { startMission, endMission } from './Missions.tsx'
import { freeRect } from '../three/CameraRig.tsx'
import type { SoftRenderer } from '../three/softRenderer.ts'

type Case = { name: string; ids: string[]; run: () => void; group: string; overview?: boolean }
type Row = { name: string; ids: string; seen: number; inside: boolean; offset: number; pass: boolean; img: string; note: string }

// tampilan menyeluruh: semua benda besar harus masuk bingkai, dan generator harus tampak utuh
const OVERVIEW_IDS = ['generator', 'noc', 'ac-1', 'ac-3', 'ups', 'door', 'fire', 'rak-a1', 'rak-b4', 'ats']
const OVERVIEW_SEEN = new Set(['generator', 'noc', 'ups', 'fire'])
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function reset() {
  const s = useStore.getState()
  if (s.tour.active) s.setTour({ active: false })
  if (s.activeMission) endMission()
  s.select(null, { fly: false })
  s.setPanel('none')
  s.setLayer('none')
  s.setHighlight(null)
}

function buildCases(): Case[] {
  const st = () => useStore.getState()
  const cases: Case[] = []
  cases.push({ name: 'Tampilan menyeluruh', group: 'perangkat', overview: true, ids: OVERVIEW_IDS, run: () => { reset(); st().focusOn(null) } })
  for (const d of DEVICES) {
    cases.push({ name: `Klik: ${d.name}`, group: 'perangkat', ids: [d.id], run: () => { reset(); if (d.layerOnly) st().setLayer(d.layerOnly); st().select(d.id) } })
  }
  TOUR.forEach((t, i) => {
    cases.push({ name: `Tur ${i + 1}: ${t.title}`, group: 'tur', overview: !t.target, ids: t.target ? t.subjects ?? [t.target] : OVERVIEW_IDS, run: () => { reset(); st().setTour({ active: true, step: i, finished: false }) } })
  })
  MISSIONS.forEach((m, mi) => {
    cases.push({ name: `Misi ${mi + 1} awal: ${m.title}`, group: 'misi', ids: [m.focus], run: () => { reset(); startMission(m); st().setPanel('missions') } })
    m.steps.forEach((s, si) => {
      if (!s.focus) return
      cases.push({
        name: `Misi ${mi + 1} langkah ${si + 1}`, group: 'misi', ids: s.subjects ?? [s.focus],
        run: () => {
          reset(); startMission(m)
          const x = st()
          if (s.after) x.patchScenario(s.after)
          if (s.layer) x.setLayer(s.layer)
          x.setPanel('missions')
          x.setHighlight(s.focus!)
          x.focusOn(s.subjects ?? s.focus!)
        },
      })
    })
  })
  return cases
}

function thumb(src: HTMLCanvasElement, free: { x0: number; y0: number; x1: number; y1: number }, box: { minX: number; minY: number; maxX: number; maxY: number } | null, pass: boolean) {
  const scale = Math.min(1, 440 / src.width)
  const c = document.createElement('canvas')
  c.width = Math.round(src.width * scale)
  c.height = Math.round(src.height * scale)
  const g = c.getContext('2d')!
  g.drawImage(src, 0, 0, c.width, c.height)
  g.lineWidth = 2
  g.setLineDash([5, 4])
  g.strokeStyle = '#2563eb'
  g.strokeRect(free.x0 * scale, free.y0 * scale, (free.x1 - free.x0) * scale, (free.y1 - free.y0) * scale)
  if (box) {
    g.setLineDash([])
    g.strokeStyle = pass ? '#16a34a' : '#dc2626'
    g.strokeRect(box.minX * scale, box.minY * scale, (box.maxX - box.minX) * scale, (box.maxY - box.minY) * scale)
  }
  return c.toDataURL('image/png')
}

export default function TestRunner() {
  const [rows, setRows] = useState<Row[]>([])
  const [done, setDone] = useState(false)
  const [status, setStatus] = useState('Menunggu ruangan 3D…')

  useEffect(() => {
    let stop = false
    ;(async () => {
      let soft: SoftRenderer | undefined
      while (!(soft = (window as unknown as { __soft?: SoftRenderer }).__soft)) await wait(200)
      await wait(2500)
      useStore.getState().setWelcome(false)
      const only = new URLSearchParams(location.search).get('kelompok')
      const cases = buildCases().filter((c) => !only || c.group === only)
      const out: Row[] = []
      for (const [i, c] of cases.entries()) {
        if (stop) return
        setStatus(`Menguji ${i + 1} dari ${cases.length}: ${c.name}`)
        c.run()
        await wait(650)
        soft.renderNow()
        await wait(30)
        // gambar kecil diambil dengan lapisan (panah, kerucut) tetap tampil; pengukuran tanpa lapisan,
        // karena panah dan label lapisan memang sengaja digambar di atas perangkat
        const W = soft.domElement.width
        const H = soft.domElement.height
        const free = freeRect(W, H)
        const layers = soft.scene?.getObjectByName('__layers')
        const thumbCanvas = document.createElement('canvas')
        thumbCanvas.width = W
        thumbCanvas.height = H
        thumbCanvas.getContext('2d')!.drawImage(soft.domElement, 0, 0)
        // gambar ulang lalu ukur langsung tanpa jeda, supaya ukuran kanvas tidak sempat berubah di antaranya
        if (layers) layers.visible = false
        soft.renderNow()
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        let worst = 1
        const notes: string[] = []
        for (const id of c.ids) {
          const all = soft.measure(id)
          const inFree = soft.measure(id, free)
          if (!all || all.totalPx === 0) { notes.push(`${DEVICE_MAP[id]?.short ?? id}: tidak tergambar`); worst = 0; continue }
          const seen = (inFree?.visiblePx ?? 0) / all.totalPx
          if (c.overview && !OVERVIEW_SEEN.has(id)) { /* rak saling menutupi dari atas: cukup masuk bingkai */ } else worst = Math.min(worst, seen)
          if (seen < 0.6 && (!c.overview || OVERVIEW_SEEN.has(id))) notes.push(`${DEVICE_MAP[id]?.short ?? id} terlihat ${Math.round(seen * 100)}%`)
          if (seen === 0) notes.push(`[periksa: ${all.visiblePx} piksel di seluruh gambar, kanvas ${soft.domElement.width}×${soft.domElement.height}, area ${Math.round(free.x0)},${Math.round(free.y0)}–${Math.round(free.x1)},${Math.round(free.y1)}]`)
          minX = Math.min(minX, all.minX); minY = Math.min(minY, all.minY); maxX = Math.max(maxX, all.maxX); maxY = Math.max(maxY, all.maxY)
        }
        const fw = free.x1 - free.x0
        const fh = free.y1 - free.y0
        const tol = 0.03
        const inside = minX >= free.x0 - fw * tol && maxX <= free.x1 + fw * tol && minY >= free.y0 - fh * tol && maxY <= free.y1 + fh * tol
        const offset = Math.max(Math.abs((minX + maxX) / 2 - (free.x0 + free.x1) / 2) / fw, Math.abs((minY + maxY) / 2 - (free.y0 + free.y1) / 2) / fh)
        if (!inside) notes.push('keluar dari area bebas')
        if (offset > 0.2) notes.push('tidak di tengah')
        if (layers) { layers.visible = true; soft.renderNow() }
        const faded = useStore.getState().faded
        if (faded.length) notes.push(`dibuat transparan: ${faded.map((f) => DEVICE_MAP[f]?.short ?? f).join(', ')}`)
        const pass = worst >= 0.6 && inside && offset <= 0.2
        out.push({ name: c.name, ids: c.ids.join(', '), seen: worst, inside, offset, pass, note: notes.join('; '), img: thumb(thumbCanvas, free, Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null, pass) })
        setRows([...out])
      }
      reset()
      useStore.getState().focusOn(null, { instant: true })
      setStatus(`Selesai: ${out.filter((r) => r.pass).length} lulus dari ${out.length}`)
      setDone(true)
    })()
    return () => { stop = true }
  }, [])

  const failed = rows.filter((r) => !r.pass)
  return (
    <div className="test-runner" data-done={done ? 'ya' : 'belum'}>
      <h2>Uji kamera otomatis</h2>{' '}
      <p className="test-status"><strong>{status}</strong> (lebar layar {typeof window !== 'undefined' ? window.innerWidth : 0} px)</p>{' '}
      {done && <p>Gagal: {failed.length ? failed.map((r) => r.name).join(' | ') : 'tidak ada'}</p>}{' '}
      <p className="test-legend">Kotak biru putus-putus: area layar yang tidak tertutup panel atau kartu. Kotak hijau atau merah: batas subjek.</p>{' '}
      <div className="test-grid">
        {rows.map((r) => (
          <figure key={r.name} className={r.pass ? 'ok' : 'bad'}>
            <img src={r.img} alt="" />
            <figcaption>
              <strong>{r.pass ? 'LULUS' : 'GAGAL'}</strong> {r.name}{' '}<br />
              {`terlihat ${Math.round(r.seen * 100)}% · ${r.inside ? 'utuh di area bebas' : 'terpotong'} · geser ${Math.round(r.offset * 100)}%`}{' '}
              {r.note && <><br /><span>{r.note}</span></>}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}

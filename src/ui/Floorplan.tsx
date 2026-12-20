import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../state/store.ts'
import { DEVICE_MAP, activeDevices, type Device } from '../data/devices.ts'
import { ROOM, RACKS, rackPosition } from '../data/racks.ts'
import { heatGrid, heatColor, GRID_W, GRID_H, CELL } from '../sim/heat.ts'
import { deviceStatus } from './labels.ts'
import { camRuntime } from '../three/walk.ts'
import { Icon } from './icons.tsx'
import { fmt2 } from '../sim/model.ts'
import { spaced } from './text.tsx'

const VB = { x: -7.8, y: -6.3, w: 20.6, h: 12.6 }

const FILL: Partial<Record<Device['kind'], string>> = {
  rack: '#1f2329', crac: '#e5e7eb', ups: '#44546a', battery: '#1f3d33', ats: '#facc15', generator: '#e0a422', noc: '#dbeafe',
  door: '#6b7280', fire: '#dc2626', cctv: '#f1f5f9', tray: '#facc15', 'aisle-cold': '#bfdbfe', 'aisle-hot': '#fed7aa', person: '#ff7a1a',
}

const HIDDEN_IN_PLAN = new Set(['smoke', 'pdu', 'switch-1', 'switch-2', 'tray'])

export function Floorplan({ mode }: { mode: 'mini' | 'full' }) {
  const selected = useStore((s) => s.selected)
  const highlight = useStore((s) => s.highlight)
  const layer = useStore((s) => s.layer)
  const b = useStore((s) => s.b)
  const sc = useStore((s) => s.scenario)
  const webgl = useStore((s) => s.webgl)
  const focus = selected ?? highlight
  const [view, setView] = useState({ k: 1, x: 0, y: 0 })
  const svg = useRef<SVGSVGElement>(null)
  const camG = useRef<SVGGElement>(null)
  const outText = useRef<SVGTextElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const outRef = useRef<{ x: number; y: number; yAlt: number; w: number; h: number } | null>(null)
  // bagian denah yang terlihat dan ukuran segitiga kamera, dibaca oleh pembaru posisi kamera
  const visRef = useRef({ x0: VB.x, x1: VB.x + VB.w, y0: VB.y, y1: VB.y + VB.h, m: 0.3 })
  const drag = useRef<{ x: number; y: number; moved: boolean; id: number } | null>(null)
  const [size, setSize] = useState({ w: 1000, h: 600 })
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width > 0) setSize({ w: r.width, h: r.height }) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // di layar sempit, tampilan awal denah layar penuh langsung memperbesar ruangan supaya tulisan terbaca
  const narrow = mode === 'full' && size.w < 520
  const homeView = () => {
    if (!narrow) return { k: 1, x: 0, y: 0 }
    const nk = VB.w / 15.6
    return { k: nk, x: (ROOM.minX + ROOM.maxX) / 2 - VB.w / nk / 2 - VB.x, y: (ROOM.minZ + ROOM.maxZ) / 2 - VB.h / nk / 2 - VB.y }
  }

  // posisi kamera di denah, diperbarui pelan supaya hemat
  useEffect(() => {
    if (!webgl) return
    let raf = 0
    let last = 0
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      if (t - last < 120 || !camG.current) return
      last = t
      // segitiga arah pandang selalu utuh di dalam bingkai: bila kamera di luar bagian yang terlihat,
      // penandanya ditahan di tepi bingkai sambil tetap menunjuk ke arah pandang
      const vr = visRef.current
      const fit = (p: number, a: number, b2: number) => (b2 - a < 2 * vr.m ? (a + b2) / 2 : Math.max(a + vr.m, Math.min(b2 - vr.m, p)))
      const x = fit(camRuntime.x, vr.x0, vr.x1)
      const z = fit(camRuntime.z, vr.y0, vr.y1)
      camG.current.setAttribute('transform', `translate(${x} ${z}) rotate(${(-camRuntime.yaw * 180) / Math.PI + 180})`)
      // "Luar gedung" tidak boleh tertutup kerucut: bila penanda dekat, tulisan pindah ke tempat cadangan
      const o = outRef.current
      if (o && outText.current) {
        const r = vr.m * 1.05
        const near = (y: number) => Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - y) < o.h / 2 + r
        outText.current.setAttribute('y', String(near(o.y) && !near(o.yAlt) ? o.yAlt : o.y))
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [webgl])

  const heatUrl = useMemo(() => {
    if (layer !== 'heat') return null
    const c = document.createElement('canvas')
    c.width = GRID_W
    c.height = GRID_H
    const ctx = c.getContext('2d')!
    const g = heatGrid(b, sc)
    const img = ctx.createImageData(GRID_W, GRID_H)
    for (let k = 0; k < g.length; k++) {
      const [r, gg, bb] = heatColor(g[k])
      img.data.set([r, gg, bb, 230], k * 4)
    }
    ctx.putImageData(img, 0, 0)
    return c.toDataURL()
  }, [layer, b, sc])

  // di denah layar penuh, geser denah ke perangkat yang sedang dipilih atau disorot tur
  const tourOn = useStore((s) => s.tour.active)
  useEffect(() => {
    if (mode !== 'full') {
      // peta kecil yang sedang diperbesar ikut bergeser ke perangkat yang dipilih
      const d = focus ? DEVICE_MAP[focus] : null
      if (d) setView((v) => (v.k > 1 ? clampView({ ...v, x: d.plan[0] - VB.x - VB.w / v.k / 2, y: d.plan[1] - VB.y - VB.h / v.k / 2 }) : v))
      return
    }
    if (!focus) { setView(homeView()); return }
    const d = DEVICE_MAP[focus]
    if (!d) return
    const nk = Math.max(1.7, narrow ? VB.w / 10 : 1.7)
    const w = VB.w / nk
    const h = VB.h / nk
    // saat tur, kartunya menutup bagian bawah, jadi perangkat ditaruh lebih ke atas
    const cy = d.plan[1] + (tourOn ? h * 0.22 : 0)
    // jangan geser melewati tepi denah, supaya tidak ada ruang kosong besar di samping perangkat
    const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(0, max))
    setView({ k: nk, x: clamp(d.plan[0] - w / 2 - VB.x, VB.w - w), y: clamp(cy - h / 2 - VB.y, VB.h - h) })
  }, [focus, mode, tourOn, narrow])

  const k = view.k
  const vb = `${VB.x + view.x} ${VB.y + view.y} ${VB.w / k} ${VB.h / k}`
  // denah tidak pernah digeser melewati tepinya, jadi tidak ada ruang kosong dan tidak ada bagian yang lari keluar bingkai
  const clampView = (v: { k: number; x: number; y: number }) => {
    const w = VB.w / v.k
    const h = VB.h / v.k
    return { k: v.k, x: Math.min(Math.max(v.x, 0), VB.w - w), y: Math.min(Math.max(v.y, 0), VB.h - h) }
  }
  // zoom berpusat pada titik tengah yang sedang terlihat: denah tidak melompat ke tempat lain
  const zoomBy = (f: number) => setView((v) => {
    const nk = Math.min(5, Math.max(1, v.k * f))
    if (nk === 1) return homeView()
    // dari tampilan seluruh denah, perbesar ke tengah ruangan (bukan ke halaman kosong di timur)
    const home = v.k <= 1.001
    const cx = home ? (ROOM.minX + ROOM.maxX) / 2 - VB.x : v.x + VB.w / v.k / 2
    const cy = home ? (ROOM.minZ + ROOM.maxZ) / 2 - VB.y : v.y + VB.h / v.k / 2
    return clampView({ k: nk, x: cx - VB.w / nk / 2, y: cy - VB.h / nk / 2 })
  })
  const toWorld = (dx: number, dy: number) => {
    const r = svg.current?.getBoundingClientRect()
    if (!r) return [0, 0]
    const s = Math.max((VB.w / k) / r.width, (VB.h / k) / r.height)
    return [dx * s, dy * s]
  }

  const onDown = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId } }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) svg.current?.setPointerCapture(e.pointerId)
    d.moved = true
    const [wx, wy] = toWorld(dx, dy)
    d.x = e.clientX
    d.y = e.clientY
    setView((v) => clampView({ ...v, x: v.x - wx, y: v.y - wy }))
  }
  const onUp = () => { setTimeout(() => { drag.current = null }, 0) }
  const onWheel = (e: React.WheelEvent) => { if (mode === 'full' || e.ctrlKey) zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2) }

  const pick = (id: string) => {
    if (drag.current?.moved) return
    if (useStore.getState().tour.active) return
    useStore.getState().select(id)
  }

  // ukuran huruf tetap di layar walau denah diperbesar: sekitar 12 piksel di peta kecil, 13 piksel di denah penuh
  const pxPerUnit = Math.min(size.w / (VB.w / k), size.h / (VB.h / k))
  const fs = (mode === 'mini' ? 12 : 13) / Math.max(1, pxPerUnit)
  // bagian dunia yang benar-benar terlihat (viewBox bisa melebar karena rasio layar)
  const visW = size.w / Math.max(1, pxPerUnit)
  const visH = size.h / Math.max(1, pxPerUnit)
  const cxView = VB.x + view.x + VB.w / k / 2
  const cyView = VB.y + view.y + VB.h / k / 2
  // ukuran penanda kamera tetap di layar, berapa pun zoomnya
  const camScale = fs * 2.2
  visRef.current = { x0: cxView - visW / 2, x1: cxView + visW / 2, y0: cyView - visH / 2, y1: cyView + visH / 2, m: camScale * 2.5 }
  const edge = fs * 0.6
  const clampY = (y: number, h: number) => Math.min(cyView + visH / 2 - h / 2 - edge, Math.max(cyView - visH / 2 + h / 2 + edge, y))
  const clampX = (x: number, w: number) => Math.min(cxView + visW / 2 - w / 2 - edge, Math.max(cxView - visW / 2 + w / 2 + edge, x))
  const smallRacks = 0.6 * pxPerUnit < 28
  // tombol zoom denah dan tombol lain yang melayang di atas denah (misalnya tombol Lapisan): label tidak boleh di bawahnya
  const ppu = Math.max(1, pxPerUnit)
  const res: Array<{ x: number; y: number; w: number; h: number }> = []
  {
    const host = svg.current?.getBoundingClientRect()
    if (host && host.width > 0) {
      const els = [...document.querySelectorAll<HTMLElement>('[data-reserve]')]
      if (tools.current && !els.includes(tools.current)) els.push(tools.current)
      for (const el of els) {
        if (svg.current && el.contains(svg.current)) continue
        const r = el.getBoundingClientRect()
        const x0 = Math.max(r.left, host.left) - 6, x1 = Math.min(r.right, host.right) + 6
        const y0 = Math.max(r.top, host.top) - 6, y1 = Math.min(r.bottom, host.bottom) + 6
        if (x1 - x0 < 8 || y1 - y0 < 8 || r.width === 0) continue
        const wx0 = cxView - visW / 2 + (x0 - host.left) / ppu
        const wy0 = cyView - visH / 2 + (y0 - host.top) / ppu
        res.push({ x: wx0 + (x1 - x0) / ppu / 2, y: wy0 + (y1 - y0) / ppu / 2, w: (x1 - x0) / ppu, h: (y1 - y0) / ppu })
      }
    }
  }
  const hitRes = (r: { x: number; y: number; w: number; h: number }) =>
    res.find((c) => Math.abs(r.x - c.x) < (r.w + c.w) / 2 && Math.abs(r.y - c.y) < (r.h + c.h) / 2)
  const hitsCtl = (r: { x: number; y: number; w: number; h: number }) => !!hitRes(r)
  // geser ke bawah tombol yang ada di separuh atas, atau ke atas tombol yang ada di separuh bawah
  const awayFrom = (c: { y: number; h: number }, h: number) => (c.y < cyView ? c.y + c.h / 2 + h / 2 + fs * 0.45 : c.y - c.h / 2 - h / 2 - fs * 0.45)
  // perangkat kecil (PDU, switch, jalur kabel) hanya digambar saat sedang dipilih atau disorot
  const devices = activeDevices(sc).filter((d) => (focus === d.id || !HIDDEN_IN_PLAN.has(d.kind === 'core' ? d.id : d.kind)) && !(mode === 'mini' && d.kind === 'person'))
    // perangkat yang sedang dipilih digambar paling akhir supaya tidak tertutup lorong
    .sort((a, b2) => (a.id === focus ? 1 : 0) - (b2.id === focus ? 1 : 0))

  // tata letak label: yang dipilih dulu, lalu yang paling penting; label yang akan menumpuk tidak digambar
  type L = { key: string; x: number; y: number; w: number; h: number; text: string; sub?: string; status: string; fs: number; inside?: boolean; focus?: boolean }
  const labels: L[] = []
  {
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [...res]
    const pad = fs * 0.3
    const free = (r: { x: number; y: number; w: number; h: number }) => !placed.some((p) => r.x - r.w / 2 < p.x + p.w / 2 + pad && r.x + r.w / 2 + pad > p.x - p.w / 2 && r.y - r.h / 2 < p.y + p.h / 2 + pad && r.y + r.h / 2 + pad > p.y - p.h / 2)
    const sizeOf = (text: string, sub: string | undefined, f: number, inside?: boolean) => ({
      w: Math.max(text.length + (text.split(' ').length - 1) * 0.42, sub ? sub.length * 0.72 : 0) * f * 0.64 + (inside ? f * 0.3 : f * 0.8),
      h: f * (sub ? 2.5 : 1.5),
    })
    const order = [...devices].sort((a, b2) => (b2.id === focus ? 1 : 0) - (a.id === focus ? 1 : 0) || b2.priority - a.priority)
    // zoom paling kecil: hanya label penting (rak, AC, UPS, generator, NOC); yang lain muncul lagi saat diperbesar
    const minZoom = k <= 1.15 && !(mode === 'full' && size.w > 700)
    const placeDevice = (d: (typeof devices)[number]) => {
      const [x, z, w, h] = d.plan
      const isFocus = focus === d.id
      if (d.kind === 'rack' && smallRacks && !isFocus) return
      if (minZoom && !isFocus && d.priority < 3) return
      const st = deviceStatus(d.id, b, sc)
      const rs = b.racks[d.id]
      const inside = d.kind === 'rack' && !isFocus
      const off = x > cxView + visW / 2 ? 1 : x < cxView - visW / 2 ? -1 : 0
      const offY = z > cyView + visH / 2 || z < cyView - visH / 2
      if (offY && !isFocus) return
      // di dalam kotak rak yang sempit cukup kodenya (A1); di luar kotak selalu nama lengkap
      const nm = inside ? d.name.replace('Rak ', '') : d.short
      const text = off === 1 ? `${nm} →` : off === -1 ? `← ${nm}` : nm
      const mark = st === 'gangguan' ? ' ✕' : st === 'peringatan' ? ' ▲' : ''
      const f = inside ? fs * 0.85 : fs
      const subText = rs && (isFocus || k >= 2.4) ? `${rs.usedU}U · ${fmt2(rs.kw)} kW` : undefined
      // di dalam kotak rak, angka hanya ditulis bila muat utuh di lebar rak
      const sub = subText && inside && subText.length * f * 0.72 * 0.64 > w - f * 0.3 ? undefined : subText
      if (inside && (nm.length + mark.length) * f * 0.64 > w - f * 0.2) return
      const sz = sizeOf(text + mark, sub, f, inside)
      const y = inside || d.kind.startsWith('aisle') ? z
        : d.kind === 'rack' ? (z < 0 ? z - h / 2 - sz.h / 2 - fs * 0.2 : z + h / 2 + sz.h / 2 + fs * 0.2)
          : d.kind === 'crac' ? z
            : z - h / 2 - sz.h / 2 - fs * 0.15
      // AC menempel di dinding barat: labelnya di sisi kanan kotak supaya tidak keluar ruangan
      const lx0 = d.kind === 'crac' ? x + w / 2 + sz.w / 2 + fs * 0.2 : x
      const lx = inside ? lx0 : clampX(lx0, sz.w)
      const ly = inside ? y : clampY(y, sz.h)
      // label di dalam rak yang tidak muat utuh di bingkai tidak digambar, supaya tidak ada tulisan terpotong
      if (inside && (Math.abs(lx - cxView) > visW / 2 - sz.w / 2 || Math.abs(ly - cyView) > visH / 2 - sz.h / 2)) return
      const r = { x: lx, y: ly, ...sz }
      const hit = inside ? undefined : hitRes(r)
      if (hit) r.y = clampY(awayFrom(hit, sz.h), sz.h)
      // penunjuk arah di tepi (→ / ←) boleh bergeser sedikit supaya dua penunjuk tidak saling menutup
      if (off !== 0 && !free(r)) {
        const step = (sz.h + pad * 2) * (r.y > cyView ? -1 : 1)
        for (let i = 1; i <= 3 && !free(r); i++) r.y = clampY(r.y + step, sz.h)
      }
      if (!isFocus && !free(r)) return
      placed.push(r)
      labels.push({ key: d.id, text, sub, status: inside && smallRacks ? 'normal' : st, fs: f, inside, focus: isFocus, ...r })
    }
    // perangkat yang dipilih ditata paling dulu, lalu label baris rak menghindarinya
    const first = order.find((d) => d.id === focus)
    if (first) placeDevice(first)
    // baris rak yang sempit diberi satu label per baris
    if (smallRacks) {
      for (const [row, z] of [['A', -1.15], ['B', 1.15]] as const) {
        const rowRacks = devices.filter((d) => d.kind === 'rack' && d.id.startsWith(`rak-${row.toLowerCase()}`))
        const text = `Rak ${row}1–${row}${rowRacks.length}`
        const sz = sizeOf(text, undefined, fs)
        const y = z < 0 ? z - 0.55 - sz.h / 2 - fs * 0.15 : z + 0.55 + sz.h / 2 + fs * 0.15
        // coba di tengah baris, lalu digeser ke kiri atau ke kanan bila tertutup label rak yang dipilih
        const xs = [-1.15, -1.15 - sz.w * 0.75, -1.15 + sz.w * 0.75, -1.15 - sz.w * 1.2, -1.15 + sz.w * 1.2]
        const spot = xs.map((x) => ({ x: clampX(x, sz.w), y: clampY(y, sz.h), ...sz })).find((r) => free(r))
        if (!spot) continue
        placed.push(spot)
        labels.push({ key: `row-${row}`, text, status: 'normal', fs, ...spot })
      }
    }
    for (const d of order) if (d.id !== focus) placeDevice(d)
  }

  // tulisan "Luar gedung": satu baris di halaman luar, hanya bila halaman luar terlihat.
  // Ada dua tempat (bawah dan atas halaman); penanda kamera mendorongnya ke tempat yang kosong.
  const outW = (11 + 0.42) * fs * 0.64
  const outRight = cxView + visW / 2
  const outside = (() => {
    if (outRight - ROOM.maxX < outW + fs) return null
    const x = Math.min(outRight - outW / 2 - edge, Math.max(ROOM.maxX + outW / 2 + fs * 0.3, 9.9))
    let y = clampY(5.2, fs * 1.2)
    let yAlt = clampY(-5.55, fs * 1.2)
    // tempat yang tertutup tombol zoom tidak dipakai
    const hit = (yy: number) => hitsCtl({ x, y: yy, w: outW, h: fs * 1.2 })
    if (hit(y)) y = yAlt
    if (hit(yAlt)) yAlt = y
    if (hit(y)) return null
    return { x, y, yAlt, w: outW, h: fs * 1.2 }
  })()
  outRef.current = outside

  return (
    <div className={`plan plan-${mode}`}>
      <svg
        ref={svg}
        viewBox={vb}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Denah ruangan dari atas. Pilih perangkat lewat daftar perangkat untuk keterangan lengkap."
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
      >
        <defs>
          {[['on', '#d99a00'], ['ups', '#16a34a'], ['cold', '#2f8cff'], ['hot', '#f2541b']].map(([id, c]) => (
            <marker key={id} id={`arrow-${id}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 Z" fill={c} />
            </marker>
          ))}
        </defs>
        {/* halaman luar dan lantai */}
        <rect x={VB.x - 10} y={VB.y - 10} width={VB.w + 20} height={VB.h + 20} fill="#c9d1c6" />
        <rect x={7.2} y={-4.6} width={4.4} height={8.4} fill="#d6d8db" />
        <rect x={ROOM.minX} y={ROOM.minZ} width={ROOM.maxX - ROOM.minX} height={ROOM.maxZ - ROOM.minZ} fill="#eef0f3" stroke="#4b5563" strokeWidth={0.12} />
        {heatUrl && <image href={heatUrl} x={ROOM.minX} y={ROOM.minZ} width={GRID_W * CELL} height={GRID_H * CELL} preserveAspectRatio="none" opacity={0.9} />}
        {/* jendela di dinding timur */}
        <line x1={ROOM.maxX} y1={-4.4} x2={ROOM.maxX} y2={-0.4} stroke="#7cb4e6" strokeWidth={0.18} />
        {/* lapisan sederhana di denah */}
        {layer === 'power' && <PowerPlan phase={sc.power} />}{' '}
        {layer === 'cooling' && <CoolingPlan failed={sc.failedCrac} standbyOn={sc.standbyOn} />}{' '}
        {layer === 'network' && <NetworkPlan cut={sc.netCut} />}{' '}
        {layer === 'security' && <SecurityPlan />}{' '}

        {devices.map((d) => {
          const [x, z, w, h] = d.plan
          const st = deviceStatus(d.id, b, sc)
          const isFocus = focus === d.id
          return (
            <g key={d.id} className={`plan-dev ${isFocus ? 'is-focus' : ''}`} onClick={() => pick(d.id)}>
              <rect
                x={x - w / 2}
                y={z - h / 2}
                width={w}
                height={h}
                rx={0.05}
                fill={FILL[d.kind] ?? '#9ca3af'}
                stroke={isFocus ? '#ff7a1a' : st === 'gangguan' ? '#dc2626' : st === 'peringatan' ? '#d97706' : '#374151'}
                strokeWidth={isFocus ? 0.12 : st !== 'normal' ? 0.09 : 0.04}
                opacity={d.kind.startsWith('aisle') ? (layer === 'heat' ? 0 : 0.85) : 1}
              />
            </g>
          )
        })}{' '}
        {/* label digambar setelah semua kotak, supaya tidak tertutup */}
        {/* penanda kamera digambar sebelum label, supaya label tetap terbaca bila kerucutnya lewat di atasnya */}
        {webgl && (
          <g ref={camG} className="plan-cam" aria-hidden="true">
            <g transform={`scale(${camScale})`}>
              <path d="M0 0 L-1 -2.4 L1 -2.4 Z" fill="#ff7a1a" opacity={0.4} stroke="#c2410c" strokeWidth={0.05} />
              <circle r={0.3} fill="#ff7a1a" stroke="#111" strokeWidth={0.07} />
            </g>
          </g>
        )}{' '}
        {spaced(labels.map((l) => <PlanLabel key={l.key} x={l.x} y={l.y} text={l.text} sub={l.sub} status={l.status} fs={l.fs} inside={l.inside} focus={l.focus} />))}{' '}
        {/* rak sempit: tanda status digambar paling akhir, di luar rak, supaya tidak tertutup lorong */}
        {smallRacks && devices.filter((d) => d.kind === 'rack' && focus !== d.id).map((d) => {
          const st = deviceStatus(d.id, b, sc)
          if (st === 'normal') return null
          const [x, z, , h] = d.plan
          const y = z < 0 ? z - h / 2 + fs * 0.4 : z + h / 2 - fs * 0.4
          return (
            <g key={`m-${d.id}`} transform={`translate(${x} ${y})`} pointerEvents="none">
              <circle r={fs * 0.55} fill="#ffffff" stroke={st === 'gangguan' ? '#dc2626' : '#b45309'} strokeWidth={fs * 0.1} />
              <text fontSize={fs * 0.7} textAnchor="middle" dominantBaseline="central" fontWeight={800} fill={st === 'gangguan' ? '#dc2626' : '#b45309'}>{st === 'gangguan' ? '✕' : '▲'}</text>
            </g>
          )
        })}{' '}
        {outside && <text ref={outText} x={outside.x} y={outside.y} fontSize={fs} stroke="#ffffff" strokeWidth={fs * 0.28} paintOrder="stroke" strokeLinejoin="round" className="plan-area" textAnchor="middle" dominantBaseline="central">Luar gedung</text>}
      </svg>
      <div ref={tools} className="plan-tools" data-reserve>
        <button type="button" className="btn-icon-sm" onClick={() => zoomBy(1.4)} aria-label="Perbesar denah" title={focus ? 'Perbesar denah ke perangkat yang dipilih' : 'Perbesar denah'}><Icon name="plus" size={18} /></button>{' '}
        <button type="button" className="btn-icon-sm" onClick={() => zoomBy(1 / 1.4)} aria-label="Perkecil denah" title="Perkecil denah"><Icon name="minus" size={18} /></button>{' '}
        <button type="button" className="btn-icon-sm" onClick={() => setView(homeView())} aria-label="Tampilkan seluruh denah" title="Tampilkan seluruh denah"><Icon name="home" size={18} /></button>
      </div>{' '}
      {webgl && <p className="plan-cap"><i aria-hidden="true" /> Segitiga oranye: posisimu dan arah pandang kamera 3D</p>}
    </div>
  )
}

function PlanLabel({ x, y, text, sub, status, fs, inside, focus }: { x: number; y: number; text: string; sub?: string; status: string; fs: number; inside?: boolean; focus?: boolean }) {
  const mark = status === 'gangguan' ? ' ✕' : status === 'peringatan' ? ' ▲' : ''
  const w = Math.max(text.length + mark.length + (text.split(' ').length - 1) * 0.42, sub && !inside ? sub.length * 0.72 : 0) * fs * 0.64 + fs * 0.8
  const h = fs * (sub && !inside ? 2.5 : 1.5)
  return (
    <g transform={`translate(${x} ${y})`} className="plan-label" pointerEvents="none">
      {!inside && <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={fs * 0.3} fill={focus ? '#ff7a1a' : '#ffffff'} stroke="#111827" strokeWidth={fs * 0.08} />}{' '}
      <text textAnchor="middle" dominantBaseline="central" y={sub && !inside ? -fs * 0.45 : 0} fontSize={fs} fill={inside ? '#ffffff' : '#111827'} fontWeight={700}>
        {text}{' '}{mark}
      </text>{' '}
      {sub && <text textAnchor="middle" y={inside ? fs * 1.2 : fs * 0.65} fontSize={fs * 0.72} fill={inside ? '#e5e7eb' : '#111827'} fontWeight={600} dominantBaseline="central">{sub}</text>}
    </g>
  )
}

function PowerPlan({ phase }: { phase: string }) {
  const on = '#d99a00'
  const off = '#9ca3af'
  const racks = RACKS.map((r) => rackPosition(r))
  const feed = phase === 'pln-padam' ? '#16a34a' : on
  const feedArrow = phase === 'pln-padam' ? 'url(#arrow-ups)' : 'url(#arrow-on)'
  return (
    <g fill="none" strokeWidth={0.12} strokeLinecap="round" strokeLinejoin="round">
      {/* sumber PLN di luar gedung */}
      <rect x={8.2} y={2.1} width={0.8} height={1.0} rx={0.05} fill="#cbd5e1" stroke="#374151" strokeWidth={0.04} />
      <text x={8.6} y={3.55} fontSize={0.3} textAnchor="middle" fill="#111827" stroke="none" fontWeight={700}>PLN{phase === 'normal' ? '' : ' ✕'}</text>{' '}
      <polyline points="8.2,2.6 7.6,2.6 7.6,-2.2 6.95,-2.2" stroke={phase === 'normal' ? on : off} strokeDasharray={phase === 'normal' ? undefined : '0.3 0.2'} markerEnd={phase === 'normal' ? 'url(#arrow-on)' : undefined} />
      <polyline points="8.9,-2.4 7.6,-2.4 7.6,-2.25 6.95,-2.2" stroke={phase === 'generator' ? on : off} strokeDasharray={phase === 'generator' ? undefined : '0.3 0.2'} markerEnd={phase === 'generator' ? 'url(#arrow-on)' : undefined} />
      <polyline points="6.7,-2.2 6.3,-2.2 6.3,-3.9 4.3,-3.9 4.3,-4.4" stroke={phase === 'pln-padam' ? off : on} markerEnd={phase === 'pln-padam' ? undefined : 'url(#arrow-on)'} />
      <polyline points="4.3,-4.4 1,-3 -2.9,-3" stroke={feed} />
      <polyline points="1,-3 1,3 -2.9,3" stroke={feed} />
      {racks.map(([x, , z], i) => <line key={i} x1={x} y1={Math.sign(z) * 3} x2={x} y2={Math.sign(z) * 1.85} stroke={feed} markerEnd={feedArrow} />)}
    </g>
  )
}

const CRAC_Z: Record<string, number> = { 'ac-1': -3.6, 'ac-2': -1.2, 'ac-3': 1.2 }

function CoolingPlan({ failed, standbyOn }: { failed: string | null; standbyOn: boolean }) {
  const active = (id: string) => (id === 'ac-3' ? standbyOn : id !== failed)
  return (
    <g fill="none" strokeWidth={0.12} strokeLinecap="round">
      {Object.entries(CRAC_Z).map(([id, z], i) => active(id)
        ? <polyline key={id} points={`-6,${z} -3.4,${(i - 1) * 0.25} 0.1,${(i - 1) * 0.25}`} stroke="#2f8cff" markerEnd="url(#arrow-cold)" />
        : id === failed
          ? <g key={id} stroke="#dc2626" strokeWidth={0.14}><line x1={-6.8} y1={z - 0.3} x2={-6.2} y2={z + 0.3} /><line x1={-6.8} y1={z + 0.3} x2={-6.2} y2={z - 0.3} /></g>
          : null)}
      <polyline points="0.3,-2.6 -6.1,-2.6 -6.45,-3.35" stroke="#f2541b" markerEnd="url(#arrow-hot)" />
      <polyline points="0.3,2.6 -5.9,2.6 -6.45,0.2" stroke="#f2541b" markerEnd="url(#arrow-hot)" />
    </g>
  )
}

function NetworkPlan({ cut }: { cut: boolean }) {
  return (
    <g fill="none" strokeWidth={0.08}>
      <line x1={-2.95} y1={-1.15} x2={-2.95} y2={1.15} stroke={cut ? '#dc2626' : '#f2c230'} strokeDasharray={cut ? '0.25 0.15' : undefined} />
      <line x1={-2.6} y1={-1.15} x2={0.3} y2={-1.15} stroke="#f2c230" />
      <line x1={-2.6} y1={1.15} x2={0.3} y2={1.15} stroke="#22d3ee" />
    </g>
  )
}

function SecurityPlan() {
  return (
    <g opacity={0.35}>
      <path d="M-6.75,-5.25 L-1,-3.5 L-4.6,1.2 Z" fill="#ff8a2a" />
      <path d="M6.75,5.25 L1,3.4 L4.4,-1.4 Z" fill="#ff8a2a" />
    </g>
  )
}

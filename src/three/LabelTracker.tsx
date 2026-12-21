import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { labelRuntime } from '../ui/LabelLayer.tsx'
import { FADEABLE, ownerOf } from './framing.ts'
import { useStore } from '../state/store.ts'

type Rect = { x: number; y: number; w: number; h: number }

/** Letak tulisan lantai di lorong (sumbu z), sama dengan di Room.tsx. */
const FLOOR_SIGN_Z = [0, -2.6, 2.6]
const overlaps = (a: Rect, b: Rect, pad = 3) =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y

/** Jarak kamera terjauh tempat label masih ditampilkan, menurut prioritasnya (3 = utama). */
const MAX_DIST: Record<number, number> = { 1: 8.5, 2: 15, 3: Infinity }
/** Jarak kamera ke baris rak di atasnya label rak diringkas menjadi satu label per baris. */
const ROW_FAR = 9.5

/**
 * Menempelkan label DOM ke perangkatnya setiap bingkai.
 * Label tidak pernah saling menumpuk: label yang lebih penting dipasang dulu, sisanya digeser
 * sedikit dengan garis penunjuk pendek atau diringkas. Bila tetap tidak ada tempat, label itu
 * disembunyikan sampai kamera mendekat. Label perangkat yang sedang dipilih selalu tampil.
 */
export function LabelTracker() {
  const { camera, size, scene } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  const reserved = useRef<Rect[]>([])
  const covers = useRef<Rect[]>([])
  const frame = useRef(0)
  const lastReserve = useRef(0)
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const blockers = useRef<THREE.Mesh[]>([])
  const hidden = useRef<Set<string>>(new Set())

  useFrame(() => {
    const rt = labelRuntime
    const W = size.width
    const H = size.height
    frame.current++
    const now = performance.now()
    if (now - lastReserve.current > 300) {
      lastReserve.current = now
      // area tombol dan panel yang tidak boleh ditutupi label (diukur ulang tiap 0,3 detik, juga saat bingkai jarang digambar)
      const host = document.querySelector('.stage')?.getBoundingClientRect()
      const rects = Array.from(document.querySelectorAll<HTMLElement>('[data-reserve]')).map((el) => {
        const r = el.getBoundingClientRect()
        return { rect: { x: r.left - (host?.left ?? 0), y: r.top - (host?.top ?? 0), w: r.width, h: r.height }, panel: el.classList.contains('panel') }
      }).filter((r) => r.rect.w > 0 && r.rect.h > 0)
      reserved.current = rects.map((r) => r.rect)
      // panel penjelasan yang terbuka menutupi kanvas: perangkat yang titiknya tersembunyi di balik panel tidak diberi label,
      // supaya label dan garis penunjuknya tidak tampil setengah tertutup di tepi panel
      covers.current = rects.filter((r) => r.panel).map((r) => r.rect)
    }
    if (frame.current % 60 === 1) {
      // benda padat yang bisa menutupi titik label (lapisan, lantai, dan kotak klik tidak dihitung)
      const list: THREE.Mesh[] = []
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh || m.userData.noRay || m.userData.hitFor) return
        let p: THREE.Object3D | null = m
        while (p) { if (p.name === '__layers') return; p = p.parent }
        list.push(m)
      })
      blockers.current = list
    }
    if (frame.current % 8 === 2) {
      // label perangkat yang titiknya tertutup benda lain disembunyikan, supaya garis penunjuk
      // tidak menunjuk ke benda yang salah (misalnya lorong di balik rak)
      const next = new Set<string>()
      // perangkat yang sedang dibuat transparan tidak perlu label
      for (const f of useStore.getState().faded) next.add(f)
      const camPos = camera.getWorldPosition(new THREE.Vector3())
      for (const e of rt.entries) {
        if (!e.device || e.id === rt.focus) continue
        const a = new THREE.Vector3(...e.anchor)
        const dir = a.clone().sub(camPos)
        const dist = dir.length()
        if (dist < 0.3) continue
        ray.set(camPos, dir.divideScalar(dist))
        ray.far = dist - 0.25
        for (const h of ray.intersectObjects(blockers.current, false)) {
          const mesh = h.object as THREE.Mesh
          const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material
          if (!mat || !mat.visible || mat.colorWrite === false || mat.transparent || mat.opacity < 0.9) continue
          let vis = true
          for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (!p.visible) { vis = false; break }
          if (!vis) continue
          const owner = ownerOf(mesh)
          // benda tipis atau hiasan (jalur kabel, kamera, manusia) tidak dihitung menutupi
          if (owner === e.device || (owner && FADEABLE.has(owner))) continue
          next.add(e.id)
          break
        }
      }
      hidden.current = next
    }
    // ukur sekali per perubahan isi
    if (rt.dirty) {
      for (const e of rt.entries) {
        const el = rt.els.get(e.id)
        if (!el) continue
        el.classList.remove('is-short')
        const w = el.offsetWidth
        const h = el.offsetHeight
        el.classList.add('is-short')
        const ws = el.offsetWidth
        const hs = el.offsetHeight
        el.classList.remove('is-short')
        if (w > 0) rt.sizes.set(e.id, { w, h, ws, hs })
      }
      rt.dirty = rt.sizes.size === 0 && rt.entries.length > 0
    }
    const items = rt.entries.map((e) => {
      v.set(...e.anchor).project(camera)
      const visible = v.z < 1 && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15
      const dist = camera.position.distanceTo(new THREE.Vector3(...e.anchor))
      return { e, ax: ((v.x + 1) / 2) * W, ay: ((1 - v.y) / 2) * H, visible, dist }
    })
    items.sort((a, b) => {
      const fa = a.e.id === rt.focus ? 1 : 0
      const fb = b.e.id === rt.focus ? 1 : 0
      if (fa !== fb) return fb - fa
      if (a.e.priority !== b.e.priority) return b.e.priority - a.e.priority
      return a.dist - b.dist
    })
    // kamera jauh dari baris rak: label rak satu per satu diganti satu label per baris,
    // kecuali rak yang dipilih atau yang sedang bermasalah. Saat kamera mendekat, label rak kembali.
    const rowFar: Record<string, boolean> = {}
    for (const e of rt.entries) if (e.rowGroup) rowFar[e.rowGroup] = camera.position.distanceTo(new THREE.Vector3(...e.anchor)) > ROW_FAR
    const placed: Rect[] = [...reserved.current]
    const signs: Rect[] = []
    // tulisan besar di lantai lorong (LORONG DINGIN / LORONG PANAS) dianggap terisi, supaya label tidak menutupinya
    if (camera.position.y > 0.6) {
      for (const z of FLOOR_SIGN_Z) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, ok = true
        for (const [dx, dz] of [[-1.25, -0.25], [1.25, -0.25], [-1.25, 0.25], [1.25, 0.25]]) {
          v.set(-1.15 + dx, 0.01, z + dz).project(camera)
          if (v.z >= 1) { ok = false; break }
          const sx = ((v.x + 1) / 2) * W
          const sy = ((1 - v.y) / 2) * H
          x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
        }
        // hanya bila tulisannya cukup besar untuk dibaca dan masih di layar
        if (ok && x1 - x0 > 60 && x1 > 0 && x0 < W && y1 > 0 && y0 < H) {
          placed.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
          signs.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
        }
      }
    }
    for (const it of items) {
      const el = rt.els.get(it.e.id)
      const line = rt.lines.get(it.e.id)
      const dot = rt.dots.get(it.e.id)
      const sz = rt.sizes.get(it.e.id)
      if (!el || !line || !dot) continue
      const isFocus = it.e.id === rt.focus
      const groupedAway = !isFocus && (
        (it.e.rowGroup && !rowFar[it.e.rowGroup]) ||
        (it.e.rackRow && rowFar[it.e.rackRow] && (!it.e.status || it.e.status === 'normal'))
      )
      const tooFar = groupedAway || (!isFocus && it.dist > (MAX_DIST[it.e.priority] ?? Infinity))
      const underPanel = !isFocus && covers.current.some((p) => it.ax > p.x - 4 && it.ax < p.x + p.w && it.ay > p.y && it.ay < p.y + p.h)
      if (!it.visible || !sz || tooFar || underPanel || hidden.current.has(it.e.id)) {
        el.style.transform = 'translate(-9999px,-9999px)'
        line.setAttribute('visibility', 'hidden')
        dot.setAttribute('visibility', 'hidden')
        continue
      }
      let chosen: Rect | null = null
      let short = false
      // garis penunjuk juga sebaiknya tidak melintasi tulisan lantai; bila tidak ada tempat lain, baru boleh
      const crossesSign = (r: Rect) => {
        if (!signs.length) return false
        const bx = Math.min(Math.max(it.ax, r.x + 6), r.x + r.w - 6)
        const by = it.ay < r.y ? r.y : it.ay > r.y + r.h ? r.y + r.h : r.y + r.h / 2
        for (let k = 1; k < 16; k++) {
          const px = it.ax + ((bx - it.ax) * k) / 16
          const py = it.ay + ((by - it.ay) * k) / 16
          if (signs.some((g) => px > g.x + 2 && px < g.x + g.w - 2 && py > g.y + 1 && py < g.y + g.h - 1)) return true
        }
        return false
      }
      for (const strict of [true, false]) {
        for (const useShort of [false, true]) {
          const w = useShort ? sz.ws : sz.w
          const h = useShort ? sz.hs : sz.h
          const cands: Array<[number, number]> = []
          for (let lvl = 0; lvl < 3; lvl++) {
            const y = it.ay - 16 - h - lvl * (h + 6)
            cands.push([it.ax - w / 2, y], [it.ax + 10, y], [it.ax - w - 10, y])
          }
          cands.push([it.ax - w / 2, it.ay + 16], [it.ax + 14, it.ay - h / 2], [it.ax - w - 14, it.ay - h / 2])
          for (const [x, y] of cands) {
            const r = { x: Math.min(Math.max(x, 6), W - w - 6), y: Math.min(Math.max(y, 6), H - h - 6), w, h }
            if (!placed.some((p) => overlaps(r, p)) && (!strict || !crossesSign(r))) { chosen = r; short = useShort; break }
          }
          if (chosen) break
        }
        if (chosen) break
      }
      if (!chosen && isFocus) {
        // label yang sedang dipilih: cari tempat kosong terdekat di mana saja di layar (layar sempit dengan panel terbuka)
        const w = sz.w
        const h = sz.h
        let best = Infinity
        for (let y = 6; y <= H - h - 6; y += 6) {
          for (let x = 6; x <= W - w - 6; x += 6) {
            const r = { x, y, w, h }
            if (placed.some((p) => overlaps(r, p))) continue
            const dx = Math.min(Math.max(it.ax, x), x + w) - it.ax
            const dy = Math.min(Math.max(it.ay, y), y + h) - it.ay
            const d = dx * dx + dy * dy
            if (d < best) { best = d; chosen = r }
          }
        }
      }
      if (!chosen && isFocus) {
        // tetap tidak ada tempat: label yang dipilih tampil di posisi dasarnya (label lain menyingkir karena dipasang belakangan)
        const w = sz.w
        const h = sz.h
        chosen = { x: Math.min(Math.max(it.ax - w / 2, 6), W - w - 6), y: Math.min(Math.max(it.ay - 16 - h, 6), H - h - 6), w, h }
      }
      if (!chosen) {
        // tidak ada tempat kosong: sembunyikan daripada menumpuk
        el.style.transform = 'translate(-9999px,-9999px)'
        line.setAttribute('visibility', 'hidden')
        dot.setAttribute('visibility', 'hidden')
        continue
      }
      placed.push(chosen)
      el.classList.toggle('is-short', short)
      el.style.transform = `translate(${Math.round(chosen.x)}px, ${Math.round(chosen.y)}px)`
      // garis penunjuk dari titik perangkat ke tepi label terdekat
      const bx = Math.min(Math.max(it.ax, chosen.x + 6), chosen.x + chosen.w - 6)
      const by = it.ay < chosen.y ? chosen.y : it.ay > chosen.y + chosen.h ? chosen.y + chosen.h : chosen.y + chosen.h / 2
      line.setAttribute('visibility', 'visible')
      line.setAttribute('x1', String(it.ax))
      line.setAttribute('y1', String(it.ay))
      line.setAttribute('x2', String(bx))
      line.setAttribute('y2', String(by))
      dot.setAttribute('visibility', 'visible')
      dot.setAttribute('cx', String(it.ax))
      dot.setAttribute('cy', String(it.ay))
    }
  })
  return null
}

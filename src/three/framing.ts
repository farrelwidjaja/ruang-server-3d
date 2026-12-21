// Menghitung posisi kamera untuk menyorot satu atau beberapa perangkat:
// subjek utuh, di tengah area layar yang tidak tertutup panel, dan tidak terhalang dinding atau benda lain.
import * as THREE from 'three'
import { DEVICE_MAP, type V3 } from '../data/devices.ts'

export type Rect = { x0: number; y0: number; x1: number; y1: number }

/** Benda yang boleh dibuat transparan sementara bila menghalangi subjek. */
export const FADEABLE = new Set(['tray', 'smoke', 'cctv-1', 'cctv-2', 'orang', 'door', 'fire', 'gardu'])

/** Nama perangkat pemilik sebuah objek 3D (berjalan naik ke induknya). */
export function ownerOf(o: THREE.Object3D | null): string | null {
  let p = o
  while (p) {
    if (p.name && (DEVICE_MAP[p.name] || p.name === 'gardu')) return p.name
    p = p.parent
  }
  return null
}

function isVisible(o: THREE.Object3D) {
  let p: THREE.Object3D | null = o
  while (p) { if (!p.visible) return false; p = p.parent }
  return true
}

/** Kotak pembatas dunia dari kotak-pilih (HitBox) setiap perangkat. */
export function deviceBoxes(scene: THREE.Scene) {
  scene.updateMatrixWorld()
  const boxes = new Map<string, THREE.Box3>()
  scene.traverse((o) => {
    const id = o.userData.hitFor as string | undefined
    if (!id) return
    const b = new THREE.Box3().setFromObject(o)
    const prev = boxes.get(id)
    boxes.set(id, prev ? prev.union(b) : b)
  })
  return boxes
}

interface Obstacle { mesh: THREE.Mesh; owner: string | null; wallNormal?: THREE.Vector3 }

function collectObstacles(scene: THREE.Scene): Obstacle[] {
  const list: Obstacle[] = []
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || o.userData.noRay || (m as unknown as { isLineSegments2?: boolean }).isLineSegments2) return
    if ((o as THREE.InstancedMesh).isInstancedMesh) return
    if (!isVisible(o)) return
    let inLayer = false
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name === '__layers') { inLayer = true; break }
    if (inLayer) return
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material & { opacity: number }
    if (!mat || mat.colorWrite === false) return
    const owner = ownerOf(o)
    const saved = mat.userData.fadeSaved as { transparent: boolean; opacity: number } | undefined
    const baseTransparent = saved ? saved.transparent && saved.opacity < 0.6 : mat.transparent && mat.opacity < 0.6
    const wall = !!o.userData.wall
    if (baseTransparent && !wall) return
    const ob: Obstacle = { mesh: m, owner }
    if (wall) ob.wallNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion()))
    list.push(ob)
  })
  return list
}

export interface FrameArgs {
  scene: THREE.Scene
  fov: number
  W: number
  H: number
  free: Rect
  ids: string[]
  /** Kotak subjek khusus (untuk tampilan menyeluruh). */
  box?: THREE.Box3
  prefer?: { pos: V3; target: V3 }
  /** Bagian area bebas yang boleh diisi subjek (0..1). */
  fill?: number
  /** Cari sudut lain bila terhalang. */
  avoid?: boolean
}

export interface FrameResult {
  pos: V3
  target: V3
  fade: string[]
  blocked: number
  foreground: number
  tried: number
}

/** Geser pusat proyeksi supaya titik target jatuh di tengah area bebas. */
export function viewOffsetFor(W: number, H: number, free: Rect) {
  return { x: W / 2 - (free.x0 + free.x1) / 2, y: H / 2 - (free.y0 + free.y1) / 2 }
}

export function computeFrame(a: FrameArgs): FrameResult | null {
  const { scene, W, H, free } = a
  const fill = a.fill ?? 0.62
  const boxes = deviceBoxes(scene)
  let box = a.box?.clone() ?? null
  for (const id of a.ids) {
    const b = boxes.get(id)
    if (b) box = box ? box.union(b) : b.clone()
  }
  if (!box || box.isEmpty()) return null
  const center = box.getCenter(new THREE.Vector3())
  const subjects = new Set(a.ids)

  // arah pandang yang disukai
  const pref = a.prefer ?? DEVICE_MAP[a.ids[0]]?.view
  const pdir = pref ? new THREE.Vector3(pref.pos[0] - pref.target[0], pref.pos[1] - pref.target[1], pref.pos[2] - pref.target[2]).normalize() : new THREE.Vector3(0.45, 0.6, 0.66).normalize()
  const az0 = Math.atan2(pdir.x, pdir.z)
  // pandangan tegak dari atas (misalnya lorong) boleh hampir lurus ke bawah
  const topDown = pdir.y > 0.97
  const elMax = topDown ? 1.52 : 1.45
  const el0 = THREE.MathUtils.clamp(Math.asin(pdir.y), 0.2, elMax)

  const cam = new THREE.PerspectiveCamera(a.fov, W / H, 0.1, 200)
  const off = viewOffsetFor(W, H, free)
  cam.setViewOffset(W, H, off.x, off.y, W, H)
  cam.updateProjectionMatrix()
  const cx = (free.x0 + free.x1) / 2
  const cy = (free.y0 + free.y1) / 2
  const hw = ((free.x1 - free.x0) / 2) * fill
  const hh = ((free.y1 - free.y0) / 2) * fill
  const corners = Array.from({ length: 8 }, (_, k) => new THREE.Vector3(k & 1 ? box!.max.x : box!.min.x, k & 2 ? box!.max.y : box!.min.y, k & 4 ? box!.max.z : box!.min.z))
  const v = new THREE.Vector3()

  const place = (dir: THREE.Vector3, d: number) => {
    cam.position.copy(center).addScaledVector(dir, d)
    cam.lookAt(center)
    cam.updateMatrixWorld()
  }
  const fits = (dir: THREE.Vector3, d: number) => {
    place(dir, d)
    for (const c of corners) {
      v.copy(c).applyMatrix4(cam.matrixWorldInverse)
      if (v.z > -0.15) return false
      v.applyMatrix4(cam.projectionMatrix)
      const px = (v.x + 1) * 0.5 * W
      const py = (1 - v.y) * 0.5 * H
      if (Math.abs(px - cx) > hw || Math.abs(py - cy) > hh) return false
    }
    return true
  }
  const fitDistance = (dir: THREE.Vector3) => {
    let lo = 0.5
    let hi = 60
    if (!fits(dir, hi)) return hi
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2
      if (fits(dir, mid)) hi = mid
      else lo = mid
    }
    return Math.max(hi, 1.8)
  }

  const obstacles = a.avoid === false ? [] : collectObstacles(scene)
  const meshes = obstacles.map((o) => o.mesh)
  const info = new Map<THREE.Object3D, Obstacle>()
  obstacles.forEach((o) => info.set(o.mesh, o))
  const ray = new THREE.Raycaster()

  // titik-titik contoh pada subjek: tengah, sudut yang ditarik ke dalam, dan tengah tiap sisi
  const samples: THREE.Vector3[] = [center.clone()]
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5)
  for (let k = 0; k < 8; k++) samples.push(new THREE.Vector3(center.x + (k & 1 ? 1 : -1) * half.x * 0.7, center.y + (k & 2 ? 1 : -1) * half.y * 0.7, center.z + (k & 4 ? 1 : -1) * half.z * 0.7))
  for (const ax of ['x', 'y', 'z'] as const) for (const s of [-1, 1]) {
    const p = center.clone()
    p[ax] += s * half[ax] * 0.85
    samples.push(p)
  }

  const otherBoxes = [...boxes.entries()].filter(([id]) => !subjects.has(id) && !DEVICE_MAP[id]?.kind.startsWith('aisle')).map(([, b]) => b.clone().expandByScalar(0.25))

  // rak di baris seberang boleh dibuat transparan supaya rak yang dibahas terlihat dari depan, bukan dari atas
  // hanya rak di baris seberang; tetangga sebaris tetap utuh supaya konteks ruangan tidak hilang
  const subjectRows = new Set([...subjects].filter((id) => id.startsWith('rak-')).map((id) => id[4]))
  const canFade = (owner: string) =>
    FADEABLE.has(owner) || (owner.startsWith('rak-') && subjectRows.size > 0 && !subjectRows.has(owner[4]))

  const firstBlocker = (origin: THREE.Vector3, target: THREE.Vector3, fade: Set<string>, far: number) => {
    const dir = target.clone().sub(origin)
    const dist = dir.length()
    dir.divideScalar(dist)
    ray.set(origin, dir)
    ray.far = Math.min(far, dist - 0.04)
    for (const h of ray.intersectObjects(meshes, false)) {
      const ob = info.get(h.object)!
      if (ob.wallNormal && ob.wallNormal.dot(dir) > 0) continue // sisi belakang dinding tidak terlihat
      if (ob.owner && subjects.has(ob.owner)) return null
      if (ob.owner && canFade(ob.owner)) { fade.add(ob.owner); continue }
      return ob.owner ?? 'dinding'
    }
    return null
  }

  const evaluate = (dir: THREE.Vector3) => {
    const d = fitDistance(dir)
    const pos = center.clone().addScaledVector(dir, d)
    const fade = new Set<string>()
    if (pos.y < 0.5) return { pos, d, fade, blocked: 1, fg: 1, bad: true }
    if (otherBoxes.some((b) => b.containsPoint(pos))) return { pos, d, fade, blocked: 1, fg: 1, bad: true }
    if (!meshes.length) return { pos, d, fade, blocked: 0, fg: 0, bad: false }
    let blocked = 0
    for (const s of samples) if (firstBlocker(pos, s, fade, Infinity)) blocked++
    // penghalang di depan subjek yang menutupi sebagian besar layar
    place(dir, d)
    let fg = 0
    let n = 0
    const ndc = new THREE.Vector2()
    for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 6; gx++) {
      const px = cx - hw * 1.3 + ((gx + 0.5) / 6) * hw * 2.6
      const py = cy - hh * 1.3 + ((gy + 0.5) / 4) * hh * 2.6
      ndc.set((px / W) * 2 - 1, -((py / H) * 2 - 1))
      ray.setFromCamera(ndc, cam)
      const far = d * 0.78
      const p2 = ray.ray.at(far, new THREE.Vector3())
      n++
      if (firstBlocker(pos, p2, fade, far)) fg++
    }
    return { pos, d, fade, blocked: blocked / samples.length, fg: fg / n, bad: false }
  }

  // kandidat arah: mulai dari yang paling mirip arah yang disukai
  const cands: Array<{ az: number; el: number; cost: number }> = []
  const dAz = [0, 20, -20, 40, -40, 65, -65, 90, -90, 130, -130, 180]
  const dEl = [0, 15, 30, -10, 45]
  for (const da of dAz) for (const de of dEl) {
    const el = THREE.MathUtils.clamp(el0 + THREE.MathUtils.degToRad(de), 0.12, Math.max(1.48, elMax))
    cands.push({ az: az0 + THREE.MathUtils.degToRad(da), el, cost: Math.abs(da) + Math.abs(de) * 0.8 })
  }
  cands.sort((p, q) => p.cost - q.cost)

  let best: { pos: THREE.Vector3; fade: Set<string>; blocked: number; fg: number; score: number } | null = null
  let tried = 0
  // tampak atas tidak diputar mencari sudut lain: dari atas, rak tidak menutupi lantai lorong, dan arah utara tetap di atas layar
  for (const c of a.avoid === false || topDown ? cands.slice(0, 1) : cands) {
    const dir = new THREE.Vector3(Math.sin(c.az) * Math.cos(c.el), Math.sin(c.el), Math.cos(c.az) * Math.cos(c.el))
    const r = evaluate(dir)
    tried++
    if (r.bad) continue
    // benda yang dibuat transparan diberi bobot cukup besar: sudut yang sedikit lebih tinggi dan melihat dari atas
    // baris seberang lebih mudah dipahami daripada sudut rendah yang menembus rak dan orang yang dibuat tembus pandang
    const score = r.blocked * 100 + r.fg * 60 + c.cost * 0.25 + r.fade.size * 6
    if (!best || score < best.score) best = { pos: r.pos, fade: r.fade, blocked: r.blocked, fg: r.fg, score }
    if (r.blocked === 0 && r.fg <= 0.05 && r.fade.size === 0) break
  }
  if (!best) return null
  return {
    pos: [best.pos.x, best.pos.y, best.pos.z],
    target: [center.x, center.y, center.z],
    fade: [...best.fade],
    blocked: best.blocked,
    foreground: best.fg,
    tried,
  }
}

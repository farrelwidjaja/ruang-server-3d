// Perender perangkat lunak (tanpa WebGL) khusus untuk mode uji.
// Tujuannya memeriksa framing kamera, halangan, dan label di browser yang tidak punya WebGL.
// Hasilnya mendekati tampilan asli: bentuk, urutan kedalaman, tekstur, dan warna dasar sama,
// tetapi bayangan dan pantulan tidak digambar.
import * as THREE from 'three'

type TexData = { w: number; h: number; data: Uint8ClampedArray | Uint8Array; version: number }
type Item = {
  obj: THREE.Object3D
  geo: THREE.BufferGeometry
  mat: THREE.Material
  start: number
  count: number
  mats: THREE.Matrix4[]
  id: number
  dist: number
}

const S2L = new Float32Array(256)
for (let i = 0; i < 256; i++) {
  const c = i / 255
  S2L[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
const L2S = new Uint8ClampedArray(4096)
for (let i = 0; i < 4096; i++) {
  const c = i / 4095
  L2S[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055))
}
const toS = (v: number) => L2S[v <= 0 ? 0 : v >= 1 ? 4095 : (v * 4095) | 0]

const texCache = new WeakMap<THREE.Texture, TexData>()
function texData(t: THREE.Texture): TexData | null {
  const img = t.image as { data?: Uint8Array; width?: number; height?: number } | HTMLCanvasElement | HTMLImageElement | undefined
  if (!img || !(img as { width?: number }).width) return null
  const c = texCache.get(t)
  if (c && c.version === t.version) return c
  let d: TexData | null = null
  const anyImg = img as { data?: Uint8Array; width: number; height: number }
  if (anyImg.data) d = { w: anyImg.width, h: anyImg.height, data: anyImg.data, version: t.version }
  else {
    let ctx: CanvasRenderingContext2D | null = null
    if (img instanceof HTMLCanvasElement) ctx = img.getContext('2d')
    if (!ctx) {
      const cv = document.createElement('canvas')
      cv.width = anyImg.width
      cv.height = anyImg.height
      ctx = cv.getContext('2d')
      ctx?.drawImage(img as CanvasImageSource, 0, 0)
    }
    if (!ctx) return null
    d = { w: anyImg.width, h: anyImg.height, data: ctx.getImageData(0, 0, anyImg.width, anyImg.height).data, version: t.version }
  }
  texCache.set(t, d)
  return d
}

function neutral(c: number[]) {
  const x = Math.min(c[0], c[1], c[2])
  const off = x < 0.08 ? x - 6.25 * x * x : 0.04
  c[0] -= off; c[1] -= off; c[2] -= off
  const peak = Math.max(c[0], c[1], c[2])
  const start = 0.76
  if (peak < start) return
  const d = 1 - start
  const np = 1 - (d * d) / (peak + d - start)
  const k = np / peak
  c[0] *= k; c[1] *= k; c[2] *= k
  const g = 1 - 1 / (0.15 * (peak - np) + 1)
  c[0] += (np - c[0]) * g; c[1] += (np - c[1]) * g; c[2] += (np - c[2]) * g
}

export type Measure = { visiblePx: number; totalPx: number; minX: number; minY: number; maxX: number; maxY: number }

/** Dipanggil untuk menentukan perangkat pemilik sebuah objek (nama grup Selectable). */
let ownerOf: (o: THREE.Object3D) => string | null = (o) => {
  let p: THREE.Object3D | null = o
  while (p) { if (p.userData?.deviceId) return p.userData.deviceId as string; p = p.parent }
  return null
}
export function setOwnerResolver(fn: typeof ownerOf) { ownerOf = fn }

export class SoftRenderer {
  domElement: HTMLCanvasElement
  shadowMap = { enabled: false, type: THREE.PCFShadowMap, needsUpdate: false, autoUpdate: true }
  toneMapping: THREE.ToneMapping = THREE.NeutralToneMapping
  toneMappingExposure = 1
  outputColorSpace: THREE.ColorSpace = THREE.SRGBColorSpace
  info = { render: { frame: 0, calls: 0, triangles: 0 }, memory: {}, reset() {} }
  autoClear = true
  /** Selang minimal antar-render ulang kalau kamera tidak bergerak (ms). */
  idleMs = 1500
  private ctx: CanvasRenderingContext2D
  private W = 1
  private H = 1
  private img: ImageData | null = null
  private depth = new Float32Array(1)
  private ids = new Int32Array(1)
  private idNames: string[] = []
  private idIndex = new Map<string, number>()
  private lastKey = ''
  private lastTime = 0
  private force = true
  private lastScene: THREE.Scene | null = null
  private lastCamera: THREE.Camera | null = null
  lastMs = 0

  constructor(canvas: HTMLCanvasElement) {
    this.domElement = canvas
    this.ctx = canvas.getContext('2d')!
  }

  setPixelRatio() {}
  getPixelRatio() { return 1 }
  setSize(w: number, h: number, updateStyle = true) {
    this.W = Math.max(1, Math.floor(w))
    this.H = Math.max(1, Math.floor(h))
    this.domElement.width = this.W
    this.domElement.height = this.H
    if (updateStyle) { this.domElement.style.width = `${w}px`; this.domElement.style.height = `${h}px` }
    this.img = this.ctx.createImageData(this.W, this.H)
    this.depth = new Float32Array(this.W * this.H)
    this.ids = new Int32Array(this.W * this.H)
    this.force = true
  }
  getSize(t: THREE.Vector2) { return t.set(this.W, this.H) }
  getDrawingBufferSize(t: THREE.Vector2) { return t.set(this.W, this.H) }
  /** Adegan yang terakhir digambar (untuk halaman uji). */
  get scene() { return this.lastScene }
  setClearColor() {}
  clear() {}
  dispose() {}
  compile() {}
  getContext() { return null }
  /** Minta render ulang pada bingkai berikutnya. */
  invalidate() { this.force = true }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.lastScene = scene
    this.lastCamera = camera
    camera.updateMatrixWorld()
    const key = camera.matrixWorld.elements.map((v) => v.toFixed(3)).join(',') + '|' + camera.projectionMatrix.elements.map((v) => v.toFixed(4)).join(',')
    const now = performance.now()
    if (!this.force && key === this.lastKey && now - this.lastTime < this.idleMs) return
    // saat kamera sedang terbang, tunggu sampai berhenti sebentar supaya tidak menggambar setiap langkah
    if (!this.force && key !== this.lastKey && now - this.lastTime < 250) return
    this.force = false
    this.lastKey = key
    const t0 = performance.now()
    this.draw(scene, camera)
    this.lastMs = performance.now() - t0
    this.lastTime = performance.now()
    this.info.render.frame++
  }

  /** Render sekarang juga (dipakai halaman uji). */
  renderNow() {
    if (this.lastScene && this.lastCamera) { this.force = true; this.render(this.lastScene, this.lastCamera) }
  }

  private idOf(o: THREE.Object3D) {
    const name = ownerOf(o)
    if (!name) return -1
    let i = this.idIndex.get(name)
    if (i === undefined) { i = this.idNames.length; this.idNames.push(name); this.idIndex.set(name, i) }
    return i
  }

  private draw(scene: THREE.Scene, camera: THREE.Camera) {
    const { W, H } = this
    const img = this.img!
    const px = img.data
    const depth = this.depth
    const ids = this.ids
    // latar
    const bg = scene.background instanceof THREE.Color ? scene.background : new THREE.Color('#cfd6dd')
    const br = toS(bg.r), bgG = toS(bg.g), bb = toS(bg.b)
    for (let i = 0, n = W * H; i < n; i++) {
      const k = i * 4
      px[k] = br; px[k + 1] = bgG; px[k + 2] = bb; px[k + 3] = 255
      depth[i] = Infinity
      ids[i] = -1
    }
    scene.updateMatrixWorld()
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)

    // lampu
    const lights = { amb: [0, 0, 0], hemi: [] as { sky: THREE.Color; ground: THREE.Color; i: number }[], dir: [] as { d: THREE.Vector3; c: THREE.Color; i: number }[] }
    scene.traverseVisible((o) => {
      const l = o as THREE.Light
      if (!l.isLight) return
      if ((l as THREE.AmbientLight).isAmbientLight) { lights.amb[0] += l.color.r * l.intensity; lights.amb[1] += l.color.g * l.intensity; lights.amb[2] += l.color.b * l.intensity }
      else if ((l as THREE.HemisphereLight).isHemisphereLight) lights.hemi.push({ sky: l.color, ground: (l as THREE.HemisphereLight).groundColor, i: l.intensity })
      else if ((l as THREE.DirectionalLight).isDirectionalLight) {
        const dl = l as THREE.DirectionalLight
        const p = new THREE.Vector3().setFromMatrixPosition(dl.matrixWorld)
        const t = new THREE.Vector3().setFromMatrixPosition(dl.target.matrixWorld)
        lights.dir.push({ d: p.sub(t).normalize(), c: dl.color, i: dl.intensity })
      }
    })

    // kumpulkan objek
    const opaque: Item[] = []
    const transparent: Item[] = []
    const lines: Item[] = []
    const outlines: { mesh: THREE.Mesh; color: THREE.Color; px: number }[] = []
    const tmpV = new THREE.Vector3()
    scene.traverseVisible((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh && !(o as THREE.Line).isLine) return
      const geo = mesh.geometry as THREE.BufferGeometry
      if (!geo || !geo.attributes) return
      const matsRaw = mesh.material as THREE.Material | THREE.Material[]
      const id = this.idOf(o)
      const dist = tmpV.setFromMatrixPosition(o.matrixWorld).distanceTo(camPos)
      const isLine2 = (geo as unknown as { isLineSegmentsGeometry?: boolean }).isLineSegmentsGeometry || (geo.attributes as Record<string, unknown>).instanceStart
      if (isLine2) {
        const m = Array.isArray(matsRaw) ? matsRaw[0] : matsRaw
        if (m.visible) lines.push({ obj: o, geo, mat: m, start: 0, count: 0, mats: [o.matrixWorld], id, dist })
        return
      }
      const list: Array<[THREE.Material, number, number]> = []
      const indexCount = geo.index ? geo.index.count : geo.attributes.position.count
      if (Array.isArray(matsRaw)) {
        for (const g of geo.groups) { const m = matsRaw[g.materialIndex ?? 0]; if (m) list.push([m, g.start, g.count]) }
      } else list.push([matsRaw, geo.drawRange.start, Math.min(indexCount, geo.drawRange.count)])
      let mats: THREE.Matrix4[] = [o.matrixWorld]
      const inst = o as THREE.InstancedMesh
      if (inst.isInstancedMesh) {
        mats = []
        const m = new THREE.Matrix4()
        for (let k = 0; k < inst.count; k++) { inst.getMatrixAt(k, m); mats.push(new THREE.Matrix4().multiplyMatrices(o.matrixWorld, m)) }
      }
      for (const [m, start, count] of list) {
        if (!m || !m.visible) continue
        if (m.type === 'ShaderMaterial' || (m as THREE.ShaderMaterial).isShaderMaterial) {
          // garis tepi seleksi (drei Outlines): digambar belakangan dari bentuk induknya
          const u = (m as THREE.ShaderMaterial).uniforms
          const parent = o.parent as THREE.Mesh
          if (u && u.color && parent && parent.isMesh) outlines.push({ mesh: parent, color: u.color.value as THREE.Color, px: (u.thickness?.value as number) ?? 3 })
          continue
        }
        if (m.colorWrite === false) continue
        const item: Item = { obj: o, geo, mat: m, start, count, mats, id, dist }
        if ((o as THREE.Line).isLine) lines.push(item)
        else if (m.transparent || m.opacity < 1) transparent.push(item)
        else opaque.push(item)
      }
    })
    transparent.sort((a, b) => b.dist - a.dist)
    for (const it of opaque) this.drawMesh(it, vp, lights, false)
    // sama seperti three.js: renderOrder lebih dulu, lalu jarak (jauh ke dekat)
    const late = [...transparent, ...lines].sort((a, b) => (a.obj.renderOrder - b.obj.renderOrder) || (b.dist - a.dist))
    for (const it of late) {
      if ((it.obj as THREE.Line).isLine || lines.includes(it)) this.drawLine(it, vp)
      else this.drawMesh(it, vp, lights, true)
    }
    for (const o of outlines) this.drawOutline(o.mesh, vp, o.color, Math.max(2, Math.round(o.px)))
    this.ctx.putImageData(img, 0, 0)
  }

  // ---------------------------------------------------------------- segitiga
  private drawMesh(it: Item, vp: THREE.Matrix4, lights: { amb: number[]; hemi: { sky: THREE.Color; ground: THREE.Color; i: number }[]; dir: { d: THREE.Vector3; c: THREE.Color; i: number }[] }, blend: boolean) {
    const mat = it.mat as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial
    const geo = it.geo
    const pos = geo.attributes.position
    const nor = geo.attributes.normal
    const uv = geo.attributes.uv
    const index = geo.index
    const lit = !(mat as THREE.MeshBasicMaterial).isMeshBasicMaterial
    const map = mat.map ?? null
    const td = map ? texData(map) : null
    if (map && map.matrixAutoUpdate) map.updateMatrix()
    const tm = map ? map.matrix.elements : null
    const color = mat.color ?? new THREE.Color(1, 1, 1)
    const cr = color.r, cg = color.g, cb = color.b
    const metal = lit ? (mat.metalness ?? 0) : 0
    const em = mat.emissive
    const ei = mat.emissiveIntensity ?? 1
    const er = em ? em.r * ei : 0, eg = em ? em.g * ei : 0, eb = em ? em.b * ei : 0
    const opacity = mat.opacity ?? 1
    const toneMapped = mat.toneMapped !== false
    const side = mat.side
    const depthTest = mat.depthTest !== false
    const depthWrite = blend ? mat.depthWrite !== false && opacity >= 0.99 : mat.depthWrite !== false
    const alphaTest = mat.alphaTest ?? 0
    const nVert = pos.count
    const clip = new Float64Array(nVert * 4)
    const irr = new Float32Array(nVert * 3)
    const uvs = uv ? new Float32Array(nVert * 2) : null
    const nm = new THREE.Matrix3()
    const v = new THREE.Vector4()
    const n = new THREE.Vector3()
    const { W, H } = this
    const px = this.img!.data
    const depth = this.depth
    const ids = this.ids
    const rgb = [0, 0, 0]
    for (const mw of it.mats) {
      const mvp = new THREE.Matrix4().multiplyMatrices(vp, mw)
      nm.getNormalMatrix(mw)
      const flip = mw.determinant() < 0
      for (let i = 0; i < nVert; i++) {
        v.set(pos.getX(i), pos.getY(i), pos.getZ(i), 1).applyMatrix4(mvp)
        clip[i * 4] = v.x; clip[i * 4 + 1] = v.y; clip[i * 4 + 2] = v.z; clip[i * 4 + 3] = v.w
        if (lit) {
          if (nor) n.set(nor.getX(i), nor.getY(i), nor.getZ(i)).applyMatrix3(nm).normalize()
          else n.set(0, 1, 0)
          let r = lights.amb[0], g = lights.amb[1], b = lights.amb[2]
          for (const h of lights.hemi) {
            const t = 0.5 * n.y + 0.5
            r += (h.ground.r + (h.sky.r - h.ground.r) * t) * h.i
            g += (h.ground.g + (h.sky.g - h.ground.g) * t) * h.i
            b += (h.ground.b + (h.sky.b - h.ground.b) * t) * h.i
          }
          for (const dl of lights.dir) {
            const d = Math.max(0, n.dot(dl.d)) * dl.i
            r += dl.c.r * d; g += dl.c.g * d; b += dl.c.b * d
          }
          const k = (1 - metal * 0.85) / Math.PI
          irr[i * 3] = r * k; irr[i * 3 + 1] = g * k; irr[i * 3 + 2] = b * k
        } else { irr[i * 3] = 1; irr[i * 3 + 1] = 1; irr[i * 3 + 2] = 1 }
        if (uvs && uv) {
          let u0 = uv.getX(i), v0 = uv.getY(i)
          if (tm) { const uu = tm[0] * u0 + tm[3] * v0 + tm[6]; const vv = tm[1] * u0 + tm[4] * v0 + tm[7]; u0 = uu; v0 = vv }
          uvs[i * 2] = u0; uvs[i * 2 + 1] = v0
        }
      }
      const end = it.start + it.count
      const triCount = index ? end : Math.min(end, nVert)
      for (let t = it.start; t + 2 < triCount + 0; t += 3) {
        const a = index ? index.getX(t) : t
        const b = index ? index.getX(t + 1) : t + 1
        const c = index ? index.getX(t + 2) : t + 2
        // titik: x y z w ir ig ib u v
        const P = [a, b, c].map((k) => [clip[k * 4], clip[k * 4 + 1], clip[k * 4 + 2], clip[k * 4 + 3], irr[k * 3], irr[k * 3 + 1], irr[k * 3 + 2], uvs ? uvs[k * 2] : 0, uvs ? uvs[k * 2 + 1] : 0])
        // buang segitiga yang jelas di luar layar
        let outL = 0, outR = 0, outB = 0, outT = 0, outN = 0
        for (const p of P) {
          if (p[0] < -p[3]) outL++
          if (p[0] > p[3]) outR++
          if (p[1] < -p[3]) outB++
          if (p[1] > p[3]) outT++
          if (p[2] < -p[3]) outN++
        }
        if (outL === 3 || outR === 3 || outB === 3 || outT === 3 || outN === 3) continue
        let poly = P
        if (outN > 0) poly = this.clipNear(P)
        if (poly.length < 3) continue
        // ke layar
        const S = poly.map((p) => {
          const iw = 1 / p[3]
          return [(p[0] * iw + 1) * 0.5 * W, (1 - p[1] * iw) * 0.5 * H, p[2] * iw, iw, p[4] * iw, p[5] * iw, p[6] * iw, p[7] * iw, p[8] * iw]
        })
        for (let f = 1; f + 1 < S.length; f++) {
          const s0 = S[0], s1 = S[f], s2 = S[f + 1]
          let area = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1])
          if (flip) area = -area
          if (area === 0) continue
          if (side === THREE.FrontSide && area > 0) continue
          if (side === THREE.BackSide && area < 0) continue
          this.rasterTri(s0, s1, s2, (i, w0, w1, w2) => {
            const z = s0[2] * w0 + s1[2] * w1 + s2[2] * w2
            if (z < -1 || z > 1) return
            if (depthTest && z >= depth[i]) return
            const iw = s0[3] * w0 + s1[3] * w1 + s2[3] * w2
            const inv = 1 / iw
            let ar = cr, ag = cg, ab = cb, aa = opacity
            if (td) {
              let uu = (s0[7] * w0 + s1[7] * w1 + s2[7] * w2) * inv
              let vv = (s0[8] * w0 + s1[8] * w1 + s2[8] * w2) * inv
              if (map!.wrapS === THREE.RepeatWrapping) uu -= Math.floor(uu); else uu = Math.min(1, Math.max(0, uu))
              if (map!.wrapT === THREE.RepeatWrapping) vv -= Math.floor(vv); else vv = Math.min(1, Math.max(0, vv))
              const tx = Math.min(td.w - 1, (uu * td.w) | 0)
              const ty = Math.min(td.h - 1, ((map!.flipY ? 1 - vv : vv) * td.h) | 0)
              const k = (ty * td.w + tx) * 4
              ar *= S2L[td.data[k]]; ag *= S2L[td.data[k + 1]]; ab *= S2L[td.data[k + 2]]
              aa *= td.data[k + 3] / 255
            }
            if (aa < 0.004 || aa < alphaTest) return
            rgb[0] = ar * (s0[4] * w0 + s1[4] * w1 + s2[4] * w2) * inv + er
            rgb[1] = ag * (s0[5] * w0 + s1[5] * w1 + s2[5] * w2) * inv + eg
            rgb[2] = ab * (s0[6] * w0 + s1[6] * w1 + s2[6] * w2) * inv + eb
            if (toneMapped) neutral(rgb)
            const k = i * 4
            if (blend && aa < 0.999) {
              px[k] = toS(rgb[0]) * aa + px[k] * (1 - aa)
              px[k + 1] = toS(rgb[1]) * aa + px[k + 1] * (1 - aa)
              px[k + 2] = toS(rgb[2]) * aa + px[k + 2] * (1 - aa)
            } else {
              px[k] = toS(rgb[0]); px[k + 1] = toS(rgb[1]); px[k + 2] = toS(rgb[2])
            }
            if (depthWrite) { depth[i] = z; ids[i] = it.id }
          })
        }
      }
    }
  }

  /** Potong poligon dengan bidang dekat (z >= -w). */
  private clipNear(P: number[][]) {
    const out: number[][] = []
    for (let i = 0; i < P.length; i++) {
      const a = P[i]
      const b = P[(i + 1) % P.length]
      const da = a[2] + a[3]
      const db = b[2] + b[3]
      if (da >= 0) out.push(a)
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db)
        out.push(a.map((v, k) => v + (b[k] - v) * t))
      }
    }
    // jaga agar w tetap positif
    return out.filter((p) => p[3] > 1e-5)
  }

  private rasterTri(a: number[], b: number[], c: number[], frag: (i: number, w0: number, w1: number, w2: number) => void) {
    const { W, H } = this
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])))
    const maxX = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])))
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])))
    const maxY = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])))
    if (minX > maxX || minY > maxY) return
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(area) < 1e-9) return
    const inv = 1 / area
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5
      for (let x = minX; x <= maxX; x++) {
        const pxx = x + 0.5
        const w0 = ((b[0] - pxx) * (c[1] - py) - (c[0] - pxx) * (b[1] - py)) * inv
        const w1 = ((c[0] - pxx) * (a[1] - py) - (a[0] - pxx) * (c[1] - py)) * inv
        const w2 = 1 - w0 - w1
        if (w0 < 0 || w1 < 0 || w2 < 0) continue
        frag(y * W + x, w0, w1, w2)
      }
    }
  }

  // ---------------------------------------------------------------- garis
  private drawLine(it: Item, vp: THREE.Matrix4) {
    const geo = it.geo
    const mat = it.mat as THREE.LineBasicMaterial & { linewidth?: number; dashed?: boolean; dashSize?: number; gapSize?: number }
    const attrs = geo.attributes as Record<string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute>
    const segs: Array<[THREE.Vector3, THREE.Vector3]> = []
    const mw = it.mats[0]
    if (attrs.instanceStart && attrs.instanceEnd) {
      const s = attrs.instanceStart
      const e = attrs.instanceEnd
      const n = (geo as THREE.InstancedBufferGeometry).instanceCount ?? s.count
      for (let i = 0; i < Math.min(n, s.count); i++) {
        segs.push([new THREE.Vector3(s.getX(i), s.getY(i), s.getZ(i)).applyMatrix4(mw), new THREE.Vector3(e.getX(i), e.getY(i), e.getZ(i)).applyMatrix4(mw)])
      }
    } else {
      const p = attrs.position
      const step = (it.obj as THREE.LineSegments).isLineSegments ? 2 : 1
      for (let i = 0; i + 1 < p.count; i += step) segs.push([new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(mw), new THREE.Vector3(p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)).applyMatrix4(mw)])
    }
    const width = Math.max(1.5, mat.linewidth ?? 1)
    const color = mat.color ?? new THREE.Color(1, 1, 1)
    const r = toS(color.r), g = toS(color.g), b = toS(color.b)
    const a = mat.opacity ?? 1
    // garis putus-putus: potong per ruas sesuai panjang garis dan jeda
    let pieces = segs
    if (mat.dashed) {
      pieces = []
      const ds = mat.dashSize ?? 0.2
      const gs = mat.gapSize ?? 0.1
      let phase = 0
      for (const [p, q] of segs) {
        const len = p.distanceTo(q)
        let t = 0
        while (t < len) {
          const inDash = phase < ds
          const step = inDash ? Math.min(ds - phase, len - t) : Math.min(ds + gs - phase, len - t)
          if (inDash) pieces.push([p.clone().lerp(q, t / len), p.clone().lerp(q, (t + step) / len)])
          t += step
          phase = (phase + step) % (ds + gs)
        }
      }
    }
    const px = this.img!.data
    const depth = this.depth
    const { W, H } = this
    for (const [p, q] of pieces) {
      const A = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(vp)
      const B = new THREE.Vector4(q.x, q.y, q.z, 1).applyMatrix4(vp)
      const da = A.z + A.w
      const db = B.z + B.w
      if (da < 0 && db < 0) continue
      if (da < 0) A.lerp(B, da / (da - db))
      else if (db < 0) B.lerp(A, db / (db - da))
      if (A.w <= 1e-5 || B.w <= 1e-5) continue
      const ax = (A.x / A.w + 1) * 0.5 * W, ay = (1 - A.y / A.w) * 0.5 * H, az = A.z / A.w
      const bx = (B.x / B.w + 1) * 0.5 * W, by = (1 - B.y / B.w) * 0.5 * H, bz = B.z / B.w
      let nx = -(by - ay), ny = bx - ax
      const l = Math.hypot(nx, ny) || 1
      nx = (nx / l) * width * 0.5; ny = (ny / l) * width * 0.5
      const q0 = [ax + nx, ay + ny, az], q1 = [bx + nx, by + ny, bz], q2 = [bx - nx, by - ny, bz], q3 = [ax - nx, ay - ny, az]
      const frag = (i: number, w0: number, w1: number, w2: number, t0: number[], t1: number[], t2: number[]) => {
        const z = t0[2] * w0 + t1[2] * w1 + t2[2] * w2
        if (z >= depth[i] + 0.0005) return
        const k = i * 4
        px[k] = r * a + px[k] * (1 - a)
        px[k + 1] = g * a + px[k + 1] * (1 - a)
        px[k + 2] = b * a + px[k + 2] * (1 - a)
      }
      this.rasterTri(q0, q1, q2, (i, w0, w1, w2) => frag(i, w0, w1, w2, q0, q1, q2))
      this.rasterTri(q0, q2, q3, (i, w0, w1, w2) => frag(i, w0, w1, w2, q0, q2, q3))
    }
  }

  // ---------------------------------------------------------------- garis tepi seleksi
  private drawOutline(mesh: THREE.Mesh, vp: THREE.Matrix4, color: THREE.Color, thick: number) {
    const { W, H } = this
    const mask = this.coverMask(mesh, vp, true)
    if (!mask) return
    // lebarkan topeng, lalu warnai tepinya
    const tmp = new Uint8Array(W * H)
    for (let y = 0; y < H; y++) {
      let run = -1e9
      for (let x = 0; x < W; x++) { if (mask[y * W + x]) run = x; if (x - run <= thick) tmp[y * W + x] = 1 }
      run = 1e9
      for (let x = W - 1; x >= 0; x--) { if (mask[y * W + x]) run = x; if (run - x <= thick) tmp[y * W + x] = 1 }
    }
    const dil = new Uint8Array(W * H)
    for (let x = 0; x < W; x++) {
      let run = -1e9
      for (let y = 0; y < H; y++) { if (tmp[y * W + x]) run = y; if (y - run <= thick) dil[y * W + x] = 1 }
      run = 1e9
      for (let y = H - 1; y >= 0; y--) { if (tmp[y * W + x]) run = y; if (run - y <= thick) dil[y * W + x] = 1 }
    }
    const px = this.img!.data
    const r = toS(color.r), g = toS(color.g), b = toS(color.b)
    for (let i = 0; i < W * H; i++) {
      if (dil[i] && !mask[i]) { const k = i * 4; px[k] = r; px[k + 1] = g; px[k + 2] = b }
    }
  }

  /** Piksel layar yang ditutupi permukaan depan sebuah mesh. Dengan depthTest, hanya bagian yang tidak terhalang. */
  private coverMask(mesh: THREE.Mesh, vp: THREE.Matrix4, depthTest: boolean, localDepth?: Float32Array) {
    const geo = mesh.geometry as THREE.BufferGeometry
    const pos = geo.attributes.position
    if (!pos) return null
    const { W, H } = this
    const mask = new Uint8Array(W * H)
    const mvp = new THREE.Matrix4().multiplyMatrices(vp, mesh.matrixWorld)
    const index = geo.index
    const n = index ? index.count : pos.count
    const v = new THREE.Vector4()
    const vert = (k: number) => { v.set(pos.getX(k), pos.getY(k), pos.getZ(k), 1).applyMatrix4(mvp); return [v.x, v.y, v.z, v.w, 0, 0, 0, 0, 0] }
    const depth = this.depth
    for (let t = 0; t + 2 < n; t += 3) {
      const P = [index ? index.getX(t) : t, index ? index.getX(t + 1) : t + 1, index ? index.getX(t + 2) : t + 2].map(vert)
      const poly = P.some((p) => p[2] < -p[3]) ? this.clipNear(P) : P
      if (poly.length < 3) continue
      const S = poly.map((p) => [(p[0] / p[3] + 1) * 0.5 * W, (1 - p[1] / p[3]) * 0.5 * H, p[2] / p[3]])
      for (let f = 1; f + 1 < S.length; f++) {
        const s0 = S[0], s1 = S[f], s2 = S[f + 1]
        this.rasterTri(s0, s1, s2, (i, w0, w1, w2) => {
          const z = s0[2] * w0 + s1[2] * w1 + s2[2] * w2
          if (depthTest && z > depth[i] + 0.002) return
          if (localDepth) { if (z >= localDepth[i]) return; localDepth[i] = z }
          mask[i] = 1
        })
      }
    }
    return mask
  }

  // ---------------------------------------------------------------- pengukuran untuk uji kamera
  /** Hitung seberapa banyak perangkat terlihat di gambar terakhir, dan kotak pembatasnya di layar. */
  measure(deviceId: string, region?: { x0: number; y0: number; x1: number; y1: number }): Measure | null {
    const scene = this.lastScene
    const camera = this.lastCamera
    if (!scene || !camera) return null
    const idx = this.idIndex.get(deviceId)
    const { W, H } = this
    // batas wilayah dibulatkan ke piksel utuh (indeks larik harus bilangan bulat)
    const x0 = Math.floor(region?.x0 ?? 0), y0 = Math.floor(region?.y0 ?? 0), x1 = Math.ceil(region?.x1 ?? W), y1 = Math.ceil(region?.y1 ?? H)
    let visiblePx = 0
    if (idx !== undefined) {
      for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) if (this.ids[y * W + x] === idx) visiblePx++
    }
    // luas tanpa halangan: gambar ulang hanya perangkat ini (tanpa batas layar, supaya yang terpotong tepi ikut terhitung)
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    let totalPx = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    const union = new Uint8Array(W * H)
    scene.traverseVisible((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || ownerOf(o) !== deviceId) return
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material
      if (!mat || mat.colorWrite === false || (mat as THREE.ShaderMaterial).isShaderMaterial || mat.transparent) return
      // kotak pembatas dari titik-titik sudut (termasuk yang di luar layar)
      const geo = m.geometry as THREE.BufferGeometry
      if (!geo.boundingBox) geo.computeBoundingBox()
      const bb = geo.boundingBox!
      for (let k = 0; k < 8; k++) {
        const p = new THREE.Vector3(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld)
        const c = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(vp)
        if (c.w <= 0.01) continue
        const sx = (c.x / c.w + 1) * 0.5 * W
        const sy = (1 - c.y / c.w) * 0.5 * H
        minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy)
      }
      const mask = this.coverMask(m, vp, false)
      if (mask) for (let i = 0; i < mask.length; i++) if (mask[i]) union[i] = 1
    })
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) if (union[y * W + x]) totalPx++
    return { visiblePx, totalPx, minX, minY, maxX, maxY }
  }

  /** Salin gambar terakhir sebagai data URL (untuk gambar kecil di halaman uji). */
  snapshot(scale = 0.25) {
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(this.W * scale))
    c.height = Math.max(1, Math.round(this.H * scale))
    c.getContext('2d')!.drawImage(this.domElement, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  }
}

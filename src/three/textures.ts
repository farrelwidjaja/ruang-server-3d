// Tekstur yang digambar langsung di kanvas: tanpa file gambar dan tanpa unduhan dari luar.
import * as THREE from 'three'
import { RACK_U, UNIT_TYPES, UNIT_KIND_STYLE, type RackDef, type RackUnit } from '../data/racks.ts'

const FONT = '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, sans-serif'

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  // spasi antarkata sedikit dilebarkan supaya tulisan papan nama tidak terbaca menempel
  if ('wordSpacing' in g) (g as CanvasRenderingContext2D & { wordSpacing: string }).wordSpacing = '0.25em'
  return { c, g }
}

function tex(c: HTMLCanvasElement, opts: { repeat?: [number, number]; aniso?: number } = {}) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = opts.aniso ?? 4
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...opts.repeat)
  }
  return t
}

// ---------- lantai ----------
export function floorTileTexture(repeat: [number, number]) {
  const { c, g } = canvas(128, 128)
  g.fillStyle = '#dfe3e8'
  g.fillRect(0, 0, 128, 128)
  g.strokeStyle = '#b8bec7'
  g.lineWidth = 3
  g.strokeRect(1.5, 1.5, 125, 125)
  return tex(c, { repeat, aniso: 8 })
}

export function perforatedTileTexture(repeat: [number, number]) {
  const { c, g } = canvas(128, 128)
  g.fillStyle = '#cfd8e3'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#8fa3ba'
  for (let y = 12; y < 120; y += 10) for (let x = 12; x < 120; x += 10) {
    g.beginPath()
    g.arc(x, y, 2.6, 0, Math.PI * 2)
    g.fill()
  }
  g.strokeStyle = '#a9b4c2'
  g.lineWidth = 3
  g.strokeRect(1.5, 1.5, 125, 125)
  return tex(c, { repeat, aniso: 8 })
}

export function floorTextTexture(text: string, sub: string, tone: 'cold' | 'hot') {
  // papan 2,5 × 0,5 m: keterangan kecil dibuat cukup besar supaya tetap terbaca dari tampak atas
  const { c, g } = canvas(1024, 204)
  const bg = tone === 'cold' ? '#1d5fae' : '#c2410c'
  g.fillStyle = bg
  g.globalAlpha = 0.92
  roundRect(g, 4, 4, 1016, 196, 22)
  g.fill()
  g.globalAlpha = 1
  g.fillStyle = '#ffffff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  // huruf diperkecil bila tulisan lebih lebar dari papan, supaya tidak terpotong di tepi
  const fit = (t: string, weight: number, px: number, y: number) => {
    let size = px
    g.font = `${weight} ${size}px ${FONT}`
    while (g.measureText(t).width > 972 && size > 24) { size -= 2; g.font = `${weight} ${size}px ${FONT}` }
    g.fillText(t, 512, y)
  }
  fit(text, 800, 66, 70)
  fit(sub, 600, 50, 148)
  return tex(c, { aniso: 8 })
}

export function signTexture(lines: string[], opts: { bg?: string; fg?: string; w?: number; h?: number } = {}) {
  const w = opts.w ?? 512
  const h = opts.h ?? 160
  const { c, g } = canvas(w, h)
  g.fillStyle = opts.bg ?? '#ffffff'
  g.fillRect(0, 0, w, h)
  g.fillStyle = opts.fg ?? '#111111'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const size = Math.floor(h / (lines.length + 0.6))
  lines.forEach((l, i) => {
    // perkecil huruf bila teks lebih lebar dari papan, supaya tidak terpotong di tepi
    let px = i === 0 ? size : Math.floor(size * 0.72)
    const weight = i === 0 ? 800 : 600
    g.font = `${weight} ${px}px ${FONT}`
    while (px > 10 && g.measureText(l).width > w * 0.92) {
      px -= 2
      g.font = `${weight} ${px}px ${FONT}`
    }
    g.fillText(l, w / 2, (h / (lines.length + 1)) * (i + 1))
  })
  return tex(c)
}

/** Muka switch utama: deretan port dengan lampu hijau dan nama besar. */
export function switchFaceTexture(label: string) {
  const w = 512
  const h = 80
  const { c, g } = canvas(w, h)
  g.fillStyle = '#1e40af'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#ffffff'
  g.font = `800 30px ${FONT}`
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillText(label, 14, h / 2)
  const x0 = 290
  for (let i = 0; i < 12; i++) {
    const col = i % 6
    const row = Math.floor(i / 6)
    const x = x0 + col * 35
    const y = 14 + row * 30
    g.fillStyle = '#0b1220'
    g.fillRect(x, y, 26, 20)
    g.fillStyle = i % 4 === 3 ? '#facc15' : '#22c55e'
    g.fillRect(x + 2, y + 2, 6, 4)
  }
  return tex(c)
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

// ---------- rak ----------
export const RACK_TEX_W = 256
export const RACK_TEX_H = 840
const U_PX = RACK_TEX_H / RACK_U

function seeded(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

export interface RackFace {
  texture: THREE.CanvasTexture
  draw: (frame: number, downUnits: Set<string>, offline: boolean) => void
}

/** Wajah depan rak: unit server, switch, storage, dan pelat kosong dengan lampu kecil. */
export function rackFrontFace(_rack: RackDef, getUnits: () => RackUnit[]): RackFace {
  const { c, g } = canvas(RACK_TEX_W, RACK_TEX_H)
  const t = tex(c, { aniso: 8 })
  const draw = (frame: number, down: Set<string>, offline: boolean) => {
    const units = getUnits()
    g.fillStyle = '#121418'
    g.fillRect(0, 0, RACK_TEX_W, RACK_TEX_H)
    // pelat kosong untuk semua U lebih dulu
    for (let u = 1; u <= RACK_U; u++) {
      const y = RACK_TEX_H - u * U_PX
      g.fillStyle = '#1b1e23'
      g.fillRect(14, y + 1, RACK_TEX_W - 28, U_PX - 2)
      g.fillStyle = '#23272d'
      for (let x = 40; x < RACK_TEX_W - 40; x += 8) g.fillRect(x, y + U_PX / 2 - 1, 4, 2)
    }
    // rel kiri dan kanan
    g.fillStyle = '#3a3f47'
    g.fillRect(0, 0, 14, RACK_TEX_H)
    g.fillRect(RACK_TEX_W - 14, 0, 14, RACK_TEX_H)
    g.fillStyle = '#5b626c'
    for (let u = 0; u < RACK_U; u++) {
      g.fillRect(5, u * U_PX + U_PX / 2 - 1.5, 4, 3)
      g.fillRect(RACK_TEX_W - 9, u * U_PX + U_PX / 2 - 1.5, 4, 3)
    }
    units.forEach((unit, idx) => drawFrontUnit(g, unit, idx, frame, down.has(unit.id), offline))
    t.needsUpdate = true
  }
  return { texture: t, draw }
}

function led(g: CanvasRenderingContext2D, x: number, y: number, color: string, r = 2.6) {
  g.fillStyle = color
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
}

function drawFrontUnit(g: CanvasRenderingContext2D, unit: RackUnit, idx: number, frame: number, down: boolean, offline: boolean) {
  const type = UNIT_TYPES[unit.type]
  const top = RACK_TEX_H - (unit.bottom + type.size - 1) * U_PX
  const h = type.size * U_PX
  const x0 = 14
  const w = RACK_TEX_W - 28
  const blink = (k: number) => seeded(idx * 13 + k + Math.floor(frame / (1 + (k % 3)))) > 0.35
  const green = '#3ee07a'
  const amber = '#ffb020'
  const red = '#ff4b4b'
  // badan unit
  const body = type.kind === 'storage' ? '#2b3038' : type.kind === 'panel' ? '#24272c' : type.kind === 'core' ? '#262a31' : '#30353d'
  g.fillStyle = body
  g.fillRect(x0 + 1, top + 1, w - 2, h - 2)
  g.fillStyle = 'rgba(255,255,255,0.10)'
  g.fillRect(x0 + 1, top + 1, w - 2, 2)
  // garis pemisah antar-unit
  g.fillStyle = '#07080a'
  g.fillRect(x0, top + h - 1.5, w, 1.5)

  if (type.kind === 'server') {
    // pegangan kiri-kanan, slot disk, kisi-kisi kipas, lampu status
    g.fillStyle = '#4a515b'
    g.fillRect(x0 + 4, top + 3, 6, h - 6)
    g.fillRect(x0 + w - 10, top + 3, 6, h - 6)
    const bays = type.size === 2 ? 8 : 4
    for (let i = 0; i < bays; i++) {
      const bx = x0 + 16 + i * 15
      g.fillStyle = '#3c434d'
      g.fillRect(bx, top + 3, 12, h - 6)
      led(g, bx + 6, top + h - 5, down ? '#555' : blink(i) ? green : '#1d5a33', 1.6)
    }
    g.fillStyle = '#1a1d22'
    for (let vx = x0 + 140; vx < x0 + w - 36; vx += 5) g.fillRect(vx, top + 4, 2, h - 8)
    led(g, x0 + w - 22, top + h / 2, down ? red : offline ? amber : green, 3.2)
  } else if (type.kind === 'switch' || type.kind === 'core') {
    const rows = type.kind === 'core' ? 2 : 1
    for (let r = 0; r < rows; r++) {
      const py = top + 3 + r * (U_PX)
      for (let i = 0; i < 24; i++) {
        const px = x0 + 12 + i * 8.4
        g.fillStyle = '#0b0c0e'
        g.fillRect(px, py + 5, 6.4, 7)
        g.strokeStyle = '#6b7380'
        g.lineWidth = 0.8
        g.strokeRect(px, py + 5, 6.4, 7)
        led(g, px + 3.2, py + 2.5, offline ? (i % 2 ? amber : '#333') : blink(i) ? green : '#1d5a33', 1.3)
      }
    }
    if (type.kind === 'core') {
      g.fillStyle = '#ff7a1a'
      g.fillRect(x0 + w - 26, top + 4, 18, h - 8)
    }
    led(g, x0 + w - 32, top + h / 2, offline ? red : green, 3)
  } else if (type.kind === 'storage') {
    const cols = 12
    const rows = type.size >= 4 ? 3 : 2
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const bx = x0 + 8 + i * 17.5
      const by = top + 3 + r * ((h - 6) / rows)
      const bh = (h - 6) / rows - 2
      g.fillStyle = '#454c57'
      g.fillRect(bx, by, 15, bh)
      g.fillStyle = '#2a2f36'
      g.fillRect(bx + 2, by + 2, 11, bh - 6)
      led(g, bx + 7.5, by + bh - 2.5, blink(i + r * 5) ? green : '#1d5a33', 1.4)
    }
  } else if (type.kind === 'panel') {
    for (let i = 0; i < 24; i++) {
      const px = x0 + 12 + i * 8.4
      g.fillStyle = '#e8eaee'
      g.fillRect(px, top + 5, 6.4, 8)
      g.fillStyle = '#20242a'
      g.fillRect(px + 1.5, top + 7, 3.4, 4)
    }
  }
  // pita warna jenis unit di sisi kiri (sama dengan warna di daftar unit panel)
  g.fillStyle = UNIT_KIND_STYLE[type.kind].color
  g.fillRect(x0 + 1, top + 1.5, 7, h - 3)
}

/** Wajah belakang rak: kipas, catu daya, dan kabel. */
export function rackRearFace(_rack: RackDef, getUnits: () => RackUnit[]): RackFace {
  const { c, g } = canvas(RACK_TEX_W, RACK_TEX_H)
  const t = tex(c, { aniso: 8 })
  const draw = () => {
    g.fillStyle = '#101215'
    g.fillRect(0, 0, RACK_TEX_W, RACK_TEX_H)
    for (const unit of getUnits()) {
      const type = UNIT_TYPES[unit.type]
      const top = RACK_TEX_H - (unit.bottom + type.size - 1) * U_PX
      const h = type.size * U_PX
      g.fillStyle = '#2a2e35'
      g.fillRect(30, top + 1, RACK_TEX_W - 60, h - 2)
      g.fillStyle = '#07080a'
      g.fillRect(30, top + h - 1.5, RACK_TEX_W - 60, 1.5)
      if (type.kind === 'server' || type.kind === 'storage') {
        const fans = 3
        for (let i = 0; i < fans; i++) {
          const cx = 52 + i * 24
          const cy = top + h / 2
          g.strokeStyle = '#59616c'
          g.lineWidth = 1.2
          g.beginPath()
          g.arc(cx, cy, Math.min(9, h / 2 - 2), 0, Math.PI * 2)
          g.stroke()
          g.beginPath()
          g.moveTo(cx - 6, cy)
          g.lineTo(cx + 6, cy)
          g.moveTo(cx, cy - 6)
          g.lineTo(cx, cy + 6)
          g.stroke()
        }
        // dua catu daya
        g.fillStyle = '#3b414a'
        g.fillRect(RACK_TEX_W - 92, top + 3, 24, h - 6)
        g.fillRect(RACK_TEX_W - 64, top + 3, 24, h - 6)
      }
      // kabel data biru dan kuning
      g.fillStyle = unit.type === 'tor' || unit.type === 'core' ? '#f2c230' : '#2f7de1'
      g.fillRect(140, top + h / 2 - 1.5, 40, 3)
    }
    // berkas kabel vertikal
    g.fillStyle = '#2f7de1'
    g.fillRect(150, 0, 6, RACK_TEX_H)
    g.fillStyle = '#f2c230'
    g.fillRect(160, 0, 4, RACK_TEX_H)
    t.needsUpdate = true
  }
  return { texture: t, draw }
}

export function pduTexture() {
  const { c, g } = canvas(32, 512)
  g.fillStyle = '#1f2328'
  g.fillRect(0, 0, 32, 512)
  for (let y = 40; y < 500; y += 20) {
    g.fillStyle = '#0a0b0c'
    g.fillRect(8, y, 16, 12)
    g.fillStyle = '#6c7480'
    g.fillRect(12, y + 3, 3, 6)
    g.fillRect(18, y + 3, 3, 6)
  }
  g.fillStyle = '#ff8a2a'
  g.fillRect(4, 6, 24, 24)
  g.fillStyle = '#111'
  g.font = `800 13px ${FONT}`
  g.textAlign = 'center'
  g.fillText('PDU', 16, 23)
  return tex(c)
}

export function grilleTexture(kind: 'crac' | 'generator' | 'ups') {
  const { c, g } = canvas(256, 512)
  const base = kind === 'crac' ? '#e9ecef' : kind === 'generator' ? '#d9a21c' : '#2c3138'
  g.fillStyle = base
  g.fillRect(0, 0, 256, 512)
  const slat = kind === 'crac' ? '#9aa3ad' : kind === 'generator' ? '#8a6510' : '#171a1e'
  g.fillStyle = slat
  // AC: bagian atas dibiarkan polos untuk papan nama dan stiker status, kisi-kisi mulai di bawahnya
  const startY = kind === 'crac' ? 215 : 40
  for (let y = startY; y < 490; y += 12) g.fillRect(24, y, 208, 5)
  return tex(c)
}

export function upsScreenTexture() {
  const { c, g } = canvas(256, 160)
  const t = tex(c)
  const draw = (pct: number, onBattery: boolean) => {
    g.fillStyle = '#0d1a12'
    g.fillRect(0, 0, 256, 160)
    g.fillStyle = onBattery ? '#ffb020' : '#58f08a'
    g.font = `700 26px ${FONT}`
    g.textAlign = 'center'
    g.fillText(onBattery ? 'PAKAI BATERAI' : 'LISTRIK NORMAL', 128, 38)
    g.font = `800 52px ${FONT}`
    g.fillText(`${Math.round(pct)}%`, 128, 100)
    g.strokeStyle = g.fillStyle
    g.lineWidth = 3
    g.strokeRect(28, 118, 200, 26)
    g.fillRect(32, 122, (192 * pct) / 100, 18)
    t.needsUpdate = true
  }
  return { texture: t, draw }
}

export interface ScreenData { temp: number[]; power: number[]; alerts: string[]; status: string; powerLines: string[]; netLines: string[] }

export function nocScreenTexture(kind: 'suhu' | 'daya' | 'peringatan' | 'denah' | 'listrik' | 'jaringan') {
  const { c, g } = canvas(384, 216)
  const t = tex(c)
  const draw = (d: ScreenData, frame: number) => {
    g.fillStyle = '#0b0e13'
    g.fillRect(0, 0, 384, 216)
    g.fillStyle = '#ff8a2a'
    g.fillRect(0, 0, 384, 30)
    g.fillStyle = '#111'
    g.font = `800 18px ${FONT}`
    g.textAlign = 'left'
    const titles = { suhu: 'SUHU RUANGAN', daya: 'DAYA GEDUNG', peringatan: 'PERINGATAN', denah: 'STATUS RAK', listrik: 'SUMBER LISTRIK', jaringan: 'JARINGAN' }
    g.fillText(titles[kind], 12, 21)
    if (kind === 'suhu' || kind === 'daya') {
      const arr = kind === 'suhu' ? d.temp : d.power
      const color = kind === 'suhu' ? '#5fd4ff' : '#ffd166'
      g.strokeStyle = '#2a3140'
      g.lineWidth = 1
      for (let y = 60; y < 210; y += 36) { g.beginPath(); g.moveTo(10, y); g.lineTo(374, y); g.stroke() }
      if (arr.length > 1) {
        const min = Math.min(...arr) - 1
        const max = Math.max(...arr) + 1
        g.strokeStyle = color
        g.lineWidth = 3
        g.beginPath()
        arr.forEach((v, i) => {
          const x = 12 + (i / (arr.length - 1)) * 360
          const y = 200 - ((v - min) / (max - min)) * 150
          if (i === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        })
        g.stroke()
        g.fillStyle = '#fff'
        g.font = `800 28px ${FONT}`
        g.textAlign = 'right'
        g.fillText(`${arr[arr.length - 1].toFixed(1).replace('.', ',')}${kind === 'suhu' ? '°C' : ' kW'}`, 372, 64)
      }
    } else if (kind === 'peringatan') {
      g.font = `600 17px ${FONT}`
      g.textAlign = 'left'
      const items = d.alerts.length ? d.alerts.slice(0, 5) : ['Semua normal']
      items.forEach((a, i) => {
        g.fillStyle = d.alerts.length ? '#ffb020' : '#58f08a'
        g.fillText((d.alerts.length ? '▲ ' : '✓ ') + a.slice(0, 34), 12, 62 + i * 30)
      })
    } else if (kind === 'denah') {
      for (let i = 0; i < 8; i++) {
        const x = 24 + (i % 4) * 88
        const y = i < 4 ? 50 : 130
        g.fillStyle = '#1d2430'
        g.fillRect(x, y, 70, 60)
        g.fillStyle = d.status[i] === 'g' ? '#ff4b4b' : d.status[i] === 'p' ? '#ffb020' : '#58f08a'
        g.fillRect(x, y + 52, 70, 8)
        g.fillStyle = '#fff'
        g.font = `800 20px ${FONT}`
        g.textAlign = 'center'
        g.fillText(`${i < 4 ? 'A' : 'B'}${(i % 4) + 1}`, x + 35, y + 34)
      }
    } else {
      g.font = `700 20px ${FONT}`
      g.textAlign = 'left'
      g.fillStyle = '#e5e7eb'
      const lines = kind === 'listrik' ? d.powerLines : d.netLines
      lines.forEach((l, i) => g.fillText(l, 14, 70 + i * 40))
      // titik berkedip tanda data hidup
      led(g, 366, 15, frame % 2 ? '#58f08a' : '#1d5a33', 5)
    }
    t.needsUpdate = true
  }
  return { texture: t, draw }
}

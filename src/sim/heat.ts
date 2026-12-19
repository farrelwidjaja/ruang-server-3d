// Peta suhu: dipakai oleh lantai 3D dan denah 2D supaya warnanya sama persis.
import { activeRacks, ROOM, rackPosition, RACK_W, RACK_D } from '../data/racks.ts'
import type { Building, Scenario } from './model.ts'

export const HEAT_MIN = 18
export const HEAT_MAX = 34
export const CELL = 0.1
export const GRID_W = Math.round((ROOM.maxX - ROOM.minX) / CELL)
export const GRID_H = Math.round((ROOM.maxZ - ROOM.minZ) / CELL)

// Skala warna: biru dan toska = dingin, hijau = sejuk, kuning = hangat, oranye dan merah = panas.
export const STOPS: Array<[number, [number, number, number]]> = [
  [18, [37, 99, 235]],
  [22, [13, 165, 180]],
  [25, [34, 197, 94]],
  [28, [234, 200, 20]],
  [31, [249, 115, 22]],
  [34, [220, 38, 38]],
]
export const HEAT_TICKS = [18, 22, 25, 28, 31, 34]

export function heatColor(t: number): [number, number, number] {
  if (t <= STOPS[0][0]) return STOPS[0][1]
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i]
    const [t0, c0] = STOPS[i - 1]
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0)
      return [0, 1, 2].map((j) => Math.round(c0[j] + (c1[j] - c0[j]) * k)) as [number, number, number]
    }
  }
  return STOPS[STOPS.length - 1][1]
}

export const HEAT_GRADIENT = `linear-gradient(90deg, ${STOPS.map(([t, c]) => `rgb(${c.join(',')}) ${((t - HEAT_MIN) / (HEAT_MAX - HEAT_MIN)) * 100}%`).join(', ')})`

/** Hitung suhu tiap kotak 10 cm di lantai ruangan. */
export function heatGrid(b: Building, sc: Scenario): Float32Array {
  const g = new Float32Array(GRID_W * GRID_H)
  const cell = (x: number, z: number) => [Math.floor((x - ROOM.minX) / CELL), Math.floor((z - ROOM.minZ) / CELL)]
  const fill = (x0: number, z0: number, x1: number, z1: number, t: number) => {
    const [i0, j0] = cell(x0, z0)
    const [i1, j1] = cell(x1, z1)
    for (let j = Math.max(0, j0); j < Math.min(GRID_H, j1); j++) for (let i = Math.max(0, i0); i < Math.min(GRID_W, i1); i++) g[j * GRID_W + i] = t
  }
  g.fill(b.roomTemp)
  const xs = activeRacks(sc).map((r) => rackPosition(r)[0])
  const minX = Math.min(...xs) - RACK_W / 2
  const maxX = Math.max(...xs) + RACK_W / 2
  // lorong panas: ikut suhu udara keluar rak di depannya
  for (const r of activeRacks(sc)) {
    const [x, , z] = rackPosition(r)
    const s = b.racks[r.id]
    const sgn = Math.sign(z)
    const zr = z + sgn * RACK_D / 2
    fill(x - RACK_W / 2, Math.min(zr, zr + sgn * 1.3), x + RACK_W / 2 + 0.1, Math.max(zr, zr + sgn * 1.3), s.exhaust)
    fill(x - RACK_W / 2, z - RACK_D / 2, x + RACK_W / 2, z + RACK_D / 2, (s.inlet + s.exhaust) / 2)
  }
  // lorong dingin
  fill(minX, -0.6, maxX, 0.6, b.coldAisle)
  // depan AC yang menyala meniupkan udara dingin
  const cracZ: Record<string, number> = { 'ac-1': -3.6, 'ac-2': -1.2, 'ac-3': 1.2 }
  for (const [id, z] of Object.entries(cracZ)) {
    const on = b.activeCracs.includes(id)
    fill(-6.05, z - 0.9, -5.0, z + 0.9, on ? Math.max(HEAT_MIN, b.coldAisle - 2.5) : b.roomTemp + (sc.failedCrac === id ? 3 : 0.5))
  }
  // simpan nilai asli bagian tengah lorong, supaya penghalusan tidak memudarkan suhu yang tertulis di skala
  const cores: Array<[number, number, number, number, number]> = []
  for (const r of activeRacks(sc)) {
    const [x, , z] = rackPosition(r)
    const sgn = Math.sign(z)
    const zr = z + sgn * RACK_D / 2
    cores.push([x - RACK_W / 2 + 0.1, Math.min(zr, zr + sgn * 1.3) + 0.2, x + RACK_W / 2, Math.max(zr, zr + sgn * 1.3) - 0.2, b.hotAisle])
  }
  cores.push([minX + 0.1, -0.4, maxX - 0.1, 0.4, b.coldAisle])
  // haluskan sedikit supaya peralihannya lembut
  const tmp = new Float32Array(g.length)
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < GRID_H; j++) for (let i = 0; i < GRID_W; i++) {
      let s = 0
      let n = 0
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di
        const jj = j + dj
        if (ii < 0 || jj < 0 || ii >= GRID_W || jj >= GRID_H) continue
        s += g[jj * GRID_W + ii]
        n++
      }
      tmp[j * GRID_W + i] = s / n
    }
    g.set(tmp)
  }
  for (const [x0, z0, x1, z1, t] of cores) fill(x0, z0, x1, z1, t)
  return g
}

export function paintHeat(ctx: CanvasRenderingContext2D, grid: Float32Array, alpha = 200) {
  const img = ctx.createImageData(GRID_W, GRID_H)
  for (let k = 0; k < grid.length; k++) {
    const [r, gg, bb] = heatColor(grid[k])
    img.data[k * 4] = r
    img.data[k * 4 + 1] = gg
    img.data[k * 4 + 2] = bb
    img.data[k * 4 + 3] = alpha
  }
  ctx.putImageData(img, 0, 0)
}

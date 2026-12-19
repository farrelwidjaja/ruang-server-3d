// Isi kedelapan rak. Semua angka daya, unit, dan suhu di situs dihitung dari sini,
// jadi label, panel rak, denah 2D, dan dashboard selalu menunjukkan angka yang sama.

export type UnitKind = 'server' | 'switch' | 'core' | 'storage' | 'panel'

export interface UnitType {
  kind: UnitKind
  size: number // tinggi dalam U
  kw: number // daya rata-rata
  label: string
}

export const UNIT_TYPES = {
  srv1: { kind: 'server', size: 1, kw: 0.25, label: 'Server 1U' },
  srv2: { kind: 'server', size: 2, kw: 0.35, label: 'Server 2U' },
  sto2: { kind: 'storage', size: 2, kw: 0.45, label: 'Storage 2U' },
  sto4: { kind: 'storage', size: 4, kw: 0.85, label: 'Storage 4U' },
  tor: { kind: 'switch', size: 1, kw: 0.15, label: 'Switch rak' },
  core: { kind: 'core', size: 2, kw: 0.4, label: 'Switch utama' },
  patch: { kind: 'panel', size: 1, kw: 0, label: 'Panel kabel' },
} satisfies Record<string, UnitType>

export type UnitTypeId = keyof typeof UNIT_TYPES

/** Warna pita dan ikon tiap jenis unit: sama di rak 3D, daftar unit di panel, dan legenda. */
export const UNIT_KIND_STYLE: Record<UnitKind, { color: string; icon: string; word: string }> = {
  server: { color: '#3b82f6', icon: 'rack', word: 'Server' },
  switch: { color: '#22c55e', icon: 'network', word: 'Switch' },
  core: { color: '#16a34a', icon: 'network', word: 'Switch utama' },
  storage: { color: '#a855f7', icon: 'box', word: 'Storage' },
  panel: { color: '#9ca3af', icon: 'cable', word: 'Panel kabel' },
}

export interface RackUnit {
  id: string
  type: UnitTypeId
  bottom: number // posisi U paling bawah (1 sampai 42)
  name: string
  sandbox?: boolean
}

export interface RackDef {
  id: string
  name: string
  row: 'A' | 'B'
  index: number // 0..3 dari barat ke timur (4..5 untuk rak tambahan sandbox)
  role: string
  units: RackUnit[]
}

export const RACK_U = 42
export const U_CM = 4.45
/** Batas aman daya satu rak (kW). Di atas angka ini PDU dan pendingin rak bekerja terlalu berat. */
export const RACK_POWER_LIMIT = 8

/** Susun unit dari atas ke bawah tanpa celah, mulai dari U42. */
function stack(rackId: string, items: Array<[UnitTypeId, string]>, startTop = RACK_U): RackUnit[] {
  const out: RackUnit[] = []
  let top = startTop
  items.forEach(([type, name], i) => {
    const size = UNIT_TYPES[type].size
    const bottom = top - size + 1
    out.push({ id: `${rackId}-u${bottom}`, type, bottom, name: name || `${UNIT_TYPES[type].label} ${i + 1}` })
    top = bottom - 1
  })
  return out
}

function many(type: UnitTypeId, prefix: string, count: number, from = 1): Array<[UnitTypeId, string]> {
  return Array.from({ length: count }, (_, i) => [type, `${prefix} ${String(from + i).padStart(2, '0')}`])
}

export const RACKS: RackDef[] = [
  {
    id: 'rak-a1', name: 'Rak A1', row: 'A', index: 0, role: 'Rak jaringan inti',
    units: stack('rak-a1', [
      ['patch', 'Panel kabel A1'],
      ['core', 'Switch Utama 1'],
      ['tor', 'Switch rak A1'],
      ...many('srv1', 'Server Web A1', 8),
      ...many('sto2', 'Storage A1', 2),
    ]),
  },
  {
    id: 'rak-a2', name: 'Rak A2', row: 'A', index: 1, role: 'Rak server aplikasi',
    units: stack('rak-a2', [
      ['patch', 'Panel kabel A2'],
      ['tor', 'Switch rak A2'],
      ...many('srv2', 'Server Aplikasi A2', 12),
      ...many('srv1', 'Server Web A2', 6),
    ]),
  },
  {
    id: 'rak-a3', name: 'Rak A3', row: 'A', index: 2, role: 'Rak server dan penyimpanan',
    units: stack('rak-a3', [
      ['patch', 'Panel kabel A3'],
      ['tor', 'Switch rak A3'],
      ...many('sto4', 'Storage A3', 2),
      ...many('srv2', 'Server Database A3', 10),
      ...many('srv1', 'Server Web A3', 10),
    ]),
  },
  {
    id: 'rak-a4', name: 'Rak A4', row: 'A', index: 3, role: 'Rak penyimpanan data',
    units: stack('rak-a4', [
      ['patch', 'Panel kabel A4'],
      ['tor', 'Switch rak A4'],
      ...many('sto4', 'Storage A4', 4),
      ...many('sto2', 'Storage Cadangan A4', 2),
      ...many('srv1', 'Server Web A4', 4),
    ]),
  },
  {
    id: 'rak-b1', name: 'Rak B1', row: 'B', index: 0, role: 'Rak jaringan inti cadangan',
    units: stack('rak-b1', [
      ['patch', 'Panel kabel B1'],
      ['core', 'Switch Utama 2'],
      ['tor', 'Switch rak B1'],
      ...many('srv1', 'Server Web B1', 8),
      ...many('sto2', 'Storage B1', 2),
    ]),
  },
  {
    id: 'rak-b2', name: 'Rak B2', row: 'B', index: 1, role: 'Rak server aplikasi',
    units: stack('rak-b2', [
      ['patch', 'Panel kabel B2'],
      ['tor', 'Switch rak B2'],
      ...many('srv2', 'Server Aplikasi B2', 10),
      ...many('srv1', 'Server Web B2', 6),
    ]),
  },
  {
    id: 'rak-b3', name: 'Rak B3', row: 'B', index: 2, role: 'Rak server cadangan',
    units: stack('rak-b3', [
      ['patch', 'Panel kabel B3'],
      ['tor', 'Switch rak B3'],
      ...many('srv2', 'Server Cadangan B3', 8),
      ...many('sto2', 'Storage B3', 2),
    ]),
  },
  {
    id: 'rak-b4', name: 'Rak B4', row: 'B', index: 3, role: 'Rak uji coba (masih longgar)',
    units: stack('rak-b4', [
      ['patch', 'Panel kabel B4'],
      ['tor', 'Switch rak B4'],
      ...many('srv1', 'Server Uji B4', 6),
      ...many('srv2', 'Server Uji B4', 2, 7),
    ]),
  },
]

/**
 * Rak tambahan yang bisa dipasang di sandbox, sesuai urutan pemasangan. Ujung timur kedua baris
 * masih punya ruang untuk dua rak per baris sebelum lorong jalan ke UPS. Rak baru datang hampir
 * kosong: hanya panel kabel dan switch rak, seperti rak sungguhan yang baru dipasang.
 */
export const EXTRA_RACKS: RackDef[] = ([['A', 4], ['B', 4], ['A', 5], ['B', 5]] as const).map(([row, index]) => {
  const id = `rak-${row.toLowerCase()}${index + 1}`
  const code = `${row}${index + 1}`
  return {
    id, name: `Rak ${code}`, row, index, role: 'Rak baru dari sandbox (masih kosong)',
    units: stack(id, [['patch', `Panel kabel ${code}`], ['tor', `Switch rak ${code}`]]),
  }
})

/** Semua rak yang mungkin ada (8 rak awal ditambah rak sandbox). */
export const ALL_RACKS: RackDef[] = [...RACKS, ...EXTRA_RACKS]

/** Rak yang sedang terpasang: 8 rak awal ditambah rak yang dipasang lewat sandbox. */
export function activeRacks(sc: { extraRacks?: number }): RackDef[] {
  return [...RACKS, ...EXTRA_RACKS.slice(0, Math.max(0, Math.min(EXTRA_RACKS.length, sc.extraRacks ?? 0)))]
}

/** Server yang mati di misi 3, beserta kembarannya di rak lain. */
export const MISSION_SERVER_DOWN = { rack: 'rak-b2', unitName: 'Server Aplikasi B2 03', twinRack: 'rak-a2', twinName: 'Server Aplikasi A2 03' }

// ----- Geometri ruangan (meter). x: barat ke timur, z: utara ke selatan. -----
export const RACK_W = 0.6
export const RACK_D = 1.1
export const RACK_H = 2.0
export const RACK_SPACING = 0.7
export const ROW_Z = 1.15
export const RACK_X0 = -2.2

export function rackPosition(r: Pick<RackDef, 'row' | 'index'>): [number, number, number] {
  return [RACK_X0 + r.index * RACK_SPACING, 0, r.row === 'A' ? -ROW_Z : ROW_Z]
}

export const ROOM = { minX: -7, maxX: 7, minZ: -5.5, maxZ: 5.5, height: 3.2 }

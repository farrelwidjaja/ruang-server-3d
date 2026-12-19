// Isi label yang menempel pada perangkat di adegan 3D.
import { activeDevices, type V3 } from '../data/devices.ts'
import { RACKS, RACK_U, rackPosition, activeRacks } from '../data/racks.ts'
import type { Building, Scenario, Status } from '../sim/model.ts'
import { fmt1, fmt2 } from '../sim/model.ts'
import type { Layer } from '../state/store.ts'

export interface LabelEntry {
  id: string
  text: string
  short: string
  detail?: string
  status?: Status
  anchor: V3
  priority: number
  device?: string // bisa diklik
  tone?: 'info' | 'cold' | 'hot' | 'power' | 'off' | 'net' | 'sec'
  /** Ikon di depan tulisan, supaya arti warna tidak hanya dari warna. */
  icon?: string
  /** Baris rak tempat label rak ini berada; dipakai untuk meringkas label rak saat kamera jauh. */
  rackRow?: 'A' | 'B'
  /** Label ringkas satu baris rak (misalnya "Rak A1–A4"), hanya tampil saat kamera jauh. */
  rowGroup?: 'A' | 'B'
}

export function deviceStatus(id: string, b: Building, sc: Scenario): Status {
  if (b.racks[id]) return b.racks[id].status
  if (id === 'ac-1' || id === 'ac-2') return sc.failedCrac === id ? 'gangguan' : 'normal'
  if (id === 'ac-3') return 'normal'
  if (id === 'ups') return sc.power === 'pln-padam' ? 'peringatan' : b.upsLoadPct > 100 ? 'gangguan' : b.upsLoadPct >= 85 ? 'peringatan' : 'normal'
  if (id === 'baterai') return sc.power === 'pln-padam' ? 'peringatan' : b.batteryPct < 100 ? 'peringatan' : 'normal'
  if (id === 'ats') return sc.power === 'normal' ? 'normal' : 'peringatan'
  if (id === 'generator') return sc.power === 'generator' ? 'peringatan' : 'normal'
  if (id === 'switch-1') return sc.netCut ? 'gangguan' : 'normal'
  if (id === 'pdu') return b.racks['rak-a2'].status === 'gangguan' ? 'gangguan' : 'normal'
  if (id === 'noc') return b.alerts.some((a) => a.status === 'gangguan') ? 'peringatan' : 'normal'
  if (id === 'lorong-dingin') return b.coldAisle >= 27 ? 'peringatan' : 'normal'
  return 'normal'
}

export function buildLabels(layer: Layer, focus: string | null, b: Building, sc: Scenario, narrow: boolean): LabelEntry[] {
  const out: LabelEntry[] = []
  for (const d of activeDevices(sc)) {
    if (d.layerOnly && d.layerOnly !== layer && focus !== d.id) continue
    if (d.kind === 'person' && narrow && focus !== d.id) continue
    const status = deviceStatus(d.id, b, sc)
    let detail: string | undefined
    const rs = b.racks[d.id]
    if (rs && (focus === d.id || layer === 'power' || layer === 'heat')) {
      detail = layer === 'heat'
        ? `Depan ${fmt1(rs.inlet)}°C · belakang ${fmt1(rs.exhaust)}°C`
        : `${rs.usedU} dari ${RACK_U}U · ${fmt2(rs.kw)} kW`
    }
    if (d.kind === 'person') detail = 'Tinggi manusia ±170 cm'
    if (d.id === 'ac-3') detail = sc.standbyOn ? 'Menyala (cadangan)' : 'Siaga, belum menyala'
    if (d.id === 'ups' && (layer === 'power' || focus === 'ups')) detail = `Beban ${b.upsLoadPct}% · baterai ${b.batteryPct}%`
    if (d.id === 'baterai' && (layer === 'power' || focus === 'baterai' || sc.power !== 'normal')) detail = `Baterai ${b.batteryPct}%`
    if (d.id === 'generator' && (layer === 'power' || focus === 'generator')) detail = sc.power === 'generator' ? 'Menyala, menanggung beban' : 'Siaga'
    out.push({
      id: d.id,
      text: d.name,
      short: d.short,
      detail,
      status,
      anchor: d.anchor,
      // label khusus lapisan yang sedang aktif didahulukan supaya tidak tergeser label lain
      priority: focus === d.id ? 10 : d.layerOnly && d.layerOnly === layer ? 4 : d.priority,
      device: d.id,
      tone: d.kind === 'aisle-cold' ? 'cold' : d.kind === 'aisle-hot' ? 'hot' : undefined,
      rackRow: d.kind === 'rack' ? (d.id[4].toUpperCase() as 'A' | 'B') : undefined,
    })
  }
  // label ringkas per baris rak untuk tampilan jauh, supaya delapan label rak tidak berdesakan
  for (const row of ['A', 'B'] as const) {
    const racks = activeRacks(sc).filter((r) => r.row === row)
    const xs = racks.map((r) => rackPosition(r)[0])
    const z = rackPosition(racks[0])[2]
    const text = `Rak ${row}1–${row}${racks.length}`
    out.push({ id: `g-row-${row}`, text, short: text, anchor: [(Math.min(...xs) + Math.max(...xs)) / 2, 2.15, z], priority: 3, rowGroup: row })
  }
  // label tambahan per lapisan
  const tag = (id: string, text: string, anchor: V3, tone: LabelEntry['tone'], short = text, icon?: string) => out.push({ id, text, short, anchor, priority: 4, tone, icon })
  if (layer === 'power') {
    const p = sc.power
    tag('t-pln', p === 'normal' ? 'PLN: listrik masuk' : 'PLN: padam ✕', [8.6, 2.0, 2.6], p === 'normal' ? 'power' : 'off', 'PLN')
    tag('t-pdu', 'PDU di tiap rak', [-0.1, 1.1, -1.75], 'power', 'PDU')
    tag('t-alir', p === 'pln-padam' ? 'Baterai UPS → PDU → Rak' : p === 'generator' ? 'Generator → UPS → PDU → Rak' : 'PLN → UPS → PDU → Rak', [1.0, 0.25, -1.0], p === 'pln-padam' ? 'cold' : 'power', 'Aliran listrik')
  }
  if (layer === 'cooling') {
    tag('t-dingin', 'Udara dingin dari AC lewat bawah lantai', [-4.8, 0.3, 0.0], 'cold', 'Udara dingin', 'snow')
    tag('t-naik', 'MASUK: udara dingin ke depan rak', [0.2, 1.1, 0.0], 'cold', 'Dingin masuk', 'snow')
    tag('t-panas-a', 'KELUAR: udara panas dari belakang rak', [0.3, 2.7, -2.3], 'hot', 'Panas keluar', 'heat')
    tag('t-panas-b', 'Udara panas kembali ke AC', [-4.5, 2.95, 2.3], 'hot', 'Panas kembali', 'heat')
  }
  if (layer === 'network') {
    tag('t-kabel', 'Kabel data antar-perangkat', [-0.2, 2.75, -1.15], 'net', 'Kabel data')
    if (sc.netCut) tag('t-putus', 'Kabel putus ✕', [-2.95, 2.75, 0.0], 'off')
  }
  if (layer === 'security') {
    tag('t-cctv', 'Area pantauan CCTV', [-4.0, 0.3, -2.6], 'sec', 'Pantauan CCTV')
    tag('t-cctv2', 'Area pantauan CCTV', [4.2, 0.3, 3.0], 'sec', 'Pantauan CCTV')
    tag('t-kartu', 'Pembaca kartu akses', [2.85, 1.55, 5.35], 'sec', 'Kartu akses')
  }
  if (layer === 'heat') {
    const [x] = rackPosition(RACKS[0])
    tag('t-heat', 'Warna lantai = suhu udara', [x - 1.2, 0.3, 4.2], 'info', 'Peta suhu')
    // angka suhu langsung di lorong, sama dengan angka di skala dan dashboard
    tag('t-suhu-dingin', `Lorong dingin ${fmt1(b.coldAisle)}°C`, [0.3, 0.1, 0], 'cold', `${fmt1(b.coldAisle)}°C`, 'snow')
    tag('t-suhu-panas-a', `Lorong panas ${fmt1(b.hotAisle)}°C`, [0.3, 0.1, -2.35], 'hot', `${fmt1(b.hotAisle)}°C`, 'heat')
    tag('t-suhu-panas-b', `Lorong panas ${fmt1(b.hotAisle)}°C`, [0.3, 0.1, 2.35], 'hot', `${fmt1(b.hotAisle)}°C`, 'heat')
  }
  return out
}

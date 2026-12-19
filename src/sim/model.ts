// Model simulasi: semua angka yang tampil di situs dihitung di sini dari isi rak dan skenario.
import { RACKS, EXTRA_RACKS, activeRacks, RACK_U, RACK_POWER_LIMIT, UNIT_TYPES, MISSION_SERVER_DOWN, type RackDef, type RackUnit } from '../data/racks.ts'

export type Status = 'normal' | 'peringatan' | 'gangguan'
export type PowerPhase = 'normal' | 'pln-padam' | 'generator'

export interface Scenario {
  power: PowerPhase
  failedCrac: string | null
  standbyOn: boolean
  serverDown: boolean
  netCut: boolean
  /** Unit tambahan dari mode sandbox, per rak. */
  extra: Record<string, RackUnit[]>
  /** Unit server yang dilepas di sandbox (id unit). */
  removed: string[]
  /** Jumlah rak baru yang dipasang lewat sandbox (0 = hanya 8 rak awal). */
  extraRacks: number
}

export const BASE_SCENARIO: Scenario = {
  power: 'normal', failedCrac: null, standbyOn: false, serverDown: false, netCut: false, extra: {}, removed: [], extraRacks: 0,
}

export const CRAC_CAPACITY_KW = 26 // panas yang bisa dibuang satu AC ruangan
export const UPS_CAPACITY_KW = 60
export const UPS_BATTERY_KWH = 8
export const GENERATOR_KW = 100
export const GENERATOR_TANK_L = 500
export const GENERATOR_FUEL_PCT = 82
export const LIGHTING_KW = 1.2
export const NOC_KW = 1.5
export const SECURITY_KW = 0.3
export const UPS_LOSS = 0.04
export const COOLING_RATIO = 0.35 // listrik AC per kW panas yang dibuang
export const SAFE_INLET = 27
export const DANGER_INLET = 32

export const r1 = (n: number) => Math.round(n * 10) / 10
export const r2 = (n: number) => Math.round(n * 100) / 100

export function rackUnits(rack: RackDef, sc: Scenario): RackUnit[] {
  return [...rack.units.filter((u) => !sc.removed.includes(u.id)), ...(sc.extra[rack.id] ?? [])]
}

export function unitDown(rack: RackDef, unit: RackUnit, sc: Scenario) {
  return sc.serverDown && rack.id === MISSION_SERVER_DOWN.rack && unit.name === MISSION_SERVER_DOWN.unitName
}

export interface RackStats {
  id: string
  usedU: number
  freeU: number
  kw: number
  powerPct: number
  inlet: number
  exhaust: number
  status: Status
  notes: string[]
  network: 'normal' | 'cadangan' | 'putus'
}

/** Rak mana yang punya dua kabel ke switch utama (punya jalur cadangan). */
export const DUAL_UPLINK: Record<string, boolean> = {
  'rak-a1': true, 'rak-a2': true, 'rak-a3': true, 'rak-a4': true,
  'rak-b1': true, 'rak-b2': true, 'rak-b3': true, 'rak-b4': false,
}

export function rackNetwork(rack: RackDef, sc: Scenario): RackStats['network'] {
  if (!sc.netCut || rack.row !== 'B') return 'normal'
  // rak baru dari sandbox dipasang dengan dua kabel, seperti rak lain yang sehat
  return DUAL_UPLINK[rack.id] !== false ? 'cadangan' : 'putus'
}

export function baseInlet(kw: number) {
  return 21.5 + 0.12 * kw
}

export function rackStats(rack: RackDef, sc: Scenario, heatOffset = 0): RackStats {
  const units = rackUnits(rack, sc)
  const usedU = units.reduce((s, u) => s + UNIT_TYPES[u.type].size, 0)
  const kw = r2(units.reduce((s, u) => s + (unitDown(rack, u, sc) ? 0 : UNIT_TYPES[u.type].kw), 0))
  // Rak di dekat AC yang rusak lebih cepat panas.
  const weight = sc.failedCrac && rack.row === 'A' ? 1.15 : 1
  const inlet = r1(baseInlet(kw) + heatOffset * weight)
  const exhaust = r1(inlet + 1.45 * kw)
  const notes: string[] = []
  let status: Status = 'normal'
  const bump = (s: Status) => {
    if (s === 'gangguan' || (s === 'peringatan' && status === 'normal')) status = s
  }
  const powerPct = Math.round((kw / RACK_POWER_LIMIT) * 100)
  if (kw > RACK_POWER_LIMIT) { bump('gangguan'); notes.push(`Daya ${fmt2(kw)} kW melewati batas aman ${fmt1(RACK_POWER_LIMIT)} kW`) }
  else if (powerPct >= 90) { bump('peringatan'); notes.push(`Daya hampir di batas: ${fmt2(kw)} dari ${fmt1(RACK_POWER_LIMIT)} kW`) }
  if (usedU >= RACK_U) { bump('peringatan'); notes.push(`Rak penuh: ${usedU} dari ${RACK_U}U terisi`) }
  else if (usedU >= RACK_U - 2) { bump('peringatan'); notes.push(`Hampir penuh: ${usedU} dari ${RACK_U}U terisi`) }
  if (inlet >= DANGER_INLET) { bump('gangguan'); notes.push(`Udara masuk ${fmt1(inlet)}°C, terlalu panas`) }
  else if (inlet >= SAFE_INLET) { bump('peringatan'); notes.push(`Udara masuk ${fmt1(inlet)}°C, di atas batas aman ${SAFE_INLET}°C`) }
  if (sc.serverDown && rack.id === MISSION_SERVER_DOWN.rack) { bump('peringatan'); notes.push(`${MISSION_SERVER_DOWN.unitName} mati (lampu merah)`) }
  const network = rackNetwork(rack, sc)
  if (network === 'putus') { bump('gangguan'); notes.push('Kehilangan koneksi: satu-satunya kabel ke switch utama putus') }
  if (network === 'cadangan') { bump('peringatan'); notes.push('Kabel utama putus, memakai kabel cadangan ke Switch Utama 2') }
  return { id: rack.id, usedU, freeU: RACK_U - usedU, kw, powerPct, inlet, exhaust, status, notes, network }
}

export interface Building {
  racks: Record<string, RackStats>
  itKw: number
  heatKw: number
  coolingCapacityKw: number
  activeCracs: string[]
  coolingKw: number
  supportKw: number
  totalKw: number
  pue: number
  roomTemp: number
  humidity: number
  upsLoadKw: number
  upsLoadPct: number
  batteryPct: number
  batteryMinutes: number
  fullBatteryMinutes: number
  generatorOn: boolean
  generatorLoadPct: number
  fuelHours: number
  coldAisle: number
  hotAisle: number
  alerts: Array<{ status: Status; text: string; device: string }>
}

export const CRACS = ['ac-1', 'ac-2', 'ac-3'] as const
export const STANDBY_CRAC = 'ac-3'

export function activeCracs(sc: Scenario): string[] {
  return CRACS.filter((id) => (id === STANDBY_CRAC ? sc.standbyOn : id !== sc.failedCrac))
}

export interface Live {
  t: number // detik sejak mulai
  heatOffset: number
  batteryPct: number
}

/** Getaran kecil yang wajar dan bisa diulang (bukan acak), supaya angka tampak hidup. */
export function wobble(t: number, seed: number, amp: number) {
  return amp * (Math.sin(t * 0.21 + seed) * 0.6 + Math.sin(t * 0.077 + seed * 2.3) * 0.4)
}

export function building(sc: Scenario, live: Live): Building {
  const racks: Record<string, RackStats> = {}
  for (const r of activeRacks(sc)) racks[r.id] = rackStats(r, sc, live.heatOffset)
  const itKw = r1(Object.values(racks).reduce((s, r) => s + r.kw, 0))
  const upsLossKw = r1(UPS_LOSS * itKw)
  const heatKw = r1(itKw + upsLossKw + LIGHTING_KW)
  const active = activeCracs(sc)
  const coolingCapacityKw = active.length * CRAC_CAPACITY_KW
  const coolingKw = r1(Math.min(heatKw, coolingCapacityKw) * COOLING_RATIO + wobble(live.t, 1, 0.25))
  const supportKw = r1(LIGHTING_KW + NOC_KW + SECURITY_KW + upsLossKw)
  const totalKw = r1(itKw + coolingKw + supportKw)
  const pue = r2(totalKw / itKw)
  const upsLoadKw = r1(itKw + NOC_KW)
  const upsLoadPct = Math.round((upsLoadKw / UPS_CAPACITY_KW) * 100)
  const fullBatteryMinutes = Math.round((UPS_BATTERY_KWH / upsLoadKw) * 60)
  const batteryMinutes = Math.round((fullBatteryMinutes * live.batteryPct) / 100)
  const generatorOn = sc.power === 'generator'
  const generatorLoadKw = itKw + coolingKw + supportKw
  const generatorLoadPct = Math.round((generatorLoadKw / GENERATOR_KW) * 100)
  const litersPerHour = 0.27 * generatorLoadKw + 2 // perkiraan sederhana
  const fuelHours = Math.round((GENERATOR_TANK_L * GENERATOR_FUEL_PCT) / 100 / litersPerHour)
  const coldAisle = r1(20.8 + live.heatOffset + wobble(live.t, 4, 0.2))
  const hotAisle = r1(coldAisle + 11.5 + wobble(live.t, 5, 0.3))
  const roomTemp = r1(23.4 + live.heatOffset * 0.8 + wobble(live.t, 2, 0.25))
  const humidity = Math.round(46 + wobble(live.t, 3, 2))

  const alerts: Building['alerts'] = []
  if (sc.power === 'pln-padam') alerts.push({ status: 'gangguan', text: `Listrik PLN padam. Baterai UPS menanggung beban, sisa ±${batteryMinutes} menit`, device: 'ups' })
  if (sc.power === 'generator') alerts.push({ status: 'peringatan', text: 'Listrik PLN padam. Generator menyala dan menanggung beban', device: 'generator' })
  if (sc.failedCrac) alerts.push({ status: 'gangguan', text: `${sc.failedCrac === 'ac-1' ? 'AC Ruangan 1' : 'AC Ruangan 2'} rusak, kipasnya berhenti`, device: sc.failedCrac })
  if (heatKw > coolingCapacityKw) alerts.push({ status: 'gangguan', text: `Pendingin tidak cukup: panas ${fmt1(heatKw)} kW, kemampuan AC ${fmt1(coolingCapacityKw)} kW`, device: 'ac-1' })
  else if (heatKw > coolingCapacityKw * 0.9) alerts.push({ status: 'peringatan', text: `Pendingin hampir penuh: panas ${fmt1(heatKw)} dari ${fmt1(coolingCapacityKw)} kW`, device: 'ac-1' })
  if (upsLoadPct > 100) alerts.push({ status: 'gangguan', text: `Beban UPS ${upsLoadPct}%, melebihi kemampuannya`, device: 'ups' })
  else if (upsLoadPct >= 85) alerts.push({ status: 'peringatan', text: `Beban UPS ${upsLoadPct}%, mendekati batas`, device: 'ups' })
  for (const r of activeRacks(sc)) {
    const s = racks[r.id]
    for (const n of s.notes) alerts.push({ status: s.status === 'gangguan' && /melewati|terlalu|Kehilangan/.test(n) ? 'gangguan' : 'peringatan', text: `${r.name}: ${n}`, device: r.id })
  }
  return {
    racks, itKw, heatKw, coolingCapacityKw, activeCracs: active, coolingKw, supportKw, totalKw, pue, roomTemp, humidity,
    upsLoadKw, upsLoadPct, batteryPct: Math.round(live.batteryPct), batteryMinutes, fullBatteryMinutes,
    generatorOn, generatorLoadPct, fuelHours, coldAisle, hotAisle, alerts,
  }
}

/**
 * Batas jumlah rak di ruangan ini. Dihitung seolah setiap rak nanti terisi rata-rata seperti
 * 8 rak sekarang, lalu diambil yang paling kecil dari tiga batas: ruang lantai, kemampuan UPS,
 * dan kemampuan pendingin (hanya 2 AC yang dihitung, karena AC ketiga adalah cadangan N+1).
 */
export function rackLimits() {
  const base = RACKS.map((r) => rackStats(r, BASE_SCENARIO))
  const avgKw = r2(base.reduce((sum, r) => sum + r.kw, 0) / RACKS.length)
  const bySpace = RACKS.length + EXTRA_RACKS.length
  const byPower = Math.floor((UPS_CAPACITY_KW - NOC_KW) / avgKw)
  const coolingKw = (CRACS.length - 1) * CRAC_CAPACITY_KW
  const byCooling = Math.floor((coolingKw - LIGHTING_KW) / (avgKw * (1 + UPS_LOSS)))
  const max = Math.min(bySpace, byPower, byCooling)
  const reason: 'ruang' | 'listrik' | 'pendingin' = max === byCooling ? 'pendingin' : max === byPower ? 'listrik' : 'ruang'
  return { avgKw, bySpace, byPower, byCooling, coolingKw, max, reason }
}

export function heatTarget(sc: Scenario): number {
  const b = building(sc, { t: 0, heatOffset: 0, batteryPct: 100 })
  if (b.heatKw <= b.coolingCapacityKw) return 0
  return Math.min(12, ((b.heatKw - b.coolingCapacityKw) / b.heatKw) * 22)
}

// ----- format angka gaya Indonesia (koma desimal) -----
export function fmt1(n: number) {
  return n.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}
export function fmt2(n: number) {
  return n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

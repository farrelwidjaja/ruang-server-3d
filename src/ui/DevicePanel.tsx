import { useStore } from '../state/store.ts'
import { DEVICE_MAP, KIND_ICON } from '../data/devices.ts'
import { ALL_RACKS, RACK_U, RACK_POWER_LIMIT, UNIT_TYPES, UNIT_KIND_STYLE, U_CM, type RackDef, type RackUnit, type UnitKind } from '../data/racks.ts'
import { spaced, keepUnits } from './text.tsx'
import {
  rackUnits, unitDown, rackNetwork, fmt1, fmt2, CRAC_CAPACITY_KW, UPS_CAPACITY_KW, GENERATOR_KW, GENERATOR_TANK_L, GENERATOR_FUEL_PCT,
  STANDBY_CRAC, type Building, type Scenario, type Status,
} from '../sim/model.ts'
import { deviceStatus } from './labels.ts'
import { StatusText } from './Status.tsx'
import { Icon } from './icons.tsx'
import { PowerChain } from './PowerChain.tsx'
import { SMOKE_POINTS } from '../data/layout.ts'

export function deviceMetrics(id: string, b: Building, sc: Scenario): Array<[string, string]> {
  const rs = b.racks[id]
  if (rs) {
    const net = rs.network === 'normal' ? 'Dua jalur ke switch utama' : rs.network === 'cadangan' ? 'Lewat kabel cadangan' : 'Terputus'
    return [
      ['Unit terisi', `${rs.usedU} dari ${RACK_U}U (${rs.freeU}U kosong)`],
      ['Daya terpakai', `${fmt2(rs.kw)} kW dari batas aman ${fmt1(RACK_POWER_LIMIT)} kW`],
      ['Suhu udara masuk (depan)', `${fmt1(rs.inlet)}°C`],
      ['Suhu udara keluar (belakang)', `${fmt1(rs.exhaust)}°C`],
      ['Koneksi jaringan', id === 'rak-b4' && rs.network === 'normal' ? 'Satu jalur ke Switch Utama 1' : net],
    ]
  }
  switch (DEVICE_MAP[id]?.kind) {
    case 'crac': {
      const on = b.activeCracs.includes(id)
      const state = sc.failedCrac === id ? 'Rusak, kipas berhenti' : on ? (id === STANDBY_CRAC ? 'Menyala sebagai cadangan' : 'Menyala') : 'Siaga, siap menggantikan'
      return [
        ['Keadaan', state],
        ['Kemampuan buang panas', `${fmt1(CRAC_CAPACITY_KW)} kW`],
        ['AC yang menyala', `${b.activeCracs.length} unit (${fmt1(b.coolingCapacityKw)} kW)`],
        ['Panas yang harus dibuang', `${fmt1(b.heatKw)} kW`],
      ]
    }
    case 'ups':
      return [
        ['Sumber listrik', sc.power === 'normal' ? 'PLN' : sc.power === 'pln-padam' ? 'Baterai (PLN padam)' : 'Generator'],
        ['Beban', `${fmt1(b.upsLoadKw)} kW dari ${UPS_CAPACITY_KW} kW (${b.upsLoadPct}%)`],
        ['Baterai', `${b.batteryPct}%`],
        ['Sisa baterai saat listrik padam', `±${b.batteryMinutes} menit`],
      ]
    case 'battery':
      return [
        ['Isi baterai', `${b.batteryPct}%`],
        ['Sedang dipakai', sc.power === 'pln-padam' ? 'Ya, PLN padam' : 'Tidak, hanya siaga'],
        ['Cukup untuk', `±${b.batteryMinutes} menit pada beban ${fmt1(b.upsLoadKw)} kW`],
        ['Bagian dari', 'UPS (lemari di sebelah kiri)'],
      ]
    case 'ats':
      return [
        ['Sumber yang dipakai sekarang', sc.power === 'normal' ? 'PLN' : sc.power === 'pln-padam' ? 'Tidak ada (UPS memakai baterai)' : 'Generator'],
        ['Pindah otomatis', 'Ya, tanpa petugas'],
      ]
    case 'generator': {
      const liters = Math.round((GENERATOR_TANK_L * GENERATOR_FUEL_PCT) / 100)
      return [
        ['Keadaan', sc.power === 'generator' ? 'Menyala, menanggung beban' : 'Siaga, menyala otomatis saat PLN padam'],
        ['Kapasitas', `${GENERATOR_KW} kW`],
        ['Bahan bakar (solar)', `${GENERATOR_FUEL_PCT}% (±${liters} liter)`],
        ['Cukup untuk', `±${b.fuelHours} jam pada beban sekarang`],
      ]
    }
    case 'noc':
      return [
        ['Peringatan aktif', b.alerts.length ? `${b.alerts.length} peringatan` : 'Semua normal'],
        ['Layar pantau', '6 layar'],
        ['Petugas jaga', '2 orang, bergantian 24 jam'],
      ]
    case 'door':
      return [['Cara masuk', 'Kartu petugas'], ['Keadaan pintu', 'Terkunci'], ['Catatan masuk', 'Tersimpan otomatis']]
    case 'fire':
      return [['Jumlah tabung', '3 tabung'], ['Tekanan tabung', 'Normal'], ['Cara kerja', 'Otomatis saat detektor asap berbunyi']]
    case 'smoke':
      return [['Jumlah detektor', `${SMOKE_POINTS.length} buah`], ['Asap terdeteksi', 'Tidak ada']]
    case 'cctv':
      return [['Perekaman', 'Aktif 24 jam'], ['Gerakan', 'Menyapu kiri dan kanan perlahan']]
    case 'tray':
      return [['Isi', 'Kabel data (biru dan kuning)'], ['Tinggi dari lantai', '±2,45 meter']]
    case 'pdu': {
      const a2 = b.racks['rak-a2']
      return [['Jumlah per rak', '2 PDU (jalur A dan B)'], ['Daya Rak A2', `${fmt2(a2.kw)} kW, dibagi dua PDU`], ['Batas aman per rak', `${fmt1(RACK_POWER_LIMIT)} kW`]]
    }
    case 'core':
      return [
        ['Keadaan', id === 'switch-1' && sc.netCut ? 'Kabel ke baris B putus' : 'Aktif'],
        ['Letak', id === 'switch-1' ? 'Rak A1, bagian atas' : 'Rak B1, bagian atas'],
      ]
    case 'aisle-cold':
      return [['Suhu udara', `${fmt1(b.coldAisle)}°C`], ['Batas aman', 'di bawah 27°C']]
    case 'aisle-hot':
      return [['Suhu udara', `${fmt1(b.hotAisle)}°C`], ['Wajar', 'lebih panas dari lorong dingin']]
    case 'person':
      return [['Tinggi manusia', '±170 cm'], ['Tinggi rak 42U', `±${Math.round(RACK_U * U_CM)} cm untuk unitnya, ±200 cm dengan rangka`]]
    default:
      return []
  }
}

const UNIT_INFO: Record<UnitKind, { what: string; analogy: string; broken: string }> = {
  server: { what: 'Komputer yang menjalankan aplikasi dan melayani pengguna.', analogy: 'Seperti dapur restoran yang memasak pesanan.', broken: 'Aplikasi di server ini berhenti, kecuali ada server kembaran yang mengambil alih.' },
  switch: { what: 'Switch rak: menghubungkan semua perangkat di rak ini ke switch utama.', analogy: 'Seperti gang kecil yang tersambung ke jalan besar.', broken: 'Perangkat di rak ini tidak bisa bertukar data dengan rak lain.' },
  core: { what: 'Switch utama: pusat sambungan semua rak di ruangan.', analogy: 'Seperti bundaran besar tempat semua jalan bertemu.', broken: 'Rak yang hanya tersambung ke switch ini kehilangan koneksi.' },
  storage: { what: 'Penyimpan data berisi deretan hard disk.', analogy: 'Seperti gudang arsip yang menyimpan semua berkas.', broken: 'Data tetap aman bila disalin ke disk lain, tapi bisa melambat.' },
  panel: { what: 'Panel kabel: tempat merapikan ujung-ujung kabel data sebelum masuk ke switch.', analogy: 'Seperti terminal penghubung kabel telepon di gedung.', broken: 'Kabel yang lewat panel ini bisa terputus.' },
}

export function DevicePanel() {
  const id = useStore((s) => s.selected)
  const b = useStore((s) => s.b)
  const sc = useStore((s) => s.scenario)
  if (!id) return null
  const d = DEVICE_MAP[id]
  if (!d) return null
  const status = deviceStatus(id, b, sc)
  const rack = ALL_RACKS.find((r) => r.id === id)
  const rs = b.racks[id]
  // rak sandbox yang sudah dilepas tidak punya panel lagi
  if (rack && !rs) return null
  return (
    <div className="panel-body">
      <header className="panel-head">
        <span className="dev-icon"><Icon name={KIND_ICON[d.kind]} size={26} /></span>{' '}
        <div>
          <h2 id="panel-title">{d.name}</h2>{' '}
          <StatusText status={status} />
        </div>
      </header>{' '}
      {rack && rs && rs.notes.length > 0 && (
        <ul className="notes">{spaced(rs.notes.map((n) => <li key={n}><Icon name={rs.status === 'gangguan' ? 'stop' : 'warn'} size={16} /> {n}</li>))}</ul>
      )}{' '}
      <section className="explain">
        <h3>Fungsinya apa?</h3>{' '}
        <p>{d.what}</p>{' '}
        <h3>Perumpamaannya</h3>{' '}
        <p>{d.analogy}</p>
      </section>{' '}
      {['ups', 'battery', 'ats', 'generator', 'pdu'].includes(d.kind) && (
        <section>
          <h3>Rantai listrik</h3>{' '}
          <PowerChain />
        </section>
      )}{' '}
      <section>
        <h3>Angka penting</h3>{' '}
        <dl className="metrics">
          {spaced(deviceMetrics(id, b, sc).map(([k, v]) => (
            <div key={k}><dt>{k}</dt>{' '}<dd>{keepUnits(v)}</dd></div>
          )))}
        </dl>
      </section>{' '}
      <section className="broken">
        <h3>Kalau ini rusak, apa yang terjadi?</h3>{' '}
        <p>{d.ifBroken}</p>
      </section>{' '}
      {rack && <RackView rack={rack} />}
    </div>
  )
}

export function unitStatus(rack: RackDef, unit: RackUnit, sc: Scenario): Status {
  if (unitDown(rack, unit, sc)) return 'gangguan'
  if (rackNetwork(rack, sc) === 'putus' && unit.type !== 'patch') return 'gangguan'
  return 'normal'
}

/** Gambar rak dari depan, per unit U. */
export function RackView({ rack, compact = false }: { rack: RackDef; compact?: boolean }) {
  const sc = useStore((s) => s.scenario)
  const b = useStore((s) => s.b)
  const selectedUnit = useStore((s) => s.selectedUnit)
  const selectUnit = useStore((s) => s.selectUnit)
  const units = rackUnits(rack, sc)
  const rs = b.racks[rack.id]
  // susun dari atas (U42) ke bawah, gabungkan U kosong yang berurutan
  const byTop = new Map<number, RackUnit>()
  for (const u of units) byTop.set(u.bottom + UNIT_TYPES[u.type].size - 1, u)
  const rows: Array<{ kind: 'unit'; unit: RackUnit } | { kind: 'empty'; top: number; bottom: number }> = []
  let u = RACK_U
  while (u >= 1) {
    const unit = byTop.get(u)
    if (unit) { rows.push({ kind: 'unit', unit }); u = unit.bottom - 1; continue }
    let bottom = u
    while (bottom - 1 >= 1 && !byTop.get(bottom - 1) && !units.some((x) => x.bottom <= bottom - 1 && bottom - 1 <= x.bottom + UNIT_TYPES[x.type].size - 1)) bottom--
    rows.push({ kind: 'empty', top: u, bottom })
    u = bottom - 1
  }
  const sel = units.find((x) => x.id === selectedUnit)
  return (
    <section className="rackview">
      <h3>{`Tampak depan ${rack.name}`}</h3>{' '}
      <div className="capbars">
        <CapBar label="Unit terisi" value={rs.usedU} max={RACK_U} text={`${rs.usedU} dari ${RACK_U}U`} />{' '}
        <CapBar label="Daya" value={rs.kw} max={RACK_POWER_LIMIT} text={`${fmt2(rs.kw)} dari ${fmt1(RACK_POWER_LIMIT)} kW`} />
      </div>{' '}
      <p className="hint">{`Klik satu unit untuk melihat penjelasannya. Di belakang rak ada dua PDU (jalur A dan B), masing-masing menanggung sekitar ${fmt2(rs.kw / 2)} kW.`}</p>{' '}
      <ol className="rack-units" aria-label={`Isi ${rack.name} dari atas ke bawah`}>
        {spaced(rows.map((row) => {
          if (row.kind === 'empty') {
            const n = row.top - row.bottom + 1
            return (
              <li key={`e${row.top}`} className="ru ru-empty" style={{ minHeight: `${Math.min(n, 3) * 26}px` }}>
                <span className="ru-u">{row.bottom === row.top ? `U${row.top}` : `U${row.bottom}–${row.top}`}</span>{' '}
                <span className="ru-name">{`Kosong — bisa diisi server baru (${n}U)`}</span>
              </li>
            )
          }
          const t = UNIT_TYPES[row.unit.type]
          const st = unitStatus(rack, row.unit, sc)
          const top = row.unit.bottom + t.size - 1
          return (
            <li key={row.unit.id}>
              <button
                type="button"
                className={`ru ru-${t.kind} ${selectedUnit === row.unit.id ? 'is-sel' : ''} ${row.unit.sandbox ? 'is-new' : ''}`}
                style={{ minHeight: `${t.size * 26}px` }}
                onClick={() => selectUnit(selectedUnit === row.unit.id ? null : row.unit.id)}
                aria-pressed={selectedUnit === row.unit.id}
              >
                <span className="ru-band" style={{ background: UNIT_KIND_STYLE[t.kind].color }} aria-hidden="true" />
                <span className="ru-u">{`U${t.size > 1 ? `${row.unit.bottom}–${top}` : top}`}</span>{' '}
                <Icon name={UNIT_KIND_STYLE[t.kind].icon} size={15} />
                <span className="ru-name">{row.unit.name}</span>{' '}
                <StatusText status={st} compact />
              </button>
            </li>
          )
        }))}
      </ol>{' '}
      <ul className="unit-legend" aria-label="Arti warna pita unit">
        {spaced((['server', 'switch', 'storage', 'panel'] as const).map((k) => (
          <li key={k}><span className="ru-band" style={{ background: UNIT_KIND_STYLE[k].color }} aria-hidden="true" /><Icon name={UNIT_KIND_STYLE[k].icon} size={14} /> {UNIT_KIND_STYLE[k].word}</li>
        )))}
      </ul>{' '}
      {sel && !compact && <UnitDetail rack={rack} unit={sel} />}
    </section>
  )
}

function UnitDetail({ rack, unit }: { rack: RackDef; unit: RackUnit }) {
  const sc = useStore((s) => s.scenario)
  const t = UNIT_TYPES[unit.type]
  const info = UNIT_INFO[t.kind]
  const st = unitStatus(rack, unit, sc)
  return (
    <div className="unit-detail" role="region" aria-label={`Detail ${unit.name}`}>
      <h4>{unit.name}</h4>{' '}
      <StatusText status={st} />{' '}
      <p><strong>Fungsinya:</strong> {info.what}</p>{' '}
      <p><strong className="lead">Perumpamaannya:</strong> {info.analogy}</p>{' '}
      <dl className="metrics">
        <div><dt>Jenis</dt>{' '}<dd>{t.label}</dd></div>{' '}
        <div><dt>Tinggi</dt>{' '}<dd>{keepUnits(`${t.size}U (±${fmt1(t.size * U_CM)} cm)`)}</dd></div>{' '}
        <div><dt>Daya</dt>{' '}<dd>{keepUnits(st === 'gangguan' && t.kind === 'server' && unitDown(rack, unit, sc) ? '0,00 kW (mati)' : `${fmt2(t.kw)} kW`)}</dd></div>
      </dl>{' '}
      <p><strong>Kalau rusak:</strong> {info.broken}</p>
    </div>
  )
}

export function CapBar({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  const pct = Math.min(100, (value / max) * 100)
  const st: Status = value > max ? 'gangguan' : pct >= 90 ? 'peringatan' : 'normal'
  return (
    <div className="capbar">
      <div className="capbar-top"><span>{label}</span>{' '}<span className="num">{keepUnits(text)}</span></div>{' '}
      <div className={`capbar-track st-${st}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Number(value.toFixed(2))} aria-label={`${label}: ${text}`}>
        <div className="capbar-fill" style={{ width: `${pct}%` }} />
      </div>{' '}
      {st !== 'normal' && <StatusText status={st} compact />}
    </div>
  )
}

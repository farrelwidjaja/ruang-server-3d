import { useStore, type Layer, type Quality } from '../state/store.ts'
import { activeDevices, KIND_ICON, type DeviceKind } from '../data/devices.ts'
import { deviceStatus } from './labels.ts'
import { StatusText } from './Status.tsx'
import { Icon } from './icons.tsx'
import { HEAT_GRADIENT, HEAT_MIN, HEAT_MAX, HEAT_TICKS } from '../sim/heat.ts'
import { fmt2 } from '../sim/model.ts'
import { spaced, keepUnits } from './text.tsx'

const GROUPS: Array<[string, DeviceKind[]]> = [
  ['Rak server', ['rack']],
  ['Listrik', ['ups', 'battery', 'ats', 'generator', 'pdu']],
  ['Pendingin dan lorong', ['crac', 'aisle-cold', 'aisle-hot']],
  ['Jaringan dan kabel', ['core', 'tray']],
  ['Keamanan dan pantau', ['door', 'cctv', 'smoke', 'fire', 'noc']],
  ['Lainnya', ['person']],
]

/** Daftar semua perangkat: pengganti teks untuk adegan 3D, dan cara memilih tanpa mengklik 3D. */
export function DeviceList() {
  const b = useStore((s) => s.b)
  const sc = useStore((s) => s.scenario)
  const select = useStore((s) => s.select)
  return (
    <div className="panel-body">
      <header className="panel-head">
        <span className="dev-icon"><Icon name="list" size={26} /></span>{' '}
        <div><h2 id="panel-title">Daftar perangkat</h2>{' '}<p className="sub">Isi ruangan dalam bentuk teks. Pilih untuk terbang ke perangkatnya.</p></div>
      </header>{' '}
      {spaced(GROUPS.map(([title, kinds]) => (
        <section key={title}>
          <h3>{title}</h3>{' '}
          <ul className="dev-list">
            {spaced(activeDevices(sc).filter((d) => kinds.includes(d.kind)).map((d) => {
              const rs = b.racks[d.id]
              return (
                <li key={d.id}>
                  <button type="button" className="dev-row" onClick={() => select(d.id)}>
                    <Icon name={KIND_ICON[d.kind]} size={20} />
                    <span className="dev-name">{d.name}{' '}{rs && <span className="dev-sub">{keepUnits(` · ${rs.usedU} dari 42U · ${fmt2(rs.kw)} kW`)}</span>}</span>{' '}
                    <StatusText status={deviceStatus(d.id, b, sc)} compact />
                  </button>
                </li>
              )
            }))}
          </ul>
        </section>
      )))}
    </div>
  )
}

export function Legend() {
  return (
    <div className="panel-body">
      <header className="panel-head">
        <span className="dev-icon"><Icon name="info" size={26} /></span>{' '}
        <div><h2 id="panel-title">Legenda</h2>{' '}<p className="sub">Arti warna dan ikon, ditulis dengan kata-kata.</p></div>
      </header>{' '}
      <section>
        <h3>Status perangkat</h3>{' '}
        <ul className="legend">
          <li><StatusText status="normal" /> bekerja seperti seharusnya.</li>{' '}
          <li><StatusText status="peringatan" /> masih bekerja, tapi ada yang perlu diperhatikan.</li>{' '}
          <li><StatusText status="gangguan" /> sedang bermasalah dan butuh tindakan.</li>
        </ul>
      </section>{' '}
      <section>
        <h3>Lapisan</h3>{' '}
        <ul className="legend">
          <li><span className="sw sw-power" /> <strong className="lead">Listrik:</strong> garis kuning dengan panah bergerak = aliran listrik PLN → UPS → PDU → Rak. Hijau = listrik dari baterai UPS. Abu-abu putus-putus = jalur tidak dipakai. Tanda silang merah = jalur terputus.</li>{' '}
          <li><span className="sw sw-cold" /> <span className="sw sw-hot" /> <strong className="lead">Pendingin:</strong> biru = udara dingin dari AC ke lorong dingin dan depan rak. Merah-oranye = udara panas dari belakang rak kembali ke AC.</li>{' '}
          <li><span className="sw sw-net" /> <strong className="lead">Jaringan:</strong> kuning = kabel ke Switch Utama 1, biru muda = kabel ke Switch Utama 2, ungu = kabel antar-switch utama.</li>{' '}
          <li><span className="sw sw-sec" /> <strong className="lead">Keamanan:</strong> kerucut oranye tipis = area pantauan CCTV; cincin oranye = detektor asap, pembaca kartu, dan pemadam gas.</li>
        </ul>
      </section>{' '}
      <section>
        <h3>Peta suhu</h3>{' '}
        <div className="heat-scale" style={{ background: HEAT_GRADIENT }} aria-hidden="true" />
        <div className="heat-ticks">{spaced(HEAT_TICKS.map((t) => <span key={t}>{t === HEAT_MIN ? `Dingin ${t}°C` : t === HEAT_MAX ? `Panas ${t}°C` : `${t}°C`}</span>))}</div>
      </section>{' '}
      <section>
        <h3>Penanda lain</h3>{' '}
        <ul className="legend">
          <li><span className="sw sw-focus" /> Garis tepi oranye = perangkat yang sedang dipilih.</li>{' '}
          <li>Lampu kecil di atap rak: hijau, kuning, atau merah sesuai status. Arti lengkapnya selalu ditulis di label rak.</li>
        </ul>
      </section>
    </div>
  )
}

export function Settings() {
  const reduced = useStore((s) => s.reducedMotion)
  const sys = useStore((s) => s.systemReducedMotion)
  const quality = useStore((s) => s.quality)
  const autoLevel = useStore((s) => s.autoLevel)
  const sound = useStore((s) => s.sound)
  const s = useStore.getState()
  const q: Array<[Quality, string]> = [['auto', `Otomatis (sekarang ${autoLevel})`], ['rendah', 'Rendah'], ['sedang', 'Sedang'], ['tinggi', 'Tinggi']]
  return (
    <div className="panel-body">
      <header className="panel-head">
        <span className="dev-icon"><Icon name="settings" size={26} /></span>{' '}
        <div><h2 id="panel-title">Pengaturan</h2></div>
      </header>{' '}
      <label className="switch-row">
        <input type="checkbox" checked={reduced} onChange={(e) => s.setReducedMotion(e.target.checked)} />
        <span><strong>Kurangi gerakan</strong><br />{' '}Kamera pindah langsung tanpa terbang, lampu berhenti berkedip, aliran tidak bergerak.{sys && ' Perangkatmu juga meminta gerakan dikurangi, jadi ini sudah aktif otomatis.'}</span>
      </label>{' '}
      <label className="switch-row">
        <input type="checkbox" checked={sound} onChange={(e) => s.setSound(e.target.checked)} />
        <span><strong>Suara</strong><br />{' '}Bunyi pendek saat menjawab misi dan kuis. Mati kecuali kamu nyalakan.</span>
      </label>{' '}
      <fieldset className="radio-group">
        <legend>Kualitas gambar 3D</legend>{' '}
        {spaced(q.map(([v, label]) => (
          <label key={v}><input type="radio" name="kualitas" value={v} checked={quality === v} onChange={() => s.setQuality(v)} /> {label}</label>
        )))}{' '}
        <p className="hint">Rendah: tanpa bayangan dan resolusi lebih kecil, cocok untuk ponsel lama. Tinggi: bayangan lembut, cocok untuk komputer.</p>
      </fieldset>
    </div>
  )
}

export const LAYERS: Array<[Layer, string, string]> = [
  ['none', 'Tanpa lapisan', 'layers'],
  ['power', 'Listrik', 'bolt'],
  ['cooling', 'Pendingin', 'snow'],
  ['network', 'Jaringan', 'network'],
  ['security', 'Keamanan', 'camera'],
  ['heat', 'Peta suhu', 'heat'],
]

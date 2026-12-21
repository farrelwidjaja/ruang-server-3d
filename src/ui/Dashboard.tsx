import { useStore } from '../state/store.ts'
import { fmt1, fmt2, r1 } from '../sim/model.ts'
import { StatusText } from './Status.tsx'
import { Icon } from './icons.tsx'
import { PowerChain } from './PowerChain.tsx'
import { spaced, keepUnits } from './text.tsx'

const START_DAYS = 214

export function SimBadge() {
  return <p className="sim-badge"><Icon name="info" size={16} /> Data simulasi untuk belajar</p>
}

export function Dashboard() {
  const b = useStore((s) => s.b)
  const sc = useStore((s) => s.scenario)
  const history = useStore((s) => s.history)
  const t = useStore((s) => s.live.t)
  const select = useStore((s) => s.select)
  const hours = 6 + Math.floor(t / 3600)
  const mins = Math.floor((t % 3600) / 60)
  // PUE dihitung dari angka yang tampil di layar
  const pue = fmt2(b.totalKw / b.itKw)
  return (
    <div className="panel-body">
      <header className="panel-head">
        <span className="dev-icon"><Icon name="gauge" size={26} /></span>{' '}
        <div><h2 id="panel-title">Dashboard ruangan</h2>{' '}<SimBadge /></div>
      </header>{' '}

      <div className="kpis">
        <Kpi label="Suhu ruangan" value={`${fmt1(b.roomTemp)}°C`} sub={`Kelembapan ${b.humidity}%`} />{' '}
        <Kpi label="Total daya gedung" value={`${fmt1(b.totalKw)} kW`} sub={`Khusus server ${fmt1(b.itKw)} kW`} />{' '}
        <Kpi label="Beban UPS" value={`${b.upsLoadPct}%`} sub={`Sisa baterai saat padam ±${b.batteryMinutes} menit`} />{' '}
        <Kpi label="PUE" value={pue} sub="Makin dekat ke 1, makin hemat" />
      </div>{' '}

      <section>
        <h3>Rantai listrik</h3>{' '}
        <PowerChain />
      </section>{' '}

      <section>
        <h3>Ke mana listriknya pergi?</h3>{' '}
        <dl className="metrics">
          <div><dt>Server di 8 rak</dt>{' '}<dd>{keepUnits(`${fmt1(b.itKw)} kW`)}</dd></div>{' '}
          <div><dt>Pendingin (AC)</dt>{' '}<dd>{keepUnits(`${fmt1(b.coolingKw)} kW`)}</dd></div>{' '}
          <div><dt>Pendukung (lampu, NOC, keamanan, rugi UPS)</dt>{' '}<dd>{keepUnits(`${fmt1(b.supportKw)} kW`)}</dd></div>{' '}
          <div className="total"><dt>Total gedung</dt>{' '}<dd>{keepUnits(`${fmt1(b.totalKw)} kW`)}</dd></div>
        </dl>{' '}
        <p className="formula">{`PUE = total gedung ÷ listrik server = ${fmt1(b.totalKw)} ÷ ${fmt1(b.itKw)} = ${pue}`}</p>{' '}
        <p className="hint">PUE membandingkan total listrik gedung dengan listrik untuk server. Semakin dekat ke 1, semakin hemat. Contoh: PUE 1,5 berarti dari 150 kW listrik, 100 kW untuk server dan 50 kW untuk pendingin dan pendukung.</p>
      </section>{' '}

      <section>
        <h3>Peringatan aktif</h3>{' '}
        {b.alerts.length === 0 ? (
          <p className="all-ok"><StatusText status="normal" /> Semua normal</p>
        ) : (
          <ul className="alerts">
            {spaced(b.alerts.map((a, i) => (
              <li key={i}>
                <button type="button" className="alert-row" onClick={() => select(a.device)}>
                  <StatusText status={a.status} compact />{' '}
                  <span>{a.text}</span>
                </button>
              </li>
            )))}
          </ul>
        )}
      </section>{' '}

      <section>
        <h3>Grafik 3 menit terakhir</h3>{' '}
        <LineChart title="Suhu ruangan" unit="°C" data={history.map((h) => h.temp)} color="#2f8cff" />{' '}
        <LineChart title="Total daya gedung" unit="kW" data={history.map((h) => h.power)} color="#d97706" />
      </section>{' '}

      <section>
        <h3>Uptime (lama menyala tanpa putus)</h3>{' '}
        <p className="uptime">{`Layanan sudah menyala tanpa putus selama ${START_DAYS} hari ${hours} jam ${mins} menit.`}</p>{' '}
        <p className="hint">{sc.power !== 'normal' ? 'Walau PLN padam, uptime tidak terputus karena UPS dan generator mengambil alih.' : 'Uptime terputus hanya kalau layanan benar-benar mati, bukan saat PLN padam, karena ada UPS dan generator.'}</p>
      </section>
    </div>
  )
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>{' '}
      <span className="kpi-value">{value}</span>{' '}
      <span className="kpi-sub">{sub}</span>
    </div>
  )
}

export function LineChart({ title, unit, data, color }: { title: string; unit: string; data: number[]; color: string }) {
  const W = 340
  const H = 176
  const L = 54 // ruang kiri untuk angka sumbu
  const T = 30 // ruang atas untuk satuan, supaya tidak bertabrakan dengan angka
  const B = 30
  if (data.length < 2) return <p className="hint">{`Grafik ${title.toLowerCase()} sedang mengumpulkan data…`}</p>
  let min = Math.min(...data)
  let max = Math.max(...data)
  if (max - min < 1) { const mid = (max + min) / 2; min = mid - 0.5; max = mid + 0.5 }
  min = r1(min - 0.2)
  max = r1(max + 0.2)
  const x = (i: number) => L + (i / (data.length - 1)) * (W - L - 12)
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - B - T)
  const pts = data.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const last = data[data.length - 1]
  return (
    <figure className="chart">
      <figcaption>{`${title}: sekarang ${fmt1(last)} ${unit}`}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} 3 menit terakhir, dari ${fmt1(data[0])} sampai ${fmt1(last)} ${unit}`}>
        <text x={8} y={16} className="tick unit">{`Satuan: ${unit}`}</text>{' '}
        <line x1={L} y1={T} x2={L} y2={H - B} className="axis" />
        <line x1={L} y1={H - B} x2={W - 12} y2={H - B} className="axis" />
        {spaced([max, (max + min) / 2, min].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - 12} y1={y(v)} y2={y(v)} className="grid" />
            <text x={L - 8} y={y(v)} textAnchor="end" dominantBaseline="central" className="tick">{fmt1(v)}</text>
          </g>
        )))}{' '}
        <text x={L} y={H - 9} className="tick">3 menit lalu</text>{' '}
        <text x={W - 12} y={H - 9} textAnchor="end" className="tick">sekarang</text>
        <polyline points={pts} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" />
        <circle cx={x(data.length - 1)} cy={y(last)} r={4} fill={color} />
      </svg>
    </figure>
  )
}

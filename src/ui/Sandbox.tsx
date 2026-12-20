import { useEffect, useState } from 'react'
import { useStore } from '../state/store.ts'
import { ALL_RACKS, EXTRA_RACKS, activeRacks, RACK_U, UNIT_TYPES, RACK_POWER_LIMIT, type RackUnit, type UnitTypeId } from '../data/racks.ts'
import { rackUnits, rackLimits, fmt1, fmt2, UPS_CAPACITY_KW, CRAC_CAPACITY_KW } from '../sim/model.ts'
import { RackView, CapBar } from './DevicePanel.tsx'
import { StatusText } from './Status.tsx'
import { Icon } from './icons.tsx'
import { DEVICE_MAP } from '../data/devices.ts'
import { spaced } from './text.tsx'

const ADDABLE: UnitTypeId[] = ['srv1', 'srv2', 'sto2']

/** Cari posisi U kosong paling atas yang muat. */
function findSlot(units: RackUnit[], size: number): number | null {
  const used = new Set<number>()
  for (const u of units) for (let k = 0; k < UNIT_TYPES[u.type].size; k++) used.add(u.bottom + k)
  for (let bottom = RACK_U - size + 1; bottom >= 1; bottom--) {
    let free = true
    for (let k = 0; k < size; k++) if (used.has(bottom + k)) { free = false; break }
    if (free) return bottom
  }
  return null
}

export function SandboxPanel() {
  const sc = useStore((s) => s.scenario)
  const b = useStore((s) => s.b)
  const active = useStore((s) => s.activeMission)
  const [pickedId, setRackId] = useState('rak-b4')
  const [msg, setMsg] = useState<string | null>(null)
  // rak yang dipilih bisa saja baru dilepas: kembali ke Rak B4
  const rackId = b.racks[pickedId] ? pickedId : 'rak-b4'
  const rack = ALL_RACKS.find((r) => r.id === rackId)!
  const rs = b.racks[rackId]
  const racksNow = activeRacks(sc)
  const limits = rackLimits()
  const atMax = racksNow.length >= limits.max
  const extra = sc.extra[rackId] ?? []
  const units = rackUnits(rack, sc)
  // kamera langsung menyorot rak yang sedang dipakai di sandbox
  useEffect(() => { if (!active) useStore.getState().select(rackId, { panel: false }) }, [rackId, active])

  const add = (type: UnitTypeId) => {
    const t = UNIT_TYPES[type]
    const units = rackUnits(rack, sc)
    const slot = findSlot(units, t.size)
    if (slot === null) {
      setMsg(`Rak penuh: ${rs.usedU} dari ${RACK_U}U terisi. Tidak ada tempat untuk ${t.label}.`)
      return
    }
    const n = (extra.length ?? 0) + 1
    const unit: RackUnit = { id: `${rackId}-baru-${Date.now()}`, type, bottom: slot, name: `${t.label} baru ${n}`, sandbox: true }
    useStore.getState().patchScenario({ extra: { ...sc.extra, [rackId]: [...extra, unit] } })
    useStore.getState().focusOn(rackId)
    setMsg(`${t.label} dipasang di U${slot}${t.size > 1 ? `–${slot + t.size - 1}` : ''}.`)
  }
  const removeLast = () => {
    if (!extra.length) return
    useStore.getState().patchScenario({ extra: { ...sc.extra, [rackId]: extra.slice(0, -1) } })
    setMsg('Server terakhir yang kamu tambahkan sudah dilepas.')
  }
  const resetAll = () => {
    useStore.getState().patchScenario({ extra: {}, removed: [], extraRacks: 0 })
    setRackId('rak-b4')
    setMsg('Semua rak kembali ke keadaan awal: 8 rak dengan isi semula.')
  }
  const addRack = () => {
    if (atMax) return
    const next = EXTRA_RACKS[sc.extraRacks]
    useStore.getState().patchScenario({ extraRacks: sc.extraRacks + 1 })
    setRackId(next.id)
    setMsg(`${next.name} dipasang di ujung timur baris ${next.row}. Isinya baru panel kabel dan switch rak, jadi masih banyak U kosong.`)
  }
  const removeRack = () => {
    if (!sc.extraRacks) return
    const last = EXTRA_RACKS[sc.extraRacks - 1]
    const extraUnits = { ...sc.extra }
    delete extraUnits[last.id]
    useStore.getState().patchScenario({ extraRacks: sc.extraRacks - 1, extra: extraUnits })
    setRackId(sc.extraRacks > 1 ? EXTRA_RACKS[sc.extraRacks - 2].id : 'rak-b4')
    setMsg(`${last.name} beserta isinya sudah dilepas.`)
  }
  const limitWhy = limits.reason === 'pendingin'
    ? `pendingin hanya cukup untuk ${limits.byCooling} rak`
    : limits.reason === 'listrik' ? `UPS hanya cukup untuk ${limits.byPower} rak` : `lantai hanya muat ${limits.bySpace} rak`

  type Warn = { status: 'peringatan' | 'gangguan'; text: string }
  const rackName = DEVICE_MAP[rackId].name
  // status rak yang sedang dipilih (ambang sama dengan bilah kapasitas di bawahnya, 90% = peringatan)
  const warnings: Warn[] = []
  if (rs.usedU >= RACK_U) warnings.push({ status: 'peringatan', text: `Rak penuh: ${rs.usedU} dari ${RACK_U}U terisi` })
  else if (rs.usedU >= RACK_U * 0.9) warnings.push({ status: 'peringatan', text: `Rak hampir penuh: ${rs.usedU} dari ${RACK_U}U terisi` })
  if (rs.kw > RACK_POWER_LIMIT) warnings.push({ status: 'gangguan', text: `Daya ${fmt2(rs.kw)} kW melebihi kemampuan PDU rak (${fmt1(RACK_POWER_LIMIT)} kW)` })
  else if (rs.kw >= RACK_POWER_LIMIT * 0.9) warnings.push({ status: 'peringatan', text: `Daya rak ${fmt2(rs.kw)} kW, mendekati batas PDU (${fmt1(RACK_POWER_LIMIT)} kW)` })
  if (rs.inlet >= 27) warnings.push({ status: 'peringatan', text: `Udara masuk rak ${fmt1(rs.inlet)}°C, di atas batas aman 27°C` })
  // status seluruh ruangan: semua rak yang melanggar batas (termasuk rak terpilih), UPS, dan pendingin
  const room: Warn[] = []
  for (const r of racksNow) {
    const o = b.racks[r.id]
    if (!o) continue
    const who = r.id === rackId ? `${r.name} (rak terpilih)` : r.name
    if (o.kw > RACK_POWER_LIMIT) room.push({ status: 'gangguan', text: `${who}: daya ${fmt2(o.kw)} kW melebihi kemampuan PDU rak (${fmt1(RACK_POWER_LIMIT)} kW)` })
    if (o.inlet >= 27) room.push({ status: 'peringatan', text: `${who}: udara masuk ${fmt1(o.inlet)}°C, di atas batas aman 27°C` })
  }
  if (b.upsLoadKw > UPS_CAPACITY_KW) room.push({ status: 'gangguan', text: `Beban UPS ${fmt1(b.upsLoadKw)} kW melebihi kemampuan UPS (${UPS_CAPACITY_KW} kW)` })
  else if (b.upsLoadPct >= 90) room.push({ status: 'peringatan', text: `Beban UPS ${b.upsLoadPct}%, mendekati batas` })
  if (b.heatKw > b.coolingCapacityKw) room.push({ status: 'gangguan', text: `Pendingin tidak lagi cukup: panas ${fmt1(b.heatKw)} kW, kemampuan AC ${fmt1(b.coolingCapacityKw)} kW. Suhu akan naik melewati batas aman.` })
  else if (b.heatKw > b.coolingCapacityKw * 0.9) room.push({ status: 'peringatan', text: `Pendingin hampir penuh: ${fmt1(b.heatKw)} dari ${fmt1(b.coolingCapacityKw)} kW` })
  room.sort((x, y) => (x.status === y.status ? 0 : x.status === 'gangguan' ? -1 : 1))

  if (active) {
    return (
      <div className="panel-body">
        <h2 id="panel-title">Sandbox</h2>{' '}
        <p>Sandbox tidak bisa dipakai saat misi berjalan, supaya angka misi tidak berubah. Selesaikan atau keluar dari misi dulu.</p>
      </div>
    )
  }

  return (
    <div className="panel-body">
      <header className="panel-head">
        <span className="dev-icon"><Icon name="sandbox" size={26} /></span>{' '}
        <div><h2 id="panel-title">Sandbox: coba tambah rak dan server</h2>{' '}<p className="sub">Hanya percobaan. Tidak mengubah progres misi dan kuis.</p></div>
      </header>{' '}
      <section className="rack-count">
        <h3>Jumlah rak</h3>{' '}
        <p className="score-big"><span className="lead">{`${racksNow.length} rak`}</span> <span className="lead hint">{`dari batas ${limits.max} rak`}</span></p>{' '}
        <p className="hint">{`Batas ${limits.max} rak dipilih dari yang paling kecil: lantai muat ${limits.bySpace} rak, UPS ${UPS_CAPACITY_KW} kW cukup untuk ${limits.byPower} rak, dan 2 AC (${2} × ${CRAC_CAPACITY_KW} kW, AC ketiga hanya cadangan) cukup untuk ${limits.byCooling} rak. Hitungannya menganggap setiap rak nanti terisi rata-rata ${fmt2(limits.avgKw)} kW seperti rak sekarang.`}</p>{' '}
        <div className="btn-grid">
          <button type="button" className="btn" onClick={addRack} disabled={atMax} aria-describedby={atMax ? 'alasan-rak' : undefined}><Icon name="plus" size={18} /> Tambah rak</button>{' '}
          <button type="button" className="btn btn-ghost" onClick={removeRack} disabled={!sc.extraRacks} aria-describedby={!sc.extraRacks ? 'alasan-hapus' : undefined}><Icon name="minus" size={18} /> Hapus rak terakhir yang ditambah</button>
        </div>{' '}
        {atMax && <p id="alasan-rak" className="hint"><Icon name="warn" size={16} />{` Tombol tambah rak mati karena batas ${limits.max} rak sudah tercapai: ${limitWhy}.`}</p>}{' '}
        {!sc.extraRacks && <p id="alasan-hapus" className="hint"><Icon name="info" size={16} /> Hanya rak baru dari sandbox yang bisa dihapus. Delapan rak awal tetap terpasang.</p>}
      </section>{' '}
      <label className="field">
        <span>Pilih rak untuk diisi</span>
        <select value={rackId} onChange={(e) => { setRackId(e.target.value); setMsg(null) }} name="pilih-rak">
          {racksNow.map((r) => <option key={r.id} value={r.id}>{`${r.name}: ${b.racks[r.id].usedU} dari ${RACK_U}U, ${fmt2(b.racks[r.id].kw)} kW`}</option>)}
        </select>
      </label>{' '}
      <div className="btn-grid">
        {spaced(ADDABLE.map((t) => {
          const full = findSlot(units, UNIT_TYPES[t].size) === null
          return (
            <button key={t} type="button" className="btn" onClick={() => add(t)} disabled={full} aria-describedby={full ? `alasan-${t}` : undefined}>
              <Icon name="plus" size={18} />{` Tambah ${UNIT_TYPES[t].label} (${fmt2(UNIT_TYPES[t].kw)} kW, ${UNIT_TYPES[t].size}U)`}
            </button>
          )
        }))}{' '}
        <button type="button" className="btn btn-ghost" onClick={removeLast} disabled={!extra.length}><Icon name="minus" size={18} /> Lepas yang terakhir ditambah</button>{' '}
        <button type="button" className="btn btn-ghost" onClick={resetAll}><Icon name="reset" size={18} /> Kembalikan semua rak</button>
      </div>{' '}
      {(() => {
        const blocked = ADDABLE.filter((t) => findSlot(units, UNIT_TYPES[t].size) === null)
        if (!blocked.length) return null
        // satu alasan bila semua tombol tambah mati karena rak penuh, supaya tidak berulang tiga kali
        if (blocked.length === ADDABLE.length && rs.usedU >= RACK_U) {
          return blocked.map((t, i) => (
            <p key={t} id={`alasan-${t}`} className={i === 0 ? 'hint' : 'sr-only'}><Icon name="warn" size={16} />{` Tombol tambah mati karena ${DEVICE_MAP[rackId].name} sudah penuh (${rs.usedU} dari ${RACK_U}U terisi). Pilih rak lain atau lepas unit dulu.`}</p>
          ))
        }
        return blocked.map((t) => (
          <p key={t} id={`alasan-${t}`} className="hint"><Icon name="warn" size={16} />{` Tidak bisa menambah ${UNIT_TYPES[t].label}: ${DEVICE_MAP[rackId].name} tidak punya ${UNIT_TYPES[t].size}U kosong yang bersebelahan (${rs.usedU} dari ${RACK_U}U terisi). Pilih rak lain atau lepas unit dulu.`}</p>
        ))
      })()}{' '}
      <p aria-live="polite" className="hint">{msg}</p>{' '}
      <div className="capbars">
        <CapBar label={`Unit ${DEVICE_MAP[rackId].name}`} value={rs.usedU} max={RACK_U} text={`${rs.usedU} dari ${RACK_U}U`} />{' '}
        <CapBar label="Daya rak (PDU)" value={rs.kw} max={RACK_POWER_LIMIT} text={`${fmt2(rs.kw)} dari ${fmt1(RACK_POWER_LIMIT)} kW`} />{' '}
        <CapBar label="Beban UPS" value={b.upsLoadKw} max={UPS_CAPACITY_KW} text={`${fmt1(b.upsLoadKw)} dari ${UPS_CAPACITY_KW} kW`} />{' '}
        <CapBar label="Pendingin" value={b.heatKw} max={b.coolingCapacityKw} text={`${fmt1(b.heatKw)} dari ${fmt1(b.coolingCapacityKw)} kW`} />
      </div>{' '}
      <section aria-live="polite" className="sb-status">
        <h3>Peringatan seluruh ruangan</h3>{' '}
        {room.length === 0 ? <p className="all-ok"><StatusText status="normal" />{' '}<span>Tidak ada gangguan di rak mana pun, UPS, maupun pendingin.</span></p> : (
          <ul className="alerts">{spaced(room.map((w) => <li key={w.text} className="alert-row static"><StatusText status={w.status} compact />{' '}<span>{w.text}</span></li>))}</ul>
        )}{' '}
        <h3>{`Rak terpilih: ${rackName}`}</h3>{' '}
        {warnings.length === 0 ? <p className="all-ok"><StatusText status="normal" />{' '}<span>{`${rackName} masih dalam batas aman.`}</span></p> : (
          <ul className="alerts">{spaced(warnings.map((w) => <li key={w.text} className="alert-row static"><StatusText status={w.status} compact />{' '}<span>{w.text}</span></li>))}</ul>
        )}
      </section>{' '}
      <RackView rack={rack} compact />
    </div>
  )
}

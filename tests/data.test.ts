// Uji data dan angka: dijalankan dengan `npm test` (Node, tanpa browser).
import { RACKS, UNIT_TYPES, RACK_U } from '../src/data/racks.ts'
import { DEVICES, DEVICE_MAP } from '../src/data/devices.ts'
import { building, BASE_SCENARIO, heatTarget, r1 } from '../src/sim/model.ts'
import { searchDevices, searchGlossary } from '../src/lib/search.ts'
import { MISSIONS, scoreOf } from '../src/data/missions.ts'
import { TOUR, CONCEPTS, GLOSSARY, GLOSSARY_ALIASES, QUIZ } from '../src/data/learn.ts'
import { heatColor } from '../src/sim/heat.ts'

let pass = 0
let fail = 0
function ok(cond: unknown, name: string) {
  if (cond) pass++
  else { fail++; console.error('GAGAL:', name) }
}

const live = { t: 0, heatOffset: 0, batteryPct: 100 }
const b = building(BASE_SCENARIO, live)

// rak: 8 rak, 42U, unit tidak bertumpuk
ok(RACKS.length === 8, '8 rak')
for (const r of RACKS) {
  const used = new Set<number>()
  let overlap = false
  for (const u of r.units) for (let k = 0; k < UNIT_TYPES[u.type].size; k++) {
    const pos = u.bottom + k
    if (used.has(pos) || pos < 1 || pos > RACK_U) overlap = true
    used.add(pos)
  }
  ok(!overlap, `${r.name}: unit tidak bertumpuk`)
  ok(b.racks[r.id].usedU === used.size, `${r.name}: jumlah U cocok`)
}
// total daya
const sumRacks = r1(RACKS.reduce((s, r) => s + b.racks[r.id].kw, 0))
ok(sumRacks === b.itKw, `total daya rak ${sumRacks} = daya server ${b.itKw}`)
ok(r1(b.itKw + b.coolingKw + b.supportKw) === b.totalKw, 'server + pendingin + pendukung = total gedung')
ok(Math.abs(b.pue - b.totalKw / b.itKw) < 0.006, `PUE ${b.pue} dihitung dari angka tampil`)
ok(b.pue > 1.3 && b.pue < 1.8, 'PUE wajar')
ok(b.racks['rak-a3'].usedU === 40 && b.racks['rak-a3'].kw === 7.85, 'Rak A3 hampir penuh: 40U, 7,85 kW')
ok(b.racks['rak-b4'].usedU === 12, 'Rak B4 longgar')
ok(b.activeCracs.length === 2 && b.heatKw < b.coolingCapacityKw, 'dua AC cukup')
ok(heatTarget({ ...BASE_SCENARIO, failedCrac: 'ac-1' }) > 5, 'AC rusak membuat suhu naik')
ok(heatTarget({ ...BASE_SCENARIO, failedCrac: 'ac-1', standbyOn: true }) === 0, 'AC cadangan memulihkan')
const net = building({ ...BASE_SCENARIO, netCut: true }, live)
ok(net.racks['rak-b4'].status === 'gangguan' && net.racks['rak-b3'].status === 'peringatan' && net.racks['rak-a2'].status === 'normal', 'kabel putus: B4 gangguan, B3 cadangan')
const down = building({ ...BASE_SCENARIO, serverDown: true }, live)
ok(down.racks['rak-b2'].kw === r1(b.racks['rak-b2'].kw - UNIT_TYPES.srv2.kw), 'server mati tidak memakai daya')
ok(RACKS.find((r) => r.id === 'rak-b2')!.units.some((u) => u.name === 'Server Aplikasi B2 03'), 'server misi 3 ada')

// pencarian
const top = (q: string) => searchDevices(q)[0]?.device.id
ok(top('ups') === 'ups', 'cari ups')
ok(top('generatr') === 'generator', 'cari generatr (typo)')
ok(top('rak a2') === 'rak-a2', 'cari rak a2')
ok(top('raka2') === 'rak-a2', 'cari raka2')
ok(searchDevices('ac').every((h) => h.device.kind === 'crac'), 'cari ac hanya AC')
ok(searchDevices('ac').length === 3, 'cari ac menemukan 3 AC')
ok(top('genset') === 'generator', 'cari genset')
ok(top('pdu') === 'pdu', 'cari pdu')
ok(top('cctv') !== undefined && DEVICE_MAP[top('cctv')!].kind === 'cctv', 'cari cctv')
ok(searchDevices('xyzzy').length === 0, 'cari kata asal tidak menemukan apa-apa')
ok(searchDevices('kulkas').length === 0, 'cari kulkas tidak menemukan apa-apa')
ok(top('pemadm') === 'fire', 'cari pemadm (typo)')
ok(top('swich utama') !== undefined && DEVICE_MAP[top('swich utama')!].kind === 'core', 'cari swich utama (typo)')

// materi
ok(TOUR.length >= 10 && TOUR.length <= 12, 'tur 10 sampai 12 langkah')
ok(TOUR.every((s) => s.target === null || DEVICE_MAP[s.target]), 'target tur valid')
ok(CONCEPTS.length >= 7 && CONCEPTS.every((c) => DEVICE_MAP[c.target]), 'kartu konsep >= 7 dengan target valid')
const terms = GLOSSARY.map(([t]) => t.toLowerCase())
for (const need of ['data center', 'rak', 'u (unit', 'server', 'switch', 'storage', 'ups', 'pdu', 'crac', 'generator', 'noc', 'redundansi', 'n+1', 'pue', 'uptime', 'heatmap']) {
  ok(terms.some((t) => t.startsWith(need)), `glosarium punya ${need}`)
}
ok(QUIZ.length >= 10 && QUIZ.every((q) => q.answer >= 0 && q.answer < q.options.length), 'kuis >= 10 soal valid')
ok(QUIZ.every((q) => q.options.some((o, i) => i !== q.answer && o.length >= q.options[q.answer].length)), 'kuis: jawaban benar bukan yang terpanjang')
ok(new Set(QUIZ.map((q) => q.answer)).size === 4, 'kuis: posisi jawaban benar tersebar di A sampai D')
ok(MISSIONS.length >= 5, '5 misi')
for (const m of MISSIONS) {
  ok(DEVICE_MAP[m.focus], `misi ${m.id}: fokus valid`)
  const sb = building({ ...BASE_SCENARIO, ...m.setup }, live)
  for (const [i, st] of m.steps.entries()) {
    const opts = st.options(sb)
    ok(opts.filter((o) => o.correct).length === 1, `misi ${m.id} langkah ${i + 1}: tepat satu jawaban benar`)
    ok(opts.filter((o) => !o.correct).every((o) => o.feedback.length > 20), `misi ${m.id} langkah ${i + 1}: umpan balik salah`)
    ok(opts.some((o) => !o.correct && o.text.length >= opts.find((x) => x.correct)!.text.length), `misi ${m.id} langkah ${i + 1}: jawaban benar bukan yang terpanjang`)
    ok(st.hints.length >= 3, `misi ${m.id} langkah ${i + 1}: 3 petunjuk`)
  }
}
ok(DEVICES.every((d) => d.what && d.analogy && d.ifBroken), 'semua perangkat punya penjelasan')

// glosarium toleran salah ketik
const gl = (q: string) => searchGlossary(q, GLOSSARY, GLOSSARY_ALIASES).map(([t]) => t)
ok(gl('batre').includes('UPS') && gl('batre').includes('Lemari baterai'), 'glosarium: batre → UPS dan lemari baterai')
ok(gl('jenrator')[0] === 'Generator', 'glosarium: jenrator → Generator')
ok(gl('pendigin').includes('CRAC'), 'glosarium: pendigin → CRAC')
ok(gl('xyzqw').length === 0, 'glosarium: kata acak tidak cocok')

// skor misi: 100 − 30 per jawaban kurang tepat − 10 per petunjuk, paling rendah 10
ok(scoreOf([{ wrong: 0, hints: 0 }, { wrong: 0, hints: 1 }, { wrong: 1, hints: 0 }]).total === 60, 'skor 1 salah + 1 petunjuk = 60')
ok(scoreOf([{ wrong: 0, hints: 0 }]).total === 100, 'skor sempurna 100')
ok(scoreOf([{ wrong: 3, hints: 3 }]).total === 10, 'skor terendah 10')

// skala warna peta suhu sesuai legenda
{
  const [r1, g1, b1] = heatColor(32.5)
  ok(r1 > 230 && g1 < 120 && b1 < 60, 'suhu 32,5°C berwarna oranye-merah')
  const [r2, , b2] = heatColor(22)
  ok(b2 > r2 * 2, 'suhu 22°C berwarna toska')
  const [r3, g3] = heatColor(19)
  ok(r3 < 80 && g3 < 140, 'suhu 19°C berwarna biru')
}


// --- revisi kecil: rak tambahan sandbox ---
{
  const { activeRacks, EXTRA_RACKS } = await import('../src/data/racks.ts')
  const { rackLimits } = await import('../src/sim/model.ts')
  const { activeDevices } = await import('../src/data/devices.ts')
  const lim = rackLimits()
  ok(lim.max >= 9 && lim.max <= RACKS.length + EXTRA_RACKS.length, `batas rak masuk akal (${lim.max})`)
  ok(lim.max === Math.min(lim.bySpace, lim.byPower, lim.byCooling), 'batas rak = batas terkecil')
  const sc2 = { ...BASE_SCENARIO, extraRacks: 2 }
  const b2 = building(sc2, live)
  ok(activeRacks(sc2).length === 10 && Object.keys(b2.racks).length === 10, 'dua rak tambahan dihitung di gedung')
  ok(b2.itKw > b.itKw, 'rak tambahan menambah daya IT')
  ok(activeDevices(sc2).filter((d) => d.kind === 'rack').length === 10, 'rak tambahan punya perangkat')
  ok(DEVICE_MAP['rak-a5'] && DEVICE_MAP['rak-a5'].name === 'Rak A5', 'rak A5 terdaftar')
  const back = building({ ...sc2, extraRacks: 0 }, live)
  ok(Object.keys(back.racks).length === 8 && back.itKw === b.itKw, 'kembali ke 8 rak persis seperti awal')
  // ruang lantai: rak tambahan tidak menimpa rak lain
  const pos = activeRacks({ extraRacks: EXTRA_RACKS.length }).map((r) => `${r.row}${r.index}`)
  ok(new Set(pos).size === pos.length, 'posisi rak tidak ada yang sama')
}
// --- revisi kecil: aritmetika skor misi ---
{
  const a = scoreOf([{ wrong: 1, hints: 1 }, { wrong: 0, hints: 0 }])
  ok(a.total === 100 - 30 - 10 && a.total === 60, `skenario A: 1 salah + 1 petunjuk = 60 (dapat ${a.total})`)
  const bb = scoreOf([{ wrong: 0, hints: 0 }, { wrong: 0, hints: 0 }, { wrong: 0, hints: 0 }])
  ok(bb.total === 100, `skenario B: semua benar tanpa petunjuk = 100 (dapat ${bb.total})`)
  const c = scoreOf([{ wrong: 3, hints: 3 }])
  ok(c.total === 10, `skor tidak turun di bawah 10 (dapat ${c.total})`)
}
console.log(`\n${pass} lulus, ${fail} gagal`)
if (fail) process.exit(1)

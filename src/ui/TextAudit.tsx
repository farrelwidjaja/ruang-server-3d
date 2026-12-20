// Pemeriksa teks otomatis (hanya aktif dengan ?uji3d&jalankan=teks).
// Membuka setiap panel, tab, langkah tur, langkah misi, dan keadaan sandbox, lalu membaca teks setiap
// komponen dengan tiga cara (textContent, innerText, dan simpul teks yang dipangkas lalu disambung).
// Setiap sambungan dua potongan teks di dalam satu komponen yang menghasilkan kata menempel dicatat.
// Atribut aksesibilitas (aria-label, title, alt, placeholder) dan teks SVG denah juga diperiksa.
import { useEffect, useState } from 'react'
import { useStore } from '../state/store.ts'
import { DEVICES } from '../data/devices.ts'
import { TOUR } from '../data/learn.ts'
import { MISSIONS } from '../data/missions.ts'
import { startMission, endMission } from './Missions.tsx'
import { RACKS } from '../data/racks.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const SINGLE_OK = /^(?:[A-B][1-6]|U\d{1,2}|\d+U|\d+(?:[.,]\d+)?(?:kW|kWh|W|L|cm|m|px|ms|s|%|°C)|N\+1|3D|2D|404|CRAC\d?)$/

function attrIssues(): string[] {
  const out: string[] = []
  for (const el of Array.from(document.querySelectorAll('[aria-label],[title],[alt],[placeholder]'))) {
    if (el.closest('[data-audit-ignore]')) continue
    for (const a of ['aria-label', 'title', 'alt', 'placeholder']) {
      const v = el.getAttribute(a)
      if (!v) continue
      for (const w of v.split(/[\s"“”'‘’(),.:;!?·/→←–—\-[\]{}…=+×÷<>|]+/)) {
        if (w && !SINGLE_OK.test(w) && /\p{Ll}{2,}\d|\d\p{Ll}{3,}|\p{Lu}{3,}\d/u.test(w)) out.push(`atribut ${a}: "${w}" dalam "${v.slice(0, 80)}"`)
      }
      // huruf kecil langsung huruf besar (PrediksiMenurutmu) atau tanda baca langsung huruf (terjadi?Listrik)
      const m = v.replace(/kWh?|PLN|UPS|NOC|CRAC|ATS|PDU|PUE|CCTV/g, ' ').match(/\p{Ll}\p{Lu}|[?!;:,]\p{L}|\p{L}\.\p{L}/u)
      if (m) out.push(`atribut ${a}: "…${m[0]}…" dalam "${v.slice(0, 80)}"`)
    }
  }
  return out
}

// ---- pemeriksaan per komponen dengan tiga cara membaca teks ----
// (a) textContent: teks mentah DOM, spasi harus ada sebagai karakter sungguhan
// (b) innerText: teks yang benar-benar tergambar per komponen (spasi di antara item flex/grid tidak tergambar)
// (c) potongan dipangkas: setiap simpul teks dipangkas lalu disambung (alat ekstraksi paling ketat)
const ROOTS = 'header.topbar, .panel-head, .tag, .tour-card, .welcome, .viewctl, .layerbar, .walk-badge, .mission-hud, .plan-note, .minimap-head, li, dt, dd, .metrics > div, .capbar, .kpi, .chain-main, h1, h2, h3, p, button, label, legend, summary, figcaption, .sim-badge, .panel-body section, .panel-body > div, .panel-body > p'
const NEEDS_A = /[\p{L}\p{N}.,:;?!)%°]$/u
const NEEDS_B = /^[\p{L}\p{N}(·→]/u

function visibleText(root: Element): Text[] {
  const out: Text[] = []
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let n: Node | null
  while ((n = w.nextNode())) {
    const p = (n as Text).parentElement
    if (!p || p.closest('[data-audit-ignore],script,style,noscript,sub,sup,mark,option')) continue
    const vis = (p as Element & { checkVisibility?: (o?: object) => boolean }).checkVisibility
    if (vis && !vis.call(p, { visibilityProperty: true })) continue
    out.push(n as Text)
  }
  return out
}

const isDecimalSplit = (a: string, b: string) => /\d[.,]$/.test(a) && /^\d/.test(b)

export type Model = 'textContent' | 'innerText' | 'dipangkas'
function componentJoins(): Array<[Model, string]> {
  const res: Array<[Model, string]> = []
  const nodes = visibleText(document.body)
  const innerCache = new Map<Element, string>()
  const inner = (el: Element) => {
    if (!innerCache.has(el)) innerCache.set(el, (el as HTMLElement).innerText ?? el.textContent ?? '')
    return innerCache.get(el)!
  }
  let prev: Text | null = null
  let gap = false // ada simpul spasi di antara prev dan simpul sekarang
  for (const t of nodes) {
    const raw = t.data
    if (!raw.trim()) { gap = true; continue }
    if (prev) {
      const ra = prev.parentElement!.closest(ROOTS)
      const rb = t.parentElement!.closest(ROOTS)
      // hanya sambungan di dalam satu komponen: batas antarkomponen blok dibaca terpisah
      if (ra && ra === rb) {
        const a = prev.data, b = raw
        const ta = a.trimEnd(), tb = b.trimStart()
        const glued = (ta.split(/\s/).pop() ?? '') + '|' + (tb.split(/\s/)[0] ?? '')
        const word = NEEDS_A.test(ta) && NEEDS_B.test(tb) && !isDecimalSplit(ta, tb) && !SINGLE_OK.test(glued.replace('|', ''))
        if (word) {
          const ctx = `${glued}  ←  "${(ra.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)}"`
          if (!gap && !/\s$/.test(a) && !/^\s/.test(b)) res.push(['textContent', ctx])
          const it = inner(ra)
          const tail = ta.slice(-Math.min(6, ta.length)), head = tb.slice(0, Math.min(6, tb.length))
          if (it.includes(tail + head)) res.push(['innerText', ctx])
          res.push(['dipangkas', ctx])
        }
      }
    }
    prev = t
    gap = false
  }
  return res
}

function audit(): Array<[Model | 'lain', string]> {
  const res: Array<[Model | 'lain', string]> = [...componentJoins()]
  for (const t of Array.from(document.querySelectorAll('svg text'))) {
    const s = t.textContent ?? ''
    if (/\p{L}\d|\d\p{L}{3,}/u.test(s.replace(/\b(?:[A-B][1-6]|U\d+|\d+U)\b/g, ''))) res.push(['lain', `teks denah: "${s}"`])
  }
  for (const a of attrIssues()) res.push(['lain', a])
  return res
}

// contoh teks yang dibaca peramban untuk beberapa komponen, untuk laporan
const PROBES: Array<[string, string]> = [
  ['Halaman awal', '.brand-text'],
  ['Panel legend', '.legend li'],
  ['Sandbox awal', '.rack-count .score-big'],
  ['Sandbox awal', '.capbar-top'],
  ['Panel list', '.dev-list li'],
  ['Panel dashboard', '.kpi'],
  ['Panel dashboard', '.metrics > div'],
  ['Belajar: konsep', '.concept button, .panel-body button.btn'],
  ['Perangkat: UPS', '.chain-main'],
]
const probeOut: string[] = []
function probe(state: string) {
  for (const [s, sel] of PROBES) {
    if (s !== state) continue
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) { probeOut.push(`${state} · ${sel}: tidak ada`); continue }
    const trimmed = visibleText(el).map((t) => t.data.trim()).filter(Boolean).join('')
    probeOut.push(`${state} · ${sel}\n  innerText:   ${JSON.stringify(el.innerText)}\n  textContent: ${JSON.stringify(el.textContent)}\n  dipangkas:   ${JSON.stringify(trimmed)}`)
  }
}

function setInput(sel: string, value: string) {
  const el = document.querySelector<HTMLInputElement>(sel)
  if (!el) return
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function clickButton(text: RegExp, within: ParentNode = document) {
  const b = Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((x) => text.test(x.textContent ?? '') && !x.disabled)
  b?.click()
  return !!b
}

type State = { name: string; run: () => void | Promise<void> }

function reset() {
  const s = useStore.getState()
  if (s.tour.active) s.setTour({ active: false })
  if (s.activeMission) endMission()
  s.select(null, { fly: false })
  s.setPanel('none')
  s.setLayer('none')
  s.setHighlight(null)
  s.resetScenario()
}

function states(): State[] {
  const st = () => useStore.getState()
  const list: State[] = []
  list.push({ name: 'Dialog sambutan', run: () => { reset(); st().setWelcome(true) } })
  list.push({ name: 'Halaman awal', run: () => { st().setWelcome(false); reset() } })
  for (const l of ['power', 'cooling', 'network', 'security', 'heat'] as const) list.push({ name: `Lapisan ${l}`, run: () => { reset(); st().setLayer(l) } })
  for (const p of ['dashboard', 'list', 'legend', 'settings', 'missions'] as const) list.push({ name: `Panel ${p}`, run: () => { reset(); st().setPanel(p) } })
  for (const t of ['konsep', 'glosarium', 'kuis'] as const) list.push({ name: `Belajar: ${t}`, run: () => { reset(); st().setLearnTab(t); st().setPanel('learn') } })
  for (const q of ['batre', 'ups', 'zzzz']) list.push({ name: `Glosarium cari "${q}"`, run: async () => { reset(); st().setLearnTab('glosarium'); st().setPanel('learn'); await wait(150); setInput('input[name="cari-istilah"]', q) } })
  list.push({ name: 'Kuis dijawab', run: async () => { reset(); st().setLearnTab('kuis'); st().setPanel('learn'); await wait(150); document.querySelector<HTMLButtonElement>('.panel .option')?.click() } })
  list.push({ name: 'Pencarian "jenrator"', run: async () => { reset(); setInput('input[type="search"]', 'jenrator') } })
  for (const d of DEVICES) list.push({ name: `Perangkat: ${d.name}`, run: () => { reset(); setInput('input[type="search"]', ''); if (d.layerOnly) st().setLayer(d.layerOnly); st().select(d.id, { fly: false }) } })
  TOUR.forEach((_t, i) => list.push({ name: `Tur ${i + 1}`, run: () => { reset(); st().setTour({ active: true, step: i, finished: false }) } }))
  // sandbox: normal, rak penuh, rak tambahan sampai batas, dan unit baru
  list.push({ name: 'Sandbox awal', run: () => { reset(); st().setPanel('sandbox') } })
  list.push({ name: 'Sandbox 10 rak', run: async () => { reset(); st().setPanel('sandbox'); await wait(100); clickButton(/^Tambah rak$/); await wait(100); clickButton(/^Tambah rak$/) } })
  list.push({ name: 'Sandbox rak A3 + unit baru', run: async () => {
    reset(); st().setPanel('sandbox'); await wait(100)
    const sel = document.querySelector<HTMLSelectElement>('.panel select')
    if (sel) { sel.value = 'rak-a3'; sel.dispatchEvent(new Event('change', { bubbles: true })) }
    await wait(100); clickButton(/Tambah Storage 2U/); await wait(100)
  } })
  list.push({ name: 'Sandbox rak lain dipilih saat A3 gangguan', run: async () => {
    const sel = document.querySelector<HTMLSelectElement>('.panel select')
    if (sel) { sel.value = RACKS[7].id; sel.dispatchEvent(new Event('change', { bubbles: true })) }
  } })
  list.push({ name: 'Sandbox kembalikan', run: async () => { clickButton(/Kembalikan semua/) } })
  // misi: setiap langkah dengan satu jawaban salah dan satu petunjuk, lalu layar skor
  MISSIONS.forEach((m, mi) => {
    list.push({ name: `Misi ${mi + 1}`, run: async () => {
      reset(); startMission(m); st().setPanel('missions'); await wait(200)
      for (let si = 0; si < m.steps.length; si++) {
        const panel = document.querySelector('.panel')!
        clickButton(/Minta petunjuk/, panel); await wait(80)
        const opts = Array.from(panel.querySelectorAll<HTMLButtonElement>('.option'))
        // klik pilihan satu per satu sampai benar (yang salah ikut menambah temuan teks tanggapan)
        for (const o of opts) { if (o.disabled) continue; o.click(); await wait(80); auditInto(`Misi ${mi + 1} langkah ${si + 1}`); if (clickable(/^Lanjut$|Lihat skor/, panel)) break }
        if (!clickButton(/^Lanjut$/, panel)) clickButton(/Lihat skor/, panel)
        await wait(150)
      }
    } })
  })
  list.push({ name: 'Daftar misi sesudah main', run: () => { endMission(); st().setPanel('missions') } })
  return list
}

function clickable(text: RegExp, within: ParentNode) {
  return Array.from(within.querySelectorAll<HTMLButtonElement>('button')).some((x) => text.test(x.textContent ?? '') && !x.disabled)
}

const found = new Map<string, Set<string>>()
const counts: Record<string, number> = {}
function auditInto(state: string) {
  for (const [m, f] of audit()) {
    const k = `[${m}] ${f}`
    if (!found.has(k)) { found.set(k, new Set()); counts[m] = (counts[m] ?? 0) + 1 }
    found.get(k)!.add(state)
  }
}

export default function TextAudit() {
  const [status, setStatus] = useState('Menunggu halaman…')
  const [rows, setRows] = useState<Array<[string, string[]]>>([])
  const [done, setDone] = useState(false)
  useEffect(() => {
    ;(async () => {
      await wait(2500)
      const list = states()
      for (const [i, s] of list.entries()) {
        setStatus(`Memeriksa ${i + 1} dari ${list.length}: ${s.name}`)
        await s.run()
        await wait(350)
        auditInto(s.name)
        probe(s.name)
      }
      reset()
      // temuan yang dihitung: textContent, innerText, dan pemeriksaan lain. Cara "dipangkas" dilaporkan terpisah
      const strict = Array.from(found.entries()).filter(([k]) => !k.startsWith('[dipangkas]'))
      const loose = Array.from(found.entries()).filter(([k]) => k.startsWith('[dipangkas]'))
      setRows([...strict, ...loose].map(([k, v]) => [k, Array.from(v)]))
      setStatus(`Selesai: ${list.length} keadaan diperiksa, ${strict.length} temuan (textContent ${counts.textContent ?? 0}, innerText ${counts.innerText ?? 0}, lain ${counts.lain ?? 0}); cara dipangkas ${loose.length}`)
      setDone(true)
    })()
  }, [])
  return (
    <section className="text-audit" data-audit-ignore aria-label="Hasil pemeriksaan teks">
      <h2>Pemeriksaan teks otomatis</h2>{' '}
      <p><strong id="audit-status">{status}</strong></p>{' '}
      {done && probeOut.length > 0 && <pre className="audit-probe">{probeOut.join('\n')}</pre>}{' '}
      {done && (rows.length ? <ol>{rows.map(([k, v]) => <li key={k}><code>{k}</code>{' '}<br /><small>{v.slice(0, 3).join(', ')}{' '}{v.length > 3 ? ` dan ${v.length - 3} lainnya` : ''}</small></li>)}</ol> : <p>Temuan: tidak ada</p>)}
    </section>
  )
}

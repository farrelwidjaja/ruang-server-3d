// Pemeriksa teks otomatis (hanya aktif dengan ?uji3d&jalankan=teks).
// Membuka setiap panel, tab, langkah tur, langkah misi, dan keadaan sandbox, lalu membaca teks halaman
// seperti alat pembaca teks yang memotong spasi di tepi setiap potongan teks: potongan yang berada dalam
// satu alur baris (teks biasa, <strong>, <span> biasa) disambung tanpa spasi. Bila dua kata, atau angka
// dan kata, jadi menempel karena itu, temuan dicatat. Atribut aksesibilitas (aria-label, title, alt,
// placeholder) dan teks SVG denah juga diperiksa.
import { useEffect, useState } from 'react'
import { useStore } from '../state/store.ts'
import { DEVICES } from '../data/devices.ts'
import { TOUR } from '../data/learn.ts'
import { MISSIONS } from '../data/missions.ts'
import { startMission, endMission } from './Missions.tsx'
import { RACKS } from '../data/racks.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const W = '[\\p{L}\\p{N}]'
const SINGLE_OK = /^(?:[A-B][1-6]|U\d{1,2}|\d+U|\d+(?:[.,]\d+)?(?:kW|kWh|W|L|cm|m|px|ms|s|%|°C)|N\+1|3D|2D|404|CRAC\d?)$/

function isInline(el: Element): boolean {
  if (el instanceof SVGElement) return el.tagName.toLowerCase() === 'tspan'
  const d = getComputedStyle(el).display
  const p = el.parentElement ? getComputedStyle(el.parentElement).display : ''
  if (/flex|grid/.test(p)) return false
  // inline-block (chip, lencana) ikut satu alur baris: alat pembaca teks menyambungnya dengan teks di sebelahnya
  return d === 'inline' || d === 'contents' || d.startsWith('inline-')
}

function hidden(el: Element) {
  if (el.closest('[data-audit-ignore]')) return true
  const cs = getComputedStyle(el)
  return cs.display === 'none' || cs.visibility === 'hidden'
}

/**
 * Teks per alur baris seperti yang dibaca alat pembaca teks dan pohon aksesibilitas:
 * spasi di dalam teks biasa ikut terbaca, tetapi spasi yang berdiri sendiri di sebelah kotak inline-block
 * (chip, lencana) dan spasi di tepi dalam kotak itu hilang. Setiap batas elemen dicatat supaya
 * sambungan tanpa spasi di batas itu bisa diperiksa.
 */
type Run = { text: string; cuts: number[] }
function isBox(n: Node | null): boolean {
  if (!n || n.nodeType !== Node.ELEMENT_NODE) return false
  const el = n as Element
  if (el instanceof SVGElement) return false
  return getComputedStyle(el).display.startsWith('inline-')
}
function runs(root: Element): Run[] {
  const out: Run[] = []
  let cur: Run | null = null
  const start = () => { cur = { text: '', cuts: [] }; out.push(cur) }
  const cut = () => { if (cur) cur.cuts.push(cur.text.length) }
  const walk = (el: Element, box: boolean) => {
    if (hidden(el)) return
    const kids = Array.from(el.childNodes)
    kids.forEach((n, i) => {
      if (n.nodeType === Node.TEXT_NODE) {
        let t = (n.textContent ?? '').replace(/\s+/g, ' ')
        if (!t) return
        const prev = kids[i - 1] ?? null
        const next = kids[i + 1] ?? null
        if (!t.trim()) {
          // spasi yang berdiri sendiri: hilang bila menempel kotak inline-block atau tepi kotak
          if (isBox(prev) || isBox(next) || (box && (!prev || !next))) return
        } else {
          if (box && !prev) t = t.trimStart()
          if (box && !next) t = t.trimEnd()
        }
        if (!cur) start()
        cur!.text += t
      } else if (n.nodeType === Node.ELEMENT_NODE) {
        const c = n as Element
        const tag = c.tagName.toLowerCase()
        if (tag === 'script' || tag === 'style' || tag === 'canvas') return
        if (tag === 'svg' && !c.querySelector('text')) return
        if (tag === 'br') { start(); return }
        if (isInline(c)) {
          if (!cur) start()
          cut(); walk(c, isBox(c)); cut()
        } else { cur = null; walk(c, false); cur = null }
      }
    })
  }
  walk(root, false)
  return out.filter((r) => r.cuts.length && r.text.trim())
}

function joins(r: Run): string[] {
  const found: string[] = []
  const word = new RegExp(`${W}`, 'u')
  for (const i of new Set(r.cuts)) {
    if (i <= 0 || i >= r.text.length) continue
    const a = r.text[i - 1]
    const b = r.text[i]
    const tailA = r.text.slice(0, i).split(' ').pop() ?? ''
    const headB = r.text.slice(i).split(' ')[0] ?? ''
    const glued = tailA + headB
    const wordWord = word.test(a) && (word.test(b) || b === '(')
    const opJoin = (/[×−=+:,]/.test(a) && word.test(b)) || (word.test(a) && /[×=]/.test(b))
    // tanda baca langsung disambung huruf, contoh "terjadi?Listrik" atau "rak:Generator"
    const punctJoin = /[?!.;:,)]/.test(a) && word.test(b) && !/\d[.,]$/.test(tailA)
    if ((wordWord || opJoin || punctJoin) && !SINGLE_OK.test(glued)) found.push(`${tailA}|${headB}  ←  "${r.text.trim().slice(0, 90)}"`)
  }
  return found
}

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

function audit(): string[] {
  const res: string[] = []
  for (const r of runs(document.body)) res.push(...joins(r))
  // teks yang terlihat: huruf menempel angka (contoh: CCTV1, AC1)
  const all = document.body.innerText
  for (const w of all.split(/[\s"“”'‘’(),.:;!?·/→←–—\-[\]{}…=+×÷<>|]+/)) {
    if (w && !SINGLE_OK.test(w) && /\p{Ll}{2,}\d|\d\p{Ll}{3,}|\p{Lu}{3,}\d/u.test(w)) res.push(`teks terlihat: "${w}"`)
  }
  // huruf kecil yang langsung disambung huruf besar di teks terlihat (contoh: PrediksiMenurutmu)
  for (const m of all.replace(/kWh?|PLN|UPS|NOC|CRAC|ATS|PDU|PUE|CCTV/g, ' ').matchAll(/\S*\p{Ll}\p{Lu}\S*/gu)) res.push(`teks terlihat menempel: "${m[0]}"`)
  for (const t of Array.from(document.querySelectorAll('svg text'))) {
    const s = t.textContent ?? ''
    if (/\p{L}\d|\d\p{L}{3,}/u.test(s.replace(/\b(?:[A-B][1-6]|U\d+|\d+U)\b/g, ''))) res.push(`teks denah: "${s}"`)
  }
  res.push(...attrIssues())
  return res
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
function auditInto(state: string) {
  for (const f of audit()) {
    if (!found.has(f)) found.set(f, new Set())
    found.get(f)!.add(state)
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
      }
      reset()
      setRows(Array.from(found.entries()).map(([k, v]) => [k, Array.from(v)]))
      setStatus(`Selesai: ${list.length} keadaan diperiksa, ${found.size} temuan`)
      setDone(true)
    })()
  }, [])
  return (
    <section className="text-audit" data-audit-ignore aria-label="Hasil pemeriksaan teks">
      <h2>Pemeriksaan teks otomatis</h2>
      <p><strong id="audit-status">{status}</strong></p>
      {done && (rows.length ? <ol>{rows.map(([k, v]) => <li key={k}><code>{k}</code><br /><small>{v.slice(0, 3).join(', ')}{v.length > 3 ? ` dan ${v.length - 3} lainnya` : ''}</small></li>)}</ol> : <p>Temuan: tidak ada</p>)}
    </section>
  )
}

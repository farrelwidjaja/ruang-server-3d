// Pencarian perangkat yang toleran salah ketik, tapi tetap ketat: hasil harus benar-benar mirip.
import { DEVICES, type Device } from '../data/devices.ts'

export function normalize(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9+ ]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Jarak Damerau-Levenshtein (salah ketik, huruf tertukar, huruf hilang). */
export function editDistance(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

function allowed(len: number) {
  if (len <= 3) return 0
  if (len <= 5) return 1
  if (len <= 9) return 2
  return 3
}

/** Skor satu kata kueri terhadap satu kata kunci: 0 = sama persis, makin besar makin jauh, null = tidak cocok. */
export function wordScore(q: string, w: string): number | null {
  if (q === w) return 0
  if (w.startsWith(q) && q.length >= 2) return 0.5
  const tol = allowed(Math.max(q.length, 2))
  if (tol === 0) return null
  const dist = editDistance(q, w)
  if (dist <= tol) return dist
  if (w.length > q.length) {
    const pre = editDistance(q, w.slice(0, q.length))
    if (pre <= tol - 1 && q.length >= 4) return pre + 0.75
  }
  return null
}

export interface SearchHit { device: Device; score: number }

export function searchDevices(query: string): SearchHit[] {
  const q = normalize(query)
  if (!q) return []
  const qWords = q.split(' ')
  const hits: SearchHit[] = []
  for (const d of DEVICES) {
    let best: number | null = null
    for (const kw of [d.name, d.short, ...d.keywords]) {
      const k = normalize(kw)
      if (k === q) { best = 0; break }
      // gabungan tanpa spasi: "raka2" cocok dengan "rak a2"
      if (k.replace(/ /g, '') === q.replace(/ /g, '')) { best = Math.min(best ?? 9, 0.2); continue }
      const kWords = k.split(' ')
      let total = 0
      let ok = true
      for (const qw of qWords) {
        let wb: number | null = null
        for (const kw2 of kWords) {
          const s = wordScore(qw, kw2)
          if (s !== null && (wb === null || s < wb)) wb = s
        }
        if (wb === null) { ok = false; break }
        total += wb
      }
      if (ok) {
        // kueri yang hanya menyebut sebagian nama ("rak") lebih lemah daripada nama lengkap
        const coverage = qWords.length / kWords.length
        const score = total + (coverage < 1 ? 0.3 * (1 - coverage) : 0)
        if (best === null || score < best) best = score
      }
    }
    if (best !== null) hits.push({ device: d, score: best })
  }
  hits.sort((a, b) => a.score - b.score || b.device.priority - a.device.priority || a.device.name.localeCompare(b.device.name, 'id'))
  // ketat: buang hasil yang jauh lebih buruk dari yang terbaik
  const top = hits[0]?.score ?? 0
  return hits.filter((h) => h.score <= top + 1.01).slice(0, 8)
}

export const SUGGESTIONS = ['rak a1', 'ups', 'generator', 'ac', 'pdu', 'noc', 'cctv', 'pintu', 'pemadam', 'switch utama', 'lorong dingin']

/** Saran kata yang benar untuk kueri yang tidak cocok. */
export function suggest(query: string): string[] {
  const q = normalize(query)
  if (!q) return SUGGESTIONS.slice(0, 4)
  const pool = new Set<string>()
  for (const d of DEVICES) for (const k of [d.short, ...d.keywords]) pool.add(normalize(k))
  const near = [...pool]
    .map((w) => ({ w, s: editDistance(q, w) / Math.max(q.length, w.length) }))
    .filter((x) => x.s <= 0.5)
    .sort((a, b) => a.s - b.s)
    .slice(0, 3)
    .map((x) => x.w)
  // kalau tidak ada yang mirip, tawarkan kata yang paling sering dicari
  return near.length ? near : SUGGESTIONS.slice(0, 4)
}

/** Cari istilah glosarium: cocok persis, sebagian, kata lain, atau salah ketik. */
export function searchGlossary<T extends [string, string]>(query: string, items: T[], aliases: Record<string, string[]>): T[] {
  const q = normalize(query)
  if (!q) return items
  const qWords = q.split(' ')
  const scored: Array<{ it: T; s: number }> = []
  for (const it of items) {
    const [term, def] = it
    const t = normalize(term)
    const d = normalize(def)
    if (t.includes(q)) { scored.push({ it, s: 0 }); continue }
    const words = [...t.split(' '), ...(aliases[term] ?? []).flatMap((a) => normalize(a).split(' '))]
    let total = 0
    let ok = true
    for (const qw of qWords) {
      let best: number | null = null
      for (const w of words) {
        const s = wordScore(qw, w)
        if (s !== null && (best === null || s < best)) best = s
      }
      if (best === null) { ok = false; break }
      total += best
    }
    if (ok) { scored.push({ it, s: 0.5 + total }); continue }
    if (q.length >= 4 && d.includes(q)) scored.push({ it, s: 3 })
  }
  return scored.sort((a, b) => a.s - b.s).map((x) => x.it)
}

/** Saran istilah terdekat bila pencarian glosarium tidak menemukan apa-apa. */
export function suggestGlossary(query: string, terms: string[]): string[] {
  const q = normalize(query)
  return terms
    .map((t) => ({ t, s: Math.min(...normalize(t).split(' ').map((w) => editDistance(q, w) / Math.max(q.length, w.length))) }))
    .sort((a, b) => a.s - b.s)
    .slice(0, 3)
    .map((x) => x.t)
}

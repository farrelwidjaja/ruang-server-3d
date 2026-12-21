import { Fragment, type ReactNode } from 'react'

/**
 * Menyisipkan spasi sungguhan di antara elemen hasil .map().
 * Jarak antarelemen biasanya dibuat CSS (gap, margin, flex), jadi di layar terlihat terpisah,
 * tetapi tanpa spasi di DOM teks yang diekstrak menempel ("18°C22°C25°C", "NormalU41").
 * Spasi di antara item flex/grid/blok tidak tergambar, jadi tampilan tidak berubah.
 */
export function spaced(nodes: ReactNode[]): ReactNode[] {
  return nodes.map((n, i) => (i === 0 ? n : <Fragment key={`s${i}`}>{' '}{n}</Fragment>))
}

/** Angka yang diikuti satuan dengan satu spasi, misalnya "7,85 kW", "±170 cm", "3 rak". */
const UNIT_PAIR = /\d+(?:[.,]\d+)* (?:kWh|kVA|kW|W|V|A|Hz|°C|cm|mm|m|kg|liter|L|menit|jam|detik|hari|bulan|tahun|rak|U|GB|TB|Gbps|Mbps)(?![\p{L}\d])/gu

/**
 * Menjaga angka dan satuannya tetap satu baris ("7,85" tidak terpisah dari "kW").
 * Hanya pasangan angka+satuan yang dibungkus span tanpa pindah baris; teks lain tetap boleh membungkus,
 * jadi panel tidak meluap. Spasinya tetap spasi biasa, jadi teks yang disalin tidak berubah.
 */
export function keepUnits(node: ReactNode): ReactNode {
  if (typeof node !== 'string') return node
  const out: ReactNode[] = []
  let last = 0
  for (const m of node.matchAll(UNIT_PAIR)) {
    const i = m.index ?? 0
    if (i > last) out.push(node.slice(last, i))
    out.push(<span key={`u${i}`} className="nw">{m[0]}</span>)
    last = i + m[0].length
  }
  if (!out.length) return node
  if (last < node.length) out.push(node.slice(last))
  return out
}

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

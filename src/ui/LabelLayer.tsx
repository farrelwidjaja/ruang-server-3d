import { useEffect, useMemo, useRef } from 'react'
import { useStore } from '../state/store.ts'
import { buildLabels, type LabelEntry } from './labels.ts'
import { StatusText } from './Status.tsx'
import { Icon } from './icons.tsx'
import { spaced } from './text.tsx'

/** Data bersama antara lapisan label (DOM) dan pelacak di dalam kanvas 3D. */
export const labelRuntime = {
  entries: [] as LabelEntry[],
  els: new Map<string, HTMLElement>(),
  lines: new Map<string, SVGLineElement>(),
  dots: new Map<string, SVGCircleElement>(),
  sizes: new Map<string, { w: number; h: number; ws: number; hs: number }>(),
  focus: null as string | null,
  dirty: true,
}

export function useNarrow() {
  return typeof window !== 'undefined' && window.innerWidth < 640
}

export function LabelLayer() {
  const layer = useStore((s) => s.layer)
  const selected = useStore((s) => s.selected)
  const highlight = useStore((s) => s.highlight)
  const b = useStore((s) => s.b)
  const sc = useStore((s) => s.scenario)
  const focus = selected ?? highlight
  const narrow = useNarrow()
  const entries = useMemo(() => buildLabels(layer, focus, b, sc, narrow), [layer, focus, b, sc, narrow])
  const svg = useRef<SVGSVGElement>(null)

  useEffect(() => {
    // ukur ulang setelah huruf selesai dimuat dan setelah ukuran layar berubah
    const again = () => { labelRuntime.sizes.clear(); labelRuntime.dirty = true }
    document.fonts?.ready.then(again)
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [])

  useEffect(() => {
    labelRuntime.entries = entries
    labelRuntime.focus = focus
    labelRuntime.dirty = true
    labelRuntime.sizes.clear()
  }, [entries, focus])

  return (
    <div className="label-layer" aria-hidden="true">
      <svg ref={svg} className="label-lines">
        {entries.map((e) => (
          <g key={e.id}>
            <line ref={(el) => { if (el) labelRuntime.lines.set(e.id, el); else labelRuntime.lines.delete(e.id) }} className={`lead ${e.id === focus ? 'is-focus' : ''}`} />
            <circle r={3.5} ref={(el) => { if (el) labelRuntime.dots.set(e.id, el); else labelRuntime.dots.delete(e.id) }} className={`lead-dot ${e.id === focus ? 'is-focus' : ''}`} />
          </g>
        ))}
      </svg>
      {spaced(entries.map((e) => (
        <div
          key={e.id}
          ref={(el) => { if (el) labelRuntime.els.set(e.id, el); else labelRuntime.els.delete(e.id) }}
          className={`tag ${e.tone ? `tone-${e.tone}` : ''} ${e.id === focus ? 'is-focus' : ''} ${e.device ? 'is-device' : ''}`}
          style={{ transform: 'translate(-9999px,-9999px)' }}
          onClick={e.device ? (ev) => { ev.stopPropagation(); if (!useStore.getState().tour.active) useStore.getState().select(e.device!) } : undefined}
        >
          <span className="tag-name">{e.icon && <Icon name={e.icon} size={15} />}{' '}<span className="full">{e.text}</span>{' '}<span className="short">{e.short}</span></span>{' '}
          {e.status && e.status !== 'normal' && <StatusText status={e.status} compact />}{' '}
          {e.detail && <span className="tag-detail">{e.detail}</span>}
        </div>
      )))}
    </div>
  )
}

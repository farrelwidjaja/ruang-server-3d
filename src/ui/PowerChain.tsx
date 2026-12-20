import { useStore } from '../state/store.ts'
import { Icon } from './icons.tsx'

/**
 * Rantai listrik yang sama di semua tempat: PLN → UPS (dengan baterai) → PDU → Rak.
 * Generator adalah cabang cadangan yang masuk ke UPS lewat saklar otomatis (ATS).
 */
export function PowerChain({ compact = false }: { compact?: boolean }) {
  const power = useStore((s) => s.scenario.power)
  const pct = useStore((s) => s.b.batteryPct)
  const trend = useStore((s) => s.batteryTrend)
  const src = power === 'normal' ? 'PLN' : power === 'pln-padam' ? 'Baterai UPS' : 'Generator'
  return (
    <div className={`chain ${compact ? 'is-compact' : ''}`} aria-label={`Rantai listrik. Sumber sekarang: ${src}.`}>
      <ol className="chain-main">
        <li className={power === 'normal' ? 'is-on' : 'is-off'}><Icon name="bolt" size={16} /> PLN{power !== 'normal' && <span className="chain-note"> padam ✕</span>}</li>{' '}
        <li className="is-on"><Icon name="ups" size={16} /> UPS{' '}<span className="chain-note">{power === 'pln-padam' ? `baterai ${pct}% dipakai` : power === 'generator' && trend === 'naik' ? `baterai ${pct}% diisi ulang` : '+ baterai'}</span></li>{' '}
        <li className="is-on"><Icon name="plug" size={16} /> PDU</li>{' '}
        <li className="is-on"><Icon name="rack" size={16} /> Rak</li>
      </ol>{' '}
      <p className="chain-branch">
        <Icon name="engine" size={16} /> <span className="lead">Cabang cadangan:</span> <strong className={`lead ${power === 'generator' ? 'on' : ''}`}>Generator</strong> {`→ ATS (saklar otomatis) → masuk ke UPS · ${power === 'generator' ? 'sedang dipakai' : 'siaga'}`}
      </p>{' '}
      {!compact && <p className="chain-src">{`Sumber sekarang: ${src}. Baterai adalah bagian dari UPS.`}</p>}
    </div>
  )
}

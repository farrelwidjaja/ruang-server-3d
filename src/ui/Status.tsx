import type { Status } from '../sim/model.ts'
import { Icon } from './icons.tsx'

export const STATUS_TEXT: Record<Status, string> = { normal: 'Normal', peringatan: 'Peringatan', gangguan: 'Gangguan' }
const STATUS_ICON: Record<Status, string> = { normal: 'check', peringatan: 'warn', gangguan: 'stop' }

/** Status selalu ikon + teks, tidak hanya warna. */
export function StatusText({ status, compact = false }: { status: Status; compact?: boolean }) {
  return (
    <span className={`status status-${status} ${compact ? 'is-compact' : ''}`}>
      <Icon name={STATUS_ICON[status]} size={compact ? 14 : 16} />
      <span>{STATUS_TEXT[status]}</span>
    </span>
  )
}

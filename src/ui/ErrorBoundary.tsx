import { Component, type ReactNode } from 'react'
import { TEST_3D } from '../lib/testMode.ts'

/** Menangkap galat tampilan supaya pengguna tidak melihat layar kosong. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    const e = this.state.error
    if (!e) return this.props.children
    return (
      <div className="crash" role="alert">
        <h1>Maaf, tampilan ini berhenti.</h1>{' '}
        <p>Muat ulang halaman untuk mencoba lagi. Progres misimu tetap tersimpan.</p>{' '}
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>Muat ulang</button>{' '}
        {TEST_3D && <pre className="crash-detail">{String(e.stack ?? e.message)}</pre>}
      </div>
    )
  }
}

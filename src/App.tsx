import { lazy, Suspense, useEffect, useState } from 'react'
import { useStore } from './state/store.ts'
import { TopBar, ViewControls, LayerBar, TourCard, Welcome, Joystick, WalkBadge, useWalkKeys } from './ui/Chrome.tsx'
import { LabelLayer } from './ui/LabelLayer.tsx'
import { Floorplan } from './ui/Floorplan.tsx'
import { DevicePanel } from './ui/DevicePanel.tsx'
import { Dashboard, SimBadge } from './ui/Dashboard.tsx'
import { MissionsPanel } from './ui/Missions.tsx'
import { LearnPanel } from './ui/Learn.tsx'
import { SandboxPanel } from './ui/Sandbox.tsx'
import { DeviceList, Legend, Settings } from './ui/Panels.tsx'
import { Icon } from './ui/icons.tsx'
import { DEVICES } from './data/devices.ts'
import { MISSIONS } from './data/missions.ts'
import { TEST_3D, TEST_RUN } from './lib/testMode.ts'

const TestRunner = lazy(() => import('./ui/TestRunner.tsx'))
const TextAudit = lazy(() => import('./ui/TextAudit.tsx'))
const Scene = lazy(() => import('./three/Scene.tsx').then((m) => ({ default: m.Scene })))

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

const PANEL_TITLE: Record<string, string> = {
  device: 'Penjelasan perangkat', dashboard: 'Dashboard', missions: 'Misi insiden', learn: 'Belajar',
  sandbox: 'Sandbox', list: 'Daftar perangkat', legend: 'Legenda', settings: 'Pengaturan',
}

export function App() {
  const panel = useStore((s) => s.panel)
  const webgl = useStore((s) => s.webgl)
  const mapOpen = useStore((s) => s.mapOpen)
  const tourActive = useStore((s) => s.tour.active)
  const activeMission = useStore((s) => s.activeMission)
  const selected = useStore((s) => s.selected)
  const walking = useStore((s) => s.camMode === 'walk')
  const [ready, setReady] = useState(false)
  useWalkKeys()

  useEffect(() => {
    const s = useStore.getState()
    s.setWebgl(TEST_3D || hasWebGL())
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    s.setSystemReducedMotion(mq.matches)
    const onMq = () => s.setSystemReducedMotion(mq.matches)
    mq.addEventListener('change', onMq)
    if (window.innerWidth < 720 || (navigator.hardwareConcurrency ?? 8) <= 4) s.setAutoLevel('rendah')
    setReady(true)
    const id = window.setInterval(() => useStore.getState().tick(2), 2000)
    return () => { clearInterval(id); mq.removeEventListener('change', onMq) }
  }, [])

  // Esc menutup panel yang terbuka
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const s = useStore.getState()
      if (s.welcome) { s.setWelcome(false); return }
      if (s.panel !== 'none') {
        const wasDevice = s.panel === 'device'
        s.setPanel(s.activeMission && wasDevice ? 'missions' : 'none')
        if (wasDevice) s.select(null, { fly: false, panel: false })
        ;(document.querySelector('.stage') as HTMLElement | null)?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // panel selalu mulai dari atas saat dibuka atau berganti isi
  const learnTab = useStore((s) => s.learnTab)
  useEffect(() => {
    const el = document.getElementById('panel-utama')
    if (el) el.scrollTop = 0
  }, [panel, selected, learnTab])

  const closePanel = () => {
    const s = useStore.getState()
    if (s.panel === 'device') s.select(null, { fly: false, panel: false })
    s.setPanel(s.activeMission && s.panel === 'device' ? 'missions' : 'none')
  }
  const panelOpen = panel !== 'none' && !tourActive
  const missionName = MISSIONS.find((m) => m.id === activeMission)?.title

  return (
    <div className={`app ${panelOpen ? 'has-panel' : ''} ${webgl ? 'is-3d' : 'is-2d'} ${walking ? 'is-walking' : ''}`}>
      <a className="skip" href="#panel-utama">Lewati ke panel penjelasan</a>{' '}
      <TopBar />{' '}
      <main className="stage" tabIndex={-1} aria-label="Ruangan data center">
        <h1 className="sr-only">Ruang Server 3D — Jelajahi Data Center</h1>{' '}
        {/* ringkasan teks untuk pembaca layar, setara isi adegan */}
        <div className="sr-only">
          <p>{`Ruangan berisi ${DEVICES.filter((d) => d.kind === 'rack').length} rak server dalam dua baris yang saling berhadapan, tiga AC ruangan, UPS dengan baterai, panel listrik, generator di luar gedung, ruang pantau NOC, pintu kartu akses, kamera CCTV, detektor asap, dan pemadam gas. Daftar lengkap ada di tombol Daftar.`}</p>
        </div>{' '}
        {ready && webgl && (
          <Suspense fallback={<div className="loading">Menyiapkan ruangan 3D…</div>}>
            <Scene />
          </Suspense>
        )}{' '}
        {ready && webgl && <LabelLayer />}{' '}
        {ready && !webgl && (
          <div className="plan-main">
            <p className="plan-note"><Icon name="info" size={16} /> Tampilan denah dari atas (browser ini tidak menampilkan 3D).</p>{' '}
            <Floorplan mode="full" />
          </div>
        )}{' '}
        {ready && webgl && mapOpen && (
          <div className="minimap" data-reserve aria-label="Denah 2D">
            <div className="minimap-head">
              <strong>Denah</strong>{' '}
              <button type="button" className="btn-icon-sm" onClick={() => useStore.getState().setMapOpen(false)} aria-label="Tutup denah"><Icon name="close" size={16} /></button>
            </div>{' '}
            <Floorplan mode="mini" />
          </div>
        )}{' '}
        {ready && webgl && !mapOpen && (
          <button type="button" className="btn map-open" data-reserve onClick={() => useStore.getState().setMapOpen(true)}><Icon name="map" size={18} /> Denah</button>
        )}{' '}
        <ViewControls />{' '}
        {!tourActive && <LayerBar />}{' '}
        <Joystick />{' '}
        <WalkBadge />{' '}
        {activeMission && panel !== 'missions' && !tourActive && (
          <button type="button" className="btn btn-primary back-mission" data-reserve onClick={() => useStore.getState().setPanel('missions')}>
            <Icon name="flag" size={18} /> {`Kembali ke misi: ${missionName}`}
          </button>
        )}{' '}
        <TourCard />
      </main>{' '}
      <aside
        id="panel-utama"
        className={`panel ${panelOpen ? 'is-open' : ''}`}
        aria-label={PANEL_TITLE[panel] ?? 'Panel'}
        aria-hidden={!panelOpen}
        data-reserve={panelOpen ? '' : undefined}
        tabIndex={-1}
      >
        {panelOpen && (
          <div className="panel-top"><button type="button" className="panel-close" onClick={closePanel}><Icon name="close" size={18} /> Tutup</button></div>
        )}{' '}
        {panelOpen && panel === 'device' && selected && <DevicePanel />}{' '}
        {panelOpen && panel === 'dashboard' && <Dashboard />}{' '}
        {/* panel misi tetap terpasang selama misi berjalan supaya jawabannya tidak hilang */}
        {(activeMission || (panelOpen && panel === 'missions')) && (
          <div hidden={!(panelOpen && panel === 'missions')}><MissionsPanel /></div>
        )}{' '}
        {panelOpen && panel === 'learn' && <LearnPanel />}{' '}
        {panelOpen && panel === 'sandbox' && <SandboxPanel />}{' '}
        {panelOpen && panel === 'list' && <DeviceList />}{' '}
        {panelOpen && panel === 'legend' && <Legend />}{' '}
        {panelOpen && panel === 'settings' && <Settings />}{' '}
        {panelOpen && panel !== 'dashboard' && <div className="panel-foot"><SimBadge /></div>}
      </aside>{' '}
      <Welcome />{' '}
      {TEST_3D && TEST_RUN === 'kamera' && <Suspense fallback={null}><TestRunner /></Suspense>}{' '}
      {TEST_3D && TEST_RUN === 'teks' && <Suspense fallback={null}><TextAudit /></Suspense>}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { useStore, type PanelId } from '../state/store.ts'
import { searchDevices, suggest } from '../lib/search.ts'
import { TOUR } from '../data/learn.ts'
import { HEAT_GRADIENT, HEAT_MIN, HEAT_MAX, HEAT_TICKS } from '../sim/heat.ts'
import { fmt1 } from '../sim/model.ts'
import { PowerChain } from './PowerChain.tsx'
import { Icon } from './icons.tsx'
import { LAYERS } from './Panels.tsx'
import { walkInput, walkState } from '../three/walk.ts'
import { spaced } from './text.tsx'

const NAV: Array<[PanelId, string, string]> = [
  ['missions', 'Misi', 'flag'],
  ['learn', 'Belajar', 'book'],
  ['dashboard', 'Dashboard', 'gauge'],
  ['list', 'Daftar', 'list'],
  ['sandbox', 'Sandbox', 'sandbox'],
  ['legend', 'Legenda', 'info'],
  ['settings', 'Pengaturan', 'settings'],
]

export function startTour() {
  const s = useStore.getState()
  s.setWelcome(false)
  s.setPanel('none')
  s.select(null, { fly: false })
  // tur selalu dimulai dari ruangan yang normal, bukan dari keadaan misi
  s.setActiveMission(null)
  s.resetScenario()
  s.setTour({ active: true, step: 0, finished: false })
}

export function TopBar() {
  const panel = useStore((s) => s.panel)
  const togglePanel = useStore((s) => s.togglePanel)
  const [menu, setMenu] = useState(false)
  return (
    <header className="topbar" data-reserve>
      <a className="brand" href="/" aria-label="Ruang Server 3D, halaman awal">
        <span className="brand-mark" aria-hidden="true"><Icon name="rack" size={20} /></span>{' '}
        <span className="brand-text">Ruang Server <b className="lead">3D</b></span>
      </a>{' '}
      <Search />{' '}
      <button type="button" className="btn btn-primary tour-btn" onClick={startTour}><Icon name="play" size={18} /> Mulai tur</button>{' '}
      <nav className={`nav ${menu ? 'is-open' : ''}`} aria-label="Menu utama">
        {spaced(NAV.map(([id, label, icon]) => (
          <button key={id} type="button" className={`nav-btn ${panel === id ? 'is-on' : ''}`} aria-pressed={panel === id} onClick={() => { togglePanel(id); setMenu(false) }}>
            <Icon name={icon} size={18} /> {label}
          </button>
        )))}
      </nav>{' '}
      <button type="button" className="btn menu-btn" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name={menu ? 'close' : 'menu'} size={18} /> Menu</button>
    </header>
  )
}

function Search() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const hits = q.trim() ? searchDevices(q) : []
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [])
  const choose = (id: string) => {
    useStore.getState().select(id)
    setOpen(false)
    setQ('')
    input.current?.blur()
  }
  return (
    <div className="search" ref={box}>
      <label htmlFor="cari" className="sr-only">Cari perangkat</label>
      <Icon name="search" size={18} className="search-icon" />
      <input
        ref={input}
        id="cari"
        type="search"
        name="cari-perangkat"
        autoComplete="off"
        spellCheck={false}
        placeholder="Cari perangkat, mis. UPS…"
        value={q}
        role="combobox"
        aria-expanded={open && !!q.trim()}
        aria-controls="hasil-cari"
        aria-activedescendant={hits[active] ? `hasil-${hits[active].device.id}` : undefined}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0) }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
          else if (e.key === 'Enter' && hits[active]) { e.preventDefault(); choose(hits[active].device.id) }
          else if (e.key === 'Escape') { setOpen(false); e.stopPropagation() }
        }}
      />
      {open && q.trim() && (
        <div className="search-pop">
          {hits.length > 0 ? (
            <ul id="hasil-cari" role="listbox" aria-label="Hasil pencarian">
              {spaced(hits.map((h, i) => (
                <li key={h.device.id} id={`hasil-${h.device.id}`} role="option" aria-selected={i === active} className={i === active ? 'is-active' : ''}
                  onPointerDown={(e) => { e.preventDefault(); choose(h.device.id) }}>
                  <strong>{h.device.name}</strong>
                </li>
              )))}
            </ul>
          ) : (
            <div className="no-hit" role="status">
              <p>{`Tidak ada perangkat yang cocok dengan “${q}”.`}</p>{' '}
              <p>Coba kata ini:</p>{' '}
              <div className="chips">
                {spaced(suggest(q).map((s) => <button key={s} type="button" className="chip" onClick={() => { setQ(s); setActive(0); input.current?.focus() }}>{s}</button>))}
              </div>
            </div>
          )}
        </div>
      )}{' '}
      <p className="sr-only" aria-live="polite">{q.trim() ? (hits.length ? `${hits.length} hasil` : 'Tidak ada perangkat yang cocok') : ''}</p>
    </div>
  )
}

export function ViewControls() {
  const camMode = useStore((s) => s.camMode)
  const webgl = useStore((s) => s.webgl)
  const zoom = useStore((s) => s.zoom)
  const reset = () => {
    const s = useStore.getState()
    s.select(null, { fly: false })
    s.setCamMode('orbit')
    s.focusOn(null)
  }
  if (!webgl) return null
  return (
    <div className="viewctl" data-reserve role="group" aria-label="Kendali kamera">
      <button type="button" className="vbtn" onClick={() => zoom(1)} aria-label="Perbesar (zoom +)"><Icon name="plus" size={22} /><span className="vlabel">Zoom +</span></button>{' '}
      <button type="button" className="vbtn" onClick={() => zoom(-1)} aria-label="Perkecil (zoom −)"><Icon name="minus" size={22} /><span className="vlabel">Zoom −</span></button>{' '}
      <button type="button" className="vbtn vbtn-wide" onClick={reset} aria-label="Lihat seluruh ruangan"><Icon name="home" size={20} /><span className="vlabel vlabel-long">Lihat seluruh ruangan</span>{' '}<span className="vlabel vlabel-short" aria-hidden="true">Lihat semua</span></button>{' '}
      <button
        type="button"
        className={`vbtn vbtn-wide ${camMode === 'walk' ? 'is-on' : ''}`}
        aria-pressed={camMode === 'walk'}
        aria-label={camMode === 'walk' ? 'Keluar mode jalan' : 'Masuk mode jalan'}
        onClick={() => {
          const s = useStore.getState()
          if (camMode === 'walk') { s.setCamMode('orbit'); s.focusOn(null, { instant: true }) }
          else { s.select(null, { fly: false }); s.setCamMode('walk'); (document.querySelector('.scene-canvas canvas') as HTMLElement | null)?.focus() }
        }}
      >
        <Icon name={camMode === 'walk' ? 'close' : 'walk'} size={20} />
        <span className="vlabel vlabel-long">{camMode === 'walk' ? 'Keluar mode jalan' : 'Masuk mode jalan'}</span>{' '}
        <span className="vlabel vlabel-short" aria-hidden="true">{camMode === 'walk' ? 'Keluar jalan' : 'Mode jalan'}</span>
      </button>
    </div>
  )
}

export function LayerBar() {
  const layer = useStore((s) => s.layer)
  const setLayer = useStore((s) => s.setLayer)
  const [open, setOpen] = useState(false)
  const current = LAYERS.find(([id]) => id === layer)!
  return (
    <div className="layerbar" data-reserve>
      <button type="button" className="btn layer-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="layers" size={18} /> Lapisan: <strong>{current[1]}</strong>
      </button>{' '}
      {open && (
        <div className="layer-menu" role="radiogroup" aria-label="Pilih lapisan">
          {spaced(LAYERS.map(([id, label, icon]) => (
            <button key={id} type="button" role="radio" aria-checked={layer === id} className={`layer-opt ${layer === id ? 'is-on' : ''}`} onClick={() => { setLayer(id); setOpen(false) }}>
              <Icon name={icon} size={18} /> {label}
            </button>
          )))}
        </div>
      )}{' '}
      <LayerCard />
    </div>
  )
}

const POWER_STAGE = {
  normal: { title: 'Listrik normal', text: 'Listrik dari PLN masuk ke UPS, lalu ke PDU di tiap rak. Generator siaga sebagai cadangan, baterai UPS penuh.' },
  'pln-padam': { title: 'Tahap 1: PLN padam, baterai UPS mengambil alih', text: 'Aliran dari PLN berhenti (tanda silang). Server tetap hidup dari baterai UPS (garis hijau). Generator sedang dinyalakan.' },
  generator: { title: 'Tahap 2: generator mengambil alih', text: 'Generator → ATS (saklar otomatis) → UPS → PDU → Rak.' },
} as const

function LayerCard() {
  const layer = useStore((s) => s.layer)
  const power = useStore((s) => s.scenario.power)
  const b = useStore((s) => s.b)
  const mission = useStore((s) => s.activeMission)
  const timer = useRef<number | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  if (layer === 'none') return null
  const simulate = () => {
    const s = useStore.getState()
    s.patchScenario({ power: 'pln-padam' })
    if (timer.current) clearTimeout(timer.current)
    timer.current = window.setTimeout(() => useStore.getState().patchScenario({ power: 'generator' }), 9000)
  }
  return (
    <div className="layer-card" role="region" aria-label="Penjelasan lapisan" aria-live="polite">
      {layer === 'power' && (
        <>
          <p className="lc-title"><Icon name="bolt" size={18} /> {POWER_STAGE[power].title}</p>{' '}
          <p>{POWER_STAGE[power].text}</p>{' '}
          <PowerChain compact />{' '}
          {!mission && (power === 'normal'
            ? <button type="button" className="btn btn-primary" onClick={simulate}>Simulasikan PLN padam</button>
            : <button type="button" className="btn" onClick={() => { if (timer.current) clearTimeout(timer.current); useStore.getState().patchScenario({ power: 'normal' }) }}>PLN kembali menyala</button>)}
        </>
      )}{' '}
      {layer === 'cooling' && (
        <>
          <p className="lc-title"><Icon name="snow" size={18} /> Aliran udara</p>{' '}
          <p>Biru = udara dingin dari AC lewat bawah lantai, naik di lorong dingin, masuk ke depan rak. Merah-oranye = udara panas keluar dari belakang rak, naik, lalu ditarik kembali oleh AC.</p>
        </>
      )}{' '}
      {layer === 'network' && (
        <>
          <p className="lc-title"><Icon name="network" size={18} /> Kabel data antar-perangkat</p>{' '}
          <p>Setiap rak tersambung ke Switch Utama 1 (kuning) dan Switch Utama 2 (biru muda) lewat jalur kabel di atas rak. Rak B4 hanya punya satu kabel.</p>
        </>
      )}{' '}
      {layer === 'security' && (
        <>
          <p className="lc-title"><Icon name="camera" size={18} /> Keamanan ruangan</p>{' '}
          <p>Kerucut oranye = area pantauan dua kamera CCTV. Cincin oranye menandai detektor asap di langit-langit, pembaca kartu di pintu, dan tabung pemadam gas.</p>
        </>
      )}{' '}
      {layer === 'heat' && (
        <>
          <p className="lc-title"><Icon name="heat" size={18} /> Peta suhu</p>{' '}
          <div className="heat-scale" style={{ background: HEAT_GRADIENT }} aria-hidden="true" />
          <div className="heat-ticks">{spaced(HEAT_TICKS.map((t) => <span key={t}>{t === HEAT_MIN ? `Dingin ${t}°C` : t === HEAT_MAX ? `Panas ${t}°C` : `${t}°C`}</span>))}</div>{' '}
          <p>{`Lorong dingin sekarang ${fmt1(b.coldAisle)}°C, lorong panas ${fmt1(b.hotAisle)}°C. Batas aman udara masuk server: 27°C.`}</p>
        </>
      )}
    </div>
  )
}

export function TourCard() {
  const tour = useStore((s) => s.tour)
  const setTour = useStore((s) => s.setTour)
  const reduced = useStore((s) => s.reducedMotion || s.systemReducedMotion)
  const head = useRef<HTMLHeadingElement>(null)
  const step = TOUR[tour.step]
  useEffect(() => {
    if (!tour.active) return
    const s = useStore.getState()
    s.setLayer(step.layer)
    s.setHighlight(step.target)
    s.focusOn(step.target ? step.subjects ?? [step.target] : null, { prefer: step.view })
    head.current?.closest('.tour-card')?.scrollTo({ top: 0 })
    head.current?.focus({ preventScroll: true })
  }, [tour.active, tour.step, step])
  void reduced
  if (!tour.active) return null
  const last = tour.step === TOUR.length - 1
  const stop = () => {
    const s = useStore.getState()
    s.setTour({ active: false, finished: true })
    s.setHighlight(null)
    s.setLayer('none')
  }
  return (
    <section className="tour-card" data-reserve role="dialog" aria-modal="false" aria-labelledby="tour-title">
      <p className="tour-step">{`Langkah ${tour.step + 1} dari ${TOUR.length}`}</p>{' '}
      <div className="tour-progress" role="progressbar" aria-label="Kemajuan tur" aria-valuemin={1} aria-valuemax={TOUR.length} aria-valuenow={tour.step + 1}>
        {spaced(TOUR.map((t, i) => (
          <button key={i} type="button" className={`tour-dot ${i < tour.step ? 'is-done' : i === tour.step ? 'is-now' : ''}`} onClick={() => setTour({ step: i })} aria-label={`Ke langkah ${i + 1}: ${t.title}`} title={`Langkah ${i + 1}: ${t.title}`} />
        )))}
      </div>{' '}
      <h2 id="tour-title" ref={head} tabIndex={-1}>{step.title}</h2>{' '}
      <p>{step.body}</p>{' '}
      {step.analogy && <p className="analogy"><strong className="lead">Perumpamaannya:</strong> {step.analogy}</p>}{' '}
      {last ? (
        <div className="btn-row tour-end">
          <button type="button" className="btn btn-primary" onClick={() => { stop(); useStore.getState().focusOn(null) }}>Jelajahi sendiri</button>{' '}
          <button type="button" className="btn btn-primary" onClick={() => { stop(); useStore.getState().setPanel('missions') }}>Main misi insiden</button>{' '}
          <button type="button" className="btn" onClick={() => setTour({ step: 0 })}>Ulangi tur</button>
        </div>
      ) : (
        <div className="btn-row">
          <button type="button" className="btn" onClick={() => setTour({ step: Math.max(0, tour.step - 1) })} disabled={tour.step === 0}><Icon name="arrowL" size={18} /> Kembali</button>{' '}
          <button type="button" className="btn btn-primary" onClick={() => setTour({ step: tour.step + 1 })}>Lanjut <Icon name="arrowR" size={18} /></button>{' '}
          <button type="button" className="btn btn-ghost" onClick={stop}>Lewati tur</button>
        </div>
      )}
    </section>
  )
}

export function Welcome() {
  const welcome = useStore((s) => s.welcome)
  const webgl = useStore((s) => s.webgl)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (welcome) btn.current?.focus() }, [welcome])
  if (!welcome) return null
  return (
    <div className="welcome-wrap">
      <section className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <p className="eyebrow">Jelajahi data center</p>{' '}
        <h1 id="welcome-title">Ruang Server 3D</h1>{' '}
        <p>Masuk ke ruangan pusat data: lihat rak server, listrik cadangan, dan pendingin bekerja, lalu tangani insiden sebagai petugas jaga. Cocok untuk yang belum tahu apa-apa soal server.</p>{' '}
        {!webgl && <p className="note"><Icon name="info" size={16} /> Browser ini tidak bisa menampilkan 3D, jadi ruangan ditampilkan sebagai denah dari atas. Semua fitur tetap bisa dipakai.</p>}{' '}
        <div className="btn-row">
          <button ref={btn} type="button" className="btn btn-primary btn-lg" onClick={startTour}><Icon name="play" size={20} /> Mulai tur</button>{' '}
          <button type="button" className="btn btn-lg" onClick={() => useStore.getState().setWelcome(false)}>Jelajahi sendiri</button>
        </div>{' '}
        <p className="sim-note">Data simulasi untuk belajar. Tanpa akun, tanpa data pribadi.</p>
      </section>
    </div>
  )
}

/** Joystick sentuh untuk mode jalan di ponsel. */
export function Joystick() {
  const camMode = useStore((s) => s.camMode)
  const knob = useRef<HTMLDivElement>(null)
  const base = useRef<HTMLDivElement>(null)
  const active = useRef<number | null>(null)
  if (camMode !== 'walk') return null
  const update = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect()
    const R = r.width / 2
    let dx = e.clientX - (r.left + R)
    let dy = e.clientY - (r.top + R)
    const len = Math.hypot(dx, dy)
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R }
    walkInput.joyX = dx / R
    walkInput.joyY = dy / R
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`
  }
  const end = () => {
    active.current = null
    walkInput.joyX = 0
    walkInput.joyY = 0
    if (knob.current) knob.current.style.transform = 'translate(0,0)'
  }
  return (
    <div className="walk-ui" data-reserve>
      <div
        ref={base}
        className="joystick"
        aria-hidden="true"
        onPointerDown={(e) => { active.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); update(e) }}
        onPointerMove={(e) => { if (active.current === e.pointerId) update(e) }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div ref={knob} className="knob" />
      </div>{' '}
      <div className="walk-pad" aria-label="Tombol jalan">
        <HoldBtn label="Maju" icon="arrowR" rot={-90} set={(on) => { walkInput.padF = on ? 1 : 0 }} />{' '}
        <div className="walk-pad-row">
          <HoldBtn label="Belok kiri" icon="arrowL" set={(on) => { walkInput.padT = on ? -1 : 0 }} />{' '}
          <HoldBtn label="Mundur" icon="arrowR" rot={90} set={(on) => { walkInput.padF = on ? -1 : 0 }} />{' '}
          <HoldBtn label="Belok kanan" icon="arrowR" set={(on) => { walkInput.padT = on ? 1 : 0 }} />
        </div>
      </div>{' '}
      <p className="walk-help-short"><strong>Tahan Maju</strong> untuk berjalan. Seret layar untuk menoleh.</p>{' '}
      <p className="walk-help"><strong>Tahan W</strong> (atau panah atas) untuk maju, S untuk mundur, A dan D untuk bergeser, panah kiri dan kanan untuk berbelok. Di layar sentuh: tahan tombol Maju atau geser bulatan. Menoleh: seret layar.</p>
    </div>
  )
}

/** Tombol yang bekerja selama ditahan (mouse, jari, atau Spasi/Enter). */
function HoldBtn({ label, icon, rot = 0, set }: { label: string; icon: string; rot?: number; set: (on: boolean) => void }) {
  const on = () => set(true)
  const off = () => set(false)
  return (
    <button
      type="button"
      className="walk-btn"
      aria-label={label}
      title={label}
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); on() }}
      onPointerUp={off}
      onPointerCancel={off}
      onPointerLeave={off}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on() } }}
      onKeyUp={off}
      onBlur={off}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span style={{ display: 'inline-flex', transform: `rotate(${rot}deg)` }}><Icon name={icon} size={22} /></span>{' '}
      <span className="walk-btn-label">{label}</span>
    </button>
  )
}

/** Tanda bahwa mode jalan sedang aktif, dengan tombol keluar. */
export function WalkBadge() {
  const camMode = useStore((s) => s.camMode)
  if (camMode !== 'walk') return null
  return (
    <div className="walk-badge" role="status">
      <Icon name="walk" size={18} /> <span>Mode jalan aktif</span>{' '}
      <button type="button" className="btn btn-sm" onClick={() => { const s = useStore.getState(); s.setCamMode('orbit'); s.focusOn(null, { instant: true }) }}>Keluar</button>
    </div>
  )
}

/** Tombol keyboard untuk mode jalan. */
export function useWalkKeys() {
  useEffect(() => {
    const keys = new Set<string>()
    const apply = () => {
      walkInput.forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0)
      walkInput.strafe = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0)
      walkInput.turn = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0)
    }
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')
    const down = (e: KeyboardEvent) => {
      if (!walkState.active || typing(e.target)) return
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        if (!(e.target instanceof HTMLButtonElement) || k.length === 1) e.preventDefault()
        keys.add(k)
        apply()
      }
    }
    const up = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); apply() }
    const blur = () => { keys.clear(); apply() }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur) }
  }, [])
}

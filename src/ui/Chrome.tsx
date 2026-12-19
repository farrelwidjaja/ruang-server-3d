import { useEffect, useRef, useState } from 'react'
import { useStore, type PanelId } from '../state/store.ts'
import { searchDevices, suggest } from '../lib/search.ts'
import { OVERVIEW, DEVICE_MAP } from '../data/devices.ts'
import { TOUR } from '../data/learn.ts'
import { HEAT_GRADIENT, HEAT_MIN, HEAT_MAX } from '../sim/heat.ts'
import { fmt1 } from '../sim/model.ts'
import { Icon } from './icons.tsx'
import { LAYERS } from './Panels.tsx'
import { walkInput, walkState } from '../three/walk.ts'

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
  s.setTour({ active: true, step: 0, finished: false })
}

export function TopBar() {
  const panel = useStore((s) => s.panel)
  const togglePanel = useStore((s) => s.togglePanel)
  const [menu, setMenu] = useState(false)
  return (
    <header className="topbar" data-reserve>
      <a className="brand" href="/" aria-label="Ruang Server 3D, halaman awal">
        <span className="brand-mark" aria-hidden="true"><Icon name="rack" size={20} /></span>
        <span className="brand-text">Ruang Server <b>3D</b></span>
      </a>
      <Search />
      <button type="button" className="btn btn-primary tour-btn" onClick={startTour}><Icon name="play" size={18} /> Mulai tur</button>
      <nav className={`nav ${menu ? 'is-open' : ''}`} aria-label="Menu utama">
        {NAV.map(([id, label, icon]) => (
          <button key={id} type="button" className={`nav-btn ${panel === id ? 'is-on' : ''}`} aria-pressed={panel === id} onClick={() => { togglePanel(id); setMenu(false) }}>
            <Icon name={icon} size={18} /> {label}
          </button>
        ))}
      </nav>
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
              {hits.map((h, i) => (
                <li key={h.device.id} id={`hasil-${h.device.id}`} role="option" aria-selected={i === active} className={i === active ? 'is-active' : ''}
                  onPointerDown={(e) => { e.preventDefault(); choose(h.device.id) }}>
                  <strong>{h.device.name}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <div className="no-hit" role="status">
              <p><strong>Tidak ada perangkat yang cocok</strong> dengan “{q}”.</p>
              <p>Coba kata ini:</p>
              <div className="chips">
                {suggest(q).map((s) => <button key={s} type="button" className="chip" onClick={() => { setQ(s); setActive(0); input.current?.focus() }}>{s}</button>)}
              </div>
            </div>
          )}
        </div>
      )}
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
    s.flyTo(OVERVIEW.pos, OVERVIEW.target)
  }
  if (!webgl) return null
  return (
    <div className="viewctl" data-reserve role="group" aria-label="Kendali kamera">
      <button type="button" className="vbtn" onClick={() => zoom(1)} aria-label="Perbesar (zoom +)"><Icon name="plus" size={22} /><span className="vlabel">Zoom +</span></button>
      <button type="button" className="vbtn" onClick={() => zoom(-1)} aria-label="Perkecil (zoom −)"><Icon name="minus" size={22} /><span className="vlabel">Zoom −</span></button>
      <button type="button" className="vbtn vbtn-wide" onClick={reset}><Icon name="home" size={20} /><span className="vlabel">Lihat seluruh ruangan</span></button>
      <button
        type="button"
        className={`vbtn vbtn-wide ${camMode === 'walk' ? 'is-on' : ''}`}
        aria-pressed={camMode === 'walk'}
        onClick={() => {
          const s = useStore.getState()
          if (camMode === 'walk') { s.setCamMode('orbit'); s.flyTo(OVERVIEW.pos, OVERVIEW.target, true) }
          else { s.select(null, { fly: false }); s.setCamMode('walk'); (document.querySelector('.scene-canvas canvas') as HTMLElement | null)?.focus() }
        }}
      >
        <Icon name={camMode === 'walk' ? 'orbit' : 'walk'} size={20} />
        <span className="vlabel">{camMode === 'walk' ? 'Lihat bebas' : 'Mode jalan'}</span>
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
      </button>
      {open && (
        <div className="layer-menu" role="radiogroup" aria-label="Pilih lapisan">
          {LAYERS.map(([id, label, icon]) => (
            <button key={id} type="button" role="radio" aria-checked={layer === id} className={`layer-opt ${layer === id ? 'is-on' : ''}`} onClick={() => { setLayer(id); setOpen(false) }}>
              <Icon name={icon} size={18} /> {label}
            </button>
          ))}
        </div>
      )}
      <LayerCard />
    </div>
  )
}

const POWER_STAGE = {
  normal: { title: 'Listrik normal', text: 'PLN → UPS → PDU → Rak. Generator siaga, baterai UPS penuh.' },
  'pln-padam': { title: 'Tahap 1: PLN padam, baterai UPS mengambil alih', text: 'Aliran dari PLN berhenti (tanda silang). Server tetap hidup dari baterai UPS (garis hijau). Generator sedang dinyalakan.' },
  generator: { title: 'Tahap 2: generator mengambil alih', text: 'Generator → saklar otomatis (ATS) → UPS → PDU → Rak. Baterai UPS diisi ulang.' },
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
          <p className="lc-title"><Icon name="bolt" size={18} /> {POWER_STAGE[power].title}</p>
          <p>{POWER_STAGE[power].text}</p>
          <ol className="stages" aria-label="Urutan sumber listrik">
            <li className={power === 'normal' ? 'is-on' : 'is-off'}>PLN {power === 'normal' ? '(dipakai)' : '(padam ✕)'}</li>
            <li className={power === 'pln-padam' ? 'is-on' : ''}>Baterai UPS {power === 'pln-padam' ? `(dipakai, ${b.batteryPct}%)` : ''}</li>
            <li className={power === 'generator' ? 'is-on' : ''}>Generator {power === 'generator' ? '(dipakai)' : '(siaga)'}</li>
          </ol>
          {!mission && (power === 'normal'
            ? <button type="button" className="btn btn-primary" onClick={simulate}>Simulasikan PLN padam</button>
            : <button type="button" className="btn" onClick={() => { if (timer.current) clearTimeout(timer.current); useStore.getState().patchScenario({ power: 'normal' }) }}>PLN kembali menyala</button>)}
        </>
      )}
      {layer === 'cooling' && (
        <>
          <p className="lc-title"><Icon name="snow" size={18} /> Aliran udara</p>
          <p>Biru = udara dingin dari AC lewat bawah lantai, naik di lorong dingin, masuk ke depan rak. Merah-oranye = udara panas keluar dari belakang rak, naik, lalu ditarik kembali oleh AC.</p>
        </>
      )}
      {layer === 'network' && (
        <>
          <p className="lc-title"><Icon name="network" size={18} /> Kabel data antar-perangkat</p>
          <p>Setiap rak tersambung ke Switch Utama 1 (kuning) dan Switch Utama 2 (biru muda) lewat jalur kabel di atas rak. Rak B4 hanya punya satu kabel.</p>
        </>
      )}
      {layer === 'security' && (
        <>
          <p className="lc-title"><Icon name="camera" size={18} /> Keamanan ruangan</p>
          <p>Kerucut oranye = area pantauan dua kamera CCTV. Cincin oranye menandai detektor asap di langit-langit, pembaca kartu di pintu, dan tabung pemadam gas.</p>
        </>
      )}
      {layer === 'heat' && (
        <>
          <p className="lc-title"><Icon name="heat" size={18} /> Peta suhu</p>
          <div className="heat-scale" style={{ background: HEAT_GRADIENT }} aria-hidden="true" />
          <div className="heat-ticks"><span>Dingin {HEAT_MIN}°C</span><span>22°C</span><span>26°C</span><span>30°C</span><span>Panas {HEAT_MAX}°C</span></div>
          <p>Lorong dingin sekarang {fmt1(b.coldAisle)}°C, lorong panas {fmt1(b.hotAisle)}°C. Batas aman udara masuk server: 27°C.</p>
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
    const d = step.target ? DEVICE_MAP[step.target] : null
    if (d) s.flyTo(d.view.pos, d.view.target)
    else s.flyTo(OVERVIEW.pos, OVERVIEW.target)
    head.current?.focus()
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
      <p className="tour-step">Langkah {tour.step + 1} dari {TOUR.length}</p>
      <h2 id="tour-title" ref={head} tabIndex={-1}>{step.title}</h2>
      <p>{step.body}</p>
      {step.analogy && <p className="analogy"><strong>Perumpamaannya:</strong> {step.analogy}</p>}
      {last ? (
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={() => { stop(); useStore.getState().flyTo(OVERVIEW.pos, OVERVIEW.target) }}>Jelajahi sendiri</button>
          <button type="button" className="btn btn-primary" onClick={() => { stop(); useStore.getState().setPanel('missions') }}>Main misi insiden</button>
          <button type="button" className="btn" onClick={() => setTour({ step: 0 })}>Ulangi tur</button>
        </div>
      ) : (
        <div className="btn-row">
          <button type="button" className="btn" onClick={() => setTour({ step: Math.max(0, tour.step - 1) })} disabled={tour.step === 0}><Icon name="arrowL" size={18} /> Kembali</button>
          <button type="button" className="btn btn-primary" onClick={() => setTour({ step: tour.step + 1 })}>Lanjut <Icon name="arrowR" size={18} /></button>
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
        <p className="eyebrow">Jelajahi data center</p>
        <h1 id="welcome-title">Ruang Server 3D</h1>
        <p>Masuk ke ruangan pusat data: lihat rak server, listrik cadangan, dan pendingin bekerja, lalu tangani insiden sebagai petugas jaga. Cocok untuk yang belum tahu apa-apa soal server.</p>
        {!webgl && <p className="note"><Icon name="info" size={16} /> Browser ini tidak bisa menampilkan 3D, jadi ruangan ditampilkan sebagai denah dari atas. Semua fitur tetap bisa dipakai.</p>}
        <div className="btn-row">
          <button ref={btn} type="button" className="btn btn-primary btn-lg" onClick={startTour}><Icon name="play" size={20} /> Mulai tur</button>
          <button type="button" className="btn btn-lg" onClick={() => useStore.getState().setWelcome(false)}>Jelajahi sendiri</button>
        </div>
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
      </div>
      <p className="walk-help">Jalan: geser bulatan ini, atau tombol W A S D / panah. Menoleh: seret layar.</p>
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

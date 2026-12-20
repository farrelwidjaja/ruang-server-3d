import { TEST_3D } from '../lib/testMode.ts'
import { create } from 'zustand'
import { BASE_SCENARIO, building, heatTarget, type Building, type Scenario, type Live } from '../sim/model.ts'
import { load, save } from '../lib/persist.ts'
import { DEVICE_MAP, type V3 } from '../data/devices.ts'

export type Layer = 'none' | 'power' | 'cooling' | 'network' | 'security' | 'heat'
export type PanelId = 'none' | 'device' | 'dashboard' | 'missions' | 'learn' | 'sandbox' | 'list' | 'legend' | 'settings' | 'search'
export type Quality = 'auto' | 'rendah' | 'sedang' | 'tinggi'
export type CamMode = 'orbit' | 'walk'

export interface FlyRequest { pos: V3; target: V3; nonce: number; instant?: boolean }
/** Permintaan menyorot perangkat. ids null = tampilan menyeluruh. */
export interface FocusRequest { ids: string[] | null; nonce: number; instant?: boolean; prefer?: { pos: V3; target: V3 } }

export interface MissionProgress { done: boolean; best: number; attempts: number }

interface HistoryPoint { t: number; temp: number; power: number }

interface State {
  // tampilan
  selected: string | null
  selectedUnit: string | null
  panel: PanelId
  layer: Layer
  camMode: CamMode
  fly: FlyRequest | null
  focus: FocusRequest | null
  /** Perangkat yang dibuat transparan sementara karena menghalangi pandangan. */
  faded: string[]
  zoomNonce: { dir: 1 | -1; nonce: number } | null
  reducedMotion: boolean
  systemReducedMotion: boolean
  quality: Quality
  autoLevel: 'rendah' | 'sedang' | 'tinggi'
  sound: boolean
  mapOpen: boolean
  webgl: boolean
  learnTab: 'konsep' | 'glosarium' | 'kuis'
  tour: { active: boolean; step: number; finished: boolean }
  welcome: boolean
  /** Perangkat yang disorot tur atau misi. */
  highlight: string | null
  toast: string | null
  // simulasi
  scenario: Scenario
  live: Live
  /** Arah isi baterai UPS pada detik terakhir: naik saat diisi ulang, turun saat dipakai. */
  batteryTrend: 'naik' | 'turun' | 'tetap'
  b: Building
  history: HistoryPoint[]
  // misi
  activeMission: string | null
  missionRun: number
  progress: Record<string, MissionProgress>
  // aksi
  select: (id: string | null, opts?: { fly?: boolean; panel?: boolean }) => void
  selectUnit: (id: string | null) => void
  setPanel: (p: PanelId) => void
  togglePanel: (p: PanelId) => void
  setLayer: (l: Layer) => void
  flyTo: (pos: V3, target: V3, instant?: boolean) => void
  focusOn: (ids: string | string[] | null, opts?: { instant?: boolean; prefer?: { pos: V3; target: V3 } }) => void
  setFaded: (ids: string[]) => void
  zoom: (dir: 1 | -1) => void
  setCamMode: (m: CamMode) => void
  setReducedMotion: (v: boolean) => void
  setSystemReducedMotion: (v: boolean) => void
  setQuality: (q: Quality) => void
  setAutoLevel: (q: 'rendah' | 'sedang' | 'tinggi') => void
  setSound: (v: boolean) => void
  setMapOpen: (v: boolean) => void
  setWebgl: (v: boolean) => void
  setLearnTab: (t: State['learnTab']) => void
  setTour: (t: Partial<State['tour']>) => void
  setWelcome: (v: boolean) => void
  setHighlight: (id: string | null) => void
  showToast: (s: string | null) => void
  patchScenario: (p: Partial<Scenario>) => void
  resetScenario: () => void
  setBattery: (pct: number) => void
  tick: (dt: number) => void
  setActiveMission: (id: string | null) => void
  recordMission: (id: string, score: number) => void
  resetProgress: () => void
}

const PROGRESS_KEY = 'ruang-server-3d:progres-misi'
const SETTINGS_KEY = 'ruang-server-3d:pengaturan'
const WELCOME_KEY = 'ruang-server-3d:sambutan-dilihat'

const settings = load<{ reducedMotion?: boolean; quality?: Quality; mapOpen?: boolean }>(SETTINGS_KEY, {})
const initialLive: Live = { t: 0, heatOffset: 0, batteryPct: 100 }
const HISTORY_STEP = 5
const initialHistory = Array.from({ length: 36 }, (_, i) => {
  const t = (i - 35) * HISTORY_STEP
  const b = building(BASE_SCENARIO, { ...initialLive, t })
  return { t, temp: b.roomTemp, power: b.totalKw }
})

// pilihan denah hanya disimpan bila pengguna sendiri membuka atau menutupnya,
// supaya bawaan per ukuran layar (tertutup di ponsel) tetap berlaku
let mapChosen = settings.mapOpen !== undefined
function persistSettings(s: Pick<State, 'reducedMotion' | 'quality' | 'mapOpen'>) {
  save(SETTINGS_KEY, { reducedMotion: s.reducedMotion, quality: s.quality, ...(mapChosen ? { mapOpen: s.mapOpen } : {}) })
}

export const useStore = create<State>((set, get) => ({
  selected: null,
  selectedUnit: null,
  panel: 'none',
  layer: 'none',
  camMode: 'orbit',
  fly: null,
  focus: null,
  faded: [],
  zoomNonce: null,
  reducedMotion: settings.reducedMotion ?? false,
  systemReducedMotion: false,
  quality: settings.quality ?? 'auto',
  autoLevel: 'sedang',
  sound: false,
  // di ponsel denah kecil menutupi sebagian besar ruangan 3D, jadi awalnya ditutup
  mapOpen: settings.mapOpen ?? (typeof window === 'undefined' || window.innerWidth >= 720),
  webgl: true,
  learnTab: 'konsep',
  tour: { active: false, step: 0, finished: false },
  welcome: !load<boolean>(WELCOME_KEY, false),
  highlight: null,
  toast: null,
  scenario: BASE_SCENARIO,
  live: initialLive,
  batteryTrend: 'tetap',
  b: building(BASE_SCENARIO, initialLive),
  history: initialHistory,
  activeMission: null,
  missionRun: 0,
  progress: load<Record<string, MissionProgress>>(PROGRESS_KEY, {}),

  select: (id, opts = {}) => {
    const { fly = true, panel = true } = opts
    set({ selected: id, selectedUnit: null, ...(panel ? { panel: id ? 'device' : get().panel === 'device' ? 'none' : get().panel } : {}) })
    if (id && fly && DEVICE_MAP[id]) get().focusOn(id)
  },
  selectUnit: (id) => set({ selectedUnit: id }),
  setPanel: (p) => set({ panel: p }),
  togglePanel: (p) => set({ panel: get().panel === p ? 'none' : p }),
  setLayer: (l) => set({ layer: l }),
  flyTo: (pos, target, instant) => set({ fly: { pos, target, nonce: Math.random(), instant }, camMode: 'orbit' }),
  focusOn: (ids, opts = {}) => {
    const list = ids === null ? null : (Array.isArray(ids) ? ids : [ids]).filter((i) => DEVICE_MAP[i])
    set({ focus: { ids: list && list.length ? list : null, nonce: Math.random(), instant: opts.instant, prefer: opts.prefer }, camMode: 'orbit' })
  },
  setFaded: (ids) => { const cur = get().faded; if (cur.length !== ids.length || cur.some((c, i) => c !== ids[i])) set({ faded: ids }) },
  zoom: (dir) => set({ zoomNonce: { dir, nonce: Math.random() } }),
  setCamMode: (m) => set({ camMode: m }),
  setReducedMotion: (v) => { set({ reducedMotion: v }); persistSettings(get()) },
  setSystemReducedMotion: (v) => set({ systemReducedMotion: v }),
  setQuality: (q) => { set({ quality: q }); persistSettings(get()) },
  setAutoLevel: (q) => set({ autoLevel: q }),
  setSound: (v) => set({ sound: v }),
  setMapOpen: (v) => { mapChosen = true; set({ mapOpen: v }); persistSettings(get()) },
  setWebgl: (v) => set({ webgl: v }),
  setLearnTab: (t) => set({ learnTab: t }),
  setTour: (t) => set({ tour: { ...get().tour, ...t } }),
  setWelcome: (v) => { if (!v) save(WELCOME_KEY, true); set({ welcome: v }) },
  setHighlight: (id) => set({ highlight: id }),
  showToast: (s) => set({ toast: s }),
  patchScenario: (p) => {
    const scenario = { ...get().scenario, ...p }
    set({ scenario, b: building(scenario, get().live) })
  },
  resetScenario: () => {
    const live = { ...get().live, heatOffset: 0, batteryPct: 100 }
    set({ scenario: BASE_SCENARIO, live, b: building(BASE_SCENARIO, live), batteryTrend: 'tetap' })
  },
  setBattery: (pct) => {
    const live = { ...get().live, batteryPct: pct }
    set({ live, b: building(get().scenario, live) })
  },
  tick: (dt) => {
    const { scenario, live, history } = get()
    const target = heatTarget(scenario)
    const step = 0.45 * (dt / 2)
    let heatOffset = live.heatOffset
    if (heatOffset < target) heatOffset = Math.min(target, heatOffset + step)
    else if (heatOffset > target) heatOffset = Math.max(target, heatOffset - step * 1.6)
    let batteryPct = live.batteryPct
    if (scenario.power === 'pln-padam') batteryPct = Math.max(5, batteryPct - 1.2 * (dt / 2))
    else if (batteryPct < 100) batteryPct = Math.min(100, batteryPct + 0.6 * (dt / 2))
    const nl: Live = { t: live.t + dt, heatOffset, batteryPct }
    const b = building(scenario, nl)
    const lastT = history[history.length - 1]?.t ?? -99
    const h = nl.t - lastT >= HISTORY_STEP ? [...history, { t: nl.t, temp: b.roomTemp, power: b.totalKw }].slice(-36) : history
    const batteryTrend = Math.round(batteryPct) > Math.round(live.batteryPct) ? 'naik' : Math.round(batteryPct) < Math.round(live.batteryPct) ? 'turun' : batteryPct > live.batteryPct ? 'naik' : batteryPct < live.batteryPct ? 'turun' : 'tetap'
    set({ live: nl, b, history: h, batteryTrend })
  },
  setActiveMission: (id) => set({ activeMission: id, missionRun: get().missionRun + 1 }),
  recordMission: (id, score) => {
    const prev = get().progress[id]
    const progress = { ...get().progress, [id]: { done: true, best: Math.max(prev?.best ?? 0, score), attempts: (prev?.attempts ?? 0) + 1 } }
    set({ progress })
    save(PROGRESS_KEY, progress)
  },
  resetProgress: () => { set({ progress: {} }); save(PROGRESS_KEY, {}) },
}))

export const isReduced = () => {
  const s = useStore.getState()
  return s.reducedMotion || s.systemReducedMotion || TEST_3D
}

import { useEffect, useRef, useState } from 'react'
import { useStore } from '../state/store.ts'
import { MISSIONS, STEP_SCORE, type Mission } from '../data/missions.ts'
import { DEVICE_MAP } from '../data/devices.ts'
import { Icon } from './icons.tsx'
import { beep } from '../lib/sound.ts'

export function startMission(m: Mission) {
  const s = useStore.getState()
  s.resetScenario()
  s.patchScenario(m.setup)
  s.setLayer(m.layer)
  s.setActiveMission(m.id)
  s.setHighlight(m.focus)
  const d = DEVICE_MAP[m.focus]
  if (d) s.flyTo(d.view.pos, d.view.target)
}

export function endMission() {
  const s = useStore.getState()
  s.setActiveMission(null)
  s.setHighlight(null)
  s.resetScenario()
  s.setLayer('none')
}

export function MissionsPanel() {
  const active = useStore((s) => s.activeMission)
  const run = useStore((s) => s.missionRun)
  const progress = useStore((s) => s.progress)
  const resetProgress = useStore((s) => s.resetProgress)
  const [confirm, setConfirm] = useState(false)
  const mission = MISSIONS.find((m) => m.id === active)
  if (mission) return <MissionRunner key={`${mission.id}-${run}`} mission={mission} />
  const done = MISSIONS.filter((m) => progress[m.id]?.done).length
  return (
    <div className="panel-body">
      <header className="panel-head">
        <span className="dev-icon"><Icon name="flag" size={26} /></span>
        <div><h2 id="panel-title">Misi insiden</h2><p className="sub">Kamu petugas jaga. Tangani kejadian di ruangan ini.</p></div>
      </header>
      <p className="progress-line" aria-live="polite">Progres: <strong>{done} dari {MISSIONS.length}</strong> misi selesai</p>
      <ol className="mission-list">
        {MISSIONS.map((m, i) => {
          const p = progress[m.id]
          return (
            <li key={m.id} className={p?.done ? 'is-done' : ''}>
              <div className="ml-text">
                <span className="ml-num">Misi {i + 1}</span>
                <strong>{m.title}</strong>
                <span>{m.summary}</span>
                {p?.done && <span className="status status-normal"><Icon name="check" size={16} /> Selesai · skor terbaik {p.best}</span>}
              </div>
              <button type="button" className="btn btn-primary" onClick={() => startMission(m)}>{p?.done ? 'Ulangi misi' : 'Mulai misi'}</button>
            </li>
          )
        })}
      </ol>
      <div className="danger-zone">
        {!confirm ? (
          <button type="button" className="btn btn-ghost" onClick={() => setConfirm(true)}><Icon name="reset" size={18} /> Reset progres</button>
        ) : (
          <div className="confirm" role="alertdialog" aria-label="Yakin menghapus progres?">
            <p>Hapus semua skor dan tanda selesai misi di browser ini?</p>
            <button type="button" className="btn btn-danger" onClick={() => { resetProgress(); setConfirm(false) }}>Ya, hapus progres</button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>Batal</button>
          </div>
        )}
        <p className="hint">Progres hanya disimpan di browser ini, tanpa akun.</p>
      </div>
    </div>
  )
}

function MissionRunner({ mission }: { mission: Mission }) {
  const b = useStore((s) => s.b)
  const recordMission = useStore((s) => s.recordMission)
  const [stepIdx, setStepIdx] = useState(0)
  const [picked, setPicked] = useState<number[]>([])
  const [hints, setHints] = useState(0)
  const [solved, setSolved] = useState(false)
  const [scores, setScores] = useState<number[]>([])
  const [finished, setFinished] = useState(false)
  const [intro] = useState(() => mission.intro(useStore.getState().b))
  // pertanyaan dan pilihan dibekukan saat langkah dimulai supaya angka tidak berubah di tengah jawaban
  const frozen = useRef<{ q: string; options: ReturnType<Mission['steps'][number]['options']> } | null>(null)
  const step = mission.steps[stepIdx]
  if (!frozen.current) frozen.current = { q: step.question(b), options: step.options(b) }
  const { q, options } = frozen.current
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [stepIdx, finished])

  const choose = (i: number) => {
    if (solved || picked.includes(i)) return
    const ok = !!options[i].correct
    setPicked((p) => [...p, i])
    beep(ok)
    if (ok) {
      setSolved(true)
      const wrong = picked.length
      const sc = Math.max(STEP_SCORE.min, STEP_SCORE.base - wrong * STEP_SCORE.wrong - hints * STEP_SCORE.hint)
      setScores((s) => [...s, sc])
      const st = useStore.getState()
      if (step.after) st.patchScenario(step.after)
      if (step.layer) st.setLayer(step.layer)
      if (step.focus) {
        st.setHighlight(step.focus)
        const d = DEVICE_MAP[step.focus]
        if (d) st.flyTo(d.view.pos, d.view.target)
      }
    }
  }
  const next = () => {
    if (stepIdx + 1 < mission.steps.length) {
      frozen.current = null
      setStepIdx(stepIdx + 1)
      setPicked([])
      setHints(0)
      setSolved(false)
    } else {
      const total = Math.round(scores.reduce((a, c) => a + c, 0) / scores.length)
      recordMission(mission.id, total)
      setFinished(true)
    }
  }
  const total = scores.length ? Math.round(scores.reduce((a, c) => a + c, 0) / scores.length) : 0
  const lastWrong = picked.length && !solved ? options[picked[picked.length - 1]] : null

  if (finished) {
    return (
      <div className="panel-body">
        <header className="panel-head">
          <span className="dev-icon ok"><Icon name="check" size={26} /></span>
          <div><h2 id="panel-title" ref={heading} tabIndex={-1}>Misi selesai: {mission.title}</h2></div>
        </header>
        <p className="score-big">Skor: <strong>{total}</strong> dari 100</p>
        <p className="status status-normal"><Icon name="check" size={16} /> Selesai, tersimpan di browser ini</p>
        <p className="hint">Skor berkurang {STEP_SCORE.wrong} untuk setiap jawaban yang kurang tepat dan {STEP_SCORE.hint} untuk setiap petunjuk.</p>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={() => { endMission(); startMission(mission) }}>Ulangi misi</button>
          <button type="button" className="btn" onClick={() => endMission()}>Kembali ke daftar misi</button>
        </div>
      </div>
    )
  }

  return (
    <div className="panel-body mission">
      <header className="panel-head">
        <span className="dev-icon"><Icon name="flag" size={26} /></span>
        <div>
          <p className="ml-num">Misi {MISSIONS.indexOf(mission) + 1} · Langkah {stepIdx + 1} dari {mission.steps.length}</p>
          <h2 id="panel-title">{mission.title}</h2>
        </div>
      </header>
      {stepIdx === 0 && <p className="situation"><Icon name="warn" size={18} /> {intro}</p>}
      <h3 ref={heading} tabIndex={-1} className="question">
        <span className={`qkind qkind-${step.kind}`}>{step.kind === 'prediksi' ? 'Prediksi' : 'Tindakan'}</span>
        {step.kind === 'prediksi' ? 'Menurutmu apa yang terjadi? ' : 'Apa langkah yang benar? '}
        <span className="qtext">{q}</span>
      </h3>
      <div className="options" role="group" aria-label="Pilihan jawaban">
        {options.map((o, i) => {
          const wasPicked = picked.includes(i)
          const state = wasPicked ? (o.correct ? 'correct' : 'wrong') : ''
          return (
            <button key={i} type="button" className={`option ${state}`} onClick={() => choose(i)} disabled={solved && !o.correct} aria-describedby={wasPicked ? `fb-${i}` : undefined}>
              <span className="opt-key">{String.fromCharCode(65 + i)}</span>
              <span className="opt-text">{o.text}</span>
              {wasPicked && <span className="opt-mark">{o.correct ? <><Icon name="check" size={16} /> Benar</> : <><Icon name="stop" size={16} /> Kurang tepat</>}</span>}
            </button>
          )
        })}
      </div>
      <div aria-live="polite" className="feedback-area">
        {lastWrong && <p className="feedback wrong" id={`fb-${picked[picked.length - 1]}`}><Icon name="stop" size={18} /> {lastWrong.feedback}</p>}
        {solved && <p className="feedback right"><Icon name="check" size={18} /> {step.explain(useStore.getState().b)}</p>}
      </div>
      {!solved && (
        <div className="hints">
          {step.hints.slice(0, hints).map((h, i) => <p key={i} className="hint-line"><Icon name="hint" size={16} /> Petunjuk {i + 1}: {h}</p>)}
          {hints < step.hints.length && (
            <button type="button" className="btn btn-ghost" onClick={() => setHints(hints + 1)}>
              <Icon name="hint" size={18} /> Minta petunjuk ({hints + 1} dari {step.hints.length})
            </button>
          )}
        </div>
      )}
      <div className="btn-row">
        {solved && <button type="button" className="btn btn-primary" onClick={next}>{stepIdx + 1 < mission.steps.length ? 'Lanjut' : 'Lihat skor'}</button>}
        <button type="button" className="btn btn-ghost" onClick={() => { endMission(); startMission(mission) }}>Ulangi misi</button>
        <button type="button" className="btn btn-ghost" onClick={() => endMission()}>Keluar dari misi</button>
      </div>
    </div>
  )
}

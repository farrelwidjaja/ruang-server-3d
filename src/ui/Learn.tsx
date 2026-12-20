import { useMemo, useRef, useState, useEffect } from 'react'
import { useStore } from '../state/store.ts'
import { CONCEPTS, GLOSSARY, GLOSSARY_ALIASES, QUIZ } from '../data/learn.ts'
import { DEVICE_MAP } from '../data/devices.ts'
import { searchGlossary, suggestGlossary } from '../lib/search.ts'
import { Icon } from './icons.tsx'
import { beep } from '../lib/sound.ts'
import { spaced } from './text.tsx'

export function LearnPanel() {
  const tab = useStore((s) => s.learnTab)
  const setTab = useStore((s) => s.setLearnTab)
  const tabs: Array<[typeof tab, string]> = [['konsep', 'Kartu konsep'], ['glosarium', 'Glosarium'], ['kuis', 'Kuis']]
  return (
    <div className="panel-body">
      <header className="panel-head">
        <span className="dev-icon"><Icon name="book" size={26} /></span>{' '}
        <div><h2 id="panel-title">Belajar</h2>{' '}<p className="sub">Konsep penting, kamus istilah, dan kuis.</p></div>
      </header>{' '}
      <div className="tabs" role="tablist" aria-label="Bagian belajar">
        {spaced(tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`tp-${id}`} className={`tab ${tab === id ? 'is-on' : ''}`} onClick={() => setTab(id)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
              const i = tabs.findIndex(([t]) => t === tab)
              const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length][0]
              setTab(n)
              document.getElementById(`tab-${n}`)?.focus()
            }}
            tabIndex={tab === id ? 0 : -1}
          >{label}</button>
        )))}
      </div>{' '}
      <div role="tabpanel" id={`tp-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'konsep' && <Concepts />}{' '}
        {tab === 'glosarium' && <Glossary />}{' '}
        {tab === 'kuis' && <Quiz />}
      </div>
    </div>
  )
}

function Concepts() {
  const showInRoom = (target: string, layer: Parameters<ReturnType<typeof useStore.getState>['setLayer']>[0]) => {
    const s = useStore.getState()
    s.setLayer(layer)
    s.select(target, { panel: false })
  }
  return (
    <ul className="concepts">
      {spaced(CONCEPTS.map((c) => (
        <li key={c.id} className="concept">
          <h3>{c.title}</h3>{' '}
          <p>{c.body}</p>{' '}
          <p className="analogy"><strong className="lead">Perumpamaannya:</strong> {c.analogy}</p>{' '}
          <button type="button" className="btn" onClick={() => showInRoom(c.target, c.layer)} aria-label={`Lihat di ruangan: ${DEVICE_MAP[c.target]?.name}`}>
            <Icon name="orbit" size={18} /> Lihat di ruangan
          </button>
        </li>
      )))}
    </ul>
  )
}

function Glossary() {
  const [q, setQ] = useState('')
  const items = useMemo(() => {
    return searchGlossary(q, GLOSSARY, GLOSSARY_ALIASES)
  }, [q])
  return (
    <div className="glossary">
      <label className="field">
        <span>Cari istilah</span>
        <input type="search" name="cari-istilah" autoComplete="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Misalnya: UPS, PUE, N+1…" />
      </label>{' '}
      <p className="hint" aria-live="polite">{`${items.length} istilah${q ? ` cocok dengan “${q}”` : ''}`}</p>{' '}
      {items.length === 0 && (
        <div className="notfound">
          <p>{`Belum ketemu istilah “${q}”. Mungkin maksudmu salah satu ini:`}</p>{' '}
          <div className="chips">
            {spaced(suggestGlossary(q, GLOSSARY.map(([t]) => t)).map((t) => <button key={t} type="button" className="chip" onClick={() => setQ(t)}>{t}</button>))}
          </div>
        </div>
      )}{' '}
      <dl className="terms">
        {spaced(items.map(([t, d]) => <div key={t}><dt>{t}</dt>{' '}<dd>{d}</dd></div>))}
      </dl>
    </div>
  )
}

function Quiz() {
  const [i, setI] = useState(0)
  const [answer, setAnswer] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => { head.current?.focus({ preventScroll: true }) }, [i, done])
  if (done) {
    return (
      <div className="quiz">
        <h3 ref={head} tabIndex={-1}>Kuis selesai</h3>{' '}
        <p className="score-big"><span className="lead">Skor akhir:</span> <strong className="lead">{`${score} dari ${QUIZ.length}`}</strong></p>{' '}
        <p>{score === QUIZ.length ? 'Sempurna! Kamu sudah paham dasar-dasar data center.' : score >= QUIZ.length * 0.7 ? 'Bagus! Sebagian besar sudah kamu kuasai.' : 'Tidak apa-apa. Coba ikuti tur sekali lagi, lalu ulangi kuisnya.'}</p>{' '}
        <button type="button" className="btn btn-primary" onClick={() => { setI(0); setAnswer(null); setScore(0); setDone(false) }}>Ulangi kuis</button>
      </div>
    )
  }
  const item = QUIZ[i]
  const pick = (k: number) => {
    if (answer !== null) return
    setAnswer(k)
    const ok = k === item.answer
    beep(ok)
    if (ok) setScore((s) => s + 1)
  }
  return (
    <div className="quiz">
      <p className="ml-num">{`Soal ${i + 1} dari ${QUIZ.length} · Skor ${score}`}</p>{' '}
      <h3 ref={head} tabIndex={-1}>{item.q}</h3>{' '}
      <div className="options" role="group" aria-label="Pilihan jawaban">
        {spaced(item.options.map((o, k) => {
          const state = answer === null ? '' : k === item.answer ? 'correct' : k === answer ? 'wrong' : ''
          return (
            <button key={k} type="button" className={`option ${state}`} onClick={() => pick(k)} disabled={answer !== null && k !== answer && k !== item.answer}>
              <span className="opt-key">{String.fromCharCode(65 + k)}</span>{' '}
              <span className="opt-text">{o}</span>{' '}
              {state === 'correct' && <span className="opt-mark"><Icon name="check" size={16} /> Jawaban benar</span>}{' '}
              {state === 'wrong' && <span className="opt-mark"><Icon name="stop" size={16} /> Pilihanmu</span>}
            </button>
          )
        }))}
      </div>{' '}
      <div aria-live="polite">
        {answer !== null && (
          <p className={`feedback ${answer === item.answer ? 'right' : 'wrong'}`}>
            <Icon name={answer === item.answer ? 'check' : 'stop'} size={18} /> {answer === item.answer ? 'Benar. ' : 'Kurang tepat. '}{' '}{item.why}
          </p>
        )}
      </div>{' '}
      {answer !== null && (
        <button type="button" className="btn btn-primary" onClick={() => { if (i + 1 < QUIZ.length) { setI(i + 1); setAnswer(null) } else setDone(true) }}>
          {i + 1 < QUIZ.length ? 'Soal berikutnya' : 'Lihat skor akhir'}
        </button>
      )}
    </div>
  )
}

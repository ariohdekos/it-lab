import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, Boxes, Check, CircleCheck, CircleX, CircuitBoard, Cpu, Fan, HardDrive, Keyboard,
  Lightbulb, MemoryStick, Monitor, Mouse, Play, RotateCcw, Speaker, Star, Terminal, Timer, TriangleAlert, X, Zap
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { COPY, PARTS, PART_IDS, PERIPHERALS, mouseName, partName, variantSpecs } from './config'
import type { Kit, PartId, PeriId, ScreenTab } from './config'
import type { LabState } from './state'
import { lab, stars } from './state'
import { readRecord, recordLabel } from './record'
import { BOOT_LINES, BOOT_NOTE, DATA_NOTE, DATA_STEPS, FLOW_NODES, QUESTIONS } from './learn'

const PART_ICONS: Record<PartId, LucideIcon> = {
  board: CircuitBoard, cpu: Cpu, cooler: Fan, ram: MemoryStick, gpu: Monitor, ssd: HardDrive, psu: Zap, panel: Boxes
}
const FLOW_ICONS: Record<PartId | 'monitor', LucideIcon> = { ...PART_ICONS, monitor: Monitor }
const PERI_ICONS: Record<PeriId, LucideIcon> = { monitor: Monitor, keyboard: Keyboard, mouse: Mouse, speakers: Speaker }
const PERI_IDS = Object.keys(PERIPHERALS) as PeriId[]
const TABS = ['boot', 'parts', 'peri', 'data', 'quiz'] as const

export function SystemPanel({ state }: { state: LabState }) {
  if (!state.screen) return null
  return (
    <section className="system-panel" aria-label="Екран системи">
      <header className="screen-head">
        <div className="screen-status"><span className="live-dot"/><span>{COPY.screen.eyebrow}</span><b>{COPY.screen.status.live}</b></div>
        <button className="screen-close icon-button" onClick={() => lab.screen(null)} aria-label={COPY.screen.close}><X size={15}/></button>
        <h2>{COPY.screen.title}</h2>
        <p>{COPY.screen.detail}</p>
        <div className="screen-tabs" role="tablist" aria-label="Розділи екрана">
          {TABS.map(tab => (
            <button key={tab} role="tab" aria-selected={state.screen === tab} className={state.screen === tab ? 'active' : ''} onClick={() => lab.screen(tab)}>{COPY.screen.tabs[tab as ScreenTab]}</button>
          ))}
        </div>
      </header>
      <div className="screen-body">
        {state.screen === 'boot' && <BootTab state={state}/>}
        {state.screen === 'parts' && <PartsTab kit={state.variants}/>}
        {state.screen === 'peri' && <PeriTab kit={state.variants}/>}
        {state.screen === 'data' && <DataTab/>}
        {state.screen === 'quiz' && <QuizTab/>}
      </div>
      <footer className="screen-note">{COPY.screen.note}</footer>
    </section>
  )
}

function BootTab({ state }: { state: LabState }) {
  const [shown, setShown] = useState(0)
  const [run, setRun] = useState(0)
  useEffect(() => {
    setShown(0)
    let index = 0
    const timer = setInterval(() => {
      index += 1; setShown(index)
      if (index >= BOOT_LINES.length) clearInterval(timer)
    }, 380)
    return () => clearInterval(timer)
  }, [state.epoch, run])
  const done = shown >= BOOT_LINES.length
  return (
    <div className="boot-tab">
      <div className="boot-status">
        <span><Terminal size={14}/>BIOS · POST</span>
        <b>{done ? 'ГОТОВО' : 'ЗАПУСК…'}</b>
      </div>
      <div className="boot-bar"><i style={{ width: `${shown / BOOT_LINES.length * 100}%` }}/></div>
      <ul className="boot-lines">
        {BOOT_LINES.map((line, i) => (
          <li key={line.text} className={`${i < shown ? 'shown' : ''} ${line.kind}`}><span>{i < shown ? '›' : '·'}</span>{line.text}</li>
        ))}
      </ul>
      <p className="boot-note">{BOOT_NOTE}</p>
      <div className="boot-actions">
        <button className="soft-button" onClick={() => setRun(value => value + 1)}><RotateCcw size={13}/>Повторити</button>
        <button className="primary-mini" onClick={() => lab.screen('parts')}>Деталі <ArrowRight size={14}/></button>
      </div>
      {state.finishedAt !== null && <RunResult state={state}/>}
    </div>
  )
}

function RunResult({ state }: { state: LabState }) {
  const rating = stars(state)
  const clock = state.startedAt === null || state.finishedAt === null ? null : (() => {
    const seconds = Math.max(0, Math.round((state.finishedAt - state.startedAt) / 1000))
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  })()
  const record = readRecord(state.difficulty, state.phase === 'teardown')
  const improved = !record || rating > record.stars || (rating === record.stars && state.score > record.score)
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => { card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [])
  return (
    <div className="control-result" ref={card}>
      <div className="eyebrow"><span/>{state.difficulty === 'control' ? COPY.control.eyebrow : COPY.gamify.eyebrow}</div>
      <div className="result-stars" aria-label={COPY.gamify.starsHint}>
        {[0, 1, 2].map(i => <Star key={i} size={24} className={i < rating ? 'on' : ''}/>)}
      </div>
      <div className="control-stats">
        <div><Star size={15}/><span>{COPY.gamify.points}</span><b>{state.score}</b></div>
        <div className={state.slips ? 'bad' : ''}><TriangleAlert size={15}/><span>{COPY.control.errors}</span><b>{state.slips}</b></div>
        {clock !== null && <div><Timer size={15}/><span>{COPY.control.time}</span><b>{clock}</b></div>}
      </div>
      <p>{COPY.gamify.verdict(rating)}</p>
      <p className={`result-record ${improved ? '' : 'quiet'}`}>
        <Star size={12}/>
        {improved
          ? <>{COPY.gamify.newRecord}{record ? ` (${COPY.gamify.record.toLowerCase()}: ${recordLabel(record)})` : ''}</>
          : `${COPY.gamify.record}: ${recordLabel(record!)}`}
      </p>
      <p className="result-hint">{COPY.gamify.starsHint}</p>
    </div>
  )
}

function PartsTab({ kit }: { kit: Kit }) {
  const [selected, setSelected] = useState<PartId>('cpu')
  useEffect(() => { lab.highlight([selected]); return () => lab.highlight([]) }, [selected])
  const part = PARTS[selected]
  const name = partName(kit, selected)
  const Icon = PART_ICONS[selected]
  return (
    <div className="parts-tab">
      <p className="panel-lead">Натисни на деталь — вона підсвітиться в корпусі.</p>
      <div className="parts-intro">
        {PART_IDS.map(id => {
          const PartIcon = PART_ICONS[id]
          return (
            <button key={id} className={`part-chip ${selected === id ? 'active' : ''}`} onClick={() => setSelected(id)}>
              <PartIcon/><span><small>{PARTS[id].number}</small>{partName(kit, id)}</span>
            </button>
          )
        })}
      </div>
      <article className="part-detail">
        <div className="eyebrow"><span/>{part.en}</div>
        <h3><Icon size={17}/>{name}</h3>
        <p>{part.description}</p>
        <div className="part-fact"><Lightbulb size={14}/><span>{part.fact}</span></div>
        <Specs specs={variantSpecs(kit, selected)} types={part.types}/>
      </article>
    </div>
  )
}

function Specs({ specs, types }: { specs: readonly (readonly [string, string])[]; types: readonly string[] }) {
  return (
    <>
      <dl className="spec-list">
        {specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="type-list">
        <h4>Види</h4>
        <ul>{types.map(type => <li key={type}>{type}</li>)}</ul>
      </div>
    </>
  )
}

const TRACKBALL: {
  name: string; en: string; description: string; fact: string
  specs: readonly (readonly [string, string])[]; types: readonly string[]
} = {
  name: 'Трекбол', en: 'TRACKBALL',
  description: 'Кулька на корпусі обертається пальцем, а курсор рухається без переміщення самої руки. Менше навантаження на зап’ясток і більше місця на столі.',
  fact: 'Трекбол не треба рухати по столу — тому він зручний у тісному або нерівному місці.',
  specs: [['Сенсор', 'оптичний'], ['Кулька', '34 мм'], ['Кнопки', '3 + колесо'], ['Підключення', 'USB / Bluetooth']],
  types: ['Класичний — кулька зверху', 'Пальцевий — мала кулька', 'Великий — для точних задач', 'Бездротовий — Bluetooth']
}
function PeriTab({ kit }: { kit: Kit }) {
  const [selected, setSelected] = useState<PeriId>('monitor')
  const trackball = selected === 'mouse' && kit.mouse === 'trackball'
  const item = trackball ? { ...PERIPHERALS.mouse, ...TRACKBALL } : PERIPHERALS[selected]
  const Icon = PERI_ICONS[selected]
  return (
    <div className="parts-tab">
      <p className="panel-lead">Периферія — пристрої навколо комп’ютера. Натисни, щоб побачити характеристики й види.</p>
      <div className="parts-intro">
        {PERI_IDS.map(id => {
          const PeriIcon = PERI_ICONS[id]
          return (
            <button key={id} className={`part-chip ${selected === id ? 'active' : ''}`} onClick={() => setSelected(id)}>
              <PeriIcon/><span><small>{PERIPHERALS[id].number}</small>{id === 'mouse' ? mouseName(kit) : PERIPHERALS[id].name}</span>
            </button>
          )
        })}
      </div>
      <article className="part-detail">
        <div className="eyebrow"><span/>{item.en}</div>
        <h3><Icon size={17}/>{item.name}</h3>
        <p>{item.description}</p>
        <div className="part-fact"><Lightbulb size={14}/><span>{item.fact}</span></div>
        <Specs specs={item.specs} types={item.types}/>
      </article>
    </div>
  )
}

function DataTab() {
  const [step, setStep] = useState(-1)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (step < 0) { lab.highlight([]); return }
    const current = DATA_STEPS[step]
    const ids = [current.from, current.to].filter((id): id is PartId => id !== 'monitor')
    lab.highlight([...new Set(ids)])
  }, [step])
  useEffect(() => () => lab.highlight([]), [])
  useEffect(() => {
    if (!playing) return
    if (step >= DATA_STEPS.length - 1) { setPlaying(false); return }
    const timer = setTimeout(() => setStep(value => value + 1), 2100)
    return () => clearTimeout(timer)
  }, [playing, step])
  const run = () => { setStep(0); setPlaying(true) }
  const done = step >= DATA_STEPS.length - 1
  return (
    <div className="data-tab">
      <p className="panel-lead">Простеж шлях даних: від диска до екрана.</p>
      <div className="flow" aria-label="Схема руху даних">
        {FLOW_NODES.map((node, i) => {
          const Icon = FLOW_ICONS[node.id]
          const active = step >= 0 && (DATA_STEPS[step].from === node.id || DATA_STEPS[step].to === node.id)
          return (
            <div key={node.id}>
              <div className={`flow-node ${active ? 'active' : ''}`}>
                <Icon/><span>{node.name}</span>
                {node.id === 'monitor' && <small>вихід</small>}
                {node.id === 'cpu' && <small>обчислення</small>}
              </div>
              {i < FLOW_NODES.length - 1 && (
                <div className={`flow-arrow ${step === i ? 'active' : ''}`}>
                  <i/><span>{DATA_STEPS[i].label}</span>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="flow-caption" aria-live="polite">
        {step < 0 ? <><strong>Готово до запуску.</strong><small>Натисни кнопку — і дані рушать комп’ютером.</small></> : <><strong>{DATA_STEPS[step].label}</strong><small>{DATA_STEPS[step].text}</small></>}
      </div>
      <div className="flow-actions">
        <button className="primary-mini wide" onClick={run}><Play size={14}/>{step < 0 ? 'Виконати програму' : done ? 'Ще раз' : 'Запустити заново'}</button>
      </div>
      {done && <p className="flow-done"><CircleCheck size={14}/>Програма виконана. Дані пройшли весь шлях.</p>}
      <p className="panel-footnote">{DATA_NOTE}</p>
    </div>
  )
}

function QuizTab() {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<(number | null)[]>(QUESTIONS.map(() => null))
  const [done, setDone] = useState(false)
  const question = QUESTIONS[index]
  const chosen = answers[index]
  const answered = chosen !== null
  const score = answers.filter((answer, i) => answer === QUESTIONS[i].correct).length
  const choose = (option: number) => {
    if (answered) return
    setAnswers(list => list.map((value, i) => i === index ? option : value))
  }
  const restart = () => { setAnswers(QUESTIONS.map(() => null)); setIndex(0); setDone(false) }
  if (done) {
    const ratio = score / QUESTIONS.length
    const verdict = ratio === 1 ? 'Ідеально! Ти розумієш архітектуру ПК і безпеку.'
      : ratio >= .8 ? 'Дуже добре! Майже все на місці.'
      : ratio >= .5 ? 'Непоганий початок. Зазирни в розділи «Деталі» і «Периферія».'
      : 'Ще трохи практики — і все вийде. Почни з «Деталей».'
    return (
      <div className="quiz-tab">
        <div className="quiz-result">
          <span className="eyebrow"><span/>РЕЗУЛЬТАТ</span>
          <div className="quiz-score">{score}<small> / {QUESTIONS.length}</small></div>
          <p>{verdict}</p>
          <div className="quiz-review">
            {QUESTIONS.map((item, i) => (
              <div key={item.text} className={answers[i] === item.correct ? 'ok' : 'miss'}>
                {answers[i] === item.correct ? <CircleCheck size={14}/> : <CircleX size={14}/>}
                <span>{item.text}</span>
              </div>
            ))}
          </div>
          <button className="primary-mini wide" onClick={restart}><RotateCcw size={14}/>Спробувати ще раз</button>
        </div>
      </div>
    )
  }
  return (
    <div className="quiz-tab">
      <div className="quiz-head"><span>ПИТАННЯ {index + 1} З {QUESTIONS.length}</span><span>ПРАВИЛЬНО: {score}</span></div>
      <div className="quiz-progress"><i style={{ width: `${(index + (answered ? 1 : 0)) / QUESTIONS.length * 100}%` }}/></div>
      <h3 className="quiz-q">{question.text}</h3>
      <div className="quiz-options">
        {question.options.map((option, i) => {
          const isCorrect = answered && i === question.correct
          const isWrong = answered && i === chosen && chosen !== question.correct
          return (
            <button key={option} className={`quiz-option ${isCorrect ? 'correct' : ''} ${isWrong ? 'wrong' : ''}`} onClick={() => choose(i)} disabled={answered}>
              <span>{option}</span>
              {isCorrect && <Check size={14}/>}
              {isWrong && <X size={14}/>}
            </button>
          )
        })}
      </div>
      {answered && <div className="quiz-explain"><strong>{chosen === question.correct ? 'Правильно. ' : 'Не зовсім. '}</strong>{question.explanation}</div>}
      <button className="primary-mini wide" disabled={!answered} onClick={() => { if (index === QUESTIONS.length - 1) setDone(true); else setIndex(index + 1) }}>
        {index === QUESTIONS.length - 1 ? 'Завершити' : 'Далі'} <ArrowRight size={14}/>
      </button>
    </div>
  )
}

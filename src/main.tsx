import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight, BookOpen, Box, Cable, Check, ChevronLeft, ChevronRight, ClipboardList, Crosshair, Flag, GraduationCap, HelpCircle, Keyboard,
  Layers3, Lightbulb, Lock, Maximize, Menu, Minimize, Monitor, Mouse, Power, Presentation, RotateCcw, Search, ShieldCheck,
  Speaker, Star, Target, Timer, TriangleAlert, Volume2, VolumeX, Wrench, X, Home
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  BRAND, COPY, DIFFICULTY_IDS, KIT_KEYS, KIT_OPTIONS, KITS, MISSIONS, PARTS, PART_IDS, PORTS, PORT_IDS, TOTAL_STEPS,
  WIRES, WIRE_IDS, WORK, WORK_IDS, kitIssue, kitName, mouseName, partName, partShort, partSlot, sameKit
} from './config'
import type { Difficulty, Kit, KitKey, PartId, PresetId, WorkId } from './config'
import { kitLocked, lab, progress, stars, step } from './state'
import { TOUR, GLOSSARY } from './learn'
import { readRecord, recordLabel, saveRecord } from './record'
import type { LabScene } from './scene'
import { SystemPanel } from './system'
import { BriefDialog } from './brief-dialog'
import { Hub } from './hub'
import './style.css'

const PrinterLab = lazy(() => import('./printer-lab').then(module => ({ default: module.PrinterLab })))
const PaperLab = lazy(() => import('./paper-lab').then(module => ({ default: module.PaperLab })))
const PeriLab = lazy(() => import('./peri-lab').then(module => ({ default: module.PeriLab })))
const AtxLab = lazy(() => import('./atx-lab').then(module => ({ default: module.AtxLab })))

const WORK_ICONS: Record<WorkId, LucideIcon> = {
  monitor: Monitor, keyboard: Keyboard, mouse: Mouse, speakerL: Speaker, speakerR: Speaker
}
const DIFFICULTY_ICONS: Record<Difficulty, LucideIcon> = { learn: GraduationCap, train: Target, control: Timer }
const formatClock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.max(0, seconds % 60)).padStart(2, '0')}`

function ControlHud({ startedAt, finishedAt, errors }: { startedAt: number; finishedAt: number | null; errors: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (finishedAt) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [finishedAt])
  return (
    <span className="control-hud" aria-live="off">
      <span><Timer size={12}/><b>{formatClock(Math.max(0, Math.round(((finishedAt ?? now) - startedAt) / 1000)))}</b></span>
      <span className={errors ? 'errors' : ''}><TriangleAlert size={11}/>{errors}</span>
    </span>
  )
}
function MissionToast({ missions }: { missions: number }) {
  const [shown, setShown] = useState<number | null>(null)
  const previous = useRef(missions)
  useEffect(() => {
    const before = previous.current
    previous.current = missions
    if (missions !== before + 1) return
    setShown(missions)
    const timer = setTimeout(() => setShown(null), 3200)
    return () => clearTimeout(timer)
  }, [missions])
  const mission = shown === null ? null : MISSIONS[shown - 1]
  if (!mission) return null
  return (
    <div className="mission-toast" role="status">
      <span className="mission-toast-mark"><Star size={15}/></span>
      <div><b>{COPY.gamify.missionDone} · {mission.title}</b><small>+{mission.bonus} балів</small></div>
    </div>
  )
}
const TEXT_SIZES = [1, 1.25, 1.5]
const TEXT_KEY = 'schema:text-size'
const PRESENT_KEY = 'schema:present'
const PRESENT_SCALE = 1.35
const useLab = () => useSyncExternalStore(lab.subscribe, lab.get)
const useTouch = () => {
  const [touch, setTouch] = useState(() => matchMedia('(pointer: coarse)').matches)
  useEffect(() => {
    const query = matchMedia('(pointer: coarse)')
    const update = () => setTouch(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return touch
}
const normalizeTerm = (value: string) => value.toLocaleLowerCase('uk').replace(/[’'ʼ`]/g, '')

function PcLab() {
  const s = useLab()
  const hostRef = useRef<HTMLElement>(null)
  const [fallback, setFallback] = useState(false)
  const [ready, setReady] = useState(false)
  const [help, setHelp] = useState(false)
  const [safety, setSafety] = useState(false)
  const [reset, setReset] = useState(false)
  const [resetMode, setResetMode] = useState<Difficulty>('learn')
  const [glossary, setGlossary] = useState(false)
  const [missionsOpen, setMissionsOpen] = useState(false)
  const [kitOpen, setKitOpen] = useState(false)
  const [briefOpen, setBriefOpen] = useState(false)
  const [draft, setDraft] = useState<Kit>(s.variants)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const [term, setTerm] = useState('')
  const termInput = useRef<HTMLInputElement>(null)
  const [textSize, setTextSize] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(TEXT_KEY))
      return TEXT_SIZES.includes(saved) ? saved : 1
    } catch { return 1 }
  })
  const [present, setPresent] = useState(() => {
    try { return localStorage.getItem(PRESENT_KEY) === '1' } catch { return false }
  })
  const [full, setFull] = useState(false)
  const touch = useTouch()
  const started = s.phase !== 'intro'
  const on = s.power !== 'off'
  const teardown = s.phase === 'teardown'
  const stage = step(s)
  const stageHint = teardown ? stage.hint
    : s.phase === 'arranging' ? COPY.scene.arranging
    : s.difficulty !== 'learn' && stage.index === 1 ? COPY.control.withoutMarks.assembly
    : s.difficulty !== 'learn' && stage.index === 4 && s.work.length < WORK_IDS.length ? COPY.control.withoutMarks.workplace
    : stage.index === 1 && touch ? COPY.steps.assembly.touch
    : stage.index === 2 && touch ? COPY.steps.wiring.touch : stage.hint
  const done = teardown ? TOTAL_STEPS - progress(s) : progress(s)
  const query = normalizeTerm(term.trim())
  const glossaryGroups = GLOSSARY.map(group => ({
    ...group,
    terms: group.terms.filter(item => !query || normalizeTerm(`${item.term} ${item.en ?? ''} ${item.text}`).includes(query))
  })).filter(group => group.terms.length > 0)
  const glossaryCount = glossaryGroups.reduce((sum, group) => sum + group.terms.length, 0)
  const openGlossary = () => { setTerm(''); setGlossary(true) }
  const openReset = () => { setResetMode(s.difficulty); setReset(true) }
  const openKit = () => { setDraft(s.variants); setKitOpen(true) }
  const setKitValue = (key: KitKey, value: string) => setDraft(prev => ({ ...prev, [key]: value } as Kit))
  const draftIssue = kitIssue(draft)
  const draftLock = KIT_KEYS.find(key => draft[key] !== s.variants[key] && kitLocked(s, key))
  const draftLockText = draftLock === undefined ? null : kitLocked(s, draftLock)
  const canApply = !draftIssue && !draftLockText && !sameKit(draft, s.variants)
  const applyKit = () => { if (canApply && lab.kit(draft)) setKitOpen(false) }
  const workLabel = (id: WorkId) => id === 'mouse' ? mouseName(s.variants) : WORK[id].name
  const workShort = (id: WorkId) => id === 'mouse' ? (s.variants.mouse === 'trackball' ? 'Трекбол' : 'Миша') : WORK[id].short
  const workTip = (id: WorkId) =>
    id === 'mouse' && s.variants.mouse === 'trackball' ? 'Кульку трекбола крутять пальцем — сама рука не рухається.' : WORK[id].tip
  const buildRecord = readRecord(s.difficulty, false)
  const reverseRecord = readRecord(s.difficulty, true)
  const currentRecord = s.phase === 'teardown' ? reverseRecord : buildRecord

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let scene: LabScene | null = null
    let alive = true
    void import('./scene').then(({ LabScene }) => {
      if (!alive) return
      try {
        scene = new LabScene(host)
        setReady(true)
      } catch {
        setFallback(true)
      }
    }).catch(() => { if (alive) setFallback(true) })
    return () => { alive = false; scene?.dispose() }
  }, [])

  useEffect(() => {
    document.documentElement.style.setProperty('--ui-text', String(textSize * (present ? PRESENT_SCALE : 1)))
    try { localStorage.setItem(TEXT_KEY, String(textSize)) } catch {}
  }, [textSize, present])

  useEffect(() => {
    try { localStorage.setItem(PRESENT_KEY, present ? '1' : '0') } catch {}
  }, [present])

  useEffect(() => {
    const update = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', update); update()
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])

  useEffect(() => {
    if (s.lesson === null) { lab.highlight([]); return }
    lab.highlight(TOUR[s.lesson].focus.filter(name => name.startsWith('part:')).map(name => name.slice(5) as PartId))
  }, [s.lesson])

  useEffect(() => {
    if (s.lesson === null || help || safety || reset || glossary || missionsOpen || kitOpen || menuOpen || briefOpen) return
    const navigate = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).matches('input, textarea, select')) return
      if (event.key === 'ArrowRight' || event.key === ' ') { event.preventDefault(); lab.lesson(Math.min(s.lesson! + 1, TOUR.length - 1)) }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); lab.lesson(Math.max(s.lesson! - 1, 0)) }
      else if (event.key === 'Escape') lab.lesson(null)
    }
    window.addEventListener('keydown', navigate)
    return () => window.removeEventListener('keydown', navigate)
  }, [s.lesson, help, safety, reset, glossary, missionsOpen, kitOpen, menuOpen, briefOpen])

  useEffect(() => {
    if (s.finishedAt === null) return
    saveRecord(s.difficulty, s.phase === 'teardown', { stars: stars(s), score: s.score, bestCombo: s.bestCombo, slips: s.slips })
  }, [s.finishedAt])

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [menuOpen])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else document.documentElement.requestFullscreen().catch(() => {})
  }

  useEffect(() => {
    if (!help && !reset && !safety && !glossary && !missionsOpen && !kitOpen && !menuOpen && !briefOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setHelp(false); setReset(false); setSafety(false); setGlossary(false); setMissionsOpen(false); setKitOpen(false); setMenuOpen(false); setBriefOpen(false) }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [help, reset, safety, glossary, missionsOpen, kitOpen, menuOpen, briefOpen])

  const noticeIcon = s.notice.kind === 'success' ? <Check size={15}/> : s.notice.kind === 'error' ? <TriangleAlert size={15}/> : <Lightbulb size={15}/>

  return (
    <div className={`lab ${started ? 'started' : 'intro'} ${on ? 'powered' : ''} ${s.screen ? 'has-screen' : ''} ${present ? 'present' : ''} ${s.lesson !== null ? 'lesson' : ''} ${menuOpen ? 'menu-open' : ''}`}>
      <main className="stage" ref={hostRef}>
        {started && (s.phase === 'assembly' || s.phase === 'workplace' || teardown) && (
          <div className="scene-labels" aria-hidden={false}>
            {PART_IDS.map(id => (
              <button key={id} className="part-label" data-anchor={`part:${id}`} onClick={() => lab.select(id)}>
                <b>{PARTS[id].en}</b><span>{partName(s.variants, id)}</span>
              </button>
            ))}
            {PART_IDS.map(id => (
              <button key={id} className="slot-label" data-anchor={`slot:${id}`} onClick={() => lab.attempt(id, partSlot(s.variants, id))} aria-label={`${COPY.scene.placeHere}: ${partName(s.variants, id)}`}>
                <span>+</span>{COPY.scene.placeHere}
              </button>
            ))}
            {PORT_IDS.map(id => (
              <button key={id} className={`port-label ${PORTS[id].shape} ${s.source === id ? 'source' : ''}`} data-anchor={`port:${id}`} data-port={id} aria-label={PORTS[id].name} title={PORTS[id].name}>
                <b>{id}</b><i/>
              </button>
            ))}
            {WORK_IDS.map(id => (
              <button key={id} className={`zone-label ${s.selectedWork === id ? 'selected' : ''}`} data-anchor={`zone:${id}`} onClick={() => lab.placeWork(id)} aria-label={`${COPY.dock.place}: ${workLabel(id)}`}>
                <span>+</span>{workShort(id)}
              </button>
            ))}
            <button className="power-label" data-anchor="power" onClick={() => lab.power()} aria-label={COPY.header.powerOn}>
              <i/><span>{COPY.header.powerOn}</span>
            </button>
          </div>
        )}
      </main>

      <header className="header">
        <a className="brand" href="#/" aria-label={`${BRAND.name} — усі лабораторії`} title="Усі лабораторії">
          <span className="brand-mark" aria-hidden><i/><i/><i/></span>
          <span className="brand-name"><b>{BRAND.name}</b></span>
        </a>
        {started && (
          <nav className="steps" aria-label={teardown ? 'Етапи розбирання' : 'Етапи збірки'}>
            {(teardown ? COPY.header.teardownSteps : COPY.header.steps).map((label, i) => (
              <span
                key={label} aria-current={stage.index === i + 1 ? 'step' : undefined}
                className={`${stage.index === i + 1 ? 'active' : ''} ${stage.index > i + 1 ? 'done' : ''}`}
              ><i>{String(i + 1).padStart(2, '0')}</i><b>{label}</b></span>
            ))}
          </nav>
        )}
        <div className="header-tools">
          <nav className="crumbs" aria-label="Навігація">
            <a className="crumbs-back" href="#/" title="Усі лабораторії" aria-label="Усі лабораторії">
              <ChevronLeft size={13} aria-hidden/><span>Лабораторії</span>
            </a>
            <span className="crumbs-sep" aria-hidden>/</span>
            <span className="crumbs-current" aria-current="page">{COPY.header.edition}</span>
          </nav>
          {started && (
            <button className="lab-reset" onClick={() => lab.home()} title="Повернутися до інтро" aria-label="Спочатку — повернутися до інтро">
              <RotateCcw size={12}/><span>Спочатку</span>
            </button>
          )}
          {started && (
            <button className={`power-button ${on ? 'on' : ''}`} onClick={() => lab.power()} aria-label={on ? COPY.header.powerOff : COPY.header.powerOn}>
              <Power size={14}/><span>{on ? COPY.header.powerOff : COPY.header.powerOn}</span>
            </button>
          )}
          <div className="tool-menu" ref={menuRef}>
            <button
              className="icon-button menu-toggle" onClick={() => setMenuOpen(value => !value)}
              aria-expanded={menuOpen} aria-haspopup="menu" aria-label={COPY.header.menu} title={COPY.header.menu}
            >
              {menuOpen ? <X size={16}/> : <Menu size={16}/>}
            </button>
            {menuOpen && (
              <div className="menu-panel" role="menu" aria-label={COPY.header.menu}>
                <div className="menu-field">
                  <span><b>Aa</b>{COPY.header.textSize}</span>
                  <div className="menu-sizes" role="group" aria-label={COPY.header.textSize}>
                    {TEXT_SIZES.map(size => (
                      <button key={size} className={textSize === size ? 'active' : ''} onClick={() => setTextSize(size)} aria-pressed={textSize === size}>{Math.round(size * 100)}%</button>
                    ))}
                  </div>
                </div>
                <div className="menu-sep"/>
                <button role="menuitemcheckbox" aria-checked={s.sound} onClick={() => { lab.sound(); setMenuOpen(false) }}>
                  {s.sound ? <Volume2 size={15}/> : <VolumeX size={15}/>}<span>{COPY.header.sound}</span><small>{s.sound ? COPY.header.on : COPY.header.off}</small>
                </button>
                <button role="menuitemcheckbox" aria-checked={present} onClick={() => { setPresent(value => !value); setMenuOpen(false) }}>
                  <Presentation size={15}/><span>{COPY.modes.projector}</span><small>{present ? COPY.header.on : COPY.header.off}</small>
                </button>
                {present && (
                  <button role="menuitem" onClick={() => { toggleFullscreen(); setMenuOpen(false) }}>
                    {full ? <Minimize size={15}/> : <Maximize size={15}/>}<span>{full ? COPY.modes.windowed : COPY.modes.fullscreen}</span>
                  </button>
                )}
                <button role="menuitemcheckbox" aria-checked={s.lesson !== null} onClick={() => { lab.lesson(s.lesson === null ? 0 : null); setMenuOpen(false) }}>
                  <GraduationCap size={15}/><span>{COPY.modes.teacher}</span><small>{s.lesson !== null ? COPY.header.on : COPY.header.off}</small>
                </button>
                <div className="menu-sep"/>
                <button role="menuitem" onClick={() => { setMenuOpen(false); openKit() }} title={COPY.kit.current(kitName(s.variants))}>
                  <Box size={15}/><span>{COPY.kit.button}</span><small>{kitName(s.variants)}</small>
                </button>
                <button role="menuitem" onClick={() => { setMenuOpen(false); setBriefOpen(true) }} title={COPY.brief.hint}>
                  <ClipboardList size={15}/><span>{COPY.brief.entry}</span><small>{COPY.brief.menuNote}</small>
                </button>
                {started && on && !teardown && (
                  <>
                    <div className="menu-sep"/>
                    <button role="menuitem" onClick={() => { setMenuOpen(false); lab.startTeardown() }}>
                      <Wrench size={15}/><span>{COPY.teardown.entry}</span>
                    </button>
                  </>
                )}
                <div className="menu-sep"/>
                <button role="menuitem" onClick={() => { setMenuOpen(false); openGlossary() }}>
                  <BookOpen size={15}/><span>{COPY.header.glossary}</span>
                </button>
                <button role="menuitem" onClick={() => { setMenuOpen(false); setSafety(true) }}>
                  <ShieldCheck size={15}/><span>{COPY.header.safety}</span>
                </button>
                <button role="menuitem" onClick={() => { setMenuOpen(false); setHelp(true) }}>
                  <HelpCircle size={15}/><span>{COPY.header.help}</span>
                </button>
                {started && (
                  <>
                    <div className="menu-sep"/>
                    <button role="menuitem" onClick={() => { setMenuOpen(false); lab.home() }}>
                      <Home size={15}/><span>{COPY.header.home}</span><small>{COPY.header.homeNote}</small>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {!started && (
        <section className="hero" aria-busy={!ready}>
          <div className="eyebrow"><span/>Рівень 1 · спрощений набір</div>
          <h1>{COPY.hero.title.firstLine.normalize('NFC')}<br/><em>{COPY.hero.title.secondLine.normalize('NFC')}</em></h1>
          <p>{COPY.hero.lead}</p>
          <div className="difficulty-picker" role="radiogroup" aria-label={COPY.difficulty.label}>
            <div className="difficulty-head"><span>{COPY.difficulty.label}</span><b>{COPY.difficulty[s.difficulty].name}</b></div>
            <div className="difficulty-options">
              {DIFFICULTY_IDS.map(id => {
                const Icon = DIFFICULTY_ICONS[id]
                return (
                  <button key={id} role="radio" aria-checked={s.difficulty === id} className={s.difficulty === id ? 'active' : ''} onClick={() => lab.difficulty(id)}>
                    <Icon size={14}/><span><b>{COPY.difficulty[id].name}</b><small>{COPY.difficulty[id].short}</small></span>
                  </button>
                )
              })}
            </div>
            <p className="difficulty-note">{COPY.difficulty[s.difficulty].note}</p>
          </div>
          <button className="start-button" onClick={() => lab.start()} disabled={!ready || fallback}>
            <span>{COPY.hero.start}</span><ArrowUpRight size={18}/>
          </button>
          {!ready && !fallback && <p className="scene-status" role="status"><i/>Готуємо 3D-сцену…</p>}
          <div className="hero-actions">
            <button
              className="teardown-button" onClick={() => lab.startTeardown()} disabled={!ready || fallback}
              title={reverseRecord ? `${COPY.gamify.record}: ${recordLabel(reverseRecord)}` : undefined}
            >
              <span>{COPY.teardown.entry}</span><Wrench size={16}/>
            </button>
            <button className="kit-button" onClick={openKit} disabled={!ready || fallback} title={COPY.kit.current(kitName(s.variants))}>
              <Box size={16}/>
              <span><b>{COPY.kit.button}</b><small>{kitName(s.variants)}</small></span>
            </button>
            <button className="brief-button" onClick={() => setBriefOpen(true)} disabled={!ready || fallback} title={COPY.brief.hint}>
              <span className="brief-button-mark"><ClipboardList size={14}/></span>
              <span><b>{COPY.brief.button}</b><small>{COPY.brief.buttonNote}</small></span>
            </button>
          </div>
          <div className="hero-specs">
            <span><b>08</b> деталей</span><i/>
            <span><b>04</b> зв’язки</span><i/>
            <span><b>05</b> предметів на столі</span>
          </div>
        </section>
      )}

      {started && (
        <div className="stage-heading">
          <div className="eyebrow"><span/>{teardown ? COPY.teardown.eyebrow : on ? COPY.screen.eyebrow : COPY.scene.workshop(stage.index)}</div>
          <h1>{stage.title}</h1>
          <p>{stageHint}</p>
          <div className="stage-meta">
            {s.finishedAt === null ? (
              <button
                className="progress-chip" onClick={() => setMissionsOpen(true)} title={COPY.gamify.title}
                aria-label={`${COPY.gamify.points}: ${s.score} ${Math.min(s.missions + 1, MISSIONS.length)}/${MISSIONS.length}. ${COPY.gamify.mission(Math.min(s.missions + 1, MISSIONS.length))}`}
              >
                <Star size={11}/><b>{s.score}</b>
                {s.combo > 1 && <em>×{s.combo}</em>}
                <i/>
                <Flag size={11}/>{' '}<span>{Math.min(s.missions + 1, MISSIONS.length)}/{MISSIONS.length}</span>
              </button>
            ) : (
              <>
                <span className="result-strip" title={COPY.gamify.starsHint}>
                  <span className="result-stars">{[0, 1, 2].map(i => <Star key={i} size={12} className={i < stars(s) ? 'on' : ''}/>)}</span>
                  <b>{s.score}</b><small>балів</small>
                </span>
                <button className="result-home" onClick={() => lab.home()} title={COPY.header.home}>
                  <Home size={11}/>{COPY.header.home}
                </button>
              </>
            )}
            {s.difficulty === 'control' && s.startedAt !== null && (
              <ControlHud startedAt={s.startedAt} finishedAt={s.finishedAt} errors={s.errors}/>
            )}
          </div>
        </div>
      )}

      <MissionToast missions={s.missions}/>

      {started && (
        <div className="scene-tools">
          <button className="tool-button" onClick={lab.hint} disabled={on || s.difficulty !== 'learn'} title={s.difficulty === 'learn' ? COPY.scene.hint : COPY.control.hintOff}><Lightbulb size={14}/><span>{COPY.scene.hint}</span></button>
          <button className="tool-button" onClick={lab.view} title={COPY.scene.resetView}><Crosshair size={14}/><span>{COPY.scene.resetView}</span></button>
          <button className="tool-button" onClick={openReset} disabled={on} title={COPY.scene.resetAssembly}><RotateCcw size={14}/><span>{COPY.scene.resetAssembly}</span></button>
        </div>
      )}

      {started && !on && (
        <div className="completion" aria-label={`${teardown ? 'Розібрано' : 'Зібрано'} ${done} з ${TOTAL_STEPS}`}>
          <div className="completion-count"><b>{String(done).padStart(2, '0')}</b><span>/ {TOTAL_STEPS}</span></div>
          <div className="completion-bars">{Array.from({ length: TOTAL_STEPS }, (_, i) => <i key={i} className={i < done ? 'filled' : ''}/>)}</div>
          <small>{teardown ? COPY.teardown.progress : COPY.scene.assembly}</small>
        </div>
      )}

      {started && (
        <aside className={`notice ${s.notice.kind}`} aria-live="polite">
          <div className="notice-mark">{noticeIcon}</div>
          <div className="notice-copy">
            <b>{s.notice.title}</b>
            {s.notice.detail && <p>{s.notice.detail}</p>}
            {s.selected && !on && !s.seating && (
              <div className="notice-actions">
                {s.installed.includes(s.selected)
                  ? <button onClick={() => lab.remove(s.selected!)}>{teardown ? COPY.teardown.remove : COPY.selection.retrieve}</button>
                  : !teardown && <button onClick={lab.rotate}>{COPY.selection.rotate}<kbd>R</kbd></button>}
                <button className="quiet" onClick={lab.cancel} aria-label="Скасувати"><X size={12}/></button>
              </div>
            )}
            {s.selectedWork && !on && !teardown && !s.work.includes(s.selectedWork) && (
              <div className="notice-actions">
                <button onClick={() => lab.attemptWork(s.selectedWork!, WORK[s.selectedWork!].target)}>{COPY.dock.place}</button>
                <button className="quiet" onClick={lab.cancel} aria-label="Скасувати"><X size={12}/></button>
              </div>
            )}
            {s.selectedWork && !on && teardown && s.work.includes(s.selectedWork) && (
              <div className="notice-actions">
                <button onClick={() => lab.stow(s.selectedWork!)}>{COPY.teardown.stow}</button>
                <button className="quiet" onClick={lab.cancel} aria-label="Скасувати"><X size={12}/></button>
              </div>
            )}
          </div>
        </aside>
      )}

      {started && !on && (
        <section className="assembly-dock">
          <div className="dock-head">
            <div className="mode-switch">
              {s.phase === 'workplace' ? (
                <button className="active" onClick={() => lab.mode('work')}><Monitor size={14}/>{COPY.dock.work}<span>{s.work.length}/{WORK_IDS.length}</span></button>
              ) : teardown ? (
                <>
                  <button className={s.mode === 'parts' ? 'active' : ''} onClick={() => lab.mode('parts')}><Layers3 size={14}/>{COPY.dock.parts}<span>{s.installed.length}/{PART_IDS.length}</span></button>
                  <button className={s.mode === 'links' ? 'active' : ''} onClick={() => lab.mode('links')}><Cable size={14}/>{COPY.dock.links}<span>{s.wires.length}/{WIRE_IDS.length}</span></button>
                  <button className={s.mode === 'work' ? 'active' : ''} onClick={() => lab.mode('work')}><Monitor size={14}/>{COPY.dock.work}<span>{s.work.length}/{WORK_IDS.length}</span></button>
                </>
              ) : (
                <>
                  <button className={s.mode === 'parts' ? 'active' : ''} onClick={() => lab.mode('parts')}><Layers3 size={14}/>{COPY.dock.parts}<span>{s.installed.length}/{PART_IDS.length}</span></button>
                  <button className={s.mode === 'links' ? 'active' : ''} onClick={() => lab.mode('links')}><Cable size={14}/>{COPY.dock.links}<span>{s.wires.length}/{WIRE_IDS.length}</span></button>
                </>
              )}
            </div>
            <p className="dock-tip">{teardown ? COPY.teardown.tips[s.mode] : touch ? (s.mode === 'parts' && s.difficulty !== 'learn' ? COPY.dock.touchChallenge : COPY.dock.touch[s.mode]) : COPY.dock.desktop[s.mode]}</p>
          </div>
          {s.mode === 'parts' ? (
            teardown ? (
              <div className="parts-rail" key="parts-teardown">
                {PART_IDS.map(id => {
                  const installed = s.installed.includes(id)
                  return (
                    <div key={id} className={`part-card teardown ${installed ? 'on-case' : 'removed'} ${s.selected === id ? 'selected' : ''}`}>
                      <span className={`mini-part mini-${id}`} aria-hidden/>
                      <span className="part-meta">
                        <small>{PARTS[id].number} · {installed ? COPY.teardown.onCase : COPY.teardown.onTable}</small>
                        <b>{partShort(s.variants, id)}</b>
                        {installed && <button className="part-remove" onClick={() => lab.remove(id)}>{COPY.teardown.remove}</button>}
                      </span>
                      {!installed && <Check className="part-check" size={13}/>}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="parts-rail" key="parts">
                {PART_IDS.map(id => {
                  const installed = s.installed.includes(id)
                  return (
                    <button key={id} className={`part-card ${installed ? 'installed' : ''} ${s.selected === id ? 'selected' : ''}`} onClick={() => lab.select(id)} aria-pressed={s.selected === id}>
                      <span className={`mini-part mini-${id}`} aria-hidden/>
                      <span className="part-meta"><small>{PARTS[id].number} · {installed ? COPY.dock.installed : COPY.dock.pending}</small><b>{partShort(s.variants, id)}</b></span>
                      {installed && <Check className="part-check" size={13}/>}
                    </button>
                  )
                })}
              </div>
            )
          ) : s.mode === 'links' ? (
            teardown ? (
              <div className="wires-rail" key="links-teardown">
                {WIRE_IDS.map(id => {
                  const connected = s.wires.includes(id)
                  return (
                    <div key={id} className={`wire-card ${connected ? 'connected' : 'removed'}`}>
                      <small>{WIRES[id].ends.join(' ↔ ')}</small>
                      <b>{WIRES[id].name}</b>
                      <span>{WIRES[id].short}</span>
                      {connected
                        ? <button onClick={() => lab.disconnect(id)}>{COPY.dock.disconnect}</button>
                        : <Check className="part-check" size={13}/>}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="wires-rail" key="links">
                {WIRE_IDS.map(id => {
                  const connected = s.wires.includes(id)
                  return (
                    <div key={id} className={`wire-card ${connected ? 'connected' : ''}`}>
                      <small>{WIRES[id].ends.join(' ↔ ')}</small>
                      <b>{WIRES[id].name}</b>
                      <span>{WIRES[id].short}</span>
                      {connected
                        ? <button onClick={() => lab.disconnect(id)}>{COPY.dock.disconnect}</button>
                        : <button onClick={() => lab.port(WIRES[id].ends[0])}>{COPY.dock.connect}</button>}
                    </div>
                  )
                })}
              </div>
            )
          ) : (
            teardown ? (
              <div className="work-rail" key="work-teardown">
                {WORK_IDS.map(id => {
                  const placed = s.work.includes(id)
                  const Icon = WORK_ICONS[id]
                  return (
                    <div key={id} className={`work-card ${placed ? 'on-desk' : 'removed'} ${s.selectedWork === id ? 'selected' : ''}`}>
                      <span className="work-icon" aria-hidden><Icon size={16}/></span>
                      <div className="work-meta">
                        <small>{WORK[id].en}</small>
                        <b>{workLabel(id)}</b>
                        <span>{placed ? workTip(id) : COPY.teardown.stowedLabel}</span>
                      </div>
                      {placed
                        ? <button onClick={() => lab.stow(id)}>{COPY.teardown.stow}</button>
                        : <Check className="work-check" size={14}/>}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="work-rail" key="work">
                {WORK_IDS.map(id => {
                  const placed = s.work.includes(id)
                  const Icon = WORK_ICONS[id]
                  return (
                    <div key={id} className={`work-card ${placed ? 'placed' : ''} ${s.selectedWork === id ? 'selected' : ''}`}>
                      <span className="work-icon" aria-hidden><Icon size={16}/></span>
                      <div className="work-meta">
                        <small>{WORK[id].en}</small>
                        <b>{workLabel(id)}</b>
                        <span>{placed ? COPY.dock.placed : workTip(id)}</span>
                      </div>
                      {placed
                        ? <Check className="work-check" size={14}/>
                        : <button onClick={() => lab.placeWork(id)}>{s.selectedWork === id ? COPY.dock.place : COPY.dock.pick}</button>}
                    </div>
                  )
                })}
              </div>
            )
          )}
        </section>
      )}

      {started && on && !teardown && !s.screen && (
        <button className="screen-toggle" onClick={() => lab.screen('boot')}><Monitor size={15}/>{COPY.screen.reopen}</button>
      )}

      {started && on && !teardown && <SystemPanel state={s}/>}

      {s.lesson !== null && (() => {
        const chapter = TOUR[s.lesson]
        return (
          <section className="lesson-bar" aria-label={COPY.modes.lesson} aria-live="polite">
            <header className="lesson-head">
              <div className="eyebrow"><span/>{chapter.eyebrow}</div>
              <div className="lesson-nav">
                <button onClick={() => lab.lesson(Math.max(s.lesson! - 1, 0))} disabled={s.lesson === 0} aria-label={COPY.modes.prev}><ChevronLeft size={17}/></button>
                <span className="lesson-count">{String(s.lesson + 1).padStart(2, '0')}<i>/</i>{String(TOUR.length).padStart(2, '0')}</span>
                <button onClick={() => lab.lesson(Math.min(s.lesson! + 1, TOUR.length - 1))} disabled={s.lesson === TOUR.length - 1} aria-label={COPY.modes.next}><ChevronRight size={17}/></button>
              </div>
            </header>
            <h2>{chapter.title}</h2>
            <p>{chapter.text}</p>
            <footer className="lesson-foot">
              <div className="lesson-dots">
                {TOUR.map((item, i) => <button key={item.title} className={i === s.lesson ? 'active' : ''} onClick={() => lab.lesson(i)} aria-label={`${String(i + 1).padStart(2, '0')} · ${item.title}`} aria-current={i === s.lesson ? 'step' : undefined}/>)}
              </div>
              <button className="lesson-exit" onClick={() => lab.lesson(null)}>{COPY.modes.exit}<X size={14}/></button>
            </footer>
          </section>
        )
      })()}

      <footer className="footer">
        <span>{COPY.footer.safety}</span>
        {started && <span>{on ? COPY.footer.completed : COPY.footer.navigation}</span>}
      </footer>

      {fallback && (
        <div className="fallback">
          <div className="eyebrow"><span/>{COPY.fallback.eyebrow}</div>
          <h2>{COPY.fallback.title}</h2>
          <p>{COPY.fallback.browser}</p>
          <p className="muted">{COPY.fallback.experience}</p>
          <button className="start-button" onClick={() => location.reload()}><span>{COPY.fallback.retry}</span><RotateCcw size={17}/></button>
        </div>
      )}

      {help && (
        <div className="modal-backdrop" onClick={() => setHelp(false)}>
          <section className="modal help-modal" role="dialog" aria-modal="true" aria-label={COPY.help.title} onClick={event => event.stopPropagation()}>
            <button className="modal-close icon-button" onClick={() => setHelp(false)} aria-label="Закрити"><X size={16}/></button>
            <div className="eyebrow"><span/>{COPY.help.eyebrow}</div>
            <h2>{COPY.help.title}</h2>
            <ol className="help-steps">
              {COPY.help.steps.map(item => (
                <li key={item.number}><b>{item.number}</b><div><h3>{item.title}</h3><p>{item.detail}</p></div></li>
              ))}
            </ol>
            <p className="help-gamify"><Star size={13}/><span>{COPY.gamify.heroLine} {COPY.gamify.starsHint}</span></p>
            <button className="help-glossary" onClick={() => { setHelp(false); openGlossary() }}><BookOpen size={14}/>{COPY.glossary.title}</button>
            <p className="help-note">{COPY.help.footnote}</p>
            <div className="help-credit"><span>{COPY.help.brandCredit}</span><span>{COPY.help.safety}</span></div>
          </section>
        </div>
      )}

      {safety && (
        <div className="modal-backdrop" onClick={() => setSafety(false)}>
          <section className="modal safety-modal" role="dialog" aria-modal="true" aria-label={COPY.safety.title} onClick={event => event.stopPropagation()}>
            <button className="modal-close icon-button" onClick={() => setSafety(false)} aria-label="Закрити"><X size={16}/></button>
            <div className="eyebrow"><span/>{COPY.safety.eyebrow}</div>
            <h2>{COPY.safety.title}</h2>
            <p className="safety-lead">{COPY.safety.lead}</p>
            <ol className="safety-rules">
              {COPY.safety.rules.map(rule => (
                <li key={rule.number}><b>{rule.number}</b><div><h3>{rule.title}</h3><p>{rule.detail}</p></div></li>
              ))}
            </ol>
            <div className="safety-check"><ShieldCheck size={16}/><p>{COPY.safety.checklist}</p></div>
            <p className="help-note">{COPY.safety.footnote}</p>
          </section>
        </div>
      )}

      {glossary && (
        <div className="modal-backdrop" onClick={() => setGlossary(false)}>
          <section className="modal glossary-modal" role="dialog" aria-modal="true" aria-label={COPY.glossary.title} onClick={event => event.stopPropagation()}>
            <button className="modal-close icon-button" onClick={() => setGlossary(false)} aria-label={COPY.glossary.close}><X size={16}/></button>
            <div className="eyebrow"><span/>{COPY.glossary.eyebrow}</div>
            <h2>{COPY.glossary.title}</h2>
            <p className="glossary-lead">{COPY.glossary.lead}</p>
            <label className="glossary-search">
              <Search size={15} aria-hidden/>
              <input
                ref={termInput} value={term} onChange={event => setTerm(event.target.value)}
                placeholder={COPY.glossary.search} aria-label={COPY.glossary.search} type="text" autoFocus
              />
              {term && (
                <button type="button" onClick={() => { setTerm(''); termInput.current?.focus() }} aria-label={COPY.glossary.clear}>
                  <X size={13}/>
                </button>
              )}
            </label>
            <div className="glossary-body">
              {glossaryGroups.map(group => (
                <section className="glossary-group" key={group.title}>
                  <h3>{group.title}<span>{group.terms.length}</span></h3>
                  <dl>
                    {group.terms.map(item => (
                      <div className="glossary-item" key={item.term}>
                        <dt>{item.term}{item.en && <small>{item.en}</small>}</dt>
                        <dd>{item.text}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
              {!glossaryGroups.length && <p className="glossary-empty">{COPY.glossary.empty}</p>}
            </div>
            <p className="help-note" aria-live="polite">{query ? COPY.glossary.found(glossaryCount) : COPY.glossary.footnote}</p>
          </section>
        </div>
      )}

      {reset && (
        <div className="modal-backdrop" onClick={() => setReset(false)}>
          <section className="modal reset-modal" role="dialog" aria-modal="true" aria-label={COPY.reset.title} onClick={event => event.stopPropagation()}>
            <div className="eyebrow"><span/>{COPY.reset.eyebrow}</div>
            <h2>{COPY.reset.title}</h2>
            <p>{COPY.reset.detail}</p>
            <div className="reset-mode">
              <span>{COPY.difficulty.label}</span>
              <div className="difficulty-mini" role="radiogroup" aria-label={COPY.difficulty.label}>
                {DIFFICULTY_IDS.map(id => (
                  <button key={id} role="radio" aria-checked={resetMode === id} className={resetMode === id ? 'active' : ''} onClick={() => setResetMode(id)}>{COPY.difficulty[id].name}</button>
                ))}
              </div>
              <p>{COPY.difficulty[resetMode].note}</p>
            </div>
            <div className="modal-actions">
              <button className="soft-button" onClick={() => setReset(false)}>Скасувати</button>
              <button className="primary-button" onClick={() => { lab.reset(resetMode); setReset(false) }}>{COPY.reset.confirm}</button>
            </div>
          </section>
        </div>
      )}

      {kitOpen && (
        <div className="modal-backdrop" onClick={() => setKitOpen(false)}>
          <section className="modal kit-modal" role="dialog" aria-modal="true" aria-label={COPY.kit.title} onClick={event => event.stopPropagation()}>
            <button className="modal-close icon-button" onClick={() => setKitOpen(false)} aria-label="Закрити"><X size={16}/></button>
            <div className="eyebrow"><span/>{COPY.kit.eyebrow}</div>
            <h2>{COPY.kit.title}</h2>
            <p className="kit-lead">{COPY.kit.lead}</p>
            <div className="kit-presets">
              <span>{COPY.kit.presetsLabel}</span>
              <div>
                {(Object.keys(KITS) as PresetId[]).map(id => (
                  <button key={id} className={sameKit(draft, KITS[id]) ? 'active' : ''} onClick={() => setDraft(KITS[id])}>
                    <b>{COPY.kit.presets[id].name}</b><small>{COPY.kit.presets[id].note}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="kit-grid">
              {KIT_KEYS.map(key => {
                const lock = kitLocked(s, key)
                return (
                  <fieldset key={key} className={`kit-group ${lock ? 'locked' : ''}`} disabled={Boolean(lock)}>
                    <legend>{KIT_OPTIONS[key].label}</legend>
                    <div role="radiogroup" aria-label={KIT_OPTIONS[key].label}>
                      {KIT_OPTIONS[key].options.map(option => {
                        const active = draft[key] === option.value
                        return (
                          <button
                            key={option.value} type="button" role="radio" aria-checked={active}
                            className={active ? 'active' : ''} onClick={() => setKitValue(key, option.value)}
                          >
                            <span className="kit-radio"/><span><b>{option.name}</b><small>{option.note}</small></span>
                          </button>
                        )
                      })}
                    </div>
                    {lock && <p className="kit-lock"><Lock size={11}/>{lock}</p>}
                  </fieldset>
                )
              })}
            </div>
            <p className={`kit-status ${draftIssue ? 'error' : draftLockText ? 'locked' : ''}`} aria-live="polite">
              {draftIssue
                ? <><TriangleAlert size={13}/><span>{draftIssue}</span></>
                : draftLockText
                  ? <><Lock size={13}/><span>{draftLockText}</span></>
                  : <><Check size={13}/><span>{COPY.kit.compatible}</span></>}
            </p>
            <div className="modal-actions">
              <button className="soft-button" onClick={() => setKitOpen(false)}>Скасувати</button>
              <button className="primary-button" onClick={applyKit} disabled={!canApply}>Застосувати</button>
            </div>
            <p className="help-note">{COPY.kit.note}</p>
          </section>
        </div>
      )}

      {briefOpen && (
        <BriefDialog variants={s.variants} started={started} onClose={() => setBriefOpen(false)}/>
      )}

      {missionsOpen && (
        <div className="modal-backdrop" onClick={() => setMissionsOpen(false)}>
          <section className="modal missions-modal" role="dialog" aria-modal="true" aria-label={COPY.gamify.title} onClick={event => event.stopPropagation()}>
            <button className="modal-close icon-button" onClick={() => setMissionsOpen(false)} aria-label="Закрити"><X size={16}/></button>
            <div className="eyebrow"><span/>{COPY.gamify.eyebrow}</div>
            <h2>{COPY.gamify.title}</h2>
            <p className="missions-lead">{COPY.gamify.lead}</p>
            <ol className="mission-list">
              {MISSIONS.map((mission, i) => {
                const done = s.missions >= i + 1
                const active = !done && s.missions === i
                return (
                  <li key={mission.id} className={done ? 'done' : active ? 'active' : 'locked'}>
                    <span className="mission-mark">{done ? <Check size={14}/> : active ? <Star size={13}/> : <Lock size={12}/>}</span>
                    <div>
                      <h3>{String(i + 1).padStart(2, '0')} · {mission.title}<em>+{mission.bonus}</em></h3>
                      <p>{mission.detail}</p>
                    </div>
                    <small>{done ? COPY.gamify.done : active ? COPY.gamify.active : COPY.gamify.locked}</small>
                  </li>
                )
              })}
            </ol>
            <div className="mission-rules">
              <h3>{COPY.gamify.rulesTitle}</h3>
              <ul>{COPY.gamify.rules.map(line => <li key={line}>{line}</li>)}</ul>
              <p>{COPY.gamify.starsHint}{currentRecord && <> {COPY.gamify.record}: {recordLabel(currentRecord)}.</>}</p>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

const routeOf = (hash: string) => hash.replace(/^#\/?/, '').split(/[/?]/)[0]

function Root() {
  const [route, setRoute] = useState(() => routeOf(window.location.hash))
  useEffect(() => {
    const update = () => { setRoute(routeOf(window.location.hash)); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    document.title = route === 'pc' || route === 'pc-basic' ? 'Архітектура ПК — ІТ-лабораторія'
      : route === 'printer' ? '3D-принтер — ІТ-лабораторія'
      : route === 'paper-printer' ? 'Принтер — ІТ-лабораторія'
      : route === 'plotter' ? 'Плоттер — ІТ-лабораторія'
      : route === 'peripherals' ? 'Зовнішня і внутрішня пам’ять — ІТ-лабораторія'
      : 'ІТ-лабораторія — інтерактивні 3D-лабораторії'
  }, [route])
  if (route === 'pc-basic') return <PcLab/>
  if (route === 'pc') return <Suspense fallback={<div className="lab-boot" role="status">Готуємо ATX-збірку…</div>}><AtxLab/></Suspense>
  if (route === 'printer') return <Suspense fallback={<div className="lab-boot" role="status">Готуємо лабораторію…</div>}><PrinterLab/></Suspense>
  if (route === 'paper-printer' || route === 'plotter') return <Suspense fallback={<div className="lab-boot" role="status">Готуємо лабораторію…</div>}><PaperLab key={route} plotter={route === 'plotter'}/></Suspense>
  if (route === 'peripherals') return <Suspense fallback={<div className="lab-boot" role="status">Готуємо лабораторію…</div>}><PeriLab/></Suspense>
  return <Hub/>
}

createRoot(document.getElementById('root')!).render(<Root/>)

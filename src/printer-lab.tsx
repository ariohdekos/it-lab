import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowUpRight, Check, RotateCcw, Star } from 'lucide-react'
import { COPY3D, LAYERS, MATERIALS, MATERIAL_IDS, SPEEDS } from './printer-config'
import type { SpeedId } from './printer-config'
import { canPrint, printer, printSeconds, readBest } from './printer-state'
import { PrinterScene } from './printer-scene'

const usePrinter = () => useSyncExternalStore(printer.subscribe, printer.get)
const STEP_OF: Record<string, number> = { filament: 0, level: 1, settings: 2, printing: 3, done: 4 }

export function PrinterLab() {
  const s = usePrinter()
  const hostRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [fallback, setFallback] = useState(false)
  const started = s.phase !== 'intro'
  const step = STEP_OF[s.phase] ?? 0
  const valid = canPrint()
  const best = s.phase === 'done' ? readBest() : null

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let scene: PrinterScene | null = null
    try {
      scene = new PrinterScene(host)
      setReady(true)
    } catch { setFallback(true) }
    return () => { scene?.dispose() }
  }, [])

  const timeLeft = Math.max(0, Math.round((1 - s.progress) * printSeconds(s.speed)))
  const layers = Math.max(1, Math.min(LAYERS, Math.ceil(s.progress * LAYERS)))

  return (
    <div className={`plab ${started ? 'started' : 'intro'} ${s.phase === 'done' ? 'done' : ''}`}>
      <main className="plab-stage" ref={hostRef}/>

      <header className="plab-header">
        <a className="brand" href="#/" aria-label={`${COPY3D.brand} — усі лабораторії`} title="Усі лабораторії">
          <span className="brand-mark" aria-hidden><i/><i/><i/></span>
          <span className="brand-name"><b>{COPY3D.brand}</b></span>
        </a>
        <div className="plab-header-tools">
          <span className="plab-edition">{COPY3D.edition} / {COPY3D.product}</span>
          <a className="plab-hub-link" href="#/">Лабораторії</a>
        </div>
      </header>

      {!started && (
        <section className="plab-hero">
          <div className="eyebrow"><span/>{COPY3D.hero.eyebrow}</div>
          <h1>{COPY3D.hero.title.split(' ').slice(0, -1).join(' ')} <em>{COPY3D.hero.title.split(' ').slice(-1)}</em></h1>
          <p>{COPY3D.hero.lead}</p>
          <div className="plab-specs">
            {COPY3D.hero.specs.map(spec => <span key={spec}>{spec}</span>)}
          </div>
          <button className="start-button" onClick={() => printer.start()} disabled={!ready || fallback}>
            <span>{COPY3D.hero.start}</span><ArrowUpRight size={18}/>
          </button>
          {fallback && <p className="plab-fallback">{COPY3D.fallback}</p>}
        </section>
      )}

      {started && (
        <aside className="plab-rail" aria-label="Етапи підготовки принтера">
          <ol className="plab-steps">
            {COPY3D.steps.map((label, index) => (
              <li key={label} className={`${step === index ? 'active' : ''} ${step > index ? 'done' : ''}`}>
                <i>{step > index ? <Check size={10}/> : String(index + 1).padStart(2, '0')}</i>{label}
              </li>
            ))}
          </ol>

          {s.phase === 'filament' && (
            <div className="plab-card">
              <h2>{COPY3D.filament.title}</h2>
              <p>{COPY3D.filament.text}</p>
              <button className="plab-action" onClick={() => printer.loadFilament()} disabled={!ready || fallback}>
                {COPY3D.filament.action}<ArrowUpRight size={16}/>
              </button>
            </div>
          )}

          {s.phase === 'level' && (
            <div className="plab-card">
              <h2>{COPY3D.level.title}</h2>
              <p>{COPY3D.level.text}</p>
              <div className="plab-level">
                <span>{COPY3D.level.progress(s.leveled.length)}</span>
                <div className="plab-level-dots">
                  {[0, 1, 2, 3].map(index => <i key={index} className={s.leveled.includes(index) ? 'on' : ''}/>)}
                </div>
              </div>
              <div className="plab-corners" role="group" aria-label="Кути стола">
                {[0, 1, 2, 3].map(index => (
                  <button
                    key={index} data-corner={index} disabled={s.leveled.includes(index)}
                    className={s.leveled.includes(index) ? 'on' : ''} onClick={() => printer.levelCorner(index)}
                  >Кут {index + 1}</button>
                ))}
              </div>
            </div>
          )}

          {s.phase === 'settings' && (
            <div className="plab-card plab-settings">
              <h2>{COPY3D.settings.title}</h2>
              <p>{COPY3D.settings.text}</p>
              <div className="plab-field">
                <span>{COPY3D.settings.material}</span>
                <div className="plab-materials" role="group" aria-label={COPY3D.settings.material}>
                  {MATERIAL_IDS.map(id => (
                    <button key={id} className={s.material === id ? 'active' : ''} data-material={id} title={MATERIALS[id].detail} onClick={() => printer.material(id)}>
                      {MATERIALS[id].name}
                    </button>
                  ))}
                </div>
              </div>
              <label className="plab-slider">
                <span>{COPY3D.settings.nozzle}<b>{s.nozzle} °C</b></span>
                <input type="range" min={170} max={280} step={1} value={s.nozzle} aria-label={COPY3D.settings.nozzle} onChange={event => printer.nozzle(Number(event.target.value))}/>
              </label>
              <label className="plab-slider">
                <span>{COPY3D.settings.bed}<b>{s.bed} °C</b></span>
                <input type="range" min={0} max={120} step={1} value={s.bed} aria-label={COPY3D.settings.bed} onChange={event => printer.bed(Number(event.target.value))}/>
              </label>
              <div className="plab-field">
                <span>{COPY3D.settings.speed}</span>
                <div className="plab-speeds" role="group" aria-label={COPY3D.settings.speed}>
                  {(Object.keys(SPEEDS) as SpeedId[]).map(id => (
                    <button key={id} className={s.speed === id ? 'active' : ''} data-speed={id} title={SPEEDS[id].detail} onClick={() => printer.speed(id)}>
                      {SPEEDS[id].name}
                    </button>
                  ))}
                </div>
              </div>
              <button className="plab-link-button" onClick={() => printer.recommended()}>{COPY3D.settings.recommended}</button>
              <p className={`plab-hint ${valid ? 'ok' : 'warn'}`}>
                {valid ? COPY3D.settings.ok : COPY3D.settings.range(MATERIALS[s.material].name, MATERIALS[s.material].nozzle, MATERIALS[s.material].bed)}
              </p>
              <button className="plab-action" onClick={() => printer.print()}>
                {COPY3D.settings.start}<ArrowUpRight size={16}/>
              </button>
            </div>
          )}

          {s.phase === 'printing' && (
            <div className="plab-card">
              <h2>{COPY3D.printing.title}</h2>
              <p>{COPY3D.printing.text}</p>
              <div className="plab-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.progress * 100)}>
                <i style={{ width: `${Math.round(s.progress * 100)}%` }}/>
              </div>
              <div className="plab-progress-meta">
                <span>{COPY3D.printing.layer(layers, LAYERS)}</span>
                <b>{Math.round(s.progress * 100)}%</b>
                <span>{COPY3D.printing.left(timeLeft)}</span>
              </div>
              <button className="plab-link-button" onClick={() => printer.cancel()}>{COPY3D.printing.cancel}</button>
            </div>
          )}

          {s.phase === 'done' && (
            <div className="plab-card plab-done">
              <div className="eyebrow"><span/>{COPY3D.done.eyebrow}</div>
              <h2>{COPY3D.done.title}</h2>
              <p>{COPY3D.done.text}</p>
              <div className="plab-result">
                <span className="plab-stars">{[0, 1, 2].map(i => <Star key={i} size={15} className={i < s.stars ? 'on' : ''}/>)}</span>
                <b>{s.score}</b><small>{COPY3D.done.score}</small>
              </div>
              <div className="plab-result-meta">
                <span>{MATERIALS[s.material].name}</span>
                <span>{s.nozzle} / {s.bed} °C</span>
                <span>{SPEEDS[s.speed].name}</span>
              </div>
              {best && <p className="plab-best">Найкращий результат: {best.score} балів</p>}
              <div className="plab-done-actions">
                <button className="plab-action" onClick={() => printer.reset()}>
                  <RotateCcw size={15}/>{COPY3D.done.again}
                </button>
                <a className="plab-link-button" href="#/">{COPY3D.done.hub}</a>
              </div>
            </div>
          )}

          {s.notice && s.phase !== 'done' && (
            <p className={`plab-notice ${s.notice.kind}`} role="status">{s.notice.text}</p>
          )}
        </aside>
      )}

      <footer className="plab-footer">
        <span>{COPY3D.footer.left}</span>
        <span>{COPY3D.footer.right}</span>
      </footer>
    </div>
  )
}
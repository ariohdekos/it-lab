import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowUpRight, Check, ChevronLeft, RotateCcw, Star } from 'lucide-react'
import { COPY3D, FDM_TYPES, LAYERS, TECH_IDS, TECHNOLOGIES } from './printer-config'
import type { FdmType, QualityId } from './printer-config'
import { canPrint, printer, printSeconds, readBest } from './printer-state'
import { PrinterScene } from './printer-scene'

const usePrinter = () => useSyncExternalStore(printer.subscribe, printer.get)
const STEP_OF: Record<string, number> = { material: 0, prep: 1, setup: 2, printing: 3, done: 4 }
const QUALITY_IDS: QualityId[] = ['fine', 'standard', 'fast']

export function PrinterLab() {
  const s = usePrinter()
  const hostRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [fallback, setFallback] = useState(false)
  const tech = TECHNOLOGIES[s.tech]
  const started = s.phase !== 'intro'
  const step = STEP_OF[s.phase] ?? 0
  const valid = canPrint()
  const best = s.phase === 'done' ? readBest(s.tech) : null
  const material = tech.materials.find(item => item.id === s.material) ?? tech.materials[0]
  const chosenQuality = tech.qualities[s.quality]
  const rangeHint = material.nozzle && material.bed
    ? COPY3D.setup.range(material.name, material.nozzle, material.bed)
    : ''

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let scene: PrinterScene | null = null
    try {
      scene = new PrinterScene(host, s.tech, s.fdmType)
      setReady(true)
      setFallback(false)
    } catch { setFallback(true) }
    return () => { scene?.dispose() }
  }, [s.tech, s.fdmType])

  const timeLeft = Math.max(0, Math.round((1 - s.progress) * printSeconds(s.tech, s.quality)))
  const layers = Math.max(1, Math.min(LAYERS, Math.ceil(s.progress * LAYERS)))
  const again = () => { printer.reset(); printer.start() }

  return (
    <div className={`plab ${started ? 'started' : 'intro'} ${s.phase === 'done' ? 'done' : ''} tech-${s.tech}`}>
      <main className="plab-stage" ref={hostRef}/>
      {s.tech === 'fdm' && <section className="plab-machine-caption" aria-label="Будова принтера">
        <b>{FDM_TYPES[s.fdmType].model} · {FDM_TYPES[s.fdmType].name}</b>
        <p>{FDM_TYPES[s.fdmType].detail}</p>
        <small>Обертайте модель перетягуванням · навчальна модель без бренду</small>
      </section>}

      <header className="plab-header">
        <a className="brand" href="#/" aria-label={`${COPY3D.brand} — усі лабораторії`} title="Усі лабораторії">
          <span className="brand-mark" aria-hidden><i/><i/><i/></span>
          <span className="brand-name"><b>{COPY3D.brand}</b></span>
        </a>
        <div className="plab-header-tools">
          <nav className="crumbs" aria-label="Навігація">
            <a className="crumbs-back" href="#/" title="Усі лабораторії" aria-label="Усі лабораторії">
              <ChevronLeft size={13} aria-hidden/><span>Лабораторії</span>
            </a>
            <span className="crumbs-sep" aria-hidden>/</span>
            <span className="plab-edition crumbs-current" aria-current="page">{COPY3D.edition} · {tech.short}</span>
          </nav>
          {started && (
            <button type="button" className="lab-reset" onClick={() => printer.reset()} title="Повернутися до інтро" aria-label="Спочатку — повернутися до інтро">
              <RotateCcw size={12}/><span>Спочатку</span>
            </button>
          )}
        </div>
      </header>

      {!started && (
        <section className="plab-hero plab-intro" aria-busy={!ready}>
          <div className="eyebrow"><span/>{COPY3D.hero.eyebrow}</div>
          <h1>{COPY3D.hero.titleFirst} <em>{COPY3D.hero.titleEm}</em></h1>
          <p>{COPY3D.hero.lead}</p>

          <div className="plab-techs" role="radiogroup" aria-label={COPY3D.hero.picker}>
            {TECH_IDS.map(id => {
              const item = TECHNOLOGIES[id]
              return (
                <button
                  key={id} role="radio" aria-checked={s.tech === id} data-tech={id}
                  className={s.tech === id ? 'active' : ''} onClick={() => printer.selectTech(id)}
                  title={item.name}
                >
                  <b>{item.short}</b><small>{item.name}</small>
                </button>
              )
            })}
          </div>

          {s.tech === 'fdm' && <div className="plab-fdm-types" role="radiogroup" aria-label="Конструкція FDM-принтера">
            {(Object.keys(FDM_TYPES) as FdmType[]).map(type => <button key={type} role="radio" aria-checked={s.fdmType === type} data-fdm={type} onClick={() => printer.selectFdm(type)}>
              <b>{FDM_TYPES[type].model}</b><span>{FDM_TYPES[type].name}</span>
            </button>)}
          </div>}
          <div className="plab-facts">
            <p className="principle"><span>{COPY3D.facts.principle}</span>{tech.principle}</p>
            <div className="plab-fact-row">
              <span><b>{COPY3D.facts.layer}</b>{tech.layer}</span>
              <span><b>{COPY3D.facts.use}</b>{tech.use}</span>
            </div>
            <p className="pros"><i>+</i>{tech.pros}</p>
            <p className="cons"><i>−</i>{tech.cons}</p>
            <p className="models">{COPY3D.facts.models}: <b>{s.tech === 'fdm' ? 'OPEN 225 · CORE 220 (навчальні)' : tech.models.join(' · ')}</b></p>
          </div>

          <button className="start-button" data-start onClick={() => printer.start()} disabled={!ready || fallback}>
            <span>{COPY3D.hero.start}</span><ArrowUpRight size={18}/>
          </button>
          {!ready && !fallback && <p className="scene-status" role="status"><i/>Готуємо 3D-сцену…</p>}
          <p className="plab-hero-note">{COPY3D.hero.note}</p>
          {fallback && <p className="plab-fallback">{COPY3D.fallback}</p>}
        </section>
      )}

      {started && (
        <aside className="plab-rail" aria-label="Етапи підготовки принтера">
          <ol className="plab-steps">
            {tech.steps.map((label, index) => (
              <li
                key={label} aria-current={step === index ? 'step' : undefined}
                className={`${step === index ? 'active' : ''} ${step > index ? 'done' : ''}`}
              >
                <i>{step > index ? <Check size={10}/> : String(index + 1).padStart(2, '0')}</i>{label}
              </li>
            ))}
          </ol>

          {s.phase === 'material' && (
            <div className="plab-card" data-phase="material">
              <h2>{tech.materialLabel}</h2>
              <p>{tech.materialText}</p>
              <div className="plab-material-list" role="radiogroup" aria-label={tech.materialLabel}>
                {tech.materials.map(item => (
                  <button
                    key={item.id} role="radio" aria-checked={s.material === item.id} data-material={item.id}
                    className={s.material === item.id ? 'active' : ''} onClick={() => printer.material(item.id)}
                  >
                    <i style={{ background: item.color }}/>
                    <span><b>{item.name}</b><small>{item.detail}</small></span>
                  </button>
                ))}
              </div>
              {tech.hasTemps && material.recommended && (
                <p className="plab-hint ok">Сопло {material.recommended.nozzle} °C · стіл {material.recommended.bed} °C</p>
              )}
              <button className="plab-action" data-load onClick={() => printer.loadMaterial()} disabled={!ready || fallback}>
                {tech.materialAction}<ArrowUpRight size={16}/>
              </button>
            </div>
          )}

          {s.phase === 'prep' && (
            <div className="plab-card" data-phase="prep">
              <h2>{s.tech === 'fdm' && s.fdmType === 'closed' ? 'Перевірка площини стола' : tech.prepTitle}</h2>
              <p>{s.tech === 'fdm' && s.fdmType === 'closed' ? 'Перевірте чотири точки PEI-пластини датчиком. У CoreXY стіл рухається по Z; це навчальна перевірка, а не ручне обертання регуляторів.' : tech.prepText}</p>
              {s.tech === 'fdm' ? (
                <>
                  <div className="plab-level">
                    <span>{COPY3D.prep.progress(s.prep.length, tech.prep.length)}</span>
                    <div className="plab-level-dots">
                      {[0, 1, 2, 3].map(index => <i key={index} className={s.prep.includes(`corner:${index}`) ? 'on' : ''}/>)}
                    </div>
                  </div>
                  <div className="plab-corners" role="group" aria-label="Кути стола">
                    {[0, 1, 2, 3].map(index => {
                      const done = s.prep.includes(`corner:${index}`)
                      return (
                        <button
                          key={index} data-corner={index} disabled={done} className={done ? 'on' : ''}
                          onClick={() => printer.levelCorner(index)}
                        >{done ? <Check size={12}/> : null}Кут {index + 1}</button>
                      )
                    })}
                  </div>
                </>
              ) : (
                <>
                  <div className="plab-level">
                    <span>{COPY3D.prep.progress(s.prep.length, tech.prep.length)}</span>
                  </div>
                  <div className="plab-task-list" role="group" aria-label={tech.prepTitle}>
                    {tech.prep.map(task => {
                      const done = s.prep.includes(task.id)
                      return (
                        <button
                          key={task.id} data-prep={task.id} disabled={done} className={done ? 'on' : ''}
                          onClick={() => printer.prepTask(task.id)}
                        >
                          <span className="plab-task-mark">{done ? <Check size={12}/> : null}</span>{task.label}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {s.phase === 'setup' && (
            <div className="plab-card plab-settings" data-phase="setup">
              <h2>{tech.setupTitle}</h2>
              <p>{tech.setupText}</p>
              <div className="plab-field">
                <span>{COPY3D.setup.quality}</span>
                <div className="plab-qualities" role="group" aria-label={COPY3D.setup.quality}>
                  {QUALITY_IDS.map(id => {
                    const q = tech.qualities[id]
                    return (
                      <button
                        key={id} data-quality={id} className={s.quality === id ? 'active' : ''}
                        title={`Шар ${q.layer}`} onClick={() => printer.quality(id)}
                      >
                        <b>{q.name}</b><small>{q.layer}</small>
                      </button>
                    )
                  })}
                </div>
              </div>
              {tech.hasTemps && (
                <>
                  <label className="plab-slider">
                    <span>{COPY3D.setup.nozzle}<b>{s.nozzle} °C</b></span>
                    <input type="range" min={170} max={280} step={1} value={s.nozzle} aria-label={COPY3D.setup.nozzle} onChange={event => printer.nozzle(Number(event.target.value))}/>
                  </label>
                  <label className="plab-slider">
                    <span>{COPY3D.setup.bed}<b>{s.bed} °C</b></span>
                    <input type="range" min={0} max={120} step={1} value={s.bed} aria-label={COPY3D.setup.bed} onChange={event => printer.bed(Number(event.target.value))}/>
                  </label>
                </>
              )}
              <button className="plab-link-button" onClick={() => printer.recommended()}>{COPY3D.setup.recommended}</button>
              {tech.hasTemps ? (
                <p className={`plab-hint ${valid ? 'ok' : 'warn'}`}>
                  {valid ? COPY3D.setup.ok : rangeHint}
                </p>
              ) : (
                <p className="plab-hint ok">
                  {COPY3D.setup.layerLabel}: {chosenQuality.layer} · {tech.layer}. {tech.pros}
                </p>
              )}
              <button className="plab-action" data-print onClick={() => printer.print()}>
                {COPY3D.setup.start}<ArrowUpRight size={16}/>
              </button>
            </div>
          )}

          {s.phase === 'printing' && (
            <div className="plab-card" data-phase="printing">
              <h2>{COPY3D.printing.title}</h2>
              <p>{s.tech === 'fdm' && s.fdmType === 'closed' ? 'Головка рухається по XY, а стіл поступово опускається по Z. Закрита камера допомагає утримувати стабільну температуру.' : tech.printingText}</p>
              <div
                className="plab-progress" data-progress role="progressbar"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.progress * 100)}
              >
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
            <div className="plab-card plab-done" data-done>
              <div className="eyebrow"><span/>{COPY3D.done.eyebrow}</div>
              <h2>«{tech.product}» надруковано</h2>
              <p>{tech.productNote}</p>
              <div className="plab-result">
                <span className="plab-stars">{[0, 1, 2].map(i => <Star key={i} size={15} className={i < s.stars ? 'on' : ''}/>)}</span>
                <b>{s.score}</b><small>{COPY3D.done.score}</small>
              </div>
              <div className="plab-result-meta">
                <span>{tech.short}</span>
                <span>{material.name}</span>
                <span>{chosenQuality.name} · {chosenQuality.layer}</span>
              </div>
              {best && <p className="plab-best">Найкращий результат для {tech.short}: {best.score} балів</p>}
              <div className="plab-done-actions">
                <button className="plab-action" onClick={again}>
                  <RotateCcw size={15}/>{COPY3D.done.again}
                </button>
                <button className="plab-link-button" data-switch onClick={() => printer.reset()}>{COPY3D.done.switch}</button>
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
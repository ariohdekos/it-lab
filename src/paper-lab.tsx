import { useEffect, useReducer, useRef, useState } from 'react'
import { ArrowUpRight, ChevronLeft, Crosshair, RotateCcw, Star, Check } from 'lucide-react'
import { BRAND } from './config'
import { initialPaper, paperReducer, PAPER_DEVICES, PAPER_QUALITIES, paperScore, paperStars } from './paper-state'
import type { PaperKind } from './paper-state'
import { PaperScene } from './paper-scene'
import './paper.css'

export function PaperLab({ plotter = false }: { plotter?: boolean }) {
  const [s, dispatch] = useReducer(paperReducer, plotter ? 'plotter' : 'matrix', initialPaper)
  const state = useRef(s); state.current = s
  const host = useRef<HTMLDivElement>(null), scene = useRef<PaperScene | null>(null)
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const d = PAPER_DEVICES[s.kind]
  const activeStep = s.phase === 'intro' ? 0 : s.phase === 'setup' ? 1 : s.phase === 'load' ? 2 : s.phase === 'printing' ? 3 : 4
  useEffect(() => {
    setReady(false); setFailed(false); setSelected(null)
    try { scene.current = new PaperScene(host.current!, s.kind, () => state.current, dispatch); setReady(true) }
    catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = null }
  }, [s.kind])
  const pickPart = (i: number) => { const value = selected === i ? null : i; setSelected(value); scene.current?.select(value) }
  const reset = () => { dispatch({ type: 'reset' }); setSelected(null); scene.current?.select(null); scene.current?.home() }
  return <div className="paper-lab">
    <header className="paper-header">
      <a className="brand" href="#/"><span className="brand-mark" aria-hidden><i/><i/><i/></span><span className="brand-name"><b>{BRAND.name}</b></span></a>
      <nav aria-label="Навігація"><a href="#/"><ChevronLeft size={14}/>Лабораторії</a>{s.phase !== 'intro' && <button data-paper-reset onClick={reset}><RotateCcw size={14}/>Спочатку</button>}</nav>
    </header>
    <main className="paper-layout">
      <section className="paper-heading">
        <div className="eyebrow"><span/>{plotter ? '05 · Широкий формат' : '04 · Друк на папері'} · 7–8 клас</div>
        <h1>{s.phase === 'intro' ? plotter ? <>Від рулону<br/>до <em>креслення</em></> : <>Обери <em>тип друку</em></> : d.name}</h1>
        <p>{s.phase === 'intro' ? plotter ? 'Дослідіть широкоформатний плоттер: заправте рулон, надрукуйте план і відділіть готовий відбиток.' : 'Три різні механізми — один аркуш. Зазирніть усередину, підготуйте носій і створіть свій перший відбиток.' : d.task}</p>
      </section>
      <section className="paper-controls" aria-label="Керування друком">
        {s.phase === 'intro' ? <>
          {!plotter && <div className="paper-types" role="radiogroup" aria-label="Тип принтера">{(['matrix', 'inkjet', 'laser'] as PaperKind[]).map(kind => <button key={kind} role="radio" aria-checked={s.kind === kind} data-paper-kind={kind} onClick={() => dispatch({ type: 'kind', value: kind })}><b>{PAPER_DEVICES[kind].name}</b><small>{PAPER_DEVICES[kind].subtitle}</small></button>)}</div>}
          <p className="paper-principle">{d.principle}</p>
          <button className="start-button" data-paper-start disabled={!ready || failed} onClick={() => dispatch({ type: 'start' })}><span>Почати підготовку</span><ArrowUpRight size={17}/></button>
          {!ready && !failed && <p role="status">Готуємо 3D-модель…</p>}
        </> : <>
          <ol className="paper-steps" aria-label="Етапи роботи">{['Носій', 'Підготовка', 'Друк', plotter ? 'Обрізання' : 'Результат'].map((title, i) => <li key={title} aria-current={activeStep === i + 1 ? 'step' : undefined} className={activeStep > i + 1 ? 'complete' : ''}><span>{i + 1}</span>{title}</li>)}</ol>
          {s.phase === 'setup' && <div className="paper-card">
            <h2>Носій і якість</h2>
            <label>Тип носія<select data-paper-media value={s.media} onChange={e => dispatch({ type: 'media', value: Number(e.target.value) })}>{d.media.map((m, i) => <option key={m} value={i}>{m}</option>)}</select></label>
            <label>Формат<select data-paper-format value={s.format} onChange={e => dispatch({ type: 'format', value: Number(e.target.value) })}>{d.formats.map((f, i) => <option key={f} value={i}>{f}</option>)}</select></label>
            <label>Якість<select data-paper-quality value={s.quality} onChange={e => dispatch({ type: 'quality', value: Number(e.target.value) })}>{PAPER_QUALITIES.map((q, i) => <option key={q} value={i}>{q}</option>)}</select></label>
            <p>Чернетка друкується швидше й блідіше; висока якість потребує більше часу. Це прискорена навчальна демонстрація, не паспортна швидкість пристрою.</p>
            <button className="start-button" data-paper-confirm onClick={() => dispatch({ type: 'confirm' })}>Підтвердити налаштування<ArrowUpRight size={16}/></button>
          </div>}
          {s.phase === 'load' && <div className="paper-card"><h2>{plotter ? 'Заправте рулон' : 'Підготуйте принтер'}</h2><p>Виконайте операції в зазначеному порядку.</p><div className="paper-prep">{d.prep.map((p, i) => <button key={p} data-paper-prep={i} disabled={i < s.prepared} onClick={() => dispatch({ type: 'prepare', value: i })}><span>{i < s.prepared ? <Check size={15}/> : `0${i + 1}`}</span>{p}</button>)}</div><button className="start-button" data-paper-print onClick={() => dispatch({ type: 'print' })}>Друкувати<ArrowUpRight size={16}/></button></div>}
          {s.phase === 'printing' && <div className="paper-card"><div className="eyebrow">Друк триває</div><h2>{Math.round(s.progress * 100)}%</h2><progress max="1" value={s.progress} aria-label="Прогрес друку"/><p className="paper-cycle">{d.cycle[Math.min(2, Math.floor(s.progress * 3))]}</p><p>{d.formats[s.format]} · {PAPER_QUALITIES[s.quality]}</p></div>}
          {(s.phase === 'cut' || s.phase === 'cutting') && <div className="paper-card"><h2>{s.phase === 'cut' ? 'Відбиток готовий до обрізання' : 'Різак проходить упоперек рулону'}</h2><p>Подача зупинена. Автоматичний різак відділяє відбиток за вибраним форматом. Не торкайтеся ножа справжнього пристрою.</p><button className="start-button" data-paper-cut disabled={s.phase === 'cutting'} onClick={() => dispatch({ type: 'cut' })}>{s.phase === 'cut' ? 'Обрізати відбиток' : 'Обрізання…'}</button></div>}
          {s.phase === 'done' && <div className="paper-card paper-result" data-paper-done><div className="paper-stars" aria-label={`${paperStars(s)} з 3 зірок`}>{[0, 1, 2].map(i => <Star key={i} size={23} className={i < paperStars(s) ? 'on' : ''}/>)}</div><h2>{d.result}</h2><strong>{paperScore(s)}<small> / 100 балів</small></strong><p>{d.media[s.media]} · {d.formats[s.format]} · {PAPER_QUALITIES[s.quality]}</p><p>{s.errors ? `Виправлено помилок: ${s.errors}. За кожну — мінус 5 балів.` : 'Без помилок: носій сумісний, підготовку завершено в правильному порядку.'}</p><p>3 зірки — без помилок; 2 — до двох; 1 — три або більше.</p><button className="start-button" onClick={reset} data-paper-again>Спробувати ще раз<RotateCcw size={15}/></button></div>}
          {s.message && <p role="alert" className="paper-warning">{s.message}</p>}
        </>}
      </section>
      <figure className="paper-figure">
        <div className="paper-stage" ref={host}/>
        {failed && <p role="alert" className="paper-warning">Не вдалося запустити 3D. Увімкніть WebGL у браузері та перезавантажте сторінку.</p>}
        <figcaption><div><b>{d.model}</b><span>Навчальний розріз · без бренду</span></div><button onClick={() => scene.current?.home()} aria-label="Початковий ракурс"><Crosshair size={16}/></button></figcaption>
        <p className="paper-orbit">Обертайте модель перетягуванням. Оберіть вузол нижче, щоб знайти його в моделі.</p>
        <div className="paper-parts" aria-label="Вузли пристрою">{d.parts.map((part, i) => <button key={part} data-paper-part={i} aria-pressed={selected === i} onClick={() => pickPart(i)}><span>0{i + 1}</span>{part}</button>)}</div>
      </figure>
      <aside className="paper-lesson"><b>{plotter ? 'Чим відрізняється плоттер?' : 'Що варто запам’ятати'}</b><p>{d.fact}</p></aside>
    </main>
    <footer className="paper-footer">У моделі корпус відкрито для навчання. Справжній пристрій друкує із закритими кришками. Не торкайтеся механізмів, термоблока чи різака під час роботи.</footer>
  </div>
}

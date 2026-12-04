import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Box, ClipboardList, RotateCcw, Wrench, ZoomIn } from 'lucide-react'
import { ATX_BUNDLES, ATX_STEPS, atxAct, atxInitial, atxNext, atxSecure, atxStart, atxStrip } from './atx'
import type { AtxBundle, AtxMode } from './atx'
import type { AtxScene } from './atx-scene'
import { BriefDialog } from './brief-dialog'
import { COPY, DEFAULT_KIT } from './config'
import './atx.css'

export function AtxLab() {
  const [state, setState] = useState(() => atxInitial())
  const [ready, setReady] = useState(false)
  const [fallback, setFallback] = useState(false)
  const [busy, setBusy] = useState(false)
  const [exploded, setExploded] = useState(false)
  const [inspection, setInspection] = useState<'board' | 'sata' | 'm2' | 'hdd' | null>(null)
  const [brief, setBrief] = useState(false)
  const [kit, setKit] = useState(false)
  const [now, setNow] = useState(Date.now())
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<AtxScene | null>(null)
  const latest = useRef(state); latest.current = state
  const next = ATX_STEPS.find(step => step.id === atxNext(state))
  const intro = state.phase === 'intro'
  const strip = state.phase === 'strip'
  const securing = state.phase === 'build' && next?.id === 'manage'
  const cableStage = securing || state.phase === 'build' && next?.id === 'panel'
  const secure = (id: AtxBundle) => {
    const updated = atxSecure(latest.current, id, Date.now())
    latest.current = updated; setState(updated)
  }
  const inspectionInfo = inspection === 'm2' ? ['M.2 NVMe · 1 ТБ', 'Окремий модуль 2280 · ключ M · стійка та гвинт'] : inspection === 'hdd' ? ['HDD 3.5″ · 2 ТБ', 'Основний диск для даних · кошик 3.5″ · SATA data + power'] : inspection === 'sata' ? ['SSD 2.5″ · 1 ТБ', 'Окремий майданчик на лонжероні · SATA data + power'] : inspection === 'board' ? ['Материнська плата', 'LGA · DDR5 · M.2 · PCIe · ATX 305 × 244 мм'] : cableStage ? ['Кабельний канал', `Липучки: ${state.secured.length}/${ATX_BUNDLES.length} · ${securing ? 'натисни джгут або кнопку' : 'усі джгути закріплено, кришка закрита'}`] : ['Класична вежа', '220 × 450 × 430 мм · ATX / DDR5']
  useEffect(() => {
    let alive = true
    void import('./atx-scene').then(({ AtxScene }) => {
      if (!alive || !host.current) return
      try {
        scene.current = new AtxScene(host.current, setBusy, id => {
          const current = latest.current
          const updated = atxAct(current, id, Date.now())
          latest.current = updated; setState(updated)
          return updated.completed.length !== current.completed.length
        }, message => setState(s => ({ ...s, errors: s.errors + 1, message })), secure)
        scene.current.sync(latest.current, false); setReady(true)
      }
      catch { setFallback(true); setReady(true) }
    }).catch(() => { if (alive) { setFallback(true); setReady(true) } })
    return () => { alive = false; scene.current?.dispose(); scene.current = null }
  }, [])
  useEffect(() => { scene.current?.sync(state) }, [state])
  useEffect(() => { if (securing && state.mode === 'learn') { setExploded(false); scene.current?.cableView() } }, [securing, state.mode])
  useEffect(() => {
    const diagnostics = { read: () => ({ state: latest.current, next: atxNext(latest.current), fallback, ...scene.current?.diagnostics() }) }
    Object.assign(window, { __ATX__: diagnostics })
    return () => { Reflect.deleteProperty(window, '__ATX__') }
  }, [fallback])
  useEffect(() => { if (state.mode !== 'control' || !state.startedAt || state.finishedAt) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id) }, [state.mode, state.startedAt, state.finishedAt])
  const overview = () => { setInspection(null); setExploded(false); scene.current?.setExploded(false) }
  const start = () => { overview(); setState(s => atxStart(s, Date.now())) }
  const toggleExploded = () => { setInspection(null); setExploded(!exploded); scene.current?.setExploded(!exploded) }
  const steps = state.mode === 'learn' ? ATX_STEPS : [...ATX_STEPS].sort((a, b) => a.title.localeCompare(b.title, 'uk'))
  return <div className={`atx-lab ${intro ? 'atx-intro' : 'atx-active'}`}>
    <header className="atx-header">
      <a className="brand" href="#/" aria-label="Усі лабораторії"><span className="brand-mark" aria-hidden><i/><i/><i/></span><span className="brand-name"><b>ІТ-лабораторія</b></span></a>
      <nav><a href="#/pc-basic">Рівень 1 · основи</a><span>Рівень 2 · ATX</span>{!intro && <button onClick={() => { overview(); setState(atxInitial(state.mode)) }}><RotateCcw size={14}/>На початок</button>}</nav>
    </header>
    <main className="atx-layout">
      <section className="atx-copy">
        {intro ? <div className="hero atx-hero">
          <div className="eyebrow"><span/>Практична збірка · 7–8 клас</div>
          <h1>{'Збери свій'.normalize('NFC')}<br/><em>справжній ПК</em></h1>
          <p>Від порожнього корпуса до першого запуску. Реальні розміри ATX, правильні кріплення й кабелі — {ATX_STEPS.length} послідовна операція.</p>
          <div className="atx-modes" role="radiogroup" aria-label="Складність">{(['learn', 'train', 'control'] as AtxMode[]).map(mode => <button key={mode} role="radio" aria-checked={state.mode === mode} onClick={() => setState(atxInitial(mode))}>{COPY.difficulty[mode].name}</button>)}</div>
          <p className="atx-mode-note">{state.mode === 'learn' ? 'Наступна операція виділена. Інструкція пояснює кріплення, роз’єми та безпечний порядок.' : state.mode === 'train' ? 'Обери порядок самостійно. Помилки пояснюються, але наступна дія не виділена.' : 'Без підказок: порядок визначаєш самостійно. Таймер і помилки записуються.'}</p>
          <button className="start-button" disabled={!ready} onClick={start}>Почати ATX-збірку<ArrowUpRight size={18}/></button>
          <div className="hero-actions">
            <button className="kit-button" onClick={() => setKit(true)}><Box size={18}/><span><b>Комплектація</b><small>Класична вежа</small></span></button>
            <button className="brief-button" onClick={() => setBrief(true)}><span className="brief-button-mark"><ClipboardList size={18}/></span><span><b>Бриф</b><small>потреба + бюджет</small></span></button>
          </div>
          <div className="hero-specs"><span><b>{ATX_STEPS.length}</b> операція</span><i/><span><b>ATX</b> 305 × 244 мм</span></div>
          <a className="atx-basic" href="#/pc-basic">Початківець? Рівень 1 — спрощений набір →</a>
        </div> : <div className="atx-workflow">
          <div className="eyebrow">{strip ? 'Розбирання' : 'Реальна ATX-збірка'} · {state.completed.length}/{ATX_STEPS.length}</div>
          <h1>{state.phase === 'done' ? state.completed.length ? 'Комп’ютер працює' : 'ПК розібрано' : state.mode === 'learn' ? next?.title : 'Вибери наступну операцію'}</h1>
          <progress max={ATX_STEPS.length} value={strip ? ATX_STEPS.length - state.completed.length : state.completed.length}/>
          <div className="atx-score">Помилки: {state.errors}{state.mode === 'control' && state.startedAt && <span>Час: {Math.max(0, Math.floor(((state.finishedAt ?? now) - state.startedAt) / 1000))} с</span>}</div>
          {state.mode === 'learn' && next && state.phase !== 'done' && <p className="atx-hint">{strip ? next.id === 'boot' ? 'Вимкни ПК, вимкни БЖ і від’єднай мережевий кабель.' : `Зворотна операція: ${next.title.toLocaleLowerCase('uk')}. Спочатку знімай зовнішні деталі та від’єднуй кабелі.` : next.hint}</p>}
          <p className="atx-message" role="status">{busy ? 'Переміщення деталі…' : state.message || (state.mode === 'control' ? 'Самостійно визнач порядок. Підказки вимкнено.' : 'Обери операцію зі списку.')}</p>
          {state.phase !== 'done' ? <div className="atx-steps" aria-label="Операції ATX">{steps.map((step, i) => {
            const done = state.completed.includes(step.id)
            return <button key={step.id} data-atx-step={step.id} disabled={busy || (strip ? !done : done)} className={state.mode === 'learn' && step.id === next?.id ? 'next' : ''} onClick={() => setState(s => atxAct(s, step.id, Date.now()))}>
              <span>{state.mode === 'learn' ? String(i + 1).padStart(2, '0') : done ? '✓' : '·'}</span>{strip ? step.id === 'boot' ? 'Вимкнути й від’єднати живлення' : `Зняти / від’єднати: ${step.title}` : step.title}{done && !strip && <b>✓</b>}
            </button>
          })}</div> : <div className="atx-result"><p>{state.completed.length ? 'UEFI · CPU OK · DDR5 32 ГБ · HDD 2 ТБ · NVMe 1 ТБ · SATA SSD 1 ТБ · CPU_FAN OK' : 'Можна повторити збірку в іншому режимі.'}</p><button onClick={start}>Зібрати заново</button>{state.completed.length > 0 && <button onClick={() => { overview(); setState(s => atxStrip(s, Date.now())) }}><Wrench size={15}/>Розібрати ПК</button>}</div>}
        </div>}
      </section>
      <section className="atx-visual" aria-label="Модель ATX">
        <div className="atx-canvas" ref={host}/>
        {fallback && <div className="atx-fallback"><h2>ATX · 2D-режим</h2><svg viewBox="0 0 260 390" role="img" aria-label="Схема ATX: плата, CPU, RAM, GPU і блок живлення"><rect x="10" y="10" width="240" height="370" rx="8" fill="#303936"/><rect x="28" y="28" width="176" height="250" fill="#476052"/><rect x="68" y="80" width="75" height="80" fill="#adb6af"/><text x="84" y="127">CPU</text><rect x="162" y="70" width="26" height="116" fill="#bda16b"/><rect x="34" y="215" width="182" height="40" fill="#aeb5b6"/><text x="102" y="241">GPU</text><rect x="28" y="300" width="128" height="60" fill="#aeb5b6"/><text x="64" y="336">650 W</text></svg><p>3D недоступне. Доступні всі етапи збирання, фіксація джгутів і перевірка порядку.</p></div>}
        <div className="atx-view-tools"><button disabled={!ready || busy || fallback} onClick={toggleExploded}>{exploded ? 'Показати збірку' : 'Деталі на столі'}</button><button disabled={!ready || busy || fallback} onClick={() => { overview(); scene.current?.view(true) }}><ZoomIn size={15}/>Крупний план</button><button disabled={!ready || fallback} onClick={() => { setInspection(null); scene.current?.view(false) }}>Скинути вид</button><button disabled={!ready || fallback} onClick={() => { setInspection(null); setExploded(false); scene.current?.cableView() }}>Кабельний канал</button>{intro && <>{(['board', 'm2', 'hdd', 'sata'] as const).map(id => <button key={id} disabled={!ready || fallback} aria-pressed={inspection === id} onClick={() => { overview(); setInspection(id); scene.current?.inspect(id) }}>{id === 'board' ? 'Материнська плата' : id === 'm2' ? 'M.2 NVMe' : id === 'hdd' ? 'HDD 3.5″' : 'SSD 2.5″'}</button>)}</>}</div>
        {cableStage && <div className="atx-cable-tools" role="group" aria-label="Фіксація джгутів">{ATX_BUNDLES.map(bundle => <button key={bundle.id} data-cable={bundle.id} aria-pressed={state.secured.includes(bundle.id)} disabled={state.secured.includes(bundle.id)} onClick={() => secure(bundle.id)}>{state.secured.includes(bundle.id) ? '✓ ' : ''}{bundle.label}</button>)}</div>}
        <div className="atx-caption"><b>{inspectionInfo[0]}</b><span>{inspectionInfo[1]}</span><small>Обертай мишею або пальцем · масштабуй колесом чи жестом</small></div>
      </section>
    </main>
    <footer className="atx-footer">Навчальна симуляція · справжній ПК збирай лише з дорослим фахівцем</footer>
    {brief && <BriefDialog variants={DEFAULT_KIT} started={false} onClose={() => setBrief(false)}/>}
    {kit && <div className="modal-backdrop" onClick={() => setKit(false)}><section className="modal" role="dialog" aria-modal="true" aria-label="Комплектація ATX" onClick={e => e.stopPropagation()}><h2>Класична вежа</h2><p>ATX 305 × 244 мм · CPU LGA · баштовий кулер 145 мм · DDR5 2 × 16 ГБ · M.2 NVMe 1 ТБ · HDD 3.5″ 2 ТБ у кошику, SATA SSD 2.5″ 1 ТБ на лонжероні · GPU 260 мм · БЖ 650 Вт.</p><p>Фіксований сумісний комплект для відпрацювання фізичної збірки. Варіанти комплектацій доступні в першому рівні.</p><button className="primary-button" onClick={() => setKit(false)}>Зрозуміло</button></section></div>}
  </div>
}

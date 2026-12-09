import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  ArrowUpRight, BookOpen, Camera, Check, ChevronLeft, ChevronRight, CreditCard, Disc3, HardDrive,
  Keyboard, Layers, Lightbulb, MemoryStick, Mic, Microchip, Mouse, RotateCcw, Star, TriangleAlert, Usb
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { COPY_PERI, DEVICES, DEVICE_GROUPS, flowOf, groupOf } from './peri-config'
import type { Device, DeviceId, DevicePart, DeviceVariant } from './peri-config'
import { PHOTOS, photoUrl } from './peri-photos'
import { buildOrder, peri, readBest, stripOrder, variantOf, questionsOf } from './peri-state'
import { PeriScene } from './peri-scene'
import { MemoryDialog, PowerDemo } from './peri-memory'
import './peri.css'

const usePeri = () => useSyncExternalStore(peri.subscribe, peri.get)
const STEP_OF = { intro: 0, strip: 0, build: 1, test: 2, done: 3 } as const
const DEVICE_ICONS: Record<DeviceId, LucideIcon> = {
  ram: MemoryStick, rom: Microchip, cache: Layers, hdd: Disc3, ssd: HardDrive,
  usb: Usb, microsd: CreditCard, mouse: Mouse, keyboard: Keyboard, webcam: Camera, mic: Mic
}

function PartList({ parts, done, current, mode, install, fallback, onPick }: {
  parts: DevicePart[]
  done: string[]
  current: string | null
  mode: 'strip' | 'build'
  install: boolean
  fallback: boolean
  onPick: (id: string) => void
}) {
  return (
    <ol className="per-parts">
      {parts.map((item, index) => {
        const isDone = done.includes(item.id)
        const isCurrent = item.id === current
        return (
          <li key={item.id} className={`${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}`}>
            <button
              type="button"
              data-part={item.id}
              disabled={!isCurrent}
              onClick={() => onPick(item.id)}
              aria-current={isCurrent ? 'step' : undefined}
            >
              <span className="per-part-index">{isDone ? <Check size={11}/> : String(index + 1).padStart(2, '0')}</span>
              <span className="per-part-copy">
                <b>{item.name}</b>
                {isDone && <small>{item.role}</small>}
                {isCurrent && <small>{fallback ? 'Натисніть цю деталь у списку' : install ? 'Поставте деталь на місце' : mode === 'strip' ? 'Натисніть на деталь у моделі або тут' : 'Поверніть деталь на місце'}</small>}
              </span>
              {isCurrent && <ChevronRight size={15} className="per-part-go"/>}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function IntroFacts({ device, variant }: { device: Device; variant: DeviceVariant }) {
  return (
    <div className="per-facts">
      <p className="per-principle"><span>{COPY_PERI.facts.principle}</span>{variant.principle}</p>
      <div className="per-fact-row">
        <span><b>{COPY_PERI.facts.use}</b>{device.use}</span>
        <span><b>{COPY_PERI.facts.parts}</b>{variant.parts.length} деталей</span>
      </div>
      {variant.distinguish && (
        <p className="per-distinguish"><span>{COPY_PERI.facts.distinguish}</span>{variant.distinguish}</p>
      )}
      {variant.metrics && (
        <div className="per-metrics" aria-label={COPY_PERI.facts.speed}>
          {variant.metrics.map(item => (
            <div className="per-metric" key={item.label}>
              <span>{item.label}</span>
              <b>{item.value}</b>
              <i aria-hidden><em style={{ width: `${Math.max(2, item.percent)}%` }}/></i>
            </div>
          ))}
        </div>
      )}
      <p className="per-tip"><Lightbulb size={13}/><span><b>{COPY_PERI.facts.tip}.</b> {variant.fact}</span></p>
    </div>
  )
}

function MemoryContext({ device }: { device: DeviceId }) {
  if (device !== 'cache' && device !== 'rom') return null
  return <div className="per-memory-context" data-memory-context={device}>
    {device === 'cache' ? <>
      <b>Ядро → L1 → L2 → L3 → RAM</b>
      <p>Кеш — усередині CPU. Якщо даних немає в одному рівні, процесор перевіряє наступний, а потім RAM на платі.</p>
      <small>Умовний розріз: кольори й сходинки пояснюють рівні. У справжньому процесорі це ділянки кристала, а не знімні плити.</small>
    </> : <>
      <b>BIOS → чіпсет → запуск процесора</b>
      <p>Жовта стрілка — читання програми запуску з BIOS. Вона зберігається і без батарейки.</p>
      <b>Батарея → CMOS / годинник</b>
      <p>Блакитні стрілки — резервне живлення часу й налаштувань. CMOS/RTC показано окремо для пояснення; зазвичай цей вузол у чіпсеті.</p>
    </>}
  </div>
}

function IntroPhoto({ device }: { device: DeviceId }) {
  const photo = PHOTOS[device]
  const srcSet = (ext: 'avif' | 'webp') =>
    `${photoUrl(device, 480, ext)} 480w, ${photoUrl(device, 960, ext)} 960w`
  return (
    <figure className="per-photo" data-photo={device}>
      <picture>
        <source type="image/avif" srcSet={srcSet('avif')} sizes="(max-width: 760px) 92vw, 300px"/>
        <source type="image/webp" srcSet={srcSet('webp')} sizes="(max-width: 760px) 92vw, 300px"/>
        <img src={photoUrl(device, 960, 'webp')} alt={photo.alt} width={960} height={600} loading="lazy" decoding="async"/>
      </picture>
      <figcaption>
        <b>{photo.title}</b>
        <span>
          <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer">{photo.author}</a>
          {' · '}
          <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">{photo.license}</a>
        </span>
      </figcaption>
    </figure>
  )
}

function FallbackPoster({ device, variant, done, current }: {
  device: Device
  variant: DeviceVariant
  done: string[]
  current: string | null
}) {
  const photo = PHOTOS[device.id]
  const srcSet = (ext: 'avif' | 'webp') =>
    `${photoUrl(device.id, 480, ext)} 480w, ${photoUrl(device.id, 960, ext)} 960w`
  return (
    <figure className="per-poster" data-poster>
      {!(device.id === 'ram' && variant.id === 'ddr5') && <picture>
        <source type="image/avif" srcSet={srcSet('avif')} sizes="(max-width: 760px) 92vw, 420px"/>
        <source type="image/webp" srcSet={srcSet('webp')} sizes="(max-width: 760px) 92vw, 420px"/>
        <img src={photoUrl(device.id, 960, 'webp')} alt={photo.alt} width={960} height={600} loading="lazy" decoding="async"/>
      </picture>}
      <figcaption>
        <span className="per-poster-badge">{COPY_PERI.fallbackBadge}</span>
        <b>{device.name} · {variant.short}</b>
        <ol className="per-poster-steps">
          {variant.parts.map((item, index) => (
            <li key={item.id} className={done.includes(item.id) ? 'done' : item.id === current ? 'current' : ''}>
              <i>{done.includes(item.id) ? <Check size={9}/> : index + 1}</i>
              <span>{item.name}</span>
            </li>
          ))}
        </ol>
        <p>{COPY_PERI.fallbackText}</p>
        {!(device.id === 'ram' && variant.id === 'ddr5') && <small className="per-poster-credit">
          <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer">{photo.author}</a>
          {' · '}
          <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">{photo.license}</a>
        </small>}
      </figcaption>
    </figure>
  )
}

export function PeriLab() {
  const s = usePeri()
  const hostRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [fallback, setFallback] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const device = DEVICES[s.device]
  const variant = variantOf(device, s.variant)
  const install = flowOf(s.device) === 'install'
  const group = groupOf(s.device)
  const groupInfo = DEVICE_GROUPS.find(item => item.id === group) ?? DEVICE_GROUPS[0]
  const started = s.phase !== 'intro'
  const step = install
    ? s.phase === 'build' ? 0 : s.phase === 'test' ? 1 : s.phase === 'done' ? 2 : 0
    : STEP_OF[s.phase]
  const steps = install ? COPY_PERI.stepsInstall : COPY_PERI.steps
  const parts = stripOrder(device, s.variant)
  const order = s.phase === 'build' || s.phase === 'test' || s.phase === 'done'
    ? buildOrder(device, s.variant)
    : parts
  const doneIds = s.phase === 'strip' ? s.strip : s.phase === 'intro' ? [] : s.build
  const current = s.phase === 'strip' ? parts[s.strip.length]?.id ?? null
    : s.phase === 'build' ? order[s.build.length]?.id ?? null
    : null
  const question = s.phase === 'test' ? questionsOf(device, s.variant)[s.answers.length] : null
  const best = s.phase === 'done' ? readBest(s.device, s.variant) : null
  const DeviceIcon = DEVICE_ICONS[s.device]
  const memory = group !== 'peripheral'
  const buildCopy = install ? COPY_PERI.install : COPY_PERI.build

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let scene: PeriScene | null = null
    try {
      scene = new PeriScene(host, peri.get().device, peri.get().variant, {
        onReady: value => { setReady(value); if (value) setFallback(false) },
        onError: () => { setFallback(true); setReady(false) }
      })
    } catch { setFallback(true) }
    return () => { scene?.dispose() }
  }, [])

  const supportsDrag = ['ram', 'hdd', 'ssd', 'usb', 'microsd'].includes(s.device)
  return (
    <div className={`per phase-${s.phase} dev-${s.device} ${started ? 'started' : 'intro'} ${fallback ? 'mode-2d' : ''} ${s.powered ? '' : 'power-off'}`}>
      <main className="per-stage" ref={hostRef}/>
      {fallback && started && <FallbackPoster device={device} variant={variant} done={doneIds} current={current}/>}

      <header className="per-header">
        <a className="brand" href="#/" aria-label={`${COPY_PERI.brand} — усі лабораторії`} title="Усі лабораторії">
          <span className="brand-mark" aria-hidden><i/><i/><i/></span>
          <span className="brand-name"><b>{COPY_PERI.brand}</b></span>
        </a>
        <div className="per-header-tools">
          <button
            type="button" className="per-memory-open" data-memory-open aria-haspopup="dialog"
            onClick={() => setMemoryOpen(true)} title={COPY_PERI.hero.memory}
          >
            <BookOpen size={12}/><span>Конспект</span>
          </button>
          <nav className="crumbs" aria-label="Навігація">
            <a className="crumbs-back" href="#/" title="Усі лабораторії" aria-label="Усі лабораторії">
              <ChevronLeft size={13} aria-hidden/><span>Лабораторії</span>
            </a>
            <span className="crumbs-sep" aria-hidden>/</span>
            <span className="per-edition crumbs-current" aria-current="page">{COPY_PERI.edition} · {device.name}</span>
          </nav>
          {started && (
            <button type="button" className="per-reset lab-reset" onClick={() => peri.home()} title="Повернутися до інтро" aria-label="Спочатку — повернутися до інтро">
              <RotateCcw size={12}/><span>{COPY_PERI.reset}</span>
            </button>
          )}
        </div>
      </header>

      {!started && !(s.device === 'ram' && s.variant === 'ddr5') && <IntroPhoto device={s.device}/>}

      {!started && (
        <section className="per-hero" aria-labelledby="per-hero-title" aria-busy={!ready}>
          <div className="eyebrow"><span/>{COPY_PERI.hero.eyebrow}</div>
          <h1 id="per-hero-title">{COPY_PERI.hero.titleFirst} <em>{COPY_PERI.hero.titleEm}</em></h1>
          <p>{fallback ? COPY_PERI.hero.lead2d : COPY_PERI.hero.lead}</p>

          <div className="per-groups" role="group" aria-label={COPY_PERI.hero.group}>
            {DEVICE_GROUPS.map(item => (
              <button
                key={item.id} type="button" data-group={item.id} aria-pressed={group === item.id}
                className={group === item.id ? 'active' : ''}
                onClick={() => peri.selectDevice(item.ids[0])}
              >
                {item.tab}
              </button>
            ))}
          </div>
          <p className="per-group-lead">{groupInfo.lead}</p>

          <div className="per-devices" role="radiogroup" aria-label={COPY_PERI.hero.picker} data-count={groupInfo.ids.length}>
            {groupInfo.ids.map(id => {
              const item = DEVICES[id]
              const Icon = DEVICE_ICONS[id]
              return (
                <button
                  key={id} type="button" role="radio" aria-checked={s.device === id} data-device={id}
                  className={s.device === id ? 'active' : ''} onClick={() => peri.selectDevice(id)}
                  title={item.name}
                >
                  <Icon size={16}/><b>{item.name}</b><small>{item.tagline}</small>
                </button>
              )
            })}
          </div>

          {device.variantLabel && (
            <div className="per-variants" role="radiogroup" aria-label={device.variantLabel}>
              {device.variants.map(item => (
                <button
                  key={item.id} type="button" role="radio" aria-checked={s.variant === item.id} data-variant={item.id}
                  className={s.variant === item.id ? 'active' : ''} onClick={() => peri.selectVariant(item.id)}
                >
                  {item.name}
                </button>
              ))}
            </div>
          )}

          <div className="per-device-lead">
            <span className="per-device-icon"><DeviceIcon size={18}/></span>
            <div>
              <b>{device.name} · {variant.short}</b>
              <small>{variant.tagline}</small>
            </div>
          </div>

          <IntroFacts device={device} variant={variant}/>

          {fallback && <p className="per-fallback" role="status">{COPY_PERI.fallback}</p>}

          <button className="start-button" data-start type="button" onClick={() => peri.start()} disabled={!ready && !fallback}>
            <span>{fallback ? COPY_PERI.fallbackStart : install ? COPY_PERI.hero.startInstall : COPY_PERI.hero.start}</span><ArrowUpRight size={18}/>
          </button>
          <button className="per-memory-link" type="button" data-memory-open aria-haspopup="dialog" onClick={() => setMemoryOpen(true)}>
            <BookOpen size={14}/>{COPY_PERI.hero.memory}<span>· самоперевірка</span>
          </button>
          {!ready && !fallback && <p className="scene-status" role="status"><i/>Готуємо 3D-сцену…</p>}
          {!fallback && <p className="per-hero-note">{COPY_PERI.hero.note}</p>}
        </section>
      )}

      {started && (
        <aside className="per-rail" aria-label="Етапи лабораторії">
          <h1 className="per-sr-only">{device.name}: {install ? 'встановіть і перевірте пристрій' : 'розберіть, зберіть і перевірте пристрій'}</h1>
          <ol className="per-steps">
            {steps.map((label, index) => (
              <li key={label} className={`${step === index ? 'active' : ''} ${step > index ? 'done' : ''}`} aria-current={step === index ? 'step' : undefined}>
                <i>{step > index ? <Check size={10}/> : String(index + 1).padStart(2, '0')}</i>{label}
              </li>
            ))}
          </ol>

          {(s.phase === 'strip' || s.phase === 'build') && (
            <div className="per-card" data-phase={s.phase} data-device={s.device} data-variant={s.variant}>
              <div className="per-card-head">
                <span className="per-chip">{s.phase === 'strip' ? 'Розбір' : install ? 'Встановлення' : 'Збирання'}</span>
                <span className="per-count">
                  {s.phase === 'strip' ? COPY_PERI.strip.progress(s.strip.length, parts.length) : buildCopy.progress(s.build.length, parts.length)}
                </span>
              </div>
              <h2>{s.phase === 'strip' ? COPY_PERI.strip.title : buildCopy.title}</h2>
              <p>{supportsDrag && !fallback ? 'Перетягніть деталь до контуру її місця. Сумістіть ключ: R або кнопка повертає деталь. Список нижче — альтернатива для клавіатури.' : s.phase === 'strip' ? (fallback ? COPY_PERI.strip.text2d : COPY_PERI.strip.text) : (fallback ? buildCopy.text2d : buildCopy.text)}</p>
              {current && (
                <p className="per-target">
                  <span>{s.phase === 'strip' ? COPY_PERI.strip.target : buildCopy.target}</span>
                  <b>{parts.find(item => item.id === current)?.name}</b>
                </p>
              )}
              <div
                className="per-progress" role="progressbar" aria-label={s.phase === 'strip' ? 'Розібрано' : 'Зібрано'}
                aria-valuemin={0} aria-valuemax={parts.length} aria-valuenow={doneIds.length}
              ><i style={{ width: `${doneIds.length / parts.length * 100}%` }}/></div>
              <PartList
                parts={order} done={doneIds} current={current} mode={s.phase} install={install} fallback={fallback}
                onPick={id => peri.pick(id)}
              />
              <MemoryContext device={s.device}/>
              <p className="per-model-hint">
                <Mouse size={12}/> {fallback ? 'Деталі вибираються у списку — 3D вимкнено.' : supportsDrag ? 'Миша або палець — перетягування. Tab і Enter — кнопки.' : 'Те саме можна зробити кліком по 3D-моделі.'}
              </p>
            </div>
          )}

          {s.phase === 'test' && question && (
            <div className="per-card per-test" data-phase="test" data-device={s.device} data-variant={s.variant}>
              <div className="per-card-head">
                <span className="per-chip">Перевірка</span>
                <span className="per-count">{COPY_PERI.test.question(s.answers.length, questionsOf(device, s.variant).length)}</span>
              </div>
              <h2>{COPY_PERI.test.title}</h2>
              <p className="per-test-line"><span className="per-live"/>{variant.testLine}</p>
              {memory && (
                <PowerDemo
                  volatile={Boolean(variant.volatile)}
                  powered={s.powered}
                  onToggle={() => peri.setPower(!s.powered)}
                />
              )}
              <div
                className="per-progress" role="progressbar" aria-label="Відповіді"
                aria-valuemin={0} aria-valuemax={questionsOf(device, s.variant).length} aria-valuenow={s.answers.length}
              ><i style={{ width: `${s.answers.length / questionsOf(device, s.variant).length * 100}%` }}/></div>
              <div className="per-question">
                <p>{question.text}</p>
                <div className="per-answers" role="group" aria-label={question.text}>
                  {question.options.map((option, index) => (
                    <button key={option} type="button" data-answer={index} onClick={() => peri.answer(index)}>
                      <span>{String.fromCharCode(65 + index)}</span>{option}
                    </button>
                  ))}
                </div>
              </div>
              <p className="per-model-hint"><TriangleAlert size={12}/> Помилка віднімає бали, але відповідь можна змінити.</p>
            </div>
          )}

          {s.phase === 'done' && (
            <div className="per-card per-done" data-done>
              <div className="eyebrow"><span/>{COPY_PERI.done.eyebrow}</div>
              <h2>{device.name} · {variant.short}</h2>
              <p>{variant.fact}</p>
              <div className="per-result">
                <span className="per-stars" role="img" aria-label={`${s.stars} із 3 зірок`}>{[0, 1, 2].map(i => <Star key={i} size={16} aria-hidden className={i < s.stars ? 'on' : ''}/>)}</span>
                <b>{s.score}</b><small>{COPY_PERI.done.score}</small>
              </div>
              <div className="per-result-meta">
                <span>{install ? COPY_PERI.done.metaInstall : COPY_PERI.done.meta}</span>
                <span>{(s.slips + s.answers.length) > 0 ? `${s.slips} помилок` : 'Без помилок'}</span>
              </div>
              {best && <p className="per-best">{COPY_PERI.done.best(best.score)}</p>}
              <div className="per-done-actions">
                <button className="per-action" type="button" onClick={() => peri.restart()}>
                  <RotateCcw size={15}/>{COPY_PERI.done.again}
                </button>
                <button className="per-link-button" type="button" data-switch onClick={() => peri.home()}>{COPY_PERI.done.switch}</button>
                <a className="per-link-button" href="#/">{COPY_PERI.done.hub}</a>
              </div>
            </div>
          )}

          {s.notice && s.phase !== 'done' && (
            <p className={`per-notice ${s.notice.kind}`} role="status" aria-live="polite">
              {fallback && s.notice.text === COPY_PERI.strip.text ? COPY_PERI.strip.text2d : s.notice.text}
            </p>
          )}
        </aside>
      )}

      {memoryOpen && <MemoryDialog onClose={() => setMemoryOpen(false)}/>}

      <footer className="per-footer">
        <span>{COPY_PERI.footer.left}</span>
        <span>{COPY_PERI.footer.right}</span>
      </footer>
    </div>
  )
}

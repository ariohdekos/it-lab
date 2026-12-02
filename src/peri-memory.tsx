import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Check, Power, PowerOff, RotateCcw, Star, Table2, TriangleAlert, X } from 'lucide-react'
import { COPY_PERI } from './peri-config'

/* Lesson table, short brief and a mini self-check. Kept in a separate module so
 * the 3D lab bundle can lazy-render it only when a pupil opens the dialog. */

type MemoryTab = 'table' | 'brief'

const ROWS: Array<[string, string, string, string, string, string]> = [
  ['RAM DDR4', '2666–3200 MT/s', 'енергозалежна', '8–32 ГБ', 'робочі дані під час роботи', 'ПК, ноутбуки'],
  ['RAM DDR5', '4800–6400 MT/s', 'енергозалежна', '16–64 ГБ', 'те саме, але швидше', 'нові ПК і ноутбуки'],
  ['ROM / BIOS', 'повільніша за RAM', 'енергонезалежна', '16–32 МБ', 'програма запуску комп’ютера', 'материнська плата'],
  ['Кеш L1–L3', '≈1–15 нс', 'енергозалежна', 'КБ – десятки МБ', 'прискорює доступ до даних', 'процесор'],
  ['HDD', '80–160 МБ/с', 'енергонезалежна', '500 ГБ – 8 ТБ', 'архіви та великі файли', 'ПК, сервери, NAS'],
  ['SSD 2,5″ SATA', 'до ≈550 МБ/с', 'енергонезалежна', '250 ГБ – 4 ТБ', 'система й програми', 'ПК, ноутбуки'],
  ['SSD M.2 NVMe', '3–7 ГБ/с', 'енергонезалежна', '250 ГБ – 4 ТБ', 'швидка система, ігри, відео', 'ПК, ноутбуки, консолі'],
  ['USB-флешка', '100–400 МБ/с', 'енергонезалежна', '16–256 ГБ', 'перенесення файлів', 'кишенькові носії'],
  ['microSD', '30–170 МБ/с', 'енергонезалежна', '16–512 ГБ', 'фото, відео, музика', 'телефони, камери, дрони']
]

const EXTERNAL_ROWS: Array<[string, string, string, string, string, string]> = [
  ['HDD 3,5″', 'SATA III', '80–160 / 80–160 МБ/с', '3,5″ корпус із пластинами', 'енергонезалежна', 'архіви, NAS, резервні копії'],
  ['SSD 2,5″ SATA', 'SATA III', 'до 550 / до 520 МБ/с', '2,5″ корпус, плата з NAND', 'енергонезалежна', 'система й програми в ПК'],
  ['SSD M.2 NVMe 2280', 'PCIe 4.0 ×4 · NVMe', '3–7 / 2–5 ГБ/с', '22 × 80 мм, ключ M', 'енергонезалежна', 'швидка система, ігри, відео'],
  ['SSD M.2 NVMe 2242', 'PCIe 4.0 ×4 · NVMe', '2–5 / 1,5–4 ГБ/с', '22 × 42 мм, ключ M', 'енергонезалежна', 'компактні ноутбуки, консолі'],
  ['USB-флешка 3.0', 'USB 3.0', '100–400 / 40–200 МБ/с', 'корпус-брелок із NAND', 'енергонезалежна', 'перенесення файлів між ПК'],
  ['microSD (UHS-I)', 'UHS-I · SD-адаптер', '30–170 / 10–90 МБ/с', '15 × 11 × 1 мм', 'енергонезалежна', 'телефони, камери, дрони']
]

const THESES: Array<{ title: string; why: string }> = [
  {
    title: 'Пам’ять зберігає дані та команди.',
    why: 'Процесор має звідки брати інструкції й куди записувати результат. Без пам’яті програма не працює.'
  },
  {
    title: 'Внутрішня пам’ять — RAM, ROM і кеш — працює поруч із процесором.',
    why: 'Вона дуже швидка, бо розташована на материнській платі або в самому процесорі.'
  },
  {
    title: 'RAM і кеш енергозалежні, а ROM/BIOS — ні.',
    why: 'RAM і кеш живляться електрикою, тому після вимкнення їхні дані зникають. BIOS записаний у флеш-пам’ять і залишається на місці.'
  },
  {
    title: 'Зовнішня пам’ять зберігає дані без живлення.',
    why: 'HDD записує намагнічені ділянки на пластинах, а SSD, USB і microSD — заряди в комірках NAND. Тому файли не зникають після вимкнення.'
  },
  {
    title: 'Швидкість і об’єм — це компроміс.',
    why: 'Найшвидший кеш — найменший, а місткий HDD — найповільніший. Що ближче пам’ять до процесора, то вона дорожча, тому її роблять невеликою.'
  }
]

const QUIZ: Array<{ text: string; options: string[]; answer: number; explain: string }> = [
  {
    text: 'Яка пам’ять зберігає дані після вимкнення живлення?',
    options: ['RAM', 'Кеш процесора', 'SSD'],
    answer: 2,
    explain: 'SSD — енергонезалежна флеш-пам’ять. RAM і кеш живляться електрикою, тому без напруги очищуються.'
  },
  {
    text: 'Що працює найшвидше?',
    options: ['Кеш L1', 'RAM', 'HDD'],
    answer: 0,
    explain: 'L1 розташований у ядрі процесора й відповідає за наносекунди. HDD має рухомі головки, тому найповільніший.'
  },
  {
    text: 'Де зберігається програма запуску BIOS/UEFI?',
    options: ['В енергонезалежній флеш-пам’яті', 'У RAM', 'У кеші L3'],
    answer: 0,
    explain: 'BIOS записаний у флеш-чіп на материнській платі. Він має бути доступним одразу після ввімкнення.'
  }
]

const BEST_KEY = 'peri-memory-best-v1'
const scoreFor = (slips: number) => Math.max(40, 100 - slips * 5)
const starsFor = (slips: number) => slips === 0 ? 3 : slips <= 2 ? 2 : 1

function readBest(): number | null {
  try {
    const value = Number(localStorage.getItem(BEST_KEY))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch { return null }
}

export function PowerDemo({ volatile, powered, onToggle }: {
  volatile: boolean
  powered: boolean
  onToggle: () => void
}) {
  const state = powered ? 'on' : volatile ? 'gone' : 'safe'
  return (
    <div className={`per-power ${state}`} data-power={state}>
      <span className="per-power-icon" aria-hidden>{powered ? <Power size={14}/> : <PowerOff size={14}/>}</span>
      <div className="per-power-copy">
        <b>{COPY_PERI.power.title}</b>
        <small>{powered ? COPY_PERI.power.live : volatile ? COPY_PERI.power.gone : COPY_PERI.power.safe}</small>
      </div>
      <button type="button" data-power-toggle aria-pressed={!powered} onClick={onToggle}>
        {powered ? COPY_PERI.power.off : COPY_PERI.power.on}
      </button>
    </div>
  )
}

function MiniQuiz() {
  const [answers, setAnswers] = useState<number[]>([])
  const [slips, setSlips] = useState(0)
  const [notice, setNotice] = useState<{ text: string; kind: 'error' | 'success' } | null>(null)
  const [best, setBest] = useState<number | null>(() => readBest())
  const done = answers.length === QUIZ.length
  const question = done ? null : QUIZ[answers.length]
  const score = useMemo(() => scoreFor(slips), [slips])
  const stars = starsFor(slips)

  useEffect(() => {
    if (!done) return
    try {
      const previous = readBest() ?? 0
      if (score > previous) {
        localStorage.setItem(BEST_KEY, String(score))
        setBest(score)
      } else {
        setBest(previous || null)
      }
    } catch { /* private mode */ }
  }, [done, score])

  const answer = (option: number) => {
    if (!question) return
    if (option !== question.answer) {
      setSlips(value => value + 1)
      setNotice({ text: `${COPY_PERI.test.wrong} ${question.explain}`, kind: 'error' })
      return
    }
    setAnswers(value => [...value, option])
    setNotice({ text: `${COPY_PERI.test.correct} ${question.explain}`, kind: 'success' })
  }

  const reset = () => {
    setAnswers([])
    setSlips(0)
    setNotice(null)
  }

  return (
    <section className="memory-quiz" aria-labelledby="memory-quiz-title" data-memory-quiz>
      <header className="memory-quiz-head">
        <div>
          <div className="eyebrow"><span/>Самоперевірка</div>
          <h3 id="memory-quiz-title">Три запитання після таблиці</h3>
        </div>
        <span className="per-count">{done ? 'Готово' : `${answers.length + 1} з ${QUIZ.length}`}</span>
      </header>

      {!done && question && (
        <>
          <div
            className="per-progress" role="progressbar" aria-label="Відповіді"
            aria-valuemin={0} aria-valuemax={QUIZ.length} aria-valuenow={answers.length}
          ><i style={{ width: `${answers.length / QUIZ.length * 100}%` }}/></div>
          <div className="per-question">
            <p>{question.text}</p>
            <div className="per-answers" role="group" aria-label={question.text}>
              {question.options.map((option, index) => (
                <button key={option} type="button" data-memory-answer={index} onClick={() => answer(index)}>
                  <span>{String.fromCharCode(65 + index)}</span>{option}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {done && (
        <div className="memory-quiz-result" data-memory-done>
          <div className="per-result">
            <span className="per-stars" role="img" aria-label={`${stars} із 3 зірок`}>
              {[0, 1, 2].map(index => <Star key={index} size={18} aria-hidden className={index < stars ? 'on' : ''}/>)}
            </span>
            <b>{score}</b><small>{COPY_PERI.done.score}</small>
          </div>
          <div className="per-result-meta">
            <span>Відповідей: {QUIZ.length}</span>
            <span>{slips === 0 ? 'Без помилок' : `${slips} помилок`}</span>
          </div>
          {best !== null && <p className="per-best">Найкращий результат: {best} балів</p>}
          <button className="per-action" type="button" data-memory-reset onClick={reset}>
            <RotateCcw size={15}/>Пройти ще раз
          </button>
        </div>
      )}

      {notice && !done && (
        <p className={`per-notice ${notice.kind}`} role="status" aria-live="polite" data-memory-notice>{notice.text}</p>
      )}
      {notice && done && <p className="per-best" data-memory-note>{notice.text}</p>}
    </section>
  )
}

function TableView() {
  return (
    <div className="memory-view" data-memory-panel="table">
      <div className="memory-table-wrap" role="region" aria-label="Порівняльна таблиця типів пам’яті" tabIndex={0}>
        <table className="memory-table">
          <caption className="per-sr-only">Швидкість, енергозалежність, об’єм, призначення та приклади різних типів пам’яті</caption>
          <thead>
            <tr>
              <th scope="col">Тип пам’яті</th>
              <th scope="col">Швидкість</th>
              <th scope="col">Енергозалежність</th>
              <th scope="col">Об’єм</th>
              <th scope="col">Призначення</th>
              <th scope="col">Приклади</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(row => (
              <tr key={row[0]}>
                <th scope="row">{row[0]}</th>
                {row.slice(1).map((cell, index) => (
                  <td key={index} className={index === 1 ? (cell.startsWith('енергонезалежна') ? 'volatile-no' : 'volatile-yes') : undefined}>
                    {index === 1 && (cell.startsWith('енергонезалежна') ? <Check size={11} aria-hidden/> : <TriangleAlert size={11} aria-hidden/>)}
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="memory-note">Швидкості орієнтовні: вони залежать від моделі, інтерфейсу та кількості каналів. 1 ГБ = 1024 МБ.</p>

      <h3 className="memory-subtitle" id="memory-external-title">Зовнішні накопичувачі: інтерфейс і формфактор</h3>
      <div className="memory-table-wrap" role="region" aria-labelledby="memory-external-title" tabIndex={0}>
        <table className="memory-table">
          <caption className="per-sr-only">Інтерфейс, швидкість читання й запису, формфактор, енергозалежність і типове застосування зовнішніх накопичувачів</caption>
          <thead>
            <tr>
              <th scope="col">Носій</th>
              <th scope="col">Інтерфейс</th>
              <th scope="col">Читання / запис</th>
              <th scope="col">Формфактор</th>
              <th scope="col">Енергозалежність</th>
              <th scope="col">Типове застосування</th>
            </tr>
          </thead>
          <tbody>
            {EXTERNAL_ROWS.map(row => (
              <tr key={row[0]}>
                <th scope="row">{row[0]}</th>
                <td>{row[1]}</td>
                <td>{row[2]}</td>
                <td>{row[3]}</td>
                <td className="volatile-no"><Check size={11} aria-hidden/>{row[4]}</td>
                <td>{row[5]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="memory-note">Усі зовнішні носії енергонезалежні: дані залишаються після вимкнення. M.2 2242 коротший за 2280, тому підходить для компактних пристроїв.</p>
      <MiniQuiz/>
    </div>
  )
}

function BriefView() {
  return (
    <div className="memory-view" data-memory-panel="brief">
      <p className="memory-lead">
        П’ять тез для пояснення на уроці. Після кожної — коротке «чому», яке можна проказати вголос
        або записати в зошит.
      </p>
      <ol className="memory-brief">
        {THESES.map((item, index) => (
          <li key={item.title}>
            <span className="memory-brief-index">{String(index + 1).padStart(2, '0')}</span>
            <div>
              <b>{item.title}</b>
              <p><em>Чому:</em> {item.why}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="memory-note">
        Для порівняння відкрийте вкладку «Таблиця»: там швидкість, енергозалежність, об’єм,
        призначення та приклади для кожного типу, а також інтерфейс і формфактор зовнішніх носіїв.
      </p>
    </div>
  )
}

export function MemoryDialog({ initialTab = 'table', onClose }: { initialTab?: MemoryTab; onClose: () => void }) {
  const [tab, setTab] = useState<MemoryTab>(initialTab)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop per-modal" onClick={onClose}>
      <section
        className="modal memory-modal" role="dialog" aria-modal="true" aria-labelledby="memory-title"
        data-memory-dialog onClick={event => event.stopPropagation()}
      >
        <button ref={closeRef} className="modal-close icon-button" type="button" data-memory-close onClick={onClose} aria-label="Закрити">
          <X size={16}/>
        </button>
        <div className="eyebrow"><span/>Тема уроку · пам’ять</div>
        <h2 id="memory-title">Таблиця й конспект</h2>
        <p className="memory-lead">
          Порівняйте внутрішню та зовнішню пам’ять за швидкістю, енергозалежністю, об’ємом і
          призначенням, а зовнішні накопичувачі — ще й за інтерфейсом і формфактором. Нижче —
          короткий конспект і самоперевірка.
        </p>

        <div className="memory-tabs" role="group" aria-label="Розділи конспекту">
          <button
            type="button" data-memory-tab="table" aria-pressed={tab === 'table'}
            className={tab === 'table' ? 'active' : ''} onClick={() => setTab('table')}
          >
            <Table2 size={14}/>Порівняльна таблиця
          </button>
          <button
            type="button" data-memory-tab="brief" aria-pressed={tab === 'brief'}
            className={tab === 'brief' ? 'active' : ''} onClick={() => setTab('brief')}
          >
            <BookOpen size={14}/>Конспект уроку
          </button>
        </div>

        {tab === 'table' ? <TableView/> : <BriefView/>}
      </section>
    </div>
  )
}

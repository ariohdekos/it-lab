import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Check, ClipboardList, TriangleAlert, Wallet, X } from 'lucide-react'
import { BRIEFS, CATALOG, SLOTS, briefById, briefKit, budgetOf, evaluate, money } from './brief'
import type { BriefId, BriefSlot, BudgetId, Check as BriefCheck, Picks } from './brief'
import { kitName, sameKit } from './config'
import type { Kit } from './config'
import { lab } from './state'

const GROUP_TITLES: [BriefCheck['group'], string][] = [
  ['fit', 'Сумісність'], ['need', 'Потреба'], ['budget', 'Бюджет']
]

type Props = { variants: Kit; started: boolean; onClose: () => void }

export function BriefDialog({ variants, started, onClose }: Props) {
  const [briefId, setBriefId] = useState<BriefId>('study')
  const [budgetId, setBudgetId] = useState<BudgetId>('standard')
  const [picks, setPicks] = useState<Picks>({})
  const [checked, setChecked] = useState(false)
  const [applyMessage, setApplyMessage] = useState<string | null>(null)
  const verdictRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (checked) verdictRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [checked])

  const brief = useMemo(() => briefById(briefId), [briefId])
  const budget = budgetOf(brief, budgetId)
  const result = evaluate(picks, brief, budget)
  const percent = result.limit ? Math.min(100, (result.total / result.limit) * 100) : 0
  const over = result.total > result.limit
  const groups = GROUP_TITLES.map(([id, title]) => ({
    id, title, checks: result.checks.filter(check => check.group === id)
  })).filter(group => group.checks.length > 0)

  const chooseBrief = (id: BriefId) => {
    if (id === briefId) return
    setBriefId(id)
    setBudgetId('standard')
    setChecked(false)
    setApplyMessage(null)
  }
  const chooseBudget = (id: BudgetId) => {
    if (id === budgetId) return
    setBudgetId(id)
    setChecked(false)
    setApplyMessage(null)
  }
  const choose = (slot: BriefSlot, id: string) => {
    setPicks(prev => ({ ...prev, [slot]: prev[slot] === id ? undefined : id }))
    setChecked(false)
    setApplyMessage(null)
  }
  const verify = () => {
    setChecked(true)
    setApplyMessage(null)
    if (result.ok) lab.briefSolved(brief.title, brief.id)
  }
  const apply = () => {
    const kit = briefKit(picks, variants.mouse)
    if (sameKit(kit, lab.get().variants)) {
      setApplyMessage('Ця комплектація вже застосована в лабораторії.')
      return
    }
    setApplyMessage(lab.kit(kit)
      ? `Готово: ${kitName(kit)}. Моделі на сцені оновлено.`
      : 'Спершу звільни корпус — комплектацію змінюють до встановлення деталей.')
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal brief-modal" role="dialog" aria-modal="true" aria-label="Бриф: підбір під потребу"
        onClick={event => event.stopPropagation()}
      >
        <button className="modal-close icon-button" onClick={onClose} aria-label="Закрити"><X size={16}/></button>
        <div className="eyebrow"><span/>БРИФ · РЕАЛЬНА ПОТРЕБА</div>
        <h2>Підбери комплект під потребу</h2>
        <p className="brief-lead">
          Прочитай історію, обери бюджет і збери ПК із каталогу. Лабораторія перевірить сумісність,
          відповідність потребі та витрати — і пояснить кожну помилку.
        </p>

        <div className="brief-briefs" role="radiogroup" aria-label="Обери потребу">
          {BRIEFS.map(item => (
            <button
              key={item.id} role="radio" aria-checked={briefId === item.id} data-brief={item.id}
              className={briefId === item.id ? 'active' : ''} onClick={() => chooseBrief(item.id)}
            >
              <span className="brief-tag">{item.tag}</span>
              <b>{item.title}</b>
              <small>{item.story}</small>
            </button>
          ))}
        </div>

        <div className="brief-budget">
          <span className="brief-label"><Wallet size={13}/>Бюджет</span>
          <div className="brief-budgets" role="radiogroup" aria-label="Бюджет">
            {brief.budgets.map(item => (
              <button
                key={item.id} role="radio" aria-checked={budgetId === item.id} data-budget={item.id}
                className={budgetId === item.id ? 'active' : ''} onClick={() => chooseBudget(item.id)}
              >
                <b>{item.name}</b><span>{money(item.limit)}</span><small>{item.note}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="brief-body">
          <div className="brief-main">
            <section className="brief-need">
              <h3>Що потрібно</h3>
              <ul>
                {brief.needs.map(item => <li key={item.label}>{item.label}</li>)}
              </ul>
            </section>

            <div className="brief-slots">
              {SLOTS.map(slot => (
                <section className="brief-slot" data-slot={slot.id} key={slot.id}>
                  <header><b>{slot.label}</b><span>{slot.hint}</span></header>
                  <div role="radiogroup" aria-label={slot.label}>
                    {(CATALOG[slot.id] as readonly { id: string; name: string; price: number; specs: [string, string][] }[]).map(option => {
                      const active = picks[slot.id] === option.id
                      return (
                        <button
                          key={option.id} type="button" role="radio" aria-checked={active} data-option={option.id}
                          className={active ? 'active' : ''} onClick={() => choose(slot.id, option.id)}
                        >
                          <span className="brief-radio"/>
                          <span className="brief-option-body">
                            <span className="brief-option-head"><b>{option.name}</b><em>{money(option.price)}</em></span>
                            <span className="brief-option-specs">
                              {option.specs.slice(0, 3).map(([name, value]) => <span key={name}>{name}: <i>{value}</i></span>)}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>

          <aside className="brief-aside">
            <div className={`brief-total ${over ? 'over' : ''}`}>
              <div><span>Разом</span><b>{money(result.total)}</b></div>
              <small>із {money(result.limit)} · обрано {result.picked}/8</small>
              <div className="brief-bar"><i style={{ width: `${percent}%` }}/></div>
            </div>

            {checked && (
              <div ref={verdictRef} className={`brief-verdict ${result.ok ? 'ok' : 'fail'}`} role="status">
                <b>{result.ok ? 'Комплект готовий' : 'Комплект ще не готовий'}</b>
                <p>
                  {result.ok
                    ? `Потреба «${brief.title}» закрита, бюджет ${money(budget.limit)} дотримано.` + (started ? ' Бонус +150 балів.' : ' Тепер можна взяти комплект у лабораторію.')
                    : `Виправ ${result.failed.length} ${result.failed.length === 1 ? 'пункт' : result.failed.length < 5 ? 'пункти' : 'пунктів'} і перевір знову. Пояснення — нижче.`}
                </p>
                {result.ok && (
                  <div className="brief-verdict-actions">
                    <button className="primary-button" onClick={apply}><ClipboardList size={13}/>Взяти в лабораторію</button>
                  </div>
                )}
                {applyMessage && <p className="brief-apply-note">{applyMessage}</p>}
              </div>
            )}

            <div className="brief-checks">
              <div className="brief-checks-head">
                <span>Перевірка</span>
                <small>{result.checks.filter(check => check.ok).length}/{result.checks.length}</small>
              </div>
              {groups.map(group => (
                <section key={group.id} className="brief-check-group">
                  <h4>{group.title}</h4>
                  {group.checks.map(check => (
                    <div key={check.id} className={`brief-check ${check.ok ? 'ok' : 'fail'}`}>
                      <span className="brief-check-mark">{check.ok ? <Check size={11}/> : <TriangleAlert size={11}/>}</span>
                      <div>
                        <b>{check.label}</b>
                        {!check.ok && <p>{check.detail}</p>}
                      </div>
                    </div>
                  ))}
                </section>
              ))}
            </div>

            <div className="brief-legend">
              <span><b>Ціна</b> — навчальна, 2026 рік</span>
              <span><b>Рівень графіки</b> — 2: легкий монтаж, 3: ігри 60 FPS</span>
            </div>
          </aside>
        </div>

        <div className="modal-actions brief-actions">
          <button className="soft-button" onClick={onClose}>Закрити</button>
          <button className="primary-button brief-verify" onClick={verify} disabled={!result.complete}>
            Перевірити комплект<ArrowUpRight size={14}/>
          </button>
        </div>
        <p className="help-note">
          Комплект не встановлюється автоматично: сцена бере лише корпус, кулер і формат відеокарти.
          Решта деталей — для аналізу потреб, сумісності й бюджету.
        </p>
      </section>
    </div>
  )
}

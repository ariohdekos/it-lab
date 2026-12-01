import { ArrowUpRight, Cpu, Keyboard, Printer } from 'lucide-react'
import { BRAND } from './config'

const LABS = [
  {
    id: 'pc', number: '01', title: 'Архітектура ПК', icon: Cpu, status: 'Готово', tone: 'ready',
    text: 'Збери комп’ютер із восьми деталей, проклади зв’язки, увімкни живлення й добери комплект під потребу та бюджет.',
    tags: ['8 деталей', '3 складності', 'Бриф']
  },
  {
    id: 'printer', number: '02', title: '3D-принтер', icon: Printer, status: 'Готово', tone: 'ready',
    text: 'Шість технологій друку: від нитки й смоли до порошку й металу. Обери принтер, підготуй його та надрукуй модель шар за шаром.',
    tags: ['FDM · SLA · SLS', 'SLM · MJ · BJ', '6 сцен']
  },
  {
    id: 'peripherals', number: '03', title: 'Периферія та накопичувачі', icon: Keyboard, status: 'Нове', tone: 'new',
    text: 'Шість пристроїв поруч із комп’ютером: миша, клавіатура, веб-камера, мікрофон, HDD і SSD. Розбери кожен у 3D і збери назад.',
    tags: ['Миша · Клавіатура', 'Камера · Мікрофон', 'HDD · SSD']
  }
]

export function Hub() {
  return (
    <div className="hub">
      <header className="hub-header">
        <div className="brand" aria-label={BRAND.name}>
          <span className="brand-mark" aria-hidden><i/><i/><i/></span>
          <span className="brand-name"><b>{BRAND.name}</b></span>
        </div>
        <span className="hub-note">8 клас · інформатика</span>
      </header>

      <main className="hub-main">
        <section className="hub-intro">
          <div className="eyebrow"><span/>ІТ-лабораторія</div>
          <h1>Обери <em>лабораторію</em></h1>
          <p>Інтерактивні 3D-моделі до уроків інформатики: збирай пристрої, розбирайся в будові та друкуй перші моделі прямо в браузері.</p>
        </section>

        <nav className="hub-grid" aria-label="Лабораторії">
          {LABS.map(lab => (
            <a className="hub-card" key={lab.id} href={`#/${lab.id}`}>
              <div className="hub-card-top">
                <span className="hub-number">{lab.number}</span>
                <span className={`hub-status ${lab.tone}`}>{lab.status}</span>
              </div>
              <span className="hub-icon"><lab.icon size={22}/></span>
              <h2>{lab.title}</h2>
              <p>{lab.text}</p>
              <ul className="hub-tags">
                {lab.tags.map(tag => <li key={tag}>{tag}</li>)}
              </ul>
              <span className="hub-open">Відкрити лабораторію <ArrowUpRight size={16}/></span>
            </a>
          ))}
        </nav>
      </main>

      <footer className="hub-footer">
        <span>Навчальний проєкт · інформатика 8 клас</span>
        <span>3D-симуляції працюють повністю у браузері</span>
      </footer>
    </div>
  )
}
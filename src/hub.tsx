import { ArrowRight, ArrowUpRight, Cpu, MemoryStick, Printer } from 'lucide-react'
import { BRAND } from './config'

const LABS = [
  {
    id: 'pc', number: '01', title: 'Архітектура ПК', icon: Cpu, status: 'Почни тут', tone: 'start',
    text: 'Збери комп’ютер із восьми деталей, проклади зв’язки, увімкни живлення й добери комплект під потребу та бюджет.',
    tags: ['8 деталей', '3 складності', 'Бриф']
  },
  {
    id: 'printer', number: '02', title: '3D-принтер', icon: Printer, status: 'Далі', tone: 'ready',
    text: 'Шість технологій друку: від нитки й смоли до порошку й металу. Обери принтер, підготуй його та надрукуй модель шар за шаром.',
    tags: ['FDM · SLA · SLS', 'SLM · MJ · BJ', '6 сцен']
  },
  {
    id: 'peripherals', number: '03', title: 'Зовнішня і внутрішня пам’ять', icon: MemoryStick, status: 'Нове', tone: 'new',
    text: 'Внутрішня пам’ять (RAM, ROM/BIOS, кеш) і зовнішня (HDD, SSD, USB, microSD): встанови модулі, розбери накопичувачі, порівняй швидкість і енергозалежність.',
    tags: ['RAM · ROM · Кеш', 'HDD · SSD · USB', 'microSD · тест']
  },
  {
    id: 'paper-printer', number: '04', title: 'Принтер', icon: Printer, status: 'Нове', tone: 'new',
    text: 'Голки, чорнило чи тонер? Досліди три механізми друку, обери сумісний папір, підготуй принтер і отримай готовий відбиток.',
    tags: ['Матричний', 'Струменевий', 'Лазерний / LED']
  },
  {
    id: 'plotter', number: '05', title: 'Плоттер', icon: Printer, status: 'Нове', tone: 'new',
    text: 'Від рулону до креслення: заправ широкоформатний плоттер, надрукуй план майстерні у форматі A2 або A1 та обріж відбиток.',
    tags: ['Рулон 610 мм', 'A2 · A1', 'Друк і обрізання']
  }
]

export function Hub() {
  return (
    <div className="hub">
      <header className="hub-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden><i/><i/><i/></span>
          <span className="brand-name"><b>{BRAND.name}</b></span>
        </div>
        <span className="hub-note">7–8 клас · інформатика</span>
      </header>

      <main className="hub-main">
        <section className="hub-intro">
          <div>
            <div className="eyebrow"><span/>ІТ-лабораторія · 7–8 клас</div>
            <h1>Обери <em>лабораторію</em></h1>
          </div>
          <div className="hub-copy">
            <p>Інтерактивні 3D-моделі до уроків інформатики: збирай пристрої, розбирайся в будові та друкуй перші моделі прямо в браузері.</p>
            <p className="hub-hint"><ArrowRight size={14} aria-hidden/><span>Почни з лабораторії 01 — «Архітектура ПК». Далі — 3D-друк, пам’ять, принтери й плоттер.</span></p>
          </div>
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
        <span>Навчальний проєкт · інформатика 7–8 клас</span>
        <span>3D-симуляції працюють повністю у браузері</span>
      </footer>
    </div>
  )
}
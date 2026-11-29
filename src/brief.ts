import type { Kit } from './config'

export type BriefId = 'study' | 'game' | 'office'
export type BudgetId = 'lean' | 'standard' | 'spare'
export type BriefSlot = 'cpu' | 'board' | 'cooler' | 'ram' | 'gpu' | 'ssd' | 'psu' | 'case'
export type Picks = Partial<Record<BriefSlot, string>>
export type Socket = 'AM5' | 'LGA1700'
export type Form = 'ATX' | 'mATX' | 'ITX'
export type MemType = 'DDR5' | 'DDR4'

type Base = { id: string; name: string; price: number; specs: [string, string][] }
export type Cpu = Base & { socket: Socket; cores: number; tdp: number; igpuTier: number | null }
export type Board = Base & { socket: Socket; memory: MemType; form: Form }
export type Ram = Base & { memory: MemType; gb: number }
export type Gpu = Base & { tier: number; watts: number; length: number; integrated: boolean }
export type Ssd = Base & { gb: number; nvme: boolean }
export type Psu = Base & { watts: number }
export type Cooler = Base & { height: number; tdp: number; noise: number }
export type CaseOpt = Base & { volume: number; height: number; card: number; forms: Form[] }
export type Option = Cpu | Board | Ram | Gpu | Ssd | Psu | Cooler | CaseOpt

// Prices are realistic 2026 UAH estimates for a school lab, not a shop feed.
export const CATALOG: {
  cpu: Cpu[]; board: Board[]; cooler: Cooler[]; ram: Ram[]
  gpu: Gpu[]; ssd: Ssd[]; psu: Psu[]; case: CaseOpt[]
} = {
  cpu: [
    {
      id: 'r5-8600g', name: 'Ryzen 5 8600G', price: 8400, socket: 'AM5', cores: 6, tdp: 65, igpuTier: 2,
      specs: [['Ядра / потоки', '6 / 12'], ['Частота', '4,3–5,0 ГГц'], ['Сокет', 'AM5'], ['Споживання', '65 Вт'], ['Графіка', 'Radeon 760M (вбудована)']]
    },
    {
      id: 'r7-8700f', name: 'Ryzen 7 8700F', price: 11600, socket: 'AM5', cores: 8, tdp: 65, igpuTier: null,
      specs: [['Ядра / потоки', '8 / 16'], ['Частота', '4,1–5,0 ГГц'], ['Сокет', 'AM5'], ['Споживання', '65 Вт'], ['Графіка', 'немає — потрібна карта']]
    },
    {
      id: 'i5-14400f', name: 'Core i5-14400F', price: 9200, socket: 'LGA1700', cores: 10, tdp: 65, igpuTier: null,
      specs: [['Ядра / потоки', '10 / 16'], ['Частота', '2,5–4,7 ГГц'], ['Сокет', 'LGA1700'], ['Споживання', '65 Вт'], ['Графіка', 'немає — потрібна карта']]
    }
  ],
  board: [
    {
      id: 'b650m', name: 'B650M · AM5 · DDR5', price: 5400, socket: 'AM5', memory: 'DDR5', form: 'mATX',
      specs: [['Форм-фактор', 'mATX'], ['Сокет', 'AM5'], ['Пам’ять', 'DDR5 · 4 слоти'], ['M.2', '2 × PCIe 4.0']]
    },
    {
      id: 'b760m', name: 'B760M · LGA1700 · DDR4', price: 4500, socket: 'LGA1700', memory: 'DDR4', form: 'mATX',
      specs: [['Форм-фактор', 'mATX'], ['Сокет', 'LGA1700'], ['Пам’ять', 'DDR4 · 2 слоти'], ['M.2', '2 × PCIe 4.0']]
    },
    {
      id: 'b650i', name: 'B650I · mini-ITX', price: 7200, socket: 'AM5', memory: 'DDR5', form: 'ITX',
      specs: [['Форм-фактор', 'mini-ITX'], ['Сокет', 'AM5'], ['Пам’ять', 'DDR5 · 2 слоти'], ['M.2', '1 × PCIe 4.0']]
    },
    {
      id: 'x670e', name: 'X670E · ATX · DDR5', price: 9600, socket: 'AM5', memory: 'DDR5', form: 'ATX',
      specs: [['Форм-фактор', 'ATX'], ['Сокет', 'AM5'], ['Пам’ять', 'DDR5 · 4 слоти'], ['M.2', '4 × PCIe 5.0']]
    }
  ],
  cooler: [
    {
      id: 'tower', name: 'Баштовий · 155 мм', price: 1700, height: 155, tdp: 150, noise: 22,
      specs: [['Висота', '155 мм'], ['Тепловідвід', 'до 150 Вт'], ['Вентилятор', '120 мм'], ['Шум', '22 дБ']]
    },
    {
      id: 'low', name: 'Низький · 45 мм', price: 900, height: 45, tdp: 95, noise: 24,
      specs: [['Висота', '45 мм'], ['Тепловідвід', 'до 95 Вт'], ['Вентилятор', '92 мм'], ['Шум', '24 дБ']]
    },
    {
      id: 'box', name: 'Box-кулер · 65 мм', price: 600, height: 65, tdp: 65, noise: 32,
      specs: [['Висота', '65 мм'], ['Тепловідвід', 'до 65 Вт'], ['Вентилятор', '80 мм'], ['Шум', '32 дБ']]
    }
  ],
  ram: [
    {
      id: 'ddr5-16', name: '16 ГБ DDR5-5600', price: 2400, memory: 'DDR5', gb: 16,
      specs: [['Обсяг', '16 ГБ (2 × 8)'], ['Тип', 'DDR5'], ['Частота', '5600 МГц'], ['Профіль', 'EXPO / XMP']]
    },
    {
      id: 'ddr5-32', name: '32 ГБ DDR5-6000', price: 4100, memory: 'DDR5', gb: 32,
      specs: [['Обсяг', '32 ГБ (2 × 16)'], ['Тип', 'DDR5'], ['Частота', '6000 МГц'], ['Профіль', 'EXPO / XMP']]
    },
    {
      id: 'ddr4-16', name: '16 ГБ DDR4-3200', price: 1500, memory: 'DDR4', gb: 16,
      specs: [['Обсяг', '16 ГБ (2 × 8)'], ['Тип', 'DDR4'], ['Частота', '3200 МГц'], ['Профіль', 'XMP']]
    }
  ],
  gpu: [
    {
      id: 'gpu-none', name: 'Без окремої карти', price: 0, tier: 0, watts: 0, length: 0, integrated: true,
      specs: [['Графіка', 'вбудована в процесор'], ['Споживання', '0 Вт додатково'], ['Виходи', 'HDMI / DisplayPort плати']]
    },
    {
      id: 'rtx-3050', name: 'RTX 3050 · 6 ГБ', price: 9200, tier: 2, watts: 70, length: 200, integrated: false,
      specs: [['Пам’ять', '6 ГБ GDDR6'], ['Довжина', '200 мм'], ['Споживання', '70 Вт'], ['Рівень', 'початковий · легкі ігри']]
    },
    {
      id: 'rx-6600', name: 'Radeon RX 6600 · 8 ГБ', price: 10800, tier: 3, watts: 132, length: 220, integrated: false,
      specs: [['Пам’ять', '8 ГБ GDDR6'], ['Довжина', '220 мм'], ['Споживання', '132 Вт'], ['Рівень', 'ігри 1080p · 60 FPS']]
    },
    {
      id: 'rtx-4060', name: 'RTX 4060 · 8 ГБ', price: 14500, tier: 4, watts: 115, length: 245, integrated: false,
      specs: [['Пам’ять', '8 ГБ GDDR6'], ['Довжина', '245 мм'], ['Споживання', '115 Вт'], ['Рівень', 'ігри 1080p + відео']]
    }
  ],
  ssd: [
    {
      id: 'nvme-512', name: 'NVMe 512 ГБ · Gen4', price: 1900, gb: 512, nvme: true,
      specs: [['Обсяг', '512 ГБ'], ['Тип', 'NVMe M.2'], ['Читання', 'до 5 000 МБ/с']]
    },
    {
      id: 'nvme-1tb', name: 'NVMe 1 ТБ · Gen4', price: 2900, gb: 1000, nvme: true,
      specs: [['Обсяг', '1 ТБ'], ['Тип', 'NVMe M.2'], ['Читання', 'до 7 000 МБ/с']]
    },
    {
      id: 'sata-480', name: 'SATA SSD 480 ГБ', price: 1100, gb: 480, nvme: false,
      specs: [['Обсяг', '480 ГБ'], ['Тип', 'SATA 2,5"'], ['Читання', 'до 550 МБ/с']]
    }
  ],
  psu: [
    {
      id: 'psu-350', name: '350 Вт · Bronze', price: 1400, watts: 350,
      specs: [['Потужність', '350 Вт'], ['Сертифікат', '80 PLUS Bronze'], ['Кабелі', 'немодульний']]
    },
    {
      id: 'psu-650', name: '650 Вт · Bronze', price: 2800, watts: 650,
      specs: [['Потужність', '650 Вт'], ['Сертифікат', '80 PLUS Bronze'], ['Кабелі', 'напівмодульний']]
    },
    {
      id: 'psu-750', name: '750 Вт · Gold', price: 4300, watts: 750,
      specs: [['Потужність', '750 Вт'], ['Сертифікат', '80 PLUS Gold'], ['Кабелі', 'модульний']]
    }
  ],
  case: [
    {
      id: 'tower-45', name: 'Вежа ATX · 45 л', price: 2600, volume: 45, height: 160, card: 330, forms: ['ATX', 'mATX', 'ITX'],
      specs: [['Об’єм', '45 л'], ['Кулер до', '160 мм'], ['Карта до', '330 мм'], ['Плати', 'ATX · mATX · ITX']]
    },
    {
      id: 'compact-28', name: 'Компакт mATX · 28 л', price: 2000, volume: 28, height: 150, card: 260, forms: ['mATX', 'ITX'],
      specs: [['Об’єм', '28 л'], ['Кулер до', '150 мм'], ['Карта до', '260 мм'], ['Плати', 'mATX · ITX']]
    },
    {
      id: 'mini-18', name: 'Mini-ITX · 18 л', price: 2400, volume: 18, height: 50, card: 200, forms: ['ITX'],
      specs: [['Об’єм', '18 л'], ['Кулер до', '50 мм'], ['Карта до', '200 мм'], ['Плати', 'лише ITX']]
    }
  ]
}

export const SLOTS: { id: BriefSlot; label: string; hint: string }[] = [
  { id: 'cpu', label: 'Процесор', hint: 'ядра, сокет, графіка' },
  { id: 'board', label: 'Материнська плата', hint: 'сокет, пам’ять, формат' },
  { id: 'cooler', label: 'Кулер', hint: 'висота, вати, шум' },
  { id: 'ram', label: 'Пам’ять', hint: 'обсяг і тип' },
  { id: 'gpu', label: 'Відеокарта', hint: 'рівень, довжина, вати' },
  { id: 'ssd', label: 'Накопичувач', hint: 'обсяг і шина' },
  { id: 'psu', label: 'Блок живлення', hint: 'потужність і запас' },
  { id: 'case', label: 'Корпус', hint: 'об’єм, висота, довжина карти' }
]

export type Budget = { id: BudgetId; name: string; limit: number; note: string }
export type Brief = {
  id: BriefId; tag: string; title: string; story: string
  needs: { label: string; detail: string }[]
  budgets: Budget[]
}

type Build = {
  cpu: Cpu | null; board: Board | null; cooler: Cooler | null; ram: Ram | null
  gpu: Gpu | null; ssd: Ssd | null; psu: Psu | null; case: CaseOpt | null
}
const find = <T extends { id: string }>(list: readonly T[], id?: string) => list.find(item => item.id === id) ?? null
export function build(picks: Picks): Build {
  return {
    cpu: find(CATALOG.cpu, picks.cpu), board: find(CATALOG.board, picks.board),
    cooler: find(CATALOG.cooler, picks.cooler), ram: find(CATALOG.ram, picks.ram),
    gpu: find(CATALOG.gpu, picks.gpu), ssd: find(CATALOG.ssd, picks.ssd),
    psu: find(CATALOG.psu, picks.psu), case: find(CATALOG.case, picks.case)
  }
}
export function optionOf(slot: BriefSlot, id?: string): Option | null {
  return find(CATALOG[slot] as readonly Option[], id)
}
export const totalPrice = (picks: Picks) =>
  SLOTS.reduce((sum, slot) => sum + (optionOf(slot.id, picks[slot.id])?.price ?? 0), 0)

const discrete = (b: Build) => (b.gpu && !b.gpu.integrated ? b.gpu : null)
const graphicsTier = (b: Build) => (discrete(b)?.tier ?? b.cpu?.igpuTier ?? -1)
const draw = (b: Build) => (b.cpu?.tdp ?? 0) + (discrete(b)?.watts ?? 0)
const LOAD = 60
const HEADROOM = 120

const need = (label: string, detail: string, test: (b: Build) => boolean) => ({ label, detail, test })
const NEEDS: Record<BriefId, ReturnType<typeof need>[]> = {
  study: [
    need('Пам’ять ≥ 16 ГБ', '16 ГБ — мінімум, щоб тримати браузер, урок і монтаж одночасно.', b => (b.ram?.gb ?? 0) >= 16),
    need('SSD NVMe ≥ 512 ГБ', 'NVMe у рази швидший за SATA: система й проєкти відкриваються миттєво.', b => Boolean(b.ssd?.nvme && b.ssd.gb >= 512)),
    need('Процесор ≥ 6 ядер', 'Монтаж і браузер із десятком вкладок потребують запасу ядер.', b => (b.cpu?.cores ?? 0) >= 6),
    need('Графіка для 1080p (рівень 2+)', 'Підійде Radeon 760M у процесорі або дискретна карта від RTX 3050.', b => graphicsTier(b) >= 2)
  ],
  game: [
    need('Пам’ять ≥ 16 ГБ', 'Сучасні ігри разом із браузером легко займають понад 12 ГБ.', b => (b.ram?.gb ?? 0) >= 16),
    need('SSD NVMe ≥ 512 ГБ', 'Швидке завантаження рівнів і текстур — без довгих екранів очікування.', b => Boolean(b.ssd?.nvme && b.ssd.gb >= 512)),
    need('Процесор ≥ 6 ядер', '6 ядер тримають 60 FPS стабільно навіть у насичених сценах.', b => (b.cpu?.cores ?? 0) >= 6),
    need('Відеокарта для 60 FPS (рівень 3+)', 'Для Full HD потрібна карта рівня Radeon RX 6600 або RTX 4060.', b => graphicsTier(b) >= 3)
  ],
  office: [
    need('Корпус до 30 л', 'Компактний mATX на 28 л або mini-ITX на 18 л — більше місця на столі.', b => Boolean(b.case && b.case.volume <= 30)),
    need('Кулер тихіший за 25 дБ', 'За уроками й дзвінками шум не має заважати — обери низький кулер.', b => Boolean(b.cooler && b.cooler.noise <= 25)),
    need('Пам’ять ≥ 16 ГБ', 'Браузер, відеодзвінки й документи разом — це вже понад 8 ГБ.', b => (b.ram?.gb ?? 0) >= 16),
    need('SSD NVMe ≥ 512 ГБ', 'Швидкий старт системи й програм важливіший за великий обсяг.', b => Boolean(b.ssd?.nvme && b.ssd.gb >= 512)),
    need('Споживання ≤ 200 Вт', 'Ощадливому офісному ПК дискретна карта не потрібна.', b => draw(b) + 30 <= 200)
  ]
}

export const BRIEFS: Brief[] = [
  {
    id: 'study', tag: 'НАВЧАННЯ · ВІДЕО', title: 'Навчання й монтаж відео',
    story: 'Олена вчиться онлайн і монтує відео для шкільного гуртка: 1080p, титри, кілька доріжок. Ігри на максималках не потрібні, але ПК має працювати кілька років.',
    needs: NEEDS.study.map(({ label, detail }) => ({ label, detail })),
    budgets: [
      { id: 'lean', name: 'Економний', limit: 24000, note: 'Тільки необхідне, без запасу.' },
      { id: 'standard', name: 'Збалансований', limit: 30000, note: 'Є запас на апгрейд.' },
      { id: 'spare', name: 'Із запасом', limit: 38000, note: 'Максимум зручності.' }
    ]
  },
  {
    id: 'game', tag: 'ІГРИ · FULL HD', title: 'Ігри на Full HD',
    story: 'Максим грає в мережеві ігри та стрімить для друзів. Хоче стабільні 60 FPS у 1080p і швидке завантаження рівнів, але без переплати за 4K.',
    needs: NEEDS.game.map(({ label, detail }) => ({ label, detail })),
    budgets: [
      { id: 'lean', name: 'Економний', limit: 35000, note: 'Тільки необхідне.' },
      { id: 'standard', name: 'Збалансований', limit: 42000, note: 'Запас на апгрейд.' },
      { id: 'spare', name: 'Із запасом', limit: 50000, note: 'Максимум FPS.' }
    ]
  },
  {
    id: 'office', tag: 'ОФІС · КОМПАКТ', title: 'Тихий офіс',
    story: 'Родині потрібен компактний і тихий ПК для документів, уроків і відеодзвінків. Місця на столі обмаль, тому корпус має бути невеликий, а шум — мінімальний.',
    needs: NEEDS.office.map(({ label, detail }) => ({ label, detail })),
    budgets: [
      { id: 'lean', name: 'Економний', limit: 23000, note: 'Тільки необхідне.' },
      { id: 'standard', name: 'Збалансований', limit: 27000, note: 'Компактніший корпус.' },
      { id: 'spare', name: 'Із запасом', limit: 33000, note: 'Більше пам’яті й місця.' }
    ]
  }
]

export const briefById = (id: BriefId) => BRIEFS.find(item => item.id === id) ?? BRIEFS[0]
export const budgetOf = (brief: Brief, id: BudgetId) => brief.budgets.find(item => item.id === id) ?? brief.budgets[0]

const nf = new Intl.NumberFormat('uk-UA')
export const money = (value: number) => `${nf.format(value)} ₴`

export type CheckGroup = 'fit' | 'need' | 'budget'
export type Check = { id: string; group: CheckGroup; label: string; ok: boolean; detail: string }
export type BriefResult = {
  complete: boolean; ok: boolean; total: number; limit: number
  picked: number; checks: Check[]; failed: Check[]
}

// Real compatibility rules, then the brief's needs, then money. Every miss
// carries the reason so a student can see what to change instead of guessing.
export function evaluate(picks: Picks, brief: Brief, budget: Budget): BriefResult {
  const b = build(picks)
  const chosen = SLOTS.filter(slot => Boolean(picks[slot.id]))
  const missing = SLOTS.filter(slot => !picks[slot.id]).map(slot => slot.label)
  const total = totalPrice(picks)
  const checks: Check[] = []

  if (missing.length) {
    checks.push({
      id: 'complete', group: 'fit', label: 'Усі вісім позицій обрано', ok: false,
      detail: `Обрано ${chosen.length} з 8. Залишилось: ${missing.join(', ')}.`
    })
    return { complete: false, ok: false, total, limit: budget.limit, picked: chosen.length, checks, failed: checks }
  }

  const { cpu, board, cooler, ram, gpu, ssd, psu, case: box } = b as {
    cpu: Cpu; board: Board; cooler: Cooler; ram: Ram; gpu: Gpu; ssd: Ssd; psu: Psu; case: CaseOpt
  }
  const card = discrete(b)
  const fit = (id: string, label: string, ok: boolean, detail: string) => checks.push({ id, group: 'fit', label, ok, detail })

  fit('socket', 'Процесор під сокет плати', cpu.socket === board.socket,
    `Плата ${board.name} має сокет ${board.socket}, а процесор ${cpu.name} — ${cpu.socket}. Обери пару з однаковим сокетом.`)
  fit('memory', 'Тип пам’яті підходить до плати', ram.memory === board.memory,
    `Плата підтримує ${board.memory}, а модулі — ${ram.memory}. DDR4 і DDR5 між собою не сумісні.`)
  fit('form', 'Плата стає в корпус', box.forms.includes(board.form),
    `Плата ${board.form} не стає в корпус ${box.name}: він розрахований на ${box.forms.join(', ')}.`)
  fit('cooler-height', 'Кулер вміщується в корпусі', cooler.height <= box.height,
    `Кулер заввишки ${cooler.height} мм, а корпус вміщує до ${box.height} мм. Обери нижчий кулер.`)
  fit('cooler-tdp', 'Кулер відводить тепло процесора', cooler.tdp >= cpu.tdp,
    `Кулер відводить ${cooler.tdp} Вт, а процесору треба ${cpu.tdp} Вт.`)
  fit('gpu-fit', 'Відеокарта вміщується в корпусі', !card || card.length <= box.card,
    `Карта завдовжки ${gpu.length} мм, а корпус вміщує до ${box.card} мм.`)
  fit('graphics', 'Є графіка для зображення', Boolean(card) || cpu.igpuTier !== null,
    'Процесор без вбудованої графіки, а окремої відеокарти немає — монітору не буде що показувати.')
  const needW = draw(b) + LOAD + HEADROOM
  fit('psu', 'Блоку живлення вистачає', psu.watts >= needW,
    `Потрібно щонайменше ${needW} Вт: ${cpu.tdp} Вт процесор + ${card?.watts ?? 0} Вт карта + ${LOAD + HEADROOM} Вт запас і плата. Блок — ${psu.watts} Вт.`)

  for (const item of NEEDS[brief.id]) {
    checks.push({ id: `need-${checks.length}`, group: 'need', label: item.label, ok: item.test(b), detail: item.detail })
  }

  checks.push({
    id: 'budget', group: 'budget', label: `Бюджет ${money(budget.limit)}`, ok: total <= budget.limit,
    detail: `Разом ${money(total)} — це на ${money(total - budget.limit)} більше за ліміт. Заміни дорогу деталь або зміни бюджет.`
  })

  const failed = checks.filter(check => !check.ok)
  return { complete: true, ok: failed.length === 0, total, limit: budget.limit, picked: chosen.length, checks, failed }
}

export function briefKit(picks: Picks, mouse: Kit['mouse'] = 'classic'): Kit {
  const b = build(picks)
  const mini = Boolean(b.case && b.case.volume < 25)
  const low = Boolean(b.cooler && b.cooler.height <= 50)
  const compact = !b.gpu || b.gpu.integrated || b.gpu.length <= 205
  if (mini) return { case: 'mini', cooler: 'low', gpu: 'compact', mouse }
  return { case: 'tower', cooler: low ? 'low' : 'tower', gpu: compact ? 'compact' : 'full', mouse }
}

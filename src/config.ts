export type PartId = 'board' | 'cpu' | 'cooler' | 'ram' | 'gpu' | 'ssd' | 'psu' | 'panel'
export type Vec3 = [number, number, number]
export type PortId = 'C1' | 'C2' | 'G1' | 'G2' | 'S1' | 'S2' | 'W1' | 'W2'
export type WireId = 'data' | 'pcie' | 'nvme' | 'power'
export type ScreenTab = 'boot' | 'parts' | 'peri' | 'data' | 'quiz'
export type WorkId = 'monitor' | 'keyboard' | 'mouse' | 'speakerL' | 'speakerR'
export type PeriId = 'monitor' | 'keyboard' | 'mouse' | 'speakers'
export type Difficulty = 'learn' | 'train' | 'control'
export const DIFFICULTY_IDS: Difficulty[] = ['learn', 'train', 'control']

export const MISSIONS = [
  { id: 'parts', title: 'Деталі', detail: 'Встанови сім внутрішніх деталей у корпус.', bonus: 100 },
  { id: 'links', title: 'Зв’язки', detail: 'Проведи чотири шини й закрий корпус боковою панеллю.', bonus: 100 },
  { id: 'desk', title: 'Робоче місце', detail: 'Розстав монітор, клавіатуру, мишу й колонки на позначені місця.', bonus: 100 },
  { id: 'reverse', title: 'Розбирання', detail: 'Вимкни живлення й розбери ПК у зворотному порядку — до порожнього столу.', bonus: 150 }
] as const

export const POINTS = {
  part: 15, panel: 25, wire: 20, work: 15, boot: 50,
  slip: 5, combo: 10, teardownPower: 10, brief: 150
}

export const BRAND = {
  name: 'ІТ-лабораторія', product: 'PC-01',
  title: 'Архітектура ПК', subtitle: 'Інтерактивна лабораторія для 7–8 класу'
}

export const COLORS = {
  cream: '#e7e4d8', orange: '#e56b36', ink: '#252c29', metal: '#65706d', pcb: '#3f5b4e',
  desk: '#ccc7bc', smoke: '#84928a', brass: '#c0a077', uiOrange: '#d86231', uiInk: '#353b35'
}

export const PARTS: Record<PartId, {
  number: string; name: string; short: string; en: string; description: string; fact: string
  specs: [string, string][]; types: string[]
  slot: Vec3; size: Vec3; dependencies: PartId[]; initialAngle: number
}> = {
  board: {
    number: '01', name: 'Материнська плата', short: 'Плата', en: 'MOTHERBOARD',
    description: 'Головна плата комп’ютера. З’єднує всі деталі та передає сигнали між ними.',
    fact: 'Доріжки на платі — це сотні провідників, надрукованих у кілька шарів.',
    specs: [['Форм-фактор', 'ATX · 305 × 244 мм'], ['Сокет', 'AM5 / LGA1700'], ['Пам’ять', '4 слоти DDR5'], ['Розширення', 'PCIe 4.0 ×16'], ['Накопичувачі', 'M.2 NVMe, SATA'], ['Живлення', '24-pin + 8-pin CPU']],
    types: ['ATX — повнорозмірна, багато слотів', 'Micro-ATX — компактна, 4 слоти', 'Mini-ITX — для малих корпусів'],
    slot: [.4, .47, -.35], size: [3.7, .13, 2.35], dependencies: [], initialAngle: 0
  },
  cpu: {
    number: '02', name: 'Процесор', short: 'Процесор', en: 'CPU',
    description: '«Мозок» комп’ютера. Виконує команди програм: рахує, порівнює, приймає рішення.',
    fact: 'Сучасний процесор виконує мільярди операцій за секунду.',
    specs: [['Ядра / потоки', '8 / 16'], ['Частота', '3,6–4,5 ГГц'], ['Кеш', '32 МБ'], ['Споживання', '65 Вт (TDP)'], ['Архітектура', 'x86-64'], ['Сокет', 'AM5 / LGA1700']],
    types: ['Intel Core i3 / i5 / i7 / i9', 'AMD Ryzen 3 / 5 / 7 / 9', 'ARM — Apple M, Snapdragon X (енергоефективні)'],
    slot: [.55, .595, -.4], size: [.64, .1, .64], dependencies: ['board'], initialAngle: -Math.PI / 2
  },
  cooler: {
    number: '03', name: 'Кулер', short: 'Кулер', en: 'COOLER',
    description: 'Знімає тепло з процесора. Радіатор відводить його, а вентилятор видуває назовні.',
    fact: 'Без охолодження процесор за секунди перегріється й вимкнеться.',
    specs: [['Тип', 'повітряний, баштовий'], ['Радіатор', 'алюміній + 4 трубки'], ['Вентилятор', '120 мм'], ['Відводить тепла', 'до 150 Вт'], ['Шум', '≈ 25 дБ']],
    types: ['Баштовий — найпоширеніший', 'Низькопрофільний — для тонких корпусів', 'Рідинний (AIO) — радіатор 240–360 мм'],
    slot: [.55, 1.19, -.4], size: [1.55, 1, 1.55], dependencies: ['cpu'], initialAngle: 0
  },
  ram: {
    number: '04', name: 'Оперативна пам’ять', short: 'Пам’ять', en: 'RAM',
    description: 'Швидка робоча пам’ять. Тут тимчасово зберігаються дані програм, з якими працює процесор.',
    fact: 'Під час вимкнення оперативна пам’ять очищається.',
    specs: [['Обсяг', '16 ГБ (2 × 8 ГБ)'], ['Тип', 'DDR5'], ['Частота', '5600 МГц'], ['Затримка', 'CL36'], ['Напруга', '1,1 В']],
    types: ['DDR4 — попереднє покоління', 'DDR5 — сучасне й швидше', 'SO-DIMM — для ноутбуків', 'ECC — з виправленням помилок'],
    slot: [-1.02, .75, -.48], size: [.66, .64, 1.5], dependencies: ['board'], initialAngle: 0
  },
  gpu: {
    number: '05', name: 'Відеокарта', short: 'Відеокарта', en: 'GPU',
    description: 'Обчислює зображення. Перетворює дані на картинку, яку ти бачиш на моніторі.',
    fact: 'Відеокарта має власний процесор і власну пам’ять.',
    specs: [['Пам’ять', '8 ГБ GDDR6'], ['Шина', '128 біт'], ['Інтерфейс', 'PCIe 4.0 ×16'], ['Охолодження', '2 вентилятори'], ['Споживання', '≈ 150 Вт'], ['Виходи', 'HDMI 2.1, DisplayPort']],
    types: ['Інтегрована — у процесорі, для офісу', 'Дискретна початкова — легкі ігри', 'Ігрова / професійна — 3D та відео'],
    slot: [.7, .64, .42], size: [2.4, .46, 1.05], dependencies: ['board'], initialAngle: 0
  },
  ssd: {
    number: '06', name: 'Накопичувач', short: 'SSD', en: 'SSD',
    description: 'Постійна пам’ять. Зберігає систему, програми й файли навіть після вимкнення.',
    fact: 'SSD читає дані в десятки разів швидше за старий жорсткий диск.',
    specs: [['Обсяг', '512 ГБ'], ['Тип', 'NVMe, M.2 2280'], ['Інтерфейс', 'PCIe 4.0 ×4'], ['Читання', 'до 3500 МБ/с'], ['Запис', 'до 2500 МБ/с']],
    types: ['HDD — магнітний, дешевий, повільний', 'SATA SSD — до 550 МБ/с', 'NVMe SSD — до 7000 МБ/с'],
    slot: [1.72, .555, -.92], size: [1.02, .12, .42], dependencies: ['board'], initialAngle: 0
  },
  psu: {
    number: '07', name: 'Блок живлення', short: 'Живлення', en: 'PSU',
    description: 'Перетворює 230 В із розетки на безпечні 12, 5 і 3,3 В для деталей.',
    fact: 'Це єдина деталь, яка з’єднана з електричною мережею.',
    specs: [['Потужність', '650 Вт'], ['Сертифікат', '80 PLUS Bronze'], ['Напруги', '12 В, 5 В, 3,3 В'], ['Захист', 'OVP, OCP, SCP'], ['Вентилятор', '120 мм']],
    types: ['450–550 Вт — офісний ПК', '650–750 Вт — ігровий', '850 Вт+ — потужні відеокарти', 'Модульний / немодульний'],
    slot: [-2.31, 1.3, -1.82], size: [1.05, 2.2, .88], dependencies: [], initialAngle: 0
  },
  panel: {
    number: '08', name: 'Бокова панель', short: 'Панель', en: 'SIDE PANEL',
    description: 'Захищає деталі від пилу й випадкових дотиків. Скло дозволяє бачити збірку.',
    fact: 'У багатьох корпусах панель знімається без інструментів.',
    specs: [['Матеріал', 'сталь + гартоване скло'], ['Кріплення', 'без інструментів'], ['Фільтри', 'проти пилу спереду'], ['Сумісність', 'ATX / micro-ATX']],
    types: ['Скляна — видно збірку', 'Металева — міцніша й тихіша', 'Mesh — кращий потік повітря'],
    slot: [0, 2.62, 0], size: [5.55, .1, 4.5], dependencies: ['board', 'cpu', 'cooler', 'ram', 'gpu', 'ssd', 'psu'], initialAngle: 0
  }
}
export const PART_IDS = Object.keys(PARTS) as PartId[]

// A kit picks real-world alternatives for four parts. The case is the only one
// that constrains the others: its clearance decides which cooler and card fit.
export type CaseKind = 'tower' | 'mini'
export type CoolerKind = 'tower' | 'low'
export type GpuKind = 'full' | 'compact'
export type MouseKind = 'classic' | 'trackball'
export type Kit = { case: CaseKind; cooler: CoolerKind; gpu: GpuKind; mouse: MouseKind }
export type KitKey = keyof Kit
export type PresetId = 'classic' | 'office'
export const KIT_KEYS: KitKey[] = ['case', 'cooler', 'gpu', 'mouse']
export const KITS: Record<PresetId, Kit> = {
  classic: { case: 'tower', cooler: 'tower', gpu: 'full', mouse: 'classic' },
  office: { case: 'mini', cooler: 'low', gpu: 'compact', mouse: 'trackball' }
}
export const DEFAULT_KIT: Kit = KITS.classic
export const KIT_OPTIONS: { [K in KitKey]: { label: string; options: { value: Kit[K]; name: string; note: string }[] } } = {
  case: {
    label: 'Корпус', options: [
      { value: 'tower', name: 'Вежа · 45 л', note: 'Повний ATX-корпус: місце для будь-якого охолодження.' },
      { value: 'mini', name: 'Компакт · 18 л', note: 'Мало місця: лише низький кулер і компактна карта.' }
    ]
  },
  cooler: {
    label: 'Кулер', options: [
      { value: 'tower', name: 'Баштовий · 155 мм', note: 'Тихий і потужний, але високий.' },
      { value: 'low', name: 'Низькопрофільний · 45 мм', note: 'Плаский — вміщується в компактному корпусі.' }
    ]
  },
  gpu: {
    label: 'Відеокарта', options: [
      { value: 'full', name: 'Повнорозмірна', note: 'Два вентилятори, висока, до 150 Вт.' },
      { value: 'compact', name: 'Компактна', note: 'Один вентилятор, низький профіль, до 90 Вт.' }
    ]
  },
  mouse: {
    label: 'Миша', options: [
      { value: 'classic', name: 'Класична', note: 'Звична форма, рухається вся рука.' },
      { value: 'trackball', name: 'Трекбол', note: 'Кулька зверху: рухається лише палець.' }
    ]
  }
}
export function isKit(value: unknown): value is Kit {
  if (!value || typeof value !== 'object') return false
  const kit = value as Record<string, unknown>
  return KIT_KEYS.every(key => KIT_OPTIONS[key].options.some(option => option.value === kit[key]))
}
export const sameKit = (a: Kit, b: Kit) => KIT_KEYS.every(key => a[key] === b[key])
export function kitIssue(kit: Kit): string | null {
  const problems: string[] = []
  if (kit.case === 'mini' && kit.cooler === 'tower') problems.push('баштовий кулер (155 мм) не вміщується — обери низькопрофільний')
  if (kit.case === 'mini' && kit.gpu === 'full') problems.push('повнорозмірна відеокарта не вміщується — обери компактну')
  return problems.length ? `Несумісно: ${problems.join('; ')}.` : null
}
export function kitName(kit: Kit): string {
  if (sameKit(kit, KITS.classic)) return 'Класична вежа'
  if (sameKit(kit, KITS.office)) return 'Компактний офіс'
  const caseName = kit.case === 'mini' ? 'компакт' : 'вежа'
  const cooler = kit.cooler === 'low' ? 'низький кулер' : 'баштовий кулер'
  const gpu = kit.gpu === 'compact' ? 'компактна карта' : 'повна карта'
  return `${caseName} · ${cooler} · ${gpu} · ${kit.mouse === 'trackball' ? 'трекбол' : 'миша'}`
}
export function partShort(kit: Kit, id: PartId): string {
  if (id === 'cooler') return kit.cooler === 'low' ? 'Кулер · низький' : 'Кулер'
  if (id === 'gpu') return kit.gpu === 'compact' ? 'Відео · компакт' : 'Відеокарта'
  return PARTS[id].short
}
export function partName(kit: Kit, id: PartId): string {
  if (id === 'cooler') return kit.cooler === 'low' ? 'Низькопрофільний кулер' : PARTS.cooler.name
  if (id === 'gpu') return kit.gpu === 'compact' ? 'Компактна відеокарта' : PARTS.gpu.name
  return PARTS[id].name
}
export const caseName = (kit: Kit) => kit.case === 'mini' ? 'Компактний корпус' : 'Класична вежа'
export const mouseName = (kit: Kit) => kit.mouse === 'trackball' ? 'Трекбол' : 'Миша'
const SPECS: Partial<Record<PartId, Partial<Record<string, readonly (readonly [string, string])[]>>>> = {
  cooler: {
    tower: PARTS.cooler.specs,
    low: [['Тип', 'повітряний, низькопрофільний'], ['Висота', '45 мм'], ['Вентилятор', '92 мм'], ['Відводить тепла', 'до 95 Вт'], ['Шум', '≈ 22 дБ']]
  },
  gpu: {
    full: PARTS.gpu.specs,
    compact: [['Пам’ять', '8 ГБ GDDR6'], ['Шина', '128 біт'], ['Інтерфейс', 'PCIe 4.0 ×16'], ['Охолодження', '1 вентилятор, низький профіль'], ['Споживання', '≈ 90 Вт'], ['Виходи', 'HDMI 2.1, DisplayPort']]
  }
}
export function variantSpecs(kit: Kit, id: PartId): readonly (readonly [string, string])[] {
  const options = SPECS[id]
  if (options) return options[kit[id as 'cooler' | 'gpu']] ?? PARTS[id].specs
  return PARTS[id].specs
}
// Overrides keep every variant inside the same case frame: ports and wire
// routes stay valid while the low cooler and compact card get their own seats.
export function partSlot(kit: Kit, id: PartId): Vec3 {
  if (id === 'cooler' && kit.cooler === 'low') return [.55, .9, -.4]
  return PARTS[id].slot
}
export function partSize(kit: Kit, id: PartId): Vec3 {
  if (id === 'cooler' && kit.cooler === 'low') return [1.3, .5, 1.3]
  if (id === 'gpu' && kit.gpu === 'compact') return [2.4, .28, 1.05]
  return PARTS[id].size
}
export function partRest(kit: Kit, id: PartId): { at: Vec3; euler: Vec3 } {
  if (id === 'cooler' && kit.cooler === 'low') return { at: [-6.95, 4.16, -.85], euler: REST.cooler.euler }
  if (id === 'gpu' && kit.gpu === 'compact') return { at: [-4.75, 4.04, -.7], euler: REST.gpu.euler }
  return REST[id]
}

export const PORTS: Record<PortId, { owner: PartId | 'case'; position: Vec3; name: string; shape: 'square' | 'round'; color: string }> = {
  C1: { owner: 'cpu', position: [1.06, .63, -.4], name: 'Процесор · шина даних', shape: 'square', color: '#eb8049' },
  C2: { owner: 'ram', position: [-.6, .74, -.5], name: 'Пам’ять · шина даних', shape: 'square', color: '#eb8049' },
  G1: { owner: 'gpu', position: [1.86, .8, .42], name: 'Відеокарта · PCIe', shape: 'square', color: '#b1bdb1' },
  G2: { owner: 'board', position: [.28, .535, .42], name: 'Плата · PCIe', shape: 'square', color: '#b1bdb1' },
  S1: { owner: 'ssd', position: [2.06, .59, -.92], name: 'SSD · NVMe', shape: 'square', color: '#7d94a4' },
  S2: { owner: 'board', position: [1.18, .535, -.92], name: 'Плата · M.2', shape: 'square', color: '#7d94a4' },
  W1: { owner: 'psu', position: [-1.7, 1.92, -1.75], name: 'Блок живлення · 24-pin', shape: 'round', color: '#c9b47f' },
  W2: { owner: 'board', position: [2.12, .56, .34], name: 'Плата · живлення', shape: 'round', color: '#c9b47f' }
}
export const PORT_IDS = Object.keys(PORTS) as PortId[]

export const WIRES: Record<WireId, { ends: [PortId, PortId]; name: string; short: string; internal: boolean; route: Vec3[]; color: string }> = {
  data: {
    ends: ['C1', 'C2'], name: 'Шина даних', short: 'Процесор ↔ Пам’ять', internal: true,
    route: [[1.02, .67, -.4], [.25, .8, -.46], [-.56, .77, -.5]], color: '#d97743'
  },
  pcie: {
    ends: ['G1', 'G2'], name: 'Шина PCIe', short: 'Відеокарта ↔ Плата', internal: true,
    route: [[1.8, .82, .42], [1.1, .87, .45], [.34, .6, .43]], color: '#5a7463'
  },
  nvme: {
    ends: ['S1', 'S2'], name: 'Шина NVMe', short: 'SSD ↔ Плата', internal: true,
    route: [[2.0, .6, -.92], [1.6, .68, -.92], [1.22, .56, -.92]], color: '#5c86a0'
  },
  power: {
    ends: ['W1', 'W2'], name: 'Живлення', short: 'Блок живлення ↔ Плата', internal: true,
    route: [[-1.62, 1.94, -2.0], [-.8, 1.75, -2.1], [.6, 1.7, -2.05], [1.9, 1.8, -1.9], [2.35, 1.2, -1.2], [2.3, .9, -.3]], color: '#494f47'
  }
}
export const WIRE_IDS = Object.keys(WIRES) as WireId[]

export const WORK: Record<WorkId, {
  name: string; short: string; en: string; tip: string
  home: Vec3; homeYaw: number; target: Vec3; yaw: number; footprint: [number, number]
}> = {
  monitor: {
    name: 'Монітор', short: 'Монітор', en: 'MONITOR',
    tip: 'Верх екрана — на рівні очей, відстань 50–70 см. Екран не має відблискувати.',
    home: [-6.6, 0, 2.2], homeYaw: -1.3, target: [-4.45, 0, -3.45], yaw: 0, footprint: [2.0, 1.02]
  },
  keyboard: {
    name: 'Клавіатура', short: 'Клавіатура', en: 'KEYBOARD',
    tip: 'Прямо перед монітором. Лікті зігнуті під ~90°, зап’ястки прямі.',
    home: [1.1, 0, 3.5], homeYaw: .3, target: [-4.45, 0, 2.45], yaw: 0, footprint: [3.0, .98]
  },
  mouse: {
    name: 'Миша', short: 'Миша', en: 'MOUSE',
    tip: 'Поруч із клавіатурою, на одному рівні. Зап’ясток не вигинай.',
    home: [3.0, 0, 1.3], homeYaw: -.45, target: [-2.3, 0, 3.05], yaw: 0, footprint: [1.06, .86]
  },
  speakerL: {
    name: 'Колонка ліва', short: 'Колонка', en: 'SPEAKER L',
    tip: 'Зліва від монітора, на рівні вух. Гучність — помірна.',
    home: [2.75, 0, -3.45], homeYaw: .9, target: [-5.65, 0, -2.8], yaw: .38, footprint: [.64, .6]
  },
  speakerR: {
    name: 'Колонка права', short: 'Колонка', en: 'SPEAKER R',
    tip: 'Справа від монітора, симетрично до лівої.',
    home: [-7.0, 0, -3.3], homeYaw: -.8, target: [-3.25, 0, -2.8], yaw: -.38, footprint: [.64, .6]
  }
}
export const WORK_IDS = Object.keys(WORK) as WorkId[]
export const WORK_PLACE = { snapDistance: 1.25 }

export const PERIPHERALS: Record<PeriId, { number: string; name: string; en: string; description: string; fact: string; specs: [string, string][]; types: string[] }> = {
  monitor: {
    number: 'P1', name: 'Монітор', en: 'MONITOR',
    description: 'Показує зображення, яке формує відеокарта. Від нього найбільше залежить, як втомлюються очі.',
    fact: 'Монітор — єдина частина робочого місця, яку треба ставити на рівень очей, а не навпаки.',
    specs: [['Діагональ', '24" (61 см)'], ['Роздільна здатність', '1920 × 1080 (Full HD)'], ['Матриця', 'IPS'], ['Частота', '75–144 Гц'], ['Яскравість', '250 кд/м²'], ['Роз’єми', 'HDMI, DisplayPort']],
    types: ['Офісний — 60–75 Гц, IPS', 'Ігровий — 144–240 Гц', 'Професійний — точні кольори', 'Вигнутий / ультраширокий']
  },
  keyboard: {
    number: 'P2', name: 'Клавіатура', en: 'KEYBOARD',
    description: 'Пристрій введення. Кожна клавіша замикає контакт і надсилає код символу в комп’ютер.',
    fact: 'Висота клавіатури впливає на зап’ястки: занадто висока змушує їх вигинатися.',
    specs: [['Тип', 'мембранна / механічна'], ['Розкладка', 'українська + англійська'], ['Підключення', 'USB / Bluetooth'], ['Підсвітка', 'є, регульована']],
    types: ['Мембранна — тиха й дешева', 'Механічна — довговічна, різні світчі', 'Ножична — як у ноутбуках', 'Бездротова — Bluetooth / радіоканал']
  },
  mouse: {
    number: 'P3', name: 'Миша', en: 'MOUSE',
    description: 'Вказує на об’єкти на екрані. Сенсор відстежує рух і передає координати комп’ютеру.',
    fact: 'Вертикальна миша зменшує напруження в зап’ястку.',
    specs: [['Сенсор', 'оптичний'], ['Чутливість', '1600–8000 DPI'], ['Кнопки', '2 + колесо'], ['Підключення', 'USB / Bluetooth']],
    types: ['Офісна — проста й зручна', 'Ігрова — точність і швидкість', 'Вертикальна — ергономічна', 'Трекпад — без руху руки']
  },
  speakers: {
    number: 'P4', name: 'Колонки', en: 'SPEAKERS',
    description: 'Відтворюють звук: музику, відео, звуки системи. Ставляться обабіч монітора.',
    fact: 'Навушники для тривалої роботи безпечніші для оточення, але гучність усе одно треба берегти.',
    specs: [['Тип', '2.0 (стерео)'], ['Потужність', '2 × 10 Вт'], ['Діапазон', '40 Гц – 20 кГц'], ['Підключення', 'USB / 3,5 мм']],
    types: ['2.0 — дві колонки', '2.1 — з сабвуфером', 'Моніторні — для студії', 'Навушники — особистий звук']
  }
}

export const TOTAL_STEPS = PART_IDS.length + WIRE_IDS.length + WORK_IDS.length

export const DESK = { top: 3.9, width: 11.2, depth: 8.6, center: [-2.2, .1] as [number, number] }
export const TOWER = { position: [1.05, -1.2] as [number, number], scale: .8 }

// Loose parts lie on the desk: world position + world euler (face up, yaw around vertical)
export const REST: Record<PartId, { at: Vec3; euler: Vec3 }> = {
  board: { at: [-4.7, 3.95, -2.9], euler: [0, Math.PI, 0] },
  cpu: { at: [-6.7, 3.94, .45], euler: [0, Math.PI / 2, 0] },
  cooler: { at: [-6.95, 4.3, -.85], euler: [0, Math.PI / 2, 0] },
  ram: { at: [-2.75, 4.16, -.95], euler: [0, Math.PI / 2, 0] },
  gpu: { at: [-4.75, 4.08, -.7], euler: [0, Math.PI, 0] },
  ssd: { at: [-1.75, 3.95, -.6], euler: [0, Math.PI / 2, 0] },
  psu: { at: [1.05, 4.26, 2.95], euler: [Math.PI / 2, 0, Math.PI / 2] },
  panel: { at: [-2.9, 3.94, 2.2], euler: [0, Math.PI, 0] }
}

export const ASSEMBLY = { snapDistance: .7, angleTolerance: .2, targetAngle: 0 }
type CameraView = { camera: Vec3; mobile: Vec3; target: Vec3; mobileTarget?: Vec3 }
export const CAMERA: Record<'intro' | 'assemble' | 'workplace' | 'powered' | 'screen', CameraView> = {
  intro: { camera: [12.4, 15.4, 21.2] as Vec3, mobile: [17.8, 21.4, 30.2] as Vec3, target: [-1.9, 5.0, .25] as Vec3, mobileTarget: [-1.3, 6.1, .3] as Vec3 },
  assemble: { camera: [5.8, 10.4, 11.6] as Vec3, mobile: [7.4, 16.4, 21.9] as Vec3, target: [.8, 5.5, -.7] as Vec3, mobileTarget: [-2.1, 5.3, -.6] as Vec3 },
  workplace: { camera: [0.6, 13.8, 18.6] as Vec3, mobile: [2.0, 20.0, 28.0] as Vec3, target: [-2.6, 5.2, -.6] as Vec3, mobileTarget: [-2.2, 5.2, -.6] as Vec3 },
  powered: { camera: [5.8, 10.4, 12.8] as Vec3, mobile: [8.4, 15.0, 19.0] as Vec3, target: [-2.4, 5.8, -1.4] as Vec3, mobileTarget: [-2.0, 5.8, -1.4] as Vec3 },
  screen: { camera: [6.6, 10.8, 13.2] as Vec3, mobile: [9.6, 15.6, 19.6] as Vec3, target: [-1.8, 5.9, -1.2] as Vec3, mobileTarget: [-1.4, 5.9, -1.2] as Vec3 }
}

export const COPY = {
  header: {
    steps: ['Деталі', 'Зв’язки', 'Корпус', 'Робоче місце', 'Запуск'],
    teardownSteps: ['Живлення', 'Панель', 'Зв’язки', 'Деталі', 'Стіл'], edition: 'Лабораторія 01 · Архітектура ПК',
    soundOff: 'Вимкнути звук', soundDefaultOff: 'Увімкнути звук', powerOn: 'Живлення', powerOff: 'Вимкнути',
    safety: 'Правила безпеки', glossary: 'Словничок термінів',
    menu: 'Меню', textSize: 'Розмір тексту', sound: 'Звук', help: 'Як грати',
    home: 'На початковий екран', homeNote: 'нова гра',
    on: 'Увімкнено', off: 'Вимкнено'
  },
  modes: {
    projector: 'Режим проєктора', projectorOff: 'Звичайний вигляд',
    teacher: 'Режим учителя', lesson: 'Урок за комп’ютером',
    prev: 'Попередній розділ', next: 'Наступний розділ', exit: 'Вийти з уроку',
    fullscreen: 'На весь екран', windowed: 'Звичайний розмір'
  },
  difficulty: {
    label: 'Складність',
    learn: { name: 'Навчальний', short: 'з підказками', note: 'Слоти підсвічуються, «Підказка» працює, а помилки докладно пояснюються.' },
    train: { name: 'Тренувальний', short: 'без підсвітки', note: 'Місце деталі не підказується. Помилки пояснюються, але без таймера.' },
    control: { name: 'Контрольний', short: 'час і помилки', note: 'Таймер стартує разом зі збіркою. Кожна помилка зараховується, підказок немає.' }
  },
  hero: {
    title: { firstLine: 'Збери свій', secondLine: 'перший ПК' },
    lead: 'Ось зібраний ПК. Натисни кнопку — деталі розкладуться на столі, і ти збереш його сам.',
    start: 'Почати збірку', teardown: 'Розібрати ПК', note: '3D-лабораторія · 7–8 клас'
  },
  brief: {
    button: 'Бриф', buttonNote: 'потреба + бюджет', entry: 'Підбір під потребу', hint: 'потреба · бюджет · каталог',
    menuNote: 'комплект за потребою',
    solved: { title: 'Бриф виконано', detail: (name: string) => `Комплект для «${name}» зібрано й перевірено. +${POINTS.brief} балів.` }
  },
  kit: {
    button: 'Комплектація', eyebrow: 'КОМПЛЕКТАЦІЯ', title: 'Обери свій набір',    lead: 'Корпус вирішує, що вміститься всередині: компактному потрібні низький кулер і коротка відеокарта. Можна змінювати до встановлення деталей.',
    presetsLabel: 'Готові набори',
    presets: {
      classic: { name: 'Класична вежа', note: 'Повний корпус: баштовий кулер і повна відеокарта.' },
      office: { name: 'Компактний офіс', note: 'Малий корпус, низький кулер, компактна карта, трекбол.' }
    },
    compatible: 'Сумісно: обрані деталі вміщуються в корпусі.',
    blocked: { title: 'Несумісна комплектація' },
    lockedTitle: 'Спершу звільни місце',
    locked: {
      case: 'Спершу зніми всі деталі з корпусу — тоді можна змінити корпус.',
      cooler: 'Кулер уже встановлено. Зніми його, щоб обрати інший.',
      gpu: 'Відеокарта вже встановлена. Зніми її, щоб обрати іншу.',
      mouse: 'Миша вже на столі. Прибери її, щоб обрати інший пристрій.'
    },
    applied: { title: 'Комплектацію змінено' },
    current: (name: string) => `Комплектація: ${name}`,
    detail: (name: string) => `Обрано: ${name}. Моделі на сцені оновлено.`,
    note: 'Розміри спрощені для навчання, але правило сумісності справжнє: спершу перевіряють, чи деталь вміститься.'
  },
  scene: {
    placeHere: 'Встановити', workshop: (index: number) => `МАЙСТЕРНЯ / 0${index}`,
    arranging: 'Деталі розкладаються на столі…', hint: 'Підказка', resetView: 'Скинути вид',
    resetAssembly: 'Зібрати заново', assembly: 'ПРОГРЕС', powerOn: 'УВІМКНЕНО'
  },
  selection: { retrieve: 'Забрати на стіл', rotate: 'Повернути 90°' },
  dock: {
    parts: 'Деталі', links: 'Зв’язки', work: 'Робоче місце',
    desktop: { parts: 'Перетягни деталь у корпус · R — поворот', links: 'Натисни на два порти з однаковою літерою', work: 'Перетягни предмет на оранжевий контур' },
    touch: { parts: 'Вибери деталь → натисни на слот', links: '«З’єднати» внизу → парний порт', work: 'Вибери предмет → натисни на контур' },
    touchChallenge: 'Вибери деталь → торкнись потрібного місця на корпусі (підсвітки немає)',
    installed: 'На місці', pending: 'Чекає', disconnect: 'Роз’єднати', pendingConnection: 'Не з’єднано', connect: 'З’єднати',
    place: 'Розмістити', placed: 'На місці', pick: 'Обрати'
  },
  screen: {
    eyebrow: 'СИСТЕМА / ONLINE', title: 'Комп’ютер зібрано', detail: 'Досліджуй деталі, периферію, шлях даних і перевір себе.',
    tabs: { boot: 'Запуск', parts: 'Деталі', peri: 'Периферія', data: 'Рух даних', quiz: 'Перевір себе' } as Record<ScreenTab, string>,
    close: 'Згорнути екран', reopen: 'Показати екран', note: 'Спрощена навчальна модель. Реальні ПК влаштовані складніше.',
    status: { live: 'Працює', standby: 'Очікування' }
  },
  footer: {
    safety: 'Демонстраційна модель · не розбирай справжній ПК без дорослих',
    completed: 'Система працює. Досліджуй екран праворуч.',
    navigation: 'Порожнє місце — обертання · колесо — масштаб'
  },
  fallback: {
    eyebrow: 'ПОТРІБЕН WEBGL', title: 'Для 3D-лабораторії потрібна підтримка 3D.',
    browser: 'Браузер не зміг створити WebGL-сцену. Увімкни апаратне прискорення або відкрий сайт у новому Chrome, Firefox чи Safari.',
    experience: `${BRAND.name} ${BRAND.product} — це інтерактивна збірка комп’ютера. Для неї потрібна справжня 3D-сцена, тому спрощений режим її не замінює.`,
    retry: 'Спробувати ще раз'
  },
  reset: { eyebrow: 'НОВИЙ СТАРТ', title: 'Зібрати заново?', detail: 'Усі деталі, зв’язки, повороти, робоче місце й екран повернуться на початок.', confirm: 'Почати заново' },
  control: {
    eyebrow: 'КОНТРОЛЬНА СПРОБА', time: 'Час', errors: 'Помилки',
    perfect: 'Відмінний результат — швидко й без помилок.',
    good: 'Добре! Ще трохи тренування — і буде відмінно.',
    weak: 'Спробуй ще раз. Спершу пройди тренувальний режим.',
    hintOff: 'У цьому режимі підказок немає',
    withoutMarks: {
      assembly: 'Постав кожну деталь на своє місце. Порядок установки й поворот деталей важливі.',
      workplace: 'Розстав монітор, клавіатуру, мишу й колонки так, як вимагають ергономіка та безпека.'
    }
  },
  gamify: {
    eyebrow: 'ГЕЙМІФІКАЦІЯ',
    title: 'Місії та бали',
    lead: 'Чотири місії проходяться по черзі. За точні дії нараховуються бали, а наприкінці ти отримуєш зірки.',
    mission: (index: number) => `Місія ${index} з ${MISSIONS.length}`,
    missions: 'Місії', done: 'Виконано', active: 'Зараз', locked: 'Далі',
    missionDone: 'Місію виконано', points: 'Бали', record: 'Рекорд', newRecord: 'Новий рекорд!',
    heroLine: 'Бали за точні дії · 1–3 зірки в кінці',
    buildResult: 'ЗБІРКУ ЗАВЕРШЕНО', reverseResult: 'РОЗБИРАННЯ ЗАВЕРШЕНО',
    starsHint: 'Зірки: 3 — без помилок, 2 — до трьох помилок, 1 — більше.',
    verdict: (stars: number) => stars === 3
      ? 'Бездоганно! Точні дії й жодної помилки.'
      : stars === 2 ? 'Добре! Кілька неточностей — і буде відмінно.' : 'Є над чим попрацювати. Спробуй ще раз у тренувальному режимі.',
    summary: (score: number, stars: number) => `Балів: ${score}. Зірок: ${stars} з 3.`,
    rulesTitle: 'Як рахуються бали',
    rules: [
      `Збирання: деталь +${POINTS.part} · панель +${POINTS.panel} · зв’язок +${POINTS.wire} · предмет +${POINTS.work} · запуск +${POINTS.boot}`,
      `Розбирання: деталь +${POINTS.part} · зв’язок +${POINTS.wire} · предмет +${POINTS.work} · вимкнення +${POINTS.teardownPower}`,
      `Бриф: готовий комплект під потребу +${POINTS.brief}`,
      `Помилка −${POINTS.slip} · серія з 5 точних дій +${POINTS.combo}`
    ] as string[]
  },
  help: {
    eyebrow: 'ЯК ГРАТИ', title: 'Збери комп’ютер крок за кроком.',
    steps: [
      { number: '01', title: 'Встанови деталі', detail: 'Перетягни деталь у корпус, а на телефоні — вибери деталь і натисни на слот. Деякі деталі ставляться лише після інших. Процесор треба повернути: натисни R або «Повернути 90°».' },
      { number: '02', title: 'З’єднай зв’язки', detail: 'Перейди до «Зв’язків» і натисни на два порти з однаковою літерою. Так ти будуєш шини: дані, PCIe, NVMe і живлення.' },
      { number: '03', title: 'Закрий корпус', detail: 'Коли всі зв’язки на місці, встанови бокову панель. Вона захищає деталі від пилу й дотиків.' },
      { number: '04', title: 'Організуй робоче місце', detail: 'Розстав монітор, клавіатуру, мишу й колонки на позначені місця. Так ти застосуєш правила ергономіки та безпеки.' },
      { number: '05', title: 'Увімкни й досліджуй', detail: 'Натисни кнопку живлення. На екрані — журнал запуску, опис деталей і периферії, рух даних і короткий тест.' },
      { number: '06', title: 'Розбери й збери знову', detail: 'Кнопка «Розібрати ПК» запускає зворотний процес: вимкни живлення, зніми панель, роз’єднай зв’язки, зніми деталі й прибери робоче місце.' }
    ],
    brandCredit: 'Навчальний проєкт · процедурні 3D-моделі',
    safety: 'Демонстраційна модель. Не розбирай справжній комп’ютер без дорослих.',
    footnote: 'Спрощена архітектура: реальний ПК має більше пристроїв і рівнів пам’яті.'
  },
  glossary: {
    eyebrow: 'ДОВІДНИК', title: 'Словничок термінів',
    lead: 'Короткі пояснення понять, які трапляються в лабораторії. Почни вводити слово — список звузиться.',
    search: 'Знайти термін…', clear: 'Очистити пошук', close: 'Закрити',
    empty: 'Нічого не знайдено. Спробуй інше слово або коротший запит.',
    found: (count: number) => `Знайдено термінів: ${count}.`,
    footnote: 'Пояснення спрощені для 7–8 класу. Англійські назви допоможуть упізнавати терміни в описах деталей.'
  },
  safety: {
    eyebrow: 'БЕЗПЕКА', title: 'Правила роботи за комп’ютером',
    lead: 'Комп’ютер безпечний, якщо робоче місце організоване правильно. Перевір себе перед початком роботи.',
    rules: [
      { number: '01', title: 'Постава', detail: 'Спина пряма, спирається на спинку стільця. Стопи повністю на підлозі, коліна під ~90°. Плечі розслаблені, лікті під ~90°, зап’ястки прямі.' },
      { number: '02', title: 'Монітор', detail: 'Верх екрана — на рівні очей, відстань 50–70 см. Екран трохи нахилений назад, без відблисків від вікна чи лампи.' },
      { number: '03', title: 'Освітлення', detail: 'Світло має падати збоку (для правші — зліва), без різких тіней на екрані. Не працюй у повній темряві.' },
      { number: '04', title: 'Перерви', detail: 'Кожні 30–40 хвилин роби перерву на 10–15 хвилин. Правило 20-20-20: кожні 20 хв дивись 20 секунд на предмет за 20 кроків.' },
      { number: '05', title: 'Електрика', detail: 'Розетка має бути заземлена. Не перевантажуй подовжувач, не торкайся проводів мокрими руками, не тягни за кабель.' },
      { number: '06', title: 'Кабелі', detail: 'Прокладай кабелі позаду столу й закріплюй їх, щоб не спіткнутися й не пошкодити роз’єми.' },
      { number: '07', title: 'Їжа та напої', detail: 'Не став воду чи чай поруч із клавіатурою й системним блоком. Рідина всередині корпуса — це коротке замикання.' },
      { number: '08', title: 'Вентиляція', detail: 'Залишай 10–15 см вільного місця навколо корпуса. Не став ПК на килим і не закривай вентиляційні отвори.' },
      { number: '09', title: 'Вага та обережність', detail: 'Системний блок піднімай обережно, краще вдвох. Не відкривай корпус, поки комп’ютер увімкнений.' }
    ],
    checklist: 'Наше робоче місце: монітор на рівні очей, клавіатура й миша поруч, колонки обабіч, кабелі позаду.',
    footnote: 'Правила узагальнені для навчальної лабораторії. Справжній ПК обслуговує дорослий фахівець.'
  },
  steps: {
    assembly: { title: 'Кожна деталь — на своє місце', hint: 'Перетягни деталь до оранжевого контуру. Він показує, куди вона ставиться.', touch: 'Вибери деталь унизу й натисни на оранжевий контур.' },
    wiring: { title: 'З’єднай деталі', hint: 'Порти з однаковою літерою утворюють зв’язок. Чотири зв’язки — і система готова.', touch: 'Натисни «З’єднати» на картці внизу, а тоді — парний порт на корпусі.' },
    ready: { title: 'Закрий корпус', hint: 'Усі деталі й зв’язки на місці. Встанови бокову панель.' },
    workplace: { title: 'Організуй робоче місце', hint: 'Розстав монітор, клавіатуру, мишу й колонки. Орієнтуйся на оранжеві контури та правила безпеки.' },
    workReady: { title: 'Робоче місце готове', hint: 'Усе на своїх місцях. Натисни «Живлення», щоб увімкнути комп’ютер.' },
    projecting: { title: 'Комп’ютер працює', hint: 'Дані вже рухаються всередині. Досліджуй екран праворуч.' }
  },
  teardown: {
    entry: 'Розібрати ПК', eyebrow: 'РОЗБИРАННЯ / REVERSE', progress: 'РОЗІБРАНО',
    remove: 'Зняти', stow: 'Прибрати',
    onCase: 'У корпусі', onTable: 'На столі', disconnected: 'Роз’єднано', stowedLabel: 'Прибрано',
    tips: {
      parts: 'Тягни деталь з корпусу на стіл — або натисни «Зняти». Зворотний порядок: верхні першими.',
      links: 'Роз’єднуй кабелі до того, як знімати деталі.',
      work: 'Поверни монітор, клавіатуру, мишу й колонки на їхні місця.'
    },
    started: { title: 'ПК зібрано й працює', detail: 'Спершу вимкни живлення — кнопка вгорі або на корпусі. Потім зніми бокову панель.' },
    poweredOff: 'Живлення вимкнено. Тепер можна безпечно розібрати корпус.',
    powerFirst: { title: 'Спершу вимкни живлення', detail: 'Під напругою корпус не розбирають.' },
    noPower: { title: 'ПК розібрано', detail: 'Вмикати його будемо після нової збірки.' },
    inspect: { title: (name: string) => `${name} — у корпусі`, detail: 'Потягни деталь з корпусу на стіл — або натисни «Зняти». Порядок важливий.' },
    stowSelected: { title: (name: string) => `${name} — на столі`, detail: 'Натисни «Прибрати», щоб віднести предмет на його місце.' },
    removed: { title: (name: string) => `${name} знято`, detail: 'Деталь на столі. Тепер наступна.' },
    stowed: { title: (name: string) => `${name} прибрано`, detail: 'Ще трохи — і робоче місце вільне.' },
    complete: { title: 'ПК розібрано', detail: 'Усі деталі й предмети на столі. Натисни «Зібрати заново», щоб пройти шлях у зворотному напрямку.' },
    hint: {
      panel: 'Спершу зніми бокову панель.', wire: (name: string) => `Роз’єднай «${name}».`,
      part: (name: string) => `Зніми: ${name}.`, work: (name: string) => `Прибери: ${name}.`
    },
    steps: {
      power: { title: 'Вимкни живлення', hint: 'ПК працює — спершу вимкни його кнопкою вгорі або на корпусі.' },
      panel: { title: 'Зніми бокову панель', hint: 'Панель знімають першою — вона закриває деталі.' },
      wiring: { title: 'Роз’єднай зв’язки', hint: 'Роз’єднуй шини до того, як знімати деталі.' },
      parts: { title: 'Зніми деталі', hint: 'Зворотний порядок: верхні деталі знімають першими. Тягни з корпусу або натискай «Зняти».' },
      work: { title: 'Прибери робоче місце', hint: 'Поверни монітор, клавіатуру, мишу й колонки на їхні місця.' },
      done: { title: 'ПК розібрано', hint: 'Усі елементи на столі. Збери все заново — і повтори шлях.' }
    }
  },
  rules: {
    installation: {
      powered: 'Комп’ютер увімкнений. Спершу вимкни живлення.', installed: 'Ця деталь уже на місці.', seating: 'Деталь стає на місце, зачекай.',
      dependencies: (names: readonly string[]) => `Спочатку встанови: ${names.join(', ')}.`,
      unwiredPanel: 'Спершу з’єднай усі чотири зв’язки: шину даних, PCIe, NVMe і живлення.'
    },
    placement: {
      slot: 'Це не місце для цієї деталі. Придивись до слотів у корпусі ще раз.',
      angle: 'Деталь повернута неправильно. Поверни її на 90°: R на клавіатурі або кнопка «Повернути 90°».'
    },
    connection: {
      powered: 'Спершу вимкни живлення.', samePort: 'Не можна з’єднати порт сам із собою — обери інший.',
      unavailable: 'Порт недоступний: спочатку встанови деталь і відкрий корпус.',
      incompatible: (a: PortId, b: PortId) => `Ці порти не з’єднуються: ${a} (${PORTS[a].name}) і ${b} (${PORTS[b].name}). Потрібні дві однакові літери.`,
      connected: 'Цей зв’язок уже є. Щоб переробити, спочатку роз’єднай його.'
    },
    work: {
      powered: 'Спершу вимкни живлення, щоб пересувати предмети.',
      slot: 'Це не те місце. Постав предмет у оранжевий контур на столі.',
      select: 'Спершу обери предмет унизу — а потім натисни на контур.'
    },
    power: {
      install: (name: string) => `встановити: ${name}`,
      connect: (id: WireId) => `з’єднати: ${WIRES[id].name} (${WIRES[id].ends.join(' ↔ ')})`,
      closeLid: `встановити: ${PARTS.panel.name}`, placeWork: (name: string) => `розставити: ${name}`,
      separator: ' · '
    }
  },
  feedback: {
    initial: { title: 'Почни з материнської плати', detail: 'Вона — основа, до якої кріпляться інші деталі.' },
    controlStart: { title: 'Контрольна спроба', detail: 'Таймер пішов. Збери й увімкни ПК самостійно — помилки записуються.' },
    assemblyLocked: { title: 'Спершу вимкни живлення', detail: 'Поки комп’ютер працює, деталі й зв’язки заблоковані.' },
    installed: 'Деталь на місці. Вимкни живлення й роз’єднай зв’язки, щоб забрати її.',
    rotated: { title: 'Поворот на 90°', detail: 'Золотистий трикутник процесора має збігтися з міткою на сокеті.' },
    placementFailed: 'Ще не тут', seating: 'Стає на місце',
    seated: { title: (name: string) => `${name} — на місці`, panel: 'Панель закрито. Тепер організуй робоче місце.', detail: 'Точне з’єднання — надійна робота.' },
    removalPowered: 'Поки комп’ютер працює, деталі знімати не можна.',
    openLid: { title: 'Спершу відкрий корпус', detail: 'Бокова панель захищає внутрішні деталі.' },
    disconnectFirst: { title: 'Спершу роз’єднай зв’язок', detail: (wire: string, part: string) => `Роз’єднай «${wire}», а потім забирай ${part}.` },
    removeDependent: { title: 'Спершу зніми верхню деталь', detail: (name: string) => `Спочатку зніми: ${name}.` },
    removed: { title: (name: string) => `${name} повернуто на стіл`, detail: 'Тепер її можна повернути й встановити знову.' },
    shutdownFirst: 'Спершу вимкни живлення', wiresLocked: 'Поки комп’ютер працює, зв’язки заблоковані.',
    portUnavailable: { title: 'Порт недоступний', detail: 'Встанови відповідну деталь і відкрий корпус.' },
    portSelected: { title: (id: PortId) => `Обрано ${id} · ${PORTS[id].name}`, detail: 'Тепер натисни на парний порт із тією ж літерою. Escape — скасувати.' },
    connectionFailed: 'Зв’язок не створено', connected: (a: PortId, b: PortId) => `${a} ↔ ${b} — з’єднано`,
    disconnectPowered: 'Поки комп’ютер працює, зв’язки роз’єднувати не можна.',
    removeLid: { title: 'Спершу зніми бокову панель', detail: 'Внутрішні зв’язки захищені панеллю.' },
    disconnected: { title: (name: string) => `«${name}» роз’єднано`, detail: 'Обери два сумісні порти, щоб з’єднати знову.' },
    poweredOff: { title: 'Живлення вимкнено', detail: 'Вентилятори зупинилися. Тепер можна безпечно змінювати збірку.' },
    powerMissing: {
      title: (count: number) => `Поки не можна ввімкнути · бракує ${count}`,
      detail: (first: string, remaining: readonly string[]) => `Спочатку ${first}.${remaining.length ? ' Ще: ' + remaining.join('; ') : ''}`,
      controlDetail: 'Перевір деталі, зв’язки, бокову панель і робоче місце. У контрольному режимі підказок немає.'
    },
    booting: { title: 'Система запускається', detail: 'Індикатор → вентилятори → перевірка деталей → екран' },
    booted: { title: 'Комп’ютер працює', detail: 'Праворуч — екран системи. Досліджуй деталі, периферію, рух даних і тест.' },
    hint: { title: 'Оранжевий контур — місце деталі', detail: (name: string) => `${name}: контур показує слот. Постав деталь туди самостійно.` },
    workplace: { title: 'Організуй робоче місце', detail: 'Монітор, клавіатура, миша й колонки — на позначені місця. Дотримуйся правил ергономіки.' },
    workSelected: { title: (name: string) => `${name} — обрано`, detail: (tip: string) => `${tip} Натисни на оранжевий контур або перетягни предмет.` },
    workPlaced: { title: (name: string) => `${name} — на місці`, detail: 'Гарно! Тепер наступний предмет.', done: 'Робоче місце готове. Можна вмикати живлення.' },
    workSlotFailed: 'Ще не туди', workLocked: { title: 'Спершу вимкни живлення', detail: 'Поки комп’ютер працює, робоче місце змінювати не можна.' },
    mediaError: { title: 'Помилка', detail: '' }, playbackBlocked: { title: 'Помилка', detail: '' }
  }
} as const

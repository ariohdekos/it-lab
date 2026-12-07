export type TechId = 'fdm' | 'sla' | 'sls' | 'slm' | 'mj' | 'bj'
export type FdmType = 'open' | 'closed'
export const FDM_TYPES = {
  open: { name: 'Відкритий · bedslinger', model: 'OPEN 225', detail: 'Головка рухається по X, стіл — по Y; портал піднімається по Z. Котушка зверху, PEI-пластина та два Z-гвинти.' },
  closed: { name: 'Закритий · CoreXY', model: 'CORE 220', detail: 'Головка рухається по XY на карбонових напрямних, стіл опускається по Z. Закрита камера, прозорі панелі та скляні дверцята.' }
} as const
export type QualityId = 'fine' | 'standard' | 'fast'
export type MaterialId = string

export interface Material {
  id: string
  name: string
  detail: string
  color: string
  nozzle?: [number, number]
  bed?: [number, number]
  recommended?: { nozzle: number; bed: number }
}

export interface Quality { name: string; layer: string; factor: number }
export interface TechPrep { id: string; label: string }

export interface Technology {
  id: TechId
  number: string
  short: string
  name: string
  commercial: string
  tagline: string
  steps: string[]
  materialLabel: string
  materialText: string
  materialAction: string
  materialDone: string
  prepTitle: string
  prepText: string
  prepDone: string
  prep: TechPrep[]
  setupTitle: string
  setupText: string
  printingText: string
  hasTemps: boolean
  qualities: Record<QualityId, Quality>
  recommendedQuality: QualityId
  seconds: number
  layer: string
  product: string
  productNote: string
  principle: string
  pros: string
  cons: string
  use: string
  models: string[]
  materials: Material[]
}

const quality = (fine: string, standard: string, fast: string): Record<QualityId, Quality> => ({
  fine: { name: 'Точна', layer: fine, factor: 1.5 },
  standard: { name: 'Стандартна', layer: standard, factor: 1 },
  fast: { name: 'Швидка', layer: fast, factor: .6 }
})

const FDM_MATERIALS: Material[] = [
  {
    id: 'pla', name: 'PLA', detail: 'найпростіший для навчання', color: '#e2763a',
    nozzle: [200, 220], bed: [55, 65], recommended: { nozzle: 210, bed: 60 }
  },
  {
    id: 'petg', name: 'PETG', detail: 'міцний і термостійкий', color: '#3f8f86',
    nozzle: [230, 245], bed: [70, 85], recommended: { nozzle: 235, bed: 75 }
  },
  {
    id: 'abs', name: 'ABS', detail: 'потребує закритого корпусу', color: '#c9c8c0',
    nozzle: [240, 260], bed: [90, 110], recommended: { nozzle: 250, bed: 100 }
  }
]

export const TECHNOLOGIES: Record<TechId, Technology> = {
  fdm: {
    id: 'fdm', number: '01', short: 'FDM', name: 'Матеріальна екструзія',
    commercial: 'Prusa MK4S · Bambu Lab P1S · Creality K1C',
    tagline: 'нитка пластику плавиться в соплі',
    steps: ['Матеріал', 'Стіл', 'Режим', 'Друк'],
    materialLabel: 'Нитка для друку',
    materialText: 'Оберіть пластик. Принтер підставить рекомендовані температури — їх можна змінити перед друком.',
    materialAction: 'Заправити філамент',
    materialDone: 'Філамент заправлено — тепер вирівняйте стіл.',
    prepTitle: 'Вирівняйте стіл',
    prepText: 'Натисніть по черзі на чотири кути стола, підсвічені оранжевим. Рівний стіл — запорука якісного першого шару.',
    prepDone: 'Стіл вирівняно — можна вибирати режим друку.',
    prep: [
      { id: 'corner:0', label: 'Кут 1' }, { id: 'corner:1', label: 'Кут 2' },
      { id: 'corner:2', label: 'Кут 3' }, { id: 'corner:3', label: 'Кут 4' }
    ],
    setupTitle: 'Налаштуйте друк',
    setupText: 'Виберіть висоту шару й перевірте температури сопла та стола.',
    printingText: 'Головка рухається по X, стіл — по Y, а вісь Z піднімає сопло. Ваза росте шар за шаром.',
    hasTemps: true,
    qualities: quality('0,12 мм', '0,2 мм', '0,28 мм'),
    recommendedQuality: 'standard',
    seconds: 12,
    layer: '0,1–0,3 мм',
    product: 'Ваза',
    productNote: 'На дотик видно тонкі шари пластику — класична ознака FDM.',
    principle: 'Сопло видавлює розплавлений пластик і викладає його шар за шаром.',
    pros: 'Дешево, просто, міцні великі деталі.',
    cons: 'Дрібні деталі й дуже гладка поверхня — складно.',
    use: 'Прототипи, корпуси, побутові деталі.',
    models: ['Bambu Lab P1S', 'Prusa MK4S', 'Creality K1C'],
    materials: FDM_MATERIALS
  },
  sla: {
    id: 'sla', number: '02', short: 'SLA · LCD', name: 'Фотополімеризація у ванні',
    commercial: 'Formlabs Form 4 · Elegoo Mars 5 Ultra · Anycubic Photon Mono M7',
    tagline: 'рідка смола твердне під дією світла',
    steps: ['Смола', 'Платформа', 'Режим', 'Друк'],
    materialLabel: 'Фотополімерна смола',
    materialText: 'Смола твердне лише там, де її засвітив лазер або LCD-екран. Різні смоли дають різні властивості.',
    materialAction: 'Залити смолу у ванну',
    materialDone: 'Смолу залито — перевірте платформу й маску екрана.',
    prepTitle: 'Підготуйте платформу',
    prepText: 'Перевірте рівень платформи, чистоту ванни та маску LCD-екрана — від цього залежить точність дрібних деталей.',
    prepDone: 'Платформа готова — виберіть висоту шару.',
    prep: [
      { id: 'level', label: 'Вирівняти платформу' },
      { id: 'vat', label: 'Перевірити ванну' },
      { id: 'mask', label: 'Перевірити маску екрана' }
    ],
    setupTitle: 'Виберіть висоту шару',
    setupText: 'Чим тонший шар, тим гладша поверхня, але довше друк. Для мініатюр беріть 0,025–0,05 мм.',
    printingText: 'Платформа повільно піднімається, а LCD-екран засвічує наступний шар смоли крізь прозоре дно ванни.',
    hasTemps: false,
    qualities: quality('0,025 мм', '0,05 мм', '0,1 мм'),
    recommendedQuality: 'fine',
    seconds: 14,
    layer: '0,025–0,1 мм',
    product: 'Мініатюра',
    productNote: 'Гладка поверхня й дрібні деталі — те, за що цінують SLA.',
    principle: 'Лазер або LCD-екран засвічує рідку смолу, і вона твердне шар за шаром.',
    pros: 'Гладка поверхня й дуже висока деталізація.',
    cons: 'Крихкість, промивання й дозасвічування, смола подразнює шкіру.',
    use: 'Мініатюри, ювелірні ливарні моделі, стоматологія.',
    models: ['Formlabs Form 4', 'Elegoo Mars 5 Ultra', 'Anycubic Photon Mono M7'],
    materials: [
      { id: 'resin-gray', name: 'Сіра смола', detail: 'універсальна для мініатюр', color: '#b7b5ad' },
      { id: 'resin-clear', name: 'Прозора смола', detail: 'для лінз і прозорих деталей', color: '#cfe0e6' },
      { id: 'resin-tough', name: 'Міцна смола', detail: 'імітує ABS і тримає удари', color: '#8d9a7b' }
    ]
  },
  sls: {
    id: 'sls', number: '03', short: 'SLS', name: 'Селективне лазерне спікання',
    commercial: 'Formlabs Fuse 1+ · EOS P 770 · EOS P3 NEXT',
    tagline: 'лазер спікає полімерний порошок',
    steps: ['Порошок', 'Камера', 'Режим', 'Друк'],
    materialLabel: 'Полімерний порошок',
    materialText: 'Нейлоновий порошок спікається лазером. Деталь лежить у порошку, тому підтримки їй не потрібні.',
    materialAction: 'Засипати порошок',
    materialDone: 'Порошок засипано — прогрійте камеру й платформу.',
    prepTitle: 'Підготуйте камеру',
    prepText: 'Прогрійте камеру, розрівняйте порошок і підігрійте платформу — холодний порошок дає нерівні шари.',
    prepDone: 'Камера готова — можна запускати лазер.',
    prep: [
      { id: 'warm', label: 'Прогріти камеру' },
      { id: 'powder', label: 'Розрівняти порошок' },
      { id: 'plate', label: 'Підігріти платформу' }
    ],
    setupTitle: 'Налаштуйте спікання',
    setupText: 'Товщина шару для SLS — близько 0,1 мм. Швидший режим економить порошок і час.',
    printingText: 'Лазер спікає полімерний порошок, а валик наносить новий шар. Підтримки не потрібні — деталь тримає порошок.',
    hasTemps: false,
    qualities: quality('0,08 мм', '0,1 мм', '0,12 мм'),
    recommendedQuality: 'standard',
    seconds: 18,
    layer: '≈ 0,1 мм',
    product: 'Шестерня',
    productNote: 'Міцна функціональна деталь без підтримок — типова робота SLS.',
    principle: 'Лазер спікає полімерний порошок; деталь лежить у порошку, тому підтримки не потрібні.',
    pros: 'Підтримки не потрібні, міцні функціональні деталі.',
    cons: 'Дороге обладнання, шорстка поверхня, очищення від порошку.',
    use: 'Шестерні, корпуси, дрібні серії, дрони.',
    models: ['Formlabs Fuse 1+', 'EOS P 770', 'EOS P3 NEXT'],
    materials: [
      { id: 'pa12', name: 'PA12', detail: 'нейлон для функціональних деталей', color: '#e6e3da' },
      { id: 'pa11', name: 'PA11', detail: 'гнучкіший нейлон', color: '#c7c2b5' },
      { id: 'tpu-powder', name: 'TPU-порошок', detail: 'гумові демпфери', color: '#7f877f' }
    ]
  },
  slm: {
    id: 'slm', number: '04', short: 'SLM · DMLS', name: 'Селективне лазерне плавлення металу',
    commercial: 'EOS M 290 · Renishaw RenAM 500Q · Arcam EBM Spectra H',
    tagline: 'лазер сплавляє металевий порошок',
    steps: ['Порошок', 'Атмосфера', 'Режим', 'Друк'],
    materialLabel: 'Металевий порошок',
    materialText: 'Титан, алюміній або сталь плавляться лазером у суцільний метал. Потрібен захисний газ.',
    materialAction: 'Засипати металевий порошок',
    materialDone: 'Порошок засипано — продуйте камеру аргоном.',
    prepTitle: 'Підготуйте атмосферу',
    prepText: 'Кисень у камері псує метал, тому камеру продувають аргоном і перевіряють його рівень.',
    prepDone: 'Атмосфера готова — можна плавити метал.',
    prep: [
      { id: 'argon', label: 'Продути аргоном' },
      { id: 'oxygen', label: 'Перевірити кисень' },
      { id: 'plate', label: 'Підігріти платформу' }
    ],
    setupTitle: 'Налаштуйте плавлення',
    setupText: 'Метал плавлять тонкими шарами 0,02–0,06 мм. Тонший шар — точніші внутрішні канали.',
    printingText: 'Лазер сплавляє металевий порошок у суцільний метал, а платформа опускається під новий шар.',
    hasTemps: false,
    qualities: quality('0,02 мм', '0,04 мм', '0,06 мм'),
    recommendedQuality: 'standard',
    seconds: 20,
    layer: '0,02–0,06 мм',
    product: 'Імплант',
    productNote: 'Справжній метал і складні внутрішні канали — для медицини й авіації.',
    principle: 'Лазер або електронний промінь сплавляє металевий порошок у суцільний метал.',
    pros: 'Справжні металеві деталі зі складними внутрішніми каналами.',
    cons: 'Дуже дорого, потрібні захисний газ і постобробка.',
    use: 'Авіація, імпланти, промисловість.',
    models: ['EOS M 290', 'Renishaw RenAM 500Q', 'Arcam EBM Spectra H'],
    materials: [
      { id: 'ti', name: 'Титан Ti-6Al-4V', detail: 'легкий і біосумісний', color: '#b9bec3' },
      { id: 'al', name: 'Алюміній AlSi10Mg', detail: 'легкий для корпусів', color: '#d3d6d8' },
      { id: 'steel', name: 'Сталь 316L', detail: 'міцна й корозійностійка', color: '#a9a9a4' }
    ]
  },
  mj: {
    id: 'mj', number: '05', short: 'Material Jetting', name: 'Струминне нанесення фотополімеру',
    commercial: 'Stratasys J850 · ProJet MJP 2500 · Flashforge CJ270',
    tagline: 'головка розпилює краплі фотополімеру',
    steps: ['Фотополімер', 'Головка', 'Режим', 'Друк'],
    materialLabel: 'Фотополімер',
    materialText: 'Головка, як у струминного принтера, наносить краплі рідкого фотополімеру, а УФ-лампа одразу його затверджує.',
    materialAction: 'Заправити фотополімер',
    materialDone: 'Матеріал заправлено — перевірте головку та УФ-лампу.',
    prepTitle: 'Підготуйте головку',
    prepText: 'Прочистіть сопла, перевірте подачу матеріалу й зробіть тестовий відбиток — так кольори ляжуть рівно.',
    prepDone: 'Головка готова — виберіть висоту шару.',
    prep: [
      { id: 'nozzles', label: 'Прочистити сопла' },
      { id: 'feed', label: 'Перевірити подачу' },
      { id: 'test', label: 'Тестовий відбиток' }
    ],
    setupTitle: 'Налаштуйте кольоровий друк',
    setupText: 'Material Jetting дає найтонші шари 0,015–0,025 мм і сотні тисяч кольорів в одній деталі.',
    printingText: 'Головка наносить краплі фотополімеру, а УФ-лампа затверджує кожен шар. Кольори змішуються просто в головці.',
    hasTemps: false,
    qualities: quality('0,015 мм', '0,02 мм', '0,025 мм'),
    recommendedQuality: 'fine',
    seconds: 16,
    layer: '0,015–0,025 мм',
    product: 'Кольоровий макет',
    productNote: 'Кілька матеріалів і кольорів в одній деталі — фірмова можливість PolyJet.',
    principle: 'Головка, як у струминного принтера, наносить краплі рідкого фотополімеру, а УФ-лампа одразу його затверджує.',
    pros: 'Сотні тисяч кольорів і кілька матеріалів в одній деталі.',
    cons: 'Дорогі матеріали й обладнання, крихкість, повільний друк.',
    use: 'Кольорові прототипи, медичні моделі, презентаційні макети.',
    models: ['Stratasys J850', 'ProJet MJP 2500', 'Flashforge CJ270'],
    materials: [
      { id: 'mj-rigid', name: 'Жорсткий фотополімер', detail: 'точні гладкі моделі', color: '#e7d8c8' },
      { id: 'mj-flex', name: 'Гнучкий фотополімер', detail: 'гумові шарніри', color: '#d7b46a' },
      { id: 'mj-clear', name: 'Прозорий фотополімер', detail: 'для макетів і лінз', color: '#cfdde3' }
    ]
  },
  bj: {
    id: 'bj', number: '06', short: 'Binder Jetting', name: 'Струминне склеювання порошку',
    commercial: 'voxeljet VX1000 · Desktop Metal Shop System · HP Metal Jet S100',
    tagline: 'сполучник склеює шар порошку',
    steps: ['Порошок', 'Сполучник', 'Режим', 'Друк'],
    materialLabel: 'Порошок',
    materialText: 'Пісок, гіпс або металевий порошок склеюється рідким сполучником. Деталь «виростає» в порошку.',
    materialAction: 'Засипати порошок',
    materialDone: 'Порошок засипано — заправте сполучник.',
    prepTitle: 'Підготуйте сполучник',
    prepText: 'Заправте головку сполучником і вирівняйте валиком поверхню порошку — шар має бути рівним.',
    prepDone: 'Головка готова — можна друкувати.',
    prep: [
      { id: 'binder', label: 'Заправити сполучник' },
      { id: 'roller', label: 'Вирівняти валиком' },
      { id: 'head', label: 'Перевірити головку' }
    ],
    setupTitle: 'Налаштуйте друк',
    setupText: 'Шар порошку близько 0,1 мм. Після друку деталь просочують або спікають — «зелена» деталь крихка.',
    printingText: 'Головка розпилює сполучник на шар порошку — деталь «виростає» в порошку, підтримки не потрібні.',
    hasTemps: false,
    qualities: quality('0,08 мм', '0,1 мм', '0,12 мм'),
    recommendedQuality: 'standard',
    seconds: 18,
    layer: '≈ 0,1 мм',
    product: 'Ливарна форма',
    productNote: 'Велика деталь у порошку без підтримок — типова робота binder jetting.',
    principle: 'Головка розпилює сполучник на шар порошку — деталь «виростає» в порошку.',
    pros: 'Великі деталі, підтримки не потрібні, дешевий пісок для форм.',
    cons: 'Крихка «зелена» деталь, потрібне просочення або спікання.',
    use: 'Ливарні форми, гіпсові макети, металеві деталі.',
    models: ['voxeljet VX1000', 'Desktop Metal Shop System', 'HP Metal Jet S100'],
    materials: [
      { id: 'sand', name: 'Пісок', detail: 'дешевий матеріал для ливарних форм', color: '#d8c39b' },
      { id: 'gypsum', name: 'Гіпс', detail: 'білі архітектурні макети', color: '#efe9dd' },
      { id: 'metal-powder', name: 'Металевий порошок', detail: 'деталі після спікання', color: '#9aa0a6' }
    ]
  }
}

export const TECH_IDS: TechId[] = ['fdm', 'sla', 'sls', 'slm', 'mj', 'bj']
export const MATERIALS: Record<string, Material> = Object.fromEntries(FDM_MATERIALS.map(m => [m.id, m]))

export const LAYERS = 26
export const POINTS = { prep: 30, print: 70, slip: 5 }

export const COPY3D = {
  brand: 'ІТ-лабораторія',
  edition: 'Лабораторія 02 · 3D-друк',
  hero: {
    eyebrow: '3D-лабораторія · 7–8 клас',
    titleFirst: 'Обери',
    titleEm: 'технологію друку',
    lead: 'Шість технологій — один принцип: деталь росте шар за шаром. Обери принтер, підготуй його й надрукуй модель.',
    picker: 'Технологія',
    start: 'Почати підготовку',
    note: 'Демонстраційні симуляції за матеріалами уроку'
  },
  facts: {
    principle: 'Принцип',
    layer: 'Шар',
    pros: 'Плюси',
    cons: 'Мінуси',
    use: 'Де застосовують',
    models: 'Приклади принтерів'
  },
  material: {
    title: 'Оберіть матеріал',
    done: 'Матеріал заправлено.'
  },
  prep: {
    progress: (done: number, total: number) => `Виконано ${done} з ${total}`,
    action: 'Виконати'
  },
  setup: {
    title: 'Налаштуйте режим',
    quality: 'Якість друку',
    layerLabel: 'Шар',
    nozzle: 'Сопло, °C',
    bed: 'Стіл, °C',
    recommended: 'Рекомендовані',
    ok: 'Параметри в нормі — можна друкувати.',
    start: 'Почати друк',
    blocked: 'Спочатку виставте температури в робочий діапазон.',
    range: (name: string, nozzle: [number, number], bed: [number, number]) =>
      `Для ${name}: сопло ${nozzle[0]}–${nozzle[1]} °C, стіл ${bed[0]}–${bed[1]} °C`,
    tempHint: (name: string) => `${name}: температура підставлена автоматично, її можна змінити.`
  },
  printing: {
    title: 'Друк триває',
    layer: (layer: number, total: number) => `Шар ${layer} із ${total}`,
    left: (seconds: number) => `≈ ${seconds} с`,
    cancel: 'Зупинити друк',
    cancelled: 'Друк скасовано — перевірте налаштування й спробуйте ще раз.'
  },
  done: {
    eyebrow: 'Готово',
    title: 'Модель надруковано',
    score: 'балів',
    starsHint: 'Три зірки — без жодної невдалої спроби друку.',
    again: 'Надрукувати ще',
    switch: 'Обрати іншу технологію',
    hub: 'Інші лабораторії'
  },
  footer: {
    left: 'Демонстраційна модель — не запускайте справжній принтер без нагляду дорослих',
    right: 'Перетягніть сцену, щоб обертати · колесо — масштаб'
  },
  fallback: 'Не вдалося запустити 3D-сцену. Спробуйте браузер із підтримкою WebGL 2.'
}
export type MaterialId = 'pla' | 'petg' | 'abs'
export type SpeedId = 'standard' | 'fast'

export interface Material {
  name: string
  detail: string
  nozzle: [number, number]
  bed: [number, number]
  recommended: { nozzle: number; bed: number }
  color: string
}

export const MATERIALS: Record<MaterialId, Material> = {
  pla: {
    name: 'PLA', detail: 'найпростіший для навчання',
    nozzle: [200, 220], bed: [55, 65], recommended: { nozzle: 210, bed: 60 },
    color: '#e2763a'
  },
  petg: {
    name: 'PETG', detail: 'міцний і термостійкий',
    nozzle: [230, 245], bed: [70, 85], recommended: { nozzle: 235, bed: 75 },
    color: '#3f8f86'
  },
  abs: {
    name: 'ABS', detail: 'потребує закритого корпусу',
    nozzle: [240, 260], bed: [90, 110], recommended: { nozzle: 250, bed: 100 },
    color: '#c9c8c0'
  }
}
export const MATERIAL_IDS: MaterialId[] = ['pla', 'petg', 'abs']

export const SPEEDS: Record<SpeedId, { name: string; detail: string; factor: number }> = {
  standard: { name: 'Стандартна', detail: 'якісніші шари', factor: 1 },
  fast: { name: 'Швидка', detail: 'менше часу, грубіші шари', factor: .55 }
}

export const LAYERS = 26
export const PRINT_SECONDS = 12

export const POINTS = { filament: 10, level: 20, settings: 25, print: 45, slip: 5 }

export const COPY3D = {
  brand: 'ІТ-лабораторія',
  edition: '3D-01',
  product: 'FDM',
  hero: {
    eyebrow: '3D-лабораторія · 8 клас',
    title: 'Надрукуй першу модель',
    lead: 'Заправ філамент, вирівняй стіл і налаштуй температури. Далі принтер надрукує вазу шар за шаром — як справжній.',
    start: 'Почати підготовку',
    specs: ['4 етапи', '3 матеріали', '26 шарів']
  },
  steps: ['Філамент', 'Стіл', 'Режим', 'Друк'],
  filament: {
    title: 'Заправте філамент',
    text: 'Котушка стоїть праворуч від принтера. Натисніть на неї, щоб протягнути нитку до екструдера.',
    action: 'Заправити філамент',
    done: 'Філамент заправлено — тепер вирівняйте стіл.'
  },
  level: {
    title: 'Вирівняйте стіл',
    text: 'Натисніть по черзі на чотири кути стола, підсвічені оранжевим. Рівний стіл — запорука якісного першого шару.',
    progress: (done: number) => `Вирівняно ${done} з 4 кутів`,
    done: 'Стіл вирівняно — можна вибирати режим друку.'
  },
  settings: {
    title: 'Налаштуйте друк',
    text: 'Виберіть матеріал і перевірте температури. Кнопка «Рекомендовані» підставить безпечні значення.',
    material: 'Матеріал',
    nozzle: 'Сопло, °C',
    bed: 'Стіл, °C',
    recommended: 'Рекомендовані',
    speed: 'Швидкість',
    range: (name: string, nozzle: [number, number], bed: [number, number]) =>
      `Для ${name}: сопло ${nozzle[0]}–${nozzle[1]} °C, стіл ${bed[0]}–${bed[1]} °C`,
    ok: 'Температури в нормі — можна друкувати.',
    start: 'Почати друк',
    blocked: 'Спочатку виставте температури в робочий діапазон.'
  },
  printing: {
    title: 'Друк триває',
    text: 'Принтер рухає стіл по осі Y, а головку — по X. Висоту шару задає вісь Z.',
    layer: (layer: number, total: number) => `Шар ${layer} із ${total}`,
    left: (seconds: number) => `≈ ${seconds} с`,
    cancel: 'Зупинити друк',
    cancelled: 'Друк скасовано — перевірте налаштування й спробуйте ще раз.'
  },
  done: {
    eyebrow: 'Готово',
    title: 'Модель надруковано',
    text: 'Ваза готова. У реальному житті її знімають зі стола після охолодження.',
    score: 'балів',
    starsHint: 'Три зірки — без жодної невдалої спроби друку.',
    again: 'Надрукувати ще',
    hub: 'Інші лабораторії'
  },
  footer: {
    left: 'Демонстраційна модель — не запускайте справжній принтер без нагляду дорослих',
    right: 'Перетягніть сцену, щоб обертати · колесо — масштаб'
  },
  fallback: 'Не вдалося запустити 3D-сцену. Спробуйте браузер із підтримкою WebGL 2.'
}
export type PaperKind = 'matrix' | 'inkjet' | 'laser' | 'plotter'
export type PaperPhase = 'intro' | 'setup' | 'load' | 'printing' | 'cut' | 'cutting' | 'done'
export const PAPER_DEVICES = {
  matrix: {
    name: 'Матричний', subtitle: 'Голки · фарбувальна стрічка', model: 'DOT 24',
    principle: 'Голки каретки б’ють по фарбувальній стрічці й залишають точки на папері. Вал і тракторні зірочки просувають безперервний носій.',
    task: 'Надрукуйте текстову накладну на перфорованому папері.',
    media: ['Перфорований папір', 'Самокопіювальний комплект', 'Глянцевий фотопапір'], valid: [0, 1], formats: ['210 × 297 мм'],
    prep: ['Надіти перфорацію на штифти', 'Зафіксувати тракторні притиски', 'Перевірити фарбувальну стрічку'],
    parts: ['Тракторна подача', 'Гумовий вал', 'Каретка з 24 голками', 'Фарбувальна стрічка'],
    cycle: ['Голки переносять фарбу зі стрічки точками.', 'Каретка друкує рядки, трактор подає папір.', 'Готова накладна виходить із принтера.'],
    warning: 'Фотопапір не підходить для цього тракту. Оберіть перфорований папір або самокопіювальний комплект.',
    result: 'Накладну надруковано', fact: 'Ударний друк дає змогу отримати кілька копій на самокопіювальному комплекті. Він шумніший і повільніший за сучасний офісний друк.'
  },
  inkjet: {
    name: 'Струменевий', subtitle: 'Inkjet · рідке чорнило', model: 'INK 4',
    principle: 'Сопла друкувальної головки викидають мікрокраплі чорнила. Каретка рухається вздовж напрямної, а ролики подають папір між проходами.',
    task: 'Надрукуйте кольорову навчальну листівку.',
    media: ['Офісний папір 80 г/м²', 'Фотопапір для inkjet', 'Плівка лише для лазера'], valid: [0, 1], formats: ['A4 · 210 × 297 мм'],
    prep: ['Вставити папір у задній лоток', 'Підвести бічні напрямні', 'Перевірити картриджі CMYK'],
    parts: ['Задній лоток', 'Напрямна та ремінь', 'Каретка з картриджами CMYK', 'Ролики подачі'],
    cycle: ['Ролики захоплюють аркуш.', 'Каретка наносить краплі чорнила проходами.', 'Відбиток виходить; чорнилу потрібен час для висихання.'],
    warning: 'Плівка лише для лазера не має потрібного покриття для чорнила. Оберіть папір або фотопапір для inkjet.',
    result: 'Листівку надруковано', fact: 'CMYK — блакитне, пурпурове, жовте та чорне чорнило. Якісний режим додає проходи головки: друк довший, переходи кольору плавніші.'
  },
  laser: {
    name: 'Лазерний / LED', subtitle: 'Тонер · фотобарабан · нагрів', model: 'PAGE L',
    principle: 'Лазер або лінійка LED створює електростатичне зображення на фотобарабані. Блок проявлення додає тонер, а термоблок закріплює його на папері.',
    task: 'Надрукуйте чітку чорно-білу пам’ятку формату A4.',
    media: ['Офісний папір 80 г/м²', 'Папір для лазера 120 г/м²', 'Фотопапір лише для inkjet'], valid: [0, 1], formats: ['A4 · 210 × 297 мм'],
    prep: ['Завантажити папір у касету', 'Виставити напрямні A4', 'Перевірити тонер і закрити касету'],
    parts: ['Касета та ролик захоплення', 'LED-лінійка над барабаном', 'Фотобарабан і блок проявлення', 'Термоблок із двома валами'],
    cycle: ['LED-лінійка експонує заряджений фотобарабан.', 'Тонер проявляє зображення й переноситься на аркуш.', 'Нагрітий вал і притиск закріплюють тонер.'],
    warning: 'Покриття фотопаперу для inkjet може пошкодитися у термоблоці. Використовуйте носій, дозволений для лазерного друку.',
    result: 'Пам’ятку надруковано', fact: 'У моделі показано LED-лінійку. Лазерний варіант сканує барабан променем, але проявлення, перенесення тонера й термозакріплення мають той самий принцип.'
  },
  plotter: {
    name: 'Широкоформатний плоттер', subtitle: 'Рулон · струменеві головки · різак', model: 'WIDE 610',
    principle: 'Сучасний струменевий плоттер друкує великий відбиток на рулоні. Каретка проходить усю ширину носія, ролики відміряють довжину, різак відділяє готовий аркуш.',
    task: 'Надрукуйте план майстерні на рулоні шириною 610 мм.',
    media: ['Рулон креслярського паперу', 'Рулон матового паперу inkjet', 'Рулон термопаперу'], valid: [0, 1], formats: ['A2 · 420 × 594 мм', 'A1 · 594 × 841 мм'],
    prep: ['Закріпити рулон на шпинделі', 'Провести край під притискними роликами', 'Вирівняти край і перевірити натяг'],
    parts: ['Рулон на шпинделі', 'Напрямна та каретка CMYK', 'Притискні ролики', 'Поперечний різак і кошик'],
    cycle: ['Рулон розмотується під притискними роликами.', 'Каретка друкує план смугами на всю ширину.', 'Подача відміряє вибрану довжину перед обрізанням.'],
    warning: 'Цей плоттер використовує чорнило, а не термоголовку. Оберіть креслярський або матовий папір для inkjet.',
    result: 'План надруковано й обрізано', fact: 'На відміну від звичайного принтера A4, цей плоттер працює з широким рулоном, великими форматами й автоматичним обрізанням. Він також струменевий; історичні перові плоттери креслять лінії пером.'
  }
} as const
export const PAPER_QUALITIES = ['Чернетка', 'Стандарт', 'Висока якість'] as const
export interface PaperState {
  kind: PaperKind; phase: PaperPhase; media: number; format: number; quality: number
  prepared: number; progress: number; cutProgress: number; errors: number; message: string
}
export type PaperAction = { type: 'reset' | 'start' | 'confirm' | 'print' | 'cut' } |
  { type: 'kind'; value: PaperKind } | { type: 'media' | 'format' | 'quality' | 'prepare' | 'progress' | 'cutProgress'; value: number }
export const initialPaper = (kind: PaperKind = 'matrix'): PaperState => ({ kind, phase: 'intro', media: 0, format: 0, quality: 1, prepared: 0, progress: 0, cutProgress: 0, errors: 0, message: '' })
export const paperScore = (s: PaperState) => Math.max(0, 100 - s.errors * 5)
export const paperStars = (s: PaperState) => s.errors === 0 ? 3 : s.errors < 3 ? 2 : 1
export const paperDuration = (s: PaperState) => [10, 15, 21][s.quality] * (s.kind === 'plotter' && s.format === 1 ? 1.4 : 1)
export function paperReducer(s: PaperState, a: PaperAction): PaperState {
  const d = PAPER_DEVICES[s.kind]
  if (a.type === 'reset') return initialPaper(s.kind)
  if (a.type === 'kind') return s.phase === 'intro' && s.kind !== 'plotter' && a.value !== 'plotter' ? initialPaper(a.value) : s
  if (a.type === 'start') return s.phase === 'intro' ? { ...s, phase: 'setup' } : s
  if (a.type === 'media' || a.type === 'format' || a.type === 'quality') {
    const length = a.type === 'media' ? d.media.length : a.type === 'format' ? d.formats.length : 3
    return s.phase === 'setup' && Number.isInteger(a.value) && a.value >= 0 && a.value < length ? { ...s, [a.type]: a.value, message: '' } : s
  }
  if (a.type === 'confirm' && s.phase === 'setup') return (d.valid as readonly number[]).includes(s.media)
    ? { ...s, phase: 'load', message: '' } : { ...s, errors: s.errors + 1, message: d.warning }
  if (a.type === 'prepare' && s.phase === 'load') {
    if (a.value < s.prepared || !Number.isInteger(a.value) || a.value >= d.prep.length) return s
    return a.value === s.prepared ? { ...s, prepared: s.prepared + 1, message: '' }
      : { ...s, errors: s.errors + 1, message: 'Спочатку виконайте попередню операцію: носій має бути закріплений і вирівняний.' }
  }
  if (a.type === 'print' && s.phase === 'load') return s.prepared === d.prep.length ? { ...s, phase: 'printing', message: '' }
    : { ...s, errors: s.errors + 1, message: 'Перед друком виконайте всі три кроки підготовки.' }
  if (a.type === 'progress' && s.phase === 'printing' && Number.isFinite(a.value)) {
    const progress = Math.max(s.progress, Math.min(1, a.value))
    return { ...s, progress, phase: progress === 1 ? s.kind === 'plotter' ? 'cut' : 'done' : 'printing' }
  }
  if (a.type === 'cut' && s.phase === 'cut') return { ...s, phase: 'cutting' }
  if (a.type === 'cutProgress' && s.phase === 'cutting' && Number.isFinite(a.value)) {
    const cutProgress = Math.max(s.cutProgress, Math.min(1, a.value))
    return { ...s, cutProgress, phase: cutProgress === 1 ? 'done' : 'cutting' }
  }
  return s
}

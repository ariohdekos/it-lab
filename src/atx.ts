export const ATX_STEPS = [
  { id: 'safe', title: 'Підготувати корпус', hint: 'Від’єднай мережевий кабель, вимкни БЖ. Зніми бокову панель. Працюй на сухому столі з антистатичним захистом.' },
  { id: 'standoffs', title: 'Встановити стійки ATX', hint: 'Дев’ять стійок — лише навпроти монтажних отворів плати. Зайва стійка може спричинити коротке замикання.' },
  { id: 'psu', title: 'Закріпити блок живлення', hint: 'Встанови БЖ у нижній відсік, вентилятором до нижнього фільтра. Закріпи чотирма гвинтами. До розетки ще не підключай.' },
  { id: 'board', title: 'Закріпити материнську плату', hint: 'Сумісти задні порти з отвором корпуса та отвори ATX зі стійками. Затягни гвинти без надмірного зусилля.' },
  { id: 'cpu', title: 'Встановити CPU', hint: 'Відкрий притиск сокета, сумісти трикутні мітки, поклади процесор без зусилля й закрий притиск. Не торкайся контактів.' },
  { id: 'ram', title: 'Встановити RAM у A2/B2', hint: 'Сумісти ключ DDR5 зі слотом. Натисни рівномірно до закриття засувок. Для двох модулів використовуй A2 і B2.' },
  { id: 'm2', title: 'Закріпити M.2 NVMe', hint: 'Встав M.2 2280 під кутом у роз’єм, опусти на стійку й закріпи гвинтом. Окремі кабелі живлення та даних не потрібні.' },
  { id: 'paste', title: 'Нанести термопасту', hint: 'Зніми захисну плівку з основи кулера. Нанеси невелику краплю пасти на теплорозподільник CPU; не додавай її поверх заводського шару.' },
  { id: 'cooler', title: 'Закріпити кулер', hint: 'Притисни основу до CPU й затягуй кріплення навхрест. Радіатор не торкається RAM; вентилятор спрямовує повітря до задньої стінки.' },
  { id: 'fan', title: 'Підключити CPU_FAN', hint: 'Підключи 4-pin вентилятора до CPU_FAN. Кабель не повинен потрапляти до лопатей.' },
  { id: 'hdd', title: 'Закріпити HDD 3.5″ у кошику', hint: 'Основний диск для даних — HDD 2 ТБ. Поклади його горизонтально на напрямні 3,5-дюймового кошика внизу корпуса, SATA-роз’ємами до БЖ. Закріпи бічними гвинтами.' },
  { id: 'sata', title: 'Закріпити SSD на майданчику 2.5″', hint: 'Додатковий SATA SSD 1 ТБ кріпиться вертикально на окремому майданчику бічного лонжерона, вище кошика HDD. Сумісти отвори салазок і закріпи бічні гвинти. SSD не займає кошик 3.5″.' },
  { id: 'gpu', title: 'Встановити відеокарту', hint: 'Зніми дві заглушки розширення. Встав карту в PCIe ×16 до фіксації засувки, прикрути планку до корпуса.' },
  { id: 'atx24', title: 'Підключити ATX 24-pin', hint: 'Проведи кабель БЖ за піддоном і підключи широкий 24-pin до правого краю плати до фіксації засувки.' },
  { id: 'eps', title: 'Підключити CPU EPS 8-pin', hint: 'Підключи кабель CPU 4+4 до верхнього краю плати. EPS і PCIe 6+2 не взаємозамінні — перевір напис CPU.' },
  { id: 'pcie', title: 'Підключити PCIe 6+2-pin', hint: 'Підключи кабель PCIe від БЖ до відеокарти. Не використовуй EPS і не перегинай провід біля роз’єму.' },
  { id: 'sataCable', title: 'Підключити SATA до HDD і SSD', hint: 'До кожного диска підключи 7-pin SATA data від окремого порту плати та 15-pin SATA power від БЖ. HDD — внизу в кошику, SSD — вище на лонжероні. Сумісти L-ключі; кінці кабелів мають бути в роз’ємах.' },
  { id: 'front', title: 'Підключити передню панель', hint: 'За схемою плати під’єднай PWR_SW, RESET, LED, USB і HD_AUDIO. Для LED важлива полярність; для кнопок — ні.' },
  { id: 'manage', title: 'Закріпити кабелі', hint: 'Натисни кожен із семи джгутів або його кнопку: кабель ляже в канал, липучка замкнеться. Залиш запас біля роз’ємів. Кришка каналу закриється лише після всіх фіксацій.' },
  { id: 'panel', title: 'Закрити корпус', hint: 'Перевір усі засувки й гвинти. Встанови бокову панель; кабелі залишаються всередині, поза її площиною.' },
  { id: 'boot', title: 'Перший запуск · POST', hint: 'Підключи монітор до відеокарти, клавіатуру та мережевий кабель. Увімкни БЖ і PWR. Перевір POST, пам’ять, диски та CPU_FAN у UEFI.' }
] as const
export type AtxId = typeof ATX_STEPS[number]['id']
export type AtxMode = 'learn' | 'train' | 'control'
export const ATX_BUNDLES = [
  { id: 'atx24', label: 'ATX 24-pin' },
  { id: 'eps', label: 'CPU EPS 8-pin' },
  { id: 'pcie', label: 'GPU PCIe 6+2' },
  { id: 'sataPower', label: 'SSD · живлення' },
  { id: 'sataData', label: 'SSD · SATA дані' },
  { id: 'hddPower', label: 'HDD · живлення' },
  { id: 'hddData', label: 'HDD · SATA дані' }
] as const
export type AtxBundle = typeof ATX_BUNDLES[number]['id']
export type AtxState = { phase: 'intro' | 'build' | 'done' | 'strip'; completed: AtxId[]; secured: AtxBundle[]; mode: AtxMode; errors: number; startedAt: number | null; finishedAt: number | null; message: string }
export const atxInitial = (mode: AtxMode = 'learn'): AtxState => ({ phase: 'intro', completed: [], secured: [], mode, errors: 0, startedAt: null, finishedAt: null, message: '' })
export function atxSecure(s: AtxState, id: AtxBundle, now: number): AtxState {
  if (s.phase !== 'build' || atxNext(s) !== 'manage' || s.secured.includes(id)) return s
  const secured = [...s.secured, id]
  const updated = { ...s, secured, message: `Зафіксовано ${secured.length}/${ATX_BUNDLES.length}: ${ATX_BUNDLES.find(b => b.id === id)!.label}.` }
  return secured.length === ATX_BUNDLES.length ? atxAct(updated, 'manage', now) : updated
}
export function atxNext(s: AtxState): AtxId | undefined { return s.phase === 'strip' ? s.completed.at(-1) : ATX_STEPS[s.completed.length]?.id }
export function atxStart(s: AtxState, now: number): AtxState { return { ...atxInitial(s.mode), phase: 'build', startedAt: now } }
export function atxAct(s: AtxState, id: AtxId, now: number): AtxState {
  if (s.phase !== 'build' && s.phase !== 'strip') return s
  if (id !== atxNext(s)) return { ...s, errors: s.errors + 1, message: s.mode === 'control' ? 'Неправильний порядок операцій.' : `Спершу: ${ATX_STEPS.find(step => step.id === atxNext(s))!.title}.` }
  if (id === 'manage' && s.phase === 'build' && s.secured.length < ATX_BUNDLES.length) return { ...s, message: `Натисни кожен джгут або його кнопку, щоб закрити липучку. Зафіксовано: ${s.secured.length}/${ATX_BUNDLES.length}.` }
  const completed = s.phase === 'strip' ? s.completed.slice(0, -1) : [...s.completed, id]
  const secured = s.phase === 'strip' && id === 'manage' ? [] : s.secured
  const done = s.phase === 'strip' ? completed.length === 0 : completed.length === ATX_STEPS.length
  return { ...s, completed, secured, phase: done ? 'done' : s.phase, finishedAt: done ? now : null, message: done ? (completed.length ? 'POST успішний: CPU, 32 ГБ DDR5, HDD 2 ТБ, NVMe 1 ТБ, SATA SSD 1 ТБ, CPU_FAN — OK.' : 'Живлення від’єднано. Усі деталі повернуто на стіл.') : s.phase === 'strip' ? 'Операцію скасовано. Деталь безпечно знято.' : 'Операцію виконано.' }
}
export function atxStrip(s: AtxState, now: number): AtxState { return { ...atxInitial(s.mode), phase: 'strip', completed: ATX_STEPS.map(step => step.id), secured: ATX_BUNDLES.map(b => b.id), startedAt: now, message: 'Спершу вимкни та від’єднай живлення.' } }

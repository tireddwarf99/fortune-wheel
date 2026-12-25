export const LOCALE_STORAGE_KEY = 'fortune_locale'

export const LOCALES = [
  { id: 'en', label: 'EN', name: 'English' },
  { id: 'uk', label: 'UA', name: 'Українська' },
]

export const DEFAULT_ITEMS_BY_LOCALE = {
  en: ['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5'],
  uk: ['Пункт 1', 'Пункт 2', 'Пункт 3', 'Пункт 4', 'Пункт 5'],
}

const DATE_FORMATS = {
  en: new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }),
  uk: new Intl.DateTimeFormat('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }),
}

const MESSAGES = {
  en: {
    appTitle: 'Fortune Wheel',
    modeNavLabel: 'Spin mode',
    languageLabel: 'Language',
    modeSingle: 'Single Pick',
    modeElimination: 'Elimination',

    storageLoading: 'Loading lists…',
    storageSaving: 'Saving…',
    storageSaved: 'Changes saved',
    storageMigrated: 'Previous saves migrated.',
    storageLoadError:
      'Could not load lists. Check access to the save file or restore it from a backup.',
    storageSaveError:
      'Changes could not be saved. Check access to the save folder and available disk space.',
    storageRetryLoad: 'Retry loading',
    storageRetrySave: 'Retry saving',
    storageDetails: 'Technical details',

    wheelEmpty: 'Add items',
    wheelDrawLabel: 'Wheel draw',
    eliminationDrawLabel: 'Elimination draw',
    winnerTitle: 'Winner',
    spinAction: 'Spin!',
    spinningStatus: 'Spinning…',
    tooFewItems: 'Add at least two items',
    onWheelCount: ({ count }) => `On the wheel: ${count}`,
    spinSettings: 'Spin settings',
    spinDuration: 'Spin duration',
    eliminationDelay: 'Elimination delay',
    mode1SettingsNote: 'After a spin, you can remove the winner from this mode’s list.',
    mode1ListTitle: 'Single Pick list',
    mode2ListTitle: 'Elimination list',
    mode2SettingsNote:
      'One item is eliminated after each spin. You can skip the countdown with “Continue now”, or use “Auto-spin” to keep spinning until a winner is chosen.',
    mode2EditHint: 'Restart the round to edit the list.',

    continueNow: 'Continue now',
    nextRound: 'Next round',
    autoSpinRunning: 'Auto-spin…',
    autoSpin: 'Auto-spin',
    stopAutoSpin: 'Stop auto-spin',
    eliminatedStatus: ({ name, count }) => `Eliminated “${name}”. On the wheel: ${count}`,
    autoSpinStatusPrefix: ({ status }) => `Auto-spin · ${status}`,
    eliminatingItem: ({ name }) => `Eliminating “${name}”`,
    secondsShort: ({ seconds }) => `${seconds} s`,
    secondsUnit: 's',
    nextRoundNote:
      'In the next round, eliminated items will return to the wheel and the winner will be removed from the list.',
    restartRound: 'Restart round',
    restartRoundConfirm: 'Return all eliminated items to the wheel?',

    undoRemoved: ({ name }) => `Removed “${name}”`,
    undoDeferred: ({ name }) => `Moved “${name}” to backlog`,
    undoReturnedToWheel: ({ name }) => `Returned “${name}” to wheel`,
    undoButton: 'Undo',

    newItemAria: 'New item name',
    newItemPlaceholder: 'New item…',
    addItem: 'Add item',
    pasteList: 'Paste list',
    hideField: 'Hide field',
    bulkListAria: 'List of new items',
    bulkListPlaceholder: 'One item per line',
    addItemsButton: 'Add items',
    bulkImportStatus: ({ added, skipped }) => `Added: ${added}. Duplicates skipped: ${skipped}.`,
    errorPasteOne: 'Paste at least one item.',
    errorDuplicateItem: 'This item already exists.',
    errorEnterItem: 'Enter an item name.',
    searchList: 'Search list',
    searchPlaceholder: 'Item name',
    listEmpty: 'List is empty',
    noMatches: 'No matches',
    itemsOnWheelAria: 'Items on the wheel',
    removeItemAria: ({ name }) => `Remove item “${name}”`,
    removeItemTitle: ({ name }) => `Remove “${name}”`,
    foundCount: ({ shown, total }) => `Found: ${shown} of ${total}`,
    listCount: ({ count }) => `Total items: ${count}`,
    clearList: 'Clear list',
    clearListConfirm: 'Clear the entire list?',
    eliminatedSummary: ({ count }) => `Eliminated (${count})`,
    eliminatedItemsAria: 'Eliminated items',

    winnersTitle: 'Winner history',
    clearHistory: 'Clear history',
    noWinnersYet: 'No winners yet',
    moveToBacklogAria: ({ name }) => `Move “${name}” to backlog`,
    moveToBacklog: 'Move to backlog',
    clearHistoryConfirm: 'Clear winner history?',

    backlogTitle: 'Backlog',
    returnAllToWheel: 'Return all to wheel',
    clearBacklog: 'Clear backlog',
    noBacklogYet: 'No items in backlog yet',
    returnItemToWheelAria: ({ name }) => `Return “${name}” to wheel`,
    returnToWheel: 'Return to wheel',
    returnAllConfirm: 'Return all backlog items to the wheel?',
    returnAllConfirmButton: 'Return all items',
    clearBacklogConfirm: 'Clear all backlog items?',

    cancel: 'Cancel',
    close: 'Close',
    removeFromList: 'Remove from list',

    sliderError: 'Enter a whole number of seconds starting from 1.',
    sliderAria: ({ label }) => `${label} (slider)`,

    importMerged: 'Saves merged with your current lists.',
    importNoChanges: 'All data from this file is already in the app.',
    importRoundInProgress:
      'Finish or restart the current elimination round before importing items from a file.',
    importInvalid:
      'Could not read saved data. Choose a fortune-data.json file from a previous version.',
    importTooLarge: 'File is too large. Choose a valid fortune-data.json file.',
    importUnavailable: 'Wait for your current lists to finish loading first.',
    importUnsaved: 'Data added. Click “Retry saving” to write it to disk.',
    chooseLegacyTitle: 'Multiple save files found',
    chooseLegacyDesc: 'Choose the file to migrate your lists from.',
    chooseLegacyLabel: 'Save file',
    chooseLegacyPlaceholder: 'Choose a file',
    migrateSaves: 'Migrate saves',
    skipMigration: 'Skip migration',
    readingFile: 'Reading file…',
    importOldFile: 'Import from old file',

    updatesButtonWithVersion: ({ version }) => `v${version} · Updates`,
    checkUpdates: 'Check for updates',
    checkingUpdates: 'Checking for updates…',
    upToDate: ({ version }) => (version ? `Up to date (v${version})` : 'Up to date'),
    updateAvailable: ({ version }) => `v${version} available`,
    updateNow: 'Update',
    downloadingUpdate: ({ percent }) =>
      percent !== null ? `Downloading update… ${percent}%` : 'Downloading update…',
    installingUpdate: 'Installing and restarting…',
    retry: 'Retry',
    updateCheckError: 'Could not check for updates.',
    updateInstallError: 'Could not install the update.',

    errStorageUnavailable: 'Storage is unavailable.',
    errBrowserStorageUnavailable: 'Browser local storage is unavailable.',
    errInvalidDataFormat: 'Invalid data file format.',
    errInvalidValue: ({ key }) => `Invalid value: ${key}`,
    errNoFortuneData: 'This file does not contain Fortune Wheel saves.',
    errInvalidItemCount: 'Invalid item count.',
  },
  uk: {
    appTitle: 'Колесо Фортуни',
    modeNavLabel: 'Режим розіграшу',
    languageLabel: 'Мова інтерфейсу',
    modeSingle: 'Один вибір',
    modeElimination: 'На вибування',

    storageLoading: 'Завантаження списків…',
    storageSaving: 'Збереження…',
    storageSaved: 'Зміни збережено',
    storageMigrated: 'Попередні збереження перенесено.',
    storageLoadError:
      'Не вдалося завантажити списки. Перевірте доступ до файлу збережень або відновіть його з резервної копії.',
    storageSaveError:
      'Зміни не збережено. Перевірте доступ до папки збережень і вільне місце на диску.',
    storageRetryLoad: 'Повторити завантаження',
    storageRetrySave: 'Повторити збереження',
    storageDetails: 'Технічні подробиці',

    wheelEmpty: 'Додайте пункти',
    wheelDrawLabel: 'Розіграш',
    eliminationDrawLabel: 'Розіграш на вибування',
    winnerTitle: 'Переможець',
    spinAction: 'Крутити!',
    spinningStatus: 'Обертається…',
    tooFewItems: 'Додайте щонайменше два пункти',
    onWheelCount: ({ count }) => `На колесі: ${count}`,
    spinSettings: 'Налаштування обертання',
    spinDuration: 'Час обертання',
    eliminationDelay: 'Час до вибування',
    mode1SettingsNote: 'Після обертання переможця можна видалити зі списку цього режиму.',
    mode1ListTitle: 'Список для одного вибору',
    mode2ListTitle: 'Список на вибування',
    mode2SettingsNote:
      'Після кожного обертання вибуває один пункт. Відлік можна пропустити кнопкою «Продовжити зараз», а «Автоспін» автоматично запускатиме обертання до визначення переможця.',
    mode2EditHint: 'Щоб змінити список, почніть раунд заново.',

    continueNow: 'Продовжити зараз',
    nextRound: 'Наступний раунд',
    autoSpinRunning: 'Автоспін…',
    autoSpin: 'Автоспін',
    stopAutoSpin: 'Стоп автоспін',
    eliminatedStatus: ({ name, count }) => `Вибув «${name}». На колесі: ${count}`,
    autoSpinStatusPrefix: ({ status }) => `Автоспін · ${status}`,
    eliminatingItem: ({ name }) => `Вибуває «${name}»`,
    secondsShort: ({ seconds }) => `${seconds} с`,
    secondsUnit: 'с',
    nextRoundNote:
      'У наступному раунді вибулі пункти повернуться на колесо, а переможця буде видалено зі списку.',
    restartRound: 'Почати раунд заново',
    restartRoundConfirm: 'Повернути на колесо всі вибулі пункти?',

    undoRemoved: ({ name }) => `Видалено пункт «${name}»`,
    undoDeferred: ({ name }) => `Відкладено пункт «${name}»`,
    undoReturnedToWheel: ({ name }) => `На колесі: «${name}»`,
    undoButton: 'Скасувати',

    newItemAria: 'Назва нового пункту',
    newItemPlaceholder: 'Новий пункт…',
    addItem: 'Додати пункт',
    pasteList: 'Вставити список',
    hideField: 'Сховати поле',
    bulkListAria: 'Список нових пунктів',
    bulkListPlaceholder: 'Кожен пункт з нового рядка',
    addItemsButton: 'Додати пункти',
    bulkImportStatus: ({ added, skipped }) => `Додано: ${added}. Пропущено повторів: ${skipped}.`,
    errorPasteOne: 'Вставте щонайменше один пункт.',
    errorDuplicateItem: 'Такий пункт уже є.',
    errorEnterItem: 'Введіть назву пункту.',
    searchList: 'Пошук у списку',
    searchPlaceholder: 'Назва пункту',
    listEmpty: 'Список порожній',
    noMatches: 'Збігів немає',
    itemsOnWheelAria: 'Пункти на колесі',
    removeItemAria: ({ name }) => `Видалити пункт «${name}»`,
    removeItemTitle: ({ name }) => `Видалити «${name}»`,
    foundCount: ({ shown, total }) => `Знайдено: ${shown} із ${total}`,
    listCount: ({ count }) => `У списку: ${count}`,
    clearList: 'Очистити список',
    clearListConfirm: 'Очистити весь список?',
    eliminatedSummary: ({ count }) => `Вибулі (${count})`,
    eliminatedItemsAria: 'Вибулі пункти',

    winnersTitle: 'Історія переможців',
    clearHistory: 'Очистити історію',
    noWinnersYet: 'Поки що немає переможців',
    moveToBacklogAria: ({ name }) => `Відкласти «${name}»`,
    moveToBacklog: 'Відкласти',
    clearHistoryConfirm: 'Очистити історію переможців?',

    backlogTitle: 'Відкладені пункти',
    returnAllToWheel: 'Повернути всі на колесо',
    clearBacklog: 'Очистити відкладені',
    noBacklogYet: 'Поки що немає відкладених пунктів',
    returnItemToWheelAria: ({ name }) => `Повернути «${name}» на колесо`,
    returnToWheel: 'Повернути на колесо',
    returnAllConfirm: 'Повернути всі відкладені пункти на колесо?',
    returnAllConfirmButton: 'Повернути всі пункти',
    clearBacklogConfirm: 'Очистити відкладені пункти?',

    cancel: 'Скасувати',
    close: 'Закрити',
    removeFromList: 'Видалити зі списку',

    sliderError: 'Введіть ціле число секунд від 1.',
    sliderAria: ({ label }) => `${label} (повзунок)`,

    importMerged: 'Збереження об’єднано з поточними списками.',
    importNoChanges: 'Усі дані з файлу вже є в застосунку.',
    importRoundInProgress:
      'Щоб додати пункти з файлу, завершіть або скиньте поточний раунд на вибування.',
    importInvalid:
      'Не вдалося прочитати збереження. Виберіть файл fortune-data.json зі старої версії.',
    importTooLarge: 'Файл занадто великий. Виберіть коректний файл fortune-data.json.',
    importUnavailable: 'Спочатку дочекайтеся завантаження поточних списків.',
    importUnsaved: 'Дані додано. Натисніть «Повторити збереження», щоб записати їх на диск.',
    chooseLegacyTitle: 'Знайдено кілька збережень',
    chooseLegacyDesc: 'Виберіть файл, з якого потрібно перенести списки.',
    chooseLegacyLabel: 'Файл збережень',
    chooseLegacyPlaceholder: 'Виберіть файл',
    migrateSaves: 'Перенести збереження',
    skipMigration: 'Пропустити перенесення',
    readingFile: 'Читання файлу…',
    importOldFile: 'Імпортувати зі старого файлу',

    updatesButtonWithVersion: ({ version }) => `v${version} · Оновлення`,
    checkUpdates: 'Перевірити оновлення',
    checkingUpdates: 'Перевірка оновлень…',
    upToDate: ({ version }) => (version ? `Актуальна версія (v${version})` : 'Актуальна версія'),
    updateAvailable: ({ version }) => `Доступна v${version}`,
    updateNow: 'Оновити',
    downloadingUpdate: ({ percent }) =>
      percent !== null ? `Завантаження оновлення… ${percent}%` : 'Завантаження оновлення…',
    installingUpdate: 'Встановлення та перезапуск…',
    retry: 'Повторити',
    updateCheckError: 'Не вдалося перевірити оновлення.',
    updateInstallError: 'Не вдалося встановити оновлення.',

    errStorageUnavailable: 'Сховище недоступне.',
    errBrowserStorageUnavailable: 'Локальне сховище браузера недоступне.',
    errInvalidDataFormat: 'Некоректний формат файлу даних.',
    errInvalidValue: ({ key }) => `Некоректне значення: ${key}`,
    errNoFortuneData: 'У файлі немає збережень Колеса Фортуни.',
    errInvalidItemCount: 'Неприпустима кількість пунктів.',
  },
}

export function normalizeLocale(value) {
  if (typeof value !== 'string') return null
  const primary = value.trim().toLowerCase().split(/[-_]/)[0]
  if (primary === 'uk') return 'uk'
  if (primary === 'en') return 'en'
  return null
}

export function detectSystemLocale(languages) {
  const candidates =
    languages ??
    (typeof navigator !== 'undefined'
      ? Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language]
      : [])
  for (const candidate of candidates) {
    const matched = normalizeLocale(candidate)
    if (matched) return matched
  }
  return 'en'
}

function readStoredLocale() {
  if (typeof window === 'undefined') return null
  try {
    return normalizeLocale(window.localStorage?.getItem(LOCALE_STORAGE_KEY))
  } catch {
    return null
  }
}

function writeStoredLocale(locale) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage?.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Ignore restricted browser storage.
  }
}

const listeners = new Set()
let currentLocale = readStoredLocale() ?? detectSystemLocale()

export function getLocale() {
  return currentLocale
}

export function subscribeLocale(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setLocale(next) {
  const normalized = normalizeLocale(next)
  if (!normalized || normalized === currentLocale) return currentLocale
  currentLocale = normalized
  writeStoredLocale(normalized)
  for (const listener of listeners) {
    listener()
  }
  return currentLocale
}

export function translate(locale, key, params) {
  const dict = MESSAGES[locale] ?? MESSAGES.en
  const entry = dict[key] ?? MESSAGES.en[key]
  if (typeof entry === 'function') return entry(params ?? {})
  return entry ?? key
}

export function t(key, params) {
  return translate(currentLocale, key, params)
}

export function getDefaultItems(locale = currentLocale) {
  return DEFAULT_ITEMS_BY_LOCALE[locale] ?? DEFAULT_ITEMS_BY_LOCALE.en
}

export function formatWinnerDate(date, locale = currentLocale) {
  const formatter = DATE_FORMATS[locale] ?? DATE_FORMATS.en
  return formatter.format(new Date(date))
}

export function getMessageKeys() {
  return {
    en: Object.keys(MESSAGES.en),
    uk: Object.keys(MESSAGES.uk),
  }
}

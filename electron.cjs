const { app, BrowserWindow, nativeImage, ipcMain, shell } = require('electron')
const path = require('path')
const fs   = require('fs')
const os   = require('os')

let autoUpdater = null
try {
  autoUpdater = require('electron-updater').autoUpdater
  if (autoUpdater) {
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = true
    // Выводим логи обновлений в консоль для диагностики
    autoUpdater.logger = {
      info:  (...a) => console.log('[updater]', ...a),
      warn:  (...a) => console.warn('[updater]', ...a),
      error: (...a) => console.error('[updater]', ...a),
      debug: (...a) => console.log('[updater:debug]', ...a),
    }
  }
} catch (e) {
  console.error('[electron.cjs] electron-updater load error:', e)
}

// ─── Путь к файлу данных ──────────────────────────────────────────────────────
// Данные хранятся в C:\Users\<user>\Documents\fortune wheel 1488\
// При первом запуске выполняется миграция файла из старого расположения.

const DATA_FOLDER_NAME = 'fortune wheel 1488'
const DATA_FILE_NAME   = 'fortune-data.json'

function getDataDir() {
  return path.join(os.homedir(), 'Documents', DATA_FOLDER_NAME)
}

function getDataFile() {
  return path.join(getDataDir(), DATA_FILE_NAME)
}

// ─── Старые расположения файла (для миграции) ─────────────────────────────────
function getOldDataFiles() {
  const candidates = []

  // 1. Portable: рядом с .exe
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    candidates.push(path.join(process.env.PORTABLE_EXECUTABLE_DIR, DATA_FILE_NAME))
  }

  // 2. dev / non-portable: рядом с electron.cjs
  candidates.push(path.join(__dirname, DATA_FILE_NAME))

  // 3. Папка с исполняемым файлом
  try {
    const exeDir = path.dirname(app.getPath('exe'))
    const exeCandidate = path.join(exeDir, DATA_FILE_NAME)
    if (!candidates.includes(exeCandidate)) candidates.push(exeCandidate)
  } catch (_) {}

  return candidates
}

// ─── Миграция старого файла ───────────────────────────────────────────────────
function migrateOldData() {
  const newFile = getDataFile()

  // Если новый файл уже существует — миграция не нужна
  if (fs.existsSync(newFile)) return

  const oldFiles = getOldDataFiles()
  for (const oldFile of oldFiles) {
    if (!fs.existsSync(oldFile)) continue

    // Исключаем случай, когда старый и новый путь совпадают
    if (path.resolve(oldFile) === path.resolve(newFile)) continue

    try {
      // Убеждаемся, что целевая папка существует
      fs.mkdirSync(path.dirname(newFile), { recursive: true })

      // Копируем файл в новое место
      fs.copyFileSync(oldFile, newFile)
      console.log(`[migrate] Скопирован: ${oldFile} → ${newFile}`)

      // Удаляем старый файл
      fs.rmSync(oldFile)
      console.log(`[migrate] Удалён старый файл: ${oldFile}`)

      break // Нашли и перенесли — дальше не ищем
    } catch (e) {
      console.error(`[migrate] Ошибка при миграции ${oldFile}:`, e)
    }
  }
}

// ─── IPC: storage:load ───────────────────────────────────────────────────────
ipcMain.handle('storage:load', () => {
  try {
    const file = getDataFile()
    if (!fs.existsSync(file)) return {}
    const raw = fs.readFileSync(file, 'utf-8')
    return JSON.parse(raw)
  } catch (e) {
    console.error('[storage:load] error:', e)
    return {}
  }
})

// ─── IPC: storage:save ───────────────────────────────────────────────────────
ipcMain.handle('storage:save', (_event, data) => {
  try {
    const file = getDataFile()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8')
  } catch (e) {
    console.error('[storage:save] error:', e)
  }
})

// ─── IPC: app & updater ──────────────────────────────────────────────────────
ipcMain.handle('app:get-version', () => app.getVersion())

ipcMain.handle('updater:check', async () => {
  if (!app.isPackaged) {
    return { status: 'dev', message: 'Автообновление работает только в собранной версии приложения' }
  }
  if (!autoUpdater) {
    return { status: 'error', message: 'Модуль автообновлений недоступен' }
  }
  try {
    // checkForUpdates() запускает проверку и возвращает UpdateCheckResult.
    // Реальный результат (available / not-available / error) приходит
    // через события updater:status, которые слушает UpdateNotifier.
    const result = await autoUpdater.checkForUpdates()
    const version = result?.updateInfo?.version ?? null
    return { status: 'ok', version }
  } catch (e) {
    console.error('[updater:check] error:', e.message)
    // Упрощаем технические сообщения для отображения пользователю
    let msg = e.message || 'Неизвестная ошибка'
    if (msg.includes('404') || msg.includes('Cannot find latest'))  msg = 'Файл latest.yml не найден в релизе GitHub'
    if (msg.includes('ENOTFOUND') || msg.includes('ETIMEDOUT'))    msg = 'Нет подключения к интернету'
    if (msg.includes('HttpError') && msg.includes('403'))          msg = 'Нет доступа к репозиторию (403)'
    return { status: 'error', message: msg, raw: e.message }
  }
})

ipcMain.handle('updater:download', async () => {
  if (!app.isPackaged || !autoUpdater) {
    return { status: 'error', message: 'Недоступно' }
  }
  try {
    await autoUpdater.downloadUpdate()
    return { status: 'ok' }
  } catch (e) {
    return { status: 'error', message: e.message }
  }
})

ipcMain.handle('updater:quit-and-install', () => {
  autoUpdater?.quitAndInstall()
})

ipcMain.handle('open-external-url', (_event, url) => {
  shell.openExternal(url)
})

// ─── Окно приложения ─────────────────────────────────────────────────────────
let mainWindow = null

function createWindow() {
  const icon = nativeImage.createFromPath(
    path.join(__dirname, 'src', 'assets', 'img', 'icon.ico')
  )

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
    title: 'Колесо Фортуны',
    autoHideMenuBar: true,
    icon,
  })

  mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'))

  // События автообновления
  if (autoUpdater) {
    autoUpdater.on('checking-for-update', () => {
      mainWindow?.webContents.send('updater:status', { state: 'checking' })
    })

    autoUpdater.on('update-available', (info) => {
      mainWindow?.webContents.send('updater:status', {
        state: 'available',
        version: info.version,
        releaseNotes: info.releaseNotes,
      })
    })

    autoUpdater.on('update-not-available', () => {
      mainWindow?.webContents.send('updater:status', { state: 'not-available' })
    })

    autoUpdater.on('download-progress', (progress) => {
      mainWindow?.webContents.send('updater:status', {
        state: 'downloading',
        percent: Math.round(progress.percent),
      })
    })

    autoUpdater.on('update-downloaded', (info) => {
      mainWindow?.webContents.send('updater:status', {
        state: 'downloaded',
        version: info.version,
      })
    })

    autoUpdater.on('error', (err) => {
      mainWindow?.webContents.send('updater:status', {
        state: 'error',
        message: err.message,
      })
    })
  }
}

app.whenReady().then(() => {
  migrateOldData()
  createWindow()

  // Автоматическая загрузка обновлений отключена — пользователь проверяет вручную
})

app.on('window-all-closed', () => {
  app.quit()
})

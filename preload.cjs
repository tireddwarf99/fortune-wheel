const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronStorage', {
  /**
   * Загрузить все данные из fortune-data.json
   * @returns {Promise<Object>} объект со всеми ключами данных
   */
  load: () => ipcRenderer.invoke('storage:load'),

  /**
   * Сохранить все данные в fortune-data.json
   * @param {Object} data — полный объект данных
   * @returns {Promise<void>}
   */
  save: (data) => ipcRenderer.invoke('storage:save', data),
})

contextBridge.exposeInMainWorld('electronUpdater', {
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  check: () => ipcRenderer.invoke('updater:check'),
  download: () => ipcRenderer.invoke('updater:download'),
  quitAndInstall: () => ipcRenderer.invoke('updater:quit-and-install'),
  openExternal: (url) => ipcRenderer.invoke('open-external-url', url),
  onStatus: (callback) => {
    const handler = (_event, data) => callback(data)
    ipcRenderer.on('updater:status', handler)
    return () => ipcRenderer.removeListener('updater:status', handler)
  },
})


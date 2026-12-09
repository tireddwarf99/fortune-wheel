import { useId, useRef, useState } from 'react'
import { chooseLegacy, importLegacyFile } from '../storage.js'
import { MAX_STORAGE_FILE_BYTES } from '../storageSchema.js'

const IMPORT_MESSAGES = {
  imported: 'Сохранения объединены с текущими списками.',
  noChanges: 'Все данные из файла уже есть в приложении.',
  roundInProgress:
    'Чтобы добавить пункты из файла, завершите или сбросьте текущий раунд на выбывание.',
  invalid: 'Не удалось прочитать сохранения. Выберите файл fortune-data.json из старой версии.',
  tooLarge: 'Файл слишком большой. Выберите корректный файл fortune-data.json.',
  unavailable: 'Сначала дождитесь загрузки текущих списков.',
  unsaved: 'Данные добавлены. Нажмите «Повторить сохранение», чтобы записать их на диск.',
}

export function ChooseLegacy({ matches, error }) {
  const titleId = useId()
  const [source, setSource] = useState('')

  return (
    <section className="storage-recovery" aria-labelledby={titleId}>
      <h2 id={titleId}>Найдены разные сохранения</h2>
      <p>Выберите файл, из которого нужно перенести списки.</p>
      <label className="legacy-source">
        Файл сохранений
        <select value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="">Выберите файл</option>
          {matches.map((path) => (
            <option key={path} value={path}>
              {path}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p className="input-error" role="alert">
          {error}
        </p>
      )}
      <div className="panel-actions">
        <button
          type="button"
          className="secondary-button"
          disabled={!source}
          onClick={() => chooseLegacy(source)}
        >
          Перенести сохранения
        </button>
        <button type="button" className="text-button" onClick={() => chooseLegacy(null)}>
          Пропустить перенос
        </button>
      </div>
    </section>
  )
}

export function ImportLegacy({ disabled, onImportingChange }) {
  const inputRef = useRef(null)
  const [message, setMessage] = useState('')

  async function readFile(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file || disabled) return
    if (file.size > MAX_STORAGE_FILE_BYTES) {
      setMessage(IMPORT_MESSAGES.tooLarge)
      return
    }
    setMessage('Чтение файла…')
    onImportingChange(true)
    try {
      const result = await importLegacyFile(await file.text())
      setMessage(IMPORT_MESSAGES[result])
    } catch {
      setMessage(IMPORT_MESSAGES.invalid)
    } finally {
      onImportingChange(false)
    }
  }

  return (
    <div className="storage-import">
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={readFile}
      />
      <button
        type="button"
        className="text-button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
      >
        Добавить из старого файла
      </button>
      <p className="muted" role="status">
        {message}
      </p>
    </div>
  )
}

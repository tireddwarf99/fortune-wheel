import { useId, useRef, useState } from 'react'
import useI18n from '../useI18n.js'
import { chooseLegacy, importLegacyFile } from '../storage.js'
import { MAX_STORAGE_FILE_BYTES } from '../storageSchema.js'

const IMPORT_MESSAGE_KEYS = {
  imported: 'importMerged',
  noChanges: 'importNoChanges',
  roundInProgress: 'importRoundInProgress',
  invalid: 'importInvalid',
  tooLarge: 'importTooLarge',
  unavailable: 'importUnavailable',
  unsaved: 'importUnsaved',
}

export function ChooseLegacy({ matches, error }) {
  const { t } = useI18n()
  const titleId = useId()
  const [source, setSource] = useState('')

  return (
    <section className="storage-recovery" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('chooseLegacyTitle')}</h2>
      <p>{t('chooseLegacyDesc')}</p>
      <label className="legacy-source">
        {t('chooseLegacyLabel')}
        <select value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="">{t('chooseLegacyPlaceholder')}</option>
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
          {t('migrateSaves')}
        </button>
        <button type="button" className="text-button" onClick={() => chooseLegacy(null)}>
          {t('skipMigration')}
        </button>
      </div>
    </section>
  )
}

export function ImportLegacy({ disabled, onImportingChange }) {
  const { t } = useI18n()
  const inputRef = useRef(null)
  const [messageKey, setMessageKey] = useState('')

  async function readFile(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file || disabled) return
    if (file.size > MAX_STORAGE_FILE_BYTES) {
      setMessageKey(IMPORT_MESSAGE_KEYS.tooLarge)
      return
    }
    setMessageKey('readingFile')
    onImportingChange(true)
    try {
      const result = await importLegacyFile(await file.text())
      setMessageKey(IMPORT_MESSAGE_KEYS[result] ?? '')
    } catch {
      setMessageKey(IMPORT_MESSAGE_KEYS.invalid)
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
        {t('importOldFile')}
      </button>
      <p className="muted" role="status">
        {messageKey ? t(messageKey) : ''}
      </p>
    </div>
  )
}

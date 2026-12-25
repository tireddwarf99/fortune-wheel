import { memo, useId, useMemo, useState } from 'react'
import useI18n from '../useI18n.js'
import { appendNames } from '../storageSchema.js'
import { COLORS } from '../theme.js'
import ConfirmModal from './ConfirmModal.jsx'

const EMPTY = []

function AddItemForm({ editable, inputRef, onAdd }) {
  const { t } = useI18n()
  const [input, setInput] = useState('')
  const [bulkText, setBulkText] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [errorKey, setErrorKey] = useState('')

  function submit(event, bulk) {
    event.preventDefault()
    if (!editable) return
    const names = (bulk ? bulkText.split(/\r?\n/) : [input])
      .map((value) => value.trim())
      .filter(Boolean)
    const result = onAdd(names, bulk, input)
    setErrorKey(result.errorKey)
    if (!result.added) return
    if (bulk) {
      setBulkText('')
      setShowBulk(false)
      inputRef?.current?.focus()
    } else {
      setInput('')
    }
  }

  return (
    <>
      <fieldset disabled={!editable} className="plain-fieldset">
        <form className="add-item" onSubmit={(event) => submit(event, false)}>
          <input
            ref={inputRef}
            aria-label={t('newItemAria')}
            value={input}
            placeholder={t('newItemPlaceholder')}
            onChange={(event) => {
              setInput(event.target.value)
              setErrorKey('')
            }}
          />
          <button
            type="submit"
            aria-label={t('addItem')}
            title={t('addItem')}
            className="icon-button add-button"
          >
            <span aria-hidden="true" className="icon-plus" />
          </button>
        </form>
        <button
          type="button"
          className="text-button bulk-button"
          aria-expanded={showBulk}
          onClick={() => {
            setShowBulk(!showBulk)
            setErrorKey('')
          }}
        >
          {showBulk ? t('hideField') : t('pasteList')}
        </button>
        {showBulk && (
          <form className="bulk-form" onSubmit={(event) => submit(event, true)}>
            <textarea
              aria-label={t('bulkListAria')}
              placeholder={t('bulkListPlaceholder')}
              rows={4}
              value={bulkText}
              onChange={(event) => {
                setBulkText(event.target.value)
                setErrorKey('')
              }}
            />
            <button type="submit" className="secondary-button">
              {t('addItemsButton')}
            </button>
          </form>
        )}
      </fieldset>
      {errorKey && (
        <p className="input-error" role="alert">
          {t(errorKey)}
        </p>
      )}
    </>
  )
}

const WheelItems = memo(function WheelItems({
  title,
  items,
  active = items,
  removed = EMPTY,
  highlighted,
  editable,
  editHint,
  inputRef,
  onChange,
  onRemove,
}) {
  const { t } = useI18n()
  const titleId = useId()
  const [confirmClear, setConfirmClear] = useState(false)
  const [importCounts, setImportCounts] = useState(null)
  const [search, setSearch] = useState('')
  const term = search.trim().toLocaleLowerCase()
  const rows = useMemo(() => {
    const mapped = active.map((item, index) => ({ item, index }))
    return term ? mapped.filter(({ item }) => item.toLocaleLowerCase().includes(term)) : mapped
  }, [active, term])

  function handleAdd(names, bulk, rawInput) {
    const next = appendNames(items, names)
    const added = next.length - items.length
    let errorKey = ''

    if (bulk && names.length) {
      setImportCounts({ added, skipped: names.length - added })
    } else if (!added) {
      errorKey = bulk ? 'errorPasteOne' : rawInput.trim() ? 'errorDuplicateItem' : 'errorEnterItem'
    } else {
      setImportCounts(null)
    }

    if (added) onChange(next)
    return { added, errorKey }
  }

  function handleConfirmClear() {
    onChange([])
    setConfirmClear(false)
    setImportCounts(null)
    setSearch('')
  }

  return (
    <section className="workspace-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      {editHint && <p className="panel-note muted">{editHint}</p>}
      <AddItemForm editable={editable} inputRef={inputRef} onAdd={handleAdd} />
      <p className="panel-note import-status" role="status">
        {importCounts ? t('bulkImportStatus', importCounts) : ''}
      </p>
      {(active.length >= 12 || search) && (
        <label className="roster-search">
          <span>{t('searchList')}</span>
          <input
            type="search"
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      )}
      {active.length === 0 && <p className="panel-note muted">{t('listEmpty')}</p>}
      {active.length > 0 && rows.length === 0 && (
        <p className="panel-note muted">{t('noMatches')}</p>
      )}
      {rows.length > 0 && (
        <ul className="item-list" aria-label={t('itemsOnWheelAria')}>
          {rows.map(({ item, index }) => (
            <li
              key={item}
              className="roster-row"
              data-highlighted={item === highlighted || undefined}
            >
              <span
                aria-hidden="true"
                className="sector-mark"
                style={{ backgroundColor: COLORS[index % COLORS.length] }}
              />
              <span className="item-name">{item}</span>
              <button
                type="button"
                disabled={!editable}
                aria-label={t('removeItemAria', { name: item })}
                title={t('removeItemTitle', { name: item })}
                onClick={() => onRemove(item)}
                className="icon-button remove-button"
              >
                <span className="icon-remove" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="items-footer">
        <span className="muted">
          {term
            ? t('foundCount', { shown: rows.length, total: active.length })
            : t('listCount', { count: active.length })}
        </span>
        {items.length > 0 && (
          <button
            type="button"
            className="text-button"
            disabled={!editable}
            onClick={() => setConfirmClear(true)}
          >
            {t('clearList')}
          </button>
        )}
      </div>
      {removed.length > 0 && (
        <details className="removed-items muted">
          <summary>{t('eliminatedSummary', { count: removed.length })}</summary>
          <ul className="item-list" aria-label={t('eliminatedItemsAria')}>
            {[...removed].reverse().map((item) => (
              <li key={item} className="item-name">
                {item}
              </li>
            ))}
          </ul>
        </details>
      )}
      {confirmClear && (
        <ConfirmModal
          message={t('clearListConfirm')}
          confirmLabel={t('clearList')}
          onConfirm={handleConfirmClear}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </section>
  )
})

export default WheelItems

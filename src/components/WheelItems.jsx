import { memo, useId, useMemo, useState } from 'react'
import { appendNames } from '../storageSchema.js'
import { COLORS } from '../theme.js'
import ConfirmModal from './ConfirmModal.jsx'

const EMPTY = []

function AddItemForm({ editable, inputRef, onAdd }) {
  const [input, setInput] = useState('')
  const [bulkText, setBulkText] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [error, setError] = useState('')

  function submit(event, bulk) {
    event.preventDefault()
    if (!editable) return
    const names = (bulk ? bulkText.split(/\r?\n/) : [input])
      .map((value) => value.trim())
      .filter(Boolean)
    const result = onAdd(names, bulk, input)
    setError(result.error)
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
            aria-label="Название нового пункта"
            value={input}
            placeholder="Новый пункт…"
            onChange={(event) => {
              setInput(event.target.value)
              setError('')
            }}
          />
          <button
            type="submit"
            aria-label="Добавить пункт"
            title="Добавить пункт"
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
            setError('')
          }}
        >
          {showBulk ? 'Скрыть поле' : 'Вставить список'}
        </button>
        {showBulk && (
          <form className="bulk-form" onSubmit={(event) => submit(event, true)}>
            <textarea
              aria-label="Список новых пунктов"
              placeholder="Каждый пункт с новой строки"
              rows={4}
              value={bulkText}
              onChange={(event) => {
                setBulkText(event.target.value)
                setError('')
              }}
            />
            <button type="submit" className="secondary-button">
              Добавить пункты
            </button>
          </form>
        )}
      </fieldset>
      {error && (
        <p className="input-error" role="alert">
          {error}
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
  const titleId = useId()
  const [confirmClear, setConfirmClear] = useState(false)
  const [importStatus, setImportStatus] = useState('')
  const [search, setSearch] = useState('')
  const term = search.trim().toLocaleLowerCase()
  const rows = useMemo(() => {
    const mapped = active.map((item, index) => ({ item, index }))
    return term ? mapped.filter(({ item }) => item.toLocaleLowerCase().includes(term)) : mapped
  }, [active, term])

  function handleAdd(names, bulk, rawInput) {
    const next = appendNames(items, names)
    const added = next.length - items.length
    let error = ''

    if (bulk && names.length) {
      setImportStatus(`Добавлено: ${added}. Пропущено повторов: ${names.length - added}.`)
    } else if (!added) {
      error = bulk
        ? 'Вставьте хотя бы один пункт.'
        : rawInput.trim()
          ? 'Такой пункт уже есть.'
          : 'Введите название пункта.'
    } else {
      setImportStatus('')
    }

    if (added) onChange(next)
    return { added, error }
  }

  function handleConfirmClear() {
    onChange([])
    setConfirmClear(false)
    setImportStatus('')
    setSearch('')
  }

  return (
    <section className="workspace-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      {editHint && <p className="panel-note muted">{editHint}</p>}
      <AddItemForm editable={editable} inputRef={inputRef} onAdd={handleAdd} />
      <p className="panel-note import-status" role="status">
        {importStatus}
      </p>
      {(active.length >= 12 || search) && (
        <label className="roster-search">
          <span>Поиск по списку</span>
          <input
            type="search"
            placeholder="Название пункта"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      )}
      {active.length === 0 && <p className="panel-note muted">Список пуст</p>}
      {active.length > 0 && rows.length === 0 && <p className="panel-note muted">Совпадений нет</p>}
      {rows.length > 0 && (
        <ul className="item-list" aria-label="Пункты на колесе">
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
                aria-label={`Удалить пункт «${item}»`}
                title={`Удалить «${item}»`}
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
          {term ? `Найдено: ${rows.length} из ${active.length}` : `В списке: ${active.length}`}
        </span>
        {items.length > 0 && (
          <button
            type="button"
            className="text-button"
            disabled={!editable}
            onClick={() => setConfirmClear(true)}
          >
            Очистить список
          </button>
        )}
      </div>
      {removed.length > 0 && (
        <details className="removed-items muted">
          <summary>Выбывшие ({removed.length})</summary>
          <ul className="item-list" aria-label="Выбывшие пункты">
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
          message="Очистить весь список?"
          confirmLabel="Очистить список"
          onConfirm={handleConfirmClear}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </section>
  )
})

export default WheelItems

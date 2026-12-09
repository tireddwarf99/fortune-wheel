import { memo, useId, useMemo, useState } from 'react'
import ConfirmModal from './ConfirmModal.jsx'

const DATE_FORMAT = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const WinnersPanel = memo(function WinnersPanel({
  winners,
  disabled,
  onClear,
  onMoveToBacklog,
  onMoveAllToBacklog,
}) {
  const titleId = useId()
  const [action, setAction] = useState(null)
  const close = () => setAction(null)
  const isMove = action === 'move'

  const entries = useMemo(() => {
    const counts = new Map()
    return winners.map((entry, index) => {
      const base = `${entry.date}\0${entry.name}`
      const seen = counts.get(base) ?? 0
      counts.set(base, seen + 1)
      return { ...entry, index, key: seen === 0 ? base : `${base}\0${seen}` }
    })
  }, [winners])

  function handleConfirm() {
    if (isMove) {
      onMoveAllToBacklog()
    } else {
      onClear()
    }
    close()
  }

  return (
    <section className="workspace-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>История победителей</h2>
      {winners.length > 0 && (
        <div className="panel-actions">
          {onMoveAllToBacklog && (
            <button
              type="button"
              disabled={disabled}
              className="secondary-button"
              onClick={() => setAction('move')}
            >
              Отложить всех
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            className="text-button"
            onClick={() => setAction('clear')}
          >
            Очистить историю
          </button>
        </div>
      )}
      {winners.length === 0 && <p className="muted">Пока нет победителей</p>}
      {entries.length > 0 && (
        <ul className="entry-list">
          {entries.map(({ name, date, index, key }) => (
            <li className="entry" key={key}>
              <div className="entry-row">
                <span className="item-name">{name}</span>
                {onMoveToBacklog && (
                  <button
                    type="button"
                    disabled={disabled}
                    className="secondary-button"
                    aria-label={`Отложить «${name}»`}
                    onClick={() => onMoveToBacklog(index)}
                  >
                    Отложить
                  </button>
                )}
              </div>
              <time className="muted" dateTime={date}>
                {DATE_FORMAT.format(new Date(date))}
              </time>
            </li>
          ))}
        </ul>
      )}
      {action && (
        <ConfirmModal
          message={
            isMove
              ? 'Перенести всех победителей в отложенные пункты?'
              : 'Очистить историю победителей?'
          }
          confirmLabel={isMove ? 'Отложить всех' : 'Очистить историю'}
          onCancel={close}
          onConfirm={handleConfirm}
        />
      )}
    </section>
  )
})

export default WinnersPanel

import { memo, useId, useState } from 'react'
import ConfirmModal from './ConfirmModal'

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
})

const WinnersPanel = memo(function WinnersPanel({ winners, disabled, onClear, onMoveToBacklog, onMoveAllToBacklog }) {
  const titleId = useId()
  const [action, setAction] = useState(null)
  const close = () => setAction(null)
  const isMove = action === 'move'

  return (
    <section className="workspace-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>История победителей</h2>
      {winners.length > 0 && (
        <div className="panel-actions">
          {onMoveAllToBacklog && (
            <button type="button" disabled={disabled} className="secondary-button" onClick={() => setAction('move')}>
              Отложить всех
            </button>
          )}
          <button type="button" disabled={disabled} className="text-button" onClick={() => setAction('clear')}>
            Очистить историю
          </button>
        </div>
      )}
      {winners.length === 0 && <p className="muted">Пока нет победителей</p>}
      <ul className="entry-list">
        {winners.map(({ name, date }, index) => (
          <li className="entry" key={`${date}-${name}-${index}`}>
            <div className="entry-row">
              <span className="item-name">{name}</span>
              {onMoveToBacklog && (
                <button type="button" disabled={disabled} className="secondary-button"
                  aria-label={`Отложить «${name}»`} onClick={() => onMoveToBacklog(index)}>Отложить</button>
              )}
            </div>
            <time className="muted" dateTime={date}>{dateFormat.format(new Date(date))}</time>
          </li>
        ))}
      </ul>
      {action && (
        <ConfirmModal message={isMove ? 'Перенести всех победителей в отложенные пункты?' : 'Очистить историю победителей?'}
          confirmLabel={isMove ? 'Отложить всех' : 'Очистить историю'} onCancel={close}
          onConfirm={() => { (isMove ? onMoveAllToBacklog : onClear)(); close() }} />
      )}
    </section>
  )
})

export default WinnersPanel

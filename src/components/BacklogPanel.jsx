import { memo, useId, useState } from 'react'
import ConfirmModal from './ConfirmModal.jsx'

const BacklogPanel = memo(function BacklogPanel({
  backlog,
  disabled,
  moveDisabled,
  onMoveToList,
  onMoveAllToList,
  onClear,
}) {
  const titleId = useId()
  const [action, setAction] = useState(null)
  const close = () => setAction(null)
  const isMove = action === 'move'

  function handleConfirm() {
    if (isMove) {
      onMoveAllToList()
    } else {
      onClear()
    }
    close()
  }

  return (
    <section className="workspace-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>Отложенные пункты</h2>
      {backlog.length > 0 && (
        <div className="panel-actions">
          <button
            type="button"
            disabled={moveDisabled}
            className="secondary-button"
            onClick={() => setAction('move')}
          >
            Вернуть все на колесо
          </button>
          <button
            type="button"
            disabled={disabled}
            className="text-button"
            onClick={() => setAction('clear')}
          >
            Очистить отложенные
          </button>
        </div>
      )}
      {backlog.length === 0 && <p className="muted">Пока нет отложенных пунктов</p>}
      {backlog.length > 0 && (
        <ul className="entry-list">
          {backlog.map((name, index) => (
            <li className="entry entry-row" key={name}>
              <span className="item-name">{name}</span>
              <button
                type="button"
                disabled={moveDisabled}
                className="secondary-button"
                aria-label={`Вернуть «${name}» на колесо`}
                onClick={() => onMoveToList(index)}
              >
                Вернуть на колесо
              </button>
            </li>
          ))}
        </ul>
      )}
      {action && (
        <ConfirmModal
          message={
            isMove ? 'Вернуть все отложенные пункты на колесо?' : 'Очистить отложенные пункты?'
          }
          confirmLabel={isMove ? 'Вернуть все пункты' : 'Очистить отложенные'}
          onCancel={close}
          onConfirm={handleConfirm}
        />
      )}
    </section>
  )
})

export default BacklogPanel

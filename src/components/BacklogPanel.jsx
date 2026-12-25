import { memo, useId, useState } from 'react'
import useI18n from '../useI18n.js'
import ConfirmModal from './ConfirmModal.jsx'

const BacklogPanel = memo(function BacklogPanel({
  backlog,
  disabled,
  moveDisabled,
  onMoveToList,
  onMoveAllToList,
  onClear,
}) {
  const { t } = useI18n()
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
      <h2 id={titleId}>{t('backlogTitle')}</h2>
      {backlog.length > 0 && (
        <div className="panel-actions">
          <button
            type="button"
            disabled={moveDisabled}
            className="secondary-button"
            onClick={() => setAction('move')}
          >
            {t('returnAllToWheel')}
          </button>
          <button
            type="button"
            disabled={disabled}
            className="text-button"
            onClick={() => setAction('clear')}
          >
            {t('clearBacklog')}
          </button>
        </div>
      )}
      {backlog.length === 0 && <p className="muted">{t('noBacklogYet')}</p>}
      {backlog.length > 0 && (
        <ul className="entry-list">
          {backlog.map((name, index) => (
            <li className="entry entry-row" key={name}>
              <span className="item-name">{name}</span>
              <button
                type="button"
                disabled={moveDisabled}
                className="secondary-button"
                aria-label={t('returnItemToWheelAria', { name })}
                onClick={() => onMoveToList(index)}
              >
                {t('returnToWheel')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {action && (
        <ConfirmModal
          message={isMove ? t('returnAllConfirm') : t('clearBacklogConfirm')}
          confirmLabel={isMove ? t('returnAllConfirmButton') : t('clearBacklog')}
          onCancel={close}
          onConfirm={handleConfirm}
        />
      )}
    </section>
  )
})

export default BacklogPanel

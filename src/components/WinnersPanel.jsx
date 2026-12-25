import { memo, useId, useMemo, useState } from 'react'
import useI18n from '../useI18n.js'
import ConfirmModal from './ConfirmModal.jsx'

const WinnersPanel = memo(function WinnersPanel({ winners, disabled, onClear, onMoveToBacklog }) {
  const { t, formatDate } = useI18n()
  const titleId = useId()
  const [confirmClear, setConfirmClear] = useState(false)
  const close = () => setConfirmClear(false)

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
    onClear()
    close()
  }

  return (
    <section className="workspace-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('winnersTitle')}</h2>
      {winners.length > 0 && (
        <div className="panel-actions">
          <button
            type="button"
            disabled={disabled}
            className="text-button"
            onClick={() => setConfirmClear(true)}
          >
            {t('clearHistory')}
          </button>
        </div>
      )}
      {winners.length === 0 && <p className="muted">{t('noWinnersYet')}</p>}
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
                    aria-label={t('moveToBacklogAria', { name })}
                    onClick={() => onMoveToBacklog(index)}
                  >
                    {t('moveToBacklog')}
                  </button>
                )}
              </div>
              <time className="muted" dateTime={date}>
                {formatDate(date)}
              </time>
            </li>
          ))}
        </ul>
      )}
      {confirmClear && (
        <ConfirmModal
          message={t('clearHistoryConfirm')}
          confirmLabel={t('clearHistory')}
          onCancel={close}
          onConfirm={handleConfirm}
        />
      )}
    </section>
  )
})

export default WinnersPanel

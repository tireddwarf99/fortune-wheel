import useI18n from '../useI18n.js'

export default function UndoNotice({ message, onUndo }) {
  const { t } = useI18n()
  if (!message) return null
  const text = typeof message === 'string' ? message : t(message.key, message.params)
  return (
    <div className="undo-notice">
      <span role="status">{text}</span>
      <button type="button" className="secondary-button" onClick={onUndo}>
        {t('undoButton')}
      </button>
    </div>
  )
}

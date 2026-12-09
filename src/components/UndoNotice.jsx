export default function UndoNotice({ message, onUndo }) {
  if (!message) return null
  return (
    <div className="undo-notice">
      <span role="status">{message}</span>
      <button type="button" className="secondary-button" onClick={onUndo}>
        Отменить
      </button>
    </div>
  )
}

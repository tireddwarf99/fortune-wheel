import { useId } from 'react'
import Modal from './Modal.jsx'

export default function WinnerModal({ winner, title, onClose, onRemove }) {
  const winnerId = useId()

  return (
    <Modal title={title} variant="result" onCancel={onClose} descriptionId={winnerId}>
      <p id={winnerId} className="winner-name">
        {winner}
      </p>
      <div className="modal-actions">
        <button type="button" autoFocus className="secondary-button" onClick={onClose}>
          Закрыть
        </button>
        {onRemove && (
          <button type="button" className="secondary-button" onClick={onRemove}>
            Удалить из списка
          </button>
        )}
      </div>
    </Modal>
  )
}

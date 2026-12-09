import Modal from './Modal.jsx'

export default function ConfirmModal({ message, confirmLabel, onConfirm, onCancel }) {
  return (
    <Modal title={message} onCancel={onCancel}>
      <div className="modal-actions">
        <button type="button" autoFocus className="secondary-button" onClick={onCancel}>
          Отмена
        </button>
        <button type="button" className="confirm-button" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

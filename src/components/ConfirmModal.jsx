import useI18n from '../useI18n.js'
import Modal from './Modal.jsx'

export default function ConfirmModal({ message, confirmLabel, onConfirm, onCancel }) {
  const { t } = useI18n()
  return (
    <Modal title={message} onCancel={onCancel}>
      <div className="modal-actions">
        <button type="button" autoFocus className="secondary-button" onClick={onCancel}>
          {t('cancel')}
        </button>
        <button type="button" className="confirm-button" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

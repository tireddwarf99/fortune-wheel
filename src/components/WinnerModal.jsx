import { useId } from 'react'
import useI18n from '../useI18n.js'
import Modal from './Modal.jsx'

export default function WinnerModal({ winner, title, onClose, onRemove }) {
  const { t } = useI18n()
  const winnerId = useId()

  return (
    <Modal title={title} variant="result" onCancel={onClose} descriptionId={winnerId}>
      <p id={winnerId} className="winner-name">
        {winner}
      </p>
      <div className="modal-actions">
        <button type="button" autoFocus className="secondary-button" onClick={onClose}>
          {t('close')}
        </button>
        {onRemove && (
          <button type="button" className="secondary-button" onClick={onRemove}>
            {t('removeFromList')}
          </button>
        )}
      </div>
    </Modal>
  )
}

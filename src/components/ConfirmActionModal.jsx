import React from 'react';
import Modal from './Modal';

export default function ConfirmActionModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  isWorking = false,
  onConfirm,
  onClose
}) {
  return (
    <Modal
      title={title}
      isOpen={isOpen}
      onClose={isWorking ? () => {} : onClose}
      footer={(
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={isWorking}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${tone === 'danger' ? 'btn--danger' : 'btn--primary'}`}
            onClick={onConfirm}
            disabled={isWorking}
          >
            {isWorking ? 'Working...' : confirmLabel}
          </button>
        </>
      )}
    >
      <div className="confirm-action-modal__body">
        <p>{message}</p>
      </div>
    </Modal>
  );
}

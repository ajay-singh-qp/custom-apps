'use client';
import { ClientForm } from './ClientForm';

export function AddClientModal({ isOpen, onClose, onSaved }) {
  return (
    <ClientForm
      isOpen={isOpen}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

export default AddClientModal;

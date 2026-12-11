'use client';
import { useState } from 'react';
import { checkpointsApi } from '../api/checkpointsApi';
import { validateQBR } from '../utils/helpers';
import { CHECKPOINT_TYPES } from '../utils/constants';
import { useAlertModal } from '@/context/AlertModalContext';

export const useCheckpoints = (client, onUpdate) => {
  const { showConfirm } = useAlertModal();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const saveCheckpoint = async (formData, editingId) => {
    setError(null);
    const validationError = validateQBR(formData);
    if (validationError) {
      setError(validationError);
      return false;
    }

    setIsSubmitting(true);
    try {
      const typeInfo = CHECKPOINT_TYPES.find(t => t.value === formData.type);
      const payload = {
        ...formData,
        is_major_milestone: typeInfo.isMajor,
        date: formData.date || null
      };

      if (editingId) {
        await checkpointsApi.update(client.id, editingId, payload);
      } else {
        await checkpointsApi.create(client.id, payload);
      }
      
      if (onUpdate) onUpdate();
      return true;
    } catch (err) {
      setError("Failed to save checkpoint");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const deleteCheckpoint = async (id) => {
    const confirmed = await showConfirm({
      title: 'Delete Checkpoint',
      message: 'Are you sure you want to delete this checkpoint?',
      confirmText: 'Delete',
      variant: 'error',
    });
    if (!confirmed) return false;
    
    setIsSubmitting(true);
    try {
      await checkpointsApi.delete(client.id, id);
      if (onUpdate) onUpdate();
      return true;
    } catch (err) {
      setError("Failed to delete checkpoint");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    saveCheckpoint,
    deleteCheckpoint,
    isSubmitting,
    error
  };
};

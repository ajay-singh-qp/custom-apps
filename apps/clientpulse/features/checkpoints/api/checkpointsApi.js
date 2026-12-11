'use client';
import { api } from '../../../api/client';

export const checkpointsApi = {
  create: async (clientId, payload) => {
    const response = await api.post(`/clients/${clientId}/checkpoints`, payload);
    return response;
  },
  update: async (clientId, checkpointId, payload) => {
    const response = await api.patch(`/clients/${clientId}/checkpoints/${checkpointId}`, payload);
    return response;
  },
  delete: async (clientId, checkpointId) => {
    const response = await api.delete(`/clients/${clientId}/checkpoints/${checkpointId}`);
    return response;
  }
};

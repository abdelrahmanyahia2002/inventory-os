import apiClient from '../lib/apiClient';

export async function sendDigest(to) {
  const { data } = await apiClient.post('/notifications/send-digest', to ? { to } : {});
  return data;
}

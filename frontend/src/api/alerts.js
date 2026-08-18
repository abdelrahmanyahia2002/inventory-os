import apiClient from '../lib/apiClient';

export async function listAlerts(params = {}) {
  const { data } = await apiClient.get('/alerts', { params });
  return data;
}

export async function updateAlertStatus(id, status) {
  const { data } = await apiClient.patch(`/alerts/${id}`, { status });
  return data;
}

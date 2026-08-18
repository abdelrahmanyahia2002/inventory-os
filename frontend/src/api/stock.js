import apiClient from '../lib/apiClient';

export async function listStock(params = {}) {
  const { data } = await apiClient.get('/stock', { params });
  return data;
}

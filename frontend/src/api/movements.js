import apiClient from '../lib/apiClient';

export async function listMovements(params = {}) {
  const { data } = await apiClient.get('/movements', { params });
  return data;
}

export async function receiveStock(payload) {
  const { data } = await apiClient.post('/movements/receipt', payload);
  return data;
}

export async function issueStock(payload) {
  const { data } = await apiClient.post('/movements/issue', payload);
  return data;
}

export async function transferStock(payload) {
  const { data } = await apiClient.post('/movements/transfer', payload);
  return data;
}

export async function adjustStockCount(payload) {
  const { data } = await apiClient.post('/movements/adjustment', payload);
  return data;
}

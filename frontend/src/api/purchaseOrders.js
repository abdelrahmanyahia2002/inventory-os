import apiClient from '../lib/apiClient';

export async function listPurchaseOrders(params = {}) {
  const { data } = await apiClient.get('/purchase-orders', { params });
  return data;
}

export async function getPurchaseOrder(id) {
  const { data } = await apiClient.get(`/purchase-orders/${id}`);
  return data;
}

export async function createPurchaseOrder(payload) {
  const { data } = await apiClient.post('/purchase-orders', payload);
  return data;
}

export async function approvePurchaseOrder(id) {
  const { data } = await apiClient.patch(`/purchase-orders/${id}/approve`);
  return data;
}

export async function cancelPurchaseOrder(id) {
  const { data } = await apiClient.patch(`/purchase-orders/${id}/cancel`);
  return data;
}

export async function receivePurchaseOrder(id) {
  const { data } = await apiClient.post(`/purchase-orders/${id}/receive`);
  return data;
}

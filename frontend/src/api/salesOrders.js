import apiClient from '../lib/apiClient';

export async function listSalesOrders(params = {}) {
  const { data } = await apiClient.get('/sales-orders', { params });
  return data;
}

export async function getSalesOrder(id) {
  const { data } = await apiClient.get(`/sales-orders/${id}`);
  return data;
}

export async function createSalesOrder(payload) {
  const { data } = await apiClient.post('/sales-orders', payload);
  return data;
}

export async function confirmSalesOrder(id) {
  const { data } = await apiClient.patch(`/sales-orders/${id}/confirm`);
  return data;
}

export async function cancelSalesOrder(id) {
  const { data } = await apiClient.patch(`/sales-orders/${id}/cancel`);
  return data;
}

export async function fulfillSalesOrder(id) {
  const { data } = await apiClient.post(`/sales-orders/${id}/fulfill`);
  return data;
}

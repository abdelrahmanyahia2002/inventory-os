import apiClient from '../lib/apiClient';

export async function listWarehouses() {
  const { data } = await apiClient.get('/warehouses');
  return data;
}

export async function createWarehouse(payload) {
  const { data } = await apiClient.post('/warehouses', payload);
  return data;
}

export async function updateWarehouse(id, payload) {
  const { data } = await apiClient.put(`/warehouses/${id}`, payload);
  return data;
}

export async function deleteWarehouse(id) {
  const { data } = await apiClient.delete(`/warehouses/${id}`);
  return data;
}

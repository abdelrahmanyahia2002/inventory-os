import apiClient from '../lib/apiClient';

export async function listSuppliers() {
  const { data } = await apiClient.get('/suppliers');
  return data;
}

export async function createSupplier(payload) {
  const { data } = await apiClient.post('/suppliers', payload);
  return data;
}

export async function updateSupplier(id, payload) {
  const { data } = await apiClient.put(`/suppliers/${id}`, payload);
  return data;
}

export async function deleteSupplier(id) {
  const { data } = await apiClient.delete(`/suppliers/${id}`);
  return data;
}

import apiClient from '../lib/apiClient';

export async function login(email, password) {
  const { data } = await apiClient.post('/auth/login', { email, password });
  return data; // { token, user: { id, name, role } }
}

export async function register({ name, email, password, role }) {
  const { data } = await apiClient.post('/auth/register', { name, email, password, role });
  return data; // { id }
}

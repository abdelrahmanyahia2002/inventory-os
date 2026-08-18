import apiClient from '../lib/apiClient';

export async function getAbcAnalysis() {
  const { data } = await apiClient.get('/analytics/abc');
  return data;
}

export async function getStockAging() {
  const { data } = await apiClient.get('/analytics/aging');
  return data;
}

export async function getTurnover(days = 90) {
  const { data } = await apiClient.get('/analytics/turnover', { params: { days } });
  return data;
}

export async function getValuation() {
  const { data } = await apiClient.get('/analytics/valuation');
  return data;
}

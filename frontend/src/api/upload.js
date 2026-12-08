import { API_BASE_URL, getAuthToken } from './client';

export async function uploadMedia(files = []) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }

  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}/upload/media`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || `Upload thất bại (${res.status})`);
  }
  return data;
}
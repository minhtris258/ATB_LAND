import { request } from './client';

export const uploadApi = {
  uploadMedia(files) {
    const formData = new FormData();
    Array.from(files || []).forEach((file) => {
      formData.append('files', file);
    });
    return request('/upload/media', {
      method: 'POST',
      body: formData,
      isFormData: true,
    });
  },

  uploadImages(files) {
    return this.uploadMedia(files);
  },
};
import { apiClient } from "@/shared/api/apiClient";

export const adicionesService = {
  getAdiciones: async () => {
    try {
      const res = await apiClient.get("/adiciones", { noCache: true });
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.data)) return res.data;
      return [];
    } catch (_) {
      return [];
    }
  },

  getAdicionById: async (id) => {
    return await apiClient.get(`/adiciones/${id}`);
  },

  createAdicion: async (data) => {
    return await apiClient.post('/adiciones', data);
  },

  updateAdicion: async (id, data) => {
    return await apiClient.put(`/adiciones/${id}`, data);
  },

  deleteAdicion: async (id) => {
    return await apiClient.delete(`/adiciones/${id}`);
  }
};


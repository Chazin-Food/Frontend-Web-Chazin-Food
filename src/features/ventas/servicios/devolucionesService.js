import { apiClient } from "@/shared/api/apiClient";

export const devolucionesService = {
  getDevoluciones: async (filters = {}) => {
    return await apiClient.get("/devoluciones", { params: filters, noCache: true });
  },

  getStats: async () => {
    return await apiClient.get("/devoluciones/stats", { noCache: true });
  },

  getPoliticas: async () => {
    return await apiClient.get("/devoluciones/politicas");
  },

  checkVentaElegibilidad: async (idVenta) => {
    return await apiClient.get(`/devoluciones/elegibilidad/${idVenta}`, { noCache: true });
  },

  getMisDevoluciones: async (idCliente) => {
    return await apiClient.get("/devoluciones/mis-devoluciones", {
      params: idCliente ? { idCliente } : {},
      noCache: true
    });
  },

  getDevolucionById: async (id) => {
    return await apiClient.get(`/devoluciones/${id}`, { noCache: true });
  },

  createDevolucion: async (data) => {
    return await apiClient.post("/devoluciones", data);
  },

  updateEstadoDevolucion: async (id, data) => {
    return await apiClient.put(`/devoluciones/${id}/estado`, data);
  }
};


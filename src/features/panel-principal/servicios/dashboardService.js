import { apiClient } from "@/shared/api/apiClient";

export const dashboardService = {
  getStats: async (params = {}) => {
    return await apiClient.get("/dashboard/stats", { params, noCache: true });
  },

  getVentasChart: async (params = {}) => {
    return await apiClient.get("/dashboard/ventas-chart", { params, noCache: true });
  },

  getProductosPopulares: async (params = {}) => {
    return await apiClient.get("/dashboard/productos-populares", { params, noCache: true });
  },

  getAlertasStock: async (params) => {
    const opts = params && Object.keys(params).length > 0 ? { params, noCache: true } : { noCache: true };
    return await apiClient.get("/dashboard/alertas-stock", opts);
  },

  getVentasRecientes: async (params) => {
    const opts = params && Object.keys(params).length > 0 ? { params, noCache: true } : { noCache: true };
    return await apiClient.get("/dashboard/ventas-recientes", opts);
  },

  getComentariosObservaciones: async (params = {}) => {
    const res = await apiClient.get("/dashboard/comentarios-observaciones", { params, noCache: true });
    return {
      promedioGlobal: Number(res?.promedioGlobal || 0),
      totalResenas: Number(res?.totalResenas || 0),
      resenas: Array.isArray(res?.resenas) ? res.resenas : [],
      observaciones: Array.isArray(res?.observaciones) ? res.observaciones : []
    };
  },

  getDevolucionesPendientes: async () => {
    const res = await apiClient.get("/dashboard/devoluciones-pendientes", { noCache: true });
    if (Array.isArray(res)) return res;
    return Array.isArray(res?.data) ? res.data : [];
  }
};

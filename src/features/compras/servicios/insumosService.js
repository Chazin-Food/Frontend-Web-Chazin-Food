import { apiClient } from "@/shared/api/apiClient";

export const insumosService = {
  getInsumos: async (options = {}) => {
    const { tipoItem, esProducto, esAdicion, estado, categoria, page, limit, search, ...restOptions } = options || {};
    const extraParams = { ...(restOptions.params || {}) };
    if (tipoItem !== undefined && tipoItem !== null && tipoItem !== "") extraParams.tipoItem = tipoItem;
    if (esProducto !== undefined && esProducto !== null && esProducto !== "") extraParams.esProducto = esProducto;
    if (esAdicion !== undefined && esAdicion !== null && esAdicion !== "") extraParams.esAdicion = esAdicion;
    if (estado !== undefined && estado !== null && estado !== "") extraParams.estado = estado;
    if (categoria !== undefined && categoria !== null && categoria !== "") extraParams.categoria = categoria;
    if (page !== undefined && page !== null) extraParams.page = page;
    if (limit !== undefined && limit !== null) extraParams.limit = limit;
    if (search !== undefined && search !== null && String(search).trim() !== "") extraParams.search = search;
    const hasParams = Object.keys(extraParams).length > 0;
    return await apiClient.get("/insumos", hasParams ? { ...restOptions, params: extraParams } : restOptions);
  },

  checkVencimientos: async () => {
    return await apiClient.get("/insumos/check-vencimientos");
  },

  getCategorias: async () => {
    return await apiClient.get("/categorias-insumo");
  },

  getPapeleraInsumos: async () => {
    return await apiClient.get("/insumos/papelera");
  },

  getPapeleraPreparados: async () => {
    return await apiClient.get("/insumos-preparados/papelera");
  },

  createInsumo: async (data) => {
    return await apiClient.post("/insumos", data);
  },

  updateInsumo: async (id, data) => {
    return await apiClient.put(`/insumos/${id}`, data);
  },

  deleteInsumo: async (id) => {
    return await apiClient.delete(`/insumos/${id}`);
  },

  restoreInsumo: async (id) => {
    return await apiClient.put(`/insumos/${id}/restaurar`);
  },

  hardDeleteInsumo: async (id) => {
    return await apiClient.delete(`/insumos/${id}/fisico`);
  },

  // --- Insumos Preparados ---
  deleteLoteVencido: async (idInsumo, idLote) => {
    return await apiClient.delete(`/insumos/${idInsumo}/lotes/${idLote}`);
  },

  deleteLotesVencidos: async (idInsumo) => {
    return await apiClient.delete(`/insumos/${idInsumo}/lotes-vencidos`);
  },

  discardLotesSinFecha: async (idInsumo, data) => {
    return await apiClient.post(`/insumos/${idInsumo}/lotes-sin-fecha/descartar`, data);
  },
  getInsumosPreparados: async () => {
    return await apiClient.get("/insumos-preparados");
  },

  createPreparado: async (data) => {
    return await apiClient.post("/insumos-preparados", data);
  },

  updatePreparado: async (id, data) => {
    return await apiClient.put(`/insumos-preparados/${id}`, data);
  },

  deletePreparado: async (id) => {
    return await apiClient.delete(`/insumos-preparados/${id}`);
  },

  restorePreparado: async (id) => {
    return await apiClient.put(`/insumos-preparados/${id}/restaurar`);
  },

  hardDeletePreparado: async (id) => {
    return await apiClient.delete(`/insumos-preparados/${id}/fisico`);
  }
};

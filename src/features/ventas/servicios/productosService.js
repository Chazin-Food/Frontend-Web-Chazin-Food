import { apiClient } from "@/shared/api/apiClient";
import { notifyCatalogUpdated } from "@/shared/utils/secureStorage";
import { sanitizeCatalogProduct } from "@/shared/utils/brandUtils";

const sanitizeProductListResponse = (data) => {
  if (Array.isArray(data)) return data.map(sanitizeCatalogProduct);
  if (data && Array.isArray(data.data)) {
    return { ...data, data: data.data.map(sanitizeCatalogProduct) };
  }
  return data;
};

export const productosService = {
  getProductos: async (params = null) => {
    const query = params && typeof params === "object"
      ? `?${new URLSearchParams(params).toString()}`
      : "";
    const res = await apiClient.get(`/productos${query}`);
    return sanitizeProductListResponse(res);
  },

  getProductoById: async (id) => {
    const res = await apiClient.get(`/productos/${id}`);
    if (!res) return null;
    if (res && typeof res === "object" && res.data && typeof res.data === "object" && !Array.isArray(res.data)) {
      return sanitizeCatalogProduct(res.data);
    }
    return sanitizeCatalogProduct(res);
  },

  getPapeleraProductos: async () => {
    const res = await apiClient.get("/productos/papelera");
    return sanitizeProductListResponse(res);
  },

  getCategorias: async () => {
    return await apiClient.get("/categorias-producto");
  },

  createProducto: async (data) => {
    const res = await apiClient.post("/productos", data);
    notifyCatalogUpdated();
    return res;
  },

  updateProducto: async (id, data) => {
    const res = await apiClient.put(`/productos/${id}`, data);
    notifyCatalogUpdated();
    return res;
  },

  deleteProducto: async (id) => {
    const res = await apiClient.delete(`/productos/${id}`);
    notifyCatalogUpdated();
    return res;
  },

  restoreProducto: async (id) => {
    const res = await apiClient.put(`/productos/${id}/restaurar`);
    notifyCatalogUpdated();
    return res;
  },

  hardDeleteProducto: async (id) => {
    const res = await apiClient.delete(`/productos/${id}/fisico`);
    notifyCatalogUpdated();
    return res;
  },

  toggleVarianteEstado: async (idProducto, idVariante, estado) => {
    const res = await apiClient.patch(`/productos/${idProducto}/variantes/${idVariante}/estado`, { estado });
    notifyCatalogUpdated();
    return res;
  }
};

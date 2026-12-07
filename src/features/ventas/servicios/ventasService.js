import { apiClient } from "@/shared/api/apiClient";

export const ventasService = {
  getVentas: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.periodo) query.append("periodo", params.periodo);
    if (params.estado && params.estado !== "Todos") query.append("estado", params.estado);
    if (params.search) query.append("search", params.search);
    if (params.fechaInicio) query.append("fechaInicio", params.fechaInicio);
    if (params.fechaFin) query.append("fechaFin", params.fechaFin);
    if (params.origen && params.origen !== "Todos") query.append("origen", params.origen);
    if (params.tipoEntrega && params.tipoEntrega !== "Todos") query.append("tipoEntrega", params.tipoEntrega);
    if (params.metodoPago && params.metodoPago !== "Todos") query.append("metodoPago", params.metodoPago);
    if (params.page !== undefined && params.page !== null) query.append("page", String(params.page));
    if (params.limit !== undefined && params.limit !== null) query.append("limit", String(params.limit));
    if (params.misPedidos) query.append("misPedidos", "1");
    const qs = query.toString();
    return await apiClient.get(`/ventas${qs ? `?${qs}` : ""}`, { noCache: true });
  },

  getMyOrders: async (currentUser = null) => {
    const res = await ventasService.getVentas({ misPedidos: true });
    const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
    if (!currentUser || typeof currentUser !== "object") {
      return list;
    }
    const uid = Number(currentUser.idUsuario || currentUser.id || 0);
    const cid = Number(currentUser.idCliente || 0);
    const emailNorm = String(currentUser.email || currentUser.correo || "").trim().toLowerCase();
    return list.filter((v) => {
      if (!v) return false;
      const vUid = Number(v.idUsuario || v.usuario?.idUsuario || v.usuario?.id || 0);
      const vCid = Number(v.idCliente || v.cliente?.idCliente || 0);
      const vEmail = String(v.clienteEmail || v.cliente?.email || v.usuario?.email || "").trim().toLowerCase();
      if (uid && vUid === uid) return true;
      if (cid && vCid === cid) return true;
      if (emailNorm && vEmail && vEmail === emailNorm) return true;
      return false;
    });
  },

  getStats: async (paramsOrPeriodo) => {
    const params = typeof paramsOrPeriodo === "string"
      ? { periodo: paramsOrPeriodo }
      : (paramsOrPeriodo || {});
    const query = new URLSearchParams();
    if (params.periodo) query.append("periodo", params.periodo);
    if (params.estado && params.estado !== "Todos") query.append("estado", params.estado);
    if (params.fechaInicio) query.append("fechaInicio", params.fechaInicio);
    if (params.fechaFin) query.append("fechaFin", params.fechaFin);
    if (params.origen && params.origen !== "Todos") query.append("origen", params.origen);
    if (params.tipoEntrega && params.tipoEntrega !== "Todos") query.append("tipoEntrega", params.tipoEntrega);
    if (params.metodoPago && params.metodoPago !== "Todos") query.append("metodoPago", params.metodoPago);
    const qs = query.toString();
    return await apiClient.get(`/ventas/stats${qs ? `?${qs}` : ""}`, { noCache: true });
  },

  getVentaById: async (id) => {
    return await apiClient.get(`/ventas/${id}`, { noCache: true });
  },

  createVenta: async (data) => {
    return await apiClient.post("/ventas", data);
  },

  updateEstadoVenta: async (id, estado) => {
    return await apiClient.put(`/ventas/${id}/estado`, { estado });
  },

  updateTiempoEntrega: async (id, tiempoEstimadoEntrega, modoTiempoEntrega = "MANUAL") => {
    return await apiClient.put(`/ventas/${id}/tiempo-entrega`, { tiempoEstimadoEntrega, modoTiempoEntrega });
  },

  cancelarVenta: async (id) => {
    return await apiClient.put(`/ventas/${id}/cancelar`);
  },

  confirmarEntregaCliente: async (id) => {
    return await apiClient.put(`/ventas/${id}/confirmar-entrega`);
  },

  agregarProductosVenta: async (id, payload) => {
    return await apiClient.post(`/ventas/${id}/productos`, payload);
  },

  registrarPagoAdicional: async (id, payload = {}) => {
    return await apiClient.post(`/ventas/${id}/pago-adicional`, payload);
  }
};

/**
 * Determina si una venta es de Punto de Venta (POS) / Punto Físico / Venta rápida / Hecha por Vendedor.
 * En estas ventas en persona, el cobro se realiza directamente en mostrador o caja (las ventas online se confirman automáticamente vía Wompi).
 */
export function isVentaFisicaOPos(v) {
  if (!v) return false;
  const origen = String(v.origen || "").toUpperCase().trim();
  const tipoVenta = String(v.tipoVenta || "").toUpperCase().trim();
  const origenNombre = String(v.origenNombre || "").toLowerCase().trim();
  const metodo = String(v.metodoPago || "").toLowerCase().trim();

  // Si tiene indicador explícito de punto físico, POS, venta rápida, mostrador o vendedor
  if (
    origen === "PUNTO_FISICO" ||
    origen === "POS" ||
    origen === "VENTA_RAPIDA" ||
    tipoVenta === "PUNTO_DE_VENTA" ||
    tipoVenta === "POS" ||
    tipoVenta === "VENTA_RAPIDA" ||
    tipoVenta === "MOSTRADOR" ||
    origenNombre.includes("físico") ||
    origenNombre.includes("fisico") ||
    origenNombre.includes("pos") ||
    origenNombre.includes("mostrador") ||
    origenNombre.includes("rápida") ||
    origenNombre.includes("rapida") ||
    metodo.includes("efectivo") ||
    Boolean(v.idVendedor) ||
    Boolean(v.vendedor)
  ) {
    return true;
  }

  // Si NO es venta online ni delivery web
  const isOnline = origen === "ONLINE" || tipoVenta === "DOMICILIO" || origenNombre.includes("online");
  return !isOnline;
}

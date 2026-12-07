import { useState, useEffect } from "react";
import { Eye, FileText, Calendar, XCircle, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ShoppingCart, CheckCircle2, Wallet } from "lucide-react";
import { COLOMBIA_TZ, parseDateOnlySafe, formatTime12h } from "@/shared/utils/dateUtils";

const estadoConfig = {
  RECIBIDA:         { cls: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300", label: "Confirmada" },
  Recibida:         { cls: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300", label: "Confirmada" },
  Completada:       { cls: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300", label: "Confirmada" },
  COMPLETADA:       { cls: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300", label: "Confirmada" },
  EN_ESPERA:        { cls: "bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300", label: "En espera" },
  DEVUELTA_PARCIAL: { cls: "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300", label: "Devuelta Parcial" },
  CANCELADA:        { cls: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300", label: "Cancelada" },
  Anulada:          { cls: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300", label: "Anulada" },
};

const tipoCompraBadges = {
  INSUMOS: { cls: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700", label: "Insumos" },
  REVENTA: { cls: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800", label: "Reventa" },
  MIXTA:   { cls: "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800", label: "Mixta" }
};

function getTipoCompraMeta(c) {
  const explicit = String(c?.tipoCompra || "").toUpperCase().trim();
  if (tipoCompraBadges[explicit]) return tipoCompraBadges[explicit];
  const dets = Array.isArray(c?.detalles) ? c.detalles : [];
  let rev = 0;
  let ins = 0;
  for (const d of dets) {
    if (Number(d?.insumo?.esProducto || 0) === 1 || d?.tipoItem === "PRODUCTO_REVENTA") rev++;
    else ins++;
  }
  if (rev > 0 && ins > 0) return tipoCompraBadges.MIXTA;
  if (rev > 0) return tipoCompraBadges.REVENTA;
  return tipoCompraBadges.INSUMOS;
}

function esEstadoRecibida(estado) {
  const e = String(estado || "").toUpperCase();
  return e === "RECIBIDA" || e === "COMPLETADA";
}
function esEstadoCancelada(estado) {
  const e = String(estado || "").toUpperCase();
  return e === "CANCELADA" || e === "ANULADA";
}
function esEstadoEnEspera(estado) {
  return String(estado || "").toUpperCase() === "EN_ESPERA";
}

function getCompraGestionFlags(c) {
  let dc = c?.detallesCancelacion;
  if (typeof dc === "string") {
    try { dc = JSON.parse(dc); } catch (_) { dc = null; }
  }
  const obj = dc && !Array.isArray(dc) && typeof dc === "object" ? dc : null;
  const estDin = String(obj?.estadoDinero || "").toUpperCase();
  const estMerc = String(obj?.estadoMercancia || "").toUpperCase();
  const esperaRecepcion = esEstadoEnEspera(c?.estado) || obj?.inventarioAplicado === false || estMerc === "EN_PROCESO";
  const esperaDinero = Boolean(obj) && (estDin === "EN_PROCESO" || estDin === "PENDIENTE");
  const reembolsado = Boolean(obj) && (estDin === "REEMBOLSADO" || estDin === "ENTREGA_INMEDIATA");
  const montoReembolsado = Number(obj?.montoReembolsado || 0);
  return { esperaRecepcion, esperaDinero, reembolsado, montoReembolsado };
}

export function ComprasTable({
  compras = [],
  onViewDetail,
  onCancelar,
  onConfirmarRecepcion,
  onConfirmarReembolso,
  procesandoId = null,
  currentPage: controlledPage,
  pageSize: controlledPageSize,
  totalItems: controlledTotalItems,
  onPageChange,
  onPageSizeChange,
  serverPaginated = false
}) {
  const [internalPageSize, setInternalPageSize] = useState(5);
  const [internalPage, setInternalPage] = useState(1);

  useEffect(() => {
    if (!onPageChange) setInternalPage(1);
  }, [compras.length, onPageChange]);

  const currentPage = controlledPage !== undefined ? Number(controlledPage) || 1 : internalPage;
  const pageSize = controlledPageSize !== undefined ? Number(controlledPageSize) || 5 : internalPageSize;
  const totalRecords = serverPaginated && controlledTotalItems !== undefined ? Number(controlledTotalItems) : compras.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginated = serverPaginated ? compras : compras.slice(startIndex, startIndex + pageSize);

  const setCurrentPage = (updater) => {
    const nextVal = typeof updater === "function" ? updater(safePage) : updater;
    const clamped = Math.min(Math.max(1, Number(nextVal) || 1), totalPages);
    if (onPageChange) onPageChange(clamped);
    else setInternalPage(clamped);
  };

  const handlePageSizeChange = (newSize) => {
    if (onPageSizeChange) onPageSizeChange(newSize);
    else {
      setInternalPageSize(newSize);
      setInternalPage(1);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs overflow-hidden">
      {/* Mobile / Tablet Cards (< md) */}
      <div className="md:hidden divide-y divide-gray-100 dark:divide-gray-800">
        {totalRecords === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            No se encontraron compras registradas
          </div>
        ) : (
          paginated.map((c) => {
            const estadoInfo = estadoConfig[c.estado] || {
              cls: "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300",
              label: c.estado || "Desconocido",
            };
            const fecha = c.fechaCompra || c.fecha;
            const estaRecibida = esEstadoRecibida(c.estado);
            const estaCancelada = esEstadoCancelada(c.estado);
            const estaEnEspera = esEstadoEnEspera(c.estado);
            const estaDevueltaParcial = String(c.estado || "").toUpperCase() === "DEVUELTA_PARCIAL";
            const flags = getCompraGestionFlags(c);
            const numItems = c.detalles?.length || c.items?.length || 0;

            return (
              <div key={c.id || c.idCompra} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      estaCancelada
                        ? "bg-red-50 dark:bg-red-900/30 text-red-400"
                        : estaRecibida
                        ? "bg-green-50 dark:bg-green-900/30 text-green-600"
                        : "bg-red-50 dark:bg-red-900/30 text-[#d2414c]"
                    }`}>
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-gray-900 dark:text-gray-100 truncate">
                        {c.numeroFactura || `OC-${String(c.id || c.idCompra).padStart(4, "0")}`}
                      </p>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] text-gray-400 font-mono">ID #{c.id || c.idCompra}</span>
                        <span className={`inline-flex items-center px-1.5 py-0.2 rounded-md text-[10px] font-bold border ${getTipoCompraMeta(c).cls}`}>
                          {getTipoCompraMeta(c).label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${estadoInfo.cls}`}>
                    {estadoInfo.label}
                  </span>
                </div>

                <div className="bg-gray-50/70 dark:bg-gray-800/40 rounded-xl p-2.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500 dark:text-gray-400">Proveedor:</span>
                    <span className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                      {c.proveedorNombre && !["Sin proveedor", "Proveedor Genérico", "Proveedor Desconocido"].includes(c.proveedorNombre)
                        ? c.proveedorNombre
                        : "Sin proveedor"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-gray-500 dark:text-gray-400">
                      <Calendar className="w-3.5 h-3.5" />
                      {fecha ? (parseDateOnlySafe(fecha)?.toLocaleDateString("es-CO", { timeZone: COLOMBIA_TZ, day: "2-digit", month: "short", year: "numeric" }) || "Sin fecha") : "Sin fecha"}
                    </span>
                    {numItems > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                        <ShoppingCart className="w-3 h-3" />
                        {numItems} {numItems === 1 ? "ítem" : "ítems"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 block">Compra / Venta Ref.</span>
                    <span className="text-base font-black text-gray-900 dark:text-gray-100 block">
                      ${Number(c.total || 0).toLocaleString("es-CO")}
                    </span>
                    {(() => {
                      const dets = Array.isArray(c.detalles) ? c.detalles : [];
                      const ventaRefTotal = dets.reduce((acc, d) => {
                        const pv = Number(d.insumo?.precioVenta || 0);
                        return acc + (pv > 0 ? pv * Number(d.cantidad || 1) : 0);
                      }, 0);
                      if (dets.length === 1 && Number(dets[0]?.insumo?.precioVenta || 0) > 0) {
                        return (
                          <span className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 block">
                            C: ${Number(dets[0].precioUnitario || 0).toLocaleString("es-CO")} · V: ${Number(dets[0].insumo.precioVenta).toLocaleString("es-CO")}
                          </span>
                        );
                      }
                      if (ventaRefTotal > 0) {
                        return (
                          <span className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 block">
                            Venta ref.: ${Math.round(ventaRefTotal).toLocaleString("es-CO")}
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {flags.esperaRecepcion && onConfirmarRecepcion && (
                      <button
                        onClick={() => onConfirmarRecepcion(c.id || c.idCompra)}
                        disabled={procesandoId === (c.id || c.idCompra)}
                        title="Confirmar productos recibidos y actualizar stock"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Recibido</span>
                      </button>
                    )}
                    {flags.esperaDinero && onConfirmarReembolso && (
                      <button
                        onClick={() => onConfirmarReembolso(c.id || c.idCompra)}
                        disabled={procesandoId === (c.id || c.idCompra)}
                        title="Marcar dinero reembolsado como ya recibido"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>$ Recibido</span>
                      </button>
                    )}
                    {!estaCancelada && !estaEnEspera && !estaDevueltaParcial && onCancelar && (
                      <button
                        onClick={() => onCancelar(c.id || c.idCompra)}
                        disabled={procesandoId === (c.id || c.idCompra)}
                        title="Anular compra"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Anular</span>
                      </button>
                    )}
                    <button
                      onClick={() => onViewDetail(c)}
                      title="Ver Detalle"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (md+) — sin scroll horizontal */}
      <div className="hidden md:block w-full overflow-hidden focus:outline-none">
        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-gray-50/50 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-800 text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              <th className="px-3 py-3.5 w-[21%]">Factura / Compra</th>
              <th className="px-3 py-3.5 w-[24%]">Proveedor</th>
              <th className="px-3 py-3.5 w-[14%]">Fecha</th>
              <th className="px-2.5 py-3.5 text-center w-[10%]">Ítems</th>
              <th className="px-3 py-3.5 w-[15%]">Compra / Venta Ref.</th>
              <th className="px-2.5 py-3.5 text-center w-[10%]">Estado</th>
              <th className="px-2.5 py-3.5 text-center w-[8%]">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs sm:text-sm">
            {totalRecords === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                  No se encontraron compras registradas
                </td>
              </tr>
            ) : (
              paginated.map((c) => {
                const estadoInfo = estadoConfig[c.estado] || {
                  cls: "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300",
                  label: c.estado || "Desconocido",
                };
                const fecha = c.fechaCompra || c.fecha;
                const estaRecibida = esEstadoRecibida(c.estado);
                const estaCancelada = esEstadoCancelada(c.estado);
                const estaEnEspera = esEstadoEnEspera(c.estado);
                const estaDevueltaParcial = String(c.estado || "").toUpperCase() === "DEVUELTA_PARCIAL";
                const flags = getCompraGestionFlags(c);
                const numItems = c.detalles?.length || c.items?.length || 0;

                return (
                  <tr key={c.id || c.idCompra} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/50 transition-colors">
                    <td className="px-3.5 sm:px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          estaCancelada
                            ? "bg-red-50 dark:bg-red-900/30 text-red-400"
                            : estaRecibida
                            ? "bg-green-50 dark:bg-green-900/30 text-green-600"
                            : "bg-red-50 dark:bg-red-900/30 text-[#d2414c]"
                        }`}>
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                            {c.numeroFactura || `OC-${String(c.id || c.idCompra).padStart(4, "0")}`}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-[11px] text-gray-400 font-mono">ID: #{c.id || c.idCompra}</span>
                            <span className={`inline-flex items-center px-1.5 py-0.2 rounded-md text-[10px] font-bold border ${getTipoCompraMeta(c).cls}`}>
                              {getTipoCompraMeta(c).label}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 font-medium text-gray-900 dark:text-gray-100">
                      {c.proveedorNombre && c.proveedorNombre !== "Sin proveedor" && c.proveedorNombre !== "Proveedor Genérico" && c.proveedorNombre !== "Proveedor Desconocido" ? (
                        <span className="block truncate" title={c.proveedorNombre}>{c.proveedorNombre}</span>
                      ) : (
                        <span className="text-gray-400 italic font-normal text-xs bg-gray-50 dark:bg-gray-800 px-2 py-0.5 rounded-lg border border-gray-100 dark:border-gray-700 inline-block">
                          Sin proveedor
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 sm:px-4 py-3.5 text-gray-600 dark:text-gray-300 text-xs">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-gray-400" />
                        {fecha
                          ? (parseDateOnlySafe(fecha)?.toLocaleDateString("es-CO", {
                              timeZone: COLOMBIA_TZ,
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            }) || "Sin fecha")
                          : "Sin fecha"}
                      </div>
                    </td>
                    <td className="px-3.5 sm:px-4 py-3.5 text-center">
                      {numItems > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                          <ShoppingCart className="w-3 h-3" />
                          {numItems} {numItems === 1 ? "ítem" : "ítems"}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-3.5 sm:px-4 py-3.5 whitespace-nowrap">
                      <div className="leading-tight">
                        <span className="font-bold text-gray-900 dark:text-gray-100 block">
                          ${Number(c.total || 0).toLocaleString("es-CO")}
                        </span>
                        {(() => {
                          const dets = Array.isArray(c.detalles) ? c.detalles : [];
                          if (dets.length === 1) {
                            const d0 = dets[0];
                            const pc = Number(d0.precioUnitario || 0);
                            const pv = Number(d0.insumo?.precioVenta || 0);
                            return (
                              <span
                                className="text-[10.5px] font-semibold text-gray-500 dark:text-gray-400 block"
                                title={`Compra unit.: $${pc.toLocaleString("es-CO")} | Venta unit.: ${pv > 0 ? `$${pv.toLocaleString("es-CO")}` : "Sin definir"}`}
                              >
                                C: ${pc.toLocaleString("es-CO")} ·{" "}
                                <span className={pv > 0 ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-gray-400"}>
                                  V: {pv > 0 ? `$${pv.toLocaleString("es-CO")}` : "—"}
                                </span>
                              </span>
                            );
                          }
                          const ventaRefTotal = dets.reduce((acc, d) => {
                            const pv = Number(d.insumo?.precioVenta || 0);
                            return acc + (pv > 0 ? pv * Number(d.cantidad || 1) : 0);
                          }, 0);
                          if (ventaRefTotal > 0) {
                            const tooltipList = dets
                              .map((d) => `${d.insumo?.nombre || `#${d.idInsumo}`}: Compra $${Number(d.precioUnitario || 0).toLocaleString("es-CO")} / Venta ${Number(d.insumo?.precioVenta || 0) > 0 ? `$${Number(d.insumo.precioVenta).toLocaleString("es-CO")}` : "—"}`)
                              .join("\n");
                            return (
                              <span
                                className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 block"
                                title={tooltipList}
                              >
                                Vta ref.: ${Math.round(ventaRefTotal).toLocaleString("es-CO")}
                              </span>
                            );
                          }
                          return (
                            <span className="text-[10px] text-gray-400 block">Vta ref.: —</span>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="px-3.5 sm:px-4 py-3.5 text-center">
                      <div className="flex flex-col items-center gap-0.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${estadoInfo.cls}`}>
                          {estadoInfo.label}
                        </span>
                        {flags.esperaDinero && (
                          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                            $ pendiente
                          </span>
                        )}
                        {c.fechaCancelacion && (
                          <span className="text-[9px] text-gray-400 font-mono" title="Fecha y hora de devolución / cancelación">
                            {new Date(c.fechaCancelacion).toLocaleDateString("es-CO", { timeZone: COLOMBIA_TZ, day: "2-digit", month: "2-digit" })} {formatTime12h(c.fechaCancelacion, "")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3.5 sm:px-4 py-3.5 text-center">
                      <div className="inline-flex items-center justify-center gap-1">
                        {flags.esperaRecepcion && onConfirmarRecepcion && (
                          <button
                            onClick={() => onConfirmarRecepcion(c.id || c.idCompra)}
                            disabled={procesandoId === (c.id || c.idCompra)}
                            title="Confirmar productos recibidos y actualizar stock"
                            className="p-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-900/20 text-amber-600 dark:text-amber-400 transition-colors disabled:opacity-40 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {flags.esperaDinero && onConfirmarReembolso && (
                          <button
                            onClick={() => onConfirmarReembolso(c.id || c.idCompra)}
                            disabled={procesandoId === (c.id || c.idCompra)}
                            title="Marcar dinero reembolsado como ya recibido"
                            className="p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 transition-colors disabled:opacity-40 cursor-pointer"
                          >
                            <Wallet className="w-4 h-4" />
                          </button>
                        )}
                        {!estaCancelada && !estaEnEspera && !estaDevueltaParcial && onCancelar && (
                          <button
                            onClick={() => onCancelar(c.id || c.idCompra)}
                            disabled={procesandoId === (c.id || c.idCompra)}
                            title="Anular compra (revierte stock)"
                            className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 dark:text-red-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => onViewDetail(c)}
                          title="Ver Detalle"
                          className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-400 transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="p-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-500 dark:text-gray-400">
        <div className="flex items-center gap-2">
          <span>Mostrar:</span>
          <select
            value={pageSize}
            onChange={(e) => handlePageSizeChange(Number(e.target.value))}
            className="px-3 py-1.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
          <span>registros</span>
        </div>

        <div>
          Mostrando {totalRecords === 0 ? 0 : startIndex + 1} a {Math.min(startIndex + pageSize, totalRecords)} de {totalRecords} registros
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={safePage === 1}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
            disabled={safePage === 1}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="w-8 h-8 rounded-full bg-[#d2414c] text-white flex items-center justify-center font-bold text-xs mx-1">
            {safePage}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
            disabled={safePage === totalPages}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={safePage === totalPages}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

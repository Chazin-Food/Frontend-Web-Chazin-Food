import { useState } from "react";
import { Eye, ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight, RotateCcw, AlertTriangle, CheckCircle, PackageX, UserCheck } from "lucide-react";

export function DevolucionesTable({
  devoluciones = [],
  currentPage: controlledPage,
  onPageChange,
  pageSize: controlledPageSize,
  onPageSizeChange,
  onViewDetail,
  onResolve,
  canManage = true
}) {
  const [localPageSize, setLocalPageSize] = useState(5);
  const [localCurrentPage, setLocalCurrentPage] = useState(1);

  const pageSize = controlledPageSize ?? localPageSize;
  const setPageSize = onPageSizeChange ?? setLocalPageSize;
  const rawCurrentPage = controlledPage ?? localCurrentPage;
  const setCurrentPage = onPageChange ?? setLocalCurrentPage;

  const totalRecords = devoluciones.length;
  const totalPages = Math.ceil(totalRecords / pageSize) || 1;
  const currentPage = Math.min(Math.max(1, Number(rawCurrentPage || 1)), totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedDevoluciones = devoluciones.slice(startIndex, startIndex + pageSize);

  const formatCurrency = (val) => {
    const num = Number(val || 0);
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0
    }).format(num);
  };

  const getEstadoBadge = (estado) => {
    const est = String(estado || "PENDIENTE").toUpperCase();
    switch (est) {
      case "PENDIENTE":
        return {
          label: "Pendiente",
          classes: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
        };
      case "APROBADA":
        return {
          label: "Aprobada",
          classes: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60"
        };
      case "COMPLETADA":
        return {
          label: "Completada",
          classes: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
        };
      case "RECHAZADA":
        return {
          label: "Rechazada",
          classes: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60"
        };
      default:
        return {
          label: estado,
          classes: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
        };
    }
  };

  const getMotivoBadge = (motivo) => {
    const m = String(motivo || "").toLowerCase();
    if (m.includes("mal estado")) {
      return "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50";
    }
    return "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50";
  };

  const getResolucionBadge = (resolucion) => {
    const r = String(resolucion || "").toLowerCase();
    if (r.includes("dinero") && r.includes("cambio")) {
      return "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50";
    }
    if (r.includes("dinero")) {
      return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50";
    }
    return "bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50";
  };

  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs overflow-hidden">
      {/* Mobile / Tablet Cards (< lg) */}
      <div className="lg:hidden divide-y divide-gray-100 dark:divide-gray-800">
        {totalRecords === 0 ? (
          <div className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
            <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 mx-auto mb-2">
              <RotateCcw className="w-6 h-6" />
            </div>
            <p className="font-semibold text-gray-700 dark:text-gray-200 text-sm">No hay devoluciones registradas</p>
            <p className="text-xs text-gray-400 mt-1">No se encontraron solicitudes que coincidan con los criterios seleccionados.</p>
          </div>
        ) : (
          paginatedDevoluciones.map((d) => {
            const badge = getEstadoBadge(d.estado);
            const clienteNombre = d.cliente?.nombre || d.venta?.cliente?.nombre || "Cliente General";
            const fechaStr = d.fecha
              ? new Date(d.fecha).toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "2-digit", month: "short", year: "numeric" })
              : "-";
            const prodsCount = Array.isArray(d.productosDevueltos)
              ? d.productosDevueltos.reduce((acc, p) => acc + Number(p.cantidad || 1), 0)
              : 0;

            return (
              <div key={d.idDevolucion} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-sm text-red-600 dark:text-red-400">
                        {d.codigoDevolucion || `DEV-${d.idDevolucion}`}
                      </span>
                      <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                        · {d.codigoVenta || (d.idVenta ? `VEN-${String(d.idVenta).padStart(4, "0")}` : "-")}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate mt-0.5">{clienteNombre}</p>
                    <p className="text-xs text-gray-600 dark:text-gray-300">{fechaStr} · {prodsCount} {prodsCount === 1 ? "unidad" : "unidades"}</p>
                  </div>
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${badge.classes}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${getMotivoBadge(d.motivo)}`}>
                    {d.motivo}
                  </span>
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${getResolucionBadge(d.tipoResolucion)}`}>
                    {d.tipoResolucion}
                  </span>
                  {d.codigoVentaReemplazo && (
                    <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200 border border-sky-200 dark:border-sky-800">
                      Reposición: {d.codigoVentaReemplazo}
                    </span>
                  )}
                </div>

                {Array.isArray(d.productosDevueltos) && d.productosDevueltos.length > 0 && (
                  <div className="text-xs text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800/60 p-2 rounded-xl space-y-0.5">
                    {d.productosDevueltos.map((prod, pi) => (
                      <div key={pi}>
                        <strong>Pidió:</strong> {prod.productoPedido || prod.nombre}
                        {prod.productoEntregado && (
                          <span className="text-amber-700 dark:text-amber-300"> · <strong>Recibió:</strong> {prod.productoEntregado}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <div>
                    <span className="text-xs uppercase font-bold text-gray-500 dark:text-gray-400 block">Valor devuelto</span>
                    <span className="text-base font-black text-gray-900 dark:text-white">
                      {Number(d.valorDevuelto || 0) > 0 ? formatCurrency(d.valorDevuelto) : "Reposición"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onViewDetail && onViewDetail(d)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-100 text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver</span>
                    </button>
                    {canManage && (d.estado === "PENDIENTE" || d.estado === "APROBADA") && (
                      <button
                        onClick={() => onResolve && onResolve(d)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Gestionar</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (lg+) — sin scroll horizontal y columnas alineadas */}
      <div className="hidden lg:block w-full overflow-x-auto">
        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-gray-50/80 dark:bg-gray-800/70 border-b border-gray-100 dark:border-gray-800 text-xs font-bold text-gray-600 dark:text-gray-300 tracking-wider uppercase">
              <th className="px-3 py-3.5 w-[11%]">DEVOLUCIÓN</th>
              <th className="px-3 py-3.5 w-[10%]">VENTA</th>
              <th className="px-3 py-3.5 w-[14%]">CLIENTE</th>
              <th className="px-2.5 py-3.5 w-[13%]">MOTIVO</th>
              <th className="px-2.5 py-3.5 w-[16%]">RESOLUCIÓN</th>
              <th className="px-2.5 py-3.5 w-[14%]">PRODUCTOS / CAMBIO</th>
              <th className="px-3 py-3.5 text-right w-[9%]">VALOR</th>
              <th className="px-2.5 py-3.5 text-center w-[7%]">ESTADO</th>
              <th className="px-2.5 py-3.5 text-center w-[6%]">ACCIONES</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
            {totalRecords === 0 ? (
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400">
                      <RotateCcw className="w-6 h-6" />
                    </div>
                    <span className="font-semibold text-gray-700 dark:text-gray-200 text-sm">No hay devoluciones registradas</span>
                    <span className="text-xs text-gray-400">No se encontraron solicitudes que coincidan con los criterios seleccionados.</span>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedDevoluciones.map((d) => {
                const badge = getEstadoBadge(d.estado);
                const clienteNombre = d.cliente?.nombre || d.venta?.cliente?.nombre || "Cliente General";
                const fechaStr = d.fecha
                  ? new Date(d.fecha).toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "2-digit", month: "short", year: "numeric" })
                  : "-";
                const prodsCount = Array.isArray(d.productosDevueltos)
                  ? d.productosDevueltos.reduce((acc, p) => acc + Number(p.cantidad || 1), 0)
                  : 0;

                return (
                  <tr
                    key={d.idDevolucion}
                    className="hover:bg-gray-50/60 dark:hover:bg-gray-800/40 transition-colors group"
                  >
                    {/* Código Devolución y Fecha apilados */}
                    <td className="px-3 py-3.5 align-middle">
                      <div className="flex flex-col leading-snug min-w-0">
                        <span className="font-bold text-red-600 dark:text-red-400 truncate">
                          {d.codigoDevolucion || `DEV-${d.idDevolucion}`}
                        </span>
                        <span className="text-xs text-gray-600 dark:text-gray-300 font-normal mt-0.5 truncate">
                          {fechaStr}
                        </span>
                      </div>
                    </td>

                    {/* Venta Asociada */}
                    <td className="px-3 py-3.5 align-middle whitespace-nowrap">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                          {d.codigoVenta || (d.idVenta ? `VEN-${String(d.idVenta).padStart(4, "0")}` : "-")}
                        </span>
                        {d.politicaInfo?.cumplePlazo && (
                          <span
                            title="Dentro del plazo de 2 días de la política"
                            className="inline-flex items-center text-xs text-emerald-600 dark:text-emerald-400 shrink-0"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Cliente */}
                    <td className="px-3 py-3.5 align-middle">
                      <div className="font-semibold text-gray-900 dark:text-gray-100 truncate" title={clienteNombre}>
                        {clienteNombre}
                      </div>
                      <div className="text-xs text-gray-600 dark:text-gray-300 truncate mt-0.5">
                        {d.cliente?.documento || d.venta?.cliente?.documento || "Sin doc"}
                      </div>
                    </td>

                    {/* Motivo según Política */}
                    <td className="px-2.5 py-3.5 align-middle">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold leading-tight ${getMotivoBadge(d.motivo)}`}>
                        {d.motivo}
                      </span>
                    </td>

                    {/* Resolución */}
                    <td className="px-2.5 py-3.5 align-middle">
                      <div className="flex flex-col items-start gap-1 min-w-0">
                        <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-semibold leading-snug ${getResolucionBadge(d.tipoResolucion)}`}>
                          {d.tipoResolucion}
                        </span>
                        {d.codigoVentaReemplazo && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200 border border-sky-200 dark:border-sky-800/60">
                            Reposición: {d.codigoVentaReemplazo}
                          </span>
                        )}
                        {String(d.tipoResolucion || "").toLowerCase().includes("dinero") && (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${
                            d.estadoReembolso === "REALIZADO"
                              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60"
                              : d.estadoReembolso === "NO_VALIDO"
                                ? "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200 border-rose-200 dark:border-rose-800/60"
                                : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200 border-amber-200 dark:border-amber-800/60"
                          }`}>
                            {d.estadoReembolso === "REALIZADO"
                              ? "Reembolso hecho"
                              : d.estadoReembolso === "NO_VALIDO"
                                ? "Reembolso no válido"
                                : `Reembolso pendiente${d.datosReembolso?.banco ? ` (${d.datosReembolso.banco})` : ""}`}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Productos / Pedido vs Entregado */}
                    <td className="px-2.5 py-3.5 align-middle">
                      <div className="space-y-0.5 text-xs">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 font-semibold">
                          <PackageX className="w-3.5 h-3.5 text-gray-600 dark:text-gray-300" />
                          {prodsCount} {prodsCount === 1 ? "und" : "unds"}
                        </span>
                        {Array.isArray(d.productosDevueltos) && d.productosDevueltos[0] && (
                          <div className="text-xs text-gray-700 dark:text-gray-300 leading-snug">
                            <span className="font-semibold block truncate" title={d.productosDevueltos[0].productoPedido || d.productosDevueltos[0].nombre}>
                              {d.productosDevueltos[0].productoPedido || d.productosDevueltos[0].nombre}
                            </span>
                            {d.productosDevueltos[0].productoEntregado && (
                              <span className="text-amber-700 dark:text-amber-300 block truncate" title={`Recibió: ${d.productosDevueltos[0].productoEntregado}`}>
                                Recibió: {d.productosDevueltos[0].productoEntregado}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Valor devuelto */}
                    <td className="px-3 py-3.5 text-right align-middle font-bold text-gray-900 dark:text-white whitespace-nowrap tabular-nums">
                      {Number(d.valorDevuelto || 0) > 0 ? (
                        formatCurrency(d.valorDevuelto)
                      ) : (
                        <span className="text-gray-600 dark:text-gray-300 font-semibold text-xs">Reposición</span>
                      )}
                    </td>

                    {/* Estado */}
                    <td className="px-2.5 py-3.5 text-center align-middle whitespace-nowrap">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${badge.classes}`}>
                        {badge.label}
                      </span>
                    </td>

                    {/* Acciones con columnas fijas para alineación vertical exacta entre filas */}
                    <td className="px-2.5 py-3.5 text-center align-middle whitespace-nowrap">
                      <div className={`inline-grid items-center justify-items-center gap-1 ${canManage ? "grid-cols-2 w-[68px]" : "grid-cols-1"}`}>
                        <button
                          type="button"
                          onClick={() => onViewDetail && onViewDetail(d)}
                          title="Ver detalle completo"
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {canManage && (
                          d.estado === "PENDIENTE" || d.estado === "APROBADA" ? (
                            <button
                              type="button"
                              onClick={() => onResolve && onResolve(d)}
                              title="Gestionar / Resolver devolución"
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-500 dark:text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                            >
                              <UserCheck className="w-4 h-4" />
                            </button>
                          ) : (
                            <span className="w-8 h-8 inline-block" aria-hidden="true" />
                          )
                        )}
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
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              if (!onPageSizeChange) setCurrentPage(1);
            }}
            className="px-3 py-1.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium outline-none"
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
            disabled={currentPage === 1}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage(Math.max(currentPage - 1, 1))}
            disabled={currentPage === 1}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="w-7 h-7 rounded-full bg-red-500 text-white flex items-center justify-center font-bold text-xs mx-1">
            {currentPage}
          </span>
          <button
            onClick={() => setCurrentPage(Math.min(currentPage + 1, totalPages))}
            disabled={currentPage === totalPages}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}


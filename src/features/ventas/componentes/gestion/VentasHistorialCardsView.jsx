import { useState } from "react";
import { Calendar, Clock, Eye, Globe, Store, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { formatNombreCompleto } from "@/shared/utils/validationUtils";
import { formatTime12h, formatDateSafe } from "@/shared/utils/dateUtils";

const MAX_VISIBLE_PILLS = 4;

export function VentasHistorialCardsView({
  ventas,
  onViewDetail,
  currentPage: controlledPage,
  pageSize: controlledPageSize,
  totalItems: controlledTotalItems,
  onPageChange,
  onPageSizeChange,
  serverPaginated = false
}) {
  const [internalPage, setInternalPage] = useState(1);
  const [internalPageSize, setInternalPageSize] = useState(5);

  const itemsToDisplay = Array.isArray(ventas) ? ventas : [];

  if (itemsToDisplay.length === 0) {
    return (
      <div className="py-12 text-center text-gray-500 dark:text-gray-400 text-sm font-semibold bg-gray-50/50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800">
        No se encontraron ventas en el historial con los filtros aplicados.
      </div>
    );
  }

  const currentPage = controlledPage !== undefined ? Number(controlledPage) || 1 : internalPage;
  const pageSize = controlledPageSize !== undefined ? Number(controlledPageSize) || 5 : internalPageSize;
  const totalRecords =
    serverPaginated && controlledTotalItems !== undefined ? Number(controlledTotalItems) : itemsToDisplay.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedVentas = serverPaginated ? itemsToDisplay : itemsToDisplay.slice(startIndex, startIndex + pageSize);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      if (onPageChange) onPageChange(newPage);
      else setInternalPage(newPage);
    }
  };

  const handlePageSizeChange = (newSize) => {
    if (onPageSizeChange) onPageSizeChange(newSize);
    else {
      setInternalPageSize(newSize);
      setInternalPage(1);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
        {paginatedVentas.map((v, index) => {
          const rawName = typeof v?.cliente === "string" ? v.cliente : (v?.clienteNombre || v?.cliente?.nombre || "Cliente General");
          const clienteNombre = formatNombreCompleto(rawName) || "Cliente General";
          const inicial = clienteNombre.trim().charAt(0).toUpperCase() || "C";
          const codigo = v?.numeroVenta || v?.codigoPedido || `PED-${String(v?.id || index + 1).padStart(3, "0")}`;
          const fechaStr = formatDateSafe(v?.fecha || v?.fechaVenta, "—");
          const horarioStr = formatTime12h(v?.horario || v?.fecha || v?.fechaVenta, "—");
          const totalNum = Number(v?.total || v?.subtotal || 0);
          const isOnline = v?.origen === "ONLINE" || v?.tipoVenta === "DOMICILIO" || v?.origenNombre === "Venta Online";

          const descPct = Number(v?.descuentoPorcentaje || 0);
          const descMonto = Number(v?.descuentoAplicado || v?.montoDescuento || 0);
          const hasDiscount = descPct > 0 || descMonto > 0;
          const originalPriceNum = Number(
            v?.precioOriginal && v.precioOriginal > totalNum
              ? v.precioOriginal
              : descPct > 0
              ? Math.round(totalNum / (1 - descPct / 100))
              : totalNum
          );
          const discountPct = descPct;

          const productosList =
            Array.isArray(v?.productos) && v.productos.length > 0
              ? v.productos
              : Array.isArray(v?.detalles) && v.detalles.length > 0
              ? v.detalles.map((d) => ({ cantidad: d.cantidad || 1, nombre: d.observaciones || `Producto #${d.idVariante}` }))
              : [];

          const visibleProductos = productosList.slice(0, MAX_VISIBLE_PILLS);
          const hiddenProductosCount = Math.max(0, productosList.length - MAX_VISIBLE_PILLS);

          return (
            <div
              key={v?.id || index}
              className="py-5 px-2 space-y-3 text-left"
            >
              {/* Row: Avatar + Info left, Price + Detalle right */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#d2414c] text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {inicial}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm truncate">
                        {clienteNombre}
                      </h3>
                      <span className="text-xs font-mono text-gray-400">
                        {codigo}
                      </span>
                      {/* Origen de la Venta (Ítem 123) */}
                      {isOnline ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/60 shadow-2xs">
                          <Globe className="w-3 h-3 text-blue-500 shrink-0" />
                          <span>Venta Online</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60 shadow-2xs">
                          <Store className="w-3 h-3 text-emerald-500 shrink-0" />
                          <span>Punto Físico</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-400 dark:text-gray-500 mt-0.5 font-mono">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{fechaStr}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{horarioStr}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Price + Detalle */}
                <div className="text-right shrink-0 flex flex-col items-end gap-1">
                  {hasDiscount && (
                    <span className="text-xs text-gray-400 line-through font-mono">
                      ${originalPriceNum.toLocaleString("es-CO")}
                    </span>
                  )}
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold text-gray-900 dark:text-gray-100">
                      ${totalNum.toLocaleString("es-CO")}
                    </span>
                    {hasDiscount && (
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        -{discountPct}% desc.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onViewDetail && onViewDetail(v)}
                    className="flex items-center gap-1 text-xs font-bold text-[#d2414c] hover:text-[#bf3742] transition-colors cursor-pointer mt-0.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Detalle</span>
                  </button>
                </div>
              </div>

              {/* Product Item Pills (acotadas para mantener tarjetas legibles con pedidos grandes) */}
              {productosList.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-13">
                  {visibleProductos.map((p, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 rounded-full text-xs font-medium bg-gray-50 dark:bg-gray-800/80 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700/80 max-w-[260px] truncate"
                      title={`${p.cantidad || 1}x ${p.nombre || p.nombreProducto || "Producto"}`}
                    >
                      {p.cantidad || 1}x {p.nombre || p.nombreProducto || "Producto"}
                    </span>
                  ))}
                  {hiddenProductosCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onViewDetail && onViewDetail(v)}
                      className="px-3 py-1 rounded-full text-xs font-bold bg-[#fff7f7] dark:bg-rose-950/40 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/60 hover:bg-[#fbdce0]/50 dark:hover:bg-rose-900/50 transition-colors cursor-pointer whitespace-nowrap"
                      title={`Ver los ${productosList.length} productos de esta venta`}
                    >
                      +{hiddenProductosCount} más
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination Footer */}
      {totalRecords > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-gray-100 dark:border-gray-800 text-xs text-gray-500 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <span>Mostrar:</span>
            <select
              value={pageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              aria-label="Ventas por página"
              className="px-2 py-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg font-medium text-gray-700 dark:text-gray-200 cursor-pointer"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
            <span>registros por página</span>
          </div>

          <div className="flex items-center gap-4">
            <span>
              Página {safePage} de {totalPages} ({totalRecords} registros en total)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handlePageChange(1)}
                disabled={safePage === 1}
                className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Primera página"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handlePageChange(safePage - 1)}
                disabled={safePage === 1}
                className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Página anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="px-2.5 py-1 bg-[#d2414c] text-white font-semibold rounded-lg text-xs">
                {safePage}
              </span>

              <button
                type="button"
                onClick={() => handlePageChange(safePage + 1)}
                disabled={safePage === totalPages}
                className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Página siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handlePageChange(totalPages)}
                disabled={safePage === totalPages}
                className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Última página"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

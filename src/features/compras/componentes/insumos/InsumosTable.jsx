import React, { useState, useEffect } from "react";
import {
  Eye,
  Edit,
  Trash2,
  Package,
  Sparkles,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Power,
  ShoppingCart,
  AlertTriangle,
  FlaskConical
} from "lucide-react";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";
import { getColombiaDateISO, extractDateOnlyISO } from "@/shared/utils/dateUtils";
import { parsePaqueteSize } from "@/features/fichas-tecnicas/utils/costoUtils";

export function InsumosTable({
  insumos = [],
  onEdit,
  onDelete,
  onView,
  onToggleEstado,
  onRegistrarCompra,
  onReabastecer,
  canEdit = true,
  canDelete = true,
  currentPage: controlledPage,
  pageSize: controlledPageSize,
  totalItems: controlledTotalItems,
  onPageChange,
  onPageSizeChange,
  serverPaginated = false
}) {
  const [internalPageSize, setInternalPageSize] = useState(5);
  const [internalPage, setInternalPage] = useState(1);

  // Reset pagination when insumos length changes
  useEffect(() => {
    if (!onPageChange) setInternalPage(1);
  }, [insumos.length, onPageChange]);

  const currentPage = controlledPage !== undefined ? Number(controlledPage) || 1 : internalPage;
  const pageSize = controlledPageSize !== undefined ? Number(controlledPageSize) || 5 : internalPageSize;
  const totalRecords = serverPaginated && controlledTotalItems !== undefined ? Number(controlledTotalItems) : insumos.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedInsumos = serverPaginated ? insumos : insumos.slice(startIndex, startIndex + pageSize);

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

  const todayStr = getColombiaDateISO();

  const isExpiredOnColDate = (fechaVal) => {
    const iso = extractDateOnlyISO(fechaVal);
    return Boolean(iso && iso < todayStr);
  };

  const renderInsumoAvatar = (i, isPreparado) => {
    const rawImg = i.imagen || i.foto || "";
    const isUrl = Boolean(
      rawImg && (rawImg.startsWith("http") || rawImg.startsWith("/") || rawImg.startsWith("data:"))
    );
    const catStr =
      typeof i.categoria === "string"
        ? i.categoria
        : i.categoriaNombre || i.categoria?.nombre || "";
    const esAdicion =
      i.esAdicion === 1 || i.esAdicion === true || i.esAdicion === "1";

    return (
      <div
        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 overflow-hidden border shadow-2xs ${
          isPreparado || esAdicion
            ? "bg-[#fff7f7] dark:bg-rose-950/35 border-[#fbdce0] dark:border-rose-900/50 text-[#bf3742] dark:text-rose-300"
            : "bg-[#faf8f8] dark:bg-gray-800 border-gray-200/70 dark:border-gray-700/60 text-gray-600 dark:text-gray-300"
        }`}
      >
        {isUrl ? (
          <img
            src={rawImg}
            alt={i.nombre}
            className="w-full h-full object-cover rounded-xl"
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.display = "none";
              const fallback = e.currentTarget.nextElementSibling;
              if (fallback) fallback.style.display = "flex";
            }}
          />
        ) : null}
        <div
          className="w-full h-full flex items-center justify-center"
          style={{ display: isUrl ? "none" : "flex" }}
        >
          {isPreparado ? (
            <ChefHat className="w-4 h-4 text-[#d2414c] dark:text-rose-300" />
          ) : (
            <FoodIcon
              name={rawImg || i.nombre}
              category={catStr}
              size={16}
              stroke={1.75}
              className={
                esAdicion
                  ? "text-[#d2414c] dark:text-rose-300"
                  : "text-gray-600 dark:text-gray-300"
              }
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs overflow-hidden w-full">
      {/* Mobile / Tablet Cards (< lg) */}
      <div className="lg:hidden divide-y divide-gray-100 dark:divide-gray-800">
        {totalRecords === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            No se encontraron insumos registrados
          </div>
        ) : (
          paginatedInsumos.map((i, index) => {
            const isPreparado = i.tipo === "Preparado";
            const controlarStock = i.controlarStock !== false;
            const isActivo = i.estado === "Activo" || i.estado === 1 || i.estado === "1";
            const isBajo = controlarStock && (i.stock || 0) <= (i.stockMinimo || 0) && (i.stock || 0) > 0;
            const isAgotado = controlarStock ? (i.stock || 0) === 0 : !isActivo;
            const tieneLoteVencido = (i.lotes || []).some(
              (l) => l.estado === "VENCIDO" || isExpiredOnColDate(l.fechaVencimiento)
            );
            const vencidoDirecto = isExpiredOnColDate(i.fechaVencimiento);
            const estaVencido = tieneLoteVencido || vencidoDirecto;
            const stockLabel = !controlarStock
              ? (isActivo ? "Disponible" : "Agotado")
              : isAgotado ? "Agotado" : isBajo ? "Bajo" : "Normal";
            const stockBadgeClass = !controlarStock
              ? (isActivo
                  ? "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                  : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300")
              : isAgotado
              ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300"
              : isBajo
              ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
              : "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300";
            const catNombre = isPreparado
              ? i.categoriaNombre || (typeof i.categoria === "string" ? i.categoria : "Preparado Interno")
              : typeof i.categoria === "string"
              ? i.categoria
              : i.categoriaNombre || i.categoria?.nombre || "Sin categoría";
            const esAdicion = i.esAdicion === 1 || i.esAdicion === true || i.esAdicion === "1";
            const esProductoDirecto = i.esProducto === 1 || i.esProducto === true || i.esProducto === "1";
            const precioVentaVal = Number(i.precioVenta || 0);
            const stockNum = Number(i.stock || 0);
            const tieneStockActivo = controlarStock && stockNum > 0;
            const tieneCompras = Boolean(i.tieneCompras || (i.totalCompras && i.totalCompras > 0));
            const noSePuedeEliminar = tieneStockActivo || tieneCompras || i.puedeEliminarse === false;
            const motivoBloqueoEliminacion = tieneStockActivo
              ? `No se puede eliminar: cuenta con stock activo (${stockNum} ${i.unidadMedida || 'und'}). El stock debe ser 0 para eliminarlo.`
              : tieneCompras
              ? "No se puede eliminar: ya fue asociado a compras registradas en el historial."
              : "No se puede eliminar este insumo.";

            return (
              <div key={i.id || i.idInsumo || `ins-mob-${index}`} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {renderInsumoAvatar(i, isPreparado)}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-sm text-[#1e293b] dark:text-gray-100 truncate">{i.nombre}</p>
                        {isPreparado && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                            <ChefHat className="w-2.5 h-2.5" /> Prep
                          </span>
                        )}
                        {estaVencido && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800">
                            <AlertTriangle className="w-2.5 h-2.5" /> Vencido
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                        #{i.id || i.idInsumo || startIndex + index + 1} · {catNombre}
                      </p>
                      {esAdicion && (
                        <span className="inline-flex items-center gap-0.5 mt-1 mr-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[#fff7f7] dark:bg-rose-950/40 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60">
                          <Sparkles className="w-2.5 h-2.5" /> Adición (+${Number(i.precioAdicion || 0).toLocaleString("es-CO")})
                        </span>
                      )}
                      {esProductoDirecto && (
                        <span className="inline-flex items-center gap-0.5 mt-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                          <Package className="w-2.5 h-2.5" /> También es producto
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${stockBadgeClass}`}>
                      {stockLabel}
                    </span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      i.estado === "Activo"
                        ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300"
                        : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
                    }`}>
                      {i.estado || "Activo"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-gray-50/80 dark:bg-gray-800/50 rounded-xl p-2.5 text-center">
                  <div>
                    <span className="block text-[10px] text-gray-400 uppercase font-bold">Stock</span>
                    {controlarStock ? (
                      <span className="text-xs font-black text-gray-900 dark:text-gray-100">
                        {String(i.unidadMedida || "").toLowerCase().includes("paq") && i.tamanioPaquete ? (
                          <>
                            {i.stock ?? 0} <span className="font-normal text-gray-500">Paq ({Number(((Number(i.stock ?? 0)) * parsePaqueteSize(i.tamanioPaquete)).toFixed(2))} und)</span>
                          </>
                        ) : (
                          <>
                            {i.stock ?? 0} <span className="font-normal text-gray-500">{i.unidadMedida || "und"}</span>
                          </>
                        )}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">Sin control</span>
                    )}
                  </div>
                  <div className="border-x border-gray-200/70 dark:border-gray-700/70">
                    <span className="block text-[10px] text-gray-400 uppercase font-bold">Mín / Máx</span>
                    <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                      {controlarStock ? `${i.stockMinimo ?? 0} / ${i.stockMaximo ?? (isPreparado ? 0 : 0)}` : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-gray-400 uppercase font-bold">Compra / Venta</span>
                    <span className="text-xs font-black text-gray-900 dark:text-gray-100 block">
                      ${Number(i.precioUnitario || i.costo || 0).toLocaleString("es-CO")}
                    </span>
                    {precioVentaVal > 0 && (
                      <span className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 block">
                        Vta: ${precioVentaVal.toLocaleString("es-CO")}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-1">
                  {isActivo && !isPreparado && (onRegistrarCompra || onReabastecer) && (estaVencido || isAgotado || isBajo) && (
                    <button
                      onClick={() => (onRegistrarCompra || onReabastecer)(i)}
                      title="Registrar compra del insumo"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <ShoppingCart className="w-4 h-4" />
                    </button>
                  )}
                  {onToggleEstado && canEdit && (() => {
                    const bloquearInactivarPorStock = !isPreparado && isActivo && tieneStockActivo;
                    return (
                      <button
                        onClick={() => onToggleEstado(i)}
                        title={
                          bloquearInactivarPorStock
                            ? `No se puede inactivar mientras tenga stock activo (${stockNum} ${i.unidadMedida || "und"})`
                            : isActivo ? "Inactivar insumo" : "Activar insumo"
                        }
                        className={`p-2 rounded-xl cursor-pointer ${
                          bloquearInactivarPorStock
                            ? "bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-500/60 dark:text-emerald-400/50"
                            : isActivo
                              ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400"
                              : "bg-gray-100 dark:bg-gray-800 text-gray-400"
                        }`}
                      >
                        <Power className="w-4 h-4" />
                      </button>
                    );
                  })()}
                  {onView && (
                    <button
                      onClick={() => onView(i)}
                      title="Ver detalles"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  )}
                  {canEdit && (
                    <button
                      onClick={() => onEdit(i)}
                      title="Editar insumo"
                      className="p-2 rounded-xl bg-red-50 dark:bg-red-950/30 text-[#d2414c] cursor-pointer"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() =>
                        noSePuedeEliminar
                          ? onDelete(i.id || i.idInsumo, i.nombre, i.tipo, { noSePuedeEliminar, motivoBloqueoEliminacion })
                          : onDelete(i.id || i.idInsumo, i.nombre, i.tipo)
                      }
                      title={noSePuedeEliminar ? motivoBloqueoEliminacion : "Eliminar insumo"}
                      className={`p-2 rounded-xl ${
                        noSePuedeEliminar
                          ? "bg-gray-100 dark:bg-gray-800 text-gray-300 dark:text-gray-600 cursor-not-allowed"
                          : "bg-red-50 dark:bg-red-950/30 text-red-500 cursor-pointer"
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (lg+) — sin scroll horizontal */}
      <div className="hidden lg:block w-full overflow-hidden focus:outline-none">
        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-[#faf8f8] dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800 text-[10px] sm:text-[11px] font-bold text-gray-600 dark:text-gray-300 tracking-wider uppercase">
              <th className="px-2 py-3 w-[6%] text-center">ID</th>
              <th className="px-2.5 py-3 w-[20%]">NOMBRE</th>
              <th className="px-2 py-3 w-[13%]">CATEGORÍA</th>
              <th className="px-2 py-3 w-[10%]">STOCK</th>
              <th className="px-1.5 py-3 text-center w-[5%]" title="Cantidad Mínima de Alerta">MÍN.</th>
              <th className="px-1.5 py-3 text-center w-[6%]" title="Cantidad Máxima de Capacidad">MÁX.</th>
              <th className="px-2 py-3 w-[10%]" title="Precio de Compra y Precio de Venta">COMPRA / VENTA</th>
              <th className="px-1.5 py-3 text-center w-[8%]" title="Estado del Nivel de Stock">NIVEL</th>
              <th className="px-1.5 py-3 text-center w-[8%]">ESTADO</th>
              <th className="px-2 py-3 text-center w-[15%]">ACCIONES</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
            {totalRecords === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="px-4 py-8 text-center text-gray-500 dark:text-gray-400"
                >
                  No se encontraron insumos registrados
                </td>
              </tr>
            ) : (
              paginatedInsumos.map((i, index) => {
                const isPreparado = i.tipo === "Preparado";
                const controlarStock = i.controlarStock !== false;
                const isActivo = i.estado === "Activo" || i.estado === 1 || i.estado === "1";
                const isBajo =
                  controlarStock && (i.stock || 0) <= (i.stockMinimo || 0) && (i.stock || 0) > 0;
                const isAgotado = controlarStock ? (i.stock || 0) === 0 : !isActivo;
                const tieneLoteVencido = (i.lotes || []).some(
                  (l) =>
                    l.estado === "VENCIDO" ||
                    isExpiredOnColDate(l.fechaVencimiento)
                );
                const vencidoDirecto = isExpiredOnColDate(i.fechaVencimiento);
                const estaVencido = tieneLoteVencido || vencidoDirecto;

                const stockLabel = !controlarStock
                  ? (isActivo ? "Disponible" : "Agotado")
                  : isAgotado
                  ? "Agotado"
                  : isBajo
                    ? "Bajo"
                    : "Normal";
                const stockBadgeClass = !controlarStock
                  ? (isActivo
                      ? "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                      : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300")
                  : isAgotado
                  ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300"
                  : isBajo
                    ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                    : "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300";

                const catNombre = isPreparado
                  ? i.categoriaNombre ||
                  (typeof i.categoria === "string"
                    ? i.categoria
                    : "Preparado Interno")
                  : typeof i.categoria === "string"
                    ? i.categoria
                    : i.categoriaNombre || i.categoria?.nombre || "Sin categoría";

                const esAdicion =
                  i.esAdicion === 1 || i.esAdicion === true || i.esAdicion === "1";
                const esProductoDirecto =
                  i.esProducto === 1 || i.esProducto === true || i.esProducto === "1";
                const precioVentaVal = Number(i.precioVenta || 0);

                const stockNum = Number(i.stock || 0);
                const tieneStockActivo = controlarStock && stockNum > 0;
                const tieneCompras = Boolean(i.tieneCompras || (i.totalCompras && i.totalCompras > 0));
                const noSePuedeEliminar = tieneStockActivo || tieneCompras || i.puedeEliminarse === false;
                const motivoBloqueoEliminacion = tieneStockActivo
                  ? `No se puede eliminar: cuenta con stock activo (${stockNum} ${i.unidadMedida || 'und'}). El stock debe ser 0 para eliminarlo.`
                  : tieneCompras
                    ? "No se puede eliminar: ya fue asociado a compras registradas en el historial."
                    : "No se puede eliminar este insumo.";

                return (
                  <tr
                    key={i.id || i.idInsumo || index}
                    className="hover:bg-gray-50/50 dark:hover:bg-gray-800/50 transition-colors"
                  >
                    <td className="px-2 py-2 text-gray-500 dark:text-gray-400 font-medium text-center text-xs">
                      {i.id || i.idInsumo || startIndex + index + 1}
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderInsumoAvatar(i, isPreparado)}
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <span
                              className="font-bold text-[#1e293b] dark:text-gray-100 truncate text-xs"
                              title={i.nombre}
                            >
                              {i.nombre}
                            </span>
                            {isPreparado && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 shrink-0">
                                <ChefHat className="w-2.5 h-2.5 text-gray-500" />
                                <span>Prep</span>
                              </span>
                            )}
                            {estaVencido && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800 shrink-0">
                                <AlertTriangle className="w-2.5 h-2.5 text-[#d2414c]" />
                                <span>Vencido</span>
                              </span>
                            )}
                            {(i.estado === "Inactivo" ||
                              i.estado === 0 ||
                              i.estado === "0") && (
                                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 shrink-0">
                                  Inactivo
                                </span>
                              )}
                          </div>
                          {(esAdicion || esProductoDirecto) && (
                            <div className="flex items-center gap-1 flex-wrap">
                              {esAdicion && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold bg-[#fff7f7] dark:bg-rose-950/40 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 shrink-0">
                                  <Sparkles className="w-2.5 h-2.5 text-[#e5636b]" />
                                  <span>
                                    Adición (+${Number(i.precioAdicion || 0).toLocaleString("es-CO")})
                                  </span>
                                </span>
                              )}
                              {esProductoDirecto && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 shrink-0">
                                  <Package className="w-2.5 h-2.5" />
                                  <span>Producto directo</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td
                      className="px-2 py-2 text-gray-600 dark:text-gray-300 text-xs truncate max-w-[110px]"
                      title={catNombre}
                    >
                      {catNombre}
                    </td>
                    <td className="px-2 py-2 font-semibold text-gray-900 dark:text-gray-100 whitespace-nowrap text-xs">
                      {controlarStock ? (
                        <>
                          {String(i.unidadMedida || "").toLowerCase().includes("paq") && i.tamanioPaquete ? (
                          <>
                            {i.stock ?? 0}{" "}
                            <span className="text-[10px] text-gray-500 font-normal">
                              Paq ({Number(((Number(i.stock ?? 0)) * parsePaqueteSize(i.tamanioPaquete)).toFixed(2))} und)
                            </span>
                          </>
                        ) : (
                          <>
                            {i.stock ?? 0}{" "}
                            <span className="text-[10px] text-gray-500 font-normal">
                              {i.unidadMedida || "und"}
                            </span>
                          </>
                        )}
                        </>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                          Sin control
                        </span>
                      )}
                    </td>
                    <td className="px-1.5 py-2 text-gray-700 dark:text-gray-300 font-medium text-center whitespace-nowrap text-xs">
                      {controlarStock
                        ? (i.stockMinimo !== undefined && i.stockMinimo !== null ? i.stockMinimo : 0)
                        : "—"}
                    </td>
                    <td className="px-1.5 py-2 text-gray-700 dark:text-gray-300 font-medium text-center whitespace-nowrap text-xs">
                      {controlarStock
                        ? (i.stockMaximo !== undefined && i.stockMaximo !== null ? i.stockMaximo : 0)
                        : "—"}
                    </td>
                    <td className="px-2 py-2 text-gray-900 dark:text-gray-100 font-medium whitespace-nowrap text-xs">
                      <div className="leading-tight">
                        <span className="block font-semibold">
                          ${Number(i.precioUnitario || i.costo || 0).toLocaleString("es-CO")}
                        </span>
                        {precioVentaVal > 0 ? (
                          <span className="block text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            Vta: ${precioVentaVal.toLocaleString("es-CO")}
                          </span>
                        ) : (
                          <span className="block text-[10px] text-gray-400">Vta: —</span>
                        )}
                      </div>
                    </td>
                    <td className="px-1.5 py-2 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${stockBadgeClass}`}
                      >
                        {stockLabel}
                      </span>
                    </td>
                    <td className="px-1.5 py-2 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${i.estado === "Activo"
                            ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300"
                            : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
                          }`}
                      >
                        {i.estado || "Activo"}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-0.5">
                        {/* Slot 1: Registrar compra (ancho fijo para alinear columnas verticalmente) */}
                        <span className="w-7 h-7 inline-flex items-center justify-center">
                          {isActivo && !isPreparado && (onRegistrarCompra || onReabastecer) && (estaVencido || isAgotado || isBajo) ? (
                            <button
                              onClick={() => (onRegistrarCompra || onReabastecer)(i)}
                              title="Registrar compra del insumo"
                              className="w-7 h-7 rounded-lg text-gray-500 dark:text-gray-400 hover:text-[#bf3742] dark:hover:text-rose-300 hover:bg-[#fff7f7] dark:hover:bg-rose-950/30 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                        </span>

                        {/* Slot 2: Activar / Inactivar */}
                        {onToggleEstado && canEdit && (() => {
                          const bloquearInactivarPorStock = !isPreparado && isActivo && tieneStockActivo;
                          return (
                            <button
                              onClick={() => onToggleEstado(i)}
                              title={
                                bloquearInactivarPorStock
                                  ? `No se puede inactivar mientras tenga stock activo (${stockNum} ${i.unidadMedida || "und"})`
                                  : isActivo
                                    ? "Inactivar insumo"
                                    : "Activar insumo"
                              }
                              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                bloquearInactivarPorStock
                                  ? "text-gray-300 dark:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800"
                                  : isActivo
                                    ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                    : "text-gray-400 hover:text-emerald-600 hover:bg-gray-100 dark:hover:bg-gray-800"
                              }`}
                            >
                              <Power className="w-3.5 h-3.5 stroke-[2.1]" />
                            </button>
                          );
                        })()}

                        {/* Slot 3: Ver detalle */}
                        {onView && (
                          <button
                            onClick={() => onView(i)}
                            title="Ver detalles del insumo"
                            className="w-7 h-7 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 stroke-[2]" />
                          </button>
                        )}

                        {/* Slot 4: Editar */}
                        {canEdit && (
                          <button
                            onClick={() => onEdit(i)}
                            title="Editar insumo"
                            className="w-7 h-7 rounded-lg text-gray-500 dark:text-gray-400 hover:text-[#bf3742] dark:hover:text-rose-300 hover:bg-[#fff7f7] dark:hover:bg-rose-950/30 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5 stroke-[2]" />
                          </button>
                        )}

                        {/* Slot 5: Eliminar */}
                        {canDelete && (
                          noSePuedeEliminar ? (
                            <button
                              onClick={() =>
                                onDelete(i.id || i.idInsumo, i.nombre, i.tipo, { noSePuedeEliminar, motivoBloqueoEliminacion })
                              }
                              title={motivoBloqueoEliminacion}
                              className="w-7 h-7 rounded-lg text-gray-300 dark:text-gray-600 flex items-center justify-center transition-colors cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5 stroke-[1.8] opacity-55" />
                            </button>
                          ) : (
                            <button
                              onClick={() =>
                                onDelete(i.id || i.idInsumo, i.nombre, i.tipo)
                              }
                              title="Eliminar insumo"
                              className="w-7 h-7 rounded-lg text-gray-500 dark:text-gray-400 hover:text-[#bf3742] hover:bg-[#fff7f7] dark:hover:bg-rose-950/30 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 stroke-[2]" />
                            </button>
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
      <div className="p-3 sm:p-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500 dark:text-gray-400">
        <div className="flex items-center gap-2">
          <span>Mostrar:</span>
          <select
            value={pageSize}
            onChange={(e) => handlePageSizeChange(Number(e.target.value))}
            className="px-2.5 py-1 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium text-xs outline-none"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
          <span>registros</span>
        </div>

        <div>
          Mostrando {totalRecords === 0 ? 0 : startIndex + 1} a{" "}
          {Math.min(startIndex + pageSize, totalRecords)} de {totalRecords}{" "}
          registros
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={safePage === 1}
            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
            disabled={safePage === 1}
            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="w-7 h-7 rounded-full bg-[#d2414c] text-white flex items-center justify-center font-bold text-xs mx-1">
            {safePage}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
            disabled={safePage === totalPages}
            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={safePage === totalPages}
            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
export default InsumosTable;

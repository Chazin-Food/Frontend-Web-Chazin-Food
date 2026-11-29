import React, { useState, useEffect, useMemo } from "react";
import { 
  X, 
  FileText, 
  Plus, 
  AlertCircle, 
  Utensils, 
  ChevronDown, 
  ChevronsUpDown, 
  Check, 
  Clock, 
  User, 
  Layers,
  MapPin,
  Tag,
  ClipboardCheck,
  CheckCircle2,
  AlertTriangle,
  Printer,
  Sparkles,
  Ban,
  Play,
  CheckCheck
} from "lucide-react";
import { parseKitchenOrderNotes } from "@/shared/utils/orderUtils";
import { FoodIconBadge, EventoTag } from "@/shared/components/ui/FoodIcon";
import { imprimirComanda } from "../utils/comandaUtils";
import { resolveOrderTimings } from "../utils/tiempoProduccionUtils";
import {
  parseKdsProductName,
  formatKitchenIngredientQty,
  formatInlineKitchenUnits,
  dedupeSpecifications,
  cleanKitchenItemNote,
  extractRemovedIngredients,
  normalizeKitchenAdditions,
  resolveOrderChannelInfo
} from "@/features/cocinero/utils/kdsUtils";

function normalizeShortClock(str) {
  if (!str || typeof str !== "string") return str || "";
  return str.replace(/^(\d{1,2}:\d{2}):\d{2}(\s*[AP]M)$/i, "$1$2");
}

export function VerOrdenModal({
  isOpen,
  onClose,
  orden,
  onOpenChecklist,
  onCambiarEstado,
  onDespachar
}) {
  // Early return movido después de los hooks para evitar React Error #310

  const timings = useMemo(() => (orden ? resolveOrderTimings(orden) : null), [orden]);

  const productos = useMemo(() => {
    if (!orden) return [];
    if (Array.isArray(orden.productos) && orden.productos.length > 0) {
      return orden.productos;
    }
    return [
      {
        nombre: orden.platilloNombre || "Platillo Principal",
        cantidad: orden.cantidad || 1,
        observaciones: orden.observaciones || "",
        adiciones: [],
        receta: null
      }
    ];
  }, [orden]);

  const parsedNotes = useMemo(() => parseKitchenOrderNotes(orden?.observaciones), [orden?.observaciones]);

  const totalUnidades = useMemo(() => {
    return productos.reduce((sum, p) => sum + (Number(p.cantidad) || 1), 0) || orden?.cantidad || 1;
  }, [productos, orden]);

  // Control de estado expandido por platillo
  const [expanded, setExpanded] = useState({});
  // Marcador de platillos preparados/listos en cocina
  const [preparados, setPreparados] = useState({});

  useEffect(() => {
    if (orden) {
      const initialExp = {};
      productos.forEach((p, idx) => {
        const hasOmitted = extractRemovedIngredients(p).length > 0;
        const hasAdds = Array.isArray(p?.adiciones) && p.adiciones.length > 0;
        const hasNotes = Boolean(
          cleanKitchenItemNote(p?.observaciones || p?.observacion || p?.especificaciones || p?.nota || "", {
            productName: p?.nombre || ""
          })
        );
        // Abrir todos si hay <= 8 ítems; en órdenes gigantes abrir primeros 4 y cualquier plato personalizado
        initialExp[idx] = productos.length <= 8 || idx < 4 || hasOmitted || hasAdds || hasNotes;
      });
      setExpanded(initialExp);
      setPreparados({});
    }
  }, [orden, productos]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !orden) return null;

  const toggleExpand = (idx) => {
    setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const expandAll = () => {
    const all = {};
    productos.forEach((_, idx) => { all[idx] = true; });
    setExpanded(all);
  };

  const collapseAll = () => {
    const none = {};
    productos.forEach((_, idx) => { none[idx] = false; });
    setExpanded(none);
  };

  const areAllExpanded = Object.values(expanded).filter(Boolean).length === productos.length;

  const togglePreparado = (idx, e) => {
    e?.stopPropagation();
    setPreparados((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const listosCount = Object.values(preparados).filter(Boolean).length;

  return (
    <div 
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative bg-white dark:bg-gray-900 rounded-[28px] max-w-3xl w-full shadow-2xl overflow-hidden border border-gray-100 dark:border-gray-800 flex flex-col max-h-[92dvh] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header Limpio y Estructurado */}
        <div className="p-5 sm:p-6 border-b border-gray-100 dark:border-gray-800 flex items-start justify-between bg-gray-50/70 dark:bg-gray-800/40 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="shrink-0">
              <FoodIconBadge name={orden.producto || orden.nombreProducto || orden.productos?.[0]?.nombre || "burger"} size="lg" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg sm:text-xl font-black text-gray-900 dark:text-gray-100 leading-tight">
                  Orden de Cocina {orden.codigo ? `#${orden.codigo}` : `#OP-00${orden.id}`}
                </h3>
                {orden.esDevolucion && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                    Reposición Devolución{orden.codigoDevolucionAsociada ? ` · ${orden.codigoDevolucionAsociada}` : ""}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[#F05454]/10 text-[#F05454] border border-[#F05454]/20 shadow-2xs">
                  {totalUnidades} {totalUnidades === 1 ? "unidad" : "unidades"}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                  {productos.length} {productos.length === 1 ? "platillo" : "platillos distintos"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mt-1.5 font-medium">
                <span>
                  Cliente: <strong className="text-gray-900 dark:text-gray-100">{orden.cliente || "Cliente Mostrador"}</strong>
                </span>
                <span>•</span>
                <span>
                  Responsable / Cocina: <strong className="text-blue-700 dark:text-blue-300 font-bold">{orden.cocinero || orden.responsableCocina || orden.responsable || "En Cocina"}</strong>
                </span>
                {orden.mesa && (
                  <>
                    <span>•</span>
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-bold text-[11px] border border-blue-200 dark:border-blue-800">
                      {orden.mesa}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2 shrink-0 ml-2">
            <button
              type="button"
              onClick={() => imprimirComanda(orden)}
              className="p-2 text-gray-600 dark:text-gray-300 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer border border-gray-200 dark:border-gray-700 flex items-center gap-1.5 text-xs font-bold"
              title="Imprimir comanda para cocina"
            >
              <Printer className="w-4 h-4 text-[#F05454]" />
              <span className="hidden sm:inline">Imprimir Comanda</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
              aria-label="Cerrar modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 text-sm text-gray-900 dark:text-gray-100 custom-modal-scrollbar">
          
          {/* Info Grid (Sincronizado con Hora Colombia, Tiempo de Cocción y Estimado de Entrega) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-gray-50/80 dark:bg-gray-800/50 p-4 rounded-2xl border border-gray-200/80 dark:border-gray-700/60 shadow-2xs">
            <div>
              <p className="text-[11px] font-bold text-gray-400 dark:text-gray-400 uppercase tracking-wider mb-1">
                Estado Actual
              </p>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                {orden.estado}
              </span>
            </div>

            <div>
              <p className="text-[11px] font-bold text-gray-400 dark:text-gray-400 uppercase tracking-wider mb-1">
                Tiempo Cocción
              </p>
              <p className="font-bold text-[#F05454] text-xs flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>{timings.tiempoPreparacion}</span>
              </p>
              {timings.tiempoEstimadoEntrega && (
                <p className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold mt-0.5">
                  Entrega: {timings.tiempoEstimadoEntrega}
                </p>
              )}
            </div>

            <div>
              <p className="text-[11px] font-bold text-gray-400 dark:text-gray-400 uppercase tracking-wider mb-1">
                Hora del Estado
              </p>
              <p className="font-bold text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>{timings.etiquetaHoraEstado}</span>
              </p>
            </div>

            <div>
              <p className="text-[11px] font-bold text-gray-400 dark:text-gray-400 uppercase tracking-wider mb-1">
                Prioridad / Turno
              </p>
              {orden.prioridad ? (
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-black shadow-2xs ${
                    orden.prioridad === 1
                      ? "bg-red-500 text-white ring-2 ring-red-300 dark:ring-red-900"
                      : "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                  }`}
                >
                  Turno #{orden.prioridad}
                </span>
              ) : (
                <span className="text-gray-400 text-xs font-medium">-</span>
              )}
            </div>

            <div>
              <p className="text-[11px] font-bold text-gray-400 dark:text-gray-400 uppercase tracking-wider mb-1">
                Hora Pedido / Fecha
              </p>
              <p className="font-semibold text-gray-900 dark:text-gray-100 text-xs truncate">
                {timings.horaPedido} · {timings.fechaColombia || "Hoy"}
              </p>
            </div>
          </div>

          {/* Trazabilidad Acumulativa de Tiempos por Estado (En Cola -> Preparación -> Listo -> Despachado -> Entregado) */}
          {Array.isArray(timings.cronologiaEstados) && timings.cronologiaEstados.length > 0 && (
            <div className="bg-white dark:bg-gray-800/40 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-700/60 shadow-2xs">
              <p className="text-[11px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#F05454]" />
                <span>Registro de Hora por cada Actualización de Estado</span>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {timings.cronologiaEstados.map((st) => (
                  <div
                    key={st.key}
                    className={`p-2.5 rounded-xl border text-xs transition-all ${
                      st.current
                        ? "bg-red-50/70 dark:bg-red-950/30 border-[#F05454] text-gray-900 dark:text-white shadow-2xs"
                        : st.reached
                        ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70 text-gray-800 dark:text-gray-200"
                        : "bg-gray-50/60 dark:bg-gray-800/40 border-gray-200/60 dark:border-gray-700/50 text-gray-400 dark:text-gray-500"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="text-[10px] font-black uppercase tracking-tight truncate">
                        {st.fullLabel}
                      </span>
                      {st.current ? (
                        <span className="w-2 h-2 rounded-full bg-[#F05454] shrink-0" />
                      ) : st.reached ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Clock className="w-3 h-3 text-gray-300 dark:text-gray-600 shrink-0" />
                      )}
                    </div>
                    <p className="font-mono font-extrabold text-xs">
                      {st.reached && st.hora ? normalizeShortClock(st.hora) : "Pendiente"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sección Platillos a Preparar con Despliegue Interactivo */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <Utensils className="w-4 h-4 text-[#F05454]" />
                <h4 className="text-xs font-black text-gray-900 dark:text-gray-100 uppercase tracking-wider">
                  Platillos a Preparar ({productos.length})
                </h4>
                {listosCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    {listosCount} de {productos.length} listos
                  </span>
                )}
              </div>

              {productos.length > 1 && (
                <button
                  type="button"
                  onClick={areAllExpanded ? collapseAll : expandAll}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 transition cursor-pointer self-start sm:self-auto active:scale-95"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                  <span>{areAllExpanded ? "Colapsar Todos" : "Expandir Todos"}</span>
                </button>
              )}
            </div>

            {/* Listado tipo Acordeón */}
            <div className="space-y-2.5">
              {productos.map((prod, idx) => {
                const qty = Number(prod.cantidad) || 1;
                const { baseName, variantLabel } = parseKdsProductName(prod);
                const itemAdds = normalizeKitchenAdditions(prod.adiciones);
                const rawObs = prod.observaciones || prod.observacion || prod.especificaciones || prod.nota || "";
                const isExpanded = !!expanded[idx];
                const isListo = !!preparados[idx];
                const removedList = extractRemovedIngredients(prod);
                const itemObs = cleanKitchenItemNote(rawObs, {
                  productName: baseName,
                  removedIngredients: removedList
                });
                const isPromo2x1 = Boolean(
                  prod.isPromo2x1 ||
                    /2\s*[x×]\s*1/i.test(String(prod.nombre || "")) ||
                    /2\s*[x×]\s*1/i.test(String(rawObs || ""))
                );
                const cleanSpecs = dedupeSpecifications(
                  prod.varianteEspecificaciones,
                  prod.receta?.especificaciones,
                  prod.especificacionesProducto
                );

                // Insumos calculados para la cantidad exacta de este platillo
                const recetaIngredientes = prod.receta?.ingredientes && prod.receta.ingredientes.length > 0
                  ? prod.receta.ingredientes
                  : [
                      { nombre: "Pan / Base del platillo", cantidad: `${qty * 1} und` },
                      { nombre: "Carne / Proteína principal", cantidad: `${qty * 1} porción${qty > 1 ? "es" : ""}` },
                      { nombre: "Aderezos, salsas y acompañamientos", cantidad: `${qty * 1} porción${qty > 1 ? "es" : ""}` }
                    ];

                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border transition-all overflow-hidden ${
                      isListo
                        ? "bg-emerald-50/30 dark:bg-emerald-950/15 border-emerald-300 dark:border-emerald-800"
                        : isExpanded
                        ? "bg-white dark:bg-gray-850 border-gray-300 dark:border-gray-700 shadow-xs"
                        : "bg-[#fbfcfd] dark:bg-gray-800/60 border-gray-200 dark:border-gray-755 hover:border-gray-300"
                    }`}
                  >
                    {/* Fila Encabezado del Platillo (Clickable para abrir/cerrar) */}
                    <div
                      onClick={() => toggleExpand(idx)}
                      className="p-3 sm:p-4 flex items-center justify-between gap-3 cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Botón interactivo para marcar listo en cocina */}
                        <button
                          type="button"
                          onClick={(e) => togglePreparado(idx, e)}
                          title={isListo ? "Marcar como pendiente" : "Marcar como preparado"}
                          className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                            isListo
                              ? "bg-emerald-500 text-white shadow-xs"
                              : "bg-gray-100 dark:bg-gray-700/80 text-gray-400 hover:text-emerald-500 hover:bg-emerald-50"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </button>

                        {/* Cantidad destacada */}
                        <span className={`px-2.5 py-1 rounded-xl text-xs font-black shrink-0 tabular-nums ${
                          isListo
                            ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200"
                            : "bg-[#D9383A] text-white shadow-2xs"
                        }`}>
                          {qty}×
                        </span>

                        {/* Nombre del Platillo & Variante (sin duplicados) */}
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className={`font-extrabold text-sm leading-snug ${
                            isListo
                              ? "line-through text-gray-400 dark:text-gray-500"
                              : "text-gray-900 dark:text-gray-100"
                          }`}>
                            {baseName}
                          </span>
                          {variantLabel && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800">
                              <Layers className="w-2.5 h-2.5" />
                              {variantLabel}
                            </span>
                          )}
                          {prod.esVarianteDeEvento && !isPromo2x1 && (
                            <EventoTag size="xs" />
                          )}
                          {isPromo2x1 && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black bg-[#881337] text-white border border-rose-300/35 shadow-2xs">
                              <Tag className="w-3 h-3 stroke-[2.5]" /><span>2×1 · Preparar {qty}</span>
                            </span>
                          )}
                        </div>

                        {/* Badges rápidos cuando está colapsado */}
                        {!isExpanded && (
                          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                            {removedList.length > 0 && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-red-600 text-white flex items-center gap-1 uppercase">
                                <Ban className="w-2.5 h-2.5" />
                                <span>{removedList.length === 1 ? `SIN ${removedList[0]}` : `SIN ${removedList.length}`}</span>
                              </span>
                            )}
                            {itemAdds.length > 0 && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                                +{itemAdds.length} adic.
                              </span>
                            )}
                            {itemObs && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1">
                                <FileText className="w-2.5 h-2.5" />
                                <span>Nota</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Flecha Desplegable */}
                      <div className="flex items-center gap-2 shrink-0">
                        {isListo && (
                          <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 hidden sm:inline">
                            Listo
                          </span>
                        )}
                        <span className={`p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-transform duration-200 ${
                          isExpanded ? "rotate-180" : ""
                        }`}>
                          <ChevronDown className="w-4 h-4" />
                        </span>
                      </div>
                    </div>

                    {/* Contenido Desplegable */}
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-gray-100 dark:border-gray-800 space-y-3">
                        {/* Alerta prioritaria de ingredientes OMITIDOS por el cliente */}
                        {removedList.length > 0 && (
                          <div className="bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-800 p-3 rounded-xl space-y-2">
                            <div className="text-[11px] font-black text-red-700 dark:text-red-300 uppercase tracking-wider flex items-center gap-1.5">
                              <Ban className="w-4 h-4 shrink-0" />
                              <span>Omitir en preparación — No agregar al plato:</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {removedList.map((rem, rIdx) => (
                                <span
                                  key={rIdx}
                                  className="px-2.5 py-1 bg-red-600 text-white text-xs font-black rounded-lg shadow-2xs inline-flex items-center gap-1 uppercase"
                                >
                                  <Ban className="w-3 h-3 shrink-0" />
                                  <span>SIN {rem}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Observación real de cocción/término del cliente (sin repetir exclusiones ni 2x1) */}
                        {itemObs && (
                          <div className="bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 p-3 rounded-xl text-xs text-amber-950 dark:text-amber-200 space-y-1">
                            <div className="font-black flex items-center gap-1.5 text-amber-800 dark:text-amber-300 uppercase tracking-wide text-[11px]">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span>Instrucción de Cocción / Cliente:</span>
                            </div>
                            <p className="font-bold text-xs pl-5 leading-relaxed">
                              {itemObs}
                            </p>
                          </div>
                        )}

                        {/* Adiciones Extra */}
                        {itemAdds.length > 0 && (
                          <div className="bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 p-3 rounded-xl space-y-1.5">
                            <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-300 uppercase tracking-wider flex items-center gap-1">
                              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>Adiciones a incluir ({itemAdds.length}):</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {itemAdds.map((ad, aIdx) => (
                                <span
                                  key={aIdx}
                                  className="px-2.5 py-1 bg-white dark:bg-gray-800 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs font-extrabold rounded-lg shadow-2xs inline-flex items-center gap-1"
                                >
                                  <span>+ {ad.qty > 1 ? `${ad.qty}× ` : ""}{ad.name}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Cambios de variante y Especificaciones (deduplicadas) */}
                        {((Array.isArray(prod.varianteCambios) && prod.varianteCambios.length > 0) || cleanSpecs) && (
                          <div className="bg-purple-50/70 dark:bg-purple-950/25 border border-purple-200/80 dark:border-purple-900/40 p-3 rounded-xl space-y-1.5 text-xs">
                            {Array.isArray(prod.varianteCambios) && prod.varianteCambios.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {prod.varianteCambios.map((c, cIdx) => (
                                  <span key={cIdx} className="px-2 py-0.5 rounded-md bg-white dark:bg-gray-800 border border-purple-200 dark:border-purple-700 text-purple-900 dark:text-purple-200 text-[11px] font-bold">
                                    {formatInlineKitchenUnits(c.texto || c.insumoNombre)}
                                  </span>
                                ))}
                              </div>
                            )}
                            {cleanSpecs && (
                              <p className="text-[11.5px] text-purple-950 dark:text-purple-200 leading-relaxed">
                                <strong>Especificaciones:</strong> {cleanSpecs}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Ingredientes / Ficha Técnica en unidades de cocina (g / ml) y sin truncamiento */}
                        {recetaIngredientes.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between">
                              <p className="text-[10.5px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                Insumos y gramajes requeridos (para {qty}×):
                              </p>
                              {prod.receta?.tiempoPreparacion && (
                                <span className="text-[10.5px] font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  <span>{prod.receta.tiempoPreparacion}</span>
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {recetaIngredientes.map((ing, ingIdx) => {
                                const isExtra = ing.tipo === "AGREGADO_VARIANTE" || ing.tipo === "REEMPLAZO_VARIANTE" || ing.tipo === "MODIFICADO_VARIANTE";
                                const isOmitted = ing.tipo === "REMOVIDO_CLIENTE" || ing.omitido;
                                const cleanIngName = String(ing.nombre || "")
                                  .replace(/\s*\(OMITIR.*\)\s*$/i, "")
                                  .trim();
                                const qtyFormatted = formatKitchenIngredientQty(ing.cantidad);

                                return (
                                  <div
                                    key={ingIdx}
                                    className={`p-2.5 rounded-xl flex items-center justify-between gap-2.5 text-xs border shadow-2xs ${
                                      isOmitted
                                        ? "bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
                                        : isExtra || qtyFormatted.isVariantAdjustment
                                          ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                                          : "bg-white dark:bg-gray-800 border-gray-200/80 dark:border-gray-700/80"
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <span className={`font-bold leading-snug break-words block ${
                                        isOmitted
                                          ? "line-through text-red-700 dark:text-red-300"
                                          : "text-gray-800 dark:text-gray-100"
                                      }`}>
                                        {cleanIngName}
                                      </span>
                                      {isOmitted && (
                                        <span className="text-[10px] font-black uppercase text-red-600 dark:text-red-300">
                                          Omitir
                                        </span>
                                      )}
                                      {!isOmitted && (isExtra || qtyFormatted.isVariantAdjustment) && (
                                        <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300">
                                          Ajuste variante
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[#D9383A] dark:text-red-300 font-mono text-xs font-black bg-slate-50 dark:bg-gray-900 px-2.5 py-1 rounded-lg shrink-0 border border-slate-200 dark:border-gray-700 tabular-nums">
                                      {qtyFormatted.display || ing.cantidad}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* REGISTRO DEL CHECKLIST DE VERIFICACIÓN DE COCINA */}
          {Array.isArray(orden.checklistPreparacion) && orden.checklistPreparacion.length > 0 && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                orden.pedidoCompleto
                  ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/70"
                  : "bg-amber-50/80 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800/70"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {orden.pedidoCompleto ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <span className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-gray-100">
                    Checklist de Verificación del Pedido
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                    orden.pedidoCompleto
                      ? "bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700"
                      : "bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                  }`}
                >
                  {orden.pedidoCompleto ? "✅ Se pudo hacer todo el pedido" : "⚠️ Pedido con novedades / incompleto"}
                </span>
              </div>

              <div className="space-y-1.5">
                {orden.checklistPreparacion.map((chk, cIdx) => {
                  const isOk = Boolean(chk.completado) && Number(chk.cantidadPreparada ?? chk.cantidad) >= Number(chk.cantidad || 1);
                  return (
                    <div
                      key={cIdx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 bg-white dark:bg-gray-900/80 px-3.5 py-2.5 rounded-xl border border-gray-200/80 dark:border-gray-700/80 text-xs"
                    >
                      <div className="flex items-center gap-2 font-bold text-gray-900 dark:text-gray-100">
                        <span>
                          {chk.cantidad} {chk.nombre}
                        </span>
                        <span className="text-sm">{isOk ? "✅" : "❌"}</span>
                        {!isOk && Number(chk.cantidadPreparada) > 0 && (
                          <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                            Se prepararon {chk.cantidadPreparada} de {chk.cantidad}
                          </span>
                        )}
                      </div>
                      {!isOk && chk.motivo && (
                        <span className="text-[11px] font-semibold text-red-600 dark:text-red-400 italic">
                          Motivo: {chk.motivo}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {orden.observacionCocina && (
                <p className="text-xs text-gray-700 dark:text-gray-300 italic pt-1">
                  <strong>Nota de cocina:</strong> "{orden.observacionCocina}"
                </p>
              )}
            </div>
          )}

          {/* OBSERVACIONES GENERALES DE LA ORDEN SI EXISTEN */}
          {parsedNotes.hasNotes && (
            <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 p-3.5 rounded-2xl text-xs text-blue-900 dark:text-blue-200 space-y-2">
              {parsedNotes.notaCliente && (
                <div>
                  <div className="font-bold flex items-center gap-1.5 text-blue-700 dark:text-blue-400">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Nota General del Pedido:</span>
                  </div>
                  <p className="italic pl-5 font-medium">"{parsedNotes.notaCliente}"</p>
                </div>
              )}

              {parsedNotes.direccion && (
                <div className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-purple-600" />
                  <span className="font-bold">Dirección de Entrega:</span>
                  <span>{parsedNotes.direccion}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer (sin duplicar botón Imprimir; con CTA directo de cocina si aplica) */}
        <div className="p-4 px-5 sm:px-6 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-900 shrink-0">
          <div className="text-xs text-gray-500 dark:text-gray-400">
            <span>Total a preparar: <strong>{totalUnidades} unidades</strong></span>
            {listosCount > 0 && (
              <span className="ml-2 font-bold text-emerald-600 dark:text-emerald-400">
                ({listosCount}/{productos.length} revisados)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {onCambiarEstado &&
              (orden.estado === "En Cola" || orden.estado === "Pendiente" || orden.estadoEntrega === "PENDIENTE") && (
                <button
                  type="button"
                  onClick={() => onCambiarEstado(orden.id || orden.idVenta, "En Preparación")}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-2xl text-xs sm:text-sm transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Iniciar Preparación</span>
                </button>
              )}
            {onCambiarEstado &&
              (orden.estado === "En Preparación" || orden.estadoEntrega === "PREPARANDO") && (
                <button
                  type="button"
                  onClick={() => onCambiarEstado(orden.id || orden.idVenta, "Listo")}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-2xl text-xs sm:text-sm transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Marcar Listo</span>
                </button>
              )}
            {onDespachar &&
              (orden.estado === "Listo" || orden.estadoEntrega === "LISTO") && (
                <button
                  type="button"
                  onClick={() => onDespachar(orden.id || orden.idVenta)}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-2xl text-xs sm:text-sm transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                >
                  <CheckCheck className="w-4 h-4" />
                  <span>{resolveOrderChannelInfo(orden).isDelivery ? "Despachar Domicilio" : "Marcar Entregado"}</span>
                </button>
              )}
            {onOpenChecklist && (orden.estado === "En Preparación" || orden.estado === "Listo") && (
              <button
                type="button"
                onClick={() => onOpenChecklist(orden)}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl text-xs sm:text-sm transition cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>
                  {orden.estado === "En Preparación" ? "Verificar Checklist y Pasar a Listo" : "Editar Checklist"}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold rounded-2xl text-xs sm:text-sm transition cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default VerOrdenModal;

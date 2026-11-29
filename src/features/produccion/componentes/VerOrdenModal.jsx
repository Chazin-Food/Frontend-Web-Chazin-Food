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
  Ban
} from "lucide-react";
import { parseKitchenOrderNotes } from "@/shared/utils/orderUtils";
import { FoodIconBadge, EventoTag } from "@/shared/components/ui/FoodIcon";
import { imprimirComanda } from "../utils/comandaUtils";
import { resolveOrderTimings } from "../utils/tiempoProduccionUtils";

export function VerOrdenModal({ isOpen, onClose, orden, onOpenChecklist }) {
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
        const hasOmitted =
          (Array.isArray(p?.ingredientesRemovidos) && p.ingredientesRemovidos.length > 0) ||
          (Array.isArray(p?.receta?.ingredientes) && p.receta.ingredientes.some((i) => i?.omitido));
        // Abrir los primeros 3, o siempre si tiene ingredientes omitidos por el cliente
        initialExp[idx] = productos.length <= 3 || idx === 0 || hasOmitted;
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
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 text-sm text-gray-900 dark:text-gray-100">
          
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
                      {st.reached && st.hora ? st.hora : "Pendiente"}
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
                const itemAdds = Array.isArray(prod.adiciones) ? prod.adiciones : [];
                const itemObs = prod.observaciones || prod.observacion || prod.especificaciones || prod.nota || "";
                const isExpanded = !!expanded[idx];
                const isListo = !!preparados[idx];

                const removedList = (() => {
                  const seen = new Set();
                  const out = [];
                  const fromArr = Array.isArray(prod.ingredientesRemovidos)
                    ? prod.ingredientesRemovidos.map((r) => String(r || "").trim()).filter(Boolean)
                    : [];
                  const fromRec = Array.isArray(prod.receta?.ingredientes)
                    ? prod.receta.ingredientes
                        .filter((ing) => ing?.omitido)
                        .map((ing) =>
                          String(ing.nombre || "")
                            .replace(/^[+🔄]\s*/, "")
                            .replace(/\s*\(OMITIR.*\)\s*$/i, "")
                            .trim()
                        )
                        .filter(Boolean)
                    : [];
                  for (const name of [...fromArr, ...fromRec]) {
                    const k = name.toLowerCase();
                    if (!seen.has(k)) {
                      seen.add(k);
                      out.push(name);
                    }
                  }
                  return out;
                })();

                // Insumos calculados para la cantidad exacta de este platillo
                const recetaIngredientes = prod.receta?.ingredientes && prod.receta.ingredientes.length > 0
                  ? prod.receta.ingredientes
                  : [
                      { nombre: "Pan / Base del platillo", cantidad: `${qty * 1} unidad${qty > 1 ? "es" : ""}` },
                      { nombre: "Carne / Proteína principal", cantidad: `${qty * 1} porci${qty > 1 ? "ones" : "ón"}` },
                      { nombre: "Aderezos, salsas y acompañamientos", cantidad: `${qty * 1} porci${qty > 1 ? "ones" : "ón"}` }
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
                        <span className={`px-2.5 py-1 rounded-xl text-xs font-black shrink-0 ${
                          isListo
                            ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200"
                            : "bg-[#F05454] text-white shadow-2xs"
                        }`}>
                          x{qty}
                        </span>

                        {/* Nombre del Platillo & Variante */}
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className={`font-bold text-sm truncate ${
                            isListo
                              ? "line-through text-gray-400 dark:text-gray-500"
                              : "text-gray-900 dark:text-gray-100"
                          }`}>
                            {prod.nombre}
                          </span>
                          {prod.varianteNombre && !prod.esVarianteBase && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800">
                              <Layers className="w-2.5 h-2.5" />
                              {prod.varianteNombre}
                            </span>
                          )}
                          {prod.esVarianteDeEvento && (
                            <EventoTag size="xs" />
                          )}
                          {(prod.isPromo2x1 || prod.nombre?.includes("2x1") || itemObs?.includes("2x1")) && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#881337] text-white border border-rose-300/35 shadow-2xs">
                              <Tag className="w-3 h-3 stroke-[2.5]" /><span>2x1 (Preparar {qty})</span>
                            </span>
                          )}
                        </div>

                        {/* Badges rápidos de resumen */}
                        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                          {removedList.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(idx);
                              }}
                              className="px-2 py-0.5 rounded-md text-[10px] font-black bg-red-100 hover:bg-red-200 dark:bg-red-950/70 dark:hover:bg-red-900/70 text-red-800 dark:text-red-200 border border-red-300/80 dark:border-red-800 flex items-center gap-1 transition cursor-pointer shadow-2xs uppercase"
                              title={`Omitir: ${removedList.join(", ")}`}
                            >
                              <Ban className="w-2.5 h-2.5" />
                              <span>
                                {removedList.length === 1
                                  ? `Sin ${removedList[0]}`
                                  : `Sin ${removedList.length} ing.`}
                              </span>
                            </button>
                          )}
                          {itemAdds.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(idx);
                              }}
                              className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/60 text-[#F05454] dark:text-red-300 border border-red-200/60 dark:border-red-900/40 transition cursor-pointer shadow-2xs"
                              title={isExpanded ? "Ocultar adiciones" : "Ver adiciones de este platillo"}
                            >
                              +{itemAdds.length} {itemAdds.length === 1 ? "adición" : "adiciones"}
                            </button>
                          )}
                          {itemObs && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(idx);
                              }}
                              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/40 flex items-center gap-1 transition cursor-pointer shadow-2xs"
                              title={isExpanded ? "Ocultar notas" : "Ver notas del cliente"}
                            >
                              <FileText className="w-2.5 h-2.5" />
                              <span>Nota</span>
                            </button>
                          )}
                        </div>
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
                      <div className="px-4 pb-4 pt-1 border-t border-gray-100 dark:border-gray-800 space-y-3">
                        {/* Alerta prioritaria de ingredientes OMITIDOS por el cliente */}
                        {removedList.length > 0 && (
                          <div className="bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-800 p-3 rounded-xl space-y-2">
                            <div className="text-[11px] font-black text-red-700 dark:text-red-300 uppercase tracking-wider flex items-center gap-1.5">
                              <Ban className="w-4 h-4 shrink-0" />
                              <span>Omitir en preparación (No usar · No descontado de inventario):</span>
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

                        {/* Observación / Instrucción del cliente */}
                        {itemObs && (
                          <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
                            <div className="font-bold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span>Instrucciones Especiales del Cliente:</span>
                            </div>
                            <p className="font-medium text-xs pl-5 italic leading-relaxed">
                              "{itemObs}"
                            </p>
                          </div>
                        )}

                        {/* Adiciones Extra */}
                        {itemAdds.length > 0 && (
                          <div className="bg-red-50/60 dark:bg-red-950/25 border border-red-200/80 dark:border-red-900/40 p-3 rounded-xl space-y-1.5">
                            <div className="text-[11px] font-black text-red-600 dark:text-red-400 uppercase tracking-wider flex items-center gap-1">
                              <Plus className="w-3.5 h-3.5" />
                              <span>Adiciones a incluir ({itemAdds.length}):</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {itemAdds.map((ad, aIdx) => {
                                const adName = typeof ad === "object" ? (ad.nombre || ad.nombreAdicion) : String(ad);
                                const adQty = typeof ad === "object" && ad.cantidad > 1 ? `x${ad.cantidad} ` : "";
                                return (
                                  <span
                                    key={aIdx}
                                    className="px-2.5 py-1 bg-white dark:bg-gray-800 border border-red-200 dark:border-red-800/80 text-[#F05454] dark:text-red-300 text-xs font-bold rounded-lg shadow-2xs flex items-center gap-1"
                                  >
                                    <span>+ {adQty}{adName}</span>
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Cambios de variante y Especificaciones */}
                        {((Array.isArray(prod.varianteCambios) && prod.varianteCambios.length > 0) || prod.varianteEspecificaciones || prod.receta?.especificaciones || prod.especificacionesProducto) && (
                          <div className="bg-purple-50/70 dark:bg-purple-950/25 border border-purple-200/80 dark:border-purple-900/40 p-3 rounded-xl space-y-1.5 text-xs">
                            {Array.isArray(prod.varianteCambios) && prod.varianteCambios.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {prod.varianteCambios.map((c, cIdx) => (
                                  <span key={cIdx} className="px-2 py-0.5 rounded-md bg-white dark:bg-gray-800 border border-purple-200 text-purple-900 dark:text-purple-200 text-[11px] font-bold">
                                    {c.texto || c.insumoNombre}
                                  </span>
                                ))}
                              </div>
                            )}
                            {(prod.varianteEspecificaciones || prod.receta?.especificaciones || prod.especificacionesProducto) && (
                              <p className="text-[11px] text-purple-950 dark:text-purple-200">
                                <strong>Especificaciones:</strong>{" "}
                                {[prod.varianteEspecificaciones, prod.receta?.especificaciones, prod.especificacionesProducto]
                                  .filter((s) => s && String(s).trim())
                                  .filter((v, i, a) => a.indexOf(v) === i)
                                  .join(" • ")}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Ingredientes / Ficha Técnica */}
                        {recetaIngredientes.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between">
                              <p className="text-[10px] font-bold text-gray-400 dark:text-gray-400 uppercase tracking-wider">
                                Insumos e ingredientes requeridos (para x{qty}):
                              </p>
                              {prod.receta?.tiempoPreparacion && (
                                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  <span>{prod.receta.tiempoPreparacion}</span>
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                              {recetaIngredientes.map((ing, ingIdx) => {
                                const isExtra = ing.tipo === "AGREGADO_VARIANTE" || ing.tipo === "REEMPLAZO_VARIANTE" || ing.tipo === "MODIFICADO_VARIANTE";
                                const isOmitted = ing.tipo === "REMOVIDO_CLIENTE" || ing.omitido;
                                return (
                                  <div
                                    key={ingIdx}
                                    className={`p-2.5 rounded-xl flex items-center justify-between text-xs border shadow-2xs ${
                                      isOmitted
                                        ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 text-rose-700 line-through"
                                        : isExtra
                                          ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                                          : "bg-white dark:bg-gray-800 border-gray-150 dark:border-gray-700/80"
                                    }`}
                                  >
                                    <span className="text-gray-800 dark:text-gray-200 font-medium truncate pr-2">
                                      {ing.nombre}
                                    </span>
                                    <span className="text-gray-500 dark:text-gray-400 font-mono text-[11px] font-bold bg-gray-50 dark:bg-gray-700/50 px-2 py-0.5 rounded-md shrink-0 border border-gray-200/50 dark:border-gray-600/50">
                                      {ing.cantidad}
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

        {/* Footer */}
        <div className="p-4 px-6 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-900 shrink-0">
          <div className="text-xs text-gray-500 dark:text-gray-400">
            <span>Total a preparar: <strong>{totalUnidades} unidades</strong></span>
            {listosCount > 0 && (
              <span className="ml-2 font-bold text-emerald-600 dark:text-emerald-400">
                ({listosCount}/{productos.length} listos)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => imprimirComanda(orden)}
              className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold rounded-2xl text-xs sm:text-sm transition cursor-pointer flex items-center gap-1.5 border border-gray-200 dark:border-gray-700"
            >
              <Printer className="w-4 h-4 text-[#F05454]" />
              <span>Imprimir Comanda</span>
            </button>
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
              className="px-6 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold rounded-2xl text-xs sm:text-sm transition cursor-pointer"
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

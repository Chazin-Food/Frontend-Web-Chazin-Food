import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  FileText,
  Plus,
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
  Ban,
  Play,
  CheckCheck,
  Flame,
  CupSoda,
  BookOpen,
  Scale,
  Bike,
  UtensilsCrossed
} from "lucide-react";
import { parseKitchenOrderNotes } from "@/shared/utils/orderUtils";
import { EventoTag } from "@/shared/components/ui/FoodIcon";
import { imprimirComanda } from "../utils/comandaUtils";
import { resolveOrderTimings } from "../utils/tiempoProduccionUtils";
import {
  parseKdsProductName,
  isKitchenDrinkItem,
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
  onDespachar,
  onVerReceta,
  kitchenMode = false,
  disableEscape = false
}) {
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
  const channel = useMemo(() => (orden ? resolveOrderChannelInfo(orden) : null), [orden]);

  const totalUnidades = useMemo(() => {
    return productos.reduce((sum, p) => sum + (Number(p.cantidad) || 1), 0) || orden?.cantidad || 1;
  }, [productos, orden]);

  // Separar platos calientes (parrilla/freidora) de bebidas frías para máximo aprovechamiento visual
  const { hotEntries, drinkEntries, excludedDishesCount } = useMemo(() => {
    const hot = [];
    const drinks = [];
    let exclCount = 0;

    productos.forEach((prod, idx) => {
      const removed = extractRemovedIngredients(prod);
      if (removed.length > 0) exclCount += 1;
      const entry = { prod, idx, removed };
      if (isKitchenDrinkItem(prod)) {
        drinks.push(entry);
      } else {
        hot.push(entry);
      }
    });

    return { hotEntries: hot, drinkEntries: drinks, excludedDishesCount: exclCount };
  }, [productos]);

  // Modo rápido: en cocina oculta los bloques largos de gramajes por defecto para leer todo en 1 vistazo
  const [showAllGrams, setShowAllGrams] = useState(!kitchenMode);
  const [expandedGrams, setExpandedGrams] = useState({});
  const [preparados, setPreparados] = useState({});
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1440
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (orden) {
      // En modo cocina (o pedidos grandes de >4 ítems) priorizar lectura limpia de 1 vistazo; gramajes en 1 toque
      setShowAllGrams(!kitchenMode && productos.length <= 3);
      setExpandedGrams({});
      setPreparados({});
    }
  }, [orden, kitchenMode, productos.length]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen && !disableEscape) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, disableEscape, onClose]);

  // Columnas flex equilibradas sin huecos verticales para que incluso órdenes de 18+ ítems quepan sin scroll
  const hotColCount = useMemo(() => {
    const count = hotEntries.length;
    if (count <= 1 || viewportWidth < 768) return 1;
    if (count === 2 || viewportWidth < 1024) return 2;
    if (count >= 10 && viewportWidth >= 1400) return 4;
    if (viewportWidth >= 1200) return 3;
    return 2;
  }, [hotEntries.length, viewportWidth]);

  const hotColumns = useMemo(() => {
    const cols = Array.from({ length: hotColCount }, () => []);
    const weights = Array.from({ length: hotColCount }, () => 0);

    hotEntries.forEach((entry, orderIdx) => {
      const { prod, removed } = entry;
      const addsCount = Array.isArray(prod?.adiciones) ? prod.adiciones.length : 0;
      const hasNote = Boolean(prod?.observaciones || prod?.observacion || prod?.nota);
      const hasVar = Boolean(prod?.varianteNombre && !prod?.esVarianteBase);
      const itemWeight = 2 + removed.length * 1.1 + addsCount * 0.65 + (hasNote ? 0.9 : 0) + (hasVar ? 0.6 : 0);

      let targetCol = 0;
      if (orderIdx < hotColCount) {
        targetCol = orderIdx;
      } else {
        let minW = weights[0];
        for (let c = 1; c < hotColCount; c += 1) {
          if (weights[c] < minW) {
            minW = weights[c];
            targetCol = c;
          }
        }
      }
      cols[targetCol].push(entry);
      weights[targetCol] += itemWeight;
    });

    return cols;
  }, [hotEntries, hotColCount]);

  if (!isOpen || !orden) return null;

  const orderId = orden.id || orden.idVenta;
  const orderCode = orden.codigo || `OP-${String(orderId || 0).padStart(4, "0")}`;
  const isPendiente =
    orden.estado === "En Cola" || orden.estado === "Pendiente" || orden.estadoEntrega === "PENDIENTE";
  const isPreparando =
    orden.estado === "En Preparación" || orden.estadoEntrega === "PREPARANDO";
  const isListo = orden.estado === "Listo" || orden.estadoEntrega === "LISTO";

  const togglePreparado = (idx, e) => {
    e?.stopPropagation();
    setPreparados((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const toggleItemGrams = (idx, e) => {
    e?.stopPropagation();
    setExpandedGrams((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const listosCount = Object.values(preparados).filter(Boolean).length;
  const allMarked = productos.length > 0 && listosCount === productos.length;

  const toggleMarkAll = () => {
    if (allMarked) {
      setPreparados({});
    } else {
      const next = {};
      productos.forEach((_, idx) => {
        next[idx] = true;
      });
      setPreparados(next);
    }
  };

  const generalNote =
    cleanKitchenItemNote(orden.observacionCocina) || cleanKitchenItemNote(parsedNotes.notaCliente);

  const hotTotalUnits = hotEntries.reduce((s, e) => s + (Number(e.prod.cantidad) || 1), 0);
  const drinkTotalUnits = drinkEntries.reduce((s, e) => s + (Number(e.prod.cantidad) || 1), 0);

  const modalMaxWidthClass =
    productos.length <= 2
      ? "max-w-3xl w-[94vw]"
      : productos.length <= 6
        ? "max-w-5xl w-[95vw]"
        : "max-w-[1380px] w-[96vw]";

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 bg-black/65 backdrop-blur-[2px]"
    >
      <div className={`relative bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl ${modalMaxWidthClass} shadow-2xl overflow-hidden border border-slate-200 dark:border-gray-800 flex flex-col max-h-[94dvh] animate-in fade-in zoom-in-95 duration-150`}>
        {/* ── HEADER PANORÁMICO ULTRACOMPACTO (1 SOLA BARRA) ── */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-gray-800 bg-slate-50/95 dark:bg-gray-800/70 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {orden.prioridad ? (
              <span
                className={`px-2.5 py-1 rounded-xl text-xs font-black tabular-nums shadow-2xs shrink-0 ${
                  orden.prioridad === 1
                    ? "bg-[#c95454] text-white ring-2 ring-red-300 dark:ring-red-900"
                    : "bg-slate-900 dark:bg-slate-700 text-white"
                }`}
              >
                Turno #{orden.prioridad}
              </span>
            ) : null}

            <h3 className="text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white tracking-tight">
              {orderCode}
            </h3>

            {channel && (
              <span
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold uppercase inline-flex items-center gap-1 border ${
                  channel.isDelivery
                    ? "bg-[#fff5f5] dark:bg-red-950/40 text-[#ad4242] dark:text-red-300 border-[#f5d5d5] dark:border-red-900/50"
                    : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700"
                }`}
              >
                {channel.isDelivery ? <Bike className="w-3 h-3" /> : <UtensilsCrossed className="w-3 h-3" />}
                <span>{channel.badgeLabel}</span>
              </span>
            )}

            <span
              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black border ${
                isListo
                  ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800"
                  : isPreparando
                    ? "bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800"
                    : "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800"
              }`}
            >
              {orden.estado}
            </span>

            {orden.esDevolucion && (
              <span className="px-2 py-0.5 rounded-lg text-[11px] font-black bg-amber-500 text-white uppercase">
                Reposición{orden.codigoDevolucionAsociada ? ` · ${orden.codigoDevolucionAsociada}` : ""}
              </span>
            )}

            <div className="hidden sm:flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-gray-300 pl-1 border-l border-slate-300 dark:border-gray-700">
              <span className="inline-flex items-center gap-1 text-slate-900 dark:text-white font-black">
                {totalUnidades} und · {productos.length} ítem{productos.length === 1 ? "" : "s"}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-[#c95454] dark:text-red-400">
                <Clock className="w-3.5 h-3.5" />
                Meta {timings?.tiempoPreparacion || "12 min"}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{orden.cliente || "Cliente Mostrador"}</span>
              </span>
              {timings?.horaPedido && (
                <>
                  <span>·</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-gray-400">
                    {normalizeShortClock(timings.horaPedido)}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Controles rápidos de cabecera (área táctil >= 44px y separación amplia para manos ocupadas/sucias) */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowAllGrams((v) => !v)}
              className={`min-h-[44px] sm:min-h-[46px] px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition cursor-pointer inline-flex items-center gap-2 border active:scale-[0.98] ${
                showAllGrams
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs"
                  : "bg-white dark:bg-gray-800 text-slate-800 dark:text-gray-100 border-slate-300 dark:border-gray-600 hover:border-[#c95454]"
              }`}
              title="Mostrar u ocultar gramajes e insumos de todos los platillos"
            >
              <Scale className="w-4 h-4 shrink-0" />
              <span>{showAllGrams ? "Ocultar gramajes" : "Ver gramajes"}</span>
            </button>

            <button
              type="button"
              onClick={() => imprimirComanda(orden)}
              className="min-h-[44px] sm:min-h-[46px] px-4 py-2 text-slate-800 dark:text-gray-100 hover:text-[#c95454] hover:bg-red-50 dark:hover:bg-red-950/40 bg-white dark:bg-gray-800 rounded-xl transition cursor-pointer border border-slate-300 dark:border-gray-600 inline-flex items-center gap-2 text-xs sm:text-sm font-black active:scale-[0.98]"
              title="Imprimir comanda térmica"
            >
              <Printer className="w-4 h-4 text-[#c95454] shrink-0" />
              <span>Imprimir</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] sm:min-h-[46px] sm:min-w-[46px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white rounded-xl hover:bg-slate-200/80 dark:hover:bg-gray-700 border border-transparent hover:border-slate-300 dark:hover:border-gray-600 transition cursor-pointer"
              aria-label="Cerrar modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── FRANJA PRIORITARIA DE ALERTAS (NOTA GENERAL + EXCLUSIONES + DIRECCIÓN) ── */}
        {(generalNote || excludedDishesCount > 0 || parsedNotes.direccion || (!kitchenMode && Array.isArray(timings?.cronologiaEstados) && timings.cronologiaEstados.length > 0)) && (
          <div className="px-4 sm:px-5 py-2 border-b border-slate-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-wrap items-center gap-2 shrink-0">
            {excludedDishesCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-red-600 text-white text-xs font-black uppercase tracking-tight shadow-2xs">
                <Ban className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                <span>
                  ¡Atención! {excludedDishesCount} platillo{excludedDishesCount === 1 ? "" : "s"} con ingredientes omitidos
                </span>
              </span>
            )}

            {generalNote && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs font-black">
                <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                <span>{generalNote}</span>
              </div>
            )}

            {parsedNotes.direccion && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200 text-xs font-bold">
                <MapPin className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                <span className="truncate max-w-[340px]">{parsedNotes.direccion}</span>
              </div>
            )}

            {/* Trazabilidad compacta de 1 línea solo para Admin (GestionProduccion) */}
            {!kitchenMode && Array.isArray(timings?.cronologiaEstados) && timings.cronologiaEstados.length > 0 && (
              <div className="ml-auto hidden lg:flex items-center gap-1.5 text-[11px] font-mono">
                {timings.cronologiaEstados.map((st) => (
                  <span
                    key={st.key}
                    className={`px-2 py-0.5 rounded-lg border font-bold ${
                      st.current
                        ? "bg-red-50 dark:bg-red-950/40 border-[#c95454] text-[#c95454] dark:text-red-300"
                        : st.reached
                          ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                          : "bg-slate-50 dark:bg-gray-800 border-slate-200 dark:border-gray-700 text-slate-400"
                    }`}
                  >
                    {st.label}: {st.reached && st.hora ? normalizeShortClock(st.hora) : "—"}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── CUERPO PANORÁMICO EN GRILLA MULTI-COLUMNA (MÁXIMA VISIBILIDAD SIN SCROLL) ── */}
        <div className="p-3.5 sm:p-4 space-y-3.5 overflow-y-auto flex-1 custom-modal-scrollbar bg-slate-50/70 dark:bg-gray-950/60">
          {/* ZONA 1: COCINA CALIENTE / PARRILLA */}
          {hotEntries.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-[#c95454]" />
                  <span>Parrilla y Cocina Caliente</span>
                  <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-[#c95454] dark:text-red-300 text-[11px] font-black tabular-nums">
                    {hotTotalUnits} und · {hotEntries.length} línea{hotEntries.length === 1 ? "" : "s"}
                  </span>
                </h4>
                {!showAllGrams && (
                  <span className="text-[11px] font-semibold text-slate-400 hidden sm:inline">
                    Toca un plato para tacharlo · ⚖️ gramajes · 📖 ficha completa
                  </span>
                )}
              </div>

              <div className="flex items-start gap-2.5">
                {hotColumns.map((colEntries, colIdx) => (
                  <div key={colIdx} className="flex-1 min-w-0 flex flex-col gap-2.5">
                    {colEntries.map(({ prod, idx, removed }) => {
                  const qty = Number(prod.cantidad) || 1;
                  const { baseName, variantLabel } = parseKdsProductName(prod);
                  const itemAdds = normalizeKitchenAdditions(prod.adiciones);
                  const rawObs = prod.observaciones || prod.observacion || prod.especificaciones || prod.nota || "";
                  const itemObs = cleanKitchenItemNote(rawObs, {
                    productName: baseName,
                    removedIngredients: removed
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
                  const isDone = Boolean(preparados[idx]);
                  const showItemGrams = showAllGrams || Boolean(expandedGrams[idx]);
                  const recetaIngredientes =
                    Array.isArray(prod.receta?.ingredientes) && prod.receta.ingredientes.length > 0
                      ? prod.receta.ingredientes
                      : [];

                  return (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isDone}
                      onClick={(e) => togglePreparado(idx, e)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          togglePreparado(idx, e);
                        }
                      }}
                      title={isDone ? "Tocar para desmarcar platillo" : "Tocar en cualquier parte de la fila para tachar como armado"}
                      className={`rounded-2xl border-2 p-3 transition-all cursor-pointer select-none active:scale-[0.99] space-y-2 ${
                        isDone
                          ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-400 dark:border-emerald-700 opacity-75"
                          : removed.length > 0
                            ? "bg-white dark:bg-gray-900 border-red-400 dark:border-red-700 hover:border-red-500 shadow-xs"
                            : "bg-white dark:bg-gray-900 border-slate-200 dark:border-gray-800 hover:border-emerald-400 dark:hover:border-emerald-600 shadow-2xs"
                      }`}
                    >
                      {/* Fila principal táctil completa: Check grande + Cantidad gigante + Nombre + Gramajes/Receta 1 toque */}
                      <div className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition border ${
                            isDone
                              ? "bg-emerald-600 border-emerald-600 text-white shadow-2xs"
                              : "bg-slate-50 dark:bg-gray-800 border-slate-300 dark:border-gray-600 text-transparent"
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </span>

                        <span
                          className={`min-w-[36px] h-7 px-1.5 rounded-lg inline-flex items-center justify-center text-sm font-black tabular-nums shrink-0 ${
                            isDone
                              ? "bg-emerald-200 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200"
                              : "bg-[#c95454] text-white shadow-2xs"
                          }`}
                        >
                          {qty}×
                        </span>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-black leading-snug ${
                              isDone
                                ? "line-through text-slate-400 dark:text-gray-500"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {baseName}
                          </p>

                          {(variantLabel || isPromo2x1 || prod.esVarianteDeEvento) && (
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                              {variantLabel && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-black bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-200 border border-purple-200 dark:border-purple-700">
                                  <Layers className="w-3 h-3 shrink-0" />
                                  <span>{variantLabel}</span>
                                </span>
                              )}
                              {isPromo2x1 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-black bg-[#ad4242] text-white uppercase">
                                  <Tag className="w-3 h-3 shrink-0" />
                                  <span>2×1 · Preparar {qty}</span>
                                </span>
                              )}
                              {prod.esVarianteDeEvento && !isPromo2x1 && <EventoTag size="xs" />}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {recetaIngredientes.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => toggleItemGrams(idx, e)}
                              title={showItemGrams ? "Ocultar gramajes" : "Ver gramajes de este plato"}
                              aria-label={showItemGrams ? `Ocultar gramajes de ${baseName}` : `Ver gramajes de ${baseName}`}
                              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition cursor-pointer ${
                                showItemGrams
                                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                                  : "bg-slate-50 dark:bg-gray-800 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:text-[#c95454] hover:border-[#c95454]"
                              }`}
                            >
                              <Scale className="w-4 h-4" />
                            </button>
                          )}
                          {onVerReceta && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onVerReceta(prod);
                              }}
                              title="Abrir ficha técnica paso a paso"
                              aria-label={`Abrir ficha técnica de ${baseName}`}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border bg-slate-50 dark:bg-gray-800 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:text-[#c95454] hover:border-[#c95454] transition cursor-pointer"
                            >
                              <BookOpen className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* EXCLUSIONES CRÍTICAS (ROJO SÓLIDO) */}
                      {removed.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pl-8">
                          {removed.map((rem, rIdx) => (
                            <span
                              key={rIdx}
                              className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-black uppercase tracking-tight inline-flex items-center gap-1 shadow-2xs"
                            >
                              <Ban className="w-3 h-3 shrink-0 stroke-[2.5]" />
                              <span>SIN {rem}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* ADICIONES EXTRA (VERDE) */}
                      {itemAdds.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pl-8">
                          {itemAdds.map((ad, aIdx) => (
                            <span
                              key={aIdx}
                              className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-[11px] font-extrabold inline-flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3 shrink-0 stroke-[3]" />
                              <span>
                                {ad.qty > 1 ? `${ad.qty}× ` : ""}
                                {ad.name}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* NOTA DE COCCIÓN / TÉRMINO (ÁMBAR) */}
                      {itemObs && (
                        <div className="ml-8 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs font-black flex items-start gap-1.5 leading-snug">
                          <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                          <span>{itemObs}</span>
                        </div>
                      )}

                      {/* AJUSTES DE VARIANTE COMPACTOS (CONVERSIÓN A g/ml) */}
                      {Array.isArray(prod.varianteCambios) && prod.varianteCambios.length > 0 && (
                        <div className="flex flex-wrap gap-1 pl-8">
                          {prod.varianteCambios.map((c, cIdx) => (
                            <span
                              key={cIdx}
                              className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200 text-[10.5px] font-bold"
                            >
                              {formatInlineKitchenUnits(c.texto || c.insumoNombre)}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* GRAMAJES E INSUMOS BAJO DEMANDA (CERO RUIDO POR DEFECTO) */}
                      {showItemGrams && (recetaIngredientes.length > 0 || cleanSpecs) && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="pt-2 mt-1 border-t border-slate-100 dark:border-gray-800 space-y-1.5 cursor-default"
                        >
                          {recetaIngredientes.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {recetaIngredientes.map((ing, ingIdx) => {
                                const isExtra =
                                  ing.tipo === "AGREGADO_VARIANTE" ||
                                  ing.tipo === "REEMPLAZO_VARIANTE" ||
                                  ing.tipo === "MODIFICADO_VARIANTE";
                                const isOmitted = ing.tipo === "REMOVIDO_CLIENTE" || ing.omitido;
                                const cleanIngName = String(ing.nombre || "")
                                  .replace(/\s*\(OMITIR.*\)\s*$/i, "")
                                  .trim();
                                const qtyFmt = formatKitchenIngredientQty(ing.cantidad);

                                return (
                                  <div
                                    key={ingIdx}
                                    className={`px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[11px] border ${
                                      isOmitted
                                        ? "bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
                                        : isExtra || qtyFmt.isVariantAdjustment
                                          ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                                          : "bg-slate-50 dark:bg-gray-800/80 border-slate-200/80 dark:border-gray-700 text-slate-800 dark:text-gray-200"
                                    }`}
                                  >
                                    <span className={`font-bold leading-tight break-words ${isOmitted ? "line-through" : ""}`}>
                                      {cleanIngName}
                                    </span>
                                    <span className="font-mono font-black text-[#c95454] dark:text-red-300 shrink-0 tabular-nums">
                                      {qtyFmt.display || ing.cantidad}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {cleanSpecs && (
                            <p className="text-[11px] text-blue-900 dark:text-blue-200 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 px-2.5 py-1.5 rounded-lg leading-snug">
                              <strong>Estándar:</strong> {cleanSpecs}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ZONA 2: BEBIDAS PARA EMPAQUE (TIRA COMPACTA SIN DESPERDICIAR TARJETAS GRANDES) */}
          {drinkEntries.length > 0 && (
            <section className="rounded-2xl bg-sky-50/80 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                  <CupSoda className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>Bebidas para Empaque / Servicio</span>
                  <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[11px] font-black tabular-nums">
                    {drinkTotalUnits} und
                  </span>
                </h4>
              </div>

              <div className="flex flex-wrap gap-2">
                {drinkEntries.map(({ prod, idx }) => {
                  const qty = Number(prod.cantidad) || 1;
                  const { baseName, variantLabel } = parseKdsProductName(prod);
                  const rawObs = prod.observaciones || prod.observacion || prod.nota || "";
                  const drinkNote = cleanKitchenItemNote(rawObs, { productName: baseName });
                  const isDone = Boolean(preparados[idx]);

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => togglePreparado(idx, e)}
                      className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border-2 text-left transition cursor-pointer active:scale-[0.98] inline-flex items-center gap-2.5 ${
                        isDone
                          ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700 opacity-75"
                          : "bg-white dark:bg-gray-900 border-sky-200 dark:border-sky-800 hover:border-sky-400 shadow-2xs"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-md flex items-center justify-center border shrink-0 ${
                          isDone
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-slate-50 dark:bg-gray-800 border-slate-300 dark:border-gray-600 text-transparent"
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-sky-600 text-white text-xs font-black tabular-nums shrink-0">
                        {qty}×
                      </span>
                      <div className="min-w-0">
                        <span className={`text-xs sm:text-sm font-black block leading-tight ${isDone ? "line-through text-slate-400" : "text-slate-900 dark:text-white"}`}>
                          {baseName}
                          {variantLabel && (
                            <span className="ml-1.5 text-[11px] font-extrabold text-purple-700 dark:text-purple-300">
                              ({variantLabel})
                            </span>
                          )}
                        </span>
                        {drinkNote && (
                          <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 block leading-tight mt-0.5">
                            {drinkNote}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* REGISTRO DEL CHECKLIST DE VERIFICACIÓN (Admin / cuando ya existe) */}
          {Array.isArray(orden.checklistPreparacion) && orden.checklistPreparacion.length > 0 && (
            <div
              className={`rounded-2xl border p-3.5 space-y-2 ${
                orden.pedidoCompleto
                  ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/70"
                  : "bg-amber-50/80 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800/70"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  {orden.pedidoCompleto ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span>Checklist de Verificación del Pedido</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700">
                  {orden.pedidoCompleto ? "✅ Pedido completo" : "⚠️ Pedido con novedades"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                {orden.checklistPreparacion.map((chk, cIdx) => {
                  const isOk =
                    Boolean(chk.completado) &&
                    Number(chk.cantidadPreparada ?? chk.cantidad) >= Number(chk.cantidad || 1);
                  return (
                    <div
                      key={cIdx}
                      className="flex items-center justify-between gap-2 bg-white dark:bg-gray-900/90 px-3 py-2 rounded-xl border border-slate-200 dark:border-gray-700 text-xs"
                    >
                      <span className="font-bold text-slate-900 dark:text-gray-100 truncate">
                        {chk.cantidad}× {chk.nombre}
                      </span>
                      <span className="shrink-0 font-bold">
                        {isOk ? "✅" : `❌ ${chk.motivo || ""}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── FOOTER ERGONÓMICO TÁCTIL (MANOS ENGRASADAS) ── */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-900 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="text-xs font-bold text-slate-600 dark:text-gray-300 tabular-nums">
              <strong className="text-slate-900 dark:text-white">{listosCount}/{productos.length}</strong> armados ·{" "}
              <strong className="text-slate-900 dark:text-white">{totalUnidades}</strong> unidades
            </div>

            {productos.length > 1 && (
              <button
                type="button"
                onClick={toggleMarkAll}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 text-[11px] font-black transition cursor-pointer"
              >
                {allMarked ? "Desmarcar todos" : "Marcar todos"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onCambiarEstado && isPendiente && (
              <button
                type="button"
                onClick={() => onCambiarEstado(orderId, "En Preparación")}
                className="min-h-[46px] px-5 bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white font-black rounded-xl text-sm transition cursor-pointer inline-flex items-center gap-2 shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Iniciar Preparación</span>
              </button>
            )}

            {onCambiarEstado && isPreparando && (
              <button
                type="button"
                onClick={() => onCambiarEstado(orderId, "Listo")}
                className="min-h-[46px] px-5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-black rounded-xl text-sm transition cursor-pointer inline-flex items-center gap-2 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                <span>Marcar Listo</span>
              </button>
            )}

            {onDespachar && isListo && (
              <button
                type="button"
                onClick={() => onDespachar(orderId)}
                className="min-h-[46px] px-5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-black rounded-xl text-sm transition cursor-pointer inline-flex items-center gap-2 shadow-sm"
              >
                <CheckCheck className="w-4 h-4" />
                <span>{channel?.isDelivery ? "Despachar Domicilio" : "Marcar Entregado"}</span>
              </button>
            )}

            {onOpenChecklist && (isPreparando || isListo) && (
              <button
                type="button"
                onClick={() => onOpenChecklist(orden)}
                className="min-h-[46px] px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs sm:text-sm transition cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>{isPreparando ? "Verificar Checklist y Pasar a Listo" : "Editar Checklist"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-800 dark:text-gray-200 font-black rounded-xl text-sm transition cursor-pointer"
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

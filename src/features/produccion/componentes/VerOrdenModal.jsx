import React, { useState, useEffect, useMemo, useRef } from "react";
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
  Scale,
  Bike,
  UtensilsCrossed,
  ChefHat,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  Search,
  ListChecks
} from "lucide-react";
import { parseKitchenOrderNotes } from "@/shared/utils/orderUtils";
import { EventoTag } from "@/shared/components/ui/FoodIcon";
import { doesTermMatchInsumo } from "@/shared/utils/observationInsumoUtils";
import { imprimirComanda } from "../utils/comandaUtils";
import { resolveOrderTimings } from "../utils/tiempoProduccionUtils";
import {
  parseKdsProductName,
  isKitchenDrinkItem,
  formatKitchenIngredientQty,
  scaleKitchenIngredientQty,
  formatInlineKitchenUnits,
  dedupeSpecifications,
  cleanKitchenItemNote,
  extractRemovedIngredients,
  normalizeKitchenAdditions,
  resolveOrderChannelInfo,
  buildOrderMiseEnPlaceSummary
} from "@/features/cocinero/utils/kdsUtils";

function normalizeShortClock(str) {
  if (!str || typeof str !== "string") return str || "";
  return str.replace(/^(\d{1,2}:\d{2}):\d{2}(\s*[AP]M)$/i, "$1$2");
}

function getProductKey(prod, idx) {
  return `${idx}-${prod?.idProducto || prod?.id || ""}-${prod?.idVariante || ""}-${prod?.nombre || ""}`;
}

export function VerOrdenModal({
  isOpen,
  onClose,
  orden,
  initialSelectedIdx = null,
  checkedItemsMap = null,
  onToggleItemCheck = null,
  onOpenChecklist,
  onCambiarEstado,
  onDespachar,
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

  // Precomputar metadatos normalizados de cada línea (evita recálculos y facilita filtros de pedidos masivos)
  const { hotEntries, drinkEntries, excludedDishesCount, alertDishesCount } = useMemo(() => {
    const hot = [];
    const drinks = [];
    let exclCount = 0;
    let alertCount = 0;

    productos.forEach((prod, idx) => {
      const removed = extractRemovedIngredients(prod);
      const { baseName, variantLabel } = parseKdsProductName(prod);
      const itemAdds = normalizeKitchenAdditions(prod.adiciones);
      const rawObs = prod.observaciones || prod.observacion || prod.especificaciones || prod.nota || "";
      const itemObs = cleanKitchenItemNote(rawObs, {
        productName: baseName,
        removedIngredients: removed
      });
      const variantChanges = Array.isArray(prod.varianteCambios) ? prod.varianteCambios : [];
      const hasAlerts = Boolean(
        removed.length > 0 || itemAdds.length > 0 || itemObs || variantChanges.length > 0 || variantLabel
      );

      if (removed.length > 0) exclCount += 1;

      const entry = {
        prod,
        idx,
        baseName,
        variantLabel,
        removed,
        itemAdds,
        rawObs,
        itemObs,
        variantChanges,
        hasAlerts
      };

      if (isKitchenDrinkItem(prod)) {
        drinks.push(entry);
      } else {
        if (hasAlerts) alertCount += 1;
        hot.push(entry);
      }
    });

    return {
      hotEntries: hot,
      drinkEntries: drinks,
      excludedDishesCount: exclCount,
      alertDishesCount: alertCount
    };
  }, [productos]);

  // Estado del workspace unificado (1 solo clic)
  const [activeTab, setActiveTab] = useState("platos"); // "platos" | "mise"
  const [selectedHotIdx, setSelectedHotIdx] = useState(null);
  const [railFilter, setRailFilter] = useState("todos"); // "todos" | "pendientes" | "alertas"
  const [railSearch, setRailSearch] = useState("");
  const [localPreparados, setLocalPreparados] = useState({});
  const [scaleByQty, setScaleByQty] = useState(false);
  const [checkedStepsByDish, setCheckedStepsByDish] = useState({});
  const [checkedMiseMap, setCheckedMiseMap] = useState({});
  const [hydratedRecetas, setHydratedRecetas] = useState({});
  const [loadingRecetaKey, setLoadingRecetaKey] = useState(null);
  const fetchedKeysRef = useRef(new Set());

  const orderId = orden?.id || orden?.idVenta;
  const orderIdentity = `${orderId || ""}-${productos.length}`;

  useEffect(() => {
    if (!isOpen || !orden) return;
    const requestedHot =
      initialSelectedIdx !== null && initialSelectedIdx !== undefined
        ? hotEntries.find((e) => e.idx === initialSelectedIdx)
        : null;
    setActiveTab("platos");
    setSelectedHotIdx(requestedHot ? requestedHot.idx : (hotEntries[0]?.idx ?? null));
    setRailFilter("todos");
    setRailSearch("");
    setLocalPreparados({});
    setScaleByQty(false);
    setCheckedStepsByDish({});
    setCheckedMiseMap({});
  }, [isOpen, orderIdentity, initialSelectedIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setScaleByQty(false);
  }, [selectedHotIdx]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen && !disableEscape) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, disableEscape, onClose]);

  const activeEntry = useMemo(() => {
    if (hotEntries.length === 0) return null;
    return hotEntries.find((e) => e.idx === selectedHotIdx) || hotEntries[0];
  }, [hotEntries, selectedHotIdx]);

  const activeProd = activeEntry?.prod || null;
  const activeKey = activeEntry ? getProductKey(activeEntry.prod, activeEntry.idx) : "";

  // Hidratación bajo demanda solo si el platillo no trae ingredientes/pasos precargados (ej. órdenes históricas)
  useEffect(() => {
    if (!isOpen || !activeEntry || !activeProd) return;
    const inlineIngs = Array.isArray(activeProd.receta?.ingredientes) ? activeProd.receta.ingredientes : [];
    const inlinePasos = Array.isArray(activeProd.receta?.pasos) ? activeProd.receta.pasos : [];
    if (inlineIngs.length > 0 && inlinePasos.length > 0) return;
    if (fetchedKeysRef.current.has(activeKey)) return;

    const prodId = activeProd.idProducto || activeProd.idVariante || activeProd.id;
    if (!prodId) return;

    fetchedKeysRef.current.add(activeKey);
    let cancelled = false;
    setLoadingRecetaKey(activeKey);

    import("@/features/fichas-tecnicas/servicios/fichasTecnicasService")
      .then(async ({ fichasTecnicasService }) => {
        let ft = null;
        if (activeProd.idVariante && !activeProd.esVarianteBase) {
          ft = await fichasTecnicasService.getFichaByVariante(activeProd.idVariante).catch(() => null);
        }
        if ((!ft || (!ft.detalles && !ft.procedimiento && !ft.idFichaTecnica)) && prodId) {
          ft = await fichasTecnicasService.getFichaByProducto(prodId).catch(() => null);
        }
        if (cancelled || !ft) return;

        const rawPasos = ft.procedimiento || ft.descripcion || "";
        const pasos = rawPasos
          ? rawPasos
              .split("\n")
              .map((p) => p.trim())
              .filter(Boolean)
          : inlinePasos.length > 0
            ? inlinePasos
            : ["Preparar los ingredientes según porciones", "Cocinar y emplatar según estándar de la casa"];

        const removedArr = Array.isArray(activeProd.ingredientesRemovidos)
          ? activeProd.ingredientesRemovidos
          : [];
        const ingredientes =
          inlineIngs.length > 0
            ? inlineIngs
            : (ft.detalles || []).map((d) => {
                const ingNombre = d.insumo?.nombre || d.nombreInsumo || `Insumo #${d.idInsumo}`;
                const isOmitido = removedArr.some((rem) => doesTermMatchInsumo(rem, ingNombre));
                return {
                  idInsumo: d.idInsumo,
                  nombre: ingNombre,
                  cantidad: `${d.cantidad || 1} ${d.unidadMedida || d.insumo?.unidadMedida || "und"}`,
                  omitido: isOmitido,
                  tipo: isOmitido ? "REMOVIDO_CLIENTE" : "BASE"
                };
              });

        setHydratedRecetas((prev) => ({
          ...prev,
          [activeKey]: {
            tiempoPreparacion: ft.tiempoPreparacion
              ? `${ft.tiempoPreparacion} min`
              : activeProd.receta?.tiempoPreparacion || "12 min",
            rendimiento: ft.rendimiento || activeProd.receta?.rendimiento || "1 porción",
            especificaciones: dedupeSpecifications(
              activeProd.varianteEspecificaciones,
              ft.especificaciones,
              activeProd.especificacionesProducto,
              activeProd.receta?.especificaciones
            ),
            ingredientes,
            pasos
          }
        }));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setLoadingRecetaKey((cur) => (cur === activeKey ? null : cur));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeEntry, activeProd, activeKey]);

  const isExternalChecklist = Boolean(checkedItemsMap && onToggleItemCheck);
  const effectiveCheckedMap = isExternalChecklist ? checkedItemsMap : localPreparados;

  // Filtrado inteligente del carril izquierdo en pedidos grandes
  const filteredHotEntries = useMemo(() => {
    const q = railSearch.trim().toLowerCase();
    return hotEntries.filter((entry) => {
      if (railFilter === "pendientes" && effectiveCheckedMap[entry.idx]) return false;
      if (railFilter === "alertas" && !entry.hasAlerts) return false;
      if (q) {
        const hay = [
          entry.baseName,
          entry.variantLabel,
          entry.itemObs,
          ...entry.removed,
          ...entry.itemAdds.map((a) => a.name),
          ...entry.variantChanges.map((v) => v.texto || v.insumoNombre || "")
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [hotEntries, railFilter, railSearch, effectiveCheckedMap]);

  // Resumen consolidado de Mise & Place de TODA la comanda (insumos + adiciones + exclusiones + notas + bebidas)
  const miseSummary = useMemo(() => {
    return buildOrderMiseEnPlaceSummary(productos, (prod, idx) => {
      const k = getProductKey(prod, idx);
      if (Array.isArray(prod.receta?.ingredientes) && prod.receta.ingredientes.length > 0) {
        return prod.receta;
      }
      return hydratedRecetas[k] || prod.receta;
    });
  }, [productos, hydratedRecetas]);

  if (!isOpen || !orden) return null;

  const orderCode = orden.codigo || `OP-${String(orderId || 0).padStart(4, "0")}`;
  const isPendiente =
    orden.estado === "En Cola" || orden.estado === "Pendiente" || orden.estadoEntrega === "PENDIENTE";
  const isPreparando =
    orden.estado === "En Preparación" || orden.estadoEntrega === "PREPARANDO";
  const isListo = orden.estado === "Listo" || orden.estadoEntrega === "LISTO";

  const togglePreparado = (idx, e) => {
    e?.stopPropagation();
    if (isExternalChecklist) {
      onToggleItemCheck(orderId, idx);
    } else {
      setLocalPreparados((prev) => ({ ...prev, [idx]: !prev[idx] }));
    }
  };

  const listosCount = productos.reduce((acc, _, idx) => acc + (effectiveCheckedMap[idx] ? 1 : 0), 0);
  const allMarked = productos.length > 0 && listosCount === productos.length;
  const pendingHotCount = hotEntries.reduce((acc, e) => acc + (effectiveCheckedMap[e.idx] ? 0 : 1), 0);

  const toggleMarkAll = () => {
    if (isExternalChecklist) {
      productos.forEach((_, idx) => {
        const isCurrentlyMarked = Boolean(effectiveCheckedMap[idx]);
        if (allMarked ? isCurrentlyMarked : !isCurrentlyMarked) {
          onToggleItemCheck(orderId, idx);
        }
      });
    } else if (allMarked) {
      setLocalPreparados({});
    } else {
      const next = {};
      productos.forEach((_, idx) => {
        next[idx] = true;
      });
      setLocalPreparados(next);
    }
  };

  const generalNote =
    cleanKitchenItemNote(orden.observacionCocina) || cleanKitchenItemNote(parsedNotes.notaCliente);

  const hotTotalUnits = hotEntries.reduce((s, e) => s + (Number(e.prod.cantidad) || 1), 0);
  const drinkTotalUnits = drinkEntries.reduce((s, e) => s + (Number(e.prod.cantidad) || 1), 0);

  const isSingleHotDish = hotEntries.length === 1;
  const isMultiHotDish = hotEntries.length > 1;
  const showOrderTabs = productos.length >= 2 && hotEntries.length >= 1;

  const modalMaxWidthClass =
    hotEntries.length === 0
      ? "max-w-3xl w-[94vw]"
      : isSingleHotDish
        ? "max-w-[1260px] w-[96vw]"
        : "max-w-[1440px] w-[97vw]";

  const activeHotPosition = activeEntry ? hotEntries.findIndex((e) => e.idx === activeEntry.idx) : -1;

  const goToAdjacentDish = (delta) => {
    if (hotEntries.length <= 1 || activeHotPosition < 0) return;
    const nextPos = (activeHotPosition + delta + hotEntries.length) % hotEntries.length;
    setSelectedHotIdx(hotEntries[nextPos].idx);
  };

  const jumpToDish = (idx) => {
    setSelectedHotIdx(idx);
    setActiveTab("platos");
  };

  // Renderizado del workspace completo del platillo seleccionado (organizado para casos simples Y extremos)
  const renderActiveDishWorkspace = () => {
    if (!activeEntry || !activeProd) return null;

    const { prod, idx, baseName, variantLabel, removed, itemAdds, rawObs, itemObs, variantChanges } =
      activeEntry;
    const qty = Math.max(1, Number(prod.cantidad) || 1);
    const isPromo2x1 = Boolean(
      prod.isPromo2x1 ||
        /2\s*[x×]\s*1/i.test(String(prod.nombre || "")) ||
        /2\s*[x×]\s*1/i.test(String(rawObs || ""))
    );
    const isDone = Boolean(effectiveCheckedMap[idx]);

    const fallbackData = hydratedRecetas[activeKey];
    const isLoadingDishReceta = loadingRecetaKey === activeKey;

    const ingredientesList =
      Array.isArray(prod.receta?.ingredientes) && prod.receta.ingredientes.length > 0
        ? prod.receta.ingredientes
        : Array.isArray(fallbackData?.ingredientes)
          ? fallbackData.ingredientes
          : [];

    const pasosList =
      Array.isArray(prod.receta?.pasos) && prod.receta.pasos.length > 0
        ? prod.receta.pasos
        : Array.isArray(fallbackData?.pasos)
          ? fallbackData.pasos
          : [];

    const tiempoPrep =
      prod.receta?.tiempoPreparacion || fallbackData?.tiempoPreparacion || timings?.tiempoPreparacion || "12 min";
    const rendimiento = prod.receta?.rendimiento || fallbackData?.rendimiento || "1 porción";
    const cleanSpecs = dedupeSpecifications(
      prod.varianteEspecificaciones,
      prod.receta?.especificaciones,
      fallbackData?.especificaciones,
      prod.especificacionesProducto
    );

    const dishStepsMap = checkedStepsByDish[idx] || {};
    const completedStepsCount = Object.values(dishStepsMap).filter(Boolean).length;

    const toggleStep = (stepIdx) => {
      setCheckedStepsByDish((prev) => ({
        ...prev,
        [idx]: {
          ...(prev[idx] || {}),
          [stepIdx]: !(prev[idx]?.[stepIdx])
        }
      }));
    };

    const resetDishSteps = () => {
      setCheckedStepsByDish((prev) => ({ ...prev, [idx]: {} }));
    };

    const hasStructuredCustomizations = Boolean(
      removed.length > 0 || itemAdds.length > 0 || variantChanges.length > 0 || itemObs
    );

    const activeCustomizationBlocksCount =
      (removed.length > 0 ? 1 : 0) +
      (itemAdds.length > 0 ? 1 : 0) +
      (variantChanges.length > 0 ? 1 : 0);

    const useTwoColIngredients = isSingleHotDish
      ? ingredientesList.length >= 7
      : ingredientesList.length >= 8;
    const useTwoColSteps = isSingleHotDish ? pasosList.length >= 6 : pasosList.length >= 7;

    return (
      <div className="space-y-4 min-w-0">
        {/* Cabecera del platillo activo + navegación Anterior/Siguiente + Personalizaciones estructuradas */}
        <div
          className={`rounded-2xl border p-4 sm:p-5 transition-colors shadow-2xs space-y-3.5 ${
            isDone
              ? "bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800"
              : removed.length > 0
                ? "bg-white dark:bg-gray-900 border-[#e5636b] dark:border-rose-700"
                : "bg-white dark:bg-gray-900 border-gray-200/85 dark:border-gray-800"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={(e) => togglePreparado(idx, e)}
                aria-pressed={isDone}
                title={isDone ? "Desmarcar como armado" : "Marcar este plato como armado"}
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition border cursor-pointer ${
                  isDone
                    ? "bg-emerald-600 border-emerald-600 text-white shadow-2xs"
                    : "bg-slate-50 dark:bg-gray-800 border-slate-300 dark:border-gray-600 text-transparent hover:border-emerald-500"
                }`}
              >
                <Check className="w-5 h-5 stroke-[3]" />
              </button>

              <span
                className={`min-w-[44px] h-9 px-2.5 rounded-xl inline-flex items-center justify-center text-base font-black tabular-nums shrink-0 ${
                  isDone
                    ? "bg-emerald-200 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200"
                    : "bg-[#d2414c] text-white shadow-2xs"
                }`}
              >
                {qty}×
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4
                    className={`text-lg sm:text-xl font-black leading-snug tracking-tight ${
                      isDone
                        ? "line-through text-slate-400 dark:text-gray-500"
                        : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {baseName}
                  </h4>

                  {variantLabel && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60">
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span>{variantLabel}</span>
                    </span>
                  )}

                  {isPromo2x1 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-black bg-[#bf3742] text-white uppercase">
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      <span>2×1 · Preparar {qty}</span>
                    </span>
                  )}

                  {prod.esVarianteDeEvento && !isPromo2x1 && <EventoTag size="xs" />}
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs sm:text-[13px] font-semibold text-gray-600 dark:text-gray-300">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#fff5f5] dark:bg-rose-950/40 text-[#bf3742] dark:text-rose-300 border border-[#fbdce0]/80 dark:border-rose-900/50">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    {tiempoPrep}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200">
                    {rendimiento}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200">
                    {ingredientesList.length} ingrediente{ingredientesList.length === 1 ? "" : "s"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200">
                    {pasosList.length} paso{pasosList.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isMultiHotDish && (
                <div className="inline-flex items-center bg-slate-100 dark:bg-gray-800 border border-slate-200/80 dark:border-gray-700 rounded-xl p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => goToAdjacentDish(-1)}
                    aria-label="Platillo anterior"
                    title="Platillo anterior"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-900 cursor-pointer transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 tabular-nums text-slate-700 dark:text-gray-200">
                    {activeHotPosition + 1}/{hotEntries.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => goToAdjacentDish(1)}
                    aria-label="Siguiente platillo"
                    title="Siguiente platillo"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-900 cursor-pointer transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={(e) => togglePreparado(idx, e)}
                className={`px-4 py-2 rounded-xl text-sm font-bold border transition cursor-pointer inline-flex items-center gap-2 shrink-0 ${
                  isDone
                    ? "bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-[#faf8f8] dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
                }`}
              >
                <Check className="w-4 h-4 stroke-[2.75]" />
                <span>{isDone ? "Armado" : "Marcar armado"}</span>
              </button>
            </div>
          </div>

          {/* Personalizaciones organizadas por categoría (Mise & Place · Adiciones · Variante · Observación) */}
          {hasStructuredCustomizations && (
            <div className="pt-2.5 border-t border-gray-100 dark:border-gray-800 space-y-2">
              {activeCustomizationBlocksCount > 0 && (
                <div
                  className={`grid gap-2 ${
                    activeCustomizationBlocksCount >= 3
                      ? "grid-cols-1 md:grid-cols-3"
                      : activeCustomizationBlocksCount === 2
                        ? "grid-cols-1 md:grid-cols-2"
                        : "grid-cols-1"
                  }`}
                >
                  {/* Bloque 1: Mise & Place — Exclusiones (SIN ...) */}
                  {removed.length > 0 && (
                    <div className="rounded-xl bg-red-50/90 dark:bg-red-950/35 border border-red-200/90 dark:border-red-900/60 p-2.5 space-y-1.5">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-red-700 dark:text-red-300 flex items-center gap-1">
                        <Ban className="w-3.5 h-3.5 shrink-0" />
                        <span>Mise &amp; Place · Omitir ({removed.length})</span>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {removed.map((rem, rIdx) => (
                          <span
                            key={`rem-${rIdx}`}
                            className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-black uppercase tracking-tight inline-flex items-center gap-1 shadow-2xs"
                          >
                            <span>SIN {rem}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bloque 2: Adiciones Extra */}
                  {itemAdds.length > 0 && (
                    <div className="rounded-xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200/90 dark:border-emerald-900/60 p-2.5 space-y-1.5">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                        <Plus className="w-3.5 h-3.5 shrink-0 stroke-[2.75]" />
                        <span>Adiciones Extra ({itemAdds.length})</span>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {itemAdds.map((ad, aIdx) => (
                          <span
                            key={`add-${aIdx}`}
                            className="px-2 py-0.5 rounded-md bg-white dark:bg-gray-900 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-[11px] font-extrabold inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3 shrink-0 stroke-[3] text-emerald-600" />
                            <span>
                              {ad.qty > 1 ? `${ad.qty}× ` : ""}
                              {ad.name}
                              {qty > 1 ? ` (×${qty} = ${ad.qty * qty})` : ""}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bloque 3: Ajustes de Variante */}
                  {variantChanges.length > 0 && (
                    <div className="rounded-xl bg-[#fff7f7] dark:bg-rose-950/30 border border-[#fbdce0] dark:border-rose-900/60 p-2.5 space-y-1.5">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-[#bf3742] dark:text-rose-300 flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span>Ajustes de Variante ({variantChanges.length})</span>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {variantChanges.map((c, cIdx) => (
                          <span
                            key={`var-${cIdx}`}
                            className="px-2 py-0.5 rounded-md bg-white dark:bg-gray-900 border border-[#fbdce0] dark:border-rose-800/70 text-[#bf3742] dark:text-rose-200 text-[11px] font-bold"
                          >
                            {formatInlineKitchenUnits(c.texto || c.insumoNombre)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bloque 4: Observación dedicada para cocina (soporta textos largos sin romper diseño) */}
              {itemObs && (
                <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/45 border border-amber-300/90 dark:border-amber-800/70 px-3 py-2 text-amber-950 dark:text-amber-100 text-xs flex items-start gap-2 leading-relaxed">
                  <FileText className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 break-words">
                    <span className="font-black uppercase text-[10.5px] tracking-wider text-amber-800 dark:text-amber-300 mr-1.5">
                      Observación:
                    </span>
                    <span className="font-bold">{itemObs}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* PANEL UNIFICADO EN 2 COLUMNAS: Izquierda = Ingredientes y Gramajes + Estándar | Derecha = Paso a Paso */}
        {isLoadingDishReceta ? (
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/80 dark:border-gray-800 p-10 text-center">
            <RefreshCw className="w-6 h-6 text-[#d2414c] animate-spin mx-auto mb-2" />
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
              Cargando ingredientes, gramajes y preparación...
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* COLUMNA IZQUIERDA: GRAMAJES + ESTÁNDAR DE COCCIÓN */}
            <div className="xl:col-span-5 flex flex-col gap-3.5 min-w-0">
              <section className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-4 sm:p-5 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-100 dark:border-gray-800">
                  <h5 className="text-sm font-black text-slate-800 dark:text-gray-100 uppercase tracking-wide flex items-center gap-2">
                    <Scale className="w-4.5 h-4.5 text-[#d2414c]" />
                    <span>Ingredientes y Gramajes</span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 tabular-nums">
                      {ingredientesList.length}
                    </span>
                  </h5>

                  {qty > 1 && (
                    <div className="inline-flex items-center bg-slate-100 dark:bg-gray-800 p-0.5 rounded-lg border border-slate-200/80 dark:border-gray-700 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setScaleByQty(false)}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          !scaleByQty
                            ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs"
                            : "text-slate-500 dark:text-gray-400 hover:text-slate-800"
                        }`}
                      >
                        1 porción
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaleByQty(true)}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          scaleByQty
                            ? "bg-[#d2414c] text-white shadow-2xs"
                            : "text-slate-500 dark:text-gray-400 hover:text-slate-800"
                        }`}
                      >
                        Total ({qty}×)
                      </button>
                    </div>
                  )}
                </div>

                {ingredientesList.length > 0 ? (
                  <div
                    className={`grid gap-2 ${
                      useTwoColIngredients
                        ? "grid-cols-1 sm:grid-cols-2"
                        : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-1"
                    }`}
                  >
                    {ingredientesList.map((ing, ingIdx) => {
                      const isExtra =
                        ing.tipo === "AGREGADO_VARIANTE" ||
                        ing.tipo === "REEMPLAZO_VARIANTE" ||
                        ing.tipo === "MODIFICADO_VARIANTE";
                      const isOmitted = ing.tipo === "REMOVIDO_CLIENTE" || ing.omitido;
                      const cleanIngName = String(ing.nombre || "")
                        .replace(/\s*\(OMITIR.*\)\s*$/i, "")
                        .trim();
                      const baseQtyFmt = formatKitchenIngredientQty(ing.cantidad);
                      const qtyFmt =
                        scaleByQty && qty > 1
                          ? scaleKitchenIngredientQty(ing.cantidad, qty)
                          : baseQtyFmt;

                      return (
                        <div
                          key={ingIdx}
                          className={`px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-sm border ${
                            isOmitted
                              ? "bg-red-50/90 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300"
                              : isExtra || qtyFmt.isVariantAdjustment
                                ? "bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                                : "bg-[#faf8f8] dark:bg-gray-800/70 border-gray-200/80 dark:border-gray-700 text-gray-800 dark:text-gray-100"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span
                              className={`font-semibold text-sm sm:text-[14.5px] leading-snug block break-words ${
                                isOmitted ? "line-through" : ""
                              }`}
                            >
                              {cleanIngName}
                            </span>
                            {isOmitted && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-red-600 dark:text-red-300 mt-0.5">
                                <Ban className="w-3.5 h-3.5" /> Omitir
                              </span>
                            )}
                            {!isOmitted && (isExtra || qtyFmt.isVariantAdjustment) && (
                              <span className="text-[11px] font-black uppercase text-emerald-700 dark:text-emerald-300 block mt-0.5">
                                Ajuste variante
                              </span>
                            )}
                            {!isOmitted && scaleByQty && qty > 1 && baseQtyFmt.display && (
                              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 block mt-0.5 tabular-nums">
                                {baseQtyFmt.display} c/u
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-extrabold text-[#bf3742] dark:text-rose-300 bg-white dark:bg-gray-900 px-3 py-1 rounded-lg text-sm border border-gray-200 dark:border-gray-700 shrink-0 tabular-nums shadow-2xs">
                            {qtyFmt.display || ing.cantidad}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400 italic py-2">
                    No hay ingredientes desglosados en esta ficha técnica.
                  </p>
                )}
              </section>

              {cleanSpecs && (
                <section className="p-4 bg-blue-50/90 dark:bg-blue-950/35 border border-blue-200/90 dark:border-blue-900/60 rounded-2xl text-sm text-blue-950 dark:text-blue-100 leading-relaxed shadow-2xs">
                  <h5 className="text-xs font-black uppercase tracking-wider mb-1.5 flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                    <Flame className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Estándar de Cocción y Emplatado</span>
                  </h5>
                  <p className="font-medium text-sm leading-relaxed break-words">{cleanSpecs}</p>
                </section>
              )}
            </div>

            {/* COLUMNA DERECHA: PASO A PASO DE PREPARACIÓN */}
            <section className="xl:col-span-7 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-4 sm:p-5 shadow-2xs space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-100 dark:border-gray-800">
                <h5 className="text-sm font-black text-slate-800 dark:text-gray-100 uppercase tracking-wide flex items-center gap-2">
                  <ChefHat className="w-4.5 h-4.5 text-[#d2414c]" />
                  <span>Paso a Paso de Preparación</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 tabular-nums">
                    {pasosList.length} paso{pasosList.length === 1 ? "" : "s"}
                  </span>
                </h5>

                {completedStepsCount > 0 ? (
                  <div className="flex items-center gap-2.5 text-xs">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {completedStepsCount}/{pasosList.length} listos
                    </span>
                    <button
                      type="button"
                      onClick={resetDishSteps}
                      className="text-gray-400 hover:text-[#d2414c] font-bold cursor-pointer transition"
                    >
                      Reiniciar
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-gray-400 hidden sm:inline">
                    Toca un paso para tachar avance
                  </span>
                )}
              </div>

              {pasosList.length > 0 ? (
                <ol
                  className={`grid gap-2.5 ${
                    useTwoColSteps ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {pasosList.map((paso, sIdx) => {
                    const pasoLimpio = String(paso).replace(/^\d+[\.\-\)]\s*/, "").trim();
                    const isStepDone = Boolean(dishStepsMap[sIdx]);
                    return (
                      <li key={sIdx}>
                        <button
                          type="button"
                          onClick={() => toggleStep(sIdx)}
                          aria-pressed={isStepDone}
                          className={`w-full h-full text-left flex items-start gap-3 p-3.5 rounded-xl border transition cursor-pointer ${
                            isStepDone
                              ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/70 opacity-75"
                              : "bg-[#faf8f8] dark:bg-gray-800/65 border-gray-200/85 dark:border-gray-700/70 hover:border-[#fbdce0] dark:hover:border-gray-600"
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg text-sm font-black flex items-center justify-center shrink-0 mt-0.5 transition ${
                              isStepDone
                                ? "bg-emerald-600 text-white"
                                : "bg-[#d2414c] text-white shadow-2xs"
                            }`}
                          >
                            {isStepDone ? <Check className="w-4 h-4 stroke-[3]" /> : sIdx + 1}
                          </span>
                          <span
                            className={`text-sm sm:text-[15px] font-medium leading-relaxed break-words ${
                              isStepDone
                                ? "line-through text-gray-400 dark:text-gray-500"
                                : "text-gray-800 dark:text-gray-100"
                            }`}
                          >
                            {pasoLimpio}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="text-sm text-gray-400 italic py-2">
                  Preparar según estándar de cocina de la casa.
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    );
  };

  // Renderizado del bloque de bebidas (reutilizable en vista simple, carril y tab Mise & Place)
  const renderDrinksSection = (compact = false) => {
    if (drinkEntries.length === 0) return null;

    return (
      <section
        className={`rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/85 dark:border-gray-800 shadow-2xs ${
          compact ? "p-3 space-y-2" : "p-3.5 space-y-2.5"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-black uppercase tracking-wider text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
            <CupSoda className="w-4 h-4 text-[#d2414c] dark:text-rose-300 shrink-0" />
            <span>Bebidas para Empaque</span>
          </h4>
          <span className="px-2 py-0.5 rounded-full bg-[#fff7f7] dark:bg-rose-950/50 border border-[#fbdce0] dark:border-rose-800/60 text-[#bf3742] dark:text-rose-200 text-[10.5px] font-bold tabular-nums">
            {drinkTotalUnits} und
          </span>
        </div>

        <div className={compact ? "space-y-1.5" : "flex flex-wrap gap-2"}>
          {drinkEntries.map(({ prod, idx, baseName, variantLabel, rawObs }) => {
            const qty = Number(prod.cantidad) || 1;
            const drinkNote = cleanKitchenItemNote(rawObs, { productName: baseName });
            const isDone = Boolean(effectiveCheckedMap[idx]);

            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => togglePreparado(idx, e)}
                className={`${compact ? "w-full px-2.5 py-2" : "min-h-[42px] px-3.5 py-2"} rounded-xl border text-left transition cursor-pointer active:scale-[0.98] inline-flex items-center gap-2 ${
                  isDone
                    ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 opacity-75"
                    : "bg-[#faf8f8] dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 hover:border-[#fbdce0]"
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                    isDone
                      ? "bg-emerald-600 border-emerald-600 text-white"
                      : "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-transparent"
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-[#d2414c] text-white text-xs font-bold tabular-nums shrink-0">
                  {qty}×
                </span>
                <div className="min-w-0 flex-1">
                  <span
                    className={`text-xs font-bold block leading-tight truncate ${
                      isDone ? "line-through text-gray-400" : "text-gray-900 dark:text-white"
                    }`}
                  >
                    {baseName}
                    {variantLabel && (
                      <span className="ml-1 text-[10.5px] font-semibold text-[#bf3742] dark:text-rose-300">
                        ({variantLabel})
                      </span>
                    )}
                  </span>
                  {drinkNote && (
                    <span className="text-[10.5px] font-medium text-gray-500 dark:text-gray-400 block leading-tight mt-0.5 truncate">
                      {drinkNote}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  // Renderizado de la pestaña "Mise & Place Total" para órdenes masivas
  const renderConsolidatedMiseTab = () => {
    const checkedMiseCount = Object.values(checkedMiseMap).filter(Boolean).length;

    return (
      <div className="p-3.5 sm:p-4 overflow-y-auto flex-1 custom-modal-scrollbar bg-[#faf8f8] dark:bg-gray-950/60">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Izquierda: Insumos y Gramajes Totales de toda la Comanda */}
          <section className="lg:col-span-7 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-gray-200 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-[#d2414c]" />
                <span>Insumos Totales a Alistar (Toda la Comanda)</span>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 tabular-nums">
                  {miseSummary.ingredients.length}
                </span>
              </h4>

              {checkedMiseCount > 0 ? (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {checkedMiseCount}/{miseSummary.ingredients.length} alistados
                  </span>
                  <button
                    type="button"
                    onClick={() => setCheckedMiseMap({})}
                    className="text-gray-400 hover:text-[#d2414c] font-bold cursor-pointer"
                  >
                    Reiniciar
                  </button>
                </div>
              ) : (
                <span className="text-[11px] font-medium text-gray-400">
                  Descuenta automáticamente exclusiones SIN
                </span>
              )}
            </div>

            {miseSummary.ingredients.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {miseSummary.ingredients.map((item, idx) => {
                  const isPulled = Boolean(checkedMiseMap[item.name]);
                  return (
                    <button
                      key={`${item.name}-${idx}`}
                      type="button"
                      onClick={() =>
                        setCheckedMiseMap((prev) => ({ ...prev, [item.name]: !prev[item.name] }))
                      }
                      aria-pressed={isPulled}
                      className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${
                        isPulled
                          ? "bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800 opacity-75"
                          : "bg-[#faf8f8] dark:bg-gray-800/70 border-gray-200/80 dark:border-gray-700 hover:border-[#fbdce0]"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                            isPulled
                              ? "bg-emerald-600 border-emerald-600 text-white"
                              : "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-transparent"
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <span
                            className={`text-xs font-bold block leading-snug break-words ${
                              isPulled
                                ? "line-through text-gray-400 dark:text-gray-500"
                                : "text-gray-900 dark:text-gray-100"
                            }`}
                          >
                            {item.name}
                          </span>
                          <span className="text-[10.5px] font-medium text-gray-500 dark:text-gray-400">
                            En {item.totalPortions} porci{item.totalPortions === 1 ? "ón" : "ones"}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono font-black text-[#bf3742] dark:text-rose-300 bg-white dark:bg-gray-900 px-2.5 py-1 rounded-lg text-xs border border-gray-200 dark:border-gray-700 shrink-0 tabular-nums shadow-2xs">
                        {item.displayQty}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-gray-400 italic py-4 text-center">
                No hay gramajes consolidados disponibles para esta comanda.
              </p>
            )}
          </section>

          {/* Derecha: Adiciones Totales · Exclusiones por Plato · Notas · Bebidas */}
          <div className="lg:col-span-5 flex flex-col gap-3.5 min-w-0">
            {/* Adiciones Extra Consolidadas */}
            <section className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-3.5 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-gray-100 dark:border-gray-800">
                <h4 className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 stroke-[2.75]" />
                  <span>Adiciones Extra Totales</span>
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 tabular-nums">
                  {miseSummary.additions.reduce((s, a) => s + a.totalQty, 0)} und
                </span>
              </div>

              {miseSummary.additions.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {miseSummary.additions.map((ad, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-black tabular-nums">
                        {ad.totalQty}×
                      </span>
                      <span>{ad.name}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 italic">Sin adiciones extra en esta comanda.</p>
              )}
            </section>

            {/* Exclusiones SIN ... por plato (clic salta directo al plato) */}
            {miseSummary.exclusions.length > 0 && (
              <section className="bg-red-50/75 dark:bg-red-950/25 rounded-2xl border border-red-200 dark:border-red-900/60 p-3.5 shadow-2xs space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-red-700 dark:text-red-300 flex items-center gap-1.5">
                  <Ban className="w-4 h-4 shrink-0" />
                  <span>Exclusiones Mise &amp; Place ({miseSummary.exclusions.length})</span>
                </h4>
                <div className="space-y-1.5">
                  {miseSummary.exclusions.map((ex) => (
                    <button
                      key={ex.idx}
                      type="button"
                      onClick={() => jumpToDish(ex.idx)}
                      className="w-full text-left p-2 rounded-xl bg-white dark:bg-gray-900 border border-red-200/80 dark:border-red-900/50 hover:border-red-400 transition cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-gray-900 dark:text-white truncate">
                          {ex.qty}× {ex.dishLabel}
                        </span>
                        <span className="text-[10.5px] font-bold text-[#d2414c] shrink-0">Ver plato →</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {ex.removed.map((r, rIdx) => (
                          <span
                            key={rIdx}
                            className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-black uppercase"
                          >
                            SIN {r}
                          </span>
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Observaciones por plato (clic salta directo al plato) */}
            {miseSummary.notes.length > 0 && (
              <section className="bg-amber-50/80 dark:bg-amber-950/25 rounded-2xl border border-amber-200 dark:border-amber-900/60 p-3.5 shadow-2xs space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>Observaciones por Platillo ({miseSummary.notes.length})</span>
                </h4>
                <div className="space-y-1.5">
                  {miseSummary.notes.map((n) => (
                    <button
                      key={n.idx}
                      type="button"
                      onClick={() => jumpToDish(n.idx)}
                      className="w-full text-left p-2 rounded-xl bg-white dark:bg-gray-900 border border-amber-200/80 dark:border-amber-900/50 hover:border-amber-400 transition cursor-pointer space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-gray-900 dark:text-white truncate">
                          {n.qty}× {n.dishLabel}
                        </span>
                        <span className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                          Ver →
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-amber-950 dark:text-amber-100 break-words">
                        {n.note}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Bebidas para Empaque */}
            {renderDrinksSection(false)}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 bg-black/65 backdrop-blur-[2px]"
    >
      <div
        className={`relative bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl ${modalMaxWidthClass} shadow-2xl overflow-hidden border border-gray-200/80 dark:border-gray-800 flex flex-col ${
          isMultiHotDish ? "h-[92dvh]" : "max-h-[94dvh]"
        } animate-in fade-in zoom-in-95 duration-150`}
      >
        {/* ── HEADER EDITORIAL CLARO Y LEGIBLE ── */}
        <div className="px-5 sm:px-6 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {orden.prioridad ? (
                  <span
                    className={`px-3 py-0.5 rounded-full text-xs font-bold tabular-nums border shrink-0 ${
                      orden.prioridad === 1
                        ? "bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border-[#fbdce0] dark:border-rose-800/60"
                        : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700"
                    }`}
                  >
                    Turno #{orden.prioridad}
                  </span>
                ) : null}

                <h3 className="text-lg sm:text-xl font-mono font-black text-gray-900 dark:text-white tracking-tight">
                  {orderCode}
                </h3>

                {channel && (
                  <span className="px-3 py-0.5 rounded-full text-xs font-bold uppercase inline-flex items-center gap-1.5 border bg-[#faf8f8] dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200/80 dark:border-gray-700">
                    {channel.isDelivery ? (
                      <Bike className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" />
                    ) : (
                      <UtensilsCrossed className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" />
                    )}
                    <span>{channel.badgeLabel}</span>
                  </span>
                )}

                <span
                  className={`px-3 py-0.5 rounded-full text-xs font-bold border ${
                    isListo
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60"
                      : isPreparando
                        ? "bg-[#fff7f7] text-[#bf3742] border-[#fbdce0] dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60"
                        : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60"
                  }`}
                >
                  {orden.estado}
                </span>

                {orden.esDevolucion && (
                  <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800 uppercase">
                    Reposición{orden.codigoDevolucionAsociada ? ` · ${orden.codigoDevolucionAsociada}` : ""}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-gray-600 dark:text-gray-300">
                <span className="font-bold text-gray-800 dark:text-gray-100">
                  {totalUnidades} und · {productos.length} ítem{productos.length === 1 ? "" : "s"}
                </span>
                <span className="text-gray-300 dark:text-gray-600">•</span>
                <span className="inline-flex items-center gap-1 font-bold text-[#bf3742] dark:text-rose-300">
                  <Clock className="w-4 h-4" />
                  Meta {timings?.tiempoPreparacion || "12 min"}
                </span>
                <span className="text-gray-300 dark:text-gray-600">•</span>
                <span className="inline-flex items-center gap-1.5 truncate max-w-[260px]">
                  <User className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="truncate font-semibold text-gray-800 dark:text-gray-200">
                    {orden.cliente || "Cliente Mostrador"}
                  </span>
                </span>
                {timings?.horaPedido && (
                  <>
                    <span className="text-gray-300 dark:text-gray-600">•</span>
                    <span className="font-mono text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400">
                      {normalizeShortClock(timings.horaPedido)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {/* Switcher Preparación por plato / Mise & Place Total (en órdenes de 2+ ítems) */}
              {showOrderTabs && (
                <div className="inline-flex items-center bg-slate-100 dark:bg-gray-800 p-1 rounded-xl border border-slate-200/80 dark:border-gray-700 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setActiveTab("platos")}
                    className={`px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 ${
                      activeTab === "platos"
                        ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs"
                        : "text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200"
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 text-[#d2414c]" />
                    <span>Por plato ({hotEntries.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("mise")}
                    className={`px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 ${
                      activeTab === "mise"
                        ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs"
                        : "text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200"
                    }`}
                  >
                    <ListChecks className="w-3.5 h-3.5 text-[#d2414c]" />
                    <span>Mise &amp; Place ({miseSummary.ingredients.length})</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => imprimirComanda(orden)}
                className="min-h-[40px] px-4 py-2 text-gray-700 dark:text-gray-200 hover:text-[#bf3742] hover:bg-[#fff7f7] dark:hover:bg-rose-950/40 bg-white dark:bg-gray-800 rounded-xl transition cursor-pointer border border-gray-200 dark:border-gray-700 inline-flex items-center gap-2 text-sm font-semibold active:scale-[0.98]"
                title="Imprimir comanda térmica"
              >
                <Printer className="w-4 h-4 text-[#d2414c] dark:text-rose-300 shrink-0" />
                <span>Imprimir</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* ── CRONOLOGÍA DE ESTADOS (STEPPER CONECTADO) + ALERTAS PRIORITARIAS SEPARADAS ── */}
        {!kitchenMode && Array.isArray(timings?.cronologiaEstados) && timings.cronologiaEstados.length > 0 && (
          <div className="px-5 sm:px-6 py-2.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/80 shrink-0 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-2 min-w-max">
              {timings.cronologiaEstados.map((st, stIdx) => (
                <React.Fragment key={st.key}>
                  <div
                    className={`inline-flex items-center gap-2 px-3 py-1 rounded-xl border text-xs font-semibold ${
                      st.current
                        ? "bg-[#fff5f5] dark:bg-rose-950/50 border-[#f5c2c6] dark:border-rose-800 text-[#bf3742] dark:text-rose-200 shadow-2xs"
                        : st.reached
                          ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                          : "bg-white dark:bg-gray-800/70 border-gray-200/80 dark:border-gray-700 text-gray-400 dark:text-gray-500"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        st.current
                          ? "bg-[#d2414c]"
                          : st.reached
                            ? "bg-emerald-500"
                            : "bg-gray-300 dark:bg-gray-600"
                      }`}
                    />
                    <span>{st.label}</span>
                    {st.reached && st.hora && (
                      <span className="font-mono text-[11px] opacity-85">
                        {normalizeShortClock(st.hora)}
                      </span>
                    )}
                  </div>
                  {stIdx < timings.cronologiaEstados.length - 1 && (
                    <ChevronRight className="w-3.5 h-3.5 text-gray-300 dark:text-gray-600 shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
        )}

        {(generalNote || excludedDishesCount > 0 || parsedNotes.direccion) && (
          <div className="px-5 sm:px-6 py-2.5 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-wrap items-center gap-2.5 shrink-0 max-h-28 overflow-y-auto custom-modal-scrollbar">
            {excludedDishesCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#d2414c] text-white text-xs sm:text-sm font-bold shadow-2xs shrink-0">
                <Ban className="w-4 h-4 shrink-0" />
                <span>
                  {excludedDishesCount} platillo{excludedDishesCount === 1 ? "" : "s"} con exclusiones SIN
                </span>
              </span>
            )}

            {generalNote && (
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-950 dark:text-amber-100 text-xs sm:text-sm font-bold break-words max-w-full">
                <FileText className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                <span>{generalNote}</span>
              </div>
            )}

            {parsedNotes.direccion && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#faf8f8] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs sm:text-sm font-medium max-w-full">
                <MapPin className="w-4 h-4 text-[#d2414c] dark:text-rose-300 shrink-0" />
                <span className="truncate max-w-[420px]" title={parsedNotes.direccion}>
                  {parsedNotes.direccion}
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── CUERPO PRINCIPAL ── */}
        {activeTab === "mise" && showOrderTabs ? (
          renderConsolidatedMiseTab()
        ) : isMultiHotDish ? (
          /* MODO MULTI-PLATILLO: 2 PANELES INDEPENDIENTES SIN SCROLL ANIDADO (Soporta 20+ platos fluidamente) */
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-y-auto lg:overflow-hidden bg-[#faf8f8] dark:bg-gray-950/60">
            {/* Carril Izquierdo con filtros rápidos, búsqueda y bebidas fijadas */}
            <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col lg:min-h-0 lg:h-full">
              <div className="p-3 border-b border-gray-100 dark:border-gray-800 space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#d2414c]" />
                    <span>Platillos ({hotEntries.length})</span>
                  </h4>
                  <span className="px-2 py-0.5 rounded-full bg-[#fff7f7] dark:bg-rose-950/50 border border-[#fbdce0] dark:border-rose-800/60 text-[#bf3742] dark:text-rose-200 text-[10.5px] font-bold tabular-nums">
                    {hotTotalUnits} und
                  </span>
                </div>

                {/* Filtros rápidos de triage para pedidos grandes */}
                <div className="flex items-center gap-1 flex-wrap text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setRailFilter("todos")}
                    className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                      railFilter === "todos"
                        ? "bg-[#d2414c] text-white"
                        : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-gray-700"
                    }`}
                  >
                    Todos ({hotEntries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRailFilter("pendientes")}
                    className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                      railFilter === "pendientes"
                        ? "bg-[#d2414c] text-white"
                        : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-gray-700"
                    }`}
                  >
                    Pendientes ({pendingHotCount})
                  </button>
                  {alertDishesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setRailFilter("alertas")}
                      className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                        railFilter === "alertas"
                          ? "bg-amber-500 text-white"
                          : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 hover:bg-amber-100"
                      }`}
                    >
                      Con ajustes ({alertDishesCount})
                    </button>
                  )}
                </div>

                {/* Buscador instantáneo dentro de la comanda cuando hay 6+ platillos */}
                {hotEntries.length >= 6 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={railSearch}
                      onChange={(e) => setRailSearch(e.target.value)}
                      placeholder="Filtrar plato, SIN..., adición..."
                      className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-slate-100 dark:bg-gray-800 border border-transparent focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-900 text-xs font-semibold text-slate-800 dark:text-gray-100 placeholder-slate-400 outline-hidden transition"
                    />
                    {railSearch && (
                      <button
                        type="button"
                        onClick={() => setRailSearch("")}
                        aria-label="Limpiar filtro"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Lista con scroll propio e independiente */}
              <div className="p-2.5 space-y-1.5 lg:flex-1 lg:overflow-y-auto custom-modal-scrollbar">
                {filteredHotEntries.length === 0 ? (
                  <div className="py-8 text-center space-y-1.5">
                    <p className="text-xs font-semibold text-gray-400">
                      Sin platillos que coincidan con el filtro
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setRailFilter("todos");
                        setRailSearch("");
                      }}
                      className="text-[11px] font-bold text-[#d2414c] hover:underline cursor-pointer"
                    >
                      Ver todos ({hotEntries.length})
                    </button>
                  </div>
                ) : (
                  filteredHotEntries.map((entry) => {
                    const { prod, idx, baseName, variantLabel, removed, itemAdds, itemObs, variantChanges } =
                      entry;
                    const qty = Math.max(1, Number(prod.cantidad) || 1);
                    const isSelected = activeEntry?.idx === idx;
                    const isDone = Boolean(effectiveCheckedMap[idx]);

                    return (
                      <div
                        key={idx}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedHotIdx(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedHotIdx(idx);
                          }
                        }}
                        className={`rounded-xl border p-2.5 transition cursor-pointer select-none space-y-1.5 ${
                          isSelected
                            ? "bg-[#fff7f7] dark:bg-rose-950/40 border-[#d2414c] dark:border-rose-600 shadow-2xs"
                            : isDone
                              ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70 opacity-80"
                              : "bg-[#faf8f8] dark:bg-gray-800/60 border-gray-200/80 dark:border-gray-700/80 hover:border-[#fbdce0]"
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={(e) => togglePreparado(idx, e)}
                            aria-label={isDone ? `Desmarcar ${baseName}` : `Marcar ${baseName} como armado`}
                            aria-pressed={isDone}
                            className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition border cursor-pointer ${
                              isDone
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "bg-white dark:bg-gray-900 border-slate-300 dark:border-gray-600 text-transparent hover:border-emerald-500"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </button>

                          <span
                            className={`min-w-[28px] h-6 px-1 rounded-md inline-flex items-center justify-center text-xs font-black tabular-nums shrink-0 ${
                              isDone
                                ? "bg-emerald-200 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200"
                                : "bg-[#d2414c] text-white"
                            }`}
                          >
                            {qty}×
                          </span>

                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-xs font-extrabold leading-snug line-clamp-2 ${
                                isDone
                                  ? "line-through text-gray-400 dark:text-gray-500"
                                  : isSelected
                                    ? "text-[#bf3742] dark:text-rose-200"
                                    : "text-gray-900 dark:text-white"
                              }`}
                            >
                              {baseName}
                            </p>
                            {variantLabel && (
                              <span className="text-[10.5px] font-semibold text-gray-500 dark:text-gray-400 block truncate">
                                {variantLabel}
                              </span>
                            )}
                          </div>

                          <ChevronRight
                            className={`w-4 h-4 shrink-0 mt-0.5 transition ${
                              isSelected ? "text-[#d2414c]" : "text-gray-300 dark:text-gray-600"
                            }`}
                          />
                        </div>

                        {/* Micro-indicadores compactos (1 línea limpia aunque el plato tenga muchas personalizaciones) */}
                        {(removed.length > 0 || itemAdds.length > 0 || itemObs || variantChanges.length > 0) && (
                          <div className="flex flex-wrap gap-1 pl-8">
                            {removed.length === 1 ? (
                              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-black uppercase">
                                SIN {removed[0]}
                              </span>
                            ) : removed.length > 1 ? (
                              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-black uppercase">
                                SIN ({removed.length})
                              </span>
                            ) : null}
                            {itemAdds.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold">
                                +{itemAdds.length} adic.
                              </span>
                            )}
                            {variantChanges.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#fff7f7] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 text-[10px] font-bold">
                                Variante
                              </span>
                            )}
                            {itemObs && (
                              <span
                                className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[10px] font-bold truncate max-w-[125px]"
                                title={itemObs}
                              >
                                Nota
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Bebidas siempre visibles al pie del carril izquierdo (sin tener que bajar 20 platos) */}
              {drinkEntries.length > 0 && (
                <div className="p-2.5 border-t border-gray-100 dark:border-gray-800 bg-[#faf8f8]/80 dark:bg-gray-950/40 shrink-0 max-h-44 overflow-y-auto custom-modal-scrollbar">
                  {renderDrinksSection(true)}
                </div>
              )}
            </aside>

            {/* Panel Derecho con scroll propio e independiente */}
            <div className="lg:col-span-8 xl:col-span-9 p-3.5 sm:p-4 lg:h-full lg:overflow-y-auto custom-modal-scrollbar space-y-3.5 min-w-0">
              {renderActiveDishWorkspace()}

              {/* Checklist Admin si ya existe */}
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
          </div>
        ) : (
          /* MODO 1 SOLO PLATILLO O SOLO BEBIDAS (100% ancho limpio y directo) */
          <div className="p-3.5 sm:p-4 space-y-3.5 overflow-y-auto flex-1 custom-modal-scrollbar bg-[#faf8f8] dark:bg-gray-950/60">
            {isSingleHotDish && renderActiveDishWorkspace()}
            {renderDrinksSection(false)}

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
        )}

        {/* ── FOOTER ERGONÓMICO TÁCTIL ── */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-900 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="text-sm font-semibold text-slate-600 dark:text-gray-300 tabular-nums">
              <strong className="text-slate-900 dark:text-white">
                {listosCount}/{productos.length}
              </strong>{" "}
              armados · <strong className="text-slate-900 dark:text-white">{totalUnidades}</strong> unidad
              {totalUnidades === 1 ? "" : "es"}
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
                className="min-h-[44px] px-5 bg-[#d2414c] hover:bg-[#bf3742] active:scale-[0.98] text-white font-black rounded-xl text-sm transition cursor-pointer inline-flex items-center gap-2 shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Iniciar Preparación</span>
              </button>
            )}

            {onCambiarEstado && isPreparando && (
              <button
                type="button"
                onClick={() => onCambiarEstado(orderId, "Listo")}
                className="min-h-[44px] px-5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-black rounded-xl text-sm transition cursor-pointer inline-flex items-center gap-2 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                <span>Marcar Listo</span>
              </button>
            )}

            {onDespachar && isListo && (
              <button
                type="button"
                onClick={() => onDespachar(orderId)}
                className="min-h-[44px] px-5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-black rounded-xl text-sm transition cursor-pointer inline-flex items-center gap-2 shadow-sm"
              >
                <CheckCheck className="w-4 h-4" />
                <span>{channel?.isDelivery ? "Despachar Domicilio" : "Marcar Entregado"}</span>
              </button>
            )}

            {onOpenChecklist && (isPreparando || isListo) && (
              <button
                type="button"
                onClick={() => onOpenChecklist(orden)}
                className="min-h-[44px] px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs sm:text-sm transition cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>{isPreparando ? "Verificar Checklist y Pasar a Listo" : "Editar Checklist"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-800 dark:text-gray-200 font-black rounded-xl text-sm transition cursor-pointer"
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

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
  ChevronRight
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
  resolveOrderChannelInfo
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

  // Separar platos de cocina caliente de bebidas para empaque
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

  // Estado del platillo activo (1 solo clic muestra comanda + gramajes + receta paso a paso)
  const [selectedHotIdx, setSelectedHotIdx] = useState(null);
  const [localPreparados, setLocalPreparados] = useState({});
  const [scaleByQty, setScaleByQty] = useState(false);
  const [checkedStepsByDish, setCheckedStepsByDish] = useState({});
  const [hydratedRecetas, setHydratedRecetas] = useState({});
  const [loadingRecetaKey, setLoadingRecetaKey] = useState(null);
  const fetchedKeysRef = useRef(new Set());

  const orderId = orden?.id || orden?.idVenta;
  const orderIdentity = `${orderId || ""}-${productos.length}`;

  // Sincronizar platillo inicial al abrir o cambiar de comanda
  useEffect(() => {
    if (!isOpen || !orden) return;
    const requestedHot =
      initialSelectedIdx !== null && initialSelectedIdx !== undefined
        ? hotEntries.find((e) => e.idx === initialSelectedIdx)
        : null;
    setSelectedHotIdx(requestedHot ? requestedHot.idx : (hotEntries[0]?.idx ?? null));
    setLocalPreparados({});
    setScaleByQty(false);
    setCheckedStepsByDish({});
  }, [isOpen, orderIdentity, initialSelectedIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset de escala por cantidad al cambiar de platillo dentro de la misma comanda
  useEffect(() => {
    setScaleByQty(false);
  }, [selectedHotIdx]);

  // Cerrar con Escape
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

  if (!isOpen || !orden) return null;

  const orderCode = orden.codigo || `OP-${String(orderId || 0).padStart(4, "0")}`;
  const isPendiente =
    orden.estado === "En Cola" || orden.estado === "Pendiente" || orden.estadoEntrega === "PENDIENTE";
  const isPreparando =
    orden.estado === "En Preparación" || orden.estadoEntrega === "PREPARANDO";
  const isListo = orden.estado === "Listo" || orden.estadoEntrega === "LISTO";

  const isExternalChecklist = Boolean(checkedItemsMap && onToggleItemCheck);
  const effectiveCheckedMap = isExternalChecklist ? checkedItemsMap : localPreparados;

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
  const modalMaxWidthClass =
    hotEntries.length === 0
      ? "max-w-3xl w-[94vw]"
      : isSingleHotDish
        ? "max-w-[1260px] w-[96vw]"
        : "max-w-[1440px] w-[97vw]";

  // Datos consolidados del platillo actualmente visible (gramajes + pasos + estándar + personalizaciones)
  const renderActiveDishWorkspace = () => {
    if (!activeEntry || !activeProd) return null;

    const { prod, idx, removed } = activeEntry;
    const qty = Math.max(1, Number(prod.cantidad) || 1);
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
    const variantChanges = Array.isArray(prod.varianteCambios) ? prod.varianteCambios : [];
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

    const hasDishAlerts = Boolean(
      removed.length > 0 || itemAdds.length > 0 || itemObs || variantChanges.length > 0
    );

    const useTwoColIngredients = isSingleHotDish
      ? ingredientesList.length >= 7
      : ingredientesList.length >= 8;
    const useTwoColSteps = isSingleHotDish ? pasosList.length >= 6 : pasosList.length >= 7;

    return (
      <div className="space-y-3.5 min-w-0">
        {/* Cabecera compacta del platillo activo + botón directo Marcar armado + alertas críticas */}
        <div
          className={`rounded-2xl border p-3.5 sm:px-4 transition-colors shadow-2xs space-y-2.5 ${
            isDone
              ? "bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800"
              : removed.length > 0
                ? "bg-white dark:bg-gray-900 border-[#e5636b] dark:border-rose-700"
                : "bg-white dark:bg-gray-900 border-gray-200/85 dark:border-gray-800"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={(e) => togglePreparado(idx, e)}
                aria-pressed={isDone}
                title={isDone ? "Desmarcar como armado" : "Marcar este plato como armado"}
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition border cursor-pointer ${
                  isDone
                    ? "bg-emerald-600 border-emerald-600 text-white shadow-2xs"
                    : "bg-slate-50 dark:bg-gray-800 border-slate-300 dark:border-gray-600 text-transparent hover:border-emerald-500"
                }`}
              >
                <Check className="w-4.5 h-4.5 stroke-[3]" />
              </button>

              <span
                className={`min-w-[38px] h-8 px-2 rounded-xl inline-flex items-center justify-center text-sm font-black tabular-nums shrink-0 ${
                  isDone
                    ? "bg-emerald-200 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200"
                    : "bg-[#d2414c] text-white shadow-2xs"
                }`}
              >
                {qty}×
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4
                    className={`text-sm sm:text-base font-black leading-tight ${
                      isDone
                        ? "line-through text-slate-400 dark:text-gray-500"
                        : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {baseName}
                  </h4>

                  {variantLabel && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60">
                      <Layers className="w-3 h-3 shrink-0" />
                      <span>{variantLabel}</span>
                    </span>
                  )}

                  {isPromo2x1 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-black bg-[#bf3742] text-white uppercase">
                      <Tag className="w-3 h-3 shrink-0" />
                      <span>2×1 · Preparar {qty}</span>
                    </span>
                  )}

                  {prod.esVarianteDeEvento && !isPromo2x1 && <EventoTag size="xs" />}
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[11.5px] font-semibold text-gray-500 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1 text-[#bf3742] dark:text-rose-300">
                    <Clock className="w-3 h-3" />
                    {tiempoPrep}
                  </span>
                  <span className="text-gray-300 dark:text-gray-600">·</span>
                  <span>{rendimiento}</span>
                  <span className="text-gray-300 dark:text-gray-600">·</span>
                  <span>
                    {ingredientesList.length} ingrediente{ingredientesList.length === 1 ? "" : "s"}
                  </span>
                  <span className="text-gray-300 dark:text-gray-600">·</span>
                  <span>
                    {pasosList.length} paso{pasosList.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => togglePreparado(idx, e)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 shrink-0 ${
                isDone
                  ? "bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-[#faf8f8] dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
              <span>{isDone ? "Armado" : "Marcar armado"}</span>
            </button>
          </div>

          {/* Alertas de personalización del platillo (exclusiones SIN, adiciones, variante, nota de cocción) */}
          {hasDishAlerts && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100 dark:border-gray-800">
              {removed.map((rem, rIdx) => (
                <span
                  key={`rem-${rIdx}`}
                  className="px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-black uppercase tracking-tight inline-flex items-center gap-1 shadow-2xs"
                >
                  <Ban className="w-3 h-3 shrink-0 stroke-[2.5]" />
                  <span>SIN {rem}</span>
                </span>
              ))}

              {itemAdds.map((ad, aIdx) => (
                <span
                  key={`add-${aIdx}`}
                  className="px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-[11px] font-extrabold inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3 shrink-0 stroke-[3]" />
                  <span>
                    {ad.qty > 1 ? `${ad.qty}× ` : ""}
                    {ad.name}
                  </span>
                </span>
              ))}

              {variantChanges.map((c, cIdx) => (
                <span
                  key={`var-${cIdx}`}
                  className="px-2.5 py-0.5 rounded-md bg-[#fff7f7] dark:bg-rose-950/40 border border-[#fbdce0] dark:border-rose-800/60 text-[#bf3742] dark:text-rose-200 text-[11px] font-semibold"
                >
                  {formatInlineKitchenUnits(c.texto || c.insumoNombre)}
                </span>
              ))}

              {itemObs && (
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs font-black inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                  <span>{itemObs}</span>
                </span>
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
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
            {/* COLUMNA IZQUIERDA: GRAMAJES + ESTÁNDAR DE COCCIÓN */}
            <div className="xl:col-span-5 flex flex-col gap-3 min-w-0">
              <section className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-3.5 sm:p-4 shadow-2xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
                  <h5 className="text-xs font-black text-slate-700 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-[#d2414c]" />
                    <span>Ingredientes y Gramajes</span>
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 tabular-nums">
                      {ingredientesList.length}
                    </span>
                  </h5>

                  {qty > 1 && (
                    <div className="inline-flex items-center bg-slate-100 dark:bg-gray-800 p-0.5 rounded-lg border border-slate-200/80 dark:border-gray-700 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setScaleByQty(false)}
                        className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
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
                        className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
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
                    className={`grid gap-1.5 ${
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
                          className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-xs border ${
                            isOmitted
                              ? "bg-red-50/90 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300"
                              : isExtra || qtyFmt.isVariantAdjustment
                                ? "bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                                : "bg-[#faf8f8] dark:bg-gray-800/70 border-gray-200/75 dark:border-gray-700 text-gray-800 dark:text-gray-100"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span
                              className={`font-bold leading-snug block break-words ${
                                isOmitted ? "line-through" : ""
                              }`}
                            >
                              {cleanIngName}
                            </span>
                            {isOmitted && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-red-600 dark:text-red-300 mt-0.5">
                                <Ban className="w-3 h-3" /> Omitir
                              </span>
                            )}
                            {!isOmitted && (isExtra || qtyFmt.isVariantAdjustment) && (
                              <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300 block mt-0.5">
                                Ajuste variante
                              </span>
                            )}
                            {!isOmitted && scaleByQty && qty > 1 && baseQtyFmt.display && (
                              <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 block mt-0.5 tabular-nums">
                                {baseQtyFmt.display} c/u
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-black text-[#bf3742] dark:text-rose-300 bg-white dark:bg-gray-900 px-2.5 py-1 rounded-lg text-xs border border-gray-200 dark:border-gray-700 shrink-0 tabular-nums shadow-2xs">
                            {qtyFmt.display || ing.cantidad}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic py-1">
                    No hay ingredientes desglosados en esta ficha técnica.
                  </p>
                )}
              </section>

              {cleanSpecs && (
                <section className="p-3.5 bg-blue-50/90 dark:bg-blue-950/35 border border-blue-200/90 dark:border-blue-900/60 rounded-2xl text-xs text-blue-950 dark:text-blue-200 leading-relaxed shadow-2xs">
                  <h5 className="text-[11px] font-black uppercase tracking-wider mb-1 flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                    <Flame className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Estándar de Cocción y Emplatado</span>
                  </h5>
                  <p className="font-medium">{cleanSpecs}</p>
                </section>
              )}
            </div>

            {/* COLUMNA DERECHA: PASO A PASO DE PREPARACIÓN */}
            <section className="xl:col-span-7 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-3.5 sm:p-4 shadow-2xs space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
                <h5 className="text-xs font-black text-slate-700 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                  <ChefHat className="w-4 h-4 text-[#d2414c]" />
                  <span>Paso a Paso de Preparación</span>
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 tabular-nums">
                    {pasosList.length} paso{pasosList.length === 1 ? "" : "s"}
                  </span>
                </h5>

                {completedStepsCount > 0 ? (
                  <div className="flex items-center gap-2 text-[11px]">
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
                  <span className="text-[11px] font-medium text-gray-400 hidden sm:inline">
                    Toca un paso para tachar avance
                  </span>
                )}
              </div>

              {pasosList.length > 0 ? (
                <ol
                  className={`grid gap-2 ${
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
                          className={`w-full h-full text-left flex items-start gap-2.5 p-2.5 sm:p-3 rounded-xl border transition cursor-pointer ${
                            isStepDone
                              ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/70 opacity-75"
                              : "bg-[#faf8f8] dark:bg-gray-800/65 border-gray-200/80 dark:border-gray-700/70 hover:border-[#fbdce0] dark:hover:border-gray-600"
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 mt-0.5 transition ${
                              isStepDone
                                ? "bg-emerald-600 text-white"
                                : "bg-[#d2414c] text-white shadow-2xs"
                            }`}
                          >
                            {isStepDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : sIdx + 1}
                          </span>
                          <span
                            className={`text-xs sm:text-[13.5px] font-medium leading-relaxed ${
                              isStepDone
                                ? "line-through text-gray-400 dark:text-gray-500"
                                : "text-gray-800 dark:text-gray-200"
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
                <p className="text-xs text-gray-400 italic py-1">
                  Preparar según estándar de cocina de la casa.
                </p>
              )}
            </section>
          </div>
        )}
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
        className={`relative bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl ${modalMaxWidthClass} shadow-2xl overflow-hidden border border-gray-200/80 dark:border-gray-800 flex flex-col max-h-[94dvh] animate-in fade-in zoom-in-95 duration-150`}
      >
        {/* ── HEADER EDITORIAL COMPACTO ── */}
        <div className="px-4 sm:px-5 py-3 border-b border-gray-100 dark:border-gray-800 bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {orden.prioridad ? (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums border shrink-0 ${
                      orden.prioridad === 1
                        ? "bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border-[#fbdce0] dark:border-rose-800/60"
                        : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700"
                    }`}
                  >
                    Turno #{orden.prioridad}
                  </span>
                ) : null}

                <h3 className="text-base sm:text-lg font-mono font-extrabold text-gray-900 dark:text-white tracking-tight">
                  {orderCode}
                </h3>

                {channel && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase inline-flex items-center gap-1 border bg-[#faf8f8] dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200/80 dark:border-gray-700">
                    {channel.isDelivery ? (
                      <Bike className="w-3 h-3 text-[#d2414c] dark:text-rose-300" />
                    ) : (
                      <UtensilsCrossed className="w-3 h-3 text-[#d2414c] dark:text-rose-300" />
                    )}
                    <span>{channel.badgeLabel}</span>
                  </span>
                )}

                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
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
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800 uppercase">
                    Reposición{orden.codigoDevolucionAsociada ? ` · ${orden.codigoDevolucionAsociada}` : ""}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-gray-500 dark:text-gray-400">
                <span className="font-semibold text-gray-800 dark:text-gray-200">
                  {totalUnidades} und · {productos.length} ítem{productos.length === 1 ? "" : "s"}
                </span>
                <span className="text-gray-300 dark:text-gray-600">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#bf3742] dark:text-rose-300">
                  <Clock className="w-3.5 h-3.5" />
                  Meta {timings?.tiempoPreparacion || "12 min"}
                </span>
                <span className="text-gray-300 dark:text-gray-600">·</span>
                <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                  <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span className="truncate font-medium text-gray-700 dark:text-gray-300">
                    {orden.cliente || "Cliente Mostrador"}
                  </span>
                </span>
                {timings?.horaPedido && (
                  <>
                    <span className="text-gray-300 dark:text-gray-600">·</span>
                    <span className="font-mono text-[11px] text-gray-500 dark:text-gray-400">
                      {normalizeShortClock(timings.horaPedido)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => imprimirComanda(orden)}
                className="min-h-[38px] px-3.5 py-1.5 text-gray-700 dark:text-gray-200 hover:text-[#bf3742] hover:bg-[#fff7f7] dark:hover:bg-rose-950/40 bg-white dark:bg-gray-800 rounded-xl transition cursor-pointer border border-gray-200 dark:border-gray-700 inline-flex items-center gap-1.5 text-xs font-semibold active:scale-[0.98]"
                title="Imprimir comanda térmica"
              >
                <Printer className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300 shrink-0" />
                <span>Imprimir</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* ── FRANJA PRIORITARIA DE ALERTAS GLOBALES Y CRONOLOGÍA ADMIN ── */}
        {(generalNote ||
          excludedDishesCount > 0 ||
          parsedNotes.direccion ||
          (!kitchenMode && Array.isArray(timings?.cronologiaEstados) && timings.cronologiaEstados.length > 0)) && (
          <div className="px-4 sm:px-5 py-2 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-wrap items-center gap-2 shrink-0">
            {excludedDishesCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#d2414c] text-white text-xs font-semibold shadow-2xs">
                <Ban className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {excludedDishesCount} platillo{excludedDishesCount === 1 ? "" : "s"} con ingredientes omitidos
                </span>
              </span>
            )}

            {generalNote && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-950 dark:text-amber-100 text-xs font-bold">
                <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                <span>{generalNote}</span>
              </div>
            )}

            {parsedNotes.direccion && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#faf8f8] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs font-medium">
                <MapPin className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300 shrink-0" />
                <span className="truncate max-w-[340px]">{parsedNotes.direccion}</span>
              </div>
            )}

            {!kitchenMode && Array.isArray(timings?.cronologiaEstados) && timings.cronologiaEstados.length > 0 && (
              <div className="ml-auto hidden lg:flex items-center gap-1.5 text-[11px] font-mono">
                {timings.cronologiaEstados.map((st) => (
                  <span
                    key={st.key}
                    className={`px-2 py-0.5 rounded-lg border font-semibold ${
                      st.current
                        ? "bg-[#fff7f7] dark:bg-rose-950/40 border-[#fbdce0] dark:border-rose-800 text-[#bf3742] dark:text-rose-200"
                        : st.reached
                          ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                          : "bg-[#faf8f8] dark:bg-gray-800 border-gray-200/80 dark:border-gray-700 text-gray-400"
                    }`}
                  >
                    {st.label}: {st.reached && st.hora ? normalizeShortClock(st.hora) : "—"}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── CUERPO TODO-EN-UNO PANORÁMICO (COMANDA + GRAMAJES + RECETA PASO A PASO EN 1 CLIC) ── */}
        <div className="p-3.5 sm:p-4 space-y-3.5 overflow-y-auto flex-1 custom-modal-scrollbar bg-[#faf8f8] dark:bg-gray-950/60">
          {isSingleHotDish && renderActiveDishWorkspace()}

          {isMultiHotDish && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
              {/* Carril Izquierdo: Todos los platillos de la comanda (1 toque para ver su receta + gramajes) */}
              <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-3 shadow-2xs space-y-2.5 lg:sticky lg:top-0">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#d2414c]" />
                    <span>Platillos ({hotEntries.length})</span>
                  </h4>
                  <span className="px-2 py-0.5 rounded-full bg-[#fff7f7] dark:bg-rose-950/50 border border-[#fbdce0] dark:border-rose-800/60 text-[#bf3742] dark:text-rose-200 text-[10.5px] font-bold tabular-nums">
                    {hotTotalUnits} und
                  </span>
                </div>

                <div className="space-y-1.5 max-h-[52dvh] overflow-y-auto custom-modal-scrollbar pr-0.5">
                  {hotEntries.map(({ prod, idx, removed }) => {
                    const qty = Math.max(1, Number(prod.cantidad) || 1);
                    const { baseName, variantLabel } = parseKdsProductName(prod);
                    const itemAdds = normalizeKitchenAdditions(prod.adiciones);
                    const rawObs = prod.observaciones || prod.observacion || prod.especificaciones || prod.nota || "";
                    const itemObs = cleanKitchenItemNote(rawObs, {
                      productName: baseName,
                      removedIngredients: removed
                    });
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
                              className={`text-xs font-extrabold leading-snug ${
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

                        {(removed.length > 0 || itemAdds.length > 0 || itemObs) && (
                          <div className="flex flex-wrap gap-1 pl-8">
                            {removed.map((r, rIdx) => (
                              <span
                                key={`lr-${rIdx}`}
                                className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-black uppercase"
                              >
                                SIN {r}
                              </span>
                            ))}
                            {itemAdds.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold">
                                +{itemAdds.length} adic.
                              </span>
                            )}
                            {itemObs && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[10px] font-bold truncate max-w-[140px]">
                                {itemObs}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </aside>

              {/* Panel Derecho: Receta + Gramajes + Paso a Paso del platillo activo */}
              <div className="lg:col-span-8 xl:col-span-9 min-w-0">
                {renderActiveDishWorkspace()}
              </div>
            </div>
          )}

          {/* ZONA DE BEBIDAS PARA EMPAQUE / SERVICIO */}
          {drinkEntries.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/85 dark:border-gray-800 p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 flex items-center gap-2">
                  <CupSoda className="w-4 h-4 text-[#d2414c] dark:text-rose-300" />
                  <span>Bebidas para Empaque / Servicio</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#fff7f7] dark:bg-rose-950/50 border border-[#fbdce0] dark:border-rose-800/60 text-[#bf3742] dark:text-rose-200 text-[10.5px] font-semibold tabular-nums">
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
                  const isDone = Boolean(effectiveCheckedMap[idx]);

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => togglePreparado(idx, e)}
                      className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-left transition cursor-pointer active:scale-[0.98] inline-flex items-center gap-2.5 ${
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
                      <div className="min-w-0">
                        <span
                          className={`text-xs sm:text-sm font-bold block leading-tight ${
                            isDone ? "line-through text-gray-400" : "text-gray-900 dark:text-white"
                          }`}
                        >
                          {baseName}
                          {variantLabel && (
                            <span className="ml-1.5 text-[11px] font-semibold text-[#bf3742] dark:text-rose-300">
                              ({variantLabel})
                            </span>
                          )}
                        </span>
                        {drinkNote && (
                          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 block leading-tight mt-0.5">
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

        {/* ── FOOTER ERGONÓMICO TÁCTIL ── */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-900 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="text-xs font-bold text-slate-600 dark:text-gray-300 tabular-nums">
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

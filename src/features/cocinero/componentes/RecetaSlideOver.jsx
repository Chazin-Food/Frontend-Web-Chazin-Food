import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  X,
  BookOpen,
  ChefHat,
  Layers,
  Clock,
  RefreshCw,
  Search,
  Sparkles,
  ExternalLink,
  Ban,
  Flame,
  Scale,
  Plus,
  FileText,
  UtensilsCrossed,
  Check,
  ArrowLeft,
  Tag
} from "lucide-react";
import { productosService } from "@/features/ventas/servicios/productosService";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import {
  parseKdsProductName,
  formatKitchenIngredientQty,
  scaleKitchenIngredientQty,
  formatInlineKitchenUnits,
  dedupeSpecifications,
  isKitchenDrinkItem,
  extractRemovedIngredients,
  normalizeKitchenAdditions,
  cleanKitchenItemNote
} from "../utils/kdsUtils";

/**
 * Modal panorámico unificado de Receta + Gramajes para Cocina (KDS).
 * Reúne en una sola vista amplia (sin scroll innecesario):
 * - Ingredientes y gramajes (con opción de escalar al total de porciones de la comanda)
 * - Estándar de cocción y emplatado
 * - Paso a paso de preparación interactivo
 * - Modificaciones críticas de la comanda (SIN..., adiciones, variante, nota de cocina)
 * - Modo Recetario en vista dividida (lista a la izquierda, receta + gramajes a la derecha)
 */
export function RecetaSlideOver({
  isOpen,
  mode = "recipe", // "recipe" | "catalog"
  pedido = null,
  producto = null,
  recetaData = null,
  loadingReceta = false,
  onSelectCatalogProduct,
  onBackToCatalog,
  onClose
}) {
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [includeDrinks, setIncludeDrinks] = useState(false);
  const [scaleByOrderQty, setScaleByOrderQty] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState({});
  const [mobileShowRecipeInCatalog, setMobileShowRecipeInCatalog] = useState(false);

  const productIdentityKey = useMemo(() => {
    if (!producto) return "";
    return `${producto.idProducto || producto.id || ""}-${producto.idVariante || ""}-${producto.nombre || ""}-${pedido?.id || pedido?.idVenta || ""}`;
  }, [producto, pedido]);

  useEffect(() => {
    setCheckedSteps({});
    setScaleByOrderQty(false);
  }, [productIdentityKey]);

  useEffect(() => {
    if (!isOpen) {
      setMobileShowRecipeInCatalog(false);
      return;
    }
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || mode !== "catalog" || catalogProducts.length > 0) return;
    let cancelled = false;
    setLoadingCatalog(true);
    productosService
      .getProductos()
      .then((res) => {
        if (cancelled) return;
        const arr = Array.isArray(res) ? res : res?.data || [];
        setCatalogProducts(
          arr.filter(
            (p) =>
              p &&
              (p.estado === 1 || p.estado === true || p.estado === "Activo" || p.estado === undefined)
          )
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, catalogProducts.length]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalogProducts
      .filter((p) => (includeDrinks ? true : !isKitchenDrinkItem(p)))
      .filter((p) => {
        if (!q) return true;
        const text = `${p.nombre || ""} ${p.categoria || p.categoriaNombre || ""}`.toLowerCase();
        return text.includes(q);
      });
  }, [catalogProducts, catalogSearch, includeDrinks]);

  // En modo recetario en escritorio, preseleccionar el primer platillo si aún no hay uno cargado
  useEffect(() => {
    if (!isOpen || mode !== "catalog" || producto || loadingCatalog || filteredCatalog.length === 0) {
      return;
    }
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      onSelectCatalogProduct?.(filteredCatalog[0], { keepCatalog: true });
    }
  }, [isOpen, mode, producto, loadingCatalog, filteredCatalog, onSelectCatalogProduct]);

  if (!isOpen) return null;

  const isCatalogView = mode === "catalog";
  const parsedTitle = producto ? parseKdsProductName(producto) : { baseName: "", variantLabel: "" };
  const cleanSpecs = dedupeSpecifications(recetaData?.especificaciones);

  const orderQty = pedido ? Math.max(1, Number(producto?.cantidad) || 1) : 1;
  const orderCode = pedido
    ? pedido.codigo || `VEN-${String(pedido.id || pedido.idVenta || 0).padStart(4, "0")}`
    : "";

  const removedIngredients = pedido && producto ? extractRemovedIngredients(producto) : [];
  const itemAdditions = pedido && producto ? normalizeKitchenAdditions(producto.adiciones) : [];
  const rawItemObs =
    pedido && producto
      ? producto.observaciones || producto.observacion || producto.especificaciones || producto.nota || ""
      : "";
  const itemNote = pedido && producto
    ? cleanKitchenItemNote(rawItemObs, {
        productName: parsedTitle.baseName,
        removedIngredients
      })
    : "";
  const variantChanges = Array.isArray(producto?.varianteCambios) ? producto.varianteCambios : [];
  const isPromo2x1 = Boolean(
    producto?.isPromo2x1 ||
      /2\s*[x×]\s*1/i.test(String(producto?.nombre || "")) ||
      /2\s*[x×]\s*1/i.test(String(rawItemObs || ""))
  );

  const ingredientesList = Array.isArray(recetaData?.ingredientes) ? recetaData.ingredientes : [];
  const pasosList = Array.isArray(recetaData?.pasos) ? recetaData.pasos : [];
  const completedStepsCount = Object.values(checkedSteps).filter(Boolean).length;

  const hasOrderAlerts = Boolean(
    removedIngredients.length > 0 ||
      itemAdditions.length > 0 ||
      itemNote ||
      variantChanges.length > 0
  );

  const toggleStep = (stepIdx) => {
    setCheckedSteps((prev) => ({ ...prev, [stepIdx]: !prev[stepIdx] }));
  };

  const handleSelectFromCatalog = (prod) => {
    onSelectCatalogProduct?.(prod, { keepCatalog: true });
    setMobileShowRecipeInCatalog(true);
  };

  const renderUnifiedRecipeContent = (inSplitView = false) => {
    if (!producto) {
      return (
        <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center p-8">
          <div className="w-14 h-14 rounded-2xl bg-[#fff7f7] dark:bg-rose-950/40 border border-[#fbdce0] dark:border-rose-900/50 text-[#d2414c] dark:text-rose-300 flex items-center justify-center mb-3">
            <BookOpen className="w-7 h-7" />
          </div>
          <h4 className="text-base font-black text-slate-900 dark:text-white">
            Selecciona un platillo del recetario
          </h4>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-gray-400 mt-1 max-w-sm">
            Visualiza en una sola pantalla todos los ingredientes con gramajes, el estándar de cocción y el paso a paso de preparación.
          </p>
        </div>
      );
    }

    if (loadingReceta) {
      return (
        <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center p-8">
          <RefreshCw className="w-7 h-7 text-[#d2414c] animate-spin mb-3" />
          <p className="text-sm text-slate-600 dark:text-gray-300 font-bold">
            Cargando ficha técnica y gramajes...
          </p>
        </div>
      );
    }

    const useTwoColIngredients = inSplitView
      ? ingredientesList.length >= 9
      : ingredientesList.length >= 7;
    const useTwoColSteps = inSplitView ? pasosList.length >= 8 : pasosList.length >= 6;

    return (
      <div className="space-y-3.5">
        {/* Cabecera interna del platillo cuando estamos dentro de la vista dividida del Recetario */}
        {inSplitView && (
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setMobileShowRecipeInCatalog(false)}
                  className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 text-xs font-bold cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Lista</span>
                </button>
                <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight truncate">
                  {parsedTitle.baseName}
                </h4>
                {parsedTitle.variantLabel && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60">
                    {parsedTitle.variantLabel}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs font-semibold text-slate-500 dark:text-gray-400">
                <span className="inline-flex items-center gap-1 text-[#bf3742] dark:text-rose-300">
                  <Clock className="w-3.5 h-3.5" />
                  {recetaData?.tiempoPreparacion || "12 min"}
                </span>
                <span className="text-slate-300 dark:text-gray-700">·</span>
                <span className="inline-flex items-center gap-1">
                  <UtensilsCrossed className="w-3.5 h-3.5 text-slate-400" />
                  {recetaData?.rendimiento || "1 porción"}
                </span>
                <span className="text-slate-300 dark:text-gray-700">·</span>
                <span>{ingredientesList.length} ingredientes</span>
                <span className="text-slate-300 dark:text-gray-700">·</span>
                <span>{pasosList.length} pasos</span>
              </div>
            </div>
          </div>
        )}

        {/* Alertas de personalización del pedido (cuando se abre desde una comanda) */}
        {hasOrderAlerts && (
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-[#fbdce0] dark:border-rose-900/60 px-4 py-3 flex flex-wrap items-center gap-2 shadow-2xs">
            {removedIngredients.map((rem, rIdx) => (
              <span
                key={`rem-${rIdx}`}
                className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-black uppercase tracking-tight inline-flex items-center gap-1 shadow-2xs"
              >
                <Ban className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                <span>SIN {rem}</span>
              </span>
            ))}

            {itemAdditions.map((ad, aIdx) => (
              <span
                key={`add-${aIdx}`}
                className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-xs font-extrabold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 shrink-0 stroke-[3]" />
                <span>
                  {ad.qty > 1 ? `${ad.qty}× ` : ""}
                  {ad.name}
                </span>
              </span>
            ))}

            {variantChanges.map((c, cIdx) => (
              <span
                key={`var-${cIdx}`}
                className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200 text-xs font-bold inline-flex items-center gap-1"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>{formatInlineKitchenUnits(c.texto || c.insumoNombre)}</span>
              </span>
            ))}

            {itemNote && (
              <span className="px-3 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs font-black inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                <span>{itemNote}</span>
              </span>
            )}
          </div>
        )}

        {/* GRID PANORÁMICO DE 2 COLUMNAS: Izquierda = Ingredientes + Gramajes + Estándar | Derecha = Paso a Paso */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* COLUMNA IZQUIERDA: GRAMAJES + ESTÁNDAR DE COCCIÓN */}
          <div className="lg:col-span-5 flex flex-col gap-3.5 min-w-0">
            <section className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-4 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
                <h4 className="text-xs font-black text-slate-700 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-[#d2414c]" />
                  <span>Ingredientes y Gramajes</span>
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 tabular-nums">
                    {ingredientesList.length}
                  </span>
                </h4>

                {/* Selector 1 porción vs Total comanda cuando se piden 2+ unidades */}
                {orderQty > 1 && (
                  <div className="inline-flex items-center bg-slate-100 dark:bg-gray-800 p-0.5 rounded-lg border border-slate-200/80 dark:border-gray-700 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setScaleByOrderQty(false)}
                      className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                        !scaleByOrderQty
                          ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs"
                          : "text-slate-500 dark:text-gray-400 hover:text-slate-800"
                      }`}
                    >
                      1 porción
                    </button>
                    <button
                      type="button"
                      onClick={() => setScaleByOrderQty(true)}
                      className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                        scaleByOrderQty
                          ? "bg-[#d2414c] text-white shadow-2xs"
                          : "text-slate-500 dark:text-gray-400 hover:text-slate-800"
                      }`}
                    >
                      Total ({orderQty}×)
                    </button>
                  </div>
                )}
              </div>

              {ingredientesList.length > 0 ? (
                <div
                  className={`grid gap-2 ${
                    useTwoColIngredients
                      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
                      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-1"
                  }`}
                >
                  {ingredientesList.map((ing, i) => {
                    const isExtra =
                      ing.tipo === "AGREGADO_VARIANTE" ||
                      ing.tipo === "REEMPLAZO_VARIANTE" ||
                      ing.tipo === "MODIFICADO_VARIANTE";
                    const isOmitted = ing.tipo === "REMOVIDO_CLIENTE" || ing.omitido;
                    const cleanIngName = String(ing.nombre || "")
                      .replace(/\s*\(OMITIR.*\)\s*$/i, "")
                      .trim();
                    const baseQtyInfo = formatKitchenIngredientQty(ing.cantidad);
                    const qtyInfo =
                      scaleByOrderQty && orderQty > 1
                        ? scaleKitchenIngredientQty(ing.cantidad, orderQty)
                        : baseQtyInfo;

                    return (
                      <div
                        key={i}
                        className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2.5 transition ${
                          isOmitted
                            ? "bg-red-50/90 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800"
                            : isExtra || qtyInfo.isVariantAdjustment
                              ? "bg-emerald-50/90 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800"
                              : "bg-[#faf8f8] dark:bg-gray-800/70 text-slate-800 dark:text-gray-100 border-gray-200/80 dark:border-gray-700/70"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span
                            className={`text-xs sm:text-[13px] font-bold block leading-snug break-words ${
                              isOmitted ? "line-through" : ""
                            }`}
                          >
                            {cleanIngName}
                          </span>
                          {isOmitted && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-red-600 dark:text-red-300 mt-0.5">
                              <Ban className="w-3 h-3" /> Omitir por cliente
                            </span>
                          )}
                          {!isOmitted && (isExtra || qtyInfo.isVariantAdjustment) && (
                            <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300 block mt-0.5">
                              Ajuste de variante
                            </span>
                          )}
                          {!isOmitted && scaleByOrderQty && orderQty > 1 && baseQtyInfo.display && (
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-gray-400 block mt-0.5 tabular-nums">
                              {baseQtyInfo.display} c/u
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-black text-[#bf3742] dark:text-rose-300 bg-white dark:bg-gray-900 px-2.5 py-1 rounded-lg text-xs border border-gray-200 dark:border-gray-700 shrink-0 tabular-nums shadow-2xs">
                          {qtyInfo.display || ing.cantidad}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic py-2">
                  No hay ingredientes desglosados en esta ficha técnica.
                </p>
              )}
            </section>

            {/* Estándar de cocción y emplatado (siempre visible sin tener que bajar) */}
            {cleanSpecs && (
              <section className="p-3.5 bg-blue-50/90 dark:bg-blue-950/35 border border-blue-200/90 dark:border-blue-900/60 rounded-2xl text-xs sm:text-[13px] text-blue-950 dark:text-blue-200 leading-relaxed shadow-2xs">
                <h5 className="text-[11px] font-black uppercase tracking-wider mb-1.5 flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                  <Flame className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Estándar de Cocción y Emplatado</span>
                </h5>
                <p className="font-medium">{cleanSpecs}</p>
              </section>
            )}
          </div>

          {/* COLUMNA DERECHA: PASO A PASO DE PREPARACIÓN */}
          <section className="lg:col-span-7 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/85 dark:border-gray-800 p-4 shadow-2xs space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
              <h4 className="text-xs font-black text-slate-700 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                <ChefHat className="w-4 h-4 text-[#d2414c]" />
                <span>Paso a Paso de Preparación</span>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 tabular-nums">
                  {pasosList.length} paso{pasosList.length === 1 ? "" : "s"}
                </span>
              </h4>

              {completedStepsCount > 0 ? (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {completedStepsCount}/{pasosList.length} completados
                  </span>
                  <button
                    type="button"
                    onClick={() => setCheckedSteps({})}
                    className="text-slate-400 hover:text-[#d2414c] font-bold cursor-pointer transition"
                  >
                    Reiniciar
                  </button>
                </div>
              ) : (
                <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
                  Toca un paso para marcar avance
                </span>
              )}
            </div>

            {pasosList.length > 0 ? (
              <ol
                className={`grid gap-2.5 ${
                  useTwoColSteps ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1"
                }`}
              >
                {pasosList.map((paso, i) => {
                  const pasoLimpio = String(paso).replace(/^\d+[\.\-\)]\s*/, "").trim();
                  const isStepDone = Boolean(checkedSteps[i]);
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => toggleStep(i)}
                        aria-pressed={isStepDone}
                        className={`w-full h-full text-left flex items-start gap-3 p-3 rounded-xl border transition cursor-pointer ${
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
                          {isStepDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : i + 1}
                        </span>
                        <span
                          className={`text-xs sm:text-[13.5px] font-medium leading-relaxed ${
                            isStepDone
                              ? "line-through text-slate-400 dark:text-gray-500"
                              : "text-slate-800 dark:text-gray-200"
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
              <p className="text-xs text-slate-400 italic py-2">
                Preparar según estándar de cocina de la casa.
              </p>
            )}
          </section>
        </div>
      </div>
    );
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        className={`w-[96vw] max-w-[1280px] ${
          isCatalogView ? "h-[88dvh]" : "max-h-[92dvh]"
        } bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-gray-200/80 dark:border-gray-800 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150`}
      >
        {/* ── HEADER EDITORIAL PANORÁMICO ── */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/60 text-[#d2414c] dark:text-red-400 border border-[#fbdce0] dark:border-red-900/50 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-slate-900 dark:text-white text-base sm:text-lg tracking-tight truncate">
                  {isCatalogView ? "Recetario y Gramajes de Cocina" : parsedTitle.baseName}
                </h3>

                {!isCatalogView && orderCode && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-extrabold bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 border border-slate-200 dark:border-gray-700 shrink-0">
                    {orderCode}
                  </span>
                )}

                {!isCatalogView && pedido && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-[#d2414c] text-white shrink-0 tabular-nums">
                    Preparar {orderQty}×
                  </span>
                )}

                {!isCatalogView && parsedTitle.variantLabel && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 inline-flex items-center gap-1">
                    <Layers className="w-3 h-3 shrink-0" />
                    <span>{parsedTitle.variantLabel}</span>
                  </span>
                )}

                {!isCatalogView && isPromo2x1 && (
                  <span className="px-2 py-0.5 rounded-md text-[10.5px] font-black bg-[#bf3742] text-white uppercase inline-flex items-center gap-1">
                    <Tag className="w-3 h-3 shrink-0" />
                    <span>2×1</span>
                  </span>
                )}

                {!isCatalogView && producto?.esVarianteDeEvento && !isPromo2x1 && (
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 inline-flex items-center gap-0.5">
                    <Sparkles className="w-3 h-3" /> Evento
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap mt-0.5 text-xs text-slate-500 dark:text-gray-400">
                {isCatalogView ? (
                  <span className="font-medium">
                    Consulta ingredientes, gramajes y pasos completos en una sola vista sin salir del KDS
                  </span>
                ) : (
                  <>
                    <span className="font-bold text-[#bf3742] dark:text-rose-300 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {recetaData?.tiempoPreparacion || "12 min"}
                    </span>
                    <span className="text-slate-300 dark:text-gray-600">·</span>
                    <span className="font-semibold inline-flex items-center gap-1">
                      <UtensilsCrossed className="w-3.5 h-3.5 text-slate-400" />
                      {recetaData?.rendimiento || "1 porción"}
                    </span>
                    <span className="text-slate-300 dark:text-gray-600 hidden sm:inline">·</span>
                    <span className="hidden sm:inline font-semibold">
                      {ingredientesList.length} ingredientes · {pasosList.length} pasos
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCatalogView ? (
              <Link
                to="/fichas-tecnicas"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#bf3742] dark:text-rose-300 bg-[#fff7f7] dark:bg-rose-950/40 border border-[#fbdce0] dark:border-rose-800/60 hover:bg-red-100/70 transition"
              >
                <span>Catálogo completo</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            ) : (
              onBackToCatalog && (
                <button
                  type="button"
                  onClick={onBackToCatalog}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-[#fbdce0] hover:text-[#bf3742] transition cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#d2414c]" />
                  <span>Ver todas las recetas</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar modal de recetas y gramajes"
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-gray-800 text-slate-500 dark:text-gray-300 cursor-pointer shrink-0 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── CUERPO PRINCIPAL ── */}
        {isCatalogView ? (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* Lista de platillos (Izquierda) */}
            <aside
              className={`lg:col-span-4 xl:col-span-3 border-r border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 flex-col min-h-0 ${
                mobileShowRecipeInCatalog ? "hidden lg:flex" : "flex"
              }`}
            >
              <div className="p-3.5 border-b border-gray-100 dark:border-gray-800 space-y-2.5 shrink-0">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Buscar platillo o receta..."
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-100 dark:bg-gray-800 border border-transparent focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-900 text-xs font-semibold text-slate-900 dark:text-white outline-hidden transition"
                  />
                  {catalogSearch && (
                    <button
                      type="button"
                      onClick={() => setCatalogSearch("")}
                      aria-label="Limpiar búsqueda de receta"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-gray-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeDrinks}
                      onChange={(e) => setIncludeDrinks(e.target.checked)}
                      className="rounded accent-[#d2414c]"
                    />
                    <span>Incluir bebidas</span>
                  </label>
                  <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                    {filteredCatalog.length} plato{filteredCatalog.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 custom-modal-scrollbar">
                {loadingCatalog ? (
                  <div className="py-12 text-center">
                    <RefreshCw className="w-6 h-6 text-[#d2414c] animate-spin mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-500">Cargando recetario...</p>
                  </div>
                ) : filteredCatalog.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-10">No se encontraron platillos</p>
                ) : (
                  filteredCatalog.map((prod) => {
                    const pid = prod.id || prod.idProducto;
                    const selectedId = producto?.id || producto?.idProducto;
                    const isSelected = Boolean(selectedId && String(selectedId) === String(pid));

                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => handleSelectFromCatalog(prod)}
                        className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? "bg-[#fff7f7] dark:bg-rose-950/45 border-[#e5636b] dark:border-rose-700 shadow-2xs"
                            : "bg-[#faf8f8] dark:bg-gray-800/60 hover:bg-[#fff7f7]/70 dark:hover:bg-gray-800 border-gray-200/80 dark:border-gray-700/70"
                        }`}
                      >
                        <div className="min-w-0">
                          <p
                            className={`text-xs sm:text-[13px] font-extrabold truncate ${
                              isSelected
                                ? "text-[#bf3742] dark:text-rose-200"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {sanitizeBrandProductName(prod.nombre)}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-gray-400 truncate">
                            {prod.categoria || prod.categoriaNombre || "Menú Chazin"}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10.5px] font-black shrink-0 ${
                            isSelected
                              ? "bg-[#d2414c] text-white"
                              : "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[#d2414c] dark:text-rose-300"
                          }`}
                        >
                          {isSelected ? "Abierta" : "Ver"}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Panel derecho: Receta + Gramajes del platillo seleccionado */}
            <div
              className={`lg:col-span-8 xl:col-span-9 bg-[#faf8f8] dark:bg-gray-950/60 overflow-y-auto p-4 sm:p-5 custom-modal-scrollbar ${
                mobileShowRecipeInCatalog ? "block" : "hidden lg:block"
              }`}
            >
              {renderUnifiedRecipeContent(true)}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[#faf8f8] dark:bg-gray-950/60 custom-modal-scrollbar">
            {renderUnifiedRecipeContent(false)}
          </div>
        )}

        {/* ── FOOTER COMPACTO ── */}
        <div className="px-4 sm:px-6 py-3 bg-white dark:bg-gray-900 border-t border-gray-200/80 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0">
          {!isCatalogView && onBackToCatalog ? (
            <button
              type="button"
              onClick={onBackToCatalog}
              className="sm:hidden px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-gray-200 bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 transition cursor-pointer"
            >
              Ver todas las recetas
            </button>
          ) : (
            <span className="text-[11px] font-semibold text-slate-400 hidden sm:inline">
              Presiona Esc para cerrar
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="ml-auto px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-black transition cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

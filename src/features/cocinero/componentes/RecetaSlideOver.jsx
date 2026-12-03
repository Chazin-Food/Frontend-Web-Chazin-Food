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
  Flame
} from "lucide-react";
import { productosService } from "@/features/ventas/servicios/productosService";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import {
  parseKdsProductName,
  formatKitchenIngredientQty,
  formatInlineKitchenUnits,
  dedupeSpecifications,
  isKitchenDrinkItem
} from "../utils/kdsUtils";

/**
 * Panel lateral deslizante (Slide-Over Drawer) de Recetas y Fichas Técnicas para Cocina.
 * Permite consultar ingredientes (en g / ml) y paso a paso en 1 toque SIN salir del KDS
 * ni perder el sonido/polling de nuevas comandas.
 */
export function RecetaSlideOver({
  isOpen,
  mode = "recipe", // "recipe" | "catalog"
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

  useEffect(() => {
    if (!isOpen) return;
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
        setCatalogProducts(arr.filter((p) => p && (p.estado === 1 || p.estado === true || p.estado === "Activo" || p.estado === undefined)));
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

  if (!isOpen) return null;

  const isCatalogView = mode === "catalog" || !producto;
  const parsedTitle = producto ? parseKdsProductName(producto) : { baseName: "", variantLabel: "" };
  const cleanSpecs = dedupeSpecifications(recetaData?.especificaciones);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] flex justify-end animate-in fade-in duration-150"
    >
      <div className="w-full max-w-lg bg-white dark:bg-gray-900 h-full shadow-2xl border-l border-slate-200 dark:border-gray-800 flex flex-col animate-in slide-in-from-right duration-200">
        {/* Header del Drawer */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 dark:border-gray-800 bg-slate-50/90 dark:bg-gray-800/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/60 text-[#d2414c] dark:text-red-400 border border-red-200/70 dark:border-red-900/50 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-slate-900 dark:text-white text-sm sm:text-base truncate">
                {isCatalogView ? "Recetario Rápido de Cocina" : parsedTitle.baseName}
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                {isCatalogView ? (
                  <p className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
                    Consulta ingredientes y pasos sin salir del KDS
                  </p>
                ) : (
                  <>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-gray-400 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#d2414c]" />
                      {recetaData?.tiempoPreparacion || "12 min"} · {recetaData?.rendimiento || "1 porción"}
                    </span>
                    {parsedTitle.variantLabel && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200">
                        {parsedTitle.variantLabel}
                      </span>
                    )}
                    {producto?.esVarianteDeEvento && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-amber-100 text-amber-800 inline-flex items-center gap-0.5">
                        <Sparkles className="w-2.5 h-2.5" /> Evento
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de recetas"
            className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-gray-700 text-slate-500 dark:text-gray-300 cursor-pointer shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {isCatalogView ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 dark:border-gray-800 space-y-2.5 shrink-0">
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

                <Link
                  to="/fichas-tecnicas"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#d2414c] hover:underline"
                >
                  <span>Abrir catálogo completo</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-1.5 custom-modal-scrollbar">
              {loadingCatalog ? (
                <div className="py-12 text-center">
                  <RefreshCw className="w-6 h-6 text-[#d2414c] animate-spin mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-500">Cargando recetario...</p>
                </div>
              ) : filteredCatalog.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-10">No se encontraron platillos</p>
              ) : (
                filteredCatalog.map((prod) => (
                  <button
                    key={prod.id || prod.idProducto}
                    type="button"
                    onClick={() => onSelectCatalogProduct?.(prod)}
                    className="w-full text-left p-3 rounded-xl bg-slate-50/80 dark:bg-gray-800/70 hover:bg-red-50/60 dark:hover:bg-gray-800 border border-slate-200/80 dark:border-gray-700/80 hover:border-[#d2414c]/50 transition flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {sanitizeBrandProductName(prod.nombre)}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-gray-400 truncate">
                        {prod.categoria || prod.categoriaNombre || "Menú Chazin"}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-[11px] font-black text-[#d2414c] shrink-0">
                      Ver receta
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 custom-modal-scrollbar">
            {loadingReceta ? (
              <div className="py-12 text-center">
                <RefreshCw className="w-6 h-6 text-[#d2414c] animate-spin mx-auto mb-2" />
                <p className="text-xs text-slate-500 font-bold">Cargando ficha técnica...</p>
              </div>
            ) : (
              <>
                {/* Cambios de variante */}
                {Array.isArray(producto?.varianteCambios) && producto.varianteCambios.length > 0 && (
                  <div className="p-3 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/70 rounded-xl space-y-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-purple-800 dark:text-purple-200 block">
                      Ajustes de la Variante
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {producto.varianteCambios.map((c, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-lg bg-white dark:bg-gray-900 border border-purple-200 dark:border-purple-700 text-xs font-bold text-purple-900 dark:text-purple-200"
                        >
                          {formatInlineKitchenUnits(c.texto || c.insumoNombre)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ingredientes en unidades de cocina (g / ml / und) */}
                <div>
                  <h4 className="text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-amber-500" />
                    <span>Ingredientes y Gramajes</span>
                  </h4>
                  {recetaData?.ingredientes && recetaData.ingredientes.length > 0 ? (
                    <div className="space-y-1.5">
                      {recetaData.ingredientes.map((ing, i) => {
                        const isExtra =
                          ing.tipo === "AGREGADO_VARIANTE" ||
                          ing.tipo === "REEMPLAZO_VARIANTE" ||
                          ing.tipo === "MODIFICADO_VARIANTE";
                        const isOmitted = ing.tipo === "REMOVIDO_CLIENTE" || ing.omitido;
                        const cleanIngName = String(ing.nombre || "")
                          .replace(/\s*\(OMITIR.*\)\s*$/i, "")
                          .trim();
                        const qtyInfo = formatKitchenIngredientQty(ing.cantidad);

                        return (
                          <div
                            key={i}
                            className={`text-sm flex justify-between items-center gap-3 p-2.5 rounded-xl border ${
                              isOmitted
                                ? "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800"
                                : isExtra
                                  ? "bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800"
                                  : "bg-slate-50 dark:bg-gray-800/80 text-slate-800 dark:text-gray-100 border-slate-200/80 dark:border-gray-700/70"
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <span className={`font-bold block leading-snug ${isOmitted ? "line-through" : ""}`}>
                                {cleanIngName}
                              </span>
                              {isOmitted && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-red-600 dark:text-red-300">
                                  <Ban className="w-3 h-3" /> Omitir por pedido del cliente
                                </span>
                              )}
                              {!isOmitted && (isExtra || qtyInfo.isVariantAdjustment) && (
                                <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300">
                                  Ajuste de variante
                                </span>
                              )}
                            </div>
                            <span className="font-mono font-black text-[#d2414c] dark:text-red-300 bg-white dark:bg-gray-900 px-2.5 py-1 rounded-lg text-xs border border-slate-200 dark:border-gray-700 shrink-0 tabular-nums">
                              {qtyInfo.display || ing.cantidad}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">No hay ingredientes desglosados en esta ficha.</p>
                  )}
                </div>

                {/* Paso a paso */}
                <div>
                  <h4 className="text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <ChefHat className="w-3.5 h-3.5 text-orange-500" />
                    <span>Paso a Paso de Preparación</span>
                  </h4>
                  {recetaData?.pasos && recetaData.pasos.length > 0 ? (
                    <ol className="space-y-2">
                      {recetaData.pasos.map((paso, i) => {
                        const pasoLimpio = String(paso).replace(/^\d+[\.\-\)]\s*/, "").trim();
                        return (
                          <li
                            key={i}
                            className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50/80 dark:bg-gray-800/60 border border-slate-200/70 dark:border-gray-700/60 text-sm text-slate-800 dark:text-gray-200"
                          >
                            <span className="w-6 h-6 rounded-lg bg-[#d2414c] text-white text-xs font-black flex items-center justify-center shrink-0">
                              {i + 1}
                            </span>
                            <span className="font-medium leading-relaxed">{pasoLimpio}</span>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="text-xs text-slate-400 italic">Preparar según estándar de cocina de la casa.</p>
                  )}
                </div>

                {/* Especificaciones técnicas deduplicadas */}
                {cleanSpecs && (
                  <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-xl text-xs text-blue-950 dark:text-blue-200 leading-relaxed">
                    <span className="font-black uppercase tracking-wide block mb-0.5 flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Estándar de cocción
                    </span>
                    <span className="font-medium">{cleanSpecs}</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50 dark:bg-gray-800/60 border-t border-slate-200/80 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0">
          {!isCatalogView && onBackToCatalog ? (
            <button
              type="button"
              onClick={onBackToCatalog}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-gray-200 bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 hover:bg-slate-100 dark:hover:bg-gray-800 transition cursor-pointer"
            >
              Ver todas las recetas
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-black transition cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

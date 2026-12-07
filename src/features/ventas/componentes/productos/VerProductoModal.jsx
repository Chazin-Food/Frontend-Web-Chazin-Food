import { X, Package, PlusCircle, ChefHat, Zap, Star, MessageSquare, Layers, Sparkles, CheckCircle2, Edit, Clock, Thermometer, Award, Info, UtensilsCrossed, Copy } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { normalizeFichaWithVersions, formatFechaHoraFicha } from "@/features/fichas-tecnicas/utils/fichaVersionUtils";
import { FichaVersionesHistorial } from "@/features/fichas-tecnicas/componentes/FichaVersionesHistorial";
import { StarRating } from "@/shared/components/ui/StarRating";
import { apiClient } from "@/shared/api/apiClient";
import { isSizeVariantName } from "./ProductoModal";
import { classifyVariantIngredientStatus, summarizeVariantExtras } from "../../utils/variantFichaUtils";
import { FoodIcon, FoodIconBadge } from "@/shared/components/ui/FoodIcon";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import { formatTipoEvento, isDummyOrBaseVariant, parseEventoInsumos, formatEventoToppingsText } from "@/shared/utils/foodEmojiUtils";
import { calculateRecipeTotals } from "@/features/fichas-tecnicas/utils/costoUtils";
import { isVariantActive, isVariantFromEvent } from "@/shared/utils/productVariantUtils";
import { productosService } from "../../servicios/productosService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { resolveProductType, getUnitShortLabel } from "@/shared/utils/unitUtils";

export function VerProductoModal({ isOpen, onClose, producto, onEdit, onDuplicate, onVariantToggled, asPageView = false }) {
  const notify = useNotifications();
  const [fichaTecnica, setFichaTecnica] = useState(null);
  const [loadingFicha, setLoadingFicha] = useState(false);
  const [resenasData, setResenasData] = useState({ promedio: 0, total: 0, resenas: [] });
  const [loadingResenas, setLoadingResenas] = useState(false);
  const [localVariantStates, setLocalVariantStates] = useState({});
  const [togglingVarId, setTogglingVarId] = useState(null);

  useEffect(() => {
    setLocalVariantStates({});
  }, [producto?.id, producto?.idProducto, isOpen]);

  const getEffectiveVarActive = (v) => {
    const vid = v?.idVariante || v?.id;
    if (vid && localVariantStates[vid] !== undefined) return Number(localVariantStates[vid]) !== 0;
    return isVariantActive(v);
  };

  const handleToggleVariantActive = async (v) => {
    const prodId = producto?.id || producto?.idProducto;
    const varId = v?.idVariante || v?.id;
    if (!prodId || !varId) return;
    const currentActive = getEffectiveVarActive(v);
    const nextEstado = currentActive ? 0 : 1;
    try {
      setTogglingVarId(varId);
      await productosService.toggleVarianteEstado(prodId, varId, nextEstado);
      setLocalVariantStates((prev) => ({ ...prev, [varId]: nextEstado }));
      notify.success?.(
        nextEstado === 1 ? "Variante activada" : "Variante inactivada",
        nextEstado === 1
          ? `"${v.nombre}" volvió a estar visible en el módulo de clientes.`
          : `"${v.nombre}" quedó inactiva y no se mostrará en el módulo de clientes.`
      );
      if (typeof onVariantToggled === "function") onVariantToggled();
    } catch (err) {
      notify.error?.("No se pudo cambiar el estado", err?.message || "Inténtalo nuevamente.");
    } finally {
      setTogglingVarId(null);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const catName = String(producto?.categoria || producto?.categoriaNombre || "").toLowerCase();
  const prodName = String(producto?.nombre || "").toLowerCase();
  const isCombo = Boolean(
    producto?.esCombo ||
    producto?.tipo === "combo" ||
    producto?.configuracionCombo?.esCombo ||
    catName.includes("combo") ||
    prodName.startsWith("combo ")
  );
  const isSpecialDrink = Boolean(
    /batido|smoothie|malteada|jugo natural|frapp|limonada|shake|artesanal|preparad|coctel|cóctel|capuchino|café|cafe/i.test(prodName) ||
    /batido|smoothie|malteada|preparad/i.test(String(producto?.descripcion || ""))
  );

  const hasFichaTecnica = Boolean(
    producto?.fichaTecnica && (producto.fichaTecnica.detalles?.length > 0 || producto.fichaTecnica.insumos?.length > 0)
  );

  const isDrink = Boolean(
    producto?.idCategoriaProducto === 4 ||
    catName.includes("bebida") ||
    catName.includes("gaseos") ||
    catName.includes("refresco") ||
    catName.includes("cerveza") ||
    prodName.includes("agua") ||
    prodName.includes("gaseosa") ||
    prodName.includes("coca") ||
    prodName.includes("pepsi") ||
    prodName.includes("postob") ||
    prodName.includes("colombiana") ||
    prodName.includes("sprite") ||
    prodName.includes("quatro") ||
    prodName.includes("cuatro") ||
    prodName.includes("hit")
  );

  const prodTipo = resolveProductType(producto);
  const isResaleProduct = prodTipo === "REVENTA";
  const isCommercialDrink = isResaleProduct || (isDrink && !isSpecialDrink && !hasFichaTecnica);

  useEffect(() => {
    if (isOpen && (producto?.id || producto?.idProducto)) {
      const pId = producto.id || producto.idProducto;

      // Si es combo o bebida comercial pura de reventa, no carga ficha técnica
      if (isCombo || isCommercialDrink) {
        setFichaTecnica(null);
        setLoadingFicha(false);
      } else {
        if (producto.fichaTecnica) {
          setFichaTecnica(normalizeFichaWithVersions(producto.fichaTecnica, "producto", pId));
        }
        setLoadingFicha(true);
        fichasTecnicasService.getFichaByProducto(pId)
          .then(f => setFichaTecnica(f || (producto.fichaTecnica ? normalizeFichaWithVersions(producto.fichaTecnica, "producto", pId) : null)))
          .catch(err => {
            console.error("Error cargando ficha", err);
            if (producto.fichaTecnica) setFichaTecnica(normalizeFichaWithVersions(producto.fichaTecnica, "producto", pId));
          })
          .finally(() => setLoadingFicha(false));
      }

      setLoadingResenas(true);
      apiClient.get(`/resenas/producto/${pId}`)
        .then(r => setResenasData(r || { promedio: 0, total: 0, resenas: [] }))
        .catch(() => setResenasData({ promedio: 0, total: 0, resenas: [] }))
        .finally(() => setLoadingResenas(false));
    } else {
      setFichaTecnica(null);
      setResenasData({ promedio: 0, total: 0, resenas: [] });
    }
  }, [isOpen, producto, isCombo]);

  if (!isOpen || !producto) return null;

  // Cálculos para datos del producto
  const precioVenta = Number(producto.precio || 0);

  // Costo real calculado con conversión de unidades y prorrateo por porción
  const recipeTotals = fichaTecnica?.detalles?.length > 0
    ? calculateRecipeTotals(fichaTecnica.detalles, fichaTecnica.rendimiento)
    : { costoTotalLote: 0, costoPorPorcion: 0, porciones: 1 };

  const costoProduccion = isResaleProduct && Number(producto.precioCompra || 0) > 0
    ? Math.round(Number(producto.precioCompra))
    : Math.round(recipeTotals.costoPorPorcion);
  const margenGanancia = precioVenta > costoProduccion ? precioVenta - costoProduccion : 0;
  const margenPorcentaje = precioVenta > 0 && costoProduccion > 0
    ? Math.round((margenGanancia / precioVenta) * 100)
    : 0;

  const totalVendidos = Number(producto.ventas ?? producto.totalVendidos ?? 0);
  const isDisponible = producto.estado !== "Inactivo" && producto.estado !== 0;
  const adiciones = producto.adiciones || [];
  const eventosActivos = producto.eventos || [];

  const rawVars = Array.isArray(producto.variantes) ? producto.variantes : [];
  const variantes = rawVars.filter((v) => !isDummyOrBaseVariant(v.nombre, producto.nombre));
  const sizeVariantes = variantes.filter((v) => isSizeVariantName(v.nombre));
  const flavorVariantes = variantes.filter((v) => !isSizeVariantName(v.nombre));

  // Productos asociados si es un combo
  const productosCombo = Array.isArray(producto.configuracionCombo?.productosAsociados)
    ? producto.configuracionCombo.productosAsociados
    : Array.isArray(producto.productosAsociados)
    ? producto.productosAsociados
    : [];

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Productos"
      pageMaxWidthClass="max-w-6xl"
      backdropOnClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-sm"
      cardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-5xl xl:max-w-6xl flex flex-col overflow-hidden relative max-h-[94dvh] border border-gray-100 dark:border-gray-800"
    >

        {/* Top Showcase Header */}
        <div className="relative w-full bg-gradient-to-b from-gray-50/90 via-gray-100/40 to-white dark:from-gray-800/60 dark:via-gray-850 dark:to-gray-900 p-4 sm:p-6 flex flex-col items-center justify-center border-b border-gray-100 dark:border-gray-800 shrink-0">

          {/* Badge Disponible */}
          <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-wider shadow-xs border ${isDisponible
              ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
              : "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
              }`}>
              <span className={`w-2 h-2 rounded-full ${isDisponible ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`} />
              {isDisponible ? "Disponible" : "Inactivo"}
            </span>

            {isCombo && (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shadow-xs">
                <UtensilsCrossed className="w-3.5 h-3.5" />
                Combo Especial
              </span>
            )}
            {isResaleProduct && !isCombo && (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 shadow-xs">
                <Package className="w-3.5 h-3.5" />
                Producto de Reventa
              </span>
            )}
          </div>

          {/* Close Button 'X' */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="absolute top-4 right-4 p-2 bg-white/90 dark:bg-gray-800/90 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full shadow-xs border border-gray-200/80 dark:border-gray-700 transition-all z-30 cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Product Image Frame */}
          <div className="mt-3 w-48 h-48 sm:w-56 sm:h-56 rounded-3xl bg-white dark:bg-gray-800/90 p-3 shadow-md border border-gray-200/80 dark:border-gray-700/80 flex items-center justify-center overflow-hidden transition-transform duration-300 hover:scale-[1.02]">
            {producto.imagen && (producto.imagen.startsWith("http") || producto.imagen.startsWith("/")) ? (
              <img
                src={producto.imagen}
                alt={producto.nombre}
                className="w-full h-full object-contain rounded-2xl"
              />
            ) : (
              <FoodIconBadge name={producto.nombre || "burger"} size="xl" />
            )}
          </div>
        </div>

        {/* Body Section */}
        <div className="p-4 sm:p-8 overflow-y-auto overflow-x-hidden flex-1 space-y-5 sm:space-y-6 custom-modal-scrollbar">

          {/* Product Title & Category */}
          <div className="border-b border-gray-100 dark:border-gray-800 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <h2 className="text-2xl font-black text-gray-900 dark:text-gray-100">
                {producto.nombre}
              </h2>
              <span className="px-3.5 py-1 bg-red-50 dark:bg-red-950/40 text-[#d2414c] dark:text-red-400 border border-red-200/60 dark:border-red-900/50 rounded-full text-xs font-bold shrink-0">
                {producto.categoria || "General"}
              </span>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
              {producto.descripcion || "Este producto no tiene una descripción detallada en este momento."}
            </p>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Precio de Venta */}
            <div className="bg-emerald-50/60 dark:bg-emerald-950/20 rounded-2xl p-3.5 border border-emerald-100 dark:border-emerald-900/30">
              <p className="text-[11px] uppercase tracking-wider font-bold text-emerald-700 dark:text-emerald-400 mb-1">Precio Venta</p>
              <p className="text-lg font-black text-gray-900 dark:text-gray-100">
                ${precioVenta.toLocaleString("es-CO")}
              </p>
            </div>

            {/* Costo de Producción / Costo de Compra */}
            <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-3.5 border border-gray-200/80 dark:border-gray-700/50">
              <p className="text-[11px] uppercase tracking-wider font-bold text-gray-500 dark:text-gray-400 mb-1">
                {isResaleProduct ? "Costo Compra" : "Costo Estimado"}
              </p>
              <p className="text-lg font-black text-gray-900 dark:text-gray-100">
                {isCombo ? "Compuesto por combo" : costoProduccion > 0 ? `$${costoProduccion.toLocaleString("es-CO")}` : (loadingFicha ? "Calculando..." : "Sin costeo")}
              </p>
            </div>

            {/* Rentabilidad Estimada */}
            <div className="bg-blue-50/60 dark:bg-blue-950/20 rounded-2xl p-3.5 border border-blue-100 dark:border-blue-900/30">
              <p className="text-[11px] uppercase tracking-wider font-bold text-blue-700 dark:text-blue-400 mb-1">Rentabilidad</p>
              <p className="text-lg font-black text-blue-600 dark:text-blue-400">
                {!isCombo && costoProduccion > 0 ? `${margenPorcentaje}%` : "—"}
              </p>
            </div>

            {/* Total Vendidos */}
            <div className="bg-purple-50/60 dark:bg-purple-950/20 rounded-2xl p-3.5 border border-purple-100 dark:border-purple-900/30">
              <p className="text-[11px] uppercase tracking-wider font-bold text-purple-700 dark:text-purple-400 mb-1">Total Vendidos</p>
              <p className="text-lg font-black text-gray-900 dark:text-gray-100">
                {totalVendidos.toLocaleString("es-CO")} {totalVendidos === 1 ? "unidad" : "unidades"}
              </p>
            </div>
          </div>

          {/* Sección de Componentes del Combo (si aplica) */}
          {isCombo && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Productos Incluidos en este Combo ({productosCombo.length})
                </h3>
              </div>
              <div className="bg-amber-50/40 dark:bg-amber-950/20 rounded-2xl p-4 border border-amber-200/70 dark:border-amber-900/40">
                {productosCombo.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {productosCombo.map((p, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-gray-800 border border-amber-200/80 dark:border-amber-900/50 shadow-2xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FoodIconBadge name={p.nombre || "burger"} size="sm" />
                          <div className="truncate">
                            <span className="font-bold text-xs text-gray-800 dark:text-gray-200 block truncate">
                              {p.nombre}
                            </span>
                            <span className="text-[10px] text-gray-500 dark:text-gray-400">
                              Producto ya creado
                            </span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-black">
                          x{p.cantidad || 1}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Combo configurado sin desglose de unidades asociadas.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Insumos & Adiciones Section (solo para productos estándar, no para combos) */}
          {!isCombo ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Insumos / Ficha Técnica (solo para platos preparados, nunca para bebidas comerciales) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <ChefHat className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                      {isCommercialDrink ? "Inventario de Reventa (Sin Receta)" : "Insumos de la Ficha Técnica"}
                    </h3>
                  </div>
                  {fichaTecnica && !isCommercialDrink && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-3 h-3" />
                      Versión {fichaTecnica.versionActual || 1} (Vigente)
                    </span>
                  )}
                </div>
                <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-4 border border-gray-100 dark:border-gray-700/50 min-h-[100px] space-y-2.5">
                  {isCommercialDrink ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                          <Package className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                            Producto de Reventa Directa
                          </p>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400">
                            Se reabastece en Gestión de Compras sin receta culinaria.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-700">
                          <span className="text-[10px] uppercase font-bold text-gray-400 block">Vigente</span>
                          <span className={`text-sm font-black ${Number(producto.stockVigente ?? producto.stock ?? 0) <= Number(producto.stockMinimo || 0) ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                            {Number(producto.stockVigente ?? producto.stock ?? 0)} {getUnitShortLabel(producto.unidadMedida)}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-700">
                          <span className="text-[10px] uppercase font-bold text-gray-400 block">Mínimo</span>
                          <span className="text-sm font-black text-gray-800 dark:text-gray-100">
                            {Number(producto.stockMinimo || 0)}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-700">
                          <span className="text-[10px] uppercase font-bold text-gray-400 block">Máximo</span>
                          <span className="text-sm font-black text-gray-800 dark:text-gray-100">
                            {producto.controlarStock === false ? "Sin tope" : Number(producto.stockMaximo || 100)}
                          </span>
                        </div>
                      </div>
                      {(producto.proveedorNombre || Number(producto.stockVencido || 0) > 0) && (
                        <div className="flex items-center justify-between gap-2 text-[11px] text-gray-600 dark:text-gray-300 flex-wrap pt-1 border-t border-gray-200/70 dark:border-gray-700/60">
                          {producto.proveedorNombre && (
                            <span>Proveedor: <strong className="text-gray-900 dark:text-gray-100">{producto.proveedorNombre}</strong></span>
                          )}
                          {Number(producto.stockVencido || 0) > 0 && (
                            <span className="text-red-600 dark:text-red-400 font-bold">
                              Stock vencido: {Number(producto.stockVencido)} {getUnitShortLabel(producto.unidadMedida)}
                            </span>
                          )}
                        </div>
                      )}
                      {Array.isArray(producto.lotes) && producto.lotes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {producto.lotes.slice(0, 4).map((l) => (
                            <span key={l.idLote} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                              Lote {l.numeroLote || `#${l.idLote}`}: {Number(l.cantidadDisponible ?? l.cantidad ?? 0)}
                              {l.fechaVencimiento ? ` · Vence ${l.fechaVencimiento}` : ""}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : fichaTecnica && (
                    <div className="pb-2 border-b border-gray-200/70 dark:border-gray-700/60 text-[11px] text-gray-600 dark:text-gray-400">
                      <span className="font-bold text-gray-700 dark:text-gray-300">Vigente desde:</span>{" "}
                      {formatFechaHoraFicha(fichaTecnica.fechaInicioVigencia || fichaTecnica.fechaCreacion)}
                    </div>
                  )}
                  {!isCommercialDrink && (
                    loadingFicha ? (
                      <p className="text-xs text-gray-400 text-center py-4">Cargando insumos...</p>
                    ) : fichaTecnica && fichaTecnica.detalles && fichaTecnica.detalles.length > 0 ? (
                      <ul className="space-y-2">
                        {fichaTecnica.detalles.map((d, i) => (
                          <li key={i} className="flex justify-between items-center text-xs">
                            <span className="text-gray-800 dark:text-gray-200 font-medium">{d.nombreInsumo || d.insumo?.nombre}</span>
                            <span className="text-gray-500 dark:text-gray-400 font-mono">{d.cantidad} {d.unidadMedida}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full text-gray-400 py-3">
                        <Package className="w-5 h-5 mb-1 opacity-50" />
                        <p className="text-xs text-center">Sin ficha técnica configurada</p>
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* Adiciones */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PlusCircle className="w-4 h-4 text-[#d2414c]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                      Adiciones Disponibles
                    </h3>
                  </div>
                  {adiciones.length > 0 && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/50 text-[#d2414c]">
                      {adiciones.length} activas
                    </span>
                  )}
                </div>
                <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-3.5 border border-gray-100 dark:border-gray-700/50 min-h-[100px]">
                  {adiciones.length > 0 ? (
                    <ul className="space-y-2 max-h-48 overflow-y-auto pr-1 divide-y divide-gray-100 dark:divide-gray-800">
                      {adiciones.map((a, i) => (
                        <li key={a.idAdicion || a.id || i} className="flex justify-between items-center text-xs pt-1.5 first:pt-0">
                          <span className="text-gray-800 dark:text-gray-200 font-medium truncate pr-2">
                            {a.nombre}
                          </span>
                          <span className="text-[#d2414c] font-bold shrink-0 font-mono">
                            +${Number(a.precio || 0).toLocaleString("es-CO")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 py-4">
                      <PlusCircle className="w-5 h-5 mb-1 opacity-50" />
                      <p className="text-xs text-center">No tiene adiciones configuradas</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 flex items-start gap-3">
              <Info className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Combo sin ficha técnica individual
                </p>
                <p className="text-amber-800/80 dark:text-amber-300/80 leading-relaxed">
                  Los combos no llevan ficha técnica propia porque agrupan productos ya existentes del menú, cada uno con su respectivo proceso y ficha de preparación.
                </p>
              </div>
            </div>
          )}

          {/* Detalles completos de Elaboración de la Ficha Técnica (solo platos cocinados o bebidas especiales, nunca combos ni bebidas comerciales) */}
          {!isCombo && !isCommercialDrink && fichaTecnica && (
            <div className="p-4 rounded-2xl bg-gray-50/70 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#d2414c]" />
                  Especificaciones y Procedimiento de la Ficha Técnica
                </h4>
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(producto)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-[#d2414c] text-xs font-bold transition cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Editar Ficha Técnica</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-white dark:bg-gray-900/60 border border-gray-100 dark:border-gray-800">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-0.5">
                    Tiempo Preparación
                  </span>
                  <p className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    {fichaTecnica.tiempoPreparacion || 1} minutos
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-gray-900/60 border border-gray-100 dark:border-gray-800">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-0.5">
                    Rendimiento / Porciones
                  </span>
                  <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                    {fichaTecnica.rendimiento || "1 porción"}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-gray-900/60 border border-gray-100 dark:border-gray-800">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-0.5">
                    Vida Útil
                  </span>
                  <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                    {fichaTecnica.vidaUtil || "Consumo inmediato"}
                  </p>
                </div>
              </div>

              {fichaTecnica.procedimiento && (
                <div className="p-3.5 bg-white dark:bg-gray-900/60 rounded-xl border border-gray-100 dark:border-gray-800">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-1">
                    Procedimiento de Preparación Paso a Paso
                  </span>
                  <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                    {fichaTecnica.procedimiento}
                  </p>
                </div>
              )}

              {fichaTecnica.condicionesAlmacenamiento && (
                <div className="p-3 bg-blue-50/60 dark:bg-blue-950/20 rounded-xl border border-blue-100 dark:border-blue-900/40 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-blue-900 dark:text-blue-200 mb-0.5">
                    <Thermometer className="w-3.5 h-3.5 text-blue-600" />
                    Condiciones de Almacenamiento
                  </div>
                  <p className="text-blue-800 dark:text-blue-300">
                    {fichaTecnica.condicionesAlmacenamiento}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Historial de Versiones de la Ficha Técnica del Producto */}
          {!isCombo && !isCommercialDrink && fichaTecnica && (
            <div className="pt-2">
              <FichaVersionesHistorial
                versionActual={fichaTecnica.versionActual || 1}
                fechaInicioVigencia={fichaTecnica.fechaInicioVigencia || fichaTecnica.fechaCreacion}
                versionesAnteriores={fichaTecnica.versionesAnteriores || []}
                datosEntidadActual={
                  fichaTecnica.datosEntidad || {
                    nombre: producto.nombre,
                    categoria: producto.categoria,
                    precio: Number(producto.precio || 0),
                    descripcion: producto.descripcion
                  }
                }
                nombreEntidad={producto.nombre}
                esProducto={true}
                readOnly={true}
              />
            </div>
          )}

          {/* Variantes y Presentaciones: SIN PRECIO para no confundir al usuario */}
          {variantes.length > 0 && (
            isDrink ? (
              <div className="space-y-3">
                {/* 1. Tamaños de Bebida */}
                {sizeVariantes.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-amber-500" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        Tamaños y Presentaciones ({sizeVariantes.length})
                      </h3>
                    </div>
                    <div className="bg-amber-50/40 dark:bg-amber-950/20 rounded-2xl p-3 sm:p-4 border border-amber-200/70 dark:border-amber-900/40">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {sizeVariantes.map((v, i) => (
                          <div
                            key={v.idVariante || v.id || i}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-gray-800 border border-amber-200/80 dark:border-amber-900/40 shadow-2xs text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {v.imagen ? (
                                <img
                                  src={v.imagen}
                                  alt={v.nombre}
                                  width="32"
                                  height="32"
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                  className="w-8 h-8 rounded-lg object-contain bg-amber-50 dark:bg-gray-900 p-0.5 border border-amber-100 dark:border-amber-900/50 shrink-0"
                                />
                              ) : (
                                <span className="w-6 h-6 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                                  {i + 1}
                                </span>
                              )}
                              <div className="truncate">
                                <span className="font-bold text-gray-800 dark:text-gray-200 block truncate">
                                  {v.nombre}
                                </span>
                                <span className="text-[9px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                                  Presentación
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {Number(v.precio) > 0 && Number(v.precio) !== Number(producto?.precio || 0) && (
                                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 rounded-md tabular-nums">
                                  ${Number(v.precio).toLocaleString("es-CO")}
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/50 px-2 py-0.5 rounded-md">
                                Opción
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Sabores / Variantes de Bebida */}
                {flavorVariantes.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-purple-500" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                        Variantes y Sabores ({flavorVariantes.length})
                      </h3>
                    </div>
                    <div className="bg-purple-50/40 dark:bg-purple-950/20 rounded-2xl p-3 sm:p-4 border border-purple-200/70 dark:border-purple-900/40">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {flavorVariantes.map((v, i) => {
                          const isVarAct = getEffectiveVarActive(v);
                          const fromEvt = isVariantFromEvent(v);
                          const vid = v.idVariante || v.id;
                          return (
                          <div
                            key={vid || i}
                            className={`flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-gray-800 border shadow-2xs text-xs transition ${
                              isVarAct
                                ? "border-purple-200/80 dark:border-purple-900/40"
                                : "border-gray-200 dark:border-gray-700 opacity-75"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {v.imagen ? (
                                <img
                                  src={v.imagen}
                                  alt={v.nombre}
                                  width="32"
                                  height="32"
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                  className="w-8 h-8 rounded-lg object-contain bg-purple-50 dark:bg-gray-900 p-0.5 border border-purple-100 dark:border-purple-900/50 shrink-0"
                                />
                              ) : (
                                <span className="w-6 h-6 rounded-md bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                                  {i + 1}
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`font-bold truncate ${isVarAct ? "text-gray-800 dark:text-gray-200" : "text-gray-400 line-through"}`}>
                                    {v.nombre}
                                  </span>
                                  {fromEvt && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-800 border border-amber-200">
                                      <Sparkles className="w-2.5 h-2.5" /> Hecha por evento
                                    </span>
                                  )}
                                  {!isVarAct && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200">
                                      Inactiva
                                    </span>
                                  )}
                                </div>
                                <span className="text-[9px] font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider block">
                                  Sabor / Presentación
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {Number(v.precio) > 0 && Number(v.precio) !== Number(producto?.precio || 0) && (
                                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 rounded-md tabular-nums">
                                  ${Number(v.precio).toLocaleString("es-CO")}
                                </span>
                              )}
                              {vid && (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isVarAct}
                                  disabled={togglingVarId === vid}
                                  onClick={() => handleToggleVariantActive(v)}
                                  title={isVarAct ? "Desactivar variante en clientes" : "Activar variante en clientes"}
                                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                                    isVarAct ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                      isVarAct ? "translate-x-4.5" : "translate-x-1"
                                    }`}
                                  />
                                </button>
                              )}
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Comidas regulares */
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-orange-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                    Variantes y Presentaciones ({variantes.length})
                  </h3>
                </div>
                <div className="bg-orange-50/40 dark:bg-orange-950/20 rounded-2xl p-4 border border-orange-100 dark:border-orange-900/30">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {variantes.map((v, i) => {
                      const varDetalles = Array.isArray(v.fichaTecnica?.detalles) ? v.fichaTecnica.detalles : [];
                      const baseDetRef = fichaTecnica?.detalles || producto?.fichaTecnica?.detalles || [];
                      const varExtrasInfo = summarizeVariantExtras(
                        varDetalles,
                        baseDetRef,
                        v.insumosModificados,
                        isDrink,
                        v.nombre
                      );
                      const vCat = varExtrasInfo.variantCategory;
                      const isVarAct = getEffectiveVarActive(v);
                      const fromEvt = isVariantFromEvent(v);
                      const vid = v.idVariante || v.id;
                      return (
                      <div
                        key={vid || i}
                        className={`flex flex-col gap-2 p-2.5 rounded-xl bg-white dark:bg-gray-800 border shadow-2xs text-xs transition ${
                          isVarAct
                            ? "border-orange-150 dark:border-orange-900/40"
                            : "border-gray-200 dark:border-gray-700 opacity-75"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {v.imagen ? (
                              <img
                                src={v.imagen}
                                alt={v.nombre}
                                width="36"
                                height="36"
                                loading="lazy"
                                decoding="async"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                                className="w-9 h-9 rounded-lg object-cover bg-orange-50 dark:bg-gray-900 border border-orange-200/80 dark:border-orange-900/50 shrink-0"
                              />
                            ) : (
                              <span className="w-5 h-5 rounded-md bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                                {i + 1}
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`font-semibold truncate ${isVarAct ? "text-gray-800 dark:text-gray-200" : "text-gray-400 line-through"}`}>
                                  {v.nombre}
                                </span>
                                {fromEvt && (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-800 border border-amber-200 shrink-0"
                                    title={v.eventoOrigen?.nombre ? `Evento: ${v.eventoOrigen.nombre}` : "Variante generada desde evento"}
                                  >
                                    <Sparkles className="w-2.5 h-2.5" /> Hecha por evento
                                  </span>
                                )}
                                {!isVarAct && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200 shrink-0">
                                    Inactiva en clientes
                                  </span>
                                )}
                                {vCat && (
                                  <span
                                    className={`text-[9px] font-black px-1.5 py-0.5 rounded border shrink-0 ${
                                      vCat.id === "base_proteina"
                                        ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800"
                                        : vCat.id === "sabor_salsa"
                                          ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800"
                                          : "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800"
                                    }`}
                                    title={vCat.label}
                                  >
                                    {vCat.shortLabel}
                                  </span>
                                )}
                              </div>
                              {varDetalles.length > 0 && (
                                <span className="text-[10px] text-gray-500 dark:text-gray-400 truncate block">
                                  {varDetalles.slice(0, 3).map((d) => `${d.nombreInsumo || d.insumo?.nombre || "Insumo"} (${Number(d.cantidad)} ${d.unidadMedida || ""})`).join(" · ")}
                                  {varDetalles.length > 3 ? ` +${varDetalles.length - 3}` : ""}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {Number(v.precio) > 0 && Number(v.precio) !== Number(producto?.precio || 0) && (
                              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 rounded-md tabular-nums">
                                ${Number(v.precio).toLocaleString("es-CO")}
                              </span>
                            )}
                            {varExtrasInfo.extrasCount > 0 && (
                              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md">
                                {varExtrasInfo.extrasCount} cambio{varExtrasInfo.extrasCount > 1 ? "s" : ""}
                              </span>
                            )}
                            <span className="text-[10px] font-bold text-orange-700 dark:text-orange-300 bg-orange-100 dark:bg-orange-900/50 px-2 py-0.5 rounded-md">
                              {varDetalles.length > 0 ? `${varDetalles.length} ins.` : "Opción"}
                            </span>
                            {vid && (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={isVarAct}
                                disabled={togglingVarId === vid}
                                onClick={() => handleToggleVariantActive(v)}
                                title={isVarAct ? "Desactivar variante en módulo clientes" : "Activar variante en módulo clientes"}
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                                  isVarAct ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                    isVarAct ? "translate-x-4.5" : "translate-x-1"
                                  }`}
                                />
                              </button>
                            )}
                          </div>
                        </div>
                        {varExtrasInfo.extrasCount > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1 border-t border-gray-100 dark:border-gray-700/60">
                            {varExtrasInfo.extraItems.map((ext) => (
                              <span
                                key={`ver-ext-${ext.idInsumo}`}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold border ${
                                  ext.kind === "reemplazo"
                                    ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800"
                                    : ext.kind === "extra_nuevo"
                                      ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800"
                                      : "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800"
                                }`}
                                title={ext.badgeText}
                              >
                                <span>{ext.nombre}:</span>
                                <span>{ext.shortBadge}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )
          )}

          {/* Eventos / Descuentos Activos */}
          {eventosActivos.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <FoodIcon name="party" size={16} className="text-orange-600 dark:text-orange-400 shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-orange-700 dark:text-orange-300">
                  Eventos y Promociones Activas ({eventosActivos.length})
                </h3>
              </div>
              <div className="bg-orange-50/60 dark:bg-orange-950/20 rounded-2xl p-4 border border-orange-200/80 dark:border-orange-900/40">
                <ul className="space-y-2.5">
                  {eventosActivos.map((evt, i) => (
                    <li key={i} className="flex justify-between items-start text-xs bg-white dark:bg-gray-800 p-3.5 rounded-xl shadow-xs border border-orange-200/70 dark:border-orange-900/30">
                      <div className="flex items-start gap-2.5">
                        <div className="shrink-0">
                          <FoodIconBadge name={evt.icono || "party"} size="sm" />
                        </div>
                        <div>
                          <span className="font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 flex-wrap">
                            {evt.nombreEvento || evt.nombre}
                            {evt.tipoEvento && (
                              <span className="text-[10px] bg-orange-100 dark:bg-orange-900/50 text-orange-800 dark:text-orange-200 px-2 py-0.5 rounded-md font-semibold border border-orange-200 dark:border-orange-800">
                                {formatTipoEvento(evt.tipoEvento)}
                              </span>
                            )}
                            {evt.isTemporal && (
                              <span className="text-[10px] bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-300 px-1.5 py-0.5 rounded font-bold uppercase">
                                Temporal
                              </span>
                            )}
                          </span>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-snug">{evt.descripcion}</p>
                          {parseEventoInsumos(evt).length > 0 && (
                            <p className="text-[11px] font-bold text-purple-700 dark:text-purple-300 mt-1.5 inline-flex items-center gap-1 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded-md border border-purple-200 dark:border-purple-800/50">
                              <Sparkles className="w-3 h-3 text-purple-500 shrink-0" />
                              Topping extra incluido: {formatEventoToppingsText(evt)}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-3 flex flex-col items-end gap-1">
                        {evt.tipoEvento === "Descuento" && evt.descuento && (
                          <span className="text-emerald-700 dark:text-emerald-300 font-extrabold bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-1 rounded-lg">
                            -{Number(evt.descuento)}% OFF
                          </span>
                        )}
                        {(evt.tipoEvento === "Promoción Precio" || evt.nuevoPrecio) && (
                          <span className="text-orange-700 dark:text-orange-300 font-extrabold bg-orange-100 dark:bg-orange-950/60 px-2.5 py-1 rounded-lg border border-orange-200/80 dark:border-orange-800/40">
                            ${Number(evt.nuevoPrecio).toLocaleString("es-CO")}
                          </span>
                        )}
                        {evt.tipoEvento === "2x1 / Combo Especial" && (
                          <span className="text-amber-700 dark:text-amber-300 font-extrabold bg-amber-100 dark:bg-amber-950/60 px-2.5 py-1 rounded-lg">
                            2x1 COMBO
                          </span>
                        )}
                        {parseEventoInsumos(evt).length > 0 && (
                          <span className="text-purple-700 dark:text-purple-300 font-extrabold bg-purple-100 dark:bg-purple-950/60 px-2.5 py-1 rounded-lg border border-purple-200/80 dark:border-purple-800/40 text-xs">
                            + TOPPING GRATIS
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Sección de Reseñas del Producto */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Reseñas y Calificaciones ({resenasData.total})
                </h3>
              </div>
              {resenasData.total > 0 && (
                <div className="flex items-center gap-1.5">
                  <StarRating value={resenasData.promedio} readonly size="sm" />
                  <span className="text-xs font-black text-amber-600 dark:text-amber-400">{resenasData.promedio.toFixed(1)} / 5</span>
                </div>
              )}
            </div>

            <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-4 border border-gray-100 dark:border-gray-700/50">
              {loadingResenas ? (
                <p className="text-xs text-gray-400 text-center py-3">Cargando reseñas...</p>
              ) : resenasData.resenas && resenasData.resenas.length > 0 ? (
                <div className="space-y-3 max-h-48 overflow-y-auto pr-1">
                  {resenasData.resenas.map((r) => (
                    <div key={r.id} className="bg-white dark:bg-gray-800 p-3 rounded-xl border border-gray-100 dark:border-gray-700/60 shadow-2xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-gray-900 dark:text-gray-100">{r.nombre}</span>
                        <StarRating value={r.puntuacion} readonly size="xs" />
                      </div>
                      {r.comentario && (
                        <p className="text-xs text-gray-600 dark:text-gray-300 italic">"{r.comentario}"</p>
                      )}
                      <p className="text-[10px] text-gray-400">{new Date(r.fecha).toLocaleDateString("es-CO")}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-gray-400 py-3">
                  <MessageSquare className="w-5 h-5 mb-1 opacity-50" />
                  <p className="text-xs text-center">Este producto aún no tiene reseñas registradas.</p>
                </div>
              )}
            </div>
          </div>

          {/* Footer Action */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 pt-2">
            {onDuplicate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDuplicate(producto);
                }}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-100 border border-gray-200 dark:border-gray-700 text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-2"
                title="Duplicar este producto"
              >
                <Copy className="w-4 h-4" />
                <span>Duplicar</span>
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(producto)}
                className="px-5 py-2.5 bg-[#d2414c] hover:bg-[#bf3742] text-white text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-2 shadow-sm"
              >
                <Edit className="w-4 h-4" />
                <span>{isCombo ? "Editar Combo" : isCommercialDrink ? "Editar Producto" : "Editar Producto y Ficha Técnica"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 text-sm font-bold rounded-xl transition-colors cursor-pointer"
            >
              {asPageView ? "Volver a Productos" : "Cerrar"}
            </button>
          </div>

        </div>
    </ModalOrPageView>
  );
}

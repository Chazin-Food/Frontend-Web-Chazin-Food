import { useState, useEffect, useMemo } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ArrowLeftRight,
  Sparkles,
  Check,
  AlertTriangle,
  PackageCheck
} from "lucide-react";
import { productosService } from "../../servicios/productosService";
import { adicionesService } from "@/features/compras/servicios/adicionesService";

const formatCOP = (val) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0
  }).format(Number(val || 0));

const isProductSoldOut = (prod) => {
  if (!prod) return true;
  if (prod.estado === 0 || prod.estado === false) return true;
  if (prod.agotado === true) return true;
  if (prod.controlarStock === false) return false;
  if (prod.stock !== undefined && prod.stock !== null && Number(prod.stock) <= 0) return true;
  return false;
};

const isVariantSoldOut = (variante, prod) => {
  if (!variante) return isProductSoldOut(prod);
  if (variante.estado === 0 || variante.estado === false) return true;
  if (variante.agotado === true) return true;
  if (variante.stock !== undefined && variante.stock !== null && Number(variante.stock) <= 0) return true;
  return isProductSoldOut(prod);
};

const isAdicionSoldOut = (ad) => {
  if (!ad) return true;
  if (ad.estado === 0 || ad.estado === false) return true;
  if (ad.agotado === true) return true;
  if (ad.controlarStock === false) return false;
  if (ad.stock !== undefined && ad.stock !== null && Number(ad.stock) <= 0) return true;
  return false;
};

const extractRemovableIngredients = (prod) => {
  if (!prod) return [];
  const raw =
    prod.fichaTecnica?.detalles ||
    prod.fichaTecnica?.insumos ||
    prod.ingredientes ||
    prod.receta ||
    [];
  if (!Array.isArray(raw)) return [];
  const names = raw
    .map((item) => {
      if (typeof item === "string") return item.trim();
      return String(item?.insumo?.nombre || item?.nombre || item?.nombreInsumo || "").trim();
    })
    .filter(Boolean);
  return Array.from(new Set(names));
};

/**
 * Selector libre de producto(s) de reemplazo para devoluciones con Cambio o Cambio + Reembolso.
 * Permite elegir cualquier producto activo y disponible del catálogo con su variante, adiciones/toppings,
 * ingredientes removidos, cantidad y notas, mostrando en vivo el ajuste de valor frente a lo devuelto.
 */
export function ReemplazoProductoSelector({
  value = [],
  onChange,
  valorDevueltoBase = 0,
  tipoResolucion = "Cambio de producto",
  disabled = false
}) {
  const [productos, setProductos] = useState([]);
  const [adiciones, setAdiciones] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  // Estado del constructor del producto de reemplazo en curso
  const [selectedProdId, setSelectedProdId] = useState(null);
  const [selectedVarianteId, setSelectedVarianteId] = useState(null);
  const [cantidad, setCantidad] = useState(1);
  const [selectedAdiciones, setSelectedAdiciones] = useState({}); // { [idInsumo]: qty }
  const [ingredientesRemovidos, setIngredientesRemovidos] = useState([]);
  const [notas, setNotas] = useState("");

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      setLoadingCatalog(true);
      setCatalogError("");
      try {
        const [prodsRes, adsRes] = await Promise.all([
          productosService.getProductos({ noCache: "1" }).catch(() => productosService.getProductos()),
          adicionesService.getAdiciones().catch(() => [])
        ]);
        if (!active) return;
        const prodArr = Array.isArray(prodsRes) ? prodsRes : Array.isArray(prodsRes?.data) ? prodsRes.data : [];
        const adArr = Array.isArray(adsRes) ? adsRes : Array.isArray(adsRes?.data) ? adsRes.data : [];
        setProductos(prodArr.filter((p) => p && Number(p.estado ?? 1) !== 0));
        setAdiciones(adArr.filter((a) => a && Number(a.estado ?? 1) !== 0));
      } catch (err) {
        if (!active) return;
        setCatalogError(err?.message || "No se pudo cargar el catálogo de productos.");
      } finally {
        if (active) setLoadingCatalog(false);
      }
    };
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const filteredProductos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return productos.slice(0, 18);
    return productos
      .filter((p) => {
        const name = String(p.nombre || "").toLowerCase();
        const cat = String(p.categoria?.nombre || p.categoriaNombre || "").toLowerCase();
        return name.includes(q) || cat.includes(q);
      })
      .slice(0, 24);
  }, [productos, searchTerm]);

  const selectedProd = useMemo(
    () => productos.find((p) => Number(p.idProducto || p.id) === Number(selectedProdId)) || null,
    [productos, selectedProdId]
  );

  const variantesProd = useMemo(() => {
    if (!selectedProd || !Array.isArray(selectedProd.variantes)) return [];
    return selectedProd.variantes.filter((v) => v && Number(v.estado ?? 1) !== 0);
  }, [selectedProd]);

  const selectedVariante = useMemo(() => {
    if (!variantesProd.length) return null;
    return (
      variantesProd.find((v) => Number(v.idVariante || v.id) === Number(selectedVarianteId)) ||
      variantesProd.find((v) => !isVariantSoldOut(v, selectedProd)) ||
      variantesProd[0]
    );
  }, [variantesProd, selectedVarianteId, selectedProd]);

  const removableIngredients = useMemo(() => extractRemovableIngredients(selectedProd), [selectedProd]);

  const isDrinkProduct = useMemo(() => {
    const cat = String(selectedProd?.categoria?.nombre || selectedProd?.categoriaNombre || "").toLowerCase();
    return /bebida|gaseosa|jugo|agua|cerveza|refresco/.test(cat);
  }, [selectedProd]);

  const handleSelectProduct = (prod) => {
    if (isProductSoldOut(prod) || disabled) return;
    const pid = Number(prod.idProducto || prod.id);
    setSelectedProdId(pid);
    const activeVars = Array.isArray(prod.variantes)
      ? prod.variantes.filter((v) => v && Number(v.estado ?? 1) !== 0)
      : [];
    const firstAvailableVar = activeVars.find((v) => !isVariantSoldOut(v, prod)) || activeVars[0] || null;
    setSelectedVarianteId(firstAvailableVar ? Number(firstAvailableVar.idVariante || firstAvailableVar.id) : null);
    setCantidad(1);
    setSelectedAdiciones({});
    setIngredientesRemovidos([]);
    setNotas("");
  };

  const handleToggleAdicion = (ad, delta) => {
    if (isAdicionSoldOut(ad) || disabled) return;
    const idKey = Number(ad.idInsumo || ad.idAdicion || ad.id);
    const maxAd = ad.controlarStock === false ? 10 : Math.max(0, Math.min(10, Math.floor(Number(ad.stock || 0))));
    setSelectedAdiciones((prev) => {
      const cur = Number(prev[idKey] || 0);
      const next = Math.max(0, Math.min(maxAd, cur + delta));
      if (next <= 0) {
        const clone = { ...prev };
        delete clone[idKey];
        return clone;
      }
      return { ...prev, [idKey]: next };
    });
  };

  const handleToggleIngredienteRemovido = (ing) => {
    setIngredientesRemovidos((prev) =>
      prev.includes(ing) ? prev.filter((item) => item !== ing) : [...prev, ing]
    );
  };

  const currentBuilderUnitPrice = useMemo(() => {
    if (!selectedProd) return 0;
    const base = Number(selectedVariante?.precio ?? selectedProd.precio ?? 0);
    const adsSum = Object.entries(selectedAdiciones).reduce((acc, [idStr, qty]) => {
      const adObj = adiciones.find((a) => Number(a.idInsumo || a.idAdicion || a.id) === Number(idStr));
      return acc + Number(adObj?.precio || 0) * Number(qty || 0);
    }, 0);
    return base + adsSum;
  }, [selectedProd, selectedVariante, selectedAdiciones, adiciones]);

  const maxBuilderQty = useMemo(() => {
    if (!selectedProd) return 1;
    if (selectedProd.controlarStock === false) return 20;
    const vStock = selectedVariante?.stock !== undefined && selectedVariante?.stock !== null
      ? Number(selectedVariante.stock)
      : Number(selectedProd.stock ?? 20);
    return Math.max(1, Math.min(20, Math.floor(vStock)));
  }, [selectedProd, selectedVariante]);

  const handleAddReplacementItem = () => {
    if (!selectedProd || disabled) return;
    if (selectedVariante && isVariantSoldOut(selectedVariante, selectedProd)) return;
    if (!selectedVariante && isProductSoldOut(selectedProd)) return;

    const adicionesList = Object.entries(selectedAdiciones)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([idStr, qty]) => {
        const adObj = adiciones.find((a) => Number(a.idInsumo || a.idAdicion || a.id) === Number(idStr));
        return {
          idInsumo: Number(idStr),
          nombre: adObj?.nombre || `Adición #${idStr}`,
          cantidad: Number(qty),
          precioUnitario: Number(adObj?.precio || 0)
        };
      });

    const precioBase = Number(selectedVariante?.precio ?? selectedProd.precio ?? 0);
    const precioAdicionesUnit = adicionesList.reduce((acc, a) => acc + a.precioUnitario * a.cantidad, 0);
    const precioUnitario = precioBase + precioAdicionesUnit;
    const nombreVariante =
      selectedVariante?.nombreVariante || selectedVariante?.nombre || null;
    const nombreCompleto =
      nombreVariante && !/^(est[aá]ndar|normal|[uú]nica)$/i.test(String(nombreVariante).trim())
        ? `${selectedProd.nombre} (${nombreVariante})`
        : selectedProd.nombre;

    const newItem = {
      _key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      idProducto: Number(selectedProd.idProducto || selectedProd.id),
      idVariante: selectedVariante ? Number(selectedVariante.idVariante || selectedVariante.id) : null,
      nombre: nombreCompleto,
      nombreVariante,
      cantidad,
      precioBase,
      precioAdicionesUnit,
      precioUnitario,
      subtotal: Math.round(precioUnitario * cantidad),
      adiciones: adicionesList,
      ingredientesRemovidos: [...ingredientesRemovidos],
      notas: notas.trim() || null
    };

    onChange([...(Array.isArray(value) ? value : []), newItem]);
    // Reset builder para permitir elegir otro si se requiere
    setSelectedProdId(null);
    setSelectedVarianteId(null);
    setCantidad(1);
    setSelectedAdiciones({});
    setIngredientesRemovidos([]);
    setNotas("");
  };

  const handleUpdateChosenQty = (idx, delta) => {
    const next = [...(Array.isArray(value) ? value : [])];
    const target = next[idx];
    if (!target) return;
    const nextQty = Number(target.cantidad || 1) + delta;
    if (nextQty <= 0) {
      next.splice(idx, 1);
    } else {
      next[idx] = {
        ...target,
        cantidad: nextQty,
        subtotal: Math.round(Number(target.precioUnitario || 0) * nextQty)
      };
    }
    onChange(next);
  };

  const handleRemoveChosen = (idx) => {
    const next = [...(Array.isArray(value) ? value : [])];
    next.splice(idx, 1);
    onChange(next);
  };

  const valorReemplazoTotal = (Array.isArray(value) ? value : []).reduce(
    (acc, item) => acc + Number(item.subtotal || Number(item.precioUnitario || 0) * Number(item.cantidad || 1)),
    0
  );
  const diferencia = Math.round(Number(valorDevueltoBase || 0) - valorReemplazoTotal);
  const esMixta =
    String(tipoResolucion || "").toLowerCase().includes("cambio") &&
    String(tipoResolucion || "").toLowerCase().includes("dinero");

  return (
    <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-900/50 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
            <ArrowLeftRight className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-sky-950 dark:text-sky-100 leading-tight">
              Selección Libre de Producto(s) de Reemplazo
            </h4>
            <p className="text-[11px] text-sky-800/80 dark:text-sky-300/80">
              Elige cualquier producto disponible del menú con variante, adiciones/toppings, exclusiones y notas. Si no agregas ninguno, se repondrán los mismos productos devueltos.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 shrink-0">
          <Sparkles className="w-3 h-3" /> {value.length} {value.length === 1 ? "elegido" : "elegidos"}
        </span>
      </div>

      {/* Buscador de productos del catálogo */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            disabled={disabled || loadingCatalog}
            placeholder="Buscar producto de reemplazo (ej. Hamburguesa, Perro, Salchipapa, Gaseosa...)"
            className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-sky-200 dark:border-sky-800/70 bg-white dark:bg-gray-900 text-gray-900 dark:text-white outline-none focus:border-sky-500"
          />
        </div>

        {loadingCatalog ? (
          <p className="text-[11px] text-sky-700 dark:text-sky-300 py-2 text-center">
            Cargando catálogo disponible...
          </p>
        ) : catalogError ? (
          <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{catalogError}</span>
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
            {filteredProductos.map((prod) => {
              const pid = Number(prod.idProducto || prod.id);
              const soldOut = isProductSoldOut(prod);
              const isSelected = Number(selectedProdId) === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={soldOut || disabled}
                  onClick={() => handleSelectProduct(prod)}
                  className={`text-left p-2 rounded-xl border text-xs transition flex items-center justify-between gap-2 ${
                    soldOut
                      ? "bg-gray-100/80 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 opacity-60 cursor-not-allowed"
                      : isSelected
                        ? "bg-sky-600 text-white border-sky-600 shadow-xs cursor-pointer"
                        : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:border-sky-400 text-gray-900 dark:text-gray-100 cursor-pointer"
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-bold block truncate text-[11.5px]">{prod.nombre}</span>
                    <span className={`text-[10.5px] ${isSelected ? "text-sky-100" : "text-gray-500 dark:text-gray-400"}`}>
                      {formatCOP(prod.precio)}
                    </span>
                  </div>
                  {soldOut ? (
                    <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0">
                      Agotado
                    </span>
                  ) : isSelected ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  )}
                </button>
              );
            })}
            {filteredProductos.length === 0 && (
              <p className="sm:col-span-2 md:col-span-3 text-[11px] text-gray-500 text-center py-2">
                No se encontraron productos que coincidan con "{searchTerm}".
              </p>
            )}
          </div>
        )}
      </div>

      {/* Configurador de especificaciones del producto elegido */}
      {selectedProd && (
        <div className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-sky-200 dark:border-sky-800/70 space-y-2.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 block">
                Configurando reemplazo
              </span>
              <strong className="text-xs sm:text-sm text-gray-900 dark:text-white">
                {selectedProd.nombre}
              </strong>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-gray-500 mr-1">Cant.:</span>
              <button
                type="button"
                onClick={() => setCantidad((c) => Math.max(1, c - 1))}
                disabled={cantidad <= 1 || disabled}
                className="w-6 h-6 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="w-6 text-center text-xs font-bold">{cantidad}</span>
              <button
                type="button"
                onClick={() => setCantidad((c) => Math.min(maxBuilderQty, c + 1))}
                disabled={cantidad >= maxBuilderQty || disabled}
                className="w-6 h-6 rounded-lg bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Variantes */}
          {variantesProd.length > 1 && (
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                Variante / Presentación
              </label>
              <div className="flex flex-wrap gap-1.5">
                {variantesProd.map((v) => {
                  const vid = Number(v.idVariante || v.id);
                  const vSoldOut = isVariantSoldOut(v, selectedProd);
                  const active = Number(selectedVariante?.idVariante || selectedVariante?.id) === vid;
                  return (
                    <button
                      key={vid}
                      type="button"
                      disabled={vSoldOut || disabled}
                      onClick={() => setSelectedVarianteId(vid)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition flex items-center gap-1.5 ${
                        vSoldOut
                          ? "bg-gray-100 dark:bg-gray-800 text-gray-400 border-gray-200 dark:border-gray-700 cursor-not-allowed line-through"
                          : active
                            ? "bg-sky-600 text-white border-sky-600 cursor-pointer"
                            : "bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-sky-400 cursor-pointer"
                      }`}
                    >
                      <span>{v.nombreVariante || v.nombre}</span>
                      <span className="opacity-80">{formatCOP(v.precio)}</span>
                      {vSoldOut && (
                        <span className="no-underline px-1 py-0.2 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                          Agotado
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Adiciones / Toppings */}
          {!isDrinkProduct && adiciones.length > 0 && (
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                Adiciones / Toppings (opcional)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto pr-0.5">
                {adiciones.map((ad) => {
                  const aid = Number(ad.idInsumo || ad.idAdicion || ad.id);
                  const adSoldOut = isAdicionSoldOut(ad);
                  const qty = Number(selectedAdiciones[aid] || 0);
                  return (
                    <div
                      key={aid}
                      className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] ${
                        adSoldOut
                          ? "bg-gray-100/70 dark:bg-gray-800/40 border-gray-200 dark:border-gray-700 opacity-60"
                          : qty > 0
                            ? "bg-sky-50 dark:bg-sky-950/30 border-sky-300 dark:border-sky-700"
                            : "bg-gray-50/70 dark:bg-gray-800/50 border-gray-200/80 dark:border-gray-700/80"
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-gray-800 dark:text-gray-100 block truncate">
                          {ad.nombre}
                        </span>
                        <span className="text-[10px] text-gray-500">+{formatCOP(ad.precio)}</span>
                      </div>
                      {adSoldOut ? (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[9.5px] font-bold shrink-0">
                          Agotado
                        </span>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleAdicion(ad, -1)}
                            disabled={qty <= 0 || disabled}
                            className="w-5 h-5 rounded bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                          <span className="w-4 text-center font-bold">{qty}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleAdicion(ad, 1)}
                            disabled={disabled}
                            className="w-5 h-5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ingredientes removidos */}
          {removableIngredients.length > 0 && (
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                Quitar ingredientes (opcional)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {removableIngredients.map((ing) => {
                  const removed = ingredientesRemovidos.includes(ing);
                  return (
                    <button
                      key={ing}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleToggleIngredienteRemovido(ing)}
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition cursor-pointer ${
                        removed
                          ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700"
                          : "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-rose-300"
                      }`}
                    >
                      {removed ? `Sin ${ing}` : ing}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notas / Especificaciones */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
              Notas / especificaciones de preparación (opcional)
            </label>
            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              disabled={disabled}
              placeholder="Ej: Término bien asado, salsas aparte, sin picante..."
              className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-xs text-gray-600 dark:text-gray-300">
              Subtotal ítem:{" "}
              <strong className="text-gray-900 dark:text-white">
                {formatCOP(currentBuilderUnitPrice * cantidad)}
              </strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedProdId(null)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleAddReplacementItem}
                disabled={disabled || (selectedVariante ? isVariantSoldOut(selectedVariante, selectedProd) : isProductSoldOut(selectedProd))}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar al cambio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista de productos de reemplazo agregados */}
      {Array.isArray(value) && value.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-sky-950 dark:text-sky-100 flex items-center gap-1">
            <PackageCheck className="w-3.5 h-3.5 text-sky-600" />
            Productos elegidos para el cambio ({value.length})
          </span>
          <div className="divide-y divide-sky-100 dark:divide-sky-900/50 rounded-xl bg-white dark:bg-gray-900 border border-sky-200/80 dark:border-sky-800/70 overflow-hidden">
            {value.map((item, idx) => (
              <div key={item._key || idx} className="p-2.5 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-gray-900 dark:text-white">
                    {item.cantidad}x {item.nombre}
                  </div>
                  {Array.isArray(item.adiciones) && item.adiciones.length > 0 && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      + Adiciones:{" "}
                      {item.adiciones
                        .map((a) => `${a.cantidad > 1 ? `${a.cantidad}x ` : ""}${a.nombre} (${formatCOP(a.precioUnitario * a.cantidad)})`)
                        .join(", ")}
                    </div>
                  )}
                  {Array.isArray(item.ingredientesRemovidos) && item.ingredientesRemovidos.length > 0 && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400">
                      Sin: {item.ingredientesRemovidos.join(", ")}
                    </div>
                  )}
                  {item.notas && (
                    <div className="text-[11px] text-sky-700 dark:text-sky-300">
                      Nota: {item.notas}
                    </div>
                  )}
                  <div className="text-[11px] text-gray-500">
                    {formatCOP(item.precioUnitario)} c/u · Subtotal: <strong>{formatCOP(item.subtotal)}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleUpdateChosenQty(idx, -1)}
                    className="w-6 h-6 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-5 text-center font-bold">{item.cantidad}</span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleUpdateChosenQty(idx, 1)}
                    className="w-6 h-6 rounded-lg bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRemoveChosen(idx)}
                    className="w-6 h-6 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer ml-0.5"
                    title="Quitar producto de reemplazo"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Resumen de Ajuste de Valor */}
          <div className="p-2.5 rounded-xl bg-white/90 dark:bg-gray-900/80 border border-sky-200 dark:border-sky-800/70 text-[11.5px] space-y-1">
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-300">
              <span>Valor pagado de ítem(s) devuelto(s):</span>
              <strong className="text-gray-900 dark:text-white">{formatCOP(valorDevueltoBase)}</strong>
            </div>
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-300">
              <span>Valor de producto(s) de reemplazo:</span>
              <strong className="text-sky-700 dark:text-sky-300">{formatCOP(valorReemplazoTotal)}</strong>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-gray-100 dark:border-gray-800 font-bold">
              <span>Ajuste de valor:</span>
              {diferencia > 0 ? (
                <span className="text-emerald-700 dark:text-emerald-300">
                  Saldo a favor del cliente: {formatCOP(diferencia)}
                </span>
              ) : diferencia < 0 ? (
                <span className="text-amber-700 dark:text-amber-300">
                  Excedente del cambio: +{formatCOP(Math.abs(diferencia))}
                </span>
              ) : (
                <span className="text-gray-700 dark:text-gray-200">
                  Cambio equivalente ($0 diferencia)
                </span>
              )}
            </div>
            {esMixta && diferencia <= 0 && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1 pt-0.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  En "Cambio y devolución de dinero", el valor del reemplazo debe ser menor al monto devuelto para generar un saldo a reembolsar.
                </span>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

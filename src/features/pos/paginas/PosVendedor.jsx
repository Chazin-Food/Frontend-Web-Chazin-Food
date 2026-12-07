import React, { useMemo, useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import {
  Search,
  X,
  Utensils,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Pencil,
  Sliders,
  Ban,
  Split,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Maximize2
} from "lucide-react";
import usePOS from "../hooks/usePOS";
import KioskPromoCarousel from "../components/KioskPromoCarousel";
import KioskCategoryRail from "../components/KioskCategoryRail";
import KioskProductCard from "../components/KioskProductCard";
import KioskBottomBar from "../components/KioskBottomBar";
const CartDrawer = lazy(() => import("@/features/cliente/componentes/CartDrawer"));
const PosCheckoutModal = lazy(() => import("../components/PosCheckoutModal"));
const KioskConfirmation = lazy(() => import("../components/KioskConfirmation"));
const FastFoodProductModal = lazy(() => import("@/shared/components/ui/FastFoodProductModal"));
import { isDrinkProduct, resolveDrinkImage } from "@/shared/components/ui/FastFoodProductModal";
import { adicionesService } from "@/features/compras/servicios/adicionesService";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { subscribeCatalogUpdates } from "@/shared/utils/secureStorage";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { stripEmojis } from "@/shared/utils/foodEmojiUtils";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import { isEventActiveInColombia } from "@/shared/utils/dateUtils";
import { buildStockLimitMessage } from "@/shared/utils/stockLimitUtils";
import { resolveComboDrinkConfig, getDrinkRemainingStock } from "@/shared/utils/comboDrinkUtils";
import { matchesSmartSearch } from "@/shared/utils/searchUtils";
import { FoodIconBadge } from "@/shared/components/ui/FoodIcon";

const formatCOP = (val) => `$${Math.round(Number(val || 0)).toLocaleString("es-CO")}`;

export default function PosVendedor() {
  const { warning, error: notifyError, success } = useNotifications();

  const {
    categorias,
    productos,
    categoriaActiva,
    setCategoriaActiva,
    searchTerm,
    setSearchTerm,
    cart,
    addProduct,
    updateCartItem,
    replaceCartItem,
    updateQuantity,
    updateItemAdiciones,
    getProductQuantityInCart,
    increment,
    decrement,
    removeItem,
    clearCart,
    subtotal,
    descuento,
    total,
    submitOrder,
    refreshCatalog,
    loading
  } = usePOS({
    onStockLimit: ({ nombre, maxAllowed, attempted, is2x1Promo }) =>
      warning(
        "Cantidad no disponible",
        buildStockLimitMessage({
          productName: nombre,
          attemptedQty: attempted,
          maxOrderableQty: maxAllowed,
          is2x1Promo
        })
      )
  });

  // Vistas dedicadas del mostrador (cero modales pesados): "catalog" | "product" | "checkout" | "confirmation"
  const [kioskStep, setKioskStep] = useState("catalog");
  const [customizingProduct, setCustomizingProduct] = useState(null);
  const [customizingFicha, setCustomizingFicha] = useState(null);
  const [editingCartLineKey, setEditingCartLineKey] = useState(null);

  const [allAdiciones, setAllAdiciones] = useState([]);
  const [fichasCache, setFichasCache] = useState({});
  const [fichasByVariant, setFichasByVariant] = useState({});
  const [fichasLoaded, setFichasLoaded] = useState(false);

  // CartDrawer completo (edición inline de toppings, variantes, separar 1 unidad, bebidas reales y notas validadas)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerInitialEdit, setDrawerInitialEdit] = useState({ lineId: null, mode: null });

  const [confirmClearSidebar, setConfirmClearSidebar] = useState(false);
  const clearSidebarRef = useRef(null);

  const [isCartBouncing, setIsCartBouncing] = useState(false);
  const [lastCreatedOrder, setLastCreatedOrder] = useState(null);
  const [lastOrderData, setLastOrderData] = useState(null);

  // Volver al menú si el carrito queda vacío estando en la vista dedicada de checkout
  useEffect(() => {
    if (kioskStep === "checkout" && cart.length === 0) {
      setKioskStep("catalog");
    }
  }, [kioskStep, cart.length]);

  // Subir scroll del contenedor principal al cambiar de vista dedicada
  useEffect(() => {
    const mainEl = document.querySelector("main");
    if (mainEl) mainEl.scrollTo({ top: 0, behavior: "instant" });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [kioskStep]);

  const refreshAdiciones = useCallback(async ({ forceRefresh = false } = {}) => {
    try {
      const list = await adicionesService.getAdiciones({ forceRefresh });
      if (Array.isArray(list)) {
        setAllAdiciones(
          list.filter((a) => a.estado === 1 || a.estado === "Activo" || a.estado === undefined)
        );
      }
    } catch (_) {
      // mantener adiciones previas
    }
  }, []);

  // Precargar y mantener sincronizadas adiciones y fichas técnicas (incluye actualizaciones en vivo tras ventas o vencimientos)
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      adicionesService.getAdiciones({ forceRefresh: true }),
      fichasTecnicasService.getFichas()
    ]).then(([adicRes, fichasRes]) => {
      if (!active) return;
      if (adicRes.status === "fulfilled" && Array.isArray(adicRes.value)) {
        setAllAdiciones(
          adicRes.value.filter(
            (a) => a.estado === 1 || a.estado === "Activo" || a.estado === undefined
          )
        );
      }
      if (fichasRes.status === "fulfilled" && Array.isArray(fichasRes.value)) {
        const byProd = {};
        const byVar = {};
        for (const f of fichasRes.value) {
          if (f?.idVariante) byVar[f.idVariante] = f;
          else if (f?.idProducto) byProd[f.idProducto] = f;
        }
        setFichasCache(byProd);
        setFichasByVariant(byVar);
      }
      setFichasLoaded(true);
    });

    const unsubscribe = subscribeCatalogUpdates(() => {
      if (active) refreshAdiciones({ forceRefresh: true });
    });
    const onFocus = () => {
      if (active) refreshAdiciones({ forceRefresh: true });
    };
    window.addEventListener("focus", onFocus);

    return () => {
      active = false;
      if (typeof unsubscribe === "function") unsubscribe();
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshAdiciones]);

  // Cerrar popover de confirmar vaciado al hacer clic fuera
  useEffect(() => {
    if (!confirmClearSidebar) return;
    const onOutside = (e) => {
      if (clearSidebarRef.current && !clearSidebarRef.current.contains(e.target)) {
        setConfirmClearSidebar(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === "Escape") setConfirmClearSidebar(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [confirmClearSidebar]);

  const handleEnsureFicha = useCallback(
    async (prodId) => {
      if (!prodId) return null;
      if (fichasCache[prodId]) return fichasCache[prodId];
      try {
        const f = await fichasTecnicasService.getFichaByProducto(prodId);
        if (f && (f.detalles || f.idFichaTecnica || f.idFicha || f.id)) {
          setFichasCache((prev) => ({ ...prev, [prodId]: f }));
          return f;
        }
      } catch (_) {
        // continuar sin ficha
      }
      return null;
    },
    [fichasCache]
  );

  // Bebidas activas para combos
  const allBebidas = useMemo(
    () => (productos || []).filter((p) => isDrinkProduct(p)),
    [productos]
  );

  // Recomendados rápidos para acompañar (papas Chazin y bebidas con stock, excluyendo combos con bebida obligatoria)
  const complementosOrden = useMemo(() => {
    const inCartIds = new Set(cart.map((it) => Number(it.productoId)));
    const candidates = (productos || []).filter((p) => {
      const stock = Number(p.stock ?? 0);
      if (p.agotado || stock <= 0) return false;
      const pid = Number(p.id || p.idProducto);
      if (inCartIds.has(pid)) return false;
      // Excluir productos/combos que exigen elegir bebida gratis (ej. "Papas con Tocineta + Bebida")
      if (resolveComboDrinkConfig(p).isComboWithDrinks) return false;
      if (isDrinkProduct(p) && getDrinkRemainingStock(p, cart) <= 0) return false;
      const cat = String(p.categoria || p.categoriaNombre || "").toLowerCase();
      const name = String(p.nombre || "").toLowerCase();
      return (
        cat.includes("acompa") ||
        cat.includes("bebida") ||
        name.includes("papa") ||
        name.includes("gaseosa") ||
        name.includes("agua")
      );
    });
    return candidates.slice(0, 6);
  }, [productos, cart]);

  const totalCartItems = useMemo(
    () => cart.reduce((acc, it) => acc + (Number(it.cantidad) || 1), 0),
    [cart]
  );

  const inCartByProductId = useMemo(() => {
    const map = new Map();
    for (const it of cart) {
      const pid = Number(it.productoId);
      map.set(pid, (map.get(pid) || 0) + (Number(it.cantidad) || 1));
    }
    return map;
  }, [cart]);

  const eventProductsCount = useMemo(() => {
    const nowMs = Date.now();
    return (productos || []).filter((p) => {
      const evts = Array.isArray(p.eventos) ? p.eventos : [];
      return evts.some((e) => isEventActiveInColombia(e, nowMs));
    }).length;
  }, [productos]);

  // Filtro inteligente combinado (categoría + buscador instantáneo de mostrador)
  const visibleProducts = useMemo(() => {
    const nowMs = Date.now();
    const q = searchTerm.trim();

    const list = (productos || []).filter((p) => {
      if (q) {
        const matchesQuery = matchesSmartSearch(
          [
            p.nombre,
            p.descripcion,
            p.categoria,
            p.categoriaNombre,
            ...(Array.isArray(p.variantes) ? p.variantes.map((v) => v.nombre) : [])
          ],
          q
        );
        if (!matchesQuery) return false;
      }

      if (categoriaActiva === null) return true;

      if (categoriaActiva === "eventos") {
        const evts = Array.isArray(p.eventos) ? p.eventos : [];
        return evts.some((e) => isEventActiveInColombia(e, nowMs));
      }

      const selectedCatObj = (categorias || []).find(
        (c) => (c.id || c.idCategoriaProducto) === categoriaActiva
      );
      const catName = (selectedCatObj?.nombre || "").toLowerCase().trim();
      const prodCatName = (p.categoria || p.categoriaNombre || "").toLowerCase().trim();
      const pCatId = Number(
        p.idCategoriaProducto || p.categoriaId || (typeof p.categoria === "number" ? p.categoria : 0)
      );
      const targetCatId = Number(categoriaActiva);
      const matchCatId = pCatId > 0 && pCatId === targetCatId;
      const matchCatName = Boolean(
        catName &&
          prodCatName &&
          (prodCatName === catName || prodCatName.includes(catName) || catName.includes(prodCatName))
      );

      return matchCatId || matchCatName;
    });

    return [...list].sort((a, b) => {
      const aAgotado = Boolean(a.vencido || a.tieneInsumoVencido || a.agotado || Number(a.stock ?? 0) <= 0);
      const bAgotado = Boolean(b.vencido || b.tieneInsumoVencido || b.agotado || Number(b.stock ?? 0) <= 0);
      if (aAgotado !== bAgotado) return aAgotado ? 1 : -1;

      const aEvts = Array.isArray(a.eventos) ? a.eventos : [];
      const bEvts = Array.isArray(b.eventos) ? b.eventos : [];
      const aHasEvent = aEvts.some((e) => isEventActiveInColombia(e, nowMs));
      const bHasEvent = bEvts.some((e) => isEventActiveInColombia(e, nowMs));
      if (aHasEvent && !bHasEvent) return -1;
      if (!aHasEvent && bHasEvent) return 1;
      return 0;
    });
  }, [productos, categoriaActiva, categorias, searchTerm]);

  const handleOpenCustomize = async (producto) => {
    const prodStock = Number(producto?.stock !== undefined ? producto.stock : 0);
    const isVencido = Boolean(
      producto?.vencido || producto?.tieneInsumoVencido || producto?.motivoAgotado === "INSUMO_VENCIDO"
    );
    const isAgotado = Boolean(
      isVencido || producto?.agotado || prodStock <= 0 || producto?.estado === "Inactivo" || producto?.estado === 0
    );
    if (isAgotado) {
      warning(
        isVencido ? "Insumo vencido — no disponible" : "Producto agotado por el momento",
        isVencido
          ? `El producto "${sanitizeBrandProductName(producto?.nombre || "seleccionado")}" depende de insumos vencidos y no puede venderse.`
          : `El producto "${sanitizeBrandProductName(producto?.nombre || "seleccionado")}" está agotado en este momento.`
      );
      return;
    }
    const prodId = producto.id || producto.idProducto;
    setCustomizingProduct(producto);
    setCustomizingFicha(fichasCache[prodId] || null);
    setKioskStep("product");
    if (!fichasCache[prodId]) {
      const f = await handleEnsureFicha(prodId);
      setCustomizingFicha(f || null);
    }
  };

  const handleCloseProductView = useCallback(() => {
    setEditingCartLineKey(null);
    setCustomizingProduct(null);
    setCustomizingFicha(null);
    setKioskStep("catalog");
  }, []);

  const handleQuickAddComplemento = (comp) => {
    if (!comp) return;
    const res = addProduct({
      productoId: comp.id || comp.idProducto,
      varianteId: comp.idVarianteBase || null,
      esVarianteBase: true,
      nombre: sanitizeBrandProductName(comp.nombre),
      precio: Number(comp.precio || 0),
      imagen: isDrinkProduct(comp) ? resolveDrinkImage(comp) : comp.imagen || "",
      adiciones: [],
      observacion: "",
      ingredientesRemovidos: [],
      cantidad: 1,
      stock: comp.stock
    });
    if (res?.success) {
      setIsCartBouncing(true);
      setTimeout(() => setIsCartBouncing(false), 500);
      success("Agregado al pedido", sanitizeBrandProductName(comp.nombre));
    }
  };

  const handleOpenDrawerAtItem = (lineId = null, mode = null) => {
    setDrawerInitialEdit({ lineId, mode });
    setIsDrawerOpen(true);
  };

  const handleModalConfirm = ({
    producto,
    cantidad,
    adiciones,
    bebidas,
    observacion,
    ingredientesRemovidos,
    personalizaciones,
    esVarianteBase,
    varianteNombre,
    varianteDescripcion,
    varianteEspecificaciones,
    varianteCambios,
    esVarianteDeEvento,
    splitFromOriginal = false
  }) => {
    const resolvedIsBase = Boolean(esVarianteBase ?? producto.esVarianteBase);
    const displayName = sanitizeBrandProductName(producto.nombrePersonalizado || producto.nombre);
    const normalizedItemPayload = {
      productoId: producto.idProducto || producto.id,
      idProducto: producto.idProducto || producto.id,
      id: producto.idProducto || producto.id,
      varianteId: resolvedIsBase
        ? (producto.idVarianteBase || producto.idVariante || null)
        : (producto.idVariante || producto.id || producto.idProducto),
      idVariante: resolvedIsBase
        ? (producto.idVarianteBase || producto.idVariante || null)
        : (producto.idVariante || producto.id || producto.idProducto),
      esVarianteBase: resolvedIsBase,
      varianteNombre: resolvedIsBase ? null : (varianteNombre || producto.varianteNombre || null),
      varianteDescripcion: resolvedIsBase ? null : (varianteDescripcion || producto.varianteDescripcion || null),
      varianteEspecificaciones: resolvedIsBase ? null : (varianteEspecificaciones || producto.varianteEspecificaciones || null),
      varianteCambios: !resolvedIsBase && Array.isArray(varianteCambios || producto.varianteCambios)
        ? (varianteCambios || producto.varianteCambios)
        : [],
      esVarianteDeEvento: Boolean(!resolvedIsBase && (esVarianteDeEvento || producto.esVarianteDeEvento)),
      nombre: displayName,
      precio: Number(producto.precio || 0),
      imagen: producto.imagen || "",
      adiciones: (adiciones || []).map((a) => ({
        idAdicion: a.idAdicion || a.id,
        id: a.idAdicion || a.id,
        nombre: sanitizeBrandProductName(a.nombre),
        precio: Number(a.precio || 0),
        cantidad: Number(a.cantidad || 1),
        unidadMedida: a.unidadMedida,
        porcionMinimaCantidad: a.porcionMinimaCantidad,
        porcionMinimaUnidad: a.porcionMinimaUnidad,
        imagen: a.imagen || ""
      })),
      observacion,
      observaciones: observacion,
      ingredientesRemovidos: Array.isArray(ingredientesRemovidos) ? ingredientesRemovidos : [],
      personalizaciones: personalizaciones || {},
      cantidad: Number(cantidad) || 1,
      stock: producto.stock,
      is2x1Promo: Boolean(producto.is2x1Promo),
      cantidadCocina:
        producto.cantidadCocina ||
        (producto.is2x1Promo ? (Number(cantidad) || 1) * 2 : Number(cantidad) || 1)
    };

    if (editingCartLineKey) {
      if (splitFromOriginal) {
        replaceCartItem(editingCartLineKey, normalizedItemPayload, { splitFromOriginal: true });
      } else {
        updateCartItem(editingCartLineKey, normalizedItemPayload);
      }
    } else {
      const addRes = addProduct(normalizedItemPayload);
      if (addRes && addRes.success === false) return;
    }

    // Bebidas extra de combo (escaladas por cantidad de combos)
    const comboInfo = resolveComboDrinkConfig(producto);
    const isComboProd = comboInfo.isComboWithDrinks;
    const requiredDrinks = isComboProd ? comboInfo.requiredDrinksPerUnit * Math.max(1, Number(cantidad || 1)) : 0;
    let includedQuotaRemaining = requiredDrinks;

    if (Array.isArray(bebidas) && bebidas.length > 0) {
      for (const b of bebidas) {
        const qty = Number(b.cantidad || 1);
        const covered = isComboProd ? Math.min(includedQuotaRemaining, qty) : 0;
        const extraQty = qty - covered;
        if (isComboProd) includedQuotaRemaining -= covered;

        if (!isComboProd || extraQty > 0) {
          addProduct({
            productoId: b.id || b.idProducto,
            varianteId: b.idVarianteBase || null,
            esVarianteBase: true,
            nombre: sanitizeBrandProductName(
              isComboProd ? `${b.nombre} (Bebida Extra)` : b.nombre
            ),
            precio: Number(b.precio || 0),
            imagen: resolveDrinkImage(b),
            adiciones: [],
            observacion: isComboProd ? `Bebida extra de ${displayName}` : `Acompañante de ${displayName}`,
            cantidad: isComboProd ? extraQty : qty,
            stock: b.stock
          });
        }
      }
    }

    setEditingCartLineKey(null);
    setCustomizingProduct(null);
    setCustomizingFicha(null);
    setKioskStep("catalog");

    setIsCartBouncing(true);
    setTimeout(() => setIsCartBouncing(false), 550);
    success("Agregado al pedido", displayName);
  };

  const handleConfirmCheckout = async (checkoutData) => {
    try {
      const res = await submitOrder({
        ...checkoutData,
        tipoEntrega: checkoutData.tipoEntrega || "En Mesa",
        empaqueParaLlevar: Boolean(checkoutData.empaqueParaLlevar)
      });
      setLastCreatedOrder(res);
      setLastOrderData(checkoutData);
      setIsDrawerOpen(false);
      setKioskStep("confirmation");
      // Actualizar stock real de productos y adiciones inmediatamente tras el cobro
      refreshCatalog?.({ silent: true, forceRefresh: true });
      refreshAdiciones({ forceRefresh: true });
    } catch (err) {
      console.error("Error al registrar venta en POS:", err);
      const msg = err?.response?.data?.message || err?.message || "No se pudo registrar la venta.";
      notifyError("No se pudo procesar la venta", msg);
    }
  };

  const handleResetKiosk = useCallback(() => {
    clearCart();
    setSearchTerm("");
    setKioskStep("catalog");
    setCustomizingProduct(null);
    setCustomizingFicha(null);
    setEditingCartLineKey(null);
    setLastCreatedOrder(null);
    setLastOrderData(null);
    setIsDrawerOpen(false);
    setConfirmClearSidebar(false);
    refreshCatalog?.({ silent: true, forceRefresh: true });
    refreshAdiciones({ forceRefresh: true });
  }, [clearCart, setSearchTerm, refreshCatalog, refreshAdiciones]);

  if (kioskStep === "confirmation") {
    const orderNumber =
      lastCreatedOrder?.codigoPedido ||
      lastCreatedOrder?.numeroVenta ||
      lastCreatedOrder?.codigo ||
      lastCreatedOrder?.data?.codigoPedido ||
      lastCreatedOrder?.data?.numeroVenta ||
      lastCreatedOrder?.data?.codigo ||
      (lastCreatedOrder?.idVenta
        ? `VEN-${String(lastCreatedOrder.idVenta).slice(-4).padStart(4, "0")}`
        : "VEN-0042");

    return (
      <Suspense
        fallback={
          <div className="min-h-full w-full flex items-center justify-center p-8">
            <div className="w-8 h-8 border-4 border-[#d2414c] border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <KioskConfirmation
          orderId={orderNumber}
          orderData={lastOrderData}
          onReset={handleResetKiosk}
        />
      </Suspense>
    );
  }

  const editingCartItemObj = editingCartLineKey
    ? cart.find((it) => String(it.uiLineId || it.cartItemId) === String(editingCartLineKey)) || null
    : null;

  // Drawer compartido (disponible desde catálogo, vista de producto o vista de checkout)
  const sharedCartDrawer = isDrawerOpen ? (
    <Suspense fallback={null}>
      <CartDrawer
        mode="pos"
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setDrawerInitialEdit({ lineId: null, mode: null });
        }}
        cart={cart}
        productosCatalogo={productos}
        fichasMap={fichasCache}
        onEnsureFicha={handleEnsureFicha}
        foodAdiciones={allAdiciones}
        complementosOrden={complementosOrden}
        clientSubtotal={subtotal}
        discountPercent={0}
        clientDiscountMonto={descuento}
        totalCheckout={total}
        updateQuantity={updateQuantity}
        updateItemAdiciones={updateItemAdiciones}
        replaceCartItem={replaceCartItem}
        removeFromCart={removeItem}
        clearCart={clearCart}
        getProductQuantityInCart={getProductQuantityInCart}
        onAddComplemento={handleQuickAddComplemento}
        onProceedToCheckout={() => {
          setIsDrawerOpen(false);
          setDrawerInitialEdit({ lineId: null, mode: null });
          setKioskStep("checkout");
        }}
        onStockLimitError={(name, max) =>
          warning(
            "Cantidad no disponible",
            buildStockLimitMessage({
              productName: name,
              attemptedQty: (Number(max) || 0) + 1,
              maxOrderableQty: Number(max) || 0
            })
          )
        }
        isDrinkProduct={isDrinkProduct}
        resolveDrinkImage={resolveDrinkImage}
        initialEditLineId={drawerInitialEdit.lineId}
        initialEditMode={drawerInitialEdit.mode}
      />
    </Suspense>
  ) : null;

  // ═══════════════════════════════════════════════════════════════════════════
  // VISTA DEDICADA 1: PERSONALIZACIÓN DE PRODUCTO A PANTALLA COMPLETA (como /producto/:id)
  // ═══════════════════════════════════════════════════════════════════════════
  if (kioskStep === "product" && customizingProduct) {
    return (
      <div className="min-h-full w-full bg-[#faf8f8] dark:bg-gray-950 flex flex-col">
        {/* Sub-barra superior fija con regreso al menú y resumen rápido del pedido */}
        <div className="sticky top-0 z-20 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-gray-800 px-3 sm:px-5 lg:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleCloseProductView}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800 border border-slate-200/80 dark:border-gray-700/80 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al menú</span>
            </button>
            <span className="h-4 w-px bg-slate-200 dark:bg-gray-800 hidden sm:block shrink-0" />
            <span className="text-xs font-semibold text-slate-500 dark:text-gray-400 hidden sm:inline shrink-0">
              Menú del Mostrador
            </span>
            <span className="text-slate-300 dark:text-gray-700 hidden sm:inline">›</span>
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {sanitizeBrandProductName(stripEmojis(customizingProduct.nombre))}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenDrawerAtItem(null, null)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-800 dark:text-gray-100 text-xs font-bold transition cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-[#d2414c]" />
              <span>Pedido ({totalCartItems})</span>
              {total > 0 && (
                <span className="hidden sm:inline font-black tabular-nums text-[#d2414c] dark:text-red-400">
                  · {formatCOP(total)}
                </span>
              )}
            </button>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setKioskStep("checkout")}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white text-xs font-extrabold transition cursor-pointer"
              >
                <span>Ir a cobrar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="w-full max-w-[1960px] mx-auto px-3 sm:px-5 lg:px-6 py-3 sm:py-4 flex-1">
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-[#d2414c] border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <FastFoodProductModal
              key={customizingProduct.id || customizingProduct.idProducto}
              asPage={true}
              isOpen={true}
              onClose={handleCloseProductView}
              producto={customizingProduct}
              ficha={customizingFicha}
              productosList={productos}
              fichasMap={fichasCache}
              allAdiciones={allAdiciones}
              allBebidas={allBebidas}
              editingCartItem={editingCartItemObj}
              externalCartItems={cart}
              onSwitchProduct={handleOpenCustomize}
              onConfirm={handleModalConfirm}
              mode="pos"
            />
          </Suspense>
        </div>

        {sharedCartDrawer}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VISTA DEDICADA 2: FINALIZAR VENTA / COBRO EN CAJA A PANTALLA COMPLETA (2 COLUMNAS)
  // ═══════════════════════════════════════════════════════════════════════════
  if (kioskStep === "checkout") {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-full w-full flex items-center justify-center p-10">
              <div className="w-8 h-8 border-4 border-[#d2414c] border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <PosCheckoutModal
            asPage={true}
            isOpen={true}
            onClose={() => setKioskStep("catalog")}
            onOpenCartDrawer={() => handleOpenDrawerAtItem(null, null)}
            cart={cart}
            subtotal={subtotal}
            descuento={descuento}
            total={total}
            onConfirm={handleConfirmCheckout}
            loading={loading}
            fichasByProduct={fichasCache}
            fichasByVariant={fichasByVariant}
            fichasLoaded={fichasLoaded}
          />
        </Suspense>
        {sharedCartDrawer}
      </>
    );
  }

  return (
    <div className="relative min-h-full w-full bg-[#faf8f8] dark:bg-gray-950 flex flex-col select-none pb-24 lg:pb-0">
      {/* ═══════════════════════════════════════════════════════════════════
          LAYOUT DE MOSTRADOR (ESCRITORIO LG+):
          [Categorías] + [Buscador + Catálogo] + [Panel Pedido Fijo Derecha]
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="w-full flex-1 flex flex-col lg:flex-row gap-3.5 p-3 sm:p-4 items-stretch">
        {/* Área Izquierda/Central: Categorías + Buscador + Catálogo */}
        <div className="flex-1 min-w-0 flex flex-col md:flex-row gap-3 items-stretch md:items-start">
          <KioskCategoryRail
            categorias={categorias}
            categoriaActiva={categoriaActiva}
            onSelectCategoria={setCategoriaActiva}
            eventCount={eventProductsCount}
          />

          <section className="flex-1 min-w-0 flex flex-col">
            {/* Barra superior de búsqueda rápida + encabezado de categoría */}
            <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
                  {searchTerm.trim()
                    ? `Resultados para "${searchTerm.trim()}"`
                    : categoriaActiva === null
                      ? "Menú del Mostrador"
                      : categoriaActiva === "eventos"
                        ? "Promociones y Eventos"
                        : stripEmojis(
                            categorias.find(
                              (c) => (c.id || c.idCategoriaProducto) === categoriaActiva
                            )?.nombre || "Menú"
                          )}
                </h2>
                <span className="text-[11px] font-bold text-slate-500 dark:text-gray-400 bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                  {loading ? "…" : visibleProducts.length}
                </span>
              </div>

              {/* Buscador instantáneo para el cajero */}
              <div className="relative w-full sm:w-72 md:w-80 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar plato, bebida, combo..."
                  className="w-full pl-9 pr-8 py-2 bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-800 rounded-xl text-xs sm:text-[13px] font-medium text-slate-900 dark:text-gray-100 placeholder:text-slate-400 outline-none focus:border-slate-900 dark:focus:border-slate-400 transition shadow-2xs"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-gray-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Banner compacto de eventos (oculto mientras busca para no estorbar) */}
            {!searchTerm.trim() && (
              loading ? (
                <div className="w-full h-32 rounded-2xl mb-3 bg-slate-200/70 dark:bg-gray-800/60 animate-pulse" />
              ) : (
                <KioskPromoCarousel
                  productos={productos}
                  onSelectProduct={handleOpenCustomize}
                />
              )
            )}

            {/* Grilla de productos */}
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5">
                {[...Array(8)].map((_, i) => (
                  <div
                    key={i}
                    className="rounded-2xl overflow-hidden bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 animate-pulse min-h-[240px] flex flex-col justify-between"
                  >
                    <div className="w-full aspect-[16/10] bg-gray-100 dark:bg-gray-800" />
                    <div className="p-3.5 space-y-2.5">
                      <div className="h-4 bg-gray-100 dark:bg-gray-800 rounded w-3/4" />
                      <div className="h-6 bg-gray-100 dark:bg-gray-800 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : visibleProducts.length === 0 ? (
              <div className="w-full py-12 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-gray-800 bg-white dark:bg-gray-900 text-center p-6">
                <Utensils className="w-9 h-9 text-slate-300 dark:text-gray-600 mb-2" />
                <p className="text-sm font-extrabold text-slate-700 dark:text-gray-200">
                  {searchTerm.trim()
                    ? `No hay coincidencias para "${searchTerm.trim()}"`
                    : "No hay productos en esta categoría"}
                </p>
                {searchTerm.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    className="mt-2.5 px-3.5 py-1.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white text-xs font-bold cursor-pointer transition"
                  >
                    Ver todo el menú
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5">
                {visibleProducts.map((p) => {
                  const pid = Number(p.id || p.idProducto);
                  return (
                    <KioskProductCard
                      key={pid}
                      producto={p}
                      inCartQty={inCartByProductId.get(pid) || 0}
                      onSelect={handleOpenCustomize}
                    />
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* ═══════════════════════════════════════════════════════════════════
            COLUMNA DERECHA FIJA (ESCRITORIO LG+): PANEL DE PEDIDO EN MOSTRADOR
           ═══════════════════════════════════════════════════════════════════ */}
        <aside
          aria-label="Pedido actual en mostrador"
          className="hidden lg:flex lg:flex-col w-[330px] xl:w-[360px] shrink-0 lg:sticky lg:top-3 lg:h-[calc(100dvh-5.5rem)] bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/80 dark:border-gray-800 shadow-[0_1px_3px_rgba(28,25,26,0.04)] overflow-hidden"
        >
          {/* Header del pedido */}
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#d2414c]/10 dark:bg-red-950/60 text-[#d2414c] dark:text-red-400 flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-black text-slate-900 dark:text-white truncate">
                    Pedido actual
                  </h2>
                  {totalCartItems > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 dark:bg-[#d2414c] text-white text-[10.5px] font-extrabold tabular-nums">
                      {totalCartItems}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {cart.length > 0 && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenDrawerAtItem(null, null)}
                  title="Abrir vista ampliada del pedido"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-800 transition cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Ampliar</span>
                </button>

                {/* Botón Vaciar discreto con confirmación en 2 pasos */}
                <div ref={clearSidebarRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setConfirmClearSidebar((p) => !p)}
                    title="Vaciar pedido"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      confirmClearSidebar
                        ? "bg-slate-100 dark:bg-gray-800 text-slate-900 dark:text-white"
                        : "text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-gray-800"
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  {confirmClearSidebar && (
                    <div
                      role="dialog"
                      aria-label="Confirmar vaciado de pedido"
                      className="absolute right-0 top-full mt-1.5 z-40 w-56 rounded-xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 shadow-xl p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-150"
                    >
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                        ¿Vaciar pedido actual?
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-gray-400 leading-snug">
                        Se quitarán {totalCartItems} {totalCartItems === 1 ? "producto" : "productos"}.
                      </p>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmClearSidebar(false)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 text-[11px] font-bold cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearCart();
                            setConfirmClearSidebar(false);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#d2414c] hover:bg-[#bf3742] text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          Sí, vaciar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Lista de ítems del pedido */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-gray-800 flex items-center justify-center text-slate-400 mb-3">
                  <ShoppingCart className="w-7 h-7" />
                </div>
                <p className="text-sm font-extrabold text-slate-800 dark:text-gray-200">
                  Pedido vacío
                </p>
                <p className="text-xs text-slate-500 dark:text-gray-400 mt-1 leading-relaxed">
                  Selecciona productos del catálogo para agregar al mostrador. Puedes personalizar toppings, quitar insumos o separar unidades.
                </p>
              </div>
            ) : (
              cart.map((item) => {
                const lineKey = item.uiLineId || item.cartItemId;
                const isItemDrink = isDrinkProduct(item);
                const adds = Array.isArray(item.adiciones) ? item.adiciones : [];
                const addsUnit = adds.reduce(
                  (s, a) => s + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
                  0
                );
                const lineTotal = ((Number(item.precio) || 0) + addsUnit) * (Number(item.cantidad) || 1);
                const removedList = Array.isArray(item.ingredientesRemovidos)
                  ? item.ingredientesRemovidos
                  : [];
                const thumbImg = isItemDrink
                  ? resolveDrinkImage(item)
                  : item.imagen
                    ? getOptimizedImageUrl(item.imagen, 120)
                    : "";

                return (
                  <div
                    key={lineKey}
                    className="rounded-xl border border-slate-200/85 dark:border-gray-800 bg-slate-50/50 dark:bg-gray-800/40 p-2.5 space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-11 h-11 rounded-lg bg-white dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 overflow-hidden shrink-0 flex items-center justify-center">
                        {thumbImg ? (
                          <img
                            src={thumbImg}
                            alt={item.nombre}
                            width="44"
                            height="44"
                            loading="lazy"
                            decoding="async"
                            className={`w-full h-full ${isItemDrink ? "object-contain p-1" : "object-cover"}`}
                          />
                        ) : (
                          <FoodIconBadge name={item.nombre} size={20} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <h4 className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
                            {sanitizeBrandProductName(item.nombre)}
                          </h4>
                          <button
                            type="button"
                            onClick={() => removeItem(lineKey)}
                            aria-label={`Quitar ${item.nombre}`}
                            className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          {item.splitUnitId && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 text-[9.5px] font-extrabold">
                              <Split className="w-2.5 h-2.5" /> Unidad separada
                            </span>
                          )}
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-gray-400 tabular-nums">
                            {formatCOP((Number(item.precio) || 0) + addsUnit)} c/u
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Pills de adiciones, ingredientes removidos y nota */}
                    {(adds.length > 0 || removedList.length > 0 || item.observacion) && (
                      <div className="flex flex-wrap gap-1">
                        {adds.map((a, aIdx) => (
                          <span
                            key={`ad-${aIdx}`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 text-[10px] font-bold"
                          >
                            +{Number(a.cantidad || 1) > 1 ? `${a.cantidad}x ` : ""}
                            {a.nombre}
                          </span>
                        ))}
                        {removedList.map((rem, rIdx) => (
                          <span
                            key={`rem-${rIdx}`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200/80 dark:border-red-900/60 text-[10px] font-bold"
                          >
                            <Ban className="w-2.5 h-2.5 shrink-0" />
                            Sin {rem}
                          </span>
                        ))}
                        {item.observacion && (
                          <span className="text-[10.5px] text-amber-700 dark:text-amber-300 italic truncate max-w-full">
                            Nota: {item.observacion}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Controles: stepper + Editar / Toppings + subtotal */}
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-gray-700/60">
                      <div className="flex items-center gap-1.5">
                        <div className="inline-flex items-center bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-lg p-0.5">
                          <button
                            type="button"
                            onClick={() => decrement(lineKey)}
                            aria-label="Restar unidad"
                            className="w-6 h-6 rounded-md hover:bg-slate-100 dark:hover:bg-gray-800 flex items-center justify-center text-slate-700 dark:text-gray-200 cursor-pointer"
                          >
                            <Minus className="w-3 h-3 stroke-[2.75]" />
                          </button>
                          <span className="w-6 text-center text-xs font-black text-slate-900 dark:text-white tabular-nums">
                            {item.cantidad}
                          </span>
                          <button
                            type="button"
                            onClick={() => increment(lineKey)}
                            aria-label="Sumar unidad"
                            className="w-6 h-6 rounded-md hover:bg-slate-100 dark:hover:bg-gray-800 flex items-center justify-center text-slate-700 dark:text-gray-200 cursor-pointer"
                          >
                            <Plus className="w-3 h-3 stroke-[2.75]" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenDrawerAtItem(lineKey, "dish")}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 hover:border-slate-400 text-[10.5px] font-bold text-slate-700 dark:text-gray-200 transition cursor-pointer"
                          title={isItemDrink ? "Cambiar tamaño o sabor" : "Editar variantes, ingredientes, notas o separar unidad"}
                        >
                          <Pencil className="w-2.5 h-2.5" />
                          <span>{isItemDrink ? "Tamaño/Sabor" : "Editar"}</span>
                        </button>

                        {!isItemDrink && allAdiciones.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleOpenDrawerAtItem(lineKey, "toppings")}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 hover:border-[#d2414c]/60 text-[10.5px] font-bold text-slate-700 dark:text-gray-200 transition cursor-pointer"
                            title="Personalizar toppings / adiciones"
                          >
                            <Sliders className="w-2.5 h-2.5 text-[#d2414c]" />
                            <span>Toppings</span>
                          </button>
                        )}
                      </div>

                      <span className="text-xs font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                        {formatCOP(lineTotal)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}

            {/* Recomendados rápidos para acompañar (sin marcas externas) */}
            {cart.length > 0 && complementosOrden.length > 0 && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-gray-800 space-y-1.5">
                <p className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-gray-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#d2414c]" />
                  <span>Sugerir acompañamiento</span>
                </p>
                <div className="space-y-1.5">
                  {complementosOrden.slice(0, 3).map((comp) => (
                    <div
                      key={comp.id || comp.idProducto}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-800/60 border border-slate-200/80 dark:border-gray-800"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-bold text-slate-800 dark:text-gray-100 truncate">
                          {sanitizeBrandProductName(comp.nombre)}
                        </p>
                        <p className="text-[10.5px] font-extrabold text-[#d2414c] dark:text-red-400 tabular-nums">
                          {formatCOP(comp.precio)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleQuickAddComplemento(comp)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-900 hover:text-white dark:bg-gray-700 dark:hover:bg-[#d2414c] text-slate-800 dark:text-gray-100 text-[11px] font-extrabold transition cursor-pointer shrink-0"
                      >
                        + Agregar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Resumen y botón principal de cobro */}
          <div className="p-3.5 bg-slate-50/80 dark:bg-gray-900 border-t border-slate-200/85 dark:border-gray-800 space-y-2.5 shrink-0">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold text-slate-600 dark:text-gray-400">
                Total del pedido ({totalCartItems})
              </span>
              <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
                {formatCOP(total)}
              </span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => setKioskStep("checkout")}
              className="w-full py-3.5 px-4 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-gray-800 dark:disabled:text-gray-500 text-white font-extrabold text-sm shadow-md shadow-[#d2414c]/20 disabled:shadow-none transition flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed active:scale-[0.99]"
            >
              <span>Cobrar / Finalizar Venta</span>
              <span className="inline-flex items-center gap-1 bg-black/15 px-2.5 py-0.5 rounded-lg text-xs font-black tabular-nums">
                <span>{formatCOP(total)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </aside>
      </div>

      {/* Barra inferior fija solo en móvil/tablet (< lg) con confirmación inline */}
      <KioskBottomBar
        totalItems={totalCartItems}
        total={total}
        onOpenReview={() => handleOpenDrawerAtItem(null, null)}
        onCancelOrder={handleResetKiosk}
        isBouncing={isCartBouncing}
      />

      {sharedCartDrawer}
    </div>
  );
}

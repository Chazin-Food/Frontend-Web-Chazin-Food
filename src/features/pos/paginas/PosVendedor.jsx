import React, { useMemo, useState, useEffect, useCallback, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChefHat,
  ArrowLeft,
  Sparkles,
  Utensils,
  ShoppingBag
} from "lucide-react";
import usePOS from "../hooks/usePOS";
import KioskPromoCarousel from "../components/KioskPromoCarousel";
import KioskCategoryRail from "../components/KioskCategoryRail";
import KioskProductCard from "../components/KioskProductCard";
import KioskBottomBar from "../components/KioskBottomBar";
const KioskOrderReviewModal = lazy(() => import("../components/KioskOrderReviewModal"));
const PosCheckoutModal = lazy(() => import("../components/PosCheckoutModal"));
const KioskConfirmation = lazy(() => import("../components/KioskConfirmation"));
const KioskCancelConfirmModal = lazy(() => import("../components/KioskCancelConfirmModal"));
const FastFoodProductModal = lazy(() => import("@/shared/components/ui/FastFoodProductModal"));
import { adicionesService } from "@/features/compras/servicios/adicionesService";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { stripEmojis } from "@/shared/utils/foodEmojiUtils";
import { isEventActiveInColombia } from "@/shared/utils/dateUtils";
import { buildStockLimitMessage } from "@/shared/utils/stockLimitUtils";
export default function PosVendedor() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { warning, error: notifyError } = useNotifications();

  const rawRol = typeof user?.rol === "object" ? user?.rol?.nombre : user?.rol;
  const userRol = String(rawRol || "").toLowerCase().trim();
  const isAdmin = userRol === "administrador" || userRol === "admin" || user?.idRol === 1;

  const {
    categorias,
    productos,
    categoriaActiva,
    setCategoriaActiva,
    cart,
    addProduct,
    updateCartItem,
    increment,
    decrement,
    removeItem,
    clearCart,
    subtotal,
    descuento,
    total,
    submitOrder,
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

  // Kiosk State: Inicia directamente en "catalog" (sección de crear venta)
  const [kioskStep, setKioskStep] = useState("catalog");
  const [orderMode, setOrderMode] = useState("Comer aquí"); // "Comer aquí" | "Para llevar"

  // Product Customization Modal (FastFoodProductModal anterior con mise en place, adiciones, gaseosas y reseñas)
  const [customizingProduct, setCustomizingProduct] = useState(null);
  const [customizingFicha, setCustomizingFicha] = useState(null);
  const [editingCartIndex, setEditingCartIndex] = useState(null);
  const [allAdiciones, setAllAdiciones] = useState([]);
  const [fichasCache, setFichasCache] = useState({});

  // Review & Checkout Modals
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);

  // Animation bounce feedback
  const [isCartBouncing, setIsCartBouncing] = useState(false);

  // Result of completed order
  const [lastCreatedOrder, setLastCreatedOrder] = useState(null);
  const [lastOrderData, setLastOrderData] = useState(null);

  // Load additions
  useEffect(() => {
    adicionesService
      .getAdiciones()
      .then((res) => {
        if (Array.isArray(res)) {
          setAllAdiciones(
            res.filter(
              (a) => a.estado === 1 || a.estado === "Activo" || a.estado === undefined
            )
          );
        }
      })
      .catch((err) => console.warn("Error cargando adiciones en POS:", err));
  }, []);

  // Bebidas para combos y acompañantes
  const allBebidas = useMemo(() => {
    return (productos || []).filter((p) => {
      const cat = String(p.categoria || p.categoriaNombre || "").toLowerCase();
      const name = String(p.nombre || "").toLowerCase();
      return (
        cat.includes("bebida") ||
        cat.includes("gaseos") ||
        cat.includes("refresco") ||
        name.includes("gaseosa") ||
        name.includes("agua")
      );
    });
  }, [productos]);

  // Total items in cart
  const totalCartItems = useMemo(() => {
    return cart.reduce((acc, it) => acc + (it.cantidad || 1), 0);
  }, [cart]);

  // Count active event products
  const eventProductsCount = useMemo(() => {
    const nowMs = Date.now();
    return (productos || []).filter((p) => {
      const evts = Array.isArray(p.eventos) ? p.eventos : [];
      return evts.some((e) => isEventActiveInColombia(e, nowMs));
    }).length;
  }, [productos]);

  // Filter products by selected category
  const visibleProducts = useMemo(() => {
    const nowMs = Date.now();
    const list = (productos || []).filter((p) => {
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
      const prodName = (p.nombre || "").toLowerCase().trim();

      const pCatId = Number(p.idCategoriaProducto || p.categoriaId || (typeof p.categoria === "number" ? p.categoria : 0));
      const targetCatId = Number(categoriaActiva);
      const matchCatId = categoriaActiva !== null && pCatId > 0 && pCatId === targetCatId;
      const matchCatName = Boolean(
        catName &&
        prodCatName &&
        (prodCatName === catName ||
          prodCatName.includes(catName) ||
          catName.includes(prodCatName))
      );

      return matchCatId || matchCatName;
    });

    // Priorizar productos con eventos de primero
    return [...list].sort((a, b) => {
      const aEvts = Array.isArray(a.eventos) ? a.eventos : [];
      const bEvts = Array.isArray(b.eventos) ? b.eventos : [];
      const aHasEvent = aEvts.some((e) => isEventActiveInColombia(e, nowMs));
      const bHasEvent = bEvts.some((e) => isEventActiveInColombia(e, nowMs));
      if (aHasEvent && !bHasEvent) return -1;
      if (!aHasEvent && bHasEvent) return 1;
      return 0;
    });
  }, [productos, categoriaActiva, categorias]);

  // Open FastFoodProductModal (el modal anterior completo)
  const handleOpenCustomize = async (producto) => {
    const prodStock = Number(producto?.stock !== undefined ? producto.stock : 0);
    const isAgotado = Boolean(producto?.agotado || prodStock <= 0 || producto?.estado === "Inactivo" || producto?.estado === 0);
    if (isAgotado) {
      warning(
        "Producto agotado por el momento",
        `El producto "${producto?.nombre || "seleccionado"}" está agotado en este momento y no está disponible.`
      );
      return;
    }
    setCustomizingProduct(producto);
    const prodId = producto.id || producto.idProducto;
    if (fichasCache[prodId]) {
      setCustomizingFicha(fichasCache[prodId]);
      return;
    }

    try {
      const f = await fichasTecnicasService.getFichaByProducto(prodId);
      if (f) {
        setFichasCache((prev) => ({ ...prev, [prodId]: f }));
        setCustomizingFicha(f);
      } else {
        setCustomizingFicha(null);
      }
    } catch (e) {
      console.warn("No se pudo cargar ficha técnica para producto:", prodId);
      setCustomizingFicha(null);
    }
  };

  // Confirm product customization from FastFoodProductModal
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
    esVarianteDeEvento
  }) => {
    const resolvedIsBase = Boolean(esVarianteBase ?? producto.esVarianteBase);
    const displayName = producto.nombrePersonalizado || producto.nombre;
    const normalizedItemPayload = {
      productoId: producto.idProducto || producto.id,
      varianteId: resolvedIsBase ? (producto.idVarianteBase || producto.idVariante || null) : (producto.idVariante || producto.id || producto.idProducto),
      esVarianteBase: resolvedIsBase,
      varianteNombre: resolvedIsBase ? null : (varianteNombre || producto.varianteNombre || null),
      varianteDescripcion: resolvedIsBase ? null : (varianteDescripcion || producto.varianteDescripcion || null),
      varianteEspecificaciones: resolvedIsBase ? null : (varianteEspecificaciones || producto.varianteEspecificaciones || null),
      varianteCambios: (!resolvedIsBase && Array.isArray(varianteCambios || producto.varianteCambios)) ? (varianteCambios || producto.varianteCambios) : [],
      esVarianteDeEvento: Boolean(!resolvedIsBase && (esVarianteDeEvento || producto.esVarianteDeEvento)),
      nombre: displayName,
      precio: producto.precio,
      adiciones: (adiciones || []).map((a) => ({
        idAdicion: a.idAdicion || a.id,
        id: a.idAdicion || a.id,
        nombre: a.nombre,
        precio: Number(a.precio || 0),
        cantidad: Number(a.cantidad || 1),
        imagen: a.imagen || ""
      })),
      observacion,
      ingredientesRemovidos: Array.isArray(ingredientesRemovidos) ? ingredientesRemovidos : [],
      personalizaciones: personalizaciones || {},
      cantidad: Number(cantidad) || 1,
      stock: producto.stock,
      is2x1Promo: Boolean(producto.is2x1Promo),
      cantidadCocina: producto.cantidadCocina || (producto.is2x1Promo ? (Number(cantidad) || 1) * 2 : (Number(cantidad) || 1))
    };

    const wasEditing = editingCartIndex !== null;
    if (wasEditing) {
      updateCartItem(editingCartIndex, normalizedItemPayload);
    } else {
      const addRes = addProduct(normalizedItemPayload);
      if (addRes && addRes.success === false) return;
    }

    let comboCfg = producto.configuracionCombo;
    if (typeof comboCfg === "string") {
      try { comboCfg = JSON.parse(comboCfg); } catch (e) { comboCfg = null; }
    }
    const isComboProd = Boolean(comboCfg?.esCombo);
    const requiredDrinks = isComboProd ? (Number(comboCfg.cantidadBebidas) || 1) : 0;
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
            varianteId: b.id || b.idProducto,
            nombre: isComboProd ? `${b.nombre} (Bebida Extra)` : b.nombre,
            precio: Number(b.precio || 0),
            adiciones: [],
            observacion: isComboProd ? `Bebida extra de ${displayName}` : `Acompañante de ${displayName}`,
            cantidad: isComboProd ? extraQty : qty,
            stock: b.stock
          });
        }
      }
    }

    setEditingCartIndex(null);
    setCustomizingProduct(null);
    setCustomizingFicha(null);

    // Bouncing animation on cart
    setIsCartBouncing(true);
    setTimeout(() => setIsCartBouncing(false), 600);
    if (wasEditing) {
      setIsReviewOpen(true);
    }
  };

  const handleOpenEditCartItem = (idx) => {
    const item = cart[idx];
    if (!item) return;
    const prod = (productos || []).find((p) => Number(p.id || p.idProducto) === Number(item.productoId));
    if (!prod) {
      warning("Producto no disponible", "Este producto ya no se encuentra activo en el catálogo.");
      return;
    }
    setIsReviewOpen(false);
    setEditingCartIndex(idx);
    handleOpenCustomize(prod);
  };

  // Complete checkout via PosCheckoutModal (modal de pago anterior)
  const handleConfirmCheckout = async (checkoutData) => {
    try {
      const res = await submitOrder({
        ...checkoutData,
        tipoEntrega: "En Mesa",
        empaqueParaLlevar: false
      });
      setLastCreatedOrder(res);
      setLastOrderData(checkoutData);
      setIsCheckoutOpen(false);
      setIsReviewOpen(false);
      setKioskStep("confirmation");
    } catch (err) {
      console.error("Error al registrar venta en POS:", err);
      const msg = err?.response?.data?.message || err?.message || "No se pudo registrar la venta.";
      notifyError("No se pudo procesar la venta", msg);
    }
  };

  // Reset after order completion
  const handleResetKiosk = useCallback(() => {
    clearCart();
    setOrderMode("Comer aquí");
    setKioskStep("catalog");
    setLastCreatedOrder(null);
    setLastOrderData(null);
    setIsReviewOpen(false);
    setIsCheckoutOpen(false);
    setIsCancelConfirmOpen(false);
  }, [clearCart]);

  // Staff discrete exit handler (volver a gestión de ventas)
  const handleStaffExit = () => {
    navigate("/ventas/gestion-ventas");
  };

  // Step 2: Confirmation Screen
  if (kioskStep === "confirmation") {
    const orderNumber =
      lastCreatedOrder?.codigoPedido ||
      lastCreatedOrder?.numeroVenta ||
      lastCreatedOrder?.codigo ||
      lastCreatedOrder?.data?.codigoPedido ||
      lastCreatedOrder?.data?.numeroVenta ||
      lastCreatedOrder?.data?.codigo ||
      (lastCreatedOrder?.idVenta ? `VEN-${String(lastCreatedOrder.idVenta).slice(-4).padStart(4, "0")}` : "VEN-0042");

    return (
      <Suspense fallback={<div className="min-h-full w-full flex items-center justify-center p-8"><div className="w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin" /></div>}>
        <KioskConfirmation
          orderId={orderNumber}
          orderData={lastOrderData}
          onReset={handleResetKiosk}
        />
      </Suspense>
    );
  }

  // Step 1: Catalog & Ordering Screen (Entra de una vez a crear venta)
  return (
    <div className="relative min-h-full w-full bg-[#FAFAFA] dark:bg-gray-950 flex flex-col justify-between select-none pb-24 sm:pb-28">
      {/* Main Kiosk Area: Horizontal Categories (< md) / Vertical Category Rail (md+) + Products Grid */}
      <div className="w-full flex-1 flex flex-col md:flex-row gap-3 sm:gap-4 p-3 sm:p-4 lg:p-5 items-stretch md:items-start">
        {/* Category Rail (horizontal scrollable bar on mobile, sticky left rail on md+) */}
        <KioskCategoryRail
          categorias={categorias}
          categoriaActiva={categoriaActiva}
          onSelectCategoria={setCategoriaActiva}
          eventCount={eventProductsCount}
        />

        {/* Right / Center Products Content Area */}
        <section className="flex-1 min-w-0 flex flex-col">
          {/* Top Promo Carousel or Skeleton */}
          {loading ? (
            <div className="w-full h-36 sm:h-48 rounded-2xl sm:rounded-3xl mb-4 bg-gray-100 dark:bg-gray-800/60 animate-pulse border-2 border-gray-200/50 dark:border-gray-700/40" />
          ) : (
            <KioskPromoCarousel
              productos={productos}
              onSelectProduct={handleOpenCustomize}
            />
          )}

          {/* Products Grid */}
          <div className="flex-1">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg sm:text-2xl font-black text-gray-900 dark:text-gray-100 tracking-tight truncate">
                {categoriaActiva === null
                  ? "Todos los Productos"
                  : categoriaActiva === "eventos"
                  ? "Promociones y Ofertas"
                  : stripEmojis(categorias.find((c) => (c.id || c.idCategoriaProducto) === categoriaActiva)?.nombre || "Menú")}
              </h2>
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-2.5 sm:px-3 py-1 rounded-full shrink-0">
                {loading ? "Cargando..." : `${visibleProducts.length} ${visibleProducts.length === 1 ? "producto" : "productos"}`}
              </span>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-4">
                {[...Array(8)].map((_, i) => (
                  <div
                    key={i}
                    className="rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 bg-white dark:bg-gray-900 border-2 border-gray-100 dark:border-gray-800 animate-pulse flex flex-col justify-between min-h-[240px] sm:min-h-[310px]"
                  >
                    <div className="w-full h-28 sm:h-44 rounded-xl sm:rounded-2xl bg-gray-100 dark:bg-gray-800" />
                    <div className="mt-2.5 sm:mt-3 flex-1 flex flex-col justify-between">
                      <div className="h-4 sm:h-5 bg-gray-100 dark:bg-gray-800 rounded-lg w-3/4 mb-2" />
                      <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
                        <div className="h-5 sm:h-6 bg-gray-100 dark:bg-gray-800 rounded-lg w-1/3" />
                        <div className="h-7 w-14 sm:w-16 bg-gray-100 dark:bg-gray-800 rounded-xl" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : visibleProducts.length === 0 ? (
              <div className="w-full py-12 sm:py-16 flex flex-col items-center justify-center rounded-2xl sm:rounded-3xl border-2 border-dashed border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-center p-6">
                <Utensils className="w-10 h-10 sm:w-12 sm:h-12 text-gray-300 dark:text-gray-600 mb-2" />
                <p className="text-base sm:text-lg font-black text-gray-700 dark:text-gray-200">No hay productos en esta categoría</p>
                <p className="text-xs sm:text-sm font-semibold text-gray-400 dark:text-gray-500 mt-1">Selecciona otra categoría para continuar</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-4">
                {visibleProducts.map((p) => (
                  <KioskProductCard
                    key={p.id || p.idProducto}
                    producto={p}
                    onSelect={handleOpenCustomize}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Fixed Bottom Bar: Cart item count, total, "Ver mi pedido" and "Cancelar pedido" */}
      <KioskBottomBar
        totalItems={totalCartItems}
        total={total}
        orderMode={orderMode}
        onOpenReview={() => setIsReviewOpen(true)}
        onCancelOrder={() => setIsCancelConfirmOpen(true)}
        isBouncing={isCartBouncing}
      />

      {/* Modal anterior completo: FastFoodProductModal (mise en place, adiciones, gaseosas y reseñas) */}
      {Boolean(customizingProduct) && (
        <Suspense fallback={null}>
          <FastFoodProductModal
            isOpen={Boolean(customizingProduct)}
            onClose={() => {
              setEditingCartIndex(null);
              setCustomizingProduct(null);
              setCustomizingFicha(null);
            }}
            producto={customizingProduct}
            ficha={customizingFicha}
            productosList={productos}
            fichasMap={fichasCache}
            allAdiciones={allAdiciones}
            allBebidas={allBebidas}
            editingCartItem={
              editingCartIndex !== null && cart[editingCartIndex]
                ? {
                    ...cart[editingCartIndex],
                    cartItemId: `pos-${editingCartIndex}`,
                    idProducto: cart[editingCartIndex].productoId,
                    idVariante: cart[editingCartIndex].varianteId,
                    observaciones: cart[editingCartIndex].observacion || "",
                    observacion: cart[editingCartIndex].observacion || ""
                  }
                : null
            }
            onConfirm={handleModalConfirm}
            mode="pos"
          />
        </Suspense>
      )}

      {/* Order Review Modal "Mi Pedido" */}
      {isReviewOpen && (
        <Suspense fallback={null}>
          <KioskOrderReviewModal
            isOpen={isReviewOpen}
            onClose={() => setIsReviewOpen(false)}
            cart={cart}
            orderMode={orderMode}
            onChangeOrderMode={setOrderMode}
            onIncrement={increment}
            onDecrement={decrement}
            onRemoveItem={removeItem}
            onEditItem={handleOpenEditCartItem}
            subtotal={subtotal}
            descuento={descuento}
            total={total}
            onProceedToCheckout={() => {
              setIsReviewOpen(false);
              setIsCheckoutOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Modal de Pago: PosCheckoutModal (clientes, fidelidad, pago en efectivo y cálculo de vuelto) */}
      {isCheckoutOpen && (
        <Suspense fallback={null}>
          <PosCheckoutModal
            isOpen={isCheckoutOpen}
            onClose={() => setIsCheckoutOpen(false)}
            cart={cart}
            subtotal={subtotal}
            descuento={descuento}
            total={total}
            onConfirm={handleConfirmCheckout}
            loading={loading}
          />
        </Suspense>
      )}

      {/* Cancel Confirmation Modal */}
      {isCancelConfirmOpen && (
        <Suspense fallback={null}>
          <KioskCancelConfirmModal
            isOpen={isCancelConfirmOpen}
            onClose={() => setIsCancelConfirmOpen(false)}
            onConfirmCancel={() => {
              setIsCancelConfirmOpen(false);
              handleResetKiosk();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  ShoppingCart,
  X,
  Plus,
  Trash2,
  Search,
  Sliders,
  Check,
  Flame,
  Sparkles,
  Ban,
  Truck,
  Lock,
  ArrowRight,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Pencil,
  ChefHat,
  RefreshCw,
  FileText,
  Split,
  AlertTriangle,
  Store
} from "lucide-react";
import { FoodIcon, FoodIconBadge, EventoTag } from "@/shared/components/ui/FoodIcon";
import QuantityStepperInput, { AdicionAvatar } from "@/shared/components/ui/QuantityStepperInput";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { getOrderableStockLimit } from "@/shared/utils/stockLimitUtils";
import {
  resolveComboDrinkConfig,
  getComboDrinkAvailability,
  mergeComboDrinksList,
  formatComboDrinksObservation
} from "@/shared/utils/comboDrinkUtils";
import {
  buildCatalogInventoryIndex,
  computeLiveAvailableStock,
  analyzeCartSharedConflicts
} from "@/shared/utils/sharedInventoryUtils";
import {
  resolveAdicionUnitMeta,
  resolveAdicionMaxPortions,
  getAdicionQuantityInCart,
  resolveValidAdicionImage,
  resolveDishTotalAdicionesCap,
  computeEffectiveAdicionMaxPerDish,
  sanitizeDishAdicionesList
} from "@/shared/utils/adicionUtils";
import {
  canChangeCartDrinkSize,
  detectCartDrinkSizeId,
  detectDrinkFlavorProfile,
  getCartDrinkSizeOptions,
  buildUpdatedDrinkCartItem,
  getAlternativeDrinksPreview,
  getCartDishVariantOptions,
  isCartVariantOptionActive,
  formatDishCartNameWithVariant,
  getCartDishRemovableIngredients,
  resolveCatalogDishPrice
} from "@/shared/utils/cartItemEditUtils";
import {
  analyzeKitchenObservation,
  extractAllDishInsumosForValidation,
  mergeRemovedIngredientNames
} from "@/shared/utils/observationInsumoUtils";

/**
 * Clasifica cada topping/adición en una categoría gastronómica clara
 * para evitar saturación visual y reducir el scroll dentro del carrito.
 */
export function classifyToppingCategory(adicion) {
  const raw = `${adicion?.nombre || ""} ${adicion?.categoria || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (
    /\b(salsa|suero|guacamole|tartara|bbq|barbecue|mostaza|heinz|mayo|mayonesa|ajo|pina|rosada|miel|chipotle|showy|aderezo|vinagreta|picante liquido)\b/.test(
      raw
    )
  ) {
    return "salsas";
  }

  if (
    /\b(carne|res|tocineta|bacon|salchicha|pollo|crispy|chorizo|jamon|queso|cheddar|mozzarella|parmesano|suizo|suiza|huevo|costilla|cerdo|lomito|proteina)\b/.test(
      raw
    )
  ) {
    return "proteinas_quesos";
  }

  return "acompanamientos";
}

const TOPPING_CATEGORY_TABS = [
  { id: "todos", label: "Todos" },
  { id: "proteinas_quesos", label: "Proteínas y quesos" },
  { id: "salsas", label: "Salsas" },
  { id: "acompanamientos", label: "Acompañamientos" }
];

const DRINK_FLAVOR_FILTER_TABS = [
  { id: "todas", label: "Todas" },
  { id: "clasicas", label: "Colas y clásicas" },
  { id: "frutales", label: "Frutales Postobón" },
  { id: "sin_azucar_agua", label: "0% Azúcar y agua" }
];

const QUICK_KITCHEN_NOTES = [
  "Término bien cocido",
  "Término 3/4",
  "Salsas aparte",
  "Poco picante",
  "Sin sal adicional",
  "Partir a la mitad"
];

const formatCOP = (value) => `$${Math.round(Number(value || 0)).toLocaleString("es-CO")}`;

function formatPriceDelta(diff) {
  const rounded = Math.round(Number(diff || 0));
  if (rounded === 0) return { label: "Mismo precio", tone: "neutral" };
  if (rounded > 0) return { label: `+${formatCOP(rounded)}`, tone: "up" };
  return { label: `-${formatCOP(Math.abs(rounded))}`, tone: "down" };
}

function extractPreservedComboDrinkObs(item) {
  const raw = String(item?.observaciones || item?.observacion || "");
  if (!raw) return "";
  return raw
    .split("•")
    .map((s) => s.trim())
    .filter((s) => s.toLowerCase().includes("bebida"))
    .join(" • ");
}

function extractCustomNoteText(item) {
  const raw = String(item?.observaciones || item?.observacion || "");
  if (!raw) return "";
  return raw
    .split(/•|,/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s &&
        !/^sin\s+/i.test(s) &&
        !/^presentaci[oó]n:/i.test(s) &&
        !/bebida/i.test(s)
    )
    .join(", ");
}

function composeFoodItemNotes(removedList = [], customNote = "", preservedDrinkObs = "") {
  const sinLabels = removedList.map((ing) => `Sin ${String(ing).toLowerCase()}`);
  const cleanCustom = String(customNote || "").trim();
  const personalizaciones = cleanCustom ? [...sinLabels, cleanCustom] : [...sinLabels];
  const obsParts = [];
  if (preservedDrinkObs) obsParts.push(preservedDrinkObs);
  if (sinLabels.length > 0) obsParts.push(sinLabels.join(", "));
  if (cleanCustom) obsParts.push(cleanCustom);
  const observaciones = obsParts.join(" • ");
  return { personalizaciones, observaciones };
}

/**
 * Carrito de Compras Amplio Split-Panel ("Tu Carrito") de Chazin Food.
 *  - Separación real garantizada (`splitUnitId`) para que una unidad separada nunca se vuelva a fusionar.
 *  - En modo "Separar 1 diferente" permite elegir Receta + Adiciones/Toppings exclusivos + Cambiar plato + Notas chef
 *    antes de crear la unidad separada, o separar directamente desde Toppings en 1 clic.
 */
export function CartDrawer({
  isOpen,
  onClose,
  cart = [],
  productosCatalogo = [],
  fichasMap = {},
  fichasDefault = {},
  onEnsureFicha,
  foodAdiciones = [],
  complementosOrden = [],
  clientSubtotal = 0,
  discountPercent = 0,
  clientDiscountMonto = 0,
  totalCheckout = 0,
  updateQuantity,
  updateItemAdiciones,
  replaceCartItem,
  removeFromCart,
  clearCart,
  getProductQuantityInCart,
  onAddComplemento,
  onProceedToCheckout,
  onAutoAdjustCartStock,
  onStockLimitError,
  isDrinkProduct,
  resolveDrinkImage,
  complementosRef,
  onScrollComplementos,
  mode = "cliente",
  initialEditLineId = null,
  initialEditMode = null
}) {
  const isPosMode = mode === "pos";
  const [editingCartToppingsLineId, setEditingCartToppingsLineId] = useState(null);
  const [editingCartDishLineId, setEditingCartDishLineId] = useState(null);
  const [activeDishEditTab, setActiveDishEditTab] = useState("receta"); // "receta" | "adiciones_split" | "cambiar_plato" | "notas"
  const [activeDrinkFlavorFilter, setActiveDrinkFlavorFilter] = useState("todas");
  const [drinkSplitByLineId, setDrinkSplitByLineId] = useState({});
  // Borrador dedicado para configurar una unidad separada con su propia receta, adiciones y notas
  const [splitDishDraft, setSplitDishDraft] = useState(null);
  const [splitToppingSearch, setSplitToppingSearch] = useState("");
  const [splitToppingCat, setSplitToppingCat] = useState("todos");
  const [dishCategoryFilter, setDishCategoryFilter] = useState("misma");
  const [dishSwitchSearch, setDishSwitchSearch] = useState("");
  const [kitchenNoteDrafts, setKitchenNoteDrafts] = useState({});
  const [inlineFeedback, setInlineFeedback] = useState(null); // { lineId, message }
  const [comboDrinkPrompt, setComboDrinkPrompt] = useState(null); // { lineKey, delta, requiredCount, selectedDrinks: [] }
  const [toppingSearch, setToppingSearch] = useState("");
  const [activeToppingCat, setActiveToppingCat] = useState("todos");
  const [confirmClearCart, setConfirmClearCart] = useState(false);
  const [undoToppingsSnapshot, setUndoToppingsSnapshot] = useState(null);
  const [toppingLimitHint, setToppingLimitHint] = useState("");
  const itemRefs = useRef({});
  const clearPopoverRef = useRef(null);
  const catalogInventoryIndex = useMemo(
    () => buildCatalogInventoryIndex(productosCatalogo),
    [productosCatalogo]
  );
  const cartSharedConflicts = useMemo(
    () => analyzeCartSharedConflicts(cart, catalogInventoryIndex),
    [cart, catalogInventoryIndex]
  );

  useEffect(() => {
    if (!confirmClearCart) return;
    const handleOutsideClick = (event) => {
      if (clearPopoverRef.current && !clearPopoverRef.current.contains(event.target)) {
        setConfirmClearCart(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === "Escape") setConfirmClearCart(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [confirmClearCart]);

  useEffect(() => {
    if (!inlineFeedback) return;
    const timer = setTimeout(() => setInlineFeedback(null), 3200);
    return () => clearTimeout(timer);
  }, [inlineFeedback]);

  useEffect(() => {
    if (!isOpen || !initialEditLineId) return;
    if (initialEditMode === "toppings") {
      setEditingCartDishLineId(null);
      setSplitDishDraft(null);
      setEditingCartToppingsLineId(initialEditLineId);
    } else if (initialEditMode === "dish") {
      setEditingCartToppingsLineId(null);
      setSplitDishDraft(null);
      setActiveDishEditTab("receta");
      setEditingCartDishLineId(initialEditLineId);
    }
    const timer = setTimeout(() => {
      itemRefs.current[initialEditLineId]?.scrollIntoView?.({
        behavior: "smooth",
        block: "nearest"
      });
    }, 120);
    return () => clearTimeout(timer);
  }, [isOpen, initialEditLineId, initialEditMode]);

  const totalUnits = useMemo(
    () => cart.reduce((acc, it) => acc + Number(it.cantidad || 1), 0),
    [cart]
  );

  const promoSavingsTotal = useMemo(() => {
    return cart.reduce((acc, it) => {
      const orig = Number(it.precioOriginal || 0);
      const curr = Number(it.precio || 0);
      if (orig > curr && curr > 0) {
        return acc + (orig - curr) * Number(it.cantidad || 1);
      }
      return acc;
    }, 0);
  }, [cart]);

  const activeDrinkCatalog = useMemo(() => {
    if (!Array.isArray(productosCatalogo)) return [];
    return productosCatalogo.filter((p) => {
      if (!isDrinkProduct?.(p)) return false;
      const st = Number(p?.stock !== undefined ? p.stock : p?.stockActual ?? 0);
      const expired = Boolean(p?.vencido || p?.tieneInsumoVencido || p?.motivoAgotado === "INSUMO_VENCIDO");
      const inactive = expired || p?.agotado || st <= 0 || p?.estado === "Inactivo" || p?.estado === 0;
      return !inactive;
    });
  }, [productosCatalogo, isDrinkProduct]);

  const activeFoodCatalog = useMemo(() => {
    if (!Array.isArray(productosCatalogo)) return [];
    return productosCatalogo.filter((p) => {
      if (isDrinkProduct?.(p)) return false;
      const st = Number(p?.stock !== undefined ? p.stock : p?.stockActual ?? 0);
      const expired = Boolean(p?.vencido || p?.tieneInsumoVencido || p?.motivoAgotado === "INSUMO_VENCIDO");
      const inactive = expired || p?.agotado || st <= 0 || p?.estado === "Inactivo" || p?.estado === 0;
      return !inactive;
    });
  }, [productosCatalogo, isDrinkProduct]);

  if (!isOpen) return null;

  const isAnyStudioOpen = Boolean(editingCartToppingsLineId || editingCartDishLineId || comboDrinkPrompt);

  const handleCloseDrawer = () => {
    setEditingCartToppingsLineId(null);
    setEditingCartDishLineId(null);
    setComboDrinkPrompt(null);
    setSplitDishDraft(null);
    setDishSwitchSearch("");
    setToppingSearch("");
    setActiveToppingCat("todos");
    setConfirmClearCart(false);
    setInlineFeedback(null);
    onClose?.();
  };

  const scrollCardIntoView = (lineId) => {
    setTimeout(() => {
      itemRefs.current[lineId]?.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }, 75);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs cursor-pointer animate-in fade-in duration-200"
      onClick={handleCloseDrawer}
    >
      <aside
        aria-label="Tu Carrito de Compras"
        className={`bg-[#f6f7f9] dark:bg-gray-950 w-full ${
          cart.length > 0
            ? "sm:max-w-[96vw] lg:max-w-[1240px] xl:max-w-[1420px] 2xl:max-w-[1540px]"
            : "max-w-lg"
        } h-[100dvh] pb-safe shadow-2xl flex flex-col border-l border-slate-200/80 dark:border-gray-800 animate-in slide-in-from-right duration-300 cursor-default transition-[max-width]`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ═══ 1. ENCABEZADO AMPLIO, CLARO Y CON JERARQUÍA ═══ */}
        <header className="px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4 bg-white dark:bg-gray-900 border-b border-slate-200/80 dark:border-gray-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#d2414c]/10 dark:bg-red-950/60 text-[#d2414c] dark:text-red-400 border border-[#d2414c]/15 flex items-center justify-center shrink-0">
              <ShoppingCart className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.25]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg sm:text-xl lg:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  {isPosMode ? "Pedido en Mostrador" : "Tu Carrito de Compras"}
                </h2>
                {totalUnits > 0 && (
                  <span className="text-xs bg-slate-900 dark:bg-[#d2414c] text-white font-extrabold px-3 py-0.5 rounded-full shrink-0 tabular-nums">
                    {cart.length} {cart.length === 1 ? "ítem" : "ítems"} · {totalUnits} {totalUnits === 1 ? "und." : "unds."}
                  </span>
                )}
                {totalUnits > 0 && (
                  <span className="hidden md:inline-flex items-center text-xs bg-red-50 dark:bg-red-950/40 text-[#d2414c] dark:text-red-300 border border-red-200/80 dark:border-red-900/50 font-extrabold px-3 py-0.5 rounded-full shrink-0 tabular-nums">
                    Total actual: {formatCOP(totalCheckout)}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-[13px] text-slate-500 dark:text-gray-400 hidden sm:block mt-0.5">
                {totalUnits > 0
                  ? isPosMode
                    ? "Revisa cantidades, precios unitarios, subtotales y personalizaciones antes de cobrar en caja"
                    : "Revisa tus platos, precios unitarios, toppings y subtotales en una vista clara antes de pagar"
                  : isPosMode
                    ? "Agrega productos desde el catálogo del mostrador"
                    : "Tu orden artesanal comienza aquí"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {cart.length > 0 && (
              <button
                type="button"
                onClick={handleCloseDrawer}
                className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isPosMode ? "Volver al menú" : "Seguir comprando"}</span>
              </button>
            )}

            {cart.length > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="hidden md:block h-5 w-px bg-slate-200/90 dark:bg-gray-800"
                />
                <div ref={clearPopoverRef} className="relative">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={confirmClearCart}
                    onClick={() => setConfirmClearCart((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition cursor-pointer ${
                      confirmClearCart
                        ? "bg-slate-100 dark:bg-gray-800 text-slate-900 dark:text-white"
                        : "text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 dark:text-gray-500 dark:hover:text-gray-300 dark:hover:bg-gray-800/70"
                    }`}
                    title="Vaciar carrito"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Vaciar</span>
                  </button>

                  {confirmClearCart && (
                    <div
                      role="dialog"
                      aria-label="Confirmar vaciado de carrito"
                      className="absolute right-0 top-full mt-2 z-40 w-64 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 shadow-xl p-3.5 space-y-3 animate-in fade-in zoom-in-95 duration-150"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                          ¿Vaciar tu carrito?
                        </p>
                        <p className="text-[11.5px] text-slate-600 dark:text-gray-400 leading-snug">
                          Se quitarán {totalUnits}{" "}
                          {totalUnits === 1 ? "producto" : "productos"} de tu pedido actual.
                        </p>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmClearCart(false)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 text-xs font-bold cursor-pointer transition"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearCart?.();
                            setConfirmClearCart(false);
                            setEditingCartToppingsLineId(null);
                            setEditingCartDishLineId(null);
                            setSplitDishDraft(null);
                            setUndoToppingsSnapshot(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white text-xs font-extrabold cursor-pointer transition"
                        >
                          Sí, vaciar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={handleCloseDrawer}
              aria-label="Cerrar carrito de compras"
              className="w-10 h-10 ml-0.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 flex items-center justify-center transition cursor-pointer"
              title="Cerrar carrito"
            >
              <X className="w-5 h-5 stroke-[2.25]" />
            </button>
          </div>
        </header>

        {/* ═══ 2. CONTENIDO SPLIT-PANEL (2 COLUMNAS EN LG+) ═══ */}
        {cart.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center space-y-4">
            <div className="w-20 h-20 bg-white dark:bg-gray-900 border border-slate-200/80 dark:border-gray-800 rounded-3xl shadow-xs flex items-center justify-center text-[#d2414c] dark:text-red-400">
              <ShoppingCart className="w-9 h-9 stroke-[1.75]" />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                Tu carrito está vacío
              </p>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-gray-400 leading-relaxed">
                Descubre nuestras hamburguesas artesanales, perros calientes especiales, salchipapas gourmet y combos.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCloseDrawer}
              className="px-6 py-3 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white text-xs sm:text-sm font-extrabold shadow-sm transition cursor-pointer active:scale-95"
            >
              Explorar el menú
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12">
            {/* ══════════════════════════════════════════════════════════════════
                COLUMNA IZQUIERDA (LG: 8 COLS): LIENZO AMPLIO DE PLATOS Y TOPPINGS
               ══════════════════════════════════════════════════════════════════ */}
            <div className="flex-1 lg:col-span-7 xl:col-span-8 overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-4 scrollbar-thin">
              {/* Barra de columnas y contexto visual en escritorio */}
              <div className="hidden sm:flex items-center justify-between px-4 py-2 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200/80 dark:border-gray-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                <span>Producto, precio unitario y personalización</span>
                <div className="flex items-center gap-6">
                  <span>Cantidad y acciones</span>
                  <span className="min-w-[100px] text-right">Subtotal línea</span>
                </div>
              </div>
              {/* Banner contextual de conflictos de ingredientes compartidos (solo visible cuando el carrito excede stock real) */}
              {cartSharedConflicts.hasConflicts && (
                <div
                  role="alert"
                  className="p-3.5 sm:p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/90 dark:border-amber-700/60 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-extrabold text-amber-950 dark:text-amber-100 leading-snug">
                          {cartSharedConflicts.affectedProducts.length} producto(s) exceden ingredientes compartidos
                        </p>
                        <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90 leading-snug mt-0.5">
                          Haz clic en un producto para ir directo a reducir su cantidad o ajusta todo automáticamente al stock real:
                        </p>
                      </div>
                    </div>
                    {typeof onAutoAdjustCartStock === "function" && (
                      <button
                        type="button"
                        onClick={onAutoAdjustCartStock}
                        className="shrink-0 py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[11px] transition cursor-pointer"
                      >
                        Ajustar al stock real
                      </button>
                    )}
                  </div>

                  {/* Lista compacta de ingredientes en conflicto y los productos involucrados */}
                  <ul className="space-y-1 max-h-36 overflow-y-auto pr-1 scrollbar-thin">
                    {cartSharedConflicts.conflicts.map((c) => (
                      <li
                        key={c.idInsumo}
                        className="px-2.5 py-1.5 rounded-xl bg-white/85 dark:bg-gray-900/65 border border-amber-200/80 dark:border-amber-800/50 text-[11px] space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 dark:text-gray-100 truncate">
                            {c.insumoNombre}
                          </span>
                          <span className="shrink-0 tabular-nums font-semibold text-amber-800 dark:text-amber-300">
                            Disp: {c.stockVigente} {c.unidad} · Req: {c.requerido} {c.unidad}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-slate-600 dark:text-gray-400 leading-snug">
                          <span className="font-semibold text-amber-900/90 dark:text-amber-300/90">
                            En conflicto:{" "}
                          </span>
                          {c.productos.map((p) => `${p.cantidad}x ${sanitizeBrandProductName(p.nombre)}`).join(", ")}
                        </p>
                      </li>
                    ))}
                  </ul>

                  {/* Etiquetas clicables para saltar directo a cada producto afectado */}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {cartSharedConflicts.affectedProducts.map((aff) => (
                      <button
                        key={aff.lineKey}
                        type="button"
                        onClick={() => scrollCardIntoView(aff.lineKey)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-gray-900 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300/90 dark:border-amber-700/70 text-[11px] font-bold transition cursor-pointer"
                      >
                        <span className="tabular-nums text-amber-700 dark:text-amber-400">{aff.cantidad}x</span>
                        <span className="truncate max-w-[190px]">{sanitizeBrandProductName(aff.nombre)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {cart.map((item, index) => {
                const lineKey = item.uiLineId || item.cartItemId || `${item.id}-${index}`;
                const lineSharedConflicts = cartSharedConflicts.conflictsByLineKey.get(lineKey) || [];
                const prodId = item.idProducto || item.id;
                const prodStock = Number(item.stock !== undefined ? item.stock : 0);
                const totalInCartForProd =
                  getProductQuantityInCart?.(item) ?? item.cantidad;
                const isPromoEvent = Boolean(
                  item.esPromocionEvento || (item.isEvento && Boolean(item.eventoInfo?.nombre))
                );
                const currentAdds = Array.isArray(item.adiciones) ? item.adiciones : [];
                const additionsUnit = currentAdds.reduce(
                  (sum, a) => sum + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
                  0
                );
                const totalToppingsUnits = currentAdds.reduce(
                  (sum, a) => sum + (Number(a.cantidad) || 1),
                  0
                );
                const baseItemPrice = Number(item.precio) || 0;
                const unitPriceWithAdds = baseItemPrice + additionsUnit;
                const lineTotalPrice = unitPriceWithAdds * (Number(item.cantidad) || 1);

                const isItemDrink = Boolean(isDrinkProduct?.(item));
                const drinkProfile = isItemDrink ? detectDrinkFlavorProfile(item) : null;
                const drinkCanChangeSize = isItemDrink && canChangeCartDrinkSize(item, productosCatalogo);
                const currentDrinkSizeId = isItemDrink ? detectCartDrinkSizeId(item) : "400ml";
                const drinkSizeOptions = drinkCanChangeSize
                  ? getCartDrinkSizeOptions(item, productosCatalogo)
                  : [];
                const activeDrinkSizeMeta = drinkSizeOptions.find(
                  (o) => o.id === currentDrinkSizeId
                );

                const isEditingThisItem =
                  editingCartToppingsLineId === lineKey &&
                  !isItemDrink &&
                  foodAdiciones.length > 0;
                const isEditingDishInline = editingCartDishLineId === lineKey;

                const shouldSplitDrink =
                  isItemDrink &&
                  Number(item.cantidad || 1) > 1 &&
                  Boolean(drinkSplitByLineId[lineKey]);

                const isSplitFoodMode =
                  !isItemDrink &&
                  isEditingDishInline &&
                  Number(item.cantidad || 1) > 1 &&
                  splitDishDraft?.lineKey === lineKey;

                const liveCatalogProd =
                  (Array.isArray(productosCatalogo)
                    ? productosCatalogo.find(
                        (p) => String(p?.id || p?.idProducto) === String(prodId)
                      )
                    : null) || item;
                const itemFicha =
                  fichasMap?.[prodId] ||
                  fichasDefault?.[prodId] ||
                  liveCatalogProd?.fichaTecnica ||
                  null;

                const dishVariantOptions =
                  !isItemDrink && !isPromoEvent
                    ? getCartDishVariantOptions(liveCatalogProd, item)
                    : [];

                const effectiveVariantOpt = isSplitFoodMode
                  ? dishVariantOptions.find((v) => v.key === splitDishDraft.variantKey) ||
                    dishVariantOptions[0] ||
                    null
                  : dishVariantOptions.find((v) => isCartVariantOptionActive(item, v)) ||
                    dishVariantOptions[0] ||
                    null;

                const dishRemovableIngredients = !isItemDrink
                  ? getCartDishRemovableIngredients(
                      liveCatalogProd,
                      itemFicha,
                      effectiveVariantOpt && !effectiveVariantOpt.esVarianteBase
                        ? effectiveVariantOpt
                        : null
                    )
                  : [];

                const dishAllInsumos = !isItemDrink
                  ? (() => {
                      const fromFicha = extractAllDishInsumosForValidation(
                        liveCatalogProd,
                        itemFicha,
                        effectiveVariantOpt && !effectiveVariantOpt.esVarianteBase
                          ? effectiveVariantOpt
                          : null,
                        fichasMap
                      );
                      if (fromFicha.length > 0) return fromFicha;
                      return dishRemovableIngredients.map((nombre) => ({
                        idInsumo: null,
                        nombre,
                        esencial: false,
                        dishName: liveCatalogProd?.nombre || item.nombre || ""
                      }));
                    })()
                  : [];

                const currentRemovedIngredients = Array.isArray(item.ingredientesRemovidos)
                  ? item.ingredientesRemovidos
                  : [];
                const effectiveRemovedIngredients = isSplitFoodMode
                  ? splitDishDraft.removedIngredients
                  : currentRemovedIngredients;

                const splitDraftAdds = isSplitFoodMode
                  ? Array.isArray(splitDishDraft.adiciones)
                    ? splitDishDraft.adiciones
                    : []
                  : [];
                const splitAdditionsUnit = splitDraftAdds.reduce(
                  (sum, a) => sum + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
                  0
                );
                const splitToppingsUnitsCount = splitDraftAdds.reduce(
                  (sum, a) => sum + (Number(a.cantidad) || 1),
                  0
                );

                const activeCustomNote = extractCustomNoteText(item);
                const effectiveNoteValue = isSplitFoodMode
                  ? splitDishDraft.customNote
                  : kitchenNoteDrafts[lineKey] !== undefined
                    ? kitchenNoteDrafts[lineKey]
                    : activeCustomNote;

                const inlineNoteValidation = analyzeKitchenObservation(
                  effectiveNoteValue,
                  dishAllInsumos,
                  {
                    isDrink: isItemDrink,
                    insumosLoaded: Boolean(isItemDrink || itemFicha || dishAllInsumos.length > 0),
                    scope: "item"
                  }
                );

                const hasCustomVariantActive = Boolean(
                  !isItemDrink &&
                    !item.esVarianteBase &&
                    item.varianteNombre &&
                    String(item.idVariante || "") !== "BASE"
                );
                const activeDishEditsCount =
                  currentRemovedIngredients.length +
                  (hasCustomVariantActive ? 1 : 0) +
                  (activeCustomNote ? 1 : 0);

                let displayImg = item.imagen;
                if (
                  !displayImg ||
                  typeof displayImg !== "string" ||
                  (!displayImg.startsWith("http") &&
                    !displayImg.startsWith("/") &&
                    !displayImg.startsWith("data:"))
                ) {
                  if (
                    isItemDrink ||
                    String(item.nombre || "").toLowerCase().includes("gaseosa") ||
                    String(item.nombre || "").toLowerCase().includes("coca")
                  ) {
                    displayImg = resolveDrinkImage?.(item);
                  }
                }
                const optimizedItemImg =
                  displayImg &&
                  (displayImg.startsWith("http") ||
                    displayImg.startsWith("/") ||
                    displayImg.startsWith("data:"))
                    ? getOptimizedImageUrl(displayImg, 160)
                    : "";

                const applyCartReplacement = (
                  nextItemPayload,
                  forceSplit = false,
                  feedbackText = ""
                ) => {
                  if (!replaceCartItem) return null;
                  const effectiveQty = forceSplit ? 1 : Math.max(1, Number(item.cantidad || 1));
                  const res = replaceCartItem(
                    item.uiLineId || item.cartItemId,
                    {
                      ...nextItemPayload,
                      cantidad: effectiveQty
                    },
                    { splitFromOriginal: forceSplit }
                  );
                  if (res && res.success === false) {
                    onStockLimitError?.(
                      nextItemPayload.nombre || item.nombre,
                      nextItemPayload.stock ?? prodStock
                    );
                    return null;
                  }
                  const targetUiLineId = res?.uiLineId || lineKey;
                  if (feedbackText) {
                    setInlineFeedback({
                      lineId: targetUiLineId,
                      message: feedbackText
                    });
                  }
                  if (!forceSplit && res?.uiLineId && res.uiLineId !== lineKey) {
                    if (isEditingDishInline) setEditingCartDishLineId(res.uiLineId);
                    if (isEditingThisItem) setEditingCartToppingsLineId(res.uiLineId);
                  }
                  if (forceSplit && res?.uiLineId) {
                    scrollCardIntoView(res.uiLineId);
                  }
                  return res;
                };

                // Separación inmediata desde el estudio de Toppings para editar adiciones de 1 sola unidad
                const handleQuickSplitForToppings = () => {
                  if (!replaceCartItem || Number(item.cantidad || 1) <= 1) return;
                  const res = applyCartReplacement(
                    { ...item },
                    true,
                    "Unidad separada lista: elige aquí sus toppings exclusivos"
                  );
                  if (res?.uiLineId) {
                    setEditingCartDishLineId(null);
                    setSplitDishDraft(null);
                    setEditingCartToppingsLineId(res.uiLineId);
                    scrollCardIntoView(res.uiLineId);
                  }
                };

                // ── Acciones de Bebidas Inline ──
                const handleSelectDrinkSizeInline = (opt) => {
                  if (!opt || opt.agotado || (opt.stock !== undefined && Number(opt.stock) <= 0)) return;
                  if (opt.id === currentDrinkSizeId && !shouldSplitDrink) return;
                  const updatedDrink = buildUpdatedDrinkCartItem(
                    item,
                    item,
                    opt.id,
                    productosCatalogo
                  );
                  const msg = shouldSplitDrink
                    ? `Se separó 1 botella en ${opt.label} (${formatCOP(opt.price)})`
                    : `Presentación cambiada a ${opt.label} · ${formatCOP(opt.price)}`;
                  const res = applyCartReplacement(updatedDrink, shouldSplitDrink, msg);
                  if (res && shouldSplitDrink) {
                    setDrinkSplitByLineId((prev) => ({ ...prev, [lineKey]: false }));
                  }
                };

                const handleSwitchDrinkFlavorInline = (altDrink) => {
                  if (!altDrink?.sourceProd) return;
                  const preferredSize = canChangeCartDrinkSize(altDrink.sourceProd, productosCatalogo)
                    ? currentDrinkSizeId
                    : "400ml";
                  const updatedDrink = buildUpdatedDrinkCartItem(
                    item,
                    altDrink.sourceProd,
                    preferredSize,
                    productosCatalogo
                  );
                  const msg = shouldSplitDrink
                    ? `Se separó 1 ${altDrink.baseTitle}`
                    : `Cambiada por ${updatedDrink.nombre}`;
                  const res = applyCartReplacement(updatedDrink, shouldSplitDrink, msg);
                  if (res) {
                    setDrinkSplitByLineId((prev) => ({ ...prev, [lineKey]: false }));
                    setEditingCartDishLineId(null);
                  }
                };

                // ── Acciones de Edición de Plato ──
                const buildFoodPayloadFromParams = ({
                  varOpt,
                  removedList,
                  noteText,
                  customAdiciones = null
                }) => {
                  const chosenVar = varOpt || effectiveVariantOpt;
                  const preservedDrinkObs = extractPreservedComboDrinkObs(item);
                  const { personalizaciones, observaciones } = composeFoodItemNotes(
                    removedList,
                    noteText,
                    preservedDrinkObs
                  );

                  const isBase = !chosenVar || Boolean(chosenVar.esVarianteBase);
                  const formattedDishName = formatDishCartNameWithVariant(
                    liveCatalogProd?.nombre,
                    item.nombre,
                    chosenVar
                  );
                  const nextPrice = chosenVar
                    ? Number(chosenVar.precio || item.precio)
                    : Number(item.precio);
                  const catalogRawBase = Number(liveCatalogProd?.precio || 0);

                  return {
                    ...item,
                    idVariante: isBase
                      ? liveCatalogProd?.idVarianteBase || null
                      : chosenVar.idVariante,
                    esVarianteBase: isBase,
                    varianteNombre: isBase ? null : chosenVar.nombre,
                    varianteDescripcion: isBase ? null : chosenVar.descripcion || null,
                    varianteEspecificaciones: isBase
                      ? null
                      : chosenVar.especificaciones || null,
                    esVarianteDeEvento: Boolean(!isBase && chosenVar.creadaPorEvento),
                    nombre: formattedDishName,
                    precio: nextPrice,
                    precioOriginal:
                      catalogRawBase > nextPrice ? catalogRawBase : undefined,
                    imagen:
                      (chosenVar?.imagen && String(chosenVar.imagen).trim()) ||
                      liveCatalogProd?.imagen ||
                      item.imagen,
                    adiciones:
                      customAdiciones !== null
                        ? sanitizeDishAdicionesList(customAdiciones, item)
                        : currentAdds,
                    ingredientesRemovidos: removedList,
                    personalizaciones,
                    observaciones,
                    observacion: observaciones
                  };
                };

                const activateSplitFoodMode = () => {
                  const curVar =
                    dishVariantOptions.find((v) => isCartVariantOptionActive(item, v)) ||
                    dishVariantOptions[0] ||
                    null;
                  setSplitToppingSearch("");
                  setSplitToppingCat("todos");
                  setSplitDishDraft({
                    lineKey,
                    variantKey: curVar ? curVar.key : "BASE",
                    removedIngredients: [...currentRemovedIngredients],
                    adiciones: currentAdds.map((a) => ({ ...a })),
                    customNote:
                      kitchenNoteDrafts[lineKey] !== undefined
                        ? kitchenNoteDrafts[lineKey]
                        : activeCustomNote
                  });
                };

                const deactivateSplitFoodMode = () => {
                  setSplitDishDraft(null);
                  if (activeDishEditTab === "adiciones_split") {
                    setActiveDishEditTab("receta");
                  }
                };

                const handleSelectFoodVariantInline = (varOpt) => {
                  if (!varOpt || varOpt.agotado || (varOpt.stock !== undefined && Number(varOpt.stock) <= 0)) return;
                  if (isSplitFoodMode) {
                    setSplitDishDraft((prev) => ({
                      ...prev,
                      variantKey: varOpt.key
                    }));
                    return;
                  }
                  if (isCartVariantOptionActive(item, varOpt)) return;
                  const nextPayload = buildFoodPayloadFromParams({
                    varOpt,
                    removedList: currentRemovedIngredients,
                    noteText: effectiveNoteValue
                  });
                  applyCartReplacement(
                    nextPayload,
                    false,
                    `Preparación cambiada a ${varOpt.nombre} · ${formatCOP(varOpt.precio)}`
                  );
                };

                const handleToggleIngredientInline = (ingName) => {
                  const baseList = isSplitFoodMode
                    ? splitDishDraft.removedIngredients
                    : currentRemovedIngredients;
                  const exists = baseList.some(
                    (r) => String(r).toLowerCase() === String(ingName).toLowerCase()
                  );
                  const nextRemoved = exists
                    ? baseList.filter(
                        (r) => String(r).toLowerCase() !== String(ingName).toLowerCase()
                      )
                    : [...baseList, ingName];

                  if (isSplitFoodMode) {
                    setSplitDishDraft((prev) => ({
                      ...prev,
                      removedIngredients: nextRemoved
                    }));
                    return;
                  }

                  const nextPayload = buildFoodPayloadFromParams({
                    varOpt: effectiveVariantOpt,
                    removedList: nextRemoved,
                    noteText: effectiveNoteValue
                  });
                  applyCartReplacement(
                    nextPayload,
                    false,
                    exists
                      ? `Con ${ingName.toLowerCase()} nuevamente`
                      : `Sin ${ingName.toLowerCase()} aplicado`
                  );
                };

                const handleRestoreOriginalRecipe = () => {
                  if (isSplitFoodMode) {
                    setSplitDishDraft((prev) => ({
                      ...prev,
                      removedIngredients: []
                    }));
                    return;
                  }
                  if (currentRemovedIngredients.length === 0) return;
                  const nextPayload = buildFoodPayloadFromParams({
                    varOpt: effectiveVariantOpt,
                    removedList: [],
                    noteText: effectiveNoteValue
                  });
                  applyCartReplacement(
                    nextPayload,
                    false,
                    "Receta restaurada con todos sus ingredientes"
                  );
                };

                const handleApplyKitchenNoteInline = (noteValue, showToast = false) => {
                  const cleanNote = String(noteValue || "").trim();
                  const validation = analyzeKitchenObservation(cleanNote, dishAllInsumos, {
                    isDrink: isItemDrink,
                    insumosLoaded: Boolean(isItemDrink || itemFicha || dishAllInsumos.length > 0),
                    scope: "item"
                  });
                  if (!validation.isValid) {
                    if (isSplitFoodMode) {
                      setSplitDishDraft((prev) => ({
                        ...prev,
                        customNote: noteValue
                      }));
                    } else {
                      setKitchenNoteDrafts((prev) => ({
                        ...prev,
                        [lineKey]: noteValue
                      }));
                    }
                    return;
                  }

                  const matchedNames = validation.matchedRemovable.map((m) => m.nombre);

                  if (isSplitFoodMode) {
                    setSplitDishDraft((prev) => ({
                      ...prev,
                      customNote: noteValue,
                      removedIngredients:
                        matchedNames.length > 0
                          ? mergeRemovedIngredientNames(prev.removedIngredients, matchedNames)
                          : prev.removedIngredients
                    }));
                    return;
                  }
                  setKitchenNoteDrafts((prev) => ({
                    ...prev,
                    [lineKey]: noteValue
                  }));
                  const mergedRemoved =
                    matchedNames.length > 0
                      ? mergeRemovedIngredientNames(currentRemovedIngredients, matchedNames)
                      : currentRemovedIngredients;
                  const removedChanged = mergedRemoved.length !== currentRemovedIngredients.length;
                  if (cleanNote === activeCustomNote && !removedChanged && !showToast) return;
                  const nextPayload = buildFoodPayloadFromParams({
                    varOpt: effectiveVariantOpt,
                    removedList: mergedRemoved,
                    noteText: cleanNote
                  });
                  applyCartReplacement(
                    nextPayload,
                    false,
                    showToast
                      ? matchedNames.length > 0
                        ? `Nota guardada · Sin ${matchedNames.join(", ")} aplicado`
                        : cleanNote
                          ? "Nota guardada para cocina"
                          : "Nota de cocina eliminada"
                      : ""
                  );
                };

                // Stock y límites para adiciones exclusivas dentro de "Separar 1 diferente" (sin tope artificial, solo stock vigente)
                const getSplitToppingStockInfo = (ad) => {
                  const adId = Number(ad?.idAdicion || ad?.id || ad?.idInsumo);
                  const isExpired = Boolean(ad?.vencido || ad?.motivoNoDisponible === "VENCIDO");
                  const isInactive = Boolean(
                    ad?.motivoNoDisponible === "INACTIVO" || ad?.estado === "Inactivo" || ad?.estado === 0
                  );
                  const noCtrl =
                    !isExpired &&
                    !isInactive &&
                    (ad?.controlarStock === false ||
                      String(ad?.descripcion || "").includes("[SIN_CONTROL_STOCK]"));
                  const totalPortions = isExpired || isInactive ? 0 : (noCtrl ? 999 : resolveAdicionMaxPortions(ad));
                  const usedInOtherLines = isExpired || isInactive || noCtrl
                    ? 0
                    : getAdicionQuantityInCart(cart, adId, item.cartItemId);
                  const keptOriginalUnits = Math.max(1, Number(item.cantidad || 2) - 1);
                  const oldAdInOriginal = currentAdds.find(
                    (x) => Number(x.idAdicion || x.id) === adId
                  );
                  const usedByRemainingOriginal = isExpired || isInactive || noCtrl
                    ? 0
                    : keptOriginalUnits * Number(oldAdInOriginal?.cantidad || 0);
                  const availableForSplitUnit = isExpired || isInactive
                    ? 0
                    : noCtrl
                      ? 999
                      : Math.max(0, totalPortions - usedInOtherLines - usedByRemainingOriginal);
                  const limitInfo = computeEffectiveAdicionMaxPerDish({
                    adicion: ad,
                    producto: item,
                    stockMaxPerDish: availableForSplitUnit,
                    currentAdditions: splitDraftAdds
                  });
                  return {
                    ...limitInfo,
                    stockMaxPerDish: availableForSplitUnit,
                    availableBeforeThisLine: availableForSplitUnit,
                    noCtrl,
                    isExpired,
                    isInactive
                  };
                };

                const handleToggleSplitDraftTopping = (ad) => {
                  if (!isSplitFoodMode) return;
                  setToppingLimitHint("");
                  const adId = Number(ad.idAdicion || ad.id || ad.idInsumo);
                  const exists = splitDraftAdds.some(
                    (x) => Number(x.idAdicion || x.id) === adId
                  );
                  if (!exists) {
                    const {
                      maxPerDish,
                      noCtrl,
                      stockMaxPerDish,
                      isExpired,
                      limitReason
                    } = getSplitToppingStockInfo(ad);
                    if (isExpired || limitReason === "expired") {
                      setToppingLimitHint(`"${ad.nombre}" está vencido y no puede agregarse.`);
                      return;
                    }
                    if (maxPerDish <= 0) {
                      if (!noCtrl && stockMaxPerDish <= 0) {
                        onStockLimitError?.(ad.nombre, 0);
                      }
                      return;
                    }
                  }
                  const nextAdds = exists
                    ? splitDraftAdds.filter((x) => Number(x.idAdicion || x.id) !== adId)
                    : [
                        ...splitDraftAdds,
                        {
                          idAdicion: adId,
                          nombre: ad.nombre,
                          precio: Number(ad.precio || 0),
                          cantidad: 1,
                          unidadMedida: ad.unidadMedida,
                          porcionMinimaCantidad: ad.porcionMinimaCantidad,
                          porcionMinimaUnidad: ad.porcionMinimaUnidad,
                          imagen: resolveValidAdicionImage(ad)
                        }
                      ];
                  setSplitDishDraft((prev) => ({
                    ...prev,
                    adiciones: sanitizeDishAdicionesList(nextAdds, item)
                  }));
                };

                const handleSetSplitDraftToppingQty = (ad, exactQty) => {
                  if (!isSplitFoodMode) return;
                  setToppingLimitHint("");
                  const adId = Number(ad.idAdicion || ad.id || ad.idInsumo);
                  const cleanQty = Math.floor(Number(exactQty) || 0);
                  if (cleanQty <= 0) {
                    setSplitDishDraft((prev) => ({
                      ...prev,
                      adiciones: splitDraftAdds.filter(
                        (x) => Number(x.idAdicion || x.id) !== adId
                      )
                    }));
                    return;
                  }
                  const { maxPerDish } = getSplitToppingStockInfo(ad);
                  const clamped = Math.min(Math.max(1, maxPerDish), cleanQty);
                  setSplitDishDraft((prev) => ({
                    ...prev,
                    adiciones: splitDraftAdds.map((x) =>
                      Number(x.idAdicion || x.id) === adId ? { ...x, cantidad: clamped } : x
                    )
                  }));
                };

                const handleCommitSplitFoodDraft = (openToppingsAfter = false) => {
                  if (!isSplitFoodMode) return;
                  const splitNoteTrimmed = String(splitDishDraft.customNote || "").trim();
                  const splitNoteCheck = analyzeKitchenObservation(splitNoteTrimmed, dishAllInsumos, {
                    isDrink: isItemDrink,
                    insumosLoaded: Boolean(isItemDrink || itemFicha || dishAllInsumos.length > 0),
                    scope: "item"
                  });
                  if (!splitNoteCheck.isValid) {
                    setActiveDishEditTab("notas");
                    return;
                  }
                  const chosenVar =
                    dishVariantOptions.find((v) => v.key === splitDishDraft.variantKey) ||
                    dishVariantOptions[0] ||
                    null;
                  const mergedSplitRemoved = mergeRemovedIngredientNames(
                    splitDishDraft.removedIngredients,
                    splitNoteCheck.matchedRemovable.map((m) => m.nombre)
                  );
                  const splitPayload = buildFoodPayloadFromParams({
                    varOpt: chosenVar,
                    removedList: mergedSplitRemoved,
                    noteText: splitNoteTrimmed,
                    customAdiciones: splitDraftAdds
                  });
                  const res = applyCartReplacement(
                    splitPayload,
                    true,
                    "1 unidad separada creada correctamente en tu carrito"
                  );
                  if (res?.uiLineId) {
                    setSplitDishDraft(null);
                    setEditingCartDishLineId(null);
                    if (openToppingsAfter && foodAdiciones.length > 0) {
                      setEditingCartToppingsLineId(res.uiLineId);
                    }
                    scrollCardIntoView(res.uiLineId);
                  }
                };

                const handleSwitchFoodDishInline = (nextProd) => {
                  if (!nextProd) return;
                  const nextProdId = nextProd.id || nextProd.idProducto;
                  const nextPrice = resolveCatalogDishPrice(nextProd, null);
                  const nextStock = Number(
                    nextProd.stock !== undefined ? nextProd.stock : nextProd.stockActual ?? 99
                  );
                  const sourceAdds = isSplitFoodMode ? splitDraftAdds : currentAdds;
                  const compatibleAdds = sanitizeDishAdicionesList(sourceAdds, nextProd);
                  const customNote = String(effectiveNoteValue || "").trim();
                  const { personalizaciones, observaciones } = composeFoodItemNotes(
                    [],
                    customNote,
                    ""
                  );

                  const switchedItem = {
                    id: nextProdId,
                    idProducto: nextProdId,
                    idVariante: nextProd.idVarianteBase || null,
                    esVarianteBase: true,
                    varianteNombre: null,
                    varianteDescripcion: null,
                    varianteEspecificaciones: null,
                    varianteCambios: [],
                    esVarianteDeEvento: false,
                    esPromocionEvento: false,
                    isEvento: false,
                    eventoInfo: undefined,
                    nombre: nextProd.nombre,
                    precio: nextPrice,
                    precioOriginal:
                      Number(nextProd.precio || 0) > nextPrice
                        ? Number(nextProd.precio)
                        : undefined,
                    stock: nextStock,
                    imagen: nextProd.imagen,
                    categoria: nextProd.categoriaNombre || nextProd.categoria,
                    adiciones: compatibleAdds,
                    ingredientesRemovidos: [],
                    personalizaciones,
                    observaciones,
                    observacion: observaciones
                  };

                  onEnsureFicha?.(nextProdId);
                  const msg = isSplitFoodMode
                    ? `Se separó 1 unidad como ${nextProd.nombre}`
                    : `Plato cambiado a ${nextProd.nombre}`;
                  const res = applyCartReplacement(switchedItem, isSplitFoodMode, msg);
                  if (res) {
                    setSplitDishDraft(null);
                    setEditingCartDishLineId(null);
                  }
                };

                const handleCloseDishStudio = () => {
                  if (
                    !isSplitFoodMode &&
                    kitchenNoteDrafts[lineKey] !== undefined &&
                    String(kitchenNoteDrafts[lineKey]).trim() !== activeCustomNote
                  ) {
                    handleApplyKitchenNoteInline(kitchenNoteDrafts[lineKey], false);
                  }
                  setSplitDishDraft(null);
                  setEditingCartDishLineId(null);
                };

                const alternativeDrinks =
                  isItemDrink && isEditingDishInline
                    ? getAlternativeDrinksPreview(
                        item,
                        activeDrinkCatalog,
                        currentDrinkSizeId,
                        productosCatalogo
                      ).filter(
                        (d) =>
                          activeDrinkFlavorFilter === "todas" ||
                          d.drinkGroup === activeDrinkFlavorFilter
                      )
                    : [];

                const availableDishCategories =
                  !isItemDrink && isEditingDishInline && activeDishEditTab === "cambiar_plato"
                    ? (() => {
                        const cats = new Map();
                        activeFoodCatalog.forEach((p) => {
                          const rawCat =
                            p.categoriaNombre ||
                            p.categoria?.nombre ||
                            (typeof p.categoria === "string" ? p.categoria : "");
                          const cName = String(rawCat || "").trim();
                          if (cName) cats.set(cName.toLowerCase(), cName);
                        });
                        return Array.from(cats.entries()).map(([id, label]) => ({ id, label }));
                      })()
                    : [];

                const currentDishCatLower = String(
                  liveCatalogProd?.categoriaNombre ||
                    liveCatalogProd?.categoria?.nombre ||
                    (typeof liveCatalogProd?.categoria === "string"
                      ? liveCatalogProd.categoria
                      : "")
                )
                  .toLowerCase()
                  .trim();

                const switchableFoodDishes =
                  !isItemDrink &&
                  isEditingDishInline &&
                  !isPromoEvent &&
                  activeDishEditTab === "cambiar_plato"
                    ? (() => {
                        const curCatId = Number(
                          liveCatalogProd?.idCategoriaProducto || liveCatalogProd?.categoriaId || 0
                        );
                        const q = dishSwitchSearch.trim().toLowerCase();

                        const filtered = activeFoodCatalog.filter((p) => {
                          const pid = p.id || p.idProducto;
                          if (String(pid) === String(prodId)) return false;
                          if (q && !String(p.nombre || "").toLowerCase().includes(q)) return false;
                          if (dishCategoryFilter === "todos" || q) return true;

                          const pCatId = Number(p.idCategoriaProducto || p.categoriaId || 0);
                          const pCatName = String(
                            p.categoriaNombre ||
                              p.categoria?.nombre ||
                              (typeof p.categoria === "string" ? p.categoria : "")
                          )
                            .toLowerCase()
                            .trim();

                          if (dishCategoryFilter === "misma") {
                            if (curCatId > 0 && pCatId > 0) return curCatId === pCatId;
                            if (currentDishCatLower && pCatName) {
                              return (
                                pCatName === currentDishCatLower ||
                                pCatName.includes(currentDishCatLower)
                              );
                            }
                            return true;
                          }
                          return pCatName === dishCategoryFilter;
                        });

                        if (filtered.length === 0 && dishCategoryFilter === "misma" && !q) {
                          return activeFoodCatalog.filter(
                            (p) => String(p.id || p.idProducto) !== String(prodId)
                          );
                        }
                        return filtered;
                      })()
                    : [];

                const categoryCounts =
                  isEditingThisItem || (isSplitFoodMode && activeDishEditTab === "adiciones_split")
                    ? foodAdiciones.reduce(
                        (acc, ad) => {
                          const c = classifyToppingCategory(ad);
                          acc[c] = (acc[c] || 0) + 1;
                          acc.todos += 1;
                          return acc;
                        },
                        { todos: 0, proteinas_quesos: 0, salsas: 0, acompanamientos: 0 }
                      )
                    : { todos: 0, proteinas_quesos: 0, salsas: 0, acompanamientos: 0 };

                const contextualRecommendedToppings = isEditingThisItem
                  ? (() => {
                      const selectedIds = new Set(
                        currentAdds.map((x) => Number(x.idAdicion || x.id))
                      );
                      const unselected = foodAdiciones.filter(
                        (ad) => !selectedIds.has(Number(ad.idAdicion || ad.id || ad.idInsumo))
                      );
                      const pickFrom = (catKey, keywords) =>
                        unselected.find((ad) => {
                          const c = classifyToppingCategory(ad);
                          const n = String(ad.nombre || "").toLowerCase();
                          return c === catKey && keywords.some((kw) => n.includes(kw));
                        }) || unselected.find((ad) => classifyToppingCategory(ad) === catKey);

                      const picks = [
                        pickFrom("acompanamientos", ["papa", "francesa", "aros"]),
                        pickFrom("proteinas_quesos", ["tocineta", "cheddar", "queso", "salchicha"]),
                        pickFrom("salsas", ["guacamole", "suero", "tartara", "casa", "ajo"])
                      ].filter(Boolean);

                      const unique = [];
                      const seen = new Set();
                      for (const p of picks) {
                        const pid = Number(p.idAdicion || p.id || p.idInsumo);
                        if (!seen.has(pid)) {
                          seen.add(pid);
                          unique.push(p);
                        }
                      }
                      return unique.slice(0, 3);
                    })()
                  : [];

                const normalizedQuery = toppingSearch.trim().toLowerCase();
                const visibleToppings = isEditingThisItem
                  ? foodAdiciones.filter((ad) => {
                      const matchesCat =
                        activeToppingCat === "todos" ||
                        classifyToppingCategory(ad) === activeToppingCat;
                      const matchesQuery =
                        !normalizedQuery ||
                        String(ad.nombre || "").toLowerCase().includes(normalizedQuery);
                      return matchesCat && matchesQuery;
                    })
                  : [];

                const normalizedSplitQuery = splitToppingSearch.trim().toLowerCase();
                const visibleSplitToppings =
                  isSplitFoodMode && activeDishEditTab === "adiciones_split"
                    ? foodAdiciones.filter((ad) => {
                        const matchesCat =
                          splitToppingCat === "todos" ||
                          classifyToppingCategory(ad) === splitToppingCat;
                        const matchesQuery =
                          !normalizedSplitQuery ||
                          String(ad.nombre || "").toLowerCase().includes(normalizedSplitQuery);
                        return matchesCat && matchesQuery;
                      })
                    : [];

                const applyUpdatedAdiciones = (nextAdds) => {
                  return updateItemAdiciones?.(item.uiLineId || item.cartItemId, nextAdds);
                };

                const getToppingStockInfo = (ad) => {
                  const adId = Number(ad?.idAdicion || ad?.id || ad?.idInsumo);
                  const isExpired = Boolean(ad?.vencido || ad?.motivoNoDisponible === "VENCIDO");
                  const isInactive = Boolean(
                    ad?.motivoNoDisponible === "INACTIVO" || ad?.estado === "Inactivo" || ad?.estado === 0
                  );
                  const noCtrl =
                    !isExpired &&
                    !isInactive &&
                    (ad?.controlarStock === false ||
                      String(ad?.descripcion || "").includes("[SIN_CONTROL_STOCK]"));
                  const totalPortions = isExpired || isInactive ? 0 : (noCtrl ? 999 : resolveAdicionMaxPortions(ad));
                  const usedInOtherLines = isExpired || isInactive || noCtrl
                    ? 0
                    : getAdicionQuantityInCart(cart, adId, item.cartItemId);
                  const availableBeforeThisLine = isExpired || isInactive
                    ? 0
                    : noCtrl
                      ? 999
                      : Math.max(0, totalPortions - usedInOtherLines);
                  const stockMaxPerDish = isExpired || isInactive
                    ? 0
                    : noCtrl
                      ? 999
                      : Math.floor(
                          availableBeforeThisLine / Math.max(1, Number(item.cantidad || 1))
                        );
                  const limitInfo = computeEffectiveAdicionMaxPerDish({
                    adicion: ad,
                    producto: item,
                    stockMaxPerDish,
                    currentAdditions: currentAdds
                  });
                  return {
                    ...limitInfo,
                    stockMaxPerDish,
                    availableBeforeThisLine,
                    noCtrl,
                    isExpired,
                    isInactive
                  };
                };

                const showLimitNotice = (msg) => {
                  setToppingLimitHint(msg);
                };

                const handleToggleOrAddTopping = (ad) => {
                  setUndoToppingsSnapshot(null);
                  setToppingLimitHint("");
                  const adId = Number(ad.idAdicion || ad.id || ad.idInsumo);
                  const exists = currentAdds.some((x) => Number(x.idAdicion || x.id) === adId);
                  if (!exists) {
                    const {
                      maxPerDish,
                      noCtrl,
                      stockMaxPerDish,
                      isExpired,
                      limitReason
                    } = getToppingStockInfo(ad);
                    if (isExpired || limitReason === "expired") {
                      showLimitNotice(`"${ad.nombre}" tiene su fecha de vencimiento superada y no puede agregarse.`);
                      return;
                    }
                    if (maxPerDish <= 0) {
                      if (!noCtrl && stockMaxPerDish <= 0) {
                        onStockLimitError?.(ad.nombre, 0);
                      }
                      return;
                    }
                  }
                  const nextAdds = exists
                    ? currentAdds.filter((x) => Number(x.idAdicion || x.id) !== adId)
                    : [
                        ...currentAdds,
                        {
                          idAdicion: adId,
                          nombre: ad.nombre,
                          precio: Number(ad.precio || 0),
                          cantidad: 1,
                          unidadMedida: ad.unidadMedida,
                          porcionMinimaCantidad: ad.porcionMinimaCantidad,
                          porcionMinimaUnidad: ad.porcionMinimaUnidad,
                          imagen: resolveValidAdicionImage(ad)
                        }
                      ];
                  applyUpdatedAdiciones(nextAdds);
                };

                const handleSetToppingExactQty = (ad, exactQty) => {
                  setUndoToppingsSnapshot(null);
                  setToppingLimitHint("");
                  const adId = Number(ad.idAdicion || ad.id || ad.idInsumo);
                  const cleanQty = Math.floor(Number(exactQty) || 0);
                  if (cleanQty <= 0) {
                    const nextAdds = currentAdds.filter(
                      (x) => Number(x.idAdicion || x.id) !== adId
                    );
                    applyUpdatedAdiciones(nextAdds);
                    return;
                  }
                  const { maxPerDish } = getToppingStockInfo(ad);
                  const clamped = Math.min(Math.max(1, maxPerDish), cleanQty);
                  const nextAdds = currentAdds.map((x) =>
                    Number(x.idAdicion || x.id) === adId ? { ...x, cantidad: clamped } : x
                  );
                  applyUpdatedAdiciones(nextAdds);
                };

                const handleClearAllToppingsWithUndo = () => {
                  if (currentAdds.length === 0) return;
                  const snapshotAdds = [...currentAdds];
                  applyUpdatedAdiciones([]);
                  setUndoToppingsSnapshot({
                    lineKey,
                    previousAdds: snapshotAdds,
                    count: snapshotAdds.length
                  });
                };

                const handleUndoClearToppings = () => {
                  if (!undoToppingsSnapshot) return;
                  updateItemAdiciones?.(
                    item.uiLineId || item.cartItemId,
                    undoToppingsSnapshot.previousAdds
                  );
                  setUndoToppingsSnapshot(null);
                };

                const hasUndoForThisItem =
                  undoToppingsSnapshot &&
                  undoToppingsSnapshot.lineKey === lineKey &&
                  currentAdds.length === 0;

                const visiblePersonalizaciones = (item.personalizaciones || []).filter((p) => {
                  const text = String(p || "").trim();
                  if (!text) return false;
                  if (
                    /^sabor:\s*(mega|botella|familiar|personal|400\s*ml|1\.5|2\.5)/i.test(text)
                  ) {
                    return false;
                  }
                  if (isItemDrink && /^presentaci[oó]n:/i.test(text)) {
                    return false;
                  }
                  return true;
                });

                const cardDisplayTitle = sanitizeBrandProductName(
                  isItemDrink && drinkProfile?.baseTitle ? drinkProfile.baseTitle : item.nombre
                );

                const splitPreviewPrice = isSplitFoodMode
                  ? Number(effectiveVariantOpt?.precio || baseItemPrice) + splitAdditionsUnit
                  : unitPriceWithAdds;

                return (
                  <article
                    key={lineKey}
                    ref={(el) => {
                      if (el) itemRefs.current[lineKey] = el;
                    }}
                    className={`bg-white dark:bg-gray-900 rounded-3xl border transition-all overflow-hidden ${
                      isEditingThisItem || isEditingDishInline
                        ? "border-[#d2414c]/55 dark:border-red-500/50 shadow-lg ring-1 ring-[#d2414c]/15"
                        : lineSharedConflicts.length > 0
                          ? "border-amber-400/90 dark:border-amber-600/75 shadow-sm ring-1 ring-amber-300/40 dark:ring-amber-700/35"
                          : "border-slate-200/85 dark:border-gray-800 shadow-2xs hover:border-slate-300 dark:hover:border-gray-700"
                    }`}
                  >
                    {lineSharedConflicts.length > 0 && (
                      <div className="px-4 py-1.5 bg-amber-50/95 dark:bg-amber-950/45 border-b border-amber-200/85 dark:border-amber-800/60 flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="truncate">
                          Excede stock compartido:{" "}
                          {lineSharedConflicts
                            .slice(0, 3)
                            .map((c) => c.insumoNombre)
                            .join(", ")}
                          {lineSharedConflicts.length > 3 ? ` y ${lineSharedConflicts.length - 3} más` : ""}
                        </span>
                      </div>
                    )}
                    {/* ── ZONA PRINCIPAL DE LA TARJETA: AMPLITUD VISUAL Y JERARQUÍA CLARA ── */}
                    <div className="p-4 sm:p-5 lg:p-6 flex items-start gap-4 sm:gap-5">
                      {optimizedItemImg ? (
                        <div
                          className={`w-18 h-18 sm:w-22 sm:h-22 rounded-2xl shrink-0 border border-slate-200/80 dark:border-gray-800 overflow-hidden flex items-center justify-center shadow-2xs ${
                            isItemDrink
                              ? "p-2 bg-gradient-to-b from-slate-50 to-slate-100/70 dark:from-gray-800 dark:to-gray-900"
                              : "bg-slate-100 dark:bg-gray-800"
                          }`}
                        >
                          <img
                            src={optimizedItemImg}
                            alt={item.nombre}
                            width="88"
                            height="88"
                            loading="lazy"
                            decoding="async"
                            className={`w-full h-full transition-transform duration-200 ${
                              isItemDrink ? "object-contain" : "object-cover"
                            }`}
                          />
                        </div>
                      ) : (
                        <FoodIconBadge name={item.nombre} size="lg" className="mt-0.5 shrink-0" />
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10.5px] font-black px-2 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 text-slate-500 dark:text-gray-400 tabular-nums">
                                #{index + 1}
                              </span>
                              <h3 className="font-black text-base sm:text-lg text-slate-900 dark:text-white leading-snug break-words">
                                {cardDisplayTitle}
                              </h3>
                              {Boolean(item.splitUnitId) && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200/90 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700 inline-flex items-center gap-1">
                                  <Split className="w-3 h-3 text-slate-500 dark:text-gray-400" />
                                  <span>Unidad separada</span>
                                </span>
                              )}
                              {isItemDrink && drinkProfile?.flavorBadge && (
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                                    drinkProfile.isDiet
                                      ? "bg-slate-900 text-white border-slate-800 dark:bg-gray-800 dark:border-gray-700"
                                      : "bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border-slate-200/80 dark:border-gray-700"
                                  }`}
                                >
                                  {drinkProfile.flavorBadge}
                                </span>
                              )}
                            </div>

                            {/* Desglose claro de precio unitario */}
                            <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                              {isItemDrink ? (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-slate-100/90 dark:bg-gray-800 text-slate-700 dark:text-gray-300 font-semibold">
                                  {activeDrinkSizeMeta
                                    ? `${activeDrinkSizeMeta.label} (${activeDrinkSizeMeta.servings}) · ${formatCOP(baseItemPrice)} c/u`
                                    : `Presentación personal · ${formatCOP(baseItemPrice)} c/u`}
                                </span>
                              ) : (
                                <>
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-slate-100/90 dark:bg-gray-800 text-slate-700 dark:text-gray-300 font-semibold">
                                    Base: {formatCOP(baseItemPrice)}
                                  </span>
                                  {additionsUnit > 0 && (
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50 font-bold">
                                      + Extras: {formatCOP(additionsUnit)}
                                    </span>
                                  )}
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-red-50/70 dark:bg-red-950/30 text-[#bf3742] dark:text-red-300 font-extrabold">
                                    Unitario: {formatCOP(unitPriceWithAdds)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5 shrink-0">
                            <div className="hidden sm:block text-right px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-gray-800/70 border border-slate-200/80 dark:border-gray-700/80">
                              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-gray-500">
                                Subtotal línea
                              </span>
                              <span className="block text-lg font-black text-[#d2414c] dark:text-red-400 tabular-nums leading-tight">
                                {formatCOP(lineTotalPrice)}
                              </span>
                              {Number(item.cantidad || 1) > 1 && (
                                <span className="block text-[10.5px] font-semibold text-slate-500 dark:text-gray-400 tabular-nums mt-0.5">
                                  {item.cantidad} × {formatCOP(unitPriceWithAdds)}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingThisItem) {
                                  setEditingCartToppingsLineId(null);
                                  setToppingSearch("");
                                }
                                if (isEditingDishInline) {
                                  setEditingCartDishLineId(null);
                                  setSplitDishDraft(null);
                                }
                                removeFromCart?.(item.uiLineId || item.cartItemId || item.id);
                              }}
                              aria-label={`Eliminar ${item.nombre} del carrito`}
                              className="w-9 h-9 rounded-xl text-slate-400 hover:text-[#d2414c] hover:bg-red-50 dark:hover:bg-red-950/30 border border-transparent hover:border-red-200/80 dark:hover:border-red-900/50 flex items-center justify-center transition cursor-pointer shrink-0"
                              title="Eliminar producto del carrito"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Confirmación inmediata de cambios UX */}
                        {inlineFeedback && inlineFeedback.lineId === lineKey && (
                          <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200/90 dark:border-emerald-800/70 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 animate-in fade-in duration-150">
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 stroke-[2.75] shrink-0" />
                            <span>{inlineFeedback.message}</span>
                          </div>
                        )}

                        {/* ════════════════════════════════════════════════════════════════════
                            EXPERIENCIA UX/UI INLINE DE BEBIDAS: TAMAÑO PROPORCIONAL EN 1 CLIC
                           ════════════════════════════════════════════════════════════════════ */}
                        {isItemDrink && replaceCartItem && drinkSizeOptions.length > 0 && (
                          <div className="mt-3.5 space-y-2">
                            {Number(item.cantidad || 1) > 1 && (
                              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-100/85 dark:bg-gray-800/80 border border-slate-200/75 dark:border-gray-700/80 text-[11px]">
                                <span className="font-semibold text-slate-600 dark:text-gray-300 flex items-center gap-1.5">
                                  <Split className="w-3.5 h-3.5 text-[#d2414c] shrink-0" />
                                  <span>Tienes {item.cantidad} botellas iguales:</span>
                                </span>
                                <div className="inline-flex items-center rounded-lg bg-white dark:bg-gray-900 p-0.5 border border-slate-200/90 dark:border-gray-700 font-extrabold">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrinkSplitByLineId((prev) => ({
                                        ...prev,
                                        [lineKey]: false
                                      }))
                                    }
                                    className={`px-2.5 py-0.5 rounded-md transition cursor-pointer ${
                                      !shouldSplitDrink
                                        ? "bg-slate-900 text-white dark:bg-[#d2414c]"
                                        : "text-slate-600 dark:text-gray-300"
                                    }`}
                                  >
                                    Cambiar las {item.cantidad}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrinkSplitByLineId((prev) => ({
                                        ...prev,
                                        [lineKey]: true
                                      }))
                                    }
                                    className={`px-2.5 py-0.5 rounded-md transition cursor-pointer ${
                                      shouldSplitDrink
                                        ? "bg-slate-900 text-white dark:bg-[#d2414c]"
                                        : "text-slate-600 dark:text-gray-300"
                                    }`}
                                  >
                                    Separar 1 aparte
                                  </button>
                                </div>
                              </div>
                            )}

                            <div
                              role="radiogroup"
                              aria-label={`Seleccionar tamaño para ${cardDisplayTitle}`}
                              className={`grid gap-2 sm:gap-2.5 ${
                                drinkSizeOptions.length === 2 ? "grid-cols-2" : "grid-cols-3"
                              }`}
                            >
                              {drinkSizeOptions.map((opt) => {
                                const isActiveSize = opt.id === currentDrinkSizeId;
                                const isOptSoldOut = Boolean(opt.agotado || (opt.stock !== undefined && Number(opt.stock) <= 0));
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={isActiveSize}
                                    disabled={isOptSoldOut}
                                    onClick={() => !isOptSoldOut && handleSelectDrinkSizeInline(opt)}
                                    className={`relative p-2.5 sm:px-3 sm:py-2.5 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-[68px] ${
                                      isOptSoldOut
                                        ? "bg-slate-100/80 dark:bg-gray-900/50 border-slate-200 dark:border-gray-800 text-slate-400 opacity-60 cursor-not-allowed"
                                        : isActiveSize
                                          ? "bg-slate-900 border-slate-900 text-white dark:bg-[#d2414c] dark:border-[#d2414c] shadow-sm ring-2 ring-slate-900/10 dark:ring-[#d2414c]/25 cursor-pointer active:scale-[0.98]"
                                          : "bg-slate-50/85 hover:bg-white dark:bg-gray-800/65 dark:hover:bg-gray-800 border-slate-200/90 hover:border-[#d2414c]/45 dark:border-gray-700 text-slate-900 dark:text-gray-100 cursor-pointer active:scale-[0.98]"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1 w-full">
                                      <span className="inline-flex items-center gap-1.5 min-w-0">
                                        <FoodIcon
                                          name="drink"
                                          size={opt.iconSize || 15}
                                          className={`shrink-0 ${
                                            isActiveSize && !isOptSoldOut
                                              ? "text-white"
                                              : "text-[#d2414c] dark:text-red-400"
                                          }`}
                                        />
                                        <span className="text-xs sm:text-sm font-black tracking-tight truncate">
                                          {opt.shortLabel}
                                        </span>
                                      </span>

                                      {isOptSoldOut ? (
                                        <span className="text-[9.5px] font-black uppercase px-1.5 py-0.2 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0">
                                          Agotado
                                        </span>
                                      ) : isActiveSize ? (
                                        <span className="w-4 h-4 rounded-full bg-emerald-500 dark:bg-white text-white dark:text-[#d2414c] flex items-center justify-center shrink-0">
                                          <Check className="w-2.5 h-2.5 stroke-[3.25]" />
                                        </span>
                                      ) : opt.highlightBadge ? (
                                        <span className="hidden sm:inline-block text-[9.5px] font-extrabold px-1.5 py-0.2 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 shrink-0">
                                          {opt.highlightBadge}
                                        </span>
                                      ) : null}
                                    </div>

                                    <div className="flex items-baseline justify-between gap-1 mt-1.5 w-full">
                                      <span
                                        className={`text-xs font-extrabold tabular-nums ${
                                          isActiveSize
                                            ? "text-white"
                                            : "text-[#d2414c] dark:text-red-400"
                                        }`}
                                      >
                                        {formatCOP(opt.price)}
                                      </span>
                                      <span
                                        className={`text-[10px] font-semibold truncate ${
                                          isActiveSize
                                            ? "text-slate-300 dark:text-white/85"
                                            : "text-slate-500 dark:text-gray-400"
                                        }`}
                                      >
                                        {opt.servings}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Chips espaciosos de extras activos, variante y exclusiones */}
                        {(isPromoEvent ||
                          (!isItemDrink &&
                            !item.esVarianteBase &&
                            item.varianteNombre &&
                            !String(item.nombre || "")
                              .toLowerCase()
                              .includes(String(item.varianteNombre || "").toLowerCase())) ||
                          (item.observaciones &&
                            item.observaciones.toLowerCase().includes("bebida")) ||
                          currentAdds.length > 0 ||
                          visiblePersonalizaciones.length > 0) && (
                          <div className="flex flex-wrap gap-2 mt-3">
                            {isPromoEvent && (
                              <EventoTag size="xs" />
                            )}

                            {!isItemDrink &&
                              !item.esVarianteBase &&
                              item.varianteNombre &&
                              !String(item.nombre || "")
                                .toLowerCase()
                                .includes(String(item.varianteNombre || "").toLowerCase()) && (
                                <span className="text-xs font-bold px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 border border-slate-200/80 dark:border-gray-700 inline-flex items-center gap-1.5">
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span>Variante: {item.varianteNombre}</span>
                                </span>
                              )}

                            {item.observaciones &&
                              item.observaciones.toLowerCase().includes("bebida") && (
                                <span className="text-xs font-bold px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border border-slate-200/80 dark:border-gray-700 inline-flex items-center gap-1.5">
                                  <FoodIcon
                                    name="drink"
                                    size={13}
                                    className="text-[#d2414c] shrink-0"
                                  />
                                  <span>
                                    {item.observaciones
                                      .split("•")
                                      .find((s) => s.toLowerCase().includes("bebida"))
                                      ?.trim() || item.observaciones}
                                  </span>
                                </span>
                              )}

                            {currentAdds.map((a, aIdx) => {
                              const chipAdId = Number(a.idAdicion || a.id);
                              const chipTotal =
                                (Number(a.precio) || 0) * (Number(a.cantidad) || 1);
                              const catalogAd =
                                foodAdiciones.find(
                                  (fa) => Number(fa.idAdicion || fa.id || fa.idInsumo) === chipAdId
                                ) || a;
                              const chipUnitMeta = resolveAdicionUnitMeta(
                                catalogAd,
                                a.cantidad || 1,
                                item
                              );
                              return (
                                <span
                                  key={chipAdId || aIdx}
                                  className="text-xs bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-200/90 dark:border-emerald-800/60 pl-3 pr-1.5 py-1 rounded-xl font-bold inline-flex items-center gap-1.5"
                                >
                                  <span>
                                    +{chipUnitMeta.formattedQty} · {a.nombre}{" "}
                                    <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                                      ({formatCOP(chipTotal)})
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextAdds = currentAdds.filter(
                                        (x) => Number(x.idAdicion || x.id) !== chipAdId
                                      );
                                      applyUpdatedAdiciones(nextAdds);
                                    }}
                                    aria-label={`Quitar extra ${a.nombre}`}
                                    className="w-5 h-5 rounded-md hover:bg-emerald-200/80 dark:hover:bg-emerald-800 flex items-center justify-center text-emerald-800 dark:text-emerald-200 cursor-pointer transition"
                                    title={`Quitar ${a.nombre}`}
                                  >
                                    <X className="w-3 h-3 stroke-[2.5]" />
                                  </button>
                                </span>
                              );
                            })}

                            {visiblePersonalizaciones.map((p, pIdx) => {
                              const cleanText = String(p || "").trim();
                              const isExclusion = /^sin\s+/i.test(cleanText);
                              const removedTarget = isExclusion
                                ? cleanText.replace(/^sin\s+/i, "").trim()
                                : "";
                              return (
                                <span
                                  key={pIdx}
                                  className={`text-xs pl-2.5 pr-1.5 py-1 rounded-xl font-semibold inline-flex items-center gap-1.5 border ${
                                    isExclusion
                                      ? "bg-red-50/75 dark:bg-red-950/30 text-slate-700 dark:text-gray-200 border-red-200/75 dark:border-red-900/45"
                                      : "bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 border-slate-200/80 dark:border-gray-700"
                                  }`}
                                >
                                  {isExclusion ? (
                                    <Ban className="w-3 h-3 text-[#d2414c] shrink-0" />
                                  ) : (
                                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  )}
                                  <span>{cleanText}</span>
                                  {!isItemDrink && replaceCartItem && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isExclusion && removedTarget) {
                                          const nextRemoved = currentRemovedIngredients.filter(
                                            (r) =>
                                              String(r).toLowerCase() !==
                                              removedTarget.toLowerCase()
                                          );
                                          const nextPayload = buildFoodPayloadFromParams({
                                            varOpt: effectiveVariantOpt,
                                            removedList: nextRemoved,
                                            noteText: activeCustomNote
                                          });
                                          applyCartReplacement(
                                            nextPayload,
                                            false,
                                            `Con ${removedTarget.toLowerCase()} nuevamente`
                                          );
                                        } else {
                                          setKitchenNoteDrafts((prev) => ({
                                            ...prev,
                                            [lineKey]: ""
                                          }));
                                          const nextPayload = buildFoodPayloadFromParams({
                                            varOpt: effectiveVariantOpt,
                                            removedList: currentRemovedIngredients,
                                            noteText: ""
                                          });
                                          applyCartReplacement(
                                            nextPayload,
                                            false,
                                            "Nota de preparación eliminada"
                                          );
                                        }
                                      }}
                                      aria-label={`Quitar ajuste ${cleanText}`}
                                      className="w-5 h-5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer transition"
                                      title="Restaurar"
                                    >
                                      <X className="w-3 h-3 stroke-[2.5]" />
                                    </button>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        )}

                        {/* Barra reversible al quitar todos los toppings */}
                        {hasUndoForThisItem && (
                          <div className="mt-3 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between gap-2 text-xs">
                            <span className="text-amber-900 dark:text-amber-200 font-semibold">
                              Se quitaron {undoToppingsSnapshot.count}{" "}
                              {undoToppingsSnapshot.count === 1 ? "topping" : "toppings"} de este
                              plato
                            </span>
                            <button
                              type="button"
                              onClick={handleUndoClearToppings}
                              className="inline-flex items-center gap-1 font-extrabold text-[#d2414c] dark:text-red-400 hover:underline cursor-pointer shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Deshacer</span>
                            </button>
                          </div>
                        )}

                        {/* Barra inferior ergonómica: Cantidad + Stock + Acciones contextuales (+ Subtotal en móvil) */}
                        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 px-3.5 py-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/45 border border-slate-200/70 dark:border-gray-800">
                          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                            {(() => {
                              const is2x1Line = Boolean(item.is2x1Promo);
                              const lineKitchenUnits = is2x1Line
                                ? Number(item.cantidad || 1) * 2
                                : Number(item.cantidad || 1);
                              const otherLinesUnits = Math.max(
                                0,
                                totalInCartForProd - lineKitchenUnits
                              );
                              const mrpLineInfo =
                                catalogInventoryIndex.insumoMap.size > 0
                                  ? computeLiveAvailableStock(item, cart, catalogInventoryIndex, {
                                      is2x1Promo: is2x1Line
                                    })
                                  : null;
                              const foodLiveRemainingRaw =
                                prodStock > 0
                                  ? getOrderableStockLimit({
                                      rawStock: prodStock,
                                      reservedKitchenUnits: totalInCartForProd,
                                      is2x1Promo: is2x1Line
                                    })
                                  : 0;
                              const foodLiveRemaining = mrpLineInfo
                                ? Math.min(foodLiveRemainingRaw, mrpLineInfo.maxOrderable)
                                : foodLiveRemainingRaw;
                              const foodMaxLineStockRaw =
                                prodStock > 0
                                  ? Math.max(
                                      1,
                                      getOrderableStockLimit({
                                        rawStock: prodStock,
                                        reservedKitchenUnits: otherLinesUnits,
                                        is2x1Promo: is2x1Line
                                      })
                                    )
                                  : 0;
                              const foodMaxLineStock = mrpLineInfo
                                ? Math.max(
                                    Number(item.cantidad || 1),
                                    Math.min(
                                      foodMaxLineStockRaw,
                                      Number(item.cantidad || 1) + mrpLineInfo.maxOrderable
                                    )
                                  )
                                : foodMaxLineStockRaw;
                              const comboMeta = resolveComboDrinkConfig(item);
                              const comboAvail = comboMeta.isComboWithDrinks
                                ? getComboDrinkAvailability(item, activeDrinkCatalog, cart)
                                : null;
                              const maxLineStock = comboAvail
                                ? Math.max(
                                    Number(item.cantidad || 1),
                                    Math.min(
                                      foodMaxLineStock,
                                      Number(item.cantidad || 1) + comboAvail.maxCombosByDrinks
                                    )
                                  )
                                : foodMaxLineStock;
                              const liveRemainingProd = comboAvail
                                ? Math.min(foodLiveRemaining, comboAvail.maxCombosByDrinks)
                                : foodLiveRemaining;
                              return (
                                <>
                                  <QuantityStepperInput
                                    value={item.cantidad}
                                    min={1}
                                    max={maxLineStock}
                                    allowZeroRemove={true}
                                    size="md"
                                    ariaLabel={`cantidad de ${item.nombre}`}
                                    onChange={(nextVal) => {
                                      const delta = nextVal - Number(item.cantidad || 1);
                                      if (delta === 0) return;

                                      if (delta > 0 && comboMeta.isComboWithDrinks) {
                                        const neededDrinks = delta * comboMeta.requiredDrinksPerUnit;
                                        if (!comboAvail || comboAvail.totalAvailableDrinks < neededDrinks) {
                                          setInlineFeedback({
                                            lineId: lineKey,
                                            message:
                                              "No hay bebidas disponibles en inventario para sumar más unidades de este combo."
                                          });
                                          onStockLimitError?.(item.nombre, maxLineStock);
                                          return;
                                        }
                                        setEditingCartDishLineId(null);
                                        setEditingCartToppingsLineId(null);
                                        setComboDrinkPrompt({
                                          lineKey,
                                          delta,
                                          requiredCount: neededDrinks,
                                          selectedDrinks: []
                                        });
                                        scrollCardIntoView(lineKey);
                                        return;
                                      }

                                      if (comboDrinkPrompt?.lineKey === lineKey) {
                                        setComboDrinkPrompt(null);
                                      }
                                      const res = updateQuantity?.(
                                        item.uiLineId || item.cartItemId || item.id,
                                        delta
                                      );
                                      if (res && res.success === false) {
                                        onStockLimitError?.(item.nombre, maxLineStock);
                                      }
                                    }}
                                    onRemove={() => {
                                      if (comboDrinkPrompt?.lineKey === lineKey) {
                                        setComboDrinkPrompt(null);
                                      }
                                      removeFromCart?.(
                                        item.uiLineId || item.cartItemId || item.id
                                      );
                                    }}
                                    onMaxReached={() => {
                                      if (comboMeta.isComboWithDrinks && comboAvail?.drinksExhausted) {
                                        setInlineFeedback({
                                          lineId: lineKey,
                                          message:
                                            "Sin bebidas disponibles en inventario para agregar más unidades de este combo."
                                        });
                                      }
                                      onStockLimitError?.(item.nombre, maxLineStock);
                                    }}
                                  />
                                  {prodStock > 0 && (
                                    <span
                                      className={`text-xs font-semibold px-2.5 py-1 rounded-full tabular-nums border ${
                                        liveRemainingProd === 0
                                          ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60"
                                          : liveRemainingProd <= 5
                                            ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-400 border-amber-200/70 dark:border-amber-800/50"
                                            : "bg-slate-100/90 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border-slate-200/80 dark:border-gray-700"
                                      }`}
                                    >
                                      {comboMeta.isComboWithDrinks && comboAvail?.drinksExhausted
                                        ? "Sin bebidas disp."
                                        : `${liveRemainingProd} disp.`}
                                    </span>
                                  )}
                                  {mrpLineInfo?.isSharedConstrained && mrpLineInfo?.limitingInsumo && (
                                    <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/50 px-2 py-0.5 rounded-full">
                                      Tope por {mrpLineInfo.limitingInsumo.nombre}
                                      {mrpLineInfo.limitingInsumo.competingProducts?.length > 0
                                        ? ` (en ${mrpLineInfo.limitingInsumo.competingProducts.slice(0, 2).join(", ")}${
                                            mrpLineInfo.limitingInsumo.competingProducts.length > 2
                                              ? ` y ${mrpLineInfo.limitingInsumo.competingProducts.length - 2} más`
                                              : ""
                                          })`
                                        : ""}
                                    </span>
                                  )}
                                </>
                              );
                            })()}

                            {/* Botón inline para Bebidas: Cambiar sabor/bebida */}
                            {isItemDrink && replaceCartItem && activeDrinkCatalog.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDrinkFlavorFilter("todas");
                                  setEditingCartDishLineId((prev) => {
                                    const next = prev === lineKey ? null : lineKey;
                                    if (next) scrollCardIntoView(lineKey);
                                    return next;
                                  });
                                }}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer active:scale-95 ${
                                  isEditingDishInline
                                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                                    : "bg-white hover:bg-slate-50 dark:bg-gray-800 dark:hover:bg-gray-750 text-slate-800 dark:text-gray-100 border border-slate-200/90 dark:border-gray-700 hover:border-[#d2414c]/45 shadow-2xs"
                                }`}
                              >
                                {isEditingDishInline ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                                    <span>Cerrar sabores</span>
                                  </>
                                ) : (
                                  <>
                                    <RefreshCw className="w-3.5 h-3.5 text-[#d2414c] dark:text-red-400 shrink-0" />
                                    <span>Cambiar sabor</span>
                                  </>
                                )}
                              </button>
                            )}

                            {/* Botón inline para Platos: Estudio Modular "Editar plato" */}
                            {!isItemDrink && replaceCartItem && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditingDishInline) {
                                    handleCloseDishStudio();
                                    return;
                                  }
                                  onEnsureFicha?.(prodId);
                                  setEditingCartToppingsLineId(null);
                                  setSplitDishDraft(null);
                                  setDishSwitchSearch("");
                                  setDishCategoryFilter("misma");
                                  const hasRecetaContent =
                                    dishVariantOptions.length > 0 ||
                                    dishRemovableIngredients.length > 0;
                                  setActiveDishEditTab(
                                    hasRecetaContent || isPromoEvent ? "receta" : "cambiar_plato"
                                  );
                                  setKitchenNoteDrafts((prev) => ({
                                    ...prev,
                                    [lineKey]: activeCustomNote
                                  }));
                                  setEditingCartDishLineId(lineKey);
                                  scrollCardIntoView(lineKey);
                                }}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer active:scale-95 ${
                                  isEditingDishInline
                                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                                    : "bg-white hover:bg-slate-50 dark:bg-gray-800 dark:hover:bg-gray-750 text-slate-800 dark:text-gray-100 border border-slate-200/90 dark:border-gray-700 hover:border-[#d2414c]/45 shadow-2xs"
                                }`}
                                title="Cambiar por otra hamburguesa/plato, separar unidades o ajustar receta"
                              >
                                {isEditingDishInline ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                                    <span>Cerrar edición</span>
                                  </>
                                ) : (
                                  <>
                                    <Pencil className="w-3.5 h-3.5 text-[#d2414c] dark:text-red-400 shrink-0" />
                                    <span>Editar plato</span>
                                    {activeDishEditsCount > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-slate-900 dark:bg-[#d2414c] text-white text-[10px] font-black leading-none">
                                        {activeDishEditsCount}
                                      </span>
                                    )}
                                  </>
                                )}
                              </button>
                            )}

                            {!isItemDrink && foodAdiciones.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditingDishInline) handleCloseDishStudio();
                                  setToppingSearch("");
                                  setActiveToppingCat("todos");
                                  setEditingCartToppingsLineId((prev) => {
                                    const next = prev === lineKey ? null : lineKey;
                                    if (next) scrollCardIntoView(lineKey);
                                    return next;
                                  });
                                }}
                                className={`inline-flex items-center gap-2 px-3.5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer active:scale-95 ${
                                  isEditingThisItem
                                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                                    : "bg-slate-100 hover:bg-slate-200/80 dark:bg-gray-800 dark:hover:bg-gray-750 text-slate-800 dark:text-gray-200 border border-slate-200/80 dark:border-gray-700"
                                }`}
                              >
                                {isEditingThisItem ? (
                                  <>
                                    <Check className="w-4 h-4 stroke-[2.75]" />
                                    <span>Cerrar toppings</span>
                                  </>
                                ) : (
                                  <>
                                    <Sliders className="w-4 h-4 text-[#d2414c] dark:text-red-400" />
                                    <span>Toppings</span>
                                    {totalToppingsUnits > 0 && (
                                      <span className="px-2 py-0.5 rounded-full bg-[#d2414c] text-white text-[10.5px] font-black leading-none">
                                        {totalToppingsUnits}
                                      </span>
                                    )}
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          <div className="sm:hidden text-right shrink-0 ml-auto">
                            <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                              Subtotal ítem
                            </span>
                            <span className="text-base font-black text-[#d2414c] dark:text-red-400 tabular-nums tracking-tight">
                              {formatCOP(lineTotalPrice)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ══════════════════════════════════════════════════════════════════════
                        SELECTOR OBLIGATORIO DE BEBIDA(S) INCLUIDAS AL AUMENTAR UN COMBO
                       ══════════════════════════════════════════════════════════════════════ */}
                    {comboDrinkPrompt?.lineKey === lineKey && (() => {
                      const promptComboAvail = getComboDrinkAvailability(item, activeDrinkCatalog, cart);
                      const chosenMap = new Map(
                        (comboDrinkPrompt.selectedDrinks || []).map((d) => [String(d.idProducto ?? d.id), Number(d.cantidad || 0)])
                      );
                      const chosenTotal = Array.from(chosenMap.values()).reduce((s, n) => s + n, 0);
                      const remainingSlots = Math.max(0, comboDrinkPrompt.requiredCount - chosenTotal);
                      const isComplete = chosenTotal === comboDrinkPrompt.requiredCount;

                      const adjustPromptDrink = (drinkObj, deltaDrink) => {
                        const dId = String(drinkObj.idProducto ?? drinkObj.id);
                        const curr = chosenMap.get(dId) || 0;
                        const maxForThis = Math.min(drinkObj.remainingStock, curr + remainingSlots);
                        const nextQty = Math.max(0, Math.min(maxForThis, curr + deltaDrink));
                        setComboDrinkPrompt((prev) => {
                          if (!prev || prev.lineKey !== lineKey) return prev;
                          const nextList = (prev.selectedDrinks || []).filter(
                            (d) => String(d.idProducto ?? d.id) !== dId
                          );
                          if (nextQty > 0) {
                            nextList.push({
                              id: drinkObj.id ?? drinkObj.idProducto,
                              idProducto: drinkObj.idProducto ?? drinkObj.id,
                              nombre: sanitizeBrandProductName(drinkObj.nombre),
                              cantidad: nextQty,
                              imagen: resolveDrinkImage?.(drinkObj) || drinkObj.imagen || "",
                              precio: 0
                            });
                          }
                          return { ...prev, selectedDrinks: nextList };
                        });
                      };

                      const handleConfirmComboIncrease = () => {
                        if (!isComplete) return;
                        const mergedComboDrinks = mergeComboDrinksList(
                          Array.isArray(item.bebidasDelCombo) ? item.bebidasDelCombo : [],
                          comboDrinkPrompt.selectedDrinks
                        );
                        const nextObs = formatComboDrinksObservation(
                          item.observaciones || item.observacion || "",
                          mergedComboDrinks
                        );
                        const nextQty = Number(item.cantidad || 1) + comboDrinkPrompt.delta;
                        const updatedLine = {
                          ...item,
                          isComboWithDrinks: true,
                          requiredDrinksPerUnit: promptComboAvail.requiredDrinksPerUnit || 1,
                          bebidasPermitidas: promptComboAvail.bebidasPermitidas || [],
                          cantidad: nextQty,
                          cantidadCocina: item.is2x1Promo ? nextQty * 2 : nextQty,
                          bebidasDelCombo: mergedComboDrinks,
                          observacion: nextObs,
                          observaciones: nextObs
                        };
                        const res = replaceCartItem
                          ? replaceCartItem(lineKey, updatedLine, { splitFromOriginal: false })
                          : updateQuantity?.(lineKey, comboDrinkPrompt.delta);
                        if (res && res.success === false) {
                          onStockLimitError?.(item.nombre, item.cantidad);
                          return;
                        }
                        setComboDrinkPrompt(null);
                        setInlineFeedback({
                          lineId: res?.uiLineId || lineKey,
                          message: `+${comboDrinkPrompt.delta} unidad(es) con bebida(s) incluida(s) confirmada(s)`
                        });
                      };

                      return (
                        <div className="border-t border-[#d2414c]/25 dark:border-red-900/50 bg-red-50/45 dark:bg-red-950/20 p-4 sm:p-5 space-y-3 animate-in fade-in duration-150">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div>
                              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                                <FoodIcon name="drink" size={16} className="text-[#d2414c] dark:text-red-400" />
                                <span>
                                  Elige {comboDrinkPrompt.requiredCount} bebida{comboDrinkPrompt.requiredCount > 1 ? "s" : ""} incluida{comboDrinkPrompt.requiredCount > 1 ? "s" : ""} ($0)
                                </span>
                              </h4>
                              <p className="text-[11px] text-slate-600 dark:text-gray-300 mt-0.5">
                                Para sumar +{comboDrinkPrompt.delta} unidad(es) de este combo debes seleccionar su(s) bebida(s) con stock disponible.
                              </p>
                            </div>
                            <span className={`px-2.5 py-1 rounded-full text-xs font-black ${
                              isComplete ? "bg-emerald-600 text-white" : "bg-[#d2414c] text-white"
                            }`}>
                              {chosenTotal} / {comboDrinkPrompt.requiredCount}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {promptComboAvail.eligibleDrinks.map((drk) => {
                              const dId = String(drk.idProducto ?? drk.id);
                              const picked = chosenMap.get(dId) || 0;
                              const leftForDrk = Math.max(0, drk.remainingStock - picked);
                              const exhausted = drk.remainingStock <= 0;
                              return (
                                <div
                                  key={dId}
                                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                                    picked > 0
                                      ? "border-[#d2414c] bg-white dark:bg-gray-900"
                                      : exhausted
                                      ? "border-slate-200 dark:border-gray-800 bg-slate-100/70 dark:bg-gray-900/40 opacity-60"
                                      : "border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-slate-900 dark:text-gray-100 truncate">
                                      {sanitizeBrandProductName(drk.nombre)}
                                    </p>
                                    <span className={`text-[10.5px] font-semibold ${
                                      exhausted ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"
                                    }`}>
                                      {exhausted ? "Agotado" : `Incluida ($0) · ${leftForDrk} disp.`}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {picked > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => adjustPromptDrink(drk, -1)}
                                        className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 text-slate-700 dark:text-gray-200 font-black text-xs cursor-pointer"
                                      >
                                        −
                                      </button>
                                    )}
                                    {picked > 0 && (
                                      <span className="w-5 text-center text-xs font-black text-slate-900 dark:text-white tabular-nums">
                                        {picked}
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      disabled={exhausted || leftForDrk <= 0 || remainingSlots <= 0}
                                      onClick={() => adjustPromptDrink(drk, 1)}
                                      className={`px-2.5 h-7 rounded-lg text-xs font-extrabold transition ${
                                        exhausted || leftForDrk <= 0 || remainingSlots <= 0
                                          ? "bg-slate-200 dark:bg-gray-800 text-slate-400 cursor-not-allowed"
                                          : "bg-[#d2414c] hover:bg-[#bf3742] text-white cursor-pointer"
                                      }`}
                                    >
                                      {picked > 0 ? "+" : "Elegir"}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setComboDrinkPrompt(null)}
                              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-slate-700 dark:text-gray-200 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={!isComplete}
                              onClick={handleConfirmComboIncrease}
                              className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
                                isComplete
                                  ? "bg-[#d2414c] hover:bg-[#bf3742] text-white cursor-pointer shadow-xs"
                                  : "bg-slate-300 dark:bg-gray-700 text-slate-500 dark:text-gray-400 cursor-not-allowed"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                              <span>Confirmar +{comboDrinkPrompt.delta} con bebida(s)</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {/* ══════════════════════════════════════════════════════════════════════
                        CAJÓN UX/UI DE CAMBIO DE SABOR / BEBIDA (CON PRECIO EXACTO EN TAMAÑO ACTUAL)
                       ══════════════════════════════════════════════════════════════════════ */}
                    {isItemDrink && isEditingDishInline && activeDrinkCatalog.length > 1 && (
                      <div className="border-t border-slate-200/80 dark:border-gray-800 bg-slate-50/95 dark:bg-gray-800/40 p-4 sm:p-5 space-y-3.5 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                              <RefreshCw className="w-3.5 h-3.5 text-[#d2414c]" />
                              <span>Elige otro sabor o bebida</span>
                            </h4>
                            <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                              Precios calculados automáticamente en tu tamaño{" "}
                              <strong className="text-slate-700 dark:text-gray-200">
                                {activeDrinkSizeMeta?.label || "personal"}
                              </strong>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
                            {DRINK_FLAVOR_FILTER_TABS.map((fTab) => {
                              const active = activeDrinkFlavorFilter === fTab.id;
                              return (
                                <button
                                  key={fTab.id}
                                  type="button"
                                  onClick={() => setActiveDrinkFlavorFilter(fTab.id)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                                    active
                                      ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900"
                                      : "bg-white dark:bg-gray-900 border-slate-200/85 dark:border-gray-700 text-slate-700 dark:text-gray-300 hover:border-slate-300"
                                  }`}
                                >
                                  {fTab.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {alternativeDrinks.length === 0 ? (
                          <div className="py-5 px-4 rounded-2xl bg-white dark:bg-gray-900/60 border border-dashed border-slate-200 dark:border-gray-700 text-center text-xs text-slate-500 dark:text-gray-400">
                            No hay otras bebidas en esta categoría en este momento.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {alternativeDrinks.map((altDrink) => {
                              const delta = formatPriceDelta(altDrink.priceDiff);
                              const optImg = getOptimizedImageUrl(altDrink.imagen, 96);
                              return (
                                <button
                                  key={altDrink.key}
                                  type="button"
                                  onClick={() => handleSwitchDrinkFlavorInline(altDrink)}
                                  className="p-3 rounded-2xl bg-white hover:bg-red-50/40 dark:bg-gray-900 dark:hover:bg-red-950/20 border border-slate-200/85 hover:border-[#d2414c]/45 dark:border-gray-700 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group active:scale-[0.99]"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-12 h-12 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-100 dark:border-gray-700 p-1 flex items-center justify-center shrink-0">
                                      {optImg ? (
                                        <img
                                          src={optImg}
                                          alt={altDrink.baseTitle}
                                          width="44"
                                          height="44"
                                          loading="lazy"
                                          decoding="async"
                                          className="w-full h-full object-contain"
                                        />
                                      ) : (
                                        <FoodIconBadge name={altDrink.baseTitle} size="sm" />
                                      )}
                                    </div>

                                    <div className="min-w-0">
                                      <p className="text-xs sm:text-[13px] font-extrabold text-slate-900 dark:text-gray-100 leading-snug line-clamp-1">
                                        {altDrink.baseTitle}
                                      </p>
                                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                        <span className="text-xs font-black text-[#d2414c] dark:text-red-400 tabular-nums">
                                          {formatCOP(altDrink.price)}
                                        </span>
                                        <span className="text-[10.5px] font-semibold text-slate-500 dark:text-gray-400">
                                          · {altDrink.effectiveSizeLabel}
                                        </span>
                                        <span
                                          className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md tabular-nums ${
                                            delta.tone === "down"
                                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                                              : delta.tone === "up"
                                                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
                                                : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400"
                                          }`}
                                        >
                                          {delta.label}
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  <span className="px-3 py-1.5 rounded-xl bg-slate-100 group-hover:bg-[#d2414c] group-hover:text-white dark:bg-gray-800 text-xs font-extrabold text-slate-800 dark:text-gray-200 shrink-0 transition">
                                    Elegir
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* ══════════════════════════════════════════════════════════════════════
                        ESTUDIO GASTRONÓMICO MODULAR "EDITAR PLATO" (CON PESTAÑA ADICIONES AL SEPARAR)
                       ══════════════════════════════════════════════════════════════════════ */}
                    {!isItemDrink && isEditingDishInline && (
                      <div className="border-t border-slate-200/80 dark:border-gray-800 bg-slate-50/95 dark:bg-gray-800/40 p-4 sm:p-6 space-y-4 animate-in fade-in duration-150">
                        {/* Encabezado + Conmutador inteligente cuando cantidad > 1 */}
                        <div className="space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div>
                              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <ChefHat className="w-4 h-4 text-[#d2414c] dark:text-red-400 shrink-0" />
                                <span>
                                  {isSplitFoodMode
                                    ? `Separando 1 unidad de tus ${item.cantidad} para editarla aparte`
                                    : Number(item.cantidad || 1) > 1
                                      ? `Tienes ${item.cantidad} unidades en tu carrito · Editando las ${item.cantidad} a la vez`
                                      : "Personaliza o cambia tu plato"}
                                </span>
                              </h4>
                              <p className="text-xs text-slate-600 dark:text-gray-300 mt-0.5 leading-relaxed">
                                {isSplitFoodMode
                                  ? `Personaliza su receta, sus propias adiciones o cámbiala de plato; las otras ${Math.max(1, Number(item.cantidad || 1) - 1)} conservarán su configuración actual.`
                                  : Number(item.cantidad || 1) > 1
                                    ? `¿Deseas editar las ${item.cantidad} unidades al mismo tiempo o separar 1 para personalizarla diferente?`
                                    : "Cada cambio actualiza tu plato y el total al instante"}
                              </p>
                            </div>

                            {Number(item.cantidad || 1) > 1 && (
                              <div
                                role="group"
                                aria-label="Modo de edición para múltiples unidades"
                                className="inline-flex flex-wrap items-center rounded-xl bg-white dark:bg-gray-900 p-1 border border-slate-200/90 dark:border-gray-700 text-xs font-extrabold self-start sm:self-auto shadow-2xs shrink-0"
                              >
                                <button
                                  type="button"
                                  onClick={deactivateSplitFoodMode}
                                  aria-pressed={!isSplitFoodMode}
                                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                                    !isSplitFoodMode
                                      ? "bg-slate-900 text-white dark:bg-[#d2414c]"
                                      : "text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white"
                                  }`}
                                >
                                  Editar las {item.cantidad} juntas
                                </button>
                                <button
                                  type="button"
                                  onClick={activateSplitFoodMode}
                                  aria-pressed={isSplitFoodMode}
                                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                                    isSplitFoodMode
                                      ? "bg-slate-900 text-white dark:bg-[#d2414c]"
                                      : "text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white"
                                  }`}
                                >
                                  <Split className="w-3.5 h-3.5 shrink-0" />
                                  <span>Separar 1 aparte</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Barra de Pestañas Segmentadas (incluye "Adiciones" exclusivas cuando está en "Separar 1 diferente") */}
                        <div
                          role="tablist"
                          aria-label="Opciones de edición del plato"
                          className={`grid ${
                            isSplitFoodMode && foodAdiciones.length > 0
                              ? "grid-cols-2 xl:grid-cols-4"
                              : "grid-cols-1 xs:grid-cols-3 sm:grid-cols-3"
                          } gap-1.5 p-1 rounded-2xl bg-slate-200/70 dark:bg-gray-900 border border-slate-200/90 dark:border-gray-700/80`}
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={activeDishEditTab === "receta"}
                            onClick={() => setActiveDishEditTab("receta")}
                            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                              activeDishEditTab === "receta"
                                ? "bg-white dark:bg-gray-800 text-slate-900 dark:text-white shadow-xs"
                                : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                            }`}
                          >
                            <ChefHat className="w-3.5 h-3.5 text-[#d2414c] shrink-0" />
                            <span>Receta</span>
                            {effectiveRemovedIngredients.length +
                              (effectiveVariantOpt && !effectiveVariantOpt.esVarianteBase
                                ? 1
                                : 0) >
                              0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-black leading-none shrink-0">
                                {effectiveRemovedIngredients.length +
                                  (effectiveVariantOpt && !effectiveVariantOpt.esVarianteBase
                                    ? 1
                                    : 0)}
                              </span>
                            )}
                          </button>

                          {isSplitFoodMode && foodAdiciones.length > 0 && (
                            <button
                              type="button"
                              role="tab"
                              aria-selected={activeDishEditTab === "adiciones_split"}
                              onClick={() => setActiveDishEditTab("adiciones_split")}
                              className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                activeDishEditTab === "adiciones_split"
                                  ? "bg-white dark:bg-gray-800 text-slate-900 dark:text-white shadow-xs"
                                  : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                              }`}
                            >
                              <Flame className="w-3.5 h-3.5 text-[#d2414c] shrink-0" />
                              <span>Adiciones</span>
                              {splitToppingsUnitsCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black leading-none shrink-0">
                                  {splitToppingsUnitsCount}
                                </span>
                              )}
                            </button>
                          )}

                          {!isPromoEvent ? (
                            <button
                              type="button"
                              role="tab"
                              aria-selected={activeDishEditTab === "cambiar_plato"}
                              onClick={() => setActiveDishEditTab("cambiar_plato")}
                              className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                activeDishEditTab === "cambiar_plato"
                                  ? "bg-white dark:bg-gray-800 text-slate-900 dark:text-white shadow-xs"
                                  : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                              }`}
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-[#d2414c] shrink-0" />
                              <span>Cambiar plato</span>
                            </button>
                          ) : (
                            <div className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center text-slate-500 dark:text-gray-400 select-none whitespace-nowrap">
                              Oferta fija
                            </div>
                          )}

                          <button
                            type="button"
                            role="tab"
                            aria-selected={activeDishEditTab === "notas"}
                            onClick={() => setActiveDishEditTab("notas")}
                            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                              activeDishEditTab === "notas"
                                ? "bg-white dark:bg-gray-800 text-slate-900 dark:text-white shadow-xs"
                                : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5 text-[#d2414c] shrink-0" />
                            <span>Notas chef</span>
                            {String(effectiveNoteValue || "").trim() && (
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                            )}
                          </button>
                        </div>

                        {/* ── PESTAÑA 1: RECETA E INGREDIENTES (VARIANTES + CON/SIN ICONOGRÁFICO) ── */}
                        {activeDishEditTab === "receta" && (
                          <div className="space-y-4">
                            {dishVariantOptions.length > 0 && (
                              <div className="space-y-2">
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-gray-400 block">
                                  Tipo de preparación / variante
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  {dishVariantOptions.map((vOpt) => {
                                    const isCurrentVar = isSplitFoodMode
                                      ? splitDishDraft.variantKey === vOpt.key
                                      : isCartVariantOptionActive(item, vOpt);
                                    const isVarSoldOut = Boolean(vOpt.agotado || (vOpt.stock !== undefined && Number(vOpt.stock) <= 0));
                                    const vDelta = formatPriceDelta(
                                      Number(vOpt.precio || 0) - baseItemPrice
                                    );
                                    return (
                                      <button
                                        key={vOpt.key}
                                        type="button"
                                        disabled={isVarSoldOut}
                                        onClick={() => !isVarSoldOut && handleSelectFoodVariantInline(vOpt)}
                                        className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition ${
                                          isVarSoldOut
                                            ? "bg-slate-100/80 dark:bg-gray-900/50 border-slate-200 dark:border-gray-800 text-slate-400 opacity-60 cursor-not-allowed"
                                            : isCurrentVar
                                              ? "bg-slate-900 border-slate-900 text-white dark:bg-[#d2414c] dark:border-[#d2414c] shadow-xs cursor-pointer active:scale-[0.99]"
                                              : "bg-white hover:bg-red-50/40 dark:bg-gray-900 border-slate-200/90 hover:border-[#d2414c]/45 dark:border-gray-700 text-slate-900 dark:text-gray-100 cursor-pointer active:scale-[0.99]"
                                        }`}
                                      >
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <p className="text-xs sm:text-[13px] font-extrabold leading-snug line-clamp-2">
                                              {vOpt.nombre}
                                            </p>
                                            {isVarSoldOut && (
                                              <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-black uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                                Agotado
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                            <span
                                              className={`text-xs font-black tabular-nums ${
                                                isCurrentVar && !isVarSoldOut
                                                  ? "text-white"
                                                  : "text-[#d2414c] dark:text-red-400"
                                              }`}
                                            >
                                              {formatCOP(vOpt.precio)}
                                            </span>
                                            {!isCurrentVar && !isVarSoldOut && (
                                              <span className="text-[10.5px] font-semibold text-slate-500 dark:text-gray-400">
                                                ({vDelta.label})
                                              </span>
                                            )}
                                          </div>
                                        </div>

                                        <span
                                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                                            isCurrentVar && !isVarSoldOut
                                              ? "bg-emerald-500 border-emerald-500 dark:bg-white dark:border-white text-white dark:text-[#d2414c]"
                                              : "border-slate-300 dark:border-gray-600"
                                          }`}
                                        >
                                          {isCurrentVar && !isVarSoldOut && (
                                            <Check className="w-3 h-3 stroke-[3]" />
                                          )}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {dishRemovableIngredients.length > 0 ? (
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                                    Ingredientes incluidos (toca para retirar o incluir)
                                  </span>
                                  {effectiveRemovedIngredients.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={handleRestoreOriginalRecipe}
                                      className="text-xs font-extrabold text-[#d2414c] dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Restaurar todos</span>
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {dishRemovableIngredients.map((ing) => {
                                    const isRemoved = effectiveRemovedIngredients.some(
                                      (r) => String(r).toLowerCase() === String(ing).toLowerCase()
                                    );
                                    return (
                                      <button
                                        key={ing}
                                        type="button"
                                        onClick={() => handleToggleIngredientInline(ing)}
                                        className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer active:scale-[0.99] ${
                                          isRemoved
                                            ? "bg-red-50/75 dark:bg-red-950/30 border-red-200 dark:border-red-800/70"
                                            : "bg-white hover:bg-slate-50 dark:bg-gray-900 dark:hover:bg-gray-800/90 border-slate-200/90 dark:border-gray-700"
                                        }`}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <span
                                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                              isRemoved
                                                ? "bg-red-100 dark:bg-red-950/70 text-[#d2414c]"
                                                : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400"
                                            }`}
                                          >
                                            {isRemoved ? (
                                              <Ban className="w-4 h-4" />
                                            ) : (
                                              <FoodIcon name={ing} size={16} stroke={1.85} />
                                            )}
                                          </span>
                                          <span
                                            className={`text-xs sm:text-[13px] font-bold truncate ${
                                              isRemoved
                                                ? "line-through text-slate-500 dark:text-gray-400"
                                                : "text-slate-800 dark:text-gray-100"
                                            }`}
                                          >
                                            {ing}
                                          </span>
                                        </div>

                                        <span
                                          className={`text-[10.5px] font-extrabold px-2 py-0.5 rounded-lg shrink-0 ${
                                            isRemoved
                                              ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-red-300 border border-red-200/80 dark:border-red-800/60"
                                              : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                                          }`}
                                        >
                                          {isRemoved ? "Retirado" : "Incluido"}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : (
                              dishVariantOptions.length === 0 && (
                                <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200/80 dark:border-gray-700 flex items-center justify-between gap-3">
                                  <p className="text-xs text-slate-600 dark:text-gray-300">
                                    Este plato se prepara con su receta artesanal base. Puedes agregarle notas para cocina o cambiarlo por otro plato.
                                  </p>
                                  {!isPromoEvent && (
                                    <button
                                      type="button"
                                      onClick={() => setActiveDishEditTab("cambiar_plato")}
                                      className="px-3 py-2 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white text-xs font-extrabold shrink-0 cursor-pointer transition"
                                    >
                                      Cambiar plato
                                    </button>
                                  )}
                                </div>
                              )
                            )}
                          </div>
                        )}

                        {/* ── PESTAÑA EXCLUSIVA AL SEPARAR: ADICIONES PARA LA UNIDAD SEPARADA ── */}
                        {activeDishEditTab === "adiciones_split" && isSplitFoodMode && (
                          <div className="space-y-3.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-black text-slate-900 dark:text-white">
                                  Adiciones exclusivas de esta unidad separada
                                </span>
                                {splitToppingsUnitsCount > 0 && (
                                  <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 tabular-nums">
                                    {splitToppingsUnitsCount} {splitToppingsUnitsCount === 1 ? "extra" : "extras"}
                                  </span>
                                )}
                                {splitAdditionsUnit > 0 && (
                                  <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                    +{formatCOP(splitAdditionsUnit)}
                                  </span>
                                )}
                              </div>

                              {splitDraftAdds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSplitDishDraft((prev) => ({
                                      ...prev,
                                      adiciones: []
                                    }))
                                  }
                                  className="text-xs font-extrabold text-[#d2414c] dark:text-red-400 hover:underline cursor-pointer"
                                >
                                  Dejar sin adiciones
                                </button>
                              )}
                            </div>

                            {toppingLimitHint && (
                              <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-xs font-semibold text-amber-900 dark:text-amber-200">
                                {toppingLimitHint}
                              </div>
                            )}

                            <div className="space-y-2.5">
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="text"
                                  value={splitToppingSearch}
                                  onChange={(e) => setSplitToppingSearch(e.target.value)}
                                  placeholder="Buscar adición o salsa..."
                                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-700 text-xs text-slate-800 dark:text-gray-100 placeholder:text-slate-400 outline-none focus:border-slate-900 dark:focus:border-slate-400"
                                />
                                {splitToppingSearch && (
                                  <button
                                    type="button"
                                    onClick={() => setSplitToppingSearch("")}
                                    aria-label="Limpiar búsqueda de adiciones"
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {TOPPING_CATEGORY_TABS.map((tab) => {
                                  const count = categoryCounts[tab.id] || 0;
                                  if (tab.id !== "todos" && count === 0) return null;
                                  const isTabActive = splitToppingCat === tab.id;
                                  return (
                                    <button
                                      key={tab.id}
                                      type="button"
                                      onClick={() => setSplitToppingCat(tab.id)}
                                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                                        isTabActive
                                          ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900"
                                          : "bg-white dark:bg-gray-900 border-slate-200/85 dark:border-gray-700 text-slate-700 dark:text-gray-300 hover:border-slate-300"
                                      }`}
                                    >
                                      <span>{tab.label}</span>
                                      <span
                                        className={`text-[11px] px-1.5 py-0.2 rounded-full tabular-nums ${
                                          isTabActive
                                            ? "bg-white/20 dark:bg-slate-900/15"
                                            : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400"
                                        }`}
                                      >
                                        {count}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-68 overflow-y-auto pr-0.5 scrollbar-thin">
                              {visibleSplitToppings.map((ad) => {
                                const adId = Number(ad.idAdicion || ad.id || ad.idInsumo);
                                const selectedEntry = splitDraftAdds.find(
                                  (x) => Number(x.idAdicion || x.id) === adId
                                );
                                const isSelected = Boolean(selectedEntry);
                                const selectedQty = Number(selectedEntry?.cantidad || 1);
                                const unitMeta = resolveAdicionUnitMeta(ad, selectedQty, item);
                                const {
                                  maxPerDish,
                                  stockMaxPerDish,
                                  noCtrl,
                                  isExpired,
                                  isInactive
                                } = getSplitToppingStockInfo(ad);
                                const isSoldOut = (isExpired || isInactive || Boolean(ad.agotado) || (!noCtrl && stockMaxPerDish <= 0)) && !isSelected;
                                const splitUnavailableLabel = isExpired ? "Vencido" : isInactive ? "No disp." : "Agotado";

                                return (
                                  <div
                                    key={adId}
                                    onClick={() =>
                                      !isSelected && !isSoldOut && handleToggleSplitDraftTopping(ad)
                                    }
                                    className={`p-3 rounded-2xl border flex flex-col justify-between gap-2 transition-all select-none ${
                                      isSelected
                                        ? "bg-white dark:bg-gray-900 border-[#d2414c] ring-1 ring-[#d2414c]/20 shadow-xs"
                                        : isSoldOut
                                          ? "bg-white/60 dark:bg-gray-900/50 border-slate-200/70 opacity-60 cursor-not-allowed"
                                          : "bg-white dark:bg-gray-900 border-slate-200/85 dark:border-gray-700 hover:border-slate-300 cursor-pointer"
                                    }`}
                                  >
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <AdicionAvatar adicion={ad} size="sm" />
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold text-slate-900 dark:text-gray-100 leading-snug line-clamp-2">
                                          {ad.nombre}
                                        </p>
                                        <span className="text-[10.5px] font-semibold text-slate-500 dark:text-gray-400">
                                          {unitMeta.badge}{!isSoldOut && !noCtrl ? ` · ${stockMaxPerDish} disp.` : ""}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-gray-800">
                                      <span className="text-xs font-extrabold text-[#d2414c] dark:text-red-400 tabular-nums">
                                        +{formatCOP(ad.precio)}
                                      </span>

                                      {isSelected ? (
                                        <QuantityStepperInput
                                          value={selectedQty}
                                          min={1}
                                          max={Math.max(1, maxPerDish)}
                                          allowZeroRemove={true}
                                          ariaLabel={`porción de ${ad.nombre}`}
                                          onChange={(val) =>
                                            handleSetSplitDraftToppingQty(ad, val)
                                          }
                                          onRemove={() => handleToggleSplitDraftTopping(ad)}
                                          onMaxReached={(limit) => {
                                            setToppingLimitHint(
                                              `Solo quedan ${limit} porción(es) disponibles de "${ad.nombre}" en inventario.`
                                            );
                                          }}
                                        />
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={isSoldOut}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (!isSoldOut) handleToggleSplitDraftTopping(ad);
                                          }}
                                          className={`px-2.5 py-1 rounded-xl text-xs font-extrabold transition inline-flex items-center gap-1 ${
                                            isSoldOut
                                              ? "bg-slate-100 dark:bg-gray-800 text-slate-400 cursor-not-allowed"
                                              : "bg-slate-100 hover:bg-[#d2414c] hover:text-white dark:bg-gray-800 text-slate-800 dark:text-gray-200 cursor-pointer"
                                          }`}
                                        >
                                          {!isSoldOut && <Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
                                          <span>{isSoldOut ? splitUnavailableLabel : "Agregar"}</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* ── PESTAÑA 2: CAMBIAR POR OTRA HAMBURGUESA O PLATO (COMPARADOR EN VIVO) ── */}
                        {activeDishEditTab === "cambiar_plato" && !isPromoEvent && (
                          <div className="space-y-3">
                            {(isSplitFoodMode ? splitDraftAdds : currentAdds).length > 0 && (
                              <div className="px-3.5 py-2 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200 font-semibold">
                                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>
                                  Las adiciones elegidas se conservarán automáticamente en el nuevo plato.
                                </span>
                              </div>
                            )}

                            {/* Barra de búsqueda + Píldoras de categoría sin recortes */}
                            <div className="space-y-2.5">
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="text"
                                  value={dishSwitchSearch}
                                  onChange={(e) => setDishSwitchSearch(e.target.value)}
                                  placeholder="Buscar hamburguesa o plato..."
                                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-700 text-xs text-slate-800 dark:text-gray-100 placeholder:text-slate-400 outline-none focus:border-slate-900 dark:focus:border-slate-400"
                                />
                                {dishSwitchSearch && (
                                  <button
                                    type="button"
                                    onClick={() => setDishSwitchSearch("")}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setDishCategoryFilter("misma")}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                                    dishCategoryFilter === "misma"
                                      ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900"
                                      : "bg-white dark:bg-gray-900 border-slate-200/85 dark:border-gray-700 text-slate-700 dark:text-gray-300 hover:border-slate-300"
                                  }`}
                                >
                                  Similares
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDishCategoryFilter("todos")}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                                    dishCategoryFilter === "todos"
                                      ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900"
                                      : "bg-white dark:bg-gray-900 border-slate-200/85 dark:border-gray-700 text-slate-700 dark:text-gray-300 hover:border-slate-300"
                                  }`}
                                >
                                  Todo el menú
                                </button>
                                {availableDishCategories
                                  .filter((c) => c.id !== currentDishCatLower)
                                  .map((cat) => (
                                    <button
                                      key={cat.id}
                                      type="button"
                                      onClick={() => setDishCategoryFilter(cat.id)}
                                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                                        dishCategoryFilter === cat.id
                                          ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900"
                                          : "bg-white dark:bg-gray-900 border-slate-200/85 dark:border-gray-700 text-slate-700 dark:text-gray-300 hover:border-slate-300"
                                      }`}
                                    >
                                      {cat.label}
                                    </button>
                                  ))}
                              </div>
                            </div>

                            {switchableFoodDishes.length === 0 ? (
                              <div className="py-6 px-4 rounded-2xl bg-white dark:bg-gray-900/60 border border-dashed border-slate-200 dark:border-gray-700 text-center text-xs text-slate-500 dark:text-gray-400">
                                No encontramos platos con ese criterio. Prueba en{" "}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDishCategoryFilter("todos");
                                    setDishSwitchSearch("");
                                  }}
                                  className="font-extrabold text-[#d2414c] underline cursor-pointer"
                                >
                                  Todo el menú
                                </button>
                                .
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-68 overflow-y-auto pr-0.5 scrollbar-thin">
                                {switchableFoodDishes.slice(0, 16).map((altProd) => {
                                  const altId = altProd.id || altProd.idProducto;
                                  const altPrice = resolveCatalogDishPrice(altProd, null);
                                  const delta = formatPriceDelta(altPrice - baseItemPrice);
                                  const altImg =
                                    altProd.imagen &&
                                    (altProd.imagen.startsWith("http") ||
                                      altProd.imagen.startsWith("/"))
                                      ? getOptimizedImageUrl(altProd.imagen, 112)
                                      : "";
                                  return (
                                    <button
                                      key={altId}
                                      type="button"
                                      onClick={() => handleSwitchFoodDishInline(altProd)}
                                      className="p-3 rounded-2xl bg-white hover:bg-red-50/40 dark:bg-gray-900 dark:hover:bg-red-950/20 border border-slate-200/85 hover:border-[#d2414c]/45 dark:border-gray-700 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group active:scale-[0.99]"
                                    >
                                      <div className="flex items-center gap-3 min-w-0">
                                        {altImg ? (
                                          <img
                                            src={altImg}
                                            alt={altProd.nombre}
                                            width="52"
                                            height="52"
                                            loading="lazy"
                                            decoding="async"
                                            className="w-13 h-13 rounded-2xl object-cover bg-slate-100 dark:bg-gray-800 border border-slate-100 dark:border-gray-700 shrink-0"
                                          />
                                        ) : (
                                          <FoodIconBadge name={altProd.nombre} size="md" />
                                        )}
                                        <div className="min-w-0">
                                          <p className="text-xs sm:text-[13px] font-extrabold text-slate-900 dark:text-gray-100 leading-snug line-clamp-2">
                                            {sanitizeBrandProductName(altProd.nombre)}
                                          </p>
                                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                            <span className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
                                              {formatCOP(altPrice)}
                                            </span>
                                            <span
                                              className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md tabular-nums ${
                                                delta.tone === "down"
                                                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                                                  : delta.tone === "up"
                                                    ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
                                                    : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400"
                                              }`}
                                            >
                                              {delta.label}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      <span className="px-3 py-1.5 rounded-xl bg-slate-100 group-hover:bg-[#d2414c] group-hover:text-white dark:bg-gray-800 text-xs font-extrabold text-slate-800 dark:text-gray-200 shrink-0 transition">
                                        {isSplitFoodMode ? "Separar 1" : "Elegir"}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        {/* ── PESTAÑA 3: NOTAS DE COCINA E INSTRUCCIONES AL CHEF ── */}
                        {activeDishEditTab === "notas" && (
                          <div className="space-y-3">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-gray-400 block">
                              Sugerencias rápidas en 1 toque
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {QUICK_KITCHEN_NOTES.map((quickNote) => {
                                const draftVal = String(effectiveNoteValue || "");
                                const isNoteActive = draftVal
                                  .toLowerCase()
                                  .includes(quickNote.toLowerCase());
                                return (
                                  <button
                                    key={quickNote}
                                    type="button"
                                    onClick={() => {
                                      const parts = draftVal
                                        .split(",")
                                        .map((s) => s.trim())
                                        .filter(Boolean);
                                      const nextParts = isNoteActive
                                        ? parts.filter(
                                            (p) => p.toLowerCase() !== quickNote.toLowerCase()
                                          )
                                        : [...parts, quickNote];
                                      const nextText = nextParts.join(", ");
                                      handleApplyKitchenNoteInline(nextText, true);
                                    }}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer active:scale-95 ${
                                      isNoteActive
                                        ? "bg-slate-900 text-white border-slate-900 dark:bg-[#d2414c] dark:border-[#d2414c]"
                                        : "bg-white dark:bg-gray-900 text-slate-700 dark:text-gray-200 border-slate-200/90 dark:border-gray-700 hover:border-slate-300"
                                    }`}
                                  >
                                    {isNoteActive ? (
                                      <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                                    ) : (
                                      <Plus className="w-3.5 h-3.5 text-[#d2414c]" />
                                    )}
                                    <span>{quickNote}</span>
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                              <input
                                type="text"
                                maxLength={120}
                                value={effectiveNoteValue}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (isSplitFoodMode) {
                                    setSplitDishDraft((prev) => ({
                                      ...prev,
                                      customNote: val
                                    }));
                                  } else {
                                    setKitchenNoteDrafts((prev) => ({
                                      ...prev,
                                      [lineKey]: val
                                    }));
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleApplyKitchenNoteInline(e.currentTarget.value, true);
                                  }
                                }}
                                placeholder="Escribe una indicación especial (ej. Sin cebolla, poca salsa, partir a la mitad)..."
                                className={`flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-gray-900 border text-xs text-slate-800 dark:text-gray-100 placeholder:text-slate-400 outline-none transition ${
                                  !inlineNoteValidation.isValid
                                    ? "border-red-500 focus:border-red-600"
                                    : inlineNoteValidation.matchedRemovable.length > 0
                                      ? "border-emerald-500 focus:border-emerald-600"
                                      : "border-slate-200/90 dark:border-gray-700 focus:border-[#d2414c]"
                                }`}
                              />
                              {!isSplitFoodMode && (
                                <button
                                  type="button"
                                  disabled={!inlineNoteValidation.isValid}
                                  onClick={() =>
                                    handleApplyKitchenNoteInline(effectiveNoteValue, true)
                                  }
                                  className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition shrink-0 ${
                                    !inlineNoteValidation.isValid
                                      ? "bg-slate-200 text-slate-400 dark:bg-gray-800 dark:text-gray-500 cursor-not-allowed"
                                      : "bg-slate-900 hover:bg-slate-800 dark:bg-[#d2414c] dark:hover:bg-[#bf3742] text-white cursor-pointer"
                                  }`}
                                >
                                  Guardar nota
                                </button>
                              )}
                            </div>
                            {!inlineNoteValidation.isValid && inlineNoteValidation.errorMessage && (
                              <p
                                role="alert"
                                className="text-[11px] font-semibold text-red-600 dark:text-red-400 flex items-start gap-1.5 leading-snug pt-0.5"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{inlineNoteValidation.errorMessage}</span>
                              </p>
                            )}
                            {inlineNoteValidation.isValid &&
                              inlineNoteValidation.matchedRemovable.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  {inlineNoteValidation.matchedRemovable.map((m) => (
                                    <span
                                      key={m.idInsumo || m.nombre}
                                      className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-2 py-0.5 rounded-full"
                                    >
                                      <Check className="w-3 h-3 shrink-0" />
                                      <span>Sin {m.nombre}</span>
                                    </span>
                                  ))}
                                  <span className="text-[10px] text-slate-500 dark:text-gray-400">
                                    Al guardar se omitirá en cocina e inventario
                                  </span>
                                </div>
                              )}
                          </div>
                        )}

                        {/* Pie de acciones del estudio Editar plato */}
                        <div className="pt-2.5 border-t border-slate-200/75 dark:border-gray-800 flex items-center justify-between gap-2 flex-wrap">
                          {isSplitFoodMode ? (
                            <>
                              <button
                                type="button"
                                onClick={deactivateSplitFoodMode}
                                className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-xs font-bold text-slate-600 dark:text-gray-300 hover:bg-slate-100 cursor-pointer transition"
                              >
                                Cancelar separación
                              </button>
                              <div className="flex items-center gap-2 flex-wrap">
                                {activeDishEditTab !== "adiciones_split" &&
                                  foodAdiciones.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setActiveDishEditTab("adiciones_split")}
                                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 hover:border-[#d2414c]/50 text-xs font-extrabold text-slate-800 dark:text-gray-200 cursor-pointer transition inline-flex items-center gap-1.5"
                                    >
                                      <Flame className="w-3.5 h-3.5 text-[#d2414c]" />
                                      <span>Personalizar sus adiciones</span>
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={() => handleCommitSplitFoodDraft(false)}
                                  className="px-4 py-2.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white text-xs font-extrabold cursor-pointer transition shadow-sm inline-flex items-center gap-1.5"
                                >
                                  <Split className="w-3.5 h-3.5" />
                                  <span>
                                    Crear 1 unidad separada · {formatCOP(splitPreviewPrice)}
                                  </span>
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              <span className="text-xs text-slate-500 dark:text-gray-400">
                                Cambios aplicados en tiempo real sobre tu carrito
                              </span>
                              <button
                                type="button"
                                onClick={handleCloseDishStudio}
                                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#d2414c] dark:hover:bg-[#bf3742] text-white text-xs font-extrabold cursor-pointer transition inline-flex items-center gap-1.5"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                                <span>Listo</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {/* ── ESTUDIO AMPLIO DE TOPPINGS (CON OPCIÓN DE SEPARAR 1 UNIDAD SI CANTIDAD > 1) ── */}
                    {isEditingThisItem && (
                      <div className="border-t border-slate-100 dark:border-gray-800 bg-slate-50/90 dark:bg-gray-800/35 p-4 sm:p-6 space-y-4 animate-in fade-in duration-150">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Flame className="w-4 h-4 text-[#d2414c] dark:text-red-400 shrink-0" />
                            <span className="text-sm font-black text-slate-900 dark:text-white">
                              Personaliza tus toppings y salsas
                            </span>
                            {totalToppingsUnits > 0 && (
                              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-white dark:bg-gray-900 border border-slate-200/80 dark:border-gray-700 text-slate-600 dark:text-gray-300 tabular-nums">
                                {totalToppingsUnits} {totalToppingsUnits === 1 ? "extra elegido" : "extras elegidos"}
                              </span>
                            )}
                            {totalToppingsUnits > 0 && (
                              <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                · +{formatCOP(additionsUnit)}
                              </span>
                            )}
                          </div>

                          {currentAdds.length > 0 && (
                            <button
                              type="button"
                              onClick={handleClearAllToppingsWithUndo}
                              className="text-xs font-bold text-slate-500 hover:text-[#d2414c] dark:text-gray-400 dark:hover:text-red-400 cursor-pointer transition underline-offset-2 hover:underline"
                            >
                              Quitar todos ({totalToppingsUnits})
                            </button>
                          )}
                        </div>

                        {/* Atajo directo si cantidad > 1 para separar 1 unidad y ponerle adiciones distintas */}
                        {Number(item.cantidad || 1) > 1 && replaceCartItem && (
                          <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <p className="text-xs text-slate-700 dark:text-gray-300 font-medium leading-snug">
                              Tienes{" "}
                              <strong className="text-slate-900 dark:text-white font-bold">
                                {item.cantidad} unidades
                              </strong>{" "}
                              en tu carrito: los toppings se aplican a las{" "}
                              <strong className="text-slate-900 dark:text-white font-bold">
                                {item.cantidad} al mismo tiempo
                              </strong>
                              . Si prefieres personalizar solo una, sepárala aparte.
                            </p>
                            <button
                              type="button"
                              onClick={handleQuickSplitForToppings}
                              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-[#d2414c] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition shrink-0 text-center leading-snug"
                            >
                              <Split className="w-3.5 h-3.5 shrink-0" />
                              <span>Separar 1 unidad para sus propios toppings</span>
                            </button>
                          </div>
                        )}

                        {toppingLimitHint && (
                          <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 font-semibold">
                            <span>{toppingLimitHint}</span>
                            <button
                              type="button"
                              onClick={() => setToppingLimitHint("")}
                              className="text-amber-700 dark:text-amber-300 hover:underline font-bold cursor-pointer shrink-0"
                            >
                              Entendido
                            </button>
                          </div>
                        )}

                        {/* Upselling contextual amplio (2 columnas sin recortes ni aplastamientos) */}
                        {contextualRecommendedToppings.length > 0 &&
                          !normalizedQuery &&
                          activeToppingCat === "todos" && (
                            <div className="bg-white dark:bg-gray-900/90 rounded-2xl border border-slate-200/80 dark:border-gray-700/80 p-3.5 space-y-2.5">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-gray-300 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-[#d2414c] dark:text-red-400" />
                                <span>Recomendados para acompañar este plato</span>
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {contextualRecommendedToppings.map((recAd) => {
                                  const recId = Number(recAd.idAdicion || recAd.id || recAd.idInsumo);
                                  const recUnit = resolveAdicionUnitMeta(recAd, 1);
                                  const { maxPerDish, availableBeforeThisLine, noCtrl } =
                                    getToppingStockInfo(recAd);
                                  if (!noCtrl && maxPerDish <= 0) return null;
                                  return (
                                    <button
                                      key={recId}
                                      type="button"
                                      onClick={() => handleToggleOrAddTopping(recAd)}
                                      className="p-2.5 rounded-xl bg-slate-50/90 hover:bg-red-50/50 dark:bg-gray-800 dark:hover:bg-red-950/25 border border-slate-200/80 hover:border-[#d2414c]/40 dark:border-gray-700 text-left flex items-center justify-between gap-2.5 transition cursor-pointer group"
                                    >
                                      <AdicionAvatar adicion={recAd} size="sm" />
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold text-slate-900 dark:text-gray-100 leading-snug line-clamp-2 break-words">
                                          {recAd.nombre}
                                        </p>
                                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                          <span className="text-xs font-extrabold text-[#d2414c] dark:text-red-400 tabular-nums">
                                            +{formatCOP(recAd.precio)}
                                          </span>
                                          <span className="text-[11px] font-medium text-slate-600 dark:text-gray-400">
                                            · {recUnit.badge}
                                          </span>
                                          {!noCtrl && (
                                            <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400 tabular-nums">
                                              · {availableBeforeThisLine} disp.
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <span className="w-7 h-7 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-600 group-hover:bg-[#d2414c] group-hover:text-white group-hover:border-[#d2414c] text-slate-700 dark:text-gray-200 flex items-center justify-center shrink-0 transition">
                                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                        {/* Buscador y Pestañas de Categoría con ajuste fluido (sin recortes en Acompañamientos) */}
                        <div className="space-y-2.5">
                          <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={toppingSearch}
                              onChange={(e) => setToppingSearch(e.target.value)}
                              placeholder="Buscar topping o salsa..."
                              className="w-full pl-9 pr-8 py-2 rounded-xl bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-700 text-xs text-slate-800 dark:text-gray-100 placeholder:text-slate-400 outline-none focus:border-slate-900 dark:focus:border-slate-400"
                            />
                            {toppingSearch && (
                              <button
                                type="button"
                                onClick={() => setToppingSearch("")}
                                aria-label="Limpiar búsqueda"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {TOPPING_CATEGORY_TABS.map((tab) => {
                              const count = categoryCounts[tab.id] || 0;
                              if (tab.id !== "todos" && count === 0) return null;
                              const isTabActive = activeToppingCat === tab.id;
                              return (
                                <button
                                  key={tab.id}
                                  type="button"
                                  onClick={() => setActiveToppingCat(tab.id)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                                    isTabActive
                                      ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900 shadow-2xs"
                                      : "bg-white dark:bg-gray-900 border-slate-200/85 dark:border-gray-700 text-slate-700 dark:text-gray-300 hover:border-slate-300"
                                  }`}
                                >
                                  <span>{tab.label}</span>
                                  <span
                                    className={`text-[11px] px-1.5 py-0.2 rounded-full tabular-nums ${
                                      isTabActive
                                        ? "bg-white/20 dark:bg-slate-900/15"
                                        : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400"
                                    }`}
                                  >
                                    {count}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Grilla amplia de toppings */}
                        {visibleToppings.length === 0 ? (
                          <div className="text-center py-6 px-4 rounded-2xl bg-white dark:bg-gray-900/60 border border-dashed border-slate-200 dark:border-gray-700 text-xs text-slate-500 dark:text-gray-400">
                            No encontramos extras para este filtro.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                            {visibleToppings.map((ad) => {
                              const adId = Number(ad.idAdicion || ad.id || ad.idInsumo);
                              const selectedEntry = currentAdds.find(
                                (x) => Number(x.idAdicion || x.id) === adId
                              );
                              const isSelected = Boolean(selectedEntry);
                              const selectedQty = Number(selectedEntry?.cantidad || 1);
                              const unitMeta = resolveAdicionUnitMeta(ad, selectedQty, item);
                              const {
                                maxPerDish,
                                stockMaxPerDish,
                                availableBeforeThisLine,
                                noCtrl,
                                isExpired,
                                isInactive
                              } = getToppingStockInfo(ad);
                              const consumedHere = isSelected
                                ? selectedQty * Math.max(1, Number(item.cantidad || 1))
                                : 0;
                              const liveRemaining = Math.max(
                                0,
                                availableBeforeThisLine - consumedHere
                              );
                              const isSoldOut = (isExpired || isInactive || Boolean(ad.agotado) || (!noCtrl && stockMaxPerDish <= 0)) && !isSelected;
                              const unavailableText = isExpired ? "Vencido" : isInactive ? "No disp." : "Agotado";

                              return (
                                <div
                                  key={adId}
                                  onClick={() =>
                                    !isSelected && !isSoldOut && handleToggleOrAddTopping(ad)
                                  }
                                  className={`p-3 rounded-2xl border flex flex-col justify-between gap-2.5 transition-all select-none ${
                                    isSelected
                                      ? "bg-white dark:bg-gray-900 border-[#d2414c] ring-1 ring-[#d2414c]/20 shadow-xs"
                                      : isSoldOut
                                        ? "bg-white/60 dark:bg-gray-900/50 border-slate-200/70 dark:border-gray-800 opacity-60 cursor-not-allowed"
                                        : "bg-white dark:bg-gray-900/90 border-slate-200/85 dark:border-gray-700/80 hover:border-slate-300 dark:hover:border-gray-600 cursor-pointer"
                                  }`}
                                >
                                  <div
                                    onClick={(e) => {
                                      if (isSelected) {
                                        e.stopPropagation();
                                        handleToggleOrAddTopping(ad);
                                      }
                                    }}
                                    className={`flex items-start gap-3 min-w-0 ${
                                      isSelected || !isSoldOut ? "cursor-pointer" : "cursor-not-allowed"
                                    }`}
                                  >
                                    <AdicionAvatar adicion={ad} size="md" />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-gray-100 leading-snug line-clamp-2 break-words">
                                        {ad.nombre}
                                      </p>
                                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border border-slate-200/80 dark:border-gray-700 text-[11px] font-semibold">
                                          {unitMeta.badge}
                                        </span>
                                        {isSelected && selectedQty > 1 && (
                                          <span className="text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-400">
                                            ({unitMeta.formattedQty})
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-gray-800">
                                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                                      <span className="text-xs font-extrabold text-[#d2414c] dark:text-red-400 tabular-nums whitespace-nowrap">
                                        +{formatCOP(ad.precio)}
                                      </span>
                                      <span
                                        className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full tabular-nums whitespace-nowrap ${
                                          isSoldOut
                                            ? isExpired
                                              ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300"
                                              : "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                                            : noCtrl
                                              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                                              : liveRemaining === 0
                                                ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                                                : liveRemaining <= 5
                                                  ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400"
                                                  : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300"
                                        }`}
                                      >
                                        {isSoldOut
                                          ? unavailableText
                                          : noCtrl
                                            ? "Disponible"
                                            : `${liveRemaining} disp.`}
                                      </span>
                                    </div>

                                    {isSelected ? (
                                      <QuantityStepperInput
                                        value={selectedQty}
                                        min={1}
                                        max={Math.max(1, maxPerDish)}
                                        allowZeroRemove={true}
                                        ariaLabel={`porción de ${ad.nombre}`}
                                        onChange={(val) => handleSetToppingExactQty(ad, val)}
                                        onRemove={() => handleToggleOrAddTopping(ad)}
                                        onMaxReached={(limit) => {
                                          onStockLimitError?.(ad.nombre, limit);
                                        }}
                                      />
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={isSoldOut}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (!isSoldOut) handleToggleOrAddTopping(ad);
                                        }}
                                        aria-label={`Agregar ${ad.nombre}`}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 transition shrink-0 active:scale-95 ${
                                          isSoldOut
                                            ? "bg-slate-100 dark:bg-gray-800 text-slate-400 cursor-not-allowed"
                                            : "bg-slate-100 dark:bg-gray-800 hover:bg-[#d2414c] hover:text-white text-slate-800 dark:text-gray-200 cursor-pointer"
                                        }`}
                                      >
                                        {!isSoldOut && <Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
                                        <span>{isSoldOut ? unavailableText : "Agregar"}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="pt-1 flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-500 dark:text-gray-400">
                            Los subtotales y descuentos se actualizan automáticamente
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCartToppingsLineId(null);
                              setToppingSearch("");
                              setActiveToppingCat("todos");
                            }}
                            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#d2414c] dark:hover:bg-[#bf3742] text-white text-xs font-extrabold cursor-pointer transition inline-flex items-center gap-1.5"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                            <span>Listo</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* ══════════════════════════════════════════════════════════════════
                COLUMNA DERECHA (LG: 4 COLS): COMPLEMENTOS + RESUMEN + PAGO
               ══════════════════════════════════════════════════════════════════ */}
            <div className="shrink-0 lg:col-span-5 xl:col-span-4 bg-white dark:bg-gray-900 border-t lg:border-t-0 lg:border-l border-slate-200/85 dark:border-gray-800 flex flex-col justify-between lg:overflow-y-auto scrollbar-thin">
              {/* 1. Upselling de Bebidas / Acompañamientos */}
              {complementosOrden.length > 0 && (
                <div
                  className={`${
                    isAnyStudioOpen ? "hidden lg:block" : "block"
                  } px-4 sm:px-5 pt-3 pb-2.5 lg:py-4 border-b border-slate-100 dark:border-gray-800`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-gray-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#d2414c] dark:text-red-400" />
                      <span>Recomendados para acompañar</span>
                    </span>

                    <div className="flex lg:hidden items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onScrollComplementos?.("left")}
                        aria-label="Ver anterior recomendado"
                        className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-600 dark:text-gray-300 flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onScrollComplementos?.("right")}
                        aria-label="Ver siguiente recomendado"
                        className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-600 dark:text-gray-300 flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    ref={complementosRef}
                    className="flex lg:flex-col items-stretch gap-2.5 overflow-x-auto lg:overflow-visible no-scrollbar py-0.5 scroll-smooth snap-x snap-mandatory"
                  >
                    {complementosOrden.slice(0, 3).map((comp) => {
                      const cleanCompName = sanitizeBrandProductName(comp.nombre);
                      return (
                        <div
                          key={comp.id}
                          className="w-64 lg:w-full shrink-0 bg-slate-50/90 dark:bg-gray-800/70 hover:bg-slate-100/80 dark:hover:bg-gray-800 rounded-2xl p-2.5 sm:p-3 flex items-center justify-between gap-3 snap-start border border-slate-200/80 dark:border-gray-700/80 transition-colors"
                        >
                          <div className="w-11 h-11 rounded-xl bg-white dark:bg-gray-900 border border-slate-200/70 dark:border-gray-700 flex items-center justify-center p-1 shrink-0">
                            <img
                              src={getOptimizedImageUrl(comp.imagen, 96)}
                              alt={cleanCompName}
                              width="40"
                              height="40"
                              loading="lazy"
                              decoding="async"
                              className="max-h-full max-w-full object-contain select-none"
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-xs sm:text-[13px] text-slate-900 dark:text-gray-100 leading-snug line-clamp-2 break-words">
                              {cleanCompName}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="text-xs font-extrabold text-[#d2414c] dark:text-red-400 tabular-nums">
                                {formatCOP(comp.precio)}
                              </span>
                              {comp.tamano && (
                                <span className="text-[11.5px] font-medium text-slate-600 dark:text-gray-400">
                                  · {comp.tamano}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onAddComplemento?.({ ...comp, nombre: cleanCompName })
                            }
                            aria-label={`Agregar ${cleanCompName} al carrito`}
                            className="px-3 py-2 rounded-xl bg-white dark:bg-gray-900 hover:bg-[#d2414c] hover:text-white text-slate-800 dark:text-gray-200 border border-slate-200 dark:border-gray-700 hover:border-[#d2414c] text-xs font-extrabold shadow-2xs active:scale-95 transition cursor-pointer shrink-0 inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
                            <span>Agregar</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Resumen del Pedido (con desglose rápido por ítem) + Domicilio + CTA Principal */}
              <div
                className={`px-4 sm:px-6 ${
                  isAnyStudioOpen
                    ? "py-3 lg:py-5 space-y-2.5 lg:space-y-3.5"
                    : "py-4 lg:py-5 space-y-3.5"
                } mt-auto bg-white dark:bg-gray-900`}
              >
                <div className="space-y-2.5">
                  <div className="hidden lg:flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-gray-200">
                      Resumen de tu pedido
                    </h3>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-gray-400 tabular-nums">
                      {cart.length} {cart.length === 1 ? "línea" : "líneas"} · {totalUnits} und.
                    </span>
                  </div>

                  {/* Desglose rápido por producto en escritorio para verificación inmediata */}
                  {cart.length > 0 && (
                    <div className="hidden lg:block p-3 rounded-2xl bg-slate-50/90 dark:bg-gray-800/50 border border-slate-200/75 dark:border-gray-800 space-y-1.5 max-h-40 overflow-y-auto scrollbar-thin">
                      {cart.map((summaryItem, sIdx) => {
                        const sAdds = (Array.isArray(summaryItem.adiciones) ? summaryItem.adiciones : []).reduce(
                          (acc, a) => acc + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
                          0
                        );
                        const sLineTotal = ((Number(summaryItem.precio) || 0) + sAdds) * (Number(summaryItem.cantidad) || 1);
                        return (
                          <div
                            key={summaryItem.uiLineId || summaryItem.cartItemId || `${summaryItem.id}-${sIdx}`}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-700 dark:text-gray-300 truncate">
                              <strong className="text-slate-900 dark:text-white tabular-nums">{summaryItem.cantidad}×</strong>{" "}
                              {sanitizeBrandProductName(summaryItem.nombre)}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-gray-100 tabular-nums shrink-0">
                              {formatCOP(sLineTotal)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {promoSavingsTotal > 0 ? (
                    <>
                      <div
                        className={`${
                          isAnyStudioOpen ? "hidden lg:flex" : "flex"
                        } justify-between items-center text-xs sm:text-sm text-slate-600 dark:text-gray-400`}
                      >
                        <span>Precio regular ({totalUnits})</span>
                        <span className="font-semibold text-slate-700 dark:text-gray-300 tabular-nums">
                          {formatCOP(clientSubtotal + promoSavingsTotal)}
                        </span>
                      </div>

                      <div
                        className={`${
                          isAnyStudioOpen ? "hidden lg:flex" : "flex"
                        } justify-between items-center text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400`}
                      >
                        <span>Descuento por eventos</span>
                        <span className="font-bold tabular-nums">
                          -{formatCOP(promoSavingsTotal)}
                        </span>
                      </div>

                      <div
                        className={`${
                          isAnyStudioOpen ? "hidden lg:flex" : "flex"
                        } justify-between items-center text-xs sm:text-sm text-slate-700 dark:text-gray-300 pt-1.5 border-t border-slate-200/75 dark:border-gray-800`}
                      >
                        <span className="font-semibold">Subtotal</span>
                        <span className="font-bold text-slate-900 dark:text-gray-100 tabular-nums">
                          {formatCOP(clientSubtotal)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div
                      className={`${
                        isAnyStudioOpen ? "hidden lg:flex" : "flex"
                      } justify-between items-center text-xs sm:text-sm text-slate-700 dark:text-gray-300`}
                    >
                      <span>Subtotal de productos ({totalUnits})</span>
                      <span className="font-bold text-slate-900 dark:text-gray-100 tabular-nums">
                        {formatCOP(clientSubtotal)}
                      </span>
                    </div>
                  )}

                  {discountPercent > 0 && (
                    <div
                      className={`${
                        isAnyStudioOpen ? "hidden lg:flex" : "flex"
                      } justify-between items-center text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/45 px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Beneficio Fidelidad ({discountPercent}%)</span>
                      </span>
                      <span className="font-extrabold tabular-nums">
                        -{formatCOP(clientDiscountMonto)}
                      </span>
                    </div>
                  )}

                  {/* Aviso contextual: envío en tienda online o mostrador en POS */}
                  <div
                    className={`${
                      isAnyStudioOpen ? "hidden lg:flex" : "flex"
                    } items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-gray-800/70 border border-slate-200/85 dark:border-gray-700/80 text-xs text-slate-700 dark:text-gray-300 leading-relaxed`}
                  >
                    {isPosMode ? (
                      <>
                        <Store className="w-4 h-4 text-slate-500 dark:text-gray-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="font-bold text-slate-900 dark:text-gray-100">
                            Mostrador físico:
                          </strong>{" "}
                          En el siguiente paso asignas cliente, modalidad (mesa o para llevar) y cobro en caja.
                        </span>
                      </>
                    ) : (
                      <>
                        <Truck className="w-4 h-4 text-slate-500 dark:text-gray-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="font-bold text-slate-900 dark:text-gray-100">
                            Sobre el envío:
                          </strong>{" "}
                          El costo del domicilio se cancela aparte al recibir tu pedido.
                        </span>
                      </>
                    )}
                  </div>

                  <div
                    className={`flex justify-between items-baseline ${
                      isAnyStudioOpen ? "lg:pt-3 lg:border-t" : "pt-3 border-t"
                    } border-slate-200/80 dark:border-gray-800`}
                  >
                    <div>
                      <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                        Total del pedido
                      </span>
                      <span className="lg:hidden block text-[11.5px] text-slate-500 dark:text-gray-400">
                        {isPosMode
                          ? "Cobro en caja · Mostrador físico"
                          : discountPercent > 0
                            ? `Incluye ${discountPercent}% fidelidad · Domicilio aparte`
                            : "Domicilio aparte al recibir"}
                      </span>
                    </div>
                    <span className="text-xl sm:text-[26px] font-black text-[#d2414c] dark:text-red-400 tabular-nums tracking-tight">
                      {formatCOP(totalCheckout)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={cartSharedConflicts.hasConflicts}
                  onClick={() => !cartSharedConflicts.hasConflicts && onProceedToCheckout?.()}
                  className={`w-full ${
                    isAnyStudioOpen ? "py-3 lg:py-4" : "py-4"
                  } px-5 font-extrabold rounded-2xl text-sm sm:text-base transition-all flex items-center justify-between gap-3 ${
                    cartSharedConflicts.hasConflicts
                      ? "bg-slate-400 dark:bg-gray-700 text-white/90 cursor-not-allowed opacity-80"
                      : "bg-[#d2414c] hover:bg-[#bf3742] text-white shadow-lg shadow-[#d2414c]/25 active:scale-[0.99] cursor-pointer"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Lock className="w-4 h-4 opacity-90" />
                    <span>
                      {cartSharedConflicts.hasConflicts
                        ? "Ajusta el stock agotado para continuar"
                        : isPosMode
                          ? "Cobrar / Finalizar Venta"
                          : "Continuar al Pago"}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 bg-black/15 px-3.5 py-1 rounded-xl font-black tabular-nums text-sm">
                    <span>{formatCOP(totalCheckout)}</span>
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

export default CartDrawer;

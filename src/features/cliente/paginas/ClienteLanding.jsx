import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { LogOut, LogIn, ShoppingCart, User, Search, Package, Clock, X, Plus, Minus, FileText, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, CheckCircle, Check, MapPin, CreditCard, Banknote, Smartphone, Phone, RefreshCw, Sun, Moon, Zap, Truck, Store, Info, Flame, Sparkles, AlertTriangle, ShieldCheck, Loader2, Star, Sliders, Coins, Beaker, Ban, ArrowRight, Globe, AlertCircle, CheckCircle2, Layers, Lock, Trash2, ChefHat, Leaf, Award, Tag } from "lucide-react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { useDarkMode } from "@/shared/hooks/useDarkMode";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { useCart } from "@/shared/context/CartContext";
import {
  getClientMeta,
  setClientMeta,
  subscribeCatalogUpdates
} from "@/shared/utils/secureStorage";
import { useUrlFilters } from "@/shared/hooks/useUrlFilters";

const STORE_URL_DEFAULTS = {
  cat: "",
  q: ""
};
import logoImg from "@/shared/assets/logo_optimized.webp";
import { FidelidadBadge, getNextLevelProgressInfo } from "@/shared/components/ui/FidelidadBadge";
import { StarRating } from "@/shared/components/ui/StarRating";
import { apiClient } from "@/shared/api/apiClient";
import { ventasService } from "@/features/ventas/servicios/ventasService";
import { categoriaProductosService } from "@/features/ventas/servicios/categoriaProductosService";
import { productosService } from "@/features/ventas/servicios/productosService";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { adicionesService } from "@/features/compras/servicios/adicionesService";
import { wompiService } from "@/features/ventas/servicios/wompiService";
import { eventosService } from "@/features/ventas/servicios/eventosService";
import { EventosCarousel } from "../componentes/EventosCarousel";
import { BrandHeroBanner } from "../componentes/BrandHeroBanner";
import { FoodIcon, FoodIconBadge, EventoTag, stripEmojis } from "@/shared/components/ui/FoodIcon";
import { EVENT_UI_THEME } from "@/shared/utils/eventoUtils";
import { getProductVariantSummary, isVariantActive } from "@/shared/utils/productVariantUtils";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import { resolveValidAdicionImage } from "@/shared/utils/adicionUtils";
import { ClienteFooter } from "../componentes/ClienteFooter";
import { isEssentialIngredient } from "@/shared/utils/ingredientUtils";
const ClienteAuthModal = lazy(() => import("../componentes/ClienteAuthModal").then((m) => ({ default: m.ClienteAuthModal })));
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { resolveComboDrinkConfig, getDrinkRemainingStock } from "@/shared/utils/comboDrinkUtils";
import { userHasClienteRole, userHasStaffRole } from "@/shared/utils/userRoleUtils";
import {
  formatTime12h,
  formatDateSafe,
  isEventActiveInColombia,
  evaluateEventVigencia,
  parseDateOnlySafe
} from "@/shared/utils/dateUtils";
import { matchesSmartSearch } from "@/shared/utils/searchUtils";

const FastFoodProductModal = lazy(() => import("@/shared/components/ui/FastFoodProductModal"));
const ProductoResenasModal = lazy(() => import("../componentes/ProductoResenasModal").then(m => ({ default: m.ProductoResenasModal })));
const CartDrawer = lazy(() => import("../componentes/CartDrawer"));

const defaultCategoryIcons = {
  "hamburguesas": { icon: "burger", color: "from-[#fff5f5] to-[#fae8e8]" },
  "salchipapas": { icon: "fries", color: "from-[#fff5f5] to-[#fae8e8]" },
  "perros calientes": { icon: "hotdog", color: "from-[#fff5f5] to-[#fae8e8]" },
  "perros": { icon: "hotdog", color: "from-[#fff5f5] to-[#fae8e8]" },
  "pollo": { icon: "chicken", color: "from-[#fff5f5] to-[#fae8e8]" },
  "bebidas": { icon: "drink", color: "from-[#fff5f5] to-[#fae8e8]" },
  "refrescos": { icon: "drink", color: "from-[#fff5f5] to-[#fae8e8]" },
  "acompañamientos": { icon: "sides", color: "from-[#fff5f5] to-[#fae8e8]" },
  "combos": { icon: "combo", color: "from-[#fff5f5] to-[#fae8e8]" },
  "postres": { icon: "cake", color: "from-[#fff5f5] to-[#fae8e8]" },
  "helados": { icon: "icecream", color: "from-[#fff5f5] to-[#fae8e8]" },
  "entradas": { icon: "taco", color: "from-[#fff5f5] to-[#fae8e8]" },
  "pizzas": { icon: "pizza", color: "from-[#fff5f5] to-[#fae8e8]" }
};

const getCategoryMeta = (nombre) => {
  const key = String(nombre || "").toLowerCase().trim();
  const baseTone = "from-[#fff5f5] to-[#fae8e8]";
  if (key.includes("hambur")) return { icon: "burger", color: baseTone };
  if (key.includes("perro") || key.includes("hot dog")) return { icon: "hotdog", color: baseTone };
  if (key.includes("salchipapa")) return { icon: "fries", color: baseTone };
  if (key.includes("papa")) return { icon: "fries", color: baseTone };
  if (key.includes("pollo") || key.includes("alitas") || key.includes("nugget")) return { icon: "chicken", color: baseTone };
  if (key.includes("pizza")) return { icon: "pizza", color: baseTone };
  if (key.includes("combo")) return { icon: "combo", color: baseTone };
  if (key.includes("bebida") || key.includes("gaseosa") || key.includes("jugo") || key.includes("refresco")) return { icon: "drink", color: baseTone };
  if (key.includes("postre") || key.includes("torta") || key.includes("pastel")) return { icon: "cake", color: baseTone };
  if (key.includes("helado")) return { icon: "icecream", color: baseTone };
  if (key.includes("acompa") || key.includes("side") || key.includes("guarnic")) return { icon: "sides", color: baseTone };
  if (key.includes("ensalada")) return { icon: "salad", color: baseTone };
  if (key.includes("entrada") || key.includes("snack") || key.includes("taco")) return { icon: "taco", color: baseTone };
  return defaultCategoryIcons[key] || { icon: "plate", color: baseTone };
};

const resolveCategoryThumbnail = (cat, productos = []) => {
  if (!cat) return null;
  if (cat.icon && (cat.icon.includes("/") || cat.icon.includes("."))) {
    return getOptimizedImageUrl(cat.icon, 160);
  }
  const catId = Number(cat.idCategoriaProducto || cat.id || 0);
  const catName = String(cat.nombre || "").toLowerCase().trim();
  if (Array.isArray(productos) && productos.length > 0) {
    const matchedProd = productos.find((p) => {
      const hasImg = p?.imagen && (p.imagen.includes("/") || p.imagen.includes("."));
      if (!hasImg) return false;
      const pCatId = Number(p.idCategoriaProducto || p.categoriaId || 0);
      const pCatName = String(p.categoriaNombre || p.categoria || "").toLowerCase().trim();
      return (catId > 0 && pCatId === catId) || (catName && pCatName && (pCatName === catName || pCatName.includes(catName) || catName.includes(pCatName)));
    });
    if (matchedProd?.imagen) {
      return getOptimizedImageUrl(matchedProd.imagen, 160);
    }
  }
  if (catName.includes("hambur")) return "/hero-burger.webp";
  if (catName.includes("perro") || catName.includes("hot dog")) return "/images/perro-colombiano-1.webp";
  if (catName.includes("combo")) return "/images/Fast-food-combo-meal-1.webp";
  if (catName.includes("bebida") || catName.includes("gaseosa") || catName.includes("refresco")) return "/images/Gaseosas.webp";
  if (catName.includes("salchipapa")) return "/images/Salchipapa-criolla.webp";
  if (catName.includes("acompa") || catName.includes("papa") || catName.includes("side")) return "/images/images (salchipapa ).webp";
  return null;
};

const categoriasDefault = [
  { id: 1, nombre: "Perros Calientes", icon: "hotdog", color: "from-[#fff5f5] to-[#fae8e8]" },
  { id: 2, nombre: "Combos", icon: "combo", color: "from-[#fff5f5] to-[#fae8e8]" },
  { id: 3, nombre: "Hamburguesas", icon: "burger", color: "from-[#fff5f5] to-[#fae8e8]" },
  { id: 4, nombre: "Bebidas", icon: "drink", color: "from-[#fff5f5] to-[#fae8e8]" },
  { id: 5, nombre: "Salchipapas Gourmet", icon: "fries", color: "from-[#fff5f5] to-[#fae8e8]" },
  { id: 6, nombre: "Acompañamientos", icon: "sides", color: "from-[#fff5f5] to-[#fae8e8]" }
];

const productosDefault = [];

const eventosDefault = [];

const adicionesDisponibles = [];

export const getAdicionImage = (ad) => {
  return resolveValidAdicionImage(ad);
};

const fichasTecnicasDefault = {};

export const OFFICIAL_DRINK_IMAGES = {
  coca_cola: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135864/hynoiytmhuddsnatwcxz.png",
  coca_cola_light: "/images/drinks/coca_cola_light_400ml.png",
  manzana: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135903/lhmojjdrn1bzp3dsz47f.png",
  pepsi: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135953/upv7fsv9osr2f7ap6cbn.png",
  colombiana: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png",
  sprite: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136141/cpxa3npdfd0lyxjizicy.png",
  quatro: "/images/drinks/quatro_400ml.png",
  agua: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789342838/pj5qlfpmxeddkkmjauyw.png",
  uva: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790137310/fxidthj8xu1nuvp0khfo.png",
  naranja: "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png"
};

export const resolveDrinkImage = (item) => {
  if (!item) return OFFICIAL_DRINK_IMAGES.coca_cola;
  if (typeof item.imagen === "string" && (item.imagen.startsWith("http") || item.imagen.startsWith("/images/"))) {
    return item.imagen;
  }
  const name = String(item.nombre || item || "").toLowerCase();
  if (name.includes("coca") && (name.includes("sin az") || name.includes("light") || name.includes("zero"))) {
    return OFFICIAL_DRINK_IMAGES.coca_cola_light;
  }
  if (name.includes("coca")) return OFFICIAL_DRINK_IMAGES.coca_cola;
  if (name.includes("manzana")) return OFFICIAL_DRINK_IMAGES.manzana;
  if (name.includes("pepsi")) return OFFICIAL_DRINK_IMAGES.pepsi;
  if (name.includes("colombiana")) return OFFICIAL_DRINK_IMAGES.colombiana;
  if (name.includes("sprite")) return OFFICIAL_DRINK_IMAGES.sprite;
  if (name.includes("quatro") || name.includes("cuatro")) return OFFICIAL_DRINK_IMAGES.quatro;
  if (name.includes("agua") || name.includes("cristal")) return OFFICIAL_DRINK_IMAGES.agua;
  if (name.includes("uva")) return OFFICIAL_DRINK_IMAGES.uva;
  if (name.includes("naranja")) return OFFICIAL_DRINK_IMAGES.naranja;
  return OFFICIAL_DRINK_IMAGES.coca_cola;
};

export const isDrinkProduct = (item) => {
  if (!item) return false;
  const catId = Number(item.idCategoriaProducto !== undefined ? item.idCategoriaProducto : item.categoria);
  const catName = String(item.categoriaNombre || item.categoria?.nombre || (typeof item.categoria === "string" ? item.categoria : "") || "").toLowerCase();
  const name = String(item.nombre || "").toLowerCase();
  const tipo = String(item.tipo || "").toLowerCase();

  // EXCLUSIÓN ESTRICTA: Platos fuertes, combos, hamburguesas, perros y papas NUNCA son bebidas simples
  if (
    catId === 1 || // Hamburguesas
    catId === 2 || // Perros Calientes
    catId === 3 || // Salchipapas Gourmet
    catId === 5 || // Combos
    catName.includes("hamburguesa") ||
    catName.includes("combo") ||
    catName.includes("perro") ||
    catName.includes("salchipapa") ||
    catName.includes("acompañamiento") ||
    name.includes("hamburguesa") ||
    name.includes("burger") ||
    name.includes("combo") ||
    name.includes("perro") ||
    name.includes("salchipapa") ||
    name.includes("papas con") ||
    tipo === "combo" ||
    tipo === "plato fuerte"
  ) {
    return false;
  }

  return (
    catId === 4 ||
    tipo === "bebida" ||
    catName.includes("bebida") ||
    catName.includes("gaseosa") ||
    catName.includes("refresco") ||
    name.includes("gaseosa") ||
    name.includes("coca-cola") ||
    name.includes("coca cola") ||
    name.includes("postobón") ||
    name.includes("postobon") ||
    name.includes("pepsi") ||
    name.includes("colombiana") ||
    name.includes("sprite") ||
    name.includes("cuatro") ||
    name.includes("agua cristal") ||
    name.includes("cristal sin gas") ||
    name.includes("h2oh") ||
    name.includes("mr tea") ||
    name.includes("jugo") ||
    name.includes("hit")
  );
};

// Los complementos de la orden se cargan 100% en vivo desde la base de datos MySQL (activeProductos)
export const COMPLEMENTOS_ORDEN = [];

export const getIngredientesPersonalizables = (producto, ficha) => {
  if (!producto || isDrinkProduct(producto)) return [];

  const CANDIDATOS_BASE = [
    { id: "salsa_queso", nombre: "Salsa de queso", icono: "salsa_queso", aliases: ["salsa de queso", "queso fundido", "salsa", "salsas", "sauce"] },
    { id: "jalapenos", nombre: "Jalapeños", icono: "jalapenos", aliases: ["jalapeño", "jalapeno", "jalapeños", "jalapenos", "picante", "chile"] },
    { id: "tomate", nombre: "Tomate", icono: "tomate", aliases: ["tomate", "tomato"] },
    { id: "cebolla", nombre: "Cebolla", icono: "cebolla", aliases: ["cebolla", "onion"] },
    { id: "guacamole", nombre: "Guacamole", icono: "guacamole", aliases: ["guacamole", "aguacate", "avocado"] },
    { id: "suero_costeno", nombre: "Suero Costeño", icono: "suero_costeno", aliases: ["suero", "suero costeño", "suero costeno", "suerito"] },
    { id: "lechuga", nombre: "Lechuga", icono: "lettuce", aliases: ["lechuga", "lettuce"] },
    { id: "queso", nombre: "Queso", icono: "cheese", aliases: ["queso", "cheddar", "mozzarella", "cheese"] },
    { id: "tocineta", nombre: "Tocineta", icono: "bacon", aliases: ["tocineta", "tocino", "bacon"] },
    { id: "ripio", nombre: "Ripio de papa", icono: "fries", aliases: ["ripio", "papas ripio", "chips"] }
  ];

  let allIngStrings = [];
  if (ficha?.detalles && Array.isArray(ficha.detalles)) {
    allIngStrings.push(...ficha.detalles.map(d => String(d.insumo?.nombre || d.nombreInsumo || "").toLowerCase()));
  }
  if (ficha?.ingredientes && Array.isArray(ficha.ingredientes)) {
    allIngStrings.push(...ficha.ingredientes.map(s => String(s).toLowerCase()));
  }
  if (producto?.descripcion) {
    allIngStrings.push(String(producto.descripcion).toLowerCase());
  }
  const combinedText = allIngStrings.join(" ");

  // Filtrado estricto: solo ingredientes que realmente forman parte de este producto
  return CANDIDATOS_BASE.filter(c => c.aliases.some(alias => combinedText.includes(alias)));
};

function FichaTecnicaProductoCliente({ ficha, producto }) {
  const [open, setOpen] = useState(false);
  if (!ficha && !producto) return null;

  // Extract ingredients list from API format or default object
  let listaIngredientes = [];
  if (ficha?.detalles && Array.isArray(ficha.detalles) && ficha.detalles.length > 0) {
    listaIngredientes = ficha.detalles.map(d => {
      const nombre = d.insumo?.nombre || d.nombreInsumo || `Insumo #${d.idInsumo}`;
      const cant = d.cantidad ? ` (${d.cantidad} ${d.unidadMedida || d.insumo?.unidadMedida || 'und'})` : '';
      return `${nombre}${cant}`;
    });
  } else if (ficha?.ingredientes && Array.isArray(ficha.ingredientes)) {
    listaIngredientes = ficha.ingredientes;
  } else if (producto?.descripcion) {
    listaIngredientes = producto.descripcion.split(',').map(s => s.trim()).filter(Boolean);
  }

  const tiempoPrep = ficha?.tiempoPreparacion || 15;
  const rendimientoText = ficha?.rendimiento || ficha?.tamano || "1 porción";

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden mt-3 bg-gray-50/50 dark:bg-gray-800/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
      >
        <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 flex items-center gap-2">
          <FileText className="w-4 h-4 text-red-500" />
          Ingredientes y Preparación
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>

      {open && (
        <div className="p-4 space-y-3 bg-white dark:bg-gray-900">
          {/* Quick Metrics */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-red-50/80 dark:bg-red-950/30 rounded-xl p-2.5 text-center border border-red-100 dark:border-red-900/40">
              <p className="text-[10px] uppercase font-bold text-red-600 dark:text-red-400 flex items-center justify-center gap-1">
                <Clock className="w-3 h-3" /> Tiempo Estimado
              </p>
              <p className="text-sm font-black text-gray-900 dark:text-gray-100 mt-0.5">{tiempoPrep} minutos</p>
            </div>
            <div className="bg-amber-50/80 dark:bg-amber-950/30 rounded-xl p-2.5 text-center border border-amber-100 dark:border-amber-900/40">
              <p className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400">Rendimiento</p>
              <p className="text-sm font-black text-gray-900 dark:text-gray-100 mt-0.5">{rendimientoText}</p>
            </div>
          </div>

          {/* Ingredientes / Insumos */}
          <div>
            <p className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-red-500" />
              Insumos e Ingredientes ({listaIngredientes.length}):
            </p>
            {listaIngredientes.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {listaIngredientes.map((ing, i) => (
                  <span
                    key={i}
                    className="text-xs font-medium bg-red-50 dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-red-100 dark:border-gray-700 px-2.5 py-1 rounded-xl shadow-2xs flex items-center gap-1.5"
                  >
                    <FoodIcon name="salad" size={13} className="text-emerald-500 shrink-0" />
                    <span>{ing}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400 italic">Ingredientes frescos preparados al momento.</p>
            )}
          </div>

          {/* Procedimiento o especificaciones si existen */}
          {ficha?.procedimiento && ficha.procedimiento !== "n/A" && (
            <div className="pt-1">
              <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">Preparación:</p>
              <p className="text-xs text-gray-600 dark:text-gray-300 italic line-clamp-2">{ficha.procedimiento}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ClienteLanding() {
  const { user, logout, isAuthenticated, refreshUser } = useAuth();
  const navigate = useNavigate();

  const isStaffUser = useMemo(() => {
    if (!isAuthenticated || !user) return false;
    return userHasStaffRole(user);
  }, [isAuthenticated, user]);

  const hasClienteBenefits = useMemo(() => {
    if (!isAuthenticated || !user) return false;
    return userHasClienteRole(user) || !userHasStaffRole(user);
  }, [isAuthenticated, user]);
  const { cart, addToCart, replaceCartItem, updateQuantity, updateItemAdiciones, removeFromCart, clearCart, syncCartWithCatalog, getTotalItems, getSubtotal, getProductQuantityInCart, getLiveAvailableStock, autoFitCartToStock } = useCart();
  const [darkMode, toggleDarkMode] = useDarkMode();
  const { success, error, warning, info, confirmAction, confirmLogout } = useNotifications();

  const { filters: storeFilters, setFilter: setStoreFilter } = useUrlFilters(STORE_URL_DEFAULTS);
  const selectedCategoria = storeFilters.cat ? (Number.isNaN(Number(storeFilters.cat)) ? storeFilters.cat : Number(storeFilters.cat)) : null;
  const setSelectedCategoria = useCallback((val) => setStoreFilter("cat", val ?? "", { resetPage: false }), [setStoreFilter]);
  const searchTerm = storeFilters.q;
  const setSearchTerm = useCallback((val) => setStoreFilter("q", val ?? "", { resetPage: false }), [setStoreFilter]);
  const categoryCarouselRef = useRef(null);
  const [categoryScrollState, setCategoryScrollState] = useState({
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false
  });

  const updateCategoryScrollState = useCallback(() => {
    const el = categoryCarouselRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const hasOverflow = maxScroll > 6;
    const canScrollLeft = hasOverflow && el.scrollLeft > 4;
    const canScrollRight = hasOverflow && el.scrollLeft < maxScroll - 4;
    setCategoryScrollState((prev) =>
      prev.hasOverflow === hasOverflow &&
      prev.canScrollLeft === canScrollLeft &&
      prev.canScrollRight === canScrollRight
        ? prev
        : { hasOverflow, canScrollLeft, canScrollRight }
    );
  }, []);

  const scrollCategories = (direction) => {
    if (categoryCarouselRef.current) {
      const scrollAmount = direction === "left" ? -280 : 280;
      categoryCarouselRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
      window.setTimeout(updateCategoryScrollState, 320);
    }
  };
  const [showCart, setShowCart] = useState(false);
  const [showEmptyCartLoginModal, setShowEmptyCartLoginModal] = useState(false);

  const [showProductModal, setShowProductModal] = useState(false);
  const [productoSeleccionado, setProductoSeleccionado] = useState(null);
  const [editingCartItem, setEditingCartItem] = useState(null);
  const [modalInitialTab, setModalInitialTab] = useState("personalizar");
  const [showResenasModal, setShowResenasModal] = useState(false);

  // Real-time ticker for live countdowns (descuenta segundo a segundo de forma fluida)
  const [liveTick, setLiveTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) setLiveTick(Date.now());
    }, 1000);
    return () => clearInterval(t);
  }, []);
  const [productoParaResenas, setProductoParaResenas] = useState(null);
  const [ratingsMap, setRatingsMap] = useState({});

  const [pedidos, setPedidos] = useState([]);
  const [loadingPedidos, setLoadingPedidos] = useState(false);

  const [categoriasList, setCategoriasList] = useState([]);
  const [productosList, setProductosList] = useState([]);
  const [fichasMap, setFichasMap] = useState(fichasTecnicasDefault);
  const [eventosList, setEventosList] = useState(eventosDefault);
  const [currentCarouselTheme, setCurrentCarouselTheme] = useState(null);

  const refreshRatingsMap = useCallback(() => {
    const pIdSet = new Set(productosList.map((p) => p?.id || p?.idProducto).filter(Boolean));
    if (Array.isArray(eventosList)) {
      eventosList.forEach((e) => {
        if (e?.idProducto) pIdSet.add(e.idProducto);
        if (e?.productosAsociados) {
          try {
            const parsed = typeof e.productosAsociados === "string"
              ? JSON.parse(e.productosAsociados)
              : e.productosAsociados;
            if (Array.isArray(parsed)) {
              parsed.forEach((a) => {
                const aId = a?.idProducto || a?.id;
                if (aId) pIdSet.add(aId);
              });
            }
          } catch {
            // ignorar JSON inválido
          }
        }
      });
    }
    const pIds = Array.from(pIdSet).filter(Boolean).join(",");
    if (!pIds) return;
    apiClient.get(`/resenas/ratings?ids=${pIds}`)
      .then((res) => { if (res) setRatingsMap(res); })
      .catch(() => {});
  }, [productosList, eventosList]);

  const hasActiveEvents = useMemo(() => {
    if (!Array.isArray(eventosList) || eventosList.length === 0) return false;
    return eventosList.some((e) => isEventActiveInColombia(e, liveTick));
  }, [eventosList, liveTick]);

  // Abrir carrito automáticamente si se regresa desde /producto/:id con ?openCart=1
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("openCart") === "1") {
      setShowCart(true);
      params.delete("openCart");
      const nextSearch = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`);
    }
  }, []);

  // Manejador de flecha Atrás / Adelante del navegador (popstate) para cerrar modales sin salir de la página
  useEffect(() => {
    const handlePopState = () => {
      if (showCart) {
        setShowCart(false);
      } else if (showProductModal) {
        setShowProductModal(false);
      } else if (showResenasModal) {
        setShowResenasModal(false);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [showCart, showProductModal, showResenasModal]);
  const [adicionesList, setAdicionesList] = useState(adicionesDisponibles);

  const [dismissedGoogleBanner, setDismissedGoogleBanner] = useState(() => {
    return sessionStorage.getItem("chazin_google_banner_dismissed") === "true";
  });

  const isGoogleUser = Boolean(
    user?.esUsuarioGoogle ||
    (user?.foto && user?.foto.includes("googleusercontent.com")) ||
    (user?.avatar && user?.avatar.includes("googleusercontent.com"))
  );

  const googlePendingFields = useMemo(() => {
    if (!isAuthenticated || !isGoogleUser) return [];
    const fields = [];
    const rawDoc = user?.numeroDocumento || user?.documento || "";
    if (!rawDoc || String(rawDoc).trim().length < 6) {
      fields.push("cédula");
    }
    const rawTel = user?.telefono || "";
    if (!rawTel || String(rawTel).trim().length < 7) {
      fields.push("teléfono");
    }
    let rawDir = user?.direccion || "";
    if (typeof rawDir === "string" && rawDir.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(rawDir);
        rawDir = parsed.direccion || "";
      } catch (e) {}
    }
    if (!rawDir || String(rawDir).trim().length < 5) {
      fields.push("dirección");
    }
    return fields;
  }, [isAuthenticated, isGoogleUser, user?.numeroDocumento, user?.documento, user?.telefono, user?.direccion]);

  const rawUserDoc = user?.numeroDocumento || user?.documento || "";
  const tieneDocRegistrado = Boolean(rawUserDoc && String(rawUserDoc).trim().length >= 6);

  // Ref y desplazamiento suave para carrusel 'Complementa tu orden' en Carrito
  const complementosRef = useRef(null);
  const scrollComplementos = (direction) => {
    if (complementosRef.current) {
      const scrollAmount = direction === "left" ? -170 : 170;
      complementosRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  const handleAddComplemento = (item) => {
    const comboInfo = resolveComboDrinkConfig(item);
    if (comboInfo.isComboWithDrinks) {
      const fullProd = activeProductos.find((p) => String(p.idProducto || p.id) === String(item.idProducto || item.id)) || item;
      const pid = fullProd.idProducto || fullProd.id;
      setShowCart(false);
      navigate(`/producto/${pid}`, { state: { producto: fullProd } });
      warning("Bebida requerida", `Elige las ${comboInfo.requiredDrinksPerUnit} bebida(s) incluida(s) de "${item.nombre}" antes de agregarlo.`);
      return;
    }
    const itemStock = Number(item.stock !== undefined ? item.stock : 0);
    const isItemExpired = Boolean(item.vencido || item.tieneInsumoVencido || item.motivoAgotado === "INSUMO_VENCIDO");
    if (isItemExpired || item.agotado || itemStock <= 0 || item.estado === "Inactivo" || item.estado === 0) {
      warning(
        isItemExpired ? "Insumo vencido — no disponible" : "Producto agotado por el momento",
        isItemExpired
          ? `Lo sentimos, "${item.nombre}" depende de un insumo vencido y no está disponible para la venta.`
          : `Lo sentimos, "${item.nombre}" está agotado en este momento y no está disponible.`
      );
      return;
    }
    const res = addToCart({
      id: item.id || item.idProducto,
      idProducto: item.idProducto || item.id,
      idVariante: item.esVarianteBase ? (item.idVariante || null) : (item.idVariante || item.id || item.idProducto),
      esVarianteBase: Boolean(item.esVarianteBase ?? true),
      nombre: item.nombre,
      precio: Number(item.precio),
      cantidad: 1,
      stock: itemStock,
      imagen: item.imagen,
      adiciones: [],
      personalizaciones: []
    });
    if (res && res.success === false) {
      error("Stock insuficiente", res.message || "No hay más unidades disponibles.");
    } else {
      success("¡Antojo agregado!", `${item.nombre} se sumó a tu orden.`);
    }
  };

  // Detectar retorno desde Wompi (si se completó pago vía checkout web directo)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const wompiTxId = params.get("id");
    if (wompiTxId) {
      window.history.replaceState({}, document.title, window.location.pathname);

      (async () => {
        try {
          const verificacion = await wompiService.verificarTransaccion(wompiTxId);
          if (verificacion && verificacion.aprobado) {
            success("¡Pago Aprobado con Wompi!", `Tu pedido ${verificacion.numeroVenta || ''} fue aprobado y enviado a cocina.`);
            clearCart();
            navigate("/perfil?tab=pedidos", { state: { tab: "pedidos" } });
          } else if (verificacion && verificacion.estado === 'PENDING') {
            success("Pago en Proceso", "Tu banco está verificando el pago. Puedes seguir su estado en Mi Perfil.");
            clearCart();
            navigate("/perfil?tab=pedidos", { state: { tab: "pedidos" } });
          } else {
            error("Pago No Completado", `La transacción fue ${verificacion?.estado || 'rechazada'}. Puedes intentar de nuevo.`);
          }
        } catch (err) {
          console.error("Error verificando transacción de retorno de Wompi:", err);
        }
      })();
    }
  }, []);

  // Fetch catalog categories & products dynamically from API + sincronización en vivo con carrito
  const lastCatalogFetchRef = useRef(0);
  const fetchCatalog = useCallback(async (forceRefresh = false) => {
    try {
      lastCatalogFetchRef.current = Date.now();
      const [catsRes, prodsRes, fichasRes, adicRes, evtsRes] = await Promise.allSettled([
        categoriaProductosService.getCategorias(),
        productosService.getProductos(forceRefresh ? { refresh: "true" } : null),
        fichasTecnicasService.getFichas(),
        adicionesService.getAdiciones({ forceRefresh }),
        eventosService.getEventos()
      ]);

      const activeEvts = evtsRes.status === "fulfilled" && Array.isArray(evtsRes.value)
        ? evtsRes.value
        : [];
      if (evtsRes.status === "fulfilled" && Array.isArray(evtsRes.value)) {
        setEventosList(evtsRes.value);
      }

      if (catsRes.status === "fulfilled" && Array.isArray(catsRes.value) && catsRes.value.length > 0) {
        const apiCats = catsRes.value
          .filter(c => (c.estado === 'Activo' || c.estado === 1 || c.estado === undefined))
          .filter(c => !['ssss', 'fghjk', 'dfg', 'test', '1', '3', '4', '5', '6', '7'].includes(c.nombre?.trim()?.toLowerCase?.()) && !c.nombre?.startsWith('__SISTEMA'))
          .map(c => {
            const meta = getCategoryMeta(c.nombre);
            return {
              id: c.id || c.idCategoriaProducto,
              idCategoriaProducto: c.idCategoriaProducto || c.id,
              nombre: c.nombre,
              icon: c.icon || meta.icon,
              color: meta.color
            };
          });
        setCategoriasList(apiCats.length > 0 ? apiCats : categoriasDefault);
      } else {
        setCategoriasList(categoriasDefault);
      }

      let apiAdicsList = [];
      if (adicRes.status === "fulfilled" && Array.isArray(adicRes.value) && adicRes.value.length > 0) {
        apiAdicsList = adicRes.value.map((a) => ({
          ...a,
          idAdicion: a.idAdicion || a.id,
          id: a.id || a.idAdicion,
          nombre: a.nombre,
          precio: parseFloat(a.precio || 0),
          stock: Number(a.stock !== undefined ? a.stock : (a.stockActual !== undefined ? a.stockActual : 0)),
          stockActual: Number(a.stockActual !== undefined ? a.stockActual : (a.stock !== undefined ? a.stock : 0)),
          tipo: a.tipo || "Adición",
          estado: a.estado !== undefined ? a.estado : 1,
          imagen: resolveValidAdicionImage(a)
        }));
        setAdicionesList(apiAdicsList);
      }

      if (prodsRes.status === "fulfilled" && Array.isArray(prodsRes.value) && prodsRes.value.length > 0) {
        const assocEvtsByProd = new Map();
        activeEvts.forEach((ev) => {
          if (!ev || !isEventActiveInColombia(ev)) return;
          let asociados = [];
          if (Array.isArray(ev.productosAsociados)) {
            asociados = ev.productosAsociados;
          } else if (typeof ev.productosAsociados === "string" && ev.productosAsociados.trim()) {
            try {
              const parsed = JSON.parse(ev.productosAsociados);
              if (Array.isArray(parsed)) asociados = parsed;
            } catch (_) {}
          }
          asociados.forEach((asoc) => {
            const pid = String(asoc?.idProducto ?? asoc?.id ?? "");
            if (!pid) return;
            if (!assocEvtsByProd.has(pid)) assocEvtsByProd.set(pid, []);
            assocEvtsByProd.get(pid).push({ ev, asoc });
          });
        });

        const apiProds = prodsRes.value
          .filter(p => p.id !== 0 && p.idProducto !== 0 && !p.nombre?.startsWith('__SISTEMA'))
          .map(p => {
            const isInactive = p.estado === 'Inactivo' || p.estado === 0;
            const rawStock = Number(p.stock !== undefined ? p.stock : (p.stockActual !== undefined ? p.stockActual : 0));
            const finalStock = isInactive ? 0 : rawStock;
            const prodIdNum = p.idProducto || p.id;
            const basePriceNum = Number(p.precio) || 0;

            const directEvts = Array.isArray(p.eventos) ? p.eventos : [];
            const seenEvtIds = new Set(directEvts.map((e) => String(e?.idEvento ?? e?.id ?? "")).filter(Boolean));
            const mergedEventos = [...directEvts];
            const extraEntries = assocEvtsByProd.get(String(prodIdNum)) || [];
            extraEntries.forEach(({ ev, asoc }) => {
              const evId = String(ev?.idEvento ?? ev?.id ?? "");
              if (evId && seenEvtIds.has(evId)) return;
              if (evId) seenEvtIds.add(evId);
              const matchDesc = asoc?.descuento !== undefined && asoc?.descuento !== null
                ? Number(asoc.descuento)
                : Number(ev.descuento || 0);
              const matchPrecio = Number(asoc?.precioPromocional || asoc?.nuevoPrecio || 0) ||
                (matchDesc > 0 && matchDesc < 100 && basePriceNum > 0
                  ? Math.round(basePriceNum * (1 - matchDesc / 100))
                  : (String(ev.idProducto) === String(prodIdNum) ? ev.nuevoPrecio : null));
              mergedEventos.push({
                ...ev,
                descuento: matchDesc,
                nuevoPrecio: matchPrecio
              });
            });

            return {
              id: p.id || p.idProducto,
              idProducto: prodIdNum,
              nombre: p.nombre,
              precio: basePriceNum,
              stock: finalStock,
              agotado: Boolean(p.agotado || isInactive || finalStock <= 0),
              estado: p.estado,
              categoria: p.categoria || (p.categoriaProducto ? p.categoriaProducto.nombre : ''),
              idCategoriaProducto: p.idCategoriaProducto,
              descripcion: p.descripcion,
              imagen: p.imagen,
              variantes: Array.isArray(p.variantes) ? p.variantes.filter((v) => isVariantActive(v)) : [],
              idVarianteBase: p.idVarianteBase || null,
              idVariantePrincipal: p.idVariantePrincipal || null,
              fichaTecnica: p.fichaTecnica || null,
              esCombo: Boolean(p.esCombo),
              configuracionCombo: p.configuracionCombo || null,
              itemsCombo: Array.isArray(p.itemsCombo) ? p.itemsCombo : [],
              tipoProducto: p.tipoProducto || null,
              esReventa: Boolean(p.esReventa || String(p.tipoProducto || "").toUpperCase() === "REVENTA"),
              vencido: Boolean(p.vencido || p.tieneInsumoVencido || p.motivoAgotado === "INSUMO_VENCIDO"),
              tieneInsumoVencido: Boolean(p.tieneInsumoVencido || p.vencido),
              motivoAgotado: p.motivoAgotado || null,
              adiciones: Array.isArray(p.adiciones) ? p.adiciones : [],
              adicionesDisponibles: Array.isArray(p.adicionesDisponibles) ? p.adicionesDisponibles : [],
              eventos: mergedEventos
            };
          });
        setProductosList(apiProds);

        // Sincronizar carrito guardado en localStorage contra el catálogo vivo (precios, nombres, stock, variantes, eventos y adiciones)
        syncCartWithCatalog(apiProds, activeEvts, apiAdicsList);

        // Fetch ratings
        const pIdSet = new Set(apiProds.map(p => p.id || p.idProducto));
        if (evtsRes.status === "fulfilled" && Array.isArray(evtsRes.value)) {
          evtsRes.value.forEach(e => {
            if (e.idProducto) pIdSet.add(e.idProducto);
            if (e.productosAsociados) {
              try {
                const parsed = typeof e.productosAsociados === "string" ? JSON.parse(e.productosAsociados) : e.productosAsociados;
                if (Array.isArray(parsed)) {
                  parsed.forEach(a => {
                    const aId = a.idProducto || a.id;
                    if (aId) pIdSet.add(aId);
                  });
                }
              } catch (err) {}
            }
          });
        }
        const pIds = Array.from(pIdSet).filter(Boolean).join(',');
        if (pIds) {
          apiClient.get(`/resenas/ratings?ids=${pIds}`)
            .then(res => { if (res) setRatingsMap(res); })
            .catch(() => {});
        }
      } else {
        setProductosList(productosDefault);
      }

      if (fichasRes.status === "fulfilled" && Array.isArray(fichasRes.value)) {
        const fMap = { ...fichasTecnicasDefault };
        fichasRes.value.forEach(f => {
          if (f.idProducto) {
            fMap[f.idProducto] = f;
          }
        });
        setFichasMap(fMap);
      }
    } catch (e) {
      console.warn("Error cargando catálogo dinámico en ClienteLanding:", e);
      setCategoriasList(categoriasDefault);
      setProductosList(productosDefault);
    }
  }, [syncCartWithCatalog]);

  useEffect(() => {
    fetchCatalog(false);
    const unsubCatalog = subscribeCatalogUpdates(() => {
      fetchCatalog(true);
    });
    const handleFocusRefresh = () => {
      if (Date.now() - lastCatalogFetchRef.current > 15000) {
        fetchCatalog(true);
      }
    };
    window.addEventListener("focus", handleFocusRefresh);
    return () => {
      unsubCatalog();
      window.removeEventListener("focus", handleFocusRefresh);
    };
  }, [fetchCatalog]);

  // Fetch client orders from backend + local history synchronization
  const fetchMyOrders = async () => {
    if (!isAuthenticated) return;
    try {
      setLoadingPedidos(true);
      const userId = user?.idUsuario || user?.id || user?._id;
      const metaOrderKey = String(userId || 'guest');
      const legacyOrderKey = `mis_pedidos_${metaOrderKey}`;
      let localHistory = getClientMeta("orders", metaOrderKey, null);
      if (!Array.isArray(localHistory)) {
        try {
          const legacyRaw = localStorage.getItem(legacyOrderKey);
          localHistory = legacyRaw ? JSON.parse(legacyRaw) : [];
          if (legacyRaw) {
            setClientMeta("orders", metaOrderKey, Array.isArray(localHistory) ? localHistory.slice(0, 50) : []);
            localStorage.removeItem(legacyOrderKey);
          }
        } catch (e) {
          localHistory = [];
        }
      }

      let backendOrders = [];
      let backendLoaded = false;
      const isUnpaidWompiIntention = (v) => {
        if (!v) return false;
        let obs = {};
        if (v.observaciones) {
          if (typeof v.observaciones === "object") obs = v.observaciones;
          else if (typeof v.observaciones === "string" && v.observaciones.trim().startsWith("{")) {
            try { obs = JSON.parse(v.observaciones); } catch (_) {}
          }
        }
        if (obs.wompiAbandonada === true) return true;
        if (obs.esDevolucion === true || v.esDevolucion === true) return false;
        const aprob = String(v.estadoAprobacion || obs.estadoAprobacion || "").toUpperCase().trim();
        if (aprob === "APROBADO") return false;
        if (obs.wompiTransactionId) return false;
        const isWompiOrOnline =
          Boolean(obs.wompiReference) ||
          Boolean(obs.esIntencionWompi) ||
          Boolean(obs.montoEnCentavos) ||
          String(obs.metodoPago || v.metodoPago || "").toLowerCase().includes("wompi") ||
          String(v.origen || obs.origen || "").toUpperCase() === "ONLINE" ||
          String(v.tipoVenta || "").toUpperCase() === "DOMICILIO";
        return isWompiOrOnline;
      };
      try {
        const data = await ventasService.getVentas({ misPedidos: true });
        if (data && Array.isArray(data)) {
          backendLoaded = true;
          backendOrders = data.filter(v => {
            if (isUnpaidWompiIntention(v)) return false;
            const matchesClient = Boolean(user?.idCliente && Number(v.idCliente) === Number(user.idCliente));
            if (isStaffUser) return matchesClient;
            return (
              matchesClient ||
              (userId && Number(v.idUsuario) === Number(userId)) ||
              v.clienteNombre === `${user?.nombre || ''} ${user?.apellidos || ''}`.trim()
            );
          });
        }
      } catch (err) {
        console.log("No se pudieron cargar pedidos del backend:", err);
      }

      // Map backend orders by id and code
      const backendMap = new Map();
      backendOrders.forEach(o => {
        const id = o.idVenta || o.id;
        const code = o.numeroVenta || o.codigoPedido;
        if (id) backendMap.set(String(id), o);
        if (code) backendMap.set(String(code), o);
      });

      const mergedPedidos = [];
      const processedBackendIds = new Set();

      // Check all orders the client previously placed
      for (const localOrd of localHistory) {
        const matched = backendMap.get(String(localOrd.id)) || backendMap.get(String(localOrd.numeroVenta));
        if (matched) {
          processedBackendIds.add(String(matched.idVenta || matched.id));
          let currentEstado = matched.estado || matched.estadoEntrega || 'Por Aprobar';
          if (matched.estadoAprobacion === 'RECHAZADO' || matched.estadoEntrega === 'CANCELADO') {
            currentEstado = 'Anulada';
          } else if (matched.estadoAprobacion === 'PENDIENTE') {
            currentEstado = 'Por Aprobar';
          } else if (matched.estadoEntrega === 'PREPARANDO') {
            currentEstado = 'En Preparación';
          } else if (matched.estadoEntrega === 'LISTO') {
            currentEstado = 'Listo';
          } else if (matched.estadoEntrega === 'ENTREGADO') {
            currentEstado = 'Completada';
          }

          localOrd.estado = currentEstado;
          mergedPedidos.push({
            id: matched.idVenta || matched.id || localOrd.id,
            numeroVenta: matched.numeroVenta || localOrd.numeroVenta,
            fecha: matched.fechaVenta ? new Date(matched.fechaVenta).toLocaleString('es-CO') : localOrd.fecha,
            items: localOrd.items || [],
            total: matched.total || localOrd.total,
            estado: currentEstado
          });
        } else if (!backendLoaded) {
          // Solo usar respaldo local si falló la conexión con el backend;
          // si el backend respondió, no resucitar intenciones Wompi abandonadas ya filtradas
          mergedPedidos.push({
            ...localOrd,
            estado: localOrd.estado || 'Anulada'
          });
        }
      }

      // Add any orders from backend that were not in localHistory
      for (const o of backendOrders) {
        const idStr = String(o.idVenta || o.id);
        if (!processedBackendIds.has(idStr)) {
          let currentEstado = o.estado || o.estadoEntrega || 'Por Aprobar';
          if (o.estadoAprobacion === 'RECHAZADO' || o.estadoEntrega === 'CANCELADO') {
            currentEstado = 'Anulada';
          } else if (o.estadoAprobacion === 'PENDIENTE') {
            currentEstado = 'Por Aprobar';
          } else if (o.estadoEntrega === 'PREPARANDO') {
            currentEstado = 'En Preparación';
          } else if (o.estadoEntrega === 'LISTO') {
            currentEstado = 'Listo';
          } else if (o.estadoEntrega === 'ENTREGADO') {
            currentEstado = 'Completada';
          }

          let itemsList = [{ nombre: 'Pedido de comida', cantidad: 1, precio: o.total }];
          if (o.detalles && o.detalles.length > 0) {
            itemsList = o.detalles.map(d => ({
              nombre: d.observaciones || `Producto #${d.idVariante}`,
              cantidad: d.cantidad,
              precio: d.precioUnitario
            }));
          }

          const newEntry = {
            id: o.idVenta || o.id,
            numeroVenta: o.numeroVenta || `VEN-${String(o.idVenta || o.id).padStart(4, '0')}`,
            fecha: o.fechaVenta ? new Date(o.fechaVenta).toLocaleString('es-CO') : 'Hoy',
            items: itemsList,
            total: o.total,
            estado: currentEstado
          };

          mergedPedidos.push(newEntry);
        }
      }

      setClientMeta("orders", metaOrderKey, mergedPedidos.slice(0, 50));
      setPedidos(mergedPedidos);
    } catch (err) {
      console.log("Error cargando pedidos:", err);
    } finally {
      setLoadingPedidos(false);
    }
  };

  useEffect(() => {
    fetchMyOrders();
  }, [isAuthenticated, user]);

  const handleCancelarPedido = async (pedidoId) => {
    const isConfirmed = await confirmAction(
      "¿Cancelar este pedido?",
      "Esta acción cambiará el estado del pedido a Cancelado. ¿Deseas continuar?"
    );
    if (!isConfirmed) return;

    try {
      await ventasService.cancelarVenta(pedidoId);
      success("Pedido cancelado", "Tu pedido fue cancelado exitosamente.");
      await Promise.all([fetchMyOrders(), refreshUser ? refreshUser().catch(() => {}) : Promise.resolve()]);
    } catch (err) {
      console.warn("Error cancelando pedido:", err);
      try {
        await ventasService.updateEstadoVenta(pedidoId, "CANCELADO");
        success("Pedido cancelado", "Tu pedido fue cancelado exitosamente.");
        await Promise.all([fetchMyOrders(), refreshUser ? refreshUser().catch(() => {}) : Promise.resolve()]);
      } catch (err2) {
        error("Error al cancelar pedido", err2.message || "No se pudo cancelar el pedido.");
      }
    }
  };

  const activeCategorias = categoriasList.length > 0 ? categoriasList : categoriasDefault;
  const rawActiveProductos = productosList.length > 0 ? productosList : productosDefault;
  // Productos de reventa / base agotados no deben mostrarse en la vista del cliente; solo cuando tengan stock disponible
  const isResaleExhaustedForClient = (p) => {
    const isReventa = Boolean(
      p?.esReventa ||
      String(p?.tipoProducto || "").toUpperCase() === "REVENTA" ||
      (!p?.esCombo && !p?.fichaTecnica && isDrinkProduct(p))
    );
    if (!isReventa) return false;
    const isExpired = Boolean(p?.vencido || p?.tieneInsumoVencido || p?.motivoAgotado === "INSUMO_VENCIDO");
    const stockVal = Number(p?.stock ?? 0);
    return Boolean(isExpired || p?.agotado || stockVal <= 0 || p?.estado === "Inactivo" || p?.estado === 0);
  };
  const activeProductos = useMemo(
    () => rawActiveProductos.filter((p) => !isResaleExhaustedForClient(p)),
    [rawActiveProductos]
  );
  const activeAdiciones = adicionesList.length > 0 ? adicionesList : adicionesDisponibles;

  // Filtrado estricto para que las adiciones sean toppings de comida reales, activos y sin duplicados
  const foodAdiciones = activeAdiciones.filter(ad =>
    !isDrinkProduct(ad) &&
    ad.idAdicion !== 1 &&
    ad.idAdicion !== 2 &&
    (ad.estado === undefined || ad.estado === 1 || ad.estado === true || ad.estado === "1")
  );

  const bebidasDisponibles = activeProductos.filter(p => isDrinkProduct(p));

  // ═══ Complementos INTELIGENTES: recomienda según lo que ya hay en el carrito ═══
  // Categorías consideradas "plato principal / plato fuerte" (NO se sugieren como complemento/antojo)
  const CATEGORIAS_PLATO_PRINCIPAL = [
    "hamburguesas",
    "perros calientes",
    "combos",
    "salchipapas",
    "salchipapas gourmet",
    "platos fuertes",
    "plato fuerte"
  ];

  const complementosOrden = useMemo(() => {
    // IDs de productos ya en el carrito para no duplicar sugerencias
    const cartProductIds = new Set(cart.map(item => item.idProducto || item.id));

    // Detectar qué tipo de productos ya tiene el carrito
    const cartHasDrink = cart.some(item => isDrinkProduct(item));
    const cartHasSide = cart.some(item => {
      const n = (item.nombre || "").toLowerCase();
      // Las salchipapas son un plato fuerte, no un acompañamiento
      if (n.includes("salchipapa")) return false;
      return n.includes("papas") || n.includes("porción") || n.includes("porcion") || n.includes("casco") || n.includes("espiral");
    });

    // Helper: determinar si un producto es "plato principal / plato fuerte"
    const isPlatoPrincipal = (p) => {
      const catName = String(p.categoriaNombre || p.categoria || "").toLowerCase().trim();
      const prodName = (p.nombre || "").toLowerCase();
      return CATEGORIAS_PLATO_PRINCIPAL.some(cp =>
        catName.includes(cp) ||
        prodName.includes("hamburguesa") ||
        prodName.includes("perro caliente") ||
        prodName.includes("perro suizo") ||
        prodName.includes("salchipapa") ||
        prodName.includes("combo")
      );
    };

    // Helper: generar badge inteligente para complementos
    const getBadge = (p) => {
      const n = (p.nombre || "").toLowerCase();
      if (n.includes("coca-cola") || n.includes("coca cola")) return "Más Vendido";
      if (n.includes("colombiana")) return "La Nuestra";
      if (n.includes("manzana")) return "Tradicional";
      if (n.includes("pepsi")) return "Pepsi";
      if (n.includes("sprite")) return "Lima-Limón";
      if (n.includes("cuatro") || n.includes("quatro")) return "Toronja";
      if (n.includes("cristal") || n.includes("agua")) return "100% Pura";
      if (n.includes("malteada") || n.includes("milkshake")) return "Cremoso";
      if (n.includes("jugo") || n.includes("hit")) return "Natural";
      if (n.includes("papas")) return "Favorito";
      if (n.includes("nugget")) return "Crunchy";
      if (n.includes("postre") || n.includes("brownie") || n.includes("torta") || n.includes("helado")) return "Dulce";
      if (n.includes("arepa") || n.includes("empanada") || n.includes("dedito")) return "Entrada";
      if (isDrinkProduct(p)) return "Refrescante";
      return "Complemento";
    };

    // Helper: generar descripción corta inteligente
    const getDescripcion = (p) => {
      if (p.descripcion && p.descripcion.length <= 40) return p.descripcion;
      const n = (p.nombre || "").toLowerCase();
      if (isDrinkProduct(p)) return "Bebida personal bien fría";
      if (n.includes("papas")) return "Crocantes y doradas";
      if (n.includes("nugget")) return "Crujientes y jugosos";
      if (n.includes("postre") || n.includes("brownie") || n.includes("helado")) return "Para el antojo dulce";
      if (n.includes("arepa") || n.includes("empanada")) return "Entrada rápida";
      return p.descripcion || "Complemento ideal";
    };

    // Helper: generar tamaño/label secundario
    const getTamano = (p) => {
      const n = (p.nombre || "").toLowerCase();
      if (isDrinkProduct(p)) return "400 ml";
      if (n.includes("150g")) return "150g";
      if (n.includes("porción") || n.includes("porcion")) return "1 porción";
      return "";
    };

    // Helper: convertir producto a objeto de complemento (siempre usa el producto padre / base)
    const toComplemento = (p) => {
      const pId = p.idProducto || p.id;
      let compImg = p.imagen;
      if (!compImg || typeof compImg !== "string" || (!compImg.startsWith("http") && !compImg.startsWith("/") && !compImg.startsWith("data:"))) {
        const n = String(p.nombre || "").toLowerCase();
        if (n.includes("naranja")) compImg = "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png";
        else if (n.includes("uva")) compImg = "/images/drinks/uva_postobon-removebg-preview.png";
        else if (n.includes("manzana")) compImg = "/images/drinks/manzana_400ml-removebg-preview.png";
        else if (n.includes("colombiana")) compImg = "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png";
        else if (n.includes("coca")) compImg = "/images/drinks/coca_cola-removebg-preview.png";
        else if (n.includes("pepsi")) compImg = "/images/drinks/pepsi_400ml-removebg-preview.png";
        else if (n.includes("sprite")) compImg = "/images/drinks/sprite-removebg-preview.png";
        else if (n.includes("coca") && (n.includes("light") || n.includes("sin az") || n.includes("zero"))) compImg = "/images/drinks/coca_cola_light_400ml.png";
        else if (n.includes("quatro") || n.includes("cuatro") || n.includes("toronja")) compImg = "/images/drinks/quatro_400ml.png";
      }
      return {
        id: p.id || p.idProducto,
        idProducto: pId,
        idVariante: p.idVarianteBase || null,
        esVarianteBase: true,
        nombre: sanitizeBrandProductName(p.nombre),
        descripcion: getDescripcion(p),
        tamano: getTamano(p),
        precio: Number(p.precio),
        badge: getBadge(p),
        imagen: compImg || p.imagen,
        stock: Number(p.stock !== undefined ? p.stock : 0)
      };
    };

    // ── Separar productos candidatos (todo lo que NO sea plato principal ni combo con bebida obligatoria) ──
    const candidatos = activeProductos.filter(p => {
      const pId = p.idProducto || p.id;
      // Excluir productos ya en el carrito
      if (cartProductIds.has(pId)) return false;
      // Excluir platos principales
      if (isPlatoPrincipal(p)) return false;
      // Excluir productos con bebida gratis incluida obligatoria (ej. "Papas con Tocineta Mediana + Bebida")
      if (resolveComboDrinkConfig(p).isComboWithDrinks) return false;
      // Excluir productos agotados considerando stock restante real e insumos compartidos en carrito
      if (p.agotado || p.estado === "Inactivo" || p.estado === 0) return false;
      if (isDrinkProduct(p)) {
        if (getDrinkRemainingStock(p, cart) <= 0) return false;
      }
      if (getLiveAvailableStock) {
        if (getLiveAvailableStock(p, { catalogProducts: activeProductos }).maxOrderable <= 0) {
          return false;
        }
      } else if (!isDrinkProduct(p)) {
        const pStock = Number(p.stock !== undefined ? p.stock : 0);
        const reserved = Number(getProductQuantityInCart?.(pId) || 0);
        if (pStock - reserved <= 0) return false;
      }
      return true;
    });

    // Separar en: bebidas, entradas/sides, otros
    const bebidas = candidatos.filter(p => isDrinkProduct(p));
    const entradas = candidatos.filter(p => {
      if (isDrinkProduct(p)) return false;
      const n = (p.nombre || "").toLowerCase();
      if (n.includes("salchipapa")) return false;
      return n.includes("papas") || n.includes("porción") || n.includes("porcion") ||
             n.includes("nugget") || n.includes("arepa") || n.includes("empanada") || n.includes("dedito") ||
             n.includes("casco") || n.includes("espiral");
    });
    const otros = candidatos.filter(p => !isDrinkProduct(p) && !entradas.includes(p));

    // ── Orden inteligente según contexto del carrito ──
    const ordenados = [];

    if (!cartHasDrink) {
      // Si NO tiene bebida: bebidas primero (sugerir que agregue una)
      // Priorizar Coca-Cola como primera opción
      const cocaCola = bebidas.find(b => (b.nombre || "").toLowerCase().includes("coca-cola"));
      if (cocaCola) ordenados.push(toComplemento(cocaCola));
      bebidas.filter(b => b !== cocaCola).forEach(b => ordenados.push(toComplemento(b)));
      entradas.forEach(e => ordenados.push(toComplemento(e)));
      otros.forEach(o => ordenados.push(toComplemento(o)));
    } else if (!cartHasSide) {
      // Si tiene bebida pero NO tiene acompañamiento: entradas primero
      entradas.forEach(e => ordenados.push(toComplemento(e)));
      otros.forEach(o => ordenados.push(toComplemento(o)));
      bebidas.forEach(b => ordenados.push(toComplemento(b)));
    } else {
      // Ya tiene bebida y acompañamiento: mostrar lo que quede (otros, bebidas extra, entradas extra)
      otros.forEach(o => ordenados.push(toComplemento(o)));
      entradas.forEach(e => ordenados.push(toComplemento(e)));
      bebidas.forEach(b => ordenados.push(toComplemento(b)));
    }

    return ordenados;
  }, [activeProductos, cart]);

  // Helper ultra-preciso de Evento Activo (Burger Fest / Drops / Promos con Vigencia en Tiempo Real Colombia)
  const getActiveEvent = (producto) => {
    if (!producto) return null;
    const eventos = Array.isArray(producto.eventos) ? producto.eventos : [];
    if (eventos.length === 0) return null;

    const validEvents = eventos.filter((e) => isEventActiveInColombia(e, liveTick));
    if (validEvents.length === 0) return null;

    const regularPrice = Number(producto.precio || 0);
    const computeEvtPrice = (e) => {
      if (e.nuevoPrecio && Number(e.nuevoPrecio) > 0) return Number(e.nuevoPrecio);
      if (e.descuento && Number(e.descuento) > 0) return Math.round(regularPrice * (1 - Number(e.descuento) / 100));
      return regularPrice;
    };
    const evt = [...validEvents].sort((a, b) => computeEvtPrice(a) - computeEvtPrice(b))[0];
    const eventPrice = computeEvtPrice(evt);

    const savings = Math.max(0, regularPrice - eventPrice);
    const discountPercent = regularPrice > 0 && savings > 0
      ? Math.round((savings / regularPrice) * 100)
      : (evt.descuento ? Math.round(Number(evt.descuento)) : 0);

    const vig = evaluateEventVigencia(evt, liveTick);
    const formattedDate = vig?.formattedDate || "";

    return {
      ...evt,
      nombre: stripEmojis(evt.nombreEvento || evt.nombre || "Edición Especial"),
      regularPrice,
      eventPrice,
      savings,
      discountPercent,
      formattedDate,
      tipo: evt.tipoEvento || "EDICION_LIMITADA",
      vigencia: evt.fechaFin
        ? {
            diasRestantes: vig?.diasRestantes ?? null,
            horasRestantes: vig?.horasRestantes ?? null,
            urgente: Boolean(vig?.urgente),
            label: vig?.label || (formattedDate ? `Hasta ${formattedDate}` : "Edición Especial")
          }
        : {
            diasRestantes: null,
            horasRestantes: null,
            urgente: false,
            label: "Vigencia Permanente"
          }
    };
  };

  const eventProductsCount = useMemo(() => {
    return activeProductos.filter(p => Boolean(getActiveEvent(p))).length;
  }, [activeProductos]);

  // 2.1: Evaluar dinámicamente si el carrusel de categorías desborda horizontalmente para ocultar flechas cuando hay pocas
  useEffect(() => {
    const el = categoryCarouselRef.current;
    if (!el) return;

    updateCategoryScrollState();
    const rafId = window.requestAnimationFrame(updateCategoryScrollState);
    const timerId = window.setTimeout(updateCategoryScrollState, 180);

    el.addEventListener("scroll", updateCategoryScrollState, { passive: true });
    window.addEventListener("resize", updateCategoryScrollState);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => updateCategoryScrollState());
      resizeObserver.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      el.removeEventListener("scroll", updateCategoryScrollState);
      window.removeEventListener("resize", updateCategoryScrollState);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [activeCategorias.length, eventProductsCount, updateCategoryScrollState]);

  const productosFiltrados = useMemo(() => {
    const hasSearch = Boolean(searchTerm && searchTerm.trim());

    const list = activeProductos.filter((p) => {
      const precioNum = Number(p.precio || 0);
      const hasDesc = Boolean(p.descripcion && String(p.descripcion).trim());
      const descText = hasDesc ? p.descripcion : "sin_descripcion sin descripcion";
      const hasCat = Boolean((p.categoria || p.categoriaNombre) && String(p.categoria || p.categoriaNombre).trim());
      const catText = hasCat ? `${p.categoria || ""} ${p.categoriaNombre || ""}` : "sin_categoria sin categoria";

      const matchSearch = matchesSmartSearch(
        [
          p.nombre,
          p.descripcion,
          descText,
          p.categoria,
          p.categoriaNombre,
          catText,
          p.precio,
          String(p.precio ?? ""),
          precioNum > 0 ? `$${precioNum.toLocaleString("es-CO")}` : "",
          precioNum > 0 ? `$ ${precioNum.toLocaleString("es-CO")}` : "",
          p.id,
          p.idProducto,
          `#${p.id || p.idProducto}`
        ],
        searchTerm
      );
      if (!matchSearch) return false;

      // Si el usuario escribe en el buscador, la búsqueda prevalece en todo el menú
      if (hasSearch) return true;

      if (!selectedCategoria) return true;

      if (selectedCategoria === "eventos") {
        return Boolean(getActiveEvent(p));
      }

      const selectedCatObj = activeCategorias.find(c => (c.id === selectedCategoria) || (c.idCategoriaProducto === selectedCategoria));
      const catName = (selectedCatObj?.nombre || "").toLowerCase().trim();
      const prodCatName = (p.categoriaNombre || p.categoria || "").toLowerCase().trim();

      const pCatId = Number(p.idCategoriaProducto || p.categoriaId || (typeof p.categoria === "number" ? p.categoria : 0));
      const targetCatId = Number(selectedCategoria);
      const matchCatId = selectedCategoria !== null && pCatId > 0 && pCatId === targetCatId;
      const matchCatName = Boolean(
        catName &&
        prodCatName &&
        (prodCatName === catName ||
          prodCatName.includes(catName) ||
          catName.includes(prodCatName))
      );

      return matchCatId || matchCatName;
    });

    // Ordenar de primero los productos que forman parte de eventos activos
    return [...list].sort((a, b) => {
      const aHasEvent = Boolean(getActiveEvent(a) || (a.eventos && a.eventos.length > 0));
      const bHasEvent = Boolean(getActiveEvent(b) || (b.eventos && b.eventos.length > 0));
      if (aHasEvent && !bHasEvent) return -1;
      if (!aHasEvent && bHasEvent) return 1;
      return 0;
    });
  }, [activeProductos, searchTerm, selectedCategoria, activeCategorias]);

  const [maxVisibleProducts, setMaxVisibleProducts] = useState(10);
  const loadMoreRef = useRef(null);

  useEffect(() => {
    setMaxVisibleProducts(10);
  }, [searchTerm, selectedCategoria]);

  useEffect(() => {
    if (maxVisibleProducts >= productosFiltrados.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0] && entries[0].isIntersecting) {
          setMaxVisibleProducts((prev) => Math.min(prev + 12, productosFiltrados.length));
        }
      },
      { rootMargin: "250px" }
    );
    const target = loadMoreRef.current;
    if (target) observer.observe(target);
    return () => {
      if (target) observer.unobserve(target);
    };
  }, [maxVisibleProducts, productosFiltrados.length]);

  const toCloneableRouterState = (value) => {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch {
      return null;
    }
  };

  const handleSelectEventoFromCarousel = (evento, targetProd) => {
    const findInActive = (candidate) => {
      if (!candidate) return null;
      const cid = String(candidate.id || candidate.idProducto || "");
      if (!cid) return null;
      return activeProductos.find((p) => String(p.id || p.idProducto) === cid) || candidate;
    };

    const isAvailableProd = (p) => {
      if (!p) return false;
      const stockVal = Number(p.stock !== undefined ? p.stock : (p.stockActual !== undefined ? p.stockActual : 0));
      return !p.agotado && stockVal > 0 && p.estado !== "Inactivo" && p.estado !== 0;
    };

    // Usar el evento original de BD (sin funciones/iconos React ni precios sintéticos del carrusel)
    const rawEvtId = String(evento?.idEvento || evento?.id || "");
    const rawDbEvento =
      (rawEvtId && Array.isArray(eventosList)
        ? eventosList.find((e) => String(e?.idEvento || e?.id || "") === rawEvtId)
        : null) || null;
    const baseEvento = rawDbEvento || evento;

    let asociados = [];
    if (Array.isArray(baseEvento?.productosAsociados)) {
      asociados = baseEvento.productosAsociados;
    } else if (typeof baseEvento?.productosAsociados === "string" && baseEvento.productosAsociados.trim()) {
      try {
        const parsed = JSON.parse(baseEvento.productosAsociados);
        if (Array.isArray(parsed)) asociados = parsed;
      } catch (_) {
        asociados = [];
      }
    }

    let prodToOpen =
      findInActive(targetProd) ||
      findInActive(baseEvento?.producto) ||
      (baseEvento?.idProducto
        ? activeProductos.find((p) => String(p.id || p.idProducto) === String(baseEvento.idProducto))
        : null);

    if (!prodToOpen && asociados.length > 0) {
      const associatedCandidates = asociados
        .map((pa) => activeProductos.find((p) => String(p.id || p.idProducto) === String(pa?.idProducto || pa?.id)))
        .filter(Boolean);
      prodToOpen = associatedCandidates.find(isAvailableProd) || associatedCandidates[0] || null;
    }

    if (!prodToOpen) return;

    const isRealEvent = Boolean(
      evento &&
        !evento.esProductoAleatorio &&
        !String(evento.idEvento || "").startsWith("showcase-prod-")
    );

    if (!isRealEvent) {
      handleProductClick(prodToOpen);
      return;
    }

    const prodIdStr = String(prodToOpen.id || prodToOpen.idProducto || "");
    const assocEntry = asociados.find((pa) => String(pa?.idProducto || pa?.id || "") === prodIdStr);
    const { TagIcon: _t1, TitleIcon: _t2, ...cleanBaseEvento } = baseEvento || {};
    const prioritizedEvento = toCloneableRouterState({
      ...cleanBaseEvento,
      ...(assocEntry?.precioPromocional || assocEntry?.nuevoPrecio
        ? { nuevoPrecio: Number(assocEntry.precioPromocional || assocEntry.nuevoPrecio) }
        : {}),
      ...(assocEntry?.descuento !== undefined && assocEntry?.descuento !== null
        ? { descuento: Number(assocEntry.descuento) }
        : {})
    });

    const existingEvents = Array.isArray(prodToOpen.eventos) ? prodToOpen.eventos : [];
    const targetEvtId = String(prioritizedEvento?.idEvento || prioritizedEvento?.id || "");
    const mergedEvents = [
      ...(prioritizedEvento ? [prioritizedEvento] : []),
      ...existingEvents.filter((ev) => {
        const evId = String(ev?.idEvento || ev?.id || "");
        return !targetEvtId || !evId || evId !== targetEvtId;
      })
    ];

    handleProductClick({ ...prodToOpen, eventos: mergedEvents }, "personalizar", prioritizedEvento);
  };

  const handleProductClick = async (producto, targetTab = "personalizar", selectedEvento = null) => {
    const prodStock = Number(producto?.stock !== undefined ? producto.stock : (producto?.stockActual !== undefined ? producto.stockActual : 0));
    const isExpired = Boolean(producto?.vencido || producto?.tieneInsumoVencido || producto?.motivoAgotado === "INSUMO_VENCIDO");
    const isAgotado = Boolean(isExpired || producto?.agotado || prodStock <= 0 || producto?.estado === "Inactivo" || producto?.estado === 0);

    if (isAgotado && targetTab !== "resenas") {
      warning(
        isExpired ? "Insumo vencido — no disponible" : "Producto agotado por el momento",
        isExpired
          ? `Lo sentimos, "${producto.nombre}" tiene insumos vencidos y no está disponible para pedir.`
          : `Lo sentimos, "${producto.nombre}" se encuentra agotado en este momento y no está disponible para pedir.`
      );
      return;
    }

    const prodId = producto.id || producto.idProducto;
    let ficha = fichasMap[prodId] || fichasTecnicasDefault[prodId] || null;
    if (!ficha) {
      try {
        const fetchedFicha = await fichasTecnicasService.getFichaByProducto(prodId);
        if (fetchedFicha) {
          ficha = fetchedFicha;
          setFichasMap(prev => ({ ...prev, [prodId]: fetchedFicha }));
        }
      } catch (e) {
        console.warn("Ficha no encontrada para producto", prodId);
      }
    }

    // Navegar a la vista independiente del producto (/producto/:id) con estado 100% clonable para history.pushState
    const safeState = toCloneableRouterState({
      producto,
      ficha: ficha || fichasTecnicasDefault[prodId] || null,
      productosList: activeProductos,
      fichasMap,
      allAdiciones: foodAdiciones.length > 0 ? foodAdiciones : activeAdiciones,
      allBebidas: bebidasDisponibles,
      ratingsInfo: ratingsMap[prodId] || null,
      initialTab: targetTab || "personalizar",
      selectedEvento: selectedEvento || null
    });

    navigate(`/producto/${prodId}`, safeState ? { state: safeState } : undefined);
  };

  const handleToggleRemoverIngrediente = (nombreIngrediente) => {
    if (!productoSeleccionado) return;
    if (isEssentialIngredient(nombreIngrediente, productoSeleccionado.producto)) return;
    const currentRemovidos = productoSeleccionado.ingredientesRemovidos || [];
    const isRemoved = currentRemovidos.includes(nombreIngrediente);
    const updated = isRemoved
      ? currentRemovidos.filter(n => n !== nombreIngrediente)
      : [...currentRemovidos, nombreIngrediente];

    setProductoSeleccionado({
      ...productoSeleccionado,
      ingredientesRemovidos: updated
    });
  };

  const handleBebidaToggle = (bebida) => {
    if (!productoSeleccionado) return;
    const bebId = bebida.id || bebida.idProducto;
    const currentBebidas = productoSeleccionado.bebidasSeleccionadas || [];
    const exists = currentBebidas.find(b => (b.id || b.idProducto) === bebId);

    if (exists) {
      setProductoSeleccionado({
        ...productoSeleccionado,
        bebidasSeleccionadas: currentBebidas.filter(b => (b.id || b.idProducto) !== bebId)
      });
    } else {
      setProductoSeleccionado({
        ...productoSeleccionado,
        bebidasSeleccionadas: [
          ...currentBebidas,
          {
            id: bebId,
            idProducto: bebId,
            nombre: bebida.nombre,
            precio: Number(bebida.precio || 0),
            cantidad: 1,
            imagen: bebida.imagen || "drink",
            stock: Number(bebida.stock !== undefined ? bebida.stock : (bebida.stockActual !== undefined ? bebida.stockActual : 0))
          }
        ]
      });
    }
  };

  const handleBebidaQuantityChange = (bebId, delta, e) => {
    if (e) e.stopPropagation();
    if (!productoSeleccionado) return;
    const currentBebidas = productoSeleccionado.bebidasSeleccionadas || [];
    const existing = currentBebidas.find(b => (b.id || b.idProducto) === bebId);
    if (!existing) return;

    if (existing.cantidad + delta <= 0) {
      setProductoSeleccionado({
        ...productoSeleccionado,
        bebidasSeleccionadas: currentBebidas.filter(b => (b.id || b.idProducto) !== bebId)
      });
    } else {
      const stockTot = Number(existing.stock !== undefined ? existing.stock : 0);
      const inCart = getProductQuantityInCart(bebId);
      const maxAvailable = Math.max(0, stockTot - inCart);
      if (delta > 0 && existing.cantidad >= maxAvailable) {
        error("Stock insuficiente", `Solo hay ${stockTot} unidades disponibles de ${existing.nombre}.`);
        return;
      }

      setProductoSeleccionado({
        ...productoSeleccionado,
        bebidasSeleccionadas: currentBebidas.map(b => {
          if ((b.id || b.idProducto) === bebId) {
            return { ...b, cantidad: b.cantidad + delta };
          }
          return b;
        })
      });
    }
  };

  const handleAdicionToggle = (adicion) => {
    if (!productoSeleccionado) return;
    const exists = productoSeleccionado.adicionesSeleccionadas.find((a) => a.idAdicion === adicion.idAdicion);
    if (exists) {
      setProductoSeleccionado({
        ...productoSeleccionado,
        adicionesSeleccionadas: productoSeleccionado.adicionesSeleccionadas.filter((a) => a.idAdicion !== adicion.idAdicion)
      });
    } else {
      setProductoSeleccionado({
        ...productoSeleccionado,
        adicionesSeleccionadas: [
          ...productoSeleccionado.adicionesSeleccionadas,
          { idAdicion: adicion.idAdicion, nombre: adicion.nombre, precio: adicion.precio, cantidad: 1 }
        ]
      });
    }
  };

  const handleAdicionQuantityChange = (idAdicion, delta, e) => {
    if (e) e.stopPropagation();
    if (!productoSeleccionado) return;
    const existing = productoSeleccionado.adicionesSeleccionadas.find((a) => a.idAdicion === idAdicion);
    if (!existing) return;

    if (existing.cantidad + delta <= 0) {
      setProductoSeleccionado({
        ...productoSeleccionado,
        adicionesSeleccionadas: productoSeleccionado.adicionesSeleccionadas.filter((a) => a.idAdicion !== idAdicion)
      });
    } else {
      setProductoSeleccionado({
        ...productoSeleccionado,
        adicionesSeleccionadas: productoSeleccionado.adicionesSeleccionadas.map((a) => {
          if (a.idAdicion === idAdicion) {
            return { ...a, cantidad: a.cantidad + delta };
          }
          return a;
        })
      });
    }
  };

  const handleAddToCart = () => {
    if (!productoSeleccionado) return;
    const prod = productoSeleccionado.producto;
    let basePrice = Number(prod.precio || 0);
    const evtPrecio = prod.eventos?.find(e => e.tipoEvento === "Promoción Precio");
    const evtDesc = prod.eventos?.find(e => e.tipoEvento === "Descuento");
    if (evtPrecio) {
      basePrice = Number(evtPrecio.nuevoPrecio);
    } else if (evtDesc) {
      basePrice = basePrice * (1 - Number(evtDesc.descuento) / 100);
    }

    const removidos = productoSeleccionado.ingredientesRemovidos || [];
    const personalizacionesList = removidos.map(r => `Sin ${r.toLowerCase()}`);
    const personalizacionesStr = personalizacionesList.join(", ");

    const itemToAdd = {
      id: prod.id || prod.idProducto,
      idProducto: prod.idProducto || prod.id,
      nombre: prod.nombre,
      precio: basePrice,
      cantidad: productoSeleccionado.cantidad || 1,
      stock: Number(prod.stock !== undefined ? prod.stock : (prod.stockActual !== undefined ? prod.stockActual : 0)),
      imagen: prod.imagen,
      ingredientesRemovidos: removidos,
      personalizaciones: personalizacionesList,
      observaciones: personalizacionesStr,
      observacion: personalizacionesStr,
      adiciones: (productoSeleccionado.adicionesSeleccionadas || []).map((a) => ({
        idAdicion: a.idAdicion,
        nombre: a.nombre,
        precio: Number(a.precio) || 0,
        cantidad: Number(a.cantidad) || 1,
        imagen: a.imagen || "sauce"
      }))
    };

    const itemsToBatch = [itemToAdd];
    const bebidasToAdd = productoSeleccionado.bebidasSeleccionadas || [];
    let bebidasCount = 0;
    for (const b of bebidasToAdd) {
      itemsToBatch.push({
        id: b.id || b.idProducto,
        idProducto: b.idProducto || b.id,
        idVariante: b.idVariante || b.id || b.idProducto,
        nombre: b.nombre,
        precio: Number(b.precio),
        cantidad: Number(b.cantidad) || 1,
        stock: Number(b.stock !== undefined ? b.stock : 0),
        imagen: resolveDrinkImage(b),
        adiciones: []
      });
      bebidasCount += (Number(b.cantidad) || 1);
    }

    const res = addToCart(itemsToBatch);
    if (res && res.success === false) {
      error("Stock insuficiente", res.message || "No hay suficiente stock disponible para este producto.");
      return;
    }

    setShowProductModal(false);
    setProductoSeleccionado(null);
    const msg = bebidasCount > 0
      ? `${prod.nombre} y ${bebidasCount} bebida(s) agregadas a tu carrito`
      : `${prod.nombre} se agregó a tu carrito`;
    success("¡Producto agregado!", msg);
  };

  const handleEnsureFichaForCart = useCallback(
    async (prodId) => {
      if (!prodId) return;
      const existing = fichasMap[prodId] || fichasTecnicasDefault[prodId];
      const hasNamedDetalles =
        (Array.isArray(existing?.detalles) &&
          existing.detalles.some((d) =>
            Boolean(d?.insumo?.nombre || d?.nombreInsumo || d?.nombre)
          )) ||
        (Array.isArray(existing?.ingredientes) && existing.ingredientes.length > 0);
      if (hasNamedDetalles) return;
      try {
        const fetchedFicha = await fichasTecnicasService.getFichaByProducto(prodId);
        if (fetchedFicha) {
          setFichasMap((prev) => ({ ...prev, [prodId]: fetchedFicha }));
        }
      } catch (_) {
        // continuar con descripción base del producto
      }
    },
    [fichasMap]
  );

  const handleSwitchModalProduct = async (nextProd) => {
    if (!nextProd) return;
    const prodId = nextProd.id || nextProd.idProducto;
    let ficha = fichasMap[prodId] || fichasTecnicasDefault[prodId] || null;
    if (!ficha && !isDrinkProduct(nextProd) && prodId) {
      try {
        const fetchedFicha = await fichasTecnicasService.getFichaByProducto(prodId);
        if (fetchedFicha) {
          ficha = fetchedFicha;
          setFichasMap((prev) => ({ ...prev, [prodId]: fetchedFicha }));
        }
      } catch (_) {
        // continuar con ficha base
      }
    }
    setModalInitialTab(isDrinkProduct(nextProd) ? "presentacion" : "personalizar");
    setProductoSeleccionado({ producto: nextProd, ficha });
  };

  const handleClientModalConfirm = ({
    producto,
    cantidad,
    adiciones,
    bebidas,
    personalizaciones,
    ingredientesRemovidos,
    observacion,
    sabor,
    esVarianteBase,
    varianteNombre,
    varianteDescripcion,
    varianteEspecificaciones,
    varianteCambios,
    esVarianteDeEvento,
    splitFromOriginal
  }) => {
    // Ítem #16: Evitar doble descuento si el modal ya calculó el precio final
    let basePrice = Number(producto.precioFinal !== undefined ? producto.precioFinal : (producto.precioCalculado !== undefined ? producto.precioCalculado : producto.precio || 0));
    if (producto.precioFinal === undefined && producto.precioCalculado === undefined) {
      const evtPrecio = producto.eventos?.find(e => e.tipoEvento === "Promoción Precio" || e.tipo === "Promoción Precio");
      const evtDesc = producto.eventos?.find(e => e.tipoEvento === "Descuento" || e.tipo === "Descuento");
      if (evtPrecio && Number(evtPrecio.nuevoPrecio) > 0) {
        basePrice = Number(evtPrecio.nuevoPrecio);
      } else if (evtDesc && Number(evtDesc.descuento) > 0) {
        const pOriginal = Number(producto.precioOriginal || producto.precio || 0);
        basePrice = pOriginal * (1 - Number(evtDesc.descuento) / 100);
      }
    }

    const isDrink = isDrinkProduct(producto);
    const resolvedIsBase = Boolean(esVarianteBase ?? producto.esVarianteBase);
    const resolvedVarName = resolvedIsBase ? null : (varianteNombre || producto.varianteNombre || null);
    const finalProdName = producto.nombrePersonalizado || (sabor ? `${producto.nombre} (${sabor})` : (producto.saborSeleccionado ? `${producto.nombre} (${producto.saborSeleccionado})` : producto.nombre));

    const itemToAdd = {
      id: producto.idProducto || producto.id,
      idProducto: producto.idProducto || producto.id,
      idVariante: resolvedIsBase ? (producto.idVarianteBase || null) : (producto.idVariante || producto.idProducto || producto.id),
      esVarianteBase: resolvedIsBase,
      varianteNombre: resolvedVarName,
      varianteDescripcion: resolvedIsBase ? null : (varianteDescripcion || producto.varianteDescripcion || null),
      varianteEspecificaciones: resolvedIsBase ? null : (varianteEspecificaciones || producto.varianteEspecificaciones || null),
      varianteCambios: (!resolvedIsBase && Array.isArray(varianteCambios || producto.varianteCambios)) ? (varianteCambios || producto.varianteCambios) : [],
      esVarianteDeEvento: Boolean(!resolvedIsBase && (esVarianteDeEvento || producto.esVarianteDeEvento)),
      sabor: sabor || producto.saborSeleccionado || null,
      nombre: finalProdName,
      precio: basePrice,
      cantidad: Number(cantidad) || 1,
      cantidadCocina: producto.cantidadCocina || (producto.is2x1Promo ? (Number(cantidad) || 1) * 2 : (Number(cantidad) || 1)),
      is2x1Promo: Boolean(producto.is2x1Promo),
      stock: Number(producto.stock !== undefined ? producto.stock : 0),
      imagen: producto.imagen,
      ingredientesRemovidos: Array.isArray(ingredientesRemovidos) ? ingredientesRemovidos : [],
      personalizaciones: personalizaciones || [],
      observaciones: observacion || "",
      observacion: observacion || "",
      adiciones: (isDrink ? [] : (adiciones || [])).map((a) => ({
        idAdicion: a.idAdicion || a.id,
        nombre: a.nombre,
        precio: Number(a.precio) || 0,
        cantidad: Number(a.cantidad) || 1,
        unidadMedida: a.unidadMedida,
        porcionMinimaCantidad: a.porcionMinimaCantidad,
        porcionMinimaUnidad: a.porcionMinimaUnidad,
        imagen: a.imagen || ""
      }))
    };

    const comboInfo = resolveComboDrinkConfig(producto);
    const isComboProd = comboInfo.isComboWithDrinks;
    const requiredDrinksPerUnit = comboInfo.requiredDrinksPerUnit;
    const comboQty = Math.max(1, Number(cantidad) || 1);
    const requiredDrinksTotal = isComboProd ? requiredDrinksPerUnit * comboQty : 0;
    let includedQuotaRemaining = requiredDrinksTotal;
    const includedComboDrinks = [];
    const extraDrinkItems = [];
    let bebidasCount = 0;

    if (!isDrink && Array.isArray(bebidas)) {
      for (const b of bebidas) {
        const qty = Number(b.cantidad || 1);
        const covered = isComboProd ? Math.min(includedQuotaRemaining, qty) : 0;
        const extraQty = qty - covered;
        if (isComboProd) includedQuotaRemaining -= covered;

        if (isComboProd && covered > 0) {
          includedComboDrinks.push({
            id: b.id || b.idProducto,
            idProducto: b.idProducto || b.id,
            nombre: b.nombre,
            cantidad: covered,
            imagen: resolveDrinkImage(b),
            precio: 0
          });
        }

        // Solo cobrar en carrito si es producto estándar o bebidas extra por encima del combo
        if (!isComboProd || extraQty > 0) {
          extraDrinkItems.push({
            id: b.id || b.idProducto,
            idProducto: b.idProducto || b.id,
            idVariante: b.idVarianteBase || null,
            esVarianteBase: true,
            nombre: isComboProd ? `${b.nombre} (Bebida Extra)` : b.nombre,
            precio: Number(b.precio),
            cantidad: isComboProd ? extraQty : qty,
            stock: Number(b.stock !== undefined ? b.stock : 0),
            imagen: resolveDrinkImage(b),
            adiciones: []
          });
          bebidasCount += (isComboProd ? extraQty : qty);
        }
      }
    }

    if (isComboProd) {
      itemToAdd.isComboWithDrinks = true;
      itemToAdd.requiredDrinksPerUnit = requiredDrinksPerUnit;
      itemToAdd.bebidasPermitidas = comboInfo.bebidasPermitidas;
      itemToAdd.configuracionCombo = producto.configuracionCombo || {
        esCombo: true,
        cantidadBebidas: requiredDrinksPerUnit,
        bebidasPermitidas: comboInfo.bebidasPermitidas
      };
      itemToAdd.bebidasDelCombo = includedComboDrinks;
    }

    const itemsToBatch = [itemToAdd, ...extraDrinkItems];

    if (editingCartItem && replaceCartItem) {
      const replaceRes = replaceCartItem(editingCartItem.cartItemId, itemToAdd, {
        splitFromOriginal: Boolean(splitFromOriginal)
      });
      if (replaceRes && replaceRes.success === false) {
        error("Stock insuficiente", replaceRes.message || "No hay suficiente stock disponible para actualizar este plato.");
        return;
      }
      if (itemsToBatch.length > 1) {
        const extraRes = addToCart(itemsToBatch.slice(1));
        if (extraRes && extraRes.success === false) {
          warning("Bebida sin stock suficiente", extraRes.message || "El plato se actualizó, pero la bebida extra excede el stock.");
        }
      }
      setEditingCartItem(null);
      setShowProductModal(false);
      setProductoSeleccionado(null);
      setShowCart(true);
      success("¡Pedido actualizado!", `${finalProdName} se actualizó en tu carrito.`);
      return;
    }

    const res = addToCart(itemsToBatch);
    if (res && res.success === false) {
      error("Stock insuficiente", res.message || "No hay suficiente stock disponible para este producto.");
      return;
    }

    setShowProductModal(false);
    setProductoSeleccionado(null);
    const msg = bebidasCount > 0
      ? `${finalProdName} y ${bebidasCount} bebida(s) agregadas a tu carrito`
      : `${finalProdName} se agregó a tu carrito`;
    success("¡Producto agregado!", msg);
  };

  const handleAbrirCheckout = () => {
    if (cart.length === 0) return;
    if (!isAuthenticated) {
      setShowEmptyCartLoginModal(true);
      return;
    }
    setShowCart(false);
    navigate("/checkout");
  };

  const handleAuthModalSuccess = () => {
    setShowEmptyCartLoginModal(false);
    if (cart.length > 0) {
      setShowCart(false);
      navigate("/checkout");
    }
  };

  const clientSubtotal = getSubtotal();
  const fidelidadCliente = user?.fidelidad || {};
  const pedidosCount = pedidos.filter((p) => {
    const st = String(p.estado || "").toUpperCase();
    const ap = String(p.estadoAprobacion || "").toUpperCase();
    const pago = String(p.estadoPago || "").toUpperCase();
    if (st.includes("ANULAD") || st.includes("CANCEL") || st.includes("RECHAZ")) return false;
    if (ap === "PENDIENTE" || ap === "RECHAZADO") return false;
    if (st.includes("POR APROBAR") || pago === "PENDIENTE") return false;
    return true;
  }).length;
  const tipoFidelidad =
    fidelidadCliente.tipo ||
    (pedidosCount >= 9
      ? "VIP"
      : pedidosCount >= 6
      ? "Frecuente"
      : pedidosCount >= 3
      ? "Regular"
      : user?.tipo || "Nuevo");
  const defaultTierDiscount =
    tipoFidelidad === "VIP" ? 15 : tipoFidelidad === "Frecuente" ? 10 : tipoFidelidad === "Regular" ? 5 : 0;
  const discountPercent =
    fidelidadCliente.descuentoPorcentaje !== undefined
      ? Math.min(15, Math.max(0, Number(fidelidadCliente.descuentoPorcentaje || 0)))
      : defaultTierDiscount;
  const comprasCiclo =
    fidelidadCliente.comprasCiclo !== undefined
      ? Number(fidelidadCliente.comprasCiclo)
      : (pedidosCount % 3);
  const comprasFaltantes =
    fidelidadCliente.comprasFaltantes !== undefined
      ? Number(fidelidadCliente.comprasFaltantes)
      : (3 - (comprasCiclo % 3));
  const siguienteNivel = getNextLevelProgressInfo(tipoFidelidad).targetLabel;

  // Dynamic real-time calculation of remaining days and seconds in hero banner
  const rawHeroVence = fidelidadCliente.fechaVencimientoNivel || fidelidadCliente.vence;
  const heroVenceObj = rawHeroVence ? parseDateOnlySafe(rawHeroVence) : null;

  const heroLiveStatus = useMemo(() => {
    if (tipoFidelidad === "Nuevo") {
      return {
        esNuevo: true,
        enGracia: false,
        expirado: false,
        countdownStr: null,
        diasRestantes: null,
      };
    }

    if (!heroVenceObj || isNaN(heroVenceObj.getTime())) {
      return {
        esNuevo: false,
        enGracia: false,
        expirado: false,
        countdownStr: "30 días restantes",
        diasRestantes: 30,
      };
    }

    const diffMs = heroVenceObj.getTime() - liveTick;

    if (diffMs > 0) {
      const totalSec = Math.floor(diffMs / 1000);
      const d = Math.floor(totalSec / 86400);
      const h = Math.floor((totalSec % 86400) / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      const str = `${d > 0 ? `${d}d ` : ""}${h}h ${m}m ${String(s).padStart(2, "0")}s restantes`;
      return {
        esNuevo: false,
        enGracia: false,
        expirado: false,
        countdownStr: str,
        diasRestantes: Math.max(1, Math.ceil(diffMs / 86400000)),
      };
    }

    // Vencido -> Evaluar Periodo de Gracia
    const msExpirado = Math.abs(diffMs);
    const limiteGraciaDias = tipoFidelidad === "VIP" ? 15 : tipoFidelidad === "Frecuente" ? 10 : 0;
    const limiteGraciaMs = limiteGraciaDias * 86400000;

    if (limiteGraciaDias > 0 && msExpirado < limiteGraciaMs) {
      const msRestanteGracia = limiteGraciaMs - msExpirado;
      const totalSecG = Math.floor(msRestanteGracia / 1000);
      const dG = Math.floor(totalSecG / 86400);
      const hG = Math.floor((totalSecG % 86400) / 3600);
      const mG = Math.floor((totalSecG % 3600) / 60);
      const sG = totalSecG % 60;
      return {
        esNuevo: false,
        enGracia: true,
        expirado: false,
        countdownStr: `Periodo de Gracia: ${dG > 0 ? `${dG}d ` : ""}${hG}h ${mG}m ${String(sG).padStart(2, "0")}s`,
        diasGracia: Math.max(1, Math.ceil(msRestanteGracia / 86400000)),
      };
    }

    return {
      esNuevo: false,
      enGracia: false,
      expirado: true,
      countdownStr: "Membresía por renovar",
      diasRestantes: 0,
    };
  }, [tipoFidelidad, heroVenceObj, liveTick]);

  const clientDiscountMonto = discountPercent > 0 ? Math.round(clientSubtotal * (discountPercent / 100)) : 0;
  const totalCheckout = Math.max(0, clientSubtotal - clientDiscountMonto);

  const handleLogout = async () => {
    const confirmed = await confirmLogout();
    if (confirmed) {
      logout();
      clearCart();
      setShowCart(false);
      setShowProductModal(false);
      success("Sesión cerrada", "Has salido del sistema correctamente");
      navigate("/");
    }
  };

  const getEstadoColor = (estado) => {
    switch (estado) {
      case "En Preparación":
      case "PREPARANDO":
      case "En preparación":
        return "bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800";
      case "Listo":
      case "LISTO":
      case "Completada":
      case "ENTREGADO":
      case "Entregado":
        return "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800";
      case "Anulada":
      case "CANCELADO":
      case "Rechazado":
      case "RECHAZADO":
        return "bg-rose-100 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800";
      case "Por Aprobar":
      case "PENDIENTE":
      case "Pendiente":
      default:
        return "bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800";
    }
  };

  const [activeNavSection, setActiveNavSection] = useState("inicio");

  return (
    <div className="min-h-[100dvh] bg-white dark:bg-[#0d090a] text-[#1b1f2a] dark:text-gray-100 transition-colors">
      {/* Header — Navbar editorial 1:1 (Imagen 1 Dark: espresso translúcido · Imagen 2 Light: blanco limpio) */}
      <header className="bg-white/95 dark:bg-[#130d0e]/92 backdrop-blur-xl border-b border-[#f3e3e3] dark:border-white/[0.08] sticky top-0 z-40 transition-colors">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 py-2.5 sm:py-3">
            <div
              className="flex items-center gap-2.5 min-w-0 cursor-pointer select-none group"
              onClick={() => {
                setActiveNavSection("inicio");
                if (isStaffUser) {
                  navigate("/menu");
                } else {
                  navigate("/");
                }
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              title="Ir al inicio - Chazin Food"
            >
              <div className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden bg-white shadow-sm ring-2 ring-[#c81d25]/25 dark:ring-[#e83844]/40 group-hover:scale-105 group-hover:ring-[#c81d25]/60 transition-all duration-200">
                <img
                  src={logoImg}
                  alt="Chazin Food"
                  width="40"
                  height="40"
                  fetchpriority="high"
                  loading="eager"
                  className="w-full h-full object-cover"
                  style={{ objectPosition: "50% 56%", aspectRatio: "1 / 1" }}
                />
              </div>
              <div className="min-w-0 flex items-center gap-2.5">
                <h1 className="text-base sm:text-[1.3rem] font-black text-[#1b1f2a] dark:text-white group-hover:text-[#c81d25] dark:group-hover:text-[#ff767d] transition-colors truncate tracking-tight leading-none">
                  Chazin<span className="text-[#c81d25] dark:text-[#f03e47]">Food</span>
                </h1>
                <span className="hidden md:inline-block h-4 w-px bg-gray-200 dark:bg-white/15 shrink-0" />
                <span className="hidden md:inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-gray-300 truncate max-w-[170px]">
                  <MapPin className="w-3.5 h-3.5 text-[#c81d25] dark:text-gray-300 shrink-0" />
                  <span className="truncate">{isAuthenticated ? `Hola, ${user?.nombre}` : "Medellín"}</span>
                </span>
                {isAuthenticated && hasClienteBenefits && (
                  <div className="hidden xl:inline-flex">
                    <FidelidadBadge
                      tipo={tipoFidelidad}
                      descuento={discountPercent}
                      enGracia={fidelidadCliente.enGracia}
                      size="sm"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Navegación central interactiva tipo cápsula (5 accesos exactos Referencia Imagen 1 & 2) */}
            <nav aria-label="Navegación principal" className="hidden lg:flex items-center gap-0.5 bg-[#f6f4f4] dark:bg-white/[0.06] p-1 rounded-full border border-gray-200/75 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  setActiveNavSection("inicio");
                  setSelectedCategoria(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  activeNavSection === "inicio" && selectedCategoria !== "eventos"
                    ? "bg-gradient-to-r from-[#e02431] to-[#b81822] text-white shadow-[0_4px_14px_-4px_rgba(200,29,37,0.6)]"
                    : "text-slate-600 dark:text-gray-300 hover:text-[#1b1f2a] dark:hover:text-white"
                }`}
              >
                Inicio
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveNavSection("menu");
                  setSelectedCategoria(null);
                  const menuEl = document.getElementById("catalogo-menu");
                  if (menuEl) menuEl.scrollIntoView({ behavior: "smooth" });
                  else window.scrollTo({ top: 380, behavior: "smooth" });
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  activeNavSection === "menu" && selectedCategoria !== "eventos"
                    ? "bg-gradient-to-r from-[#e02431] to-[#b81822] text-white shadow-[0_4px_14px_-4px_rgba(200,29,37,0.6)]"
                    : "text-slate-600 dark:text-gray-300 hover:text-[#1b1f2a] dark:hover:text-white"
                }`}
              >
                Menú
              </button>
              {hasActiveEvents && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveNavSection("eventos");
                    setSelectedCategoria("eventos");
                    const menuEl = document.getElementById("catalogo-menu");
                    if (menuEl) menuEl.scrollIntoView({ behavior: "smooth" });
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    selectedCategoria === "eventos"
                      ? "bg-gradient-to-r from-[#e02431] to-[#b81822] text-white shadow-[0_4px_14px_-4px_rgba(200,29,37,0.6)]"
                      : "text-slate-600 dark:text-gray-300 hover:text-[#1b1f2a] dark:hover:text-white"
                  }`}
                >
                  Eventos
                </button>
              )}
              {hasActiveEvents && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveNavSection("promociones");
                    const promoEl = document.getElementById("promociones-destacadas");
                    if (promoEl) promoEl.scrollIntoView({ behavior: "smooth" });
                    else window.scrollTo({ top: 420, behavior: "smooth" });
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    activeNavSection === "promociones" && selectedCategoria !== "eventos"
                      ? "bg-gradient-to-r from-[#e02431] to-[#b81822] text-white shadow-[0_4px_14px_-4px_rgba(200,29,37,0.6)]"
                      : "text-slate-600 dark:text-gray-300 hover:text-[#1b1f2a] dark:hover:text-white"
                  }`}
                >
                  Promociones
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveNavSection("contacto");
                  const footerEl = document.querySelector("footer");
                  if (footerEl) footerEl.scrollIntoView({ behavior: "smooth" });
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  activeNavSection === "contacto"
                    ? "bg-gradient-to-r from-[#e02431] to-[#b81822] text-white shadow-[0_4px_14px_-4px_rgba(200,29,37,0.6)]"
                    : "text-slate-600 dark:text-gray-300 hover:text-[#1b1f2a] dark:hover:text-white"
                }`}
              >
                Contacto
              </button>
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                onClick={toggleDarkMode}
                aria-label={darkMode ? "Activar modo claro" : "Activar modo oscuro"}
                className="p-2 text-amber-500 dark:text-gray-300 hover:bg-[#fdf3f3] dark:hover:bg-white/[0.08] rounded-full transition-colors cursor-pointer"
                title="Cambiar Modo"
              >
                {darkMode ? <Moon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> : <Sun className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />}
              </button>

              {isAuthenticated && isStaffUser && (
                <button
                  onClick={() => navigate("/")}
                  aria-label="Ir al panel administrativo"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-slate-700 dark:text-gray-200 bg-white dark:bg-white/[0.07] hover:bg-[#fff5f5] dark:hover:bg-white/[0.12] border border-gray-200/90 dark:border-white/12 rounded-full transition-colors text-xs sm:text-[13px] font-semibold cursor-pointer"
                  title="Volver al Panel"
                >
                  <Store className="w-4 h-4 text-[#c81d25] dark:text-[#ff767d]" />
                  <span className="hidden sm:inline">Panel</span>
                </button>
              )}

              {isAuthenticated ? (
                <button
                  onClick={() => navigate("/perfil")}
                  aria-label="Ir a mi perfil"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-slate-700 dark:text-gray-200 bg-white dark:bg-white/[0.07] hover:bg-[#fff5f5] dark:hover:bg-white/[0.12] border border-gray-200/85 dark:border-white/15 rounded-full transition-colors text-xs sm:text-[13px] font-semibold cursor-pointer relative"
                  title={!isStaffUser && isGoogleUser && googlePendingFields.length > 0 ? "Datos pendientes en tu perfil" : "Mi Perfil"}
                >
                  <User className="w-4 h-4 text-[#c81d25] dark:text-[#ff767d]" />
                  <span className="hidden sm:inline">Mi Perfil</span>
                  {!isStaffUser && isGoogleUser && googlePendingFields.length > 0 && (
                    <>
                      <span className="sm:hidden absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-[#130d0e] animate-pulse" />
                      <span className="hidden sm:inline text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                        Datos pendientes
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  onClick={() => navigate("/login")}
                  aria-label="Iniciar sesión"
                  className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 bg-white dark:bg-white/[0.06] text-[#1b1f2a] dark:text-white hover:bg-[#fff5f5] dark:hover:bg-white/[0.13] border border-gray-200/90 dark:border-white/15 rounded-full transition-colors font-semibold text-xs sm:text-[13px] cursor-pointer whitespace-nowrap shadow-2xs"
                >
                  <User className="w-4 h-4 shrink-0 text-slate-600 dark:text-gray-200" />
                  <span className="sm:hidden">Ingresar</span>
                  <span className="hidden sm:inline">Iniciar Sesión</span>
                </button>
              )}

              <button
                onClick={() => setShowCart(true)}
                aria-label="Abrir carrito de compras"
                className="relative inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 bg-gradient-to-r from-[#e02431] to-[#b81822] hover:from-[#c91c28] hover:to-[#9e131b] text-white rounded-full transition-all shadow-[0_6px_18px_-4px_rgba(200,29,37,0.55)] font-bold text-xs sm:text-[13px] cursor-pointer active:scale-95 mr-1"
              >
                <ShoppingCart className="w-4 h-4" />
                <span className="hidden sm:inline">Carrito</span>
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#e02431] text-white ring-2 ring-white dark:ring-[#130d0e] font-extrabold text-[10px] leading-none flex items-center justify-center shadow-sm">
                  {getTotalItems()}
                </span>
              </button>

              {isAuthenticated && (
                <button
                  onClick={handleLogout}
                  aria-label="Cerrar sesión"
                  className="p-2 text-slate-500 dark:text-gray-400 hover:bg-[#fff5f5] hover:text-[#c81d25] dark:hover:bg-white/[0.08] dark:hover:text-[#ff767d] rounded-full transition-colors cursor-pointer"
                  title="Cerrar Sesión"
                >
                  <LogOut className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Banner de aviso amigable para completar datos de Google Auth (Sin toasts) */}
      {isAuthenticated && !isStaffUser && isGoogleUser && googlePendingFields.length > 0 && !dismissedGoogleBanner && (
        <div className="bg-[#fff5f5] dark:bg-[#1a1112] text-slate-800 dark:text-slate-100 border-b border-[#f5d6d6] dark:border-white/10 relative z-30 transition-all">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5 text-center sm:text-left">
              <span className="p-1.5 rounded-lg bg-white dark:bg-white/[0.07] border border-[#f5d6d6] dark:border-white/10 shrink-0">
                <Globe className="w-4 h-4 text-[#c81d25] dark:text-[#ff767d]" />
              </span>
              <p className="font-medium leading-tight text-slate-700 dark:text-slate-200">
                <span className="font-bold text-slate-900 dark:text-white">¡Bienvenido con Google, {user?.nombre}!</span>
                {" "}Para habilitar tus pedidos y entregas, completa tu{" "}
                <span className="underline font-bold bg-white/80 dark:bg-white/10 px-1.5 py-0.5 rounded text-[#c81d25] dark:text-[#ff8a92]">
                  {googlePendingFields.join(", ")}
                </span>
                {" "}en tu perfil.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => navigate("/perfil?tab=editar")}
                className="px-3.5 py-1.5 bg-[#c81d25] hover:bg-[#ad161f] text-white font-bold rounded-full text-xs transition shadow-2xs cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <span>Completar datos</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  setDismissedGoogleBanner(true);
                  sessionStorage.setItem("chazin_google_banner_dismissed", "true");
                }}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 rounded-lg transition cursor-pointer"
                title="Cerrar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Punto de referencia semántico principal para Accesibilidad */}
      <main id="main-content">
        {/* Banda 1: Hero Cinematográfico (Promociones Destacadas o Presentación Marca) */}
        {hasActiveEvents ? (
          <div className="w-full">
            <EventosCarousel
              eventos={eventosList}
              productos={activeProductos}
              ratingsMap={ratingsMap}
              onSelectEvento={handleSelectEventoFromCarousel}
              onThemeChange={setCurrentCarouselTheme}
              onVerTodasPromos={() => {
                setSelectedCategoria("eventos");
                const menuEl = document.getElementById("catalogo-menu");
                if (menuEl) menuEl.scrollIntoView({ behavior: "smooth" });
              }}
            />
          </div>
        ) : (
          <BrandHeroBanner
            onExplorarMenu={() => {
              const el = document.getElementById("menu-categorias") || document.getElementById("search-menu-input");
              if (el) el.scrollIntoView({ behavior: "smooth" });
            }}
            onSelectCategoria={(catId) => setSelectedCategoria(catId)}
            categorias={activeCategorias}
          />
        )}

      {/* Banner de Fidelidad del Cliente (solo si está autenticado como cliente) */}
      {isAuthenticated && hasClienteBenefits && (
        <section className="w-full bg-white dark:bg-[#0e090a] pt-4 pb-2 transition-colors">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-[#fffafa] dark:bg-[#191213] border border-[#f4dfdf] dark:border-white/10 rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 sm:gap-4 shadow-2xs overflow-hidden">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 min-w-0 w-full lg:w-auto">
                <div className="w-full sm:w-auto sm:shrink-0">
                  <FidelidadBadge tipo={tipoFidelidad} size="lg" />
                </div>
                <div className="min-w-0 w-full sm:flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-[#1b1f2a] dark:text-white">
                      Membresía {tipoFidelidad}
                    </span>
                    {discountPercent > 0 && (
                      <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 text-[10px] font-black rounded-lg">
                        {discountPercent}% OFF activo
                      </span>
                    )}
                    {heroLiveStatus.enGracia && (
                      <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-black rounded-lg flex items-center gap-1 animate-pulse">
                        <Clock className="w-3 h-3" />
                        <span>{heroLiveStatus.countdownStr}</span>
                      </span>
                    )}
                    {heroLiveStatus.esNuevo && (
                      <span className="px-2 py-0.5 bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-gray-300 text-[10px] font-bold rounded-lg">
                        Membresía Permanente
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-gray-300 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <Flame className="w-3.5 h-3.5 text-[#c81d25] dark:text-[#ff767d]" />
                    <span>
                      Racha: <strong className="text-[#1b1f2a] dark:text-white">{comprasCiclo} de 3</strong>
                    </span>
                    <span className="text-slate-300 dark:text-gray-600">•</span>
                    <span className="text-[#c81d25] dark:text-[#ff8a92] font-bold flex items-center gap-1">
                      {comprasFaltantes === 0 
                        ? <><span>¡Meta alcanzada!</span> <Sparkles className="w-3.5 h-3.5 text-[#c81d25] dark:text-[#ff767d] inline" /></> 
                        : tipoFidelidad === "VIP"
                          ? `${comprasFaltantes === 1 ? 'Falta 1 compra' : `Faltan ${comprasFaltantes} compras`} para renovar`
                          : `${comprasFaltantes === 1 ? 'Falta 1 compra' : `Faltan ${comprasFaltantes} compras`} para subir a ${siguienteNivel}`}
                    </span>
                    {!heroLiveStatus.esNuevo && heroLiveStatus.countdownStr && !heroLiveStatus.enGracia && (
                      <>
                        <span className="text-slate-300 dark:text-gray-600">•</span>
                        <span className="text-slate-600 dark:text-gray-300 flex items-center gap-1 font-mono font-bold bg-white dark:bg-white/[0.06] px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10">
                          <Clock className="w-3 h-3 text-[#c81d25] dark:text-[#ff767d]" />
                          <span>Vigencia: {heroLiveStatus.countdownStr}</span>
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate("/perfil")}
                className="w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-[#d92330] to-[#b81822] hover:from-[#c41c28] hover:to-[#9e131b] text-white rounded-full text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-rose-100" />
                <span>Ver Beneficios y Racha</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Banda 3: Categorías (Referencia Imagen 3 Light & Imagen 4 Dark — con Buscador integrado sin banda intermedia) */}
      <section
        id="menu-categorias"
        className="relative overflow-hidden w-full bg-gradient-to-b from-[#fff7f7] via-[#fff2f2] to-[#fff8f8] dark:from-[#120a0b] dark:via-[#150b0d] dark:to-[#0d0809] border-t border-[#f8e0e0]/85 dark:border-white/[0.07] py-7 sm:py-9 transition-colors"
      >
        {/* Resplandor carmesí cálido ambiental inferior + línea separadora brillante (Solo Modo Oscuro — Referencia Imagen 4) */}
        <div
          aria-hidden="true"
          className="hidden dark:block absolute inset-x-0 bottom-0 h-32 bg-[radial-gradient(ellipse_at_bottom,rgba(200,29,37,0.22),transparent_70%)] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="hidden dark:block absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#c81d25]/50 to-transparent pointer-events-none"
        />
        {/* Marca de agua vectorial sutil de hamburguesa en la esquina derecha (Referencia Imagen 3 & 4) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="hidden md:block absolute -right-2 -top-3 w-44 h-44 text-[#c81d25]/[0.06] dark:text-[#e83844]/[0.12] rotate-12 pointer-events-none"
        >
          <path d="M22 52C22 33 40 24 60 24C80 24 98 33 98 52H22Z" />
          <path d="M18 64C26 58 34 70 42 64C50 58 58 70 66 64C74 58 82 70 90 64C96 60 100 64 102 64" />
          <rect x="20" y="72" width="80" height="12" rx="6" />
          <path d="M24 90H96C96 98 88 102 60 102C32 102 24 98 24 90Z" />
        </svg>

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Tag className="w-3.5 h-3.5 text-[#c81d25] dark:hidden" />
                <span className="text-[11px] font-extrabold uppercase tracking-[0.15em] text-[#c81d25] dark:text-[#ff6b72]">
                  Explora por antojo
                </span>
                <span className="hidden dark:inline-block w-9 h-[2px] bg-[#c81d25] rounded-full ml-1" />
              </div>
              <h3 className="text-2xl sm:text-[1.95rem] font-black text-[#1b1f2a] dark:text-white tracking-tight leading-tight">
                Categorías
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-gray-400 mt-1">
                Encuentra rápidamente tus favoritos: hamburguesas, perros calientes, combos y más.
              </p>
              <div className="dark:hidden w-11 h-[3px] rounded-full bg-[#c81d25] mt-2.5" />
            </div>

            {/* Buscador compacto elegante integrado sin romper el ritmo visual */}
            <div className="relative w-full md:w-[330px] lg:w-[380px] shrink-0">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-gray-400 w-4 h-4 pointer-events-none" />
              <input
                id="search-menu-input"
                type="text"
                aria-label="Buscar producto por nombre"
                placeholder="Buscar hamburguesa, perro, salchipapa..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-9 py-2.5 border border-[#ecdada] dark:!border-white/12 bg-white/95 dark:!bg-[#1b1214]/90 text-[#1b1f2a] dark:text-gray-100 placeholder:text-slate-400 dark:placeholder:text-gray-500 rounded-full focus:ring-2 focus:ring-[#c81d25]/25 focus:border-[#c81d25] transition-all text-xs sm:text-sm outline-none shadow-2xs"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#c81d25] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 2.1: Carrusel con flechas condicionales — se ocultan automáticamente si no hay más categorías para desplazar */}
          <div className="relative flex items-center gap-2 sm:gap-2.5 w-full">
            {categoryScrollState.hasOverflow && categoryScrollState.canScrollLeft && (
              <button
                type="button"
                onClick={() => scrollCategories("left")}
                aria-label="Anterior categoría"
                className="hidden sm:flex shrink-0 w-9 h-9 md:w-10 md:h-10 rounded-full bg-white/95 dark:bg-[#1e1416] border border-[#f0d8d8] dark:border-white/15 text-[#c81d25] dark:text-gray-200 hover:bg-[#fff5f5] dark:hover:bg-[#2a171a] shadow-sm transition-all active:scale-95 items-center justify-center cursor-pointer z-10"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {/* Horizontal Carousel Container */}
            <div
              ref={categoryCarouselRef}
              className={`flex-1 flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar touch-scroll-x py-2 px-0.5 ${
                !categoryScrollState.hasOverflow ? "sm:justify-start" : ""
              }`}
              style={{
                scrollbarWidth: "none",
                msOverflowStyle: "none"
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedCategoria(null)}
                aria-label="Todos: mostrar todas las categorías y productos"
                style={{ scrollSnapAlign: "start" }}
                className={`shrink-0 w-[112px] sm:w-[126px] p-3.5 rounded-2xl transition-all duration-200 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer border ${
                  selectedCategoria === null
                    ? "bg-gradient-to-br from-[#e22633] via-[#c81d25] to-[#a6151e] text-white border-[#ff7c84]/60 shadow-[0_12px_28px_-6px_rgba(200,29,37,0.65)] dark:shadow-[0_0_26px_rgba(224,36,49,0.55)] scale-[1.02] font-bold"
                    : "bg-white dark:bg-[#1a1213]/92 text-[#1b1f2a] dark:text-gray-200 border-[#f2e2e2] dark:border-white/10 hover:border-[#e6a4a8] dark:hover:border-[#e83844]/60 hover:-translate-y-0.5 shadow-[0_4px_16px_-6px_rgba(28,20,20,0.08)] dark:shadow-[0_10px_24px_-8px_rgba(0,0,0,0.65)]"
                }`}
              >
                <div className={`flex items-center justify-center h-13 w-13 sm:h-14 sm:w-14 rounded-2xl transition-all ${
                  selectedCategoria === null
                    ? "bg-white/18 dark:bg-white text-white dark:text-[#c81d25] shadow-inner"
                    : "bg-[#fff4f4] dark:bg-[#241517] text-[#c81d25] dark:text-[#ff767d] border border-[#f6d8da] dark:border-white/10"
                }`}>
                  <FoodIcon name="todos" category="todos" size={28} stroke={1.9} />
                </div>
                <p className={`text-xs font-bold truncate w-full ${selectedCategoria === null ? "text-white" : "text-[#1b1f2a] dark:text-gray-100"}`}>Todos</p>
              </button>

              {/* Quick Filter Pill: Edición Especial / Eventos */}
              {eventProductsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCategoria("eventos")}
                  aria-label={`${eventProductsCount} DROP - Edición Evento`}
                  style={{ scrollSnapAlign: "start" }}
                  className={`shrink-0 w-[118px] sm:w-[130px] p-3.5 rounded-2xl transition-all duration-200 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer relative overflow-hidden border ${
                    selectedCategoria === "eventos"
                      ? "bg-gradient-to-br from-[#e22633] via-[#c81d25] to-[#a6151e] text-white border-[#ff7c84]/50 shadow-[0_12px_28px_-6px_rgba(200,29,37,0.65)] scale-[1.02] font-bold"
                      : "bg-white dark:bg-[#1a1213]/92 text-[#1b1f2a] dark:text-gray-200 border-[#f2d6d8] dark:border-white/10 hover:border-[#e6a4a8] dark:hover:border-[#e83844]/60 hover:-translate-y-0.5 shadow-[0_4px_16px_-6px_rgba(28,20,20,0.08)] dark:shadow-[0_10px_24px_-8px_rgba(0,0,0,0.65)]"
                  }`}
                >
                  <div aria-hidden="true" className={`absolute top-2 right-2 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-tight ${
                    selectedCategoria === "eventos"
                      ? "bg-white/25 text-white"
                      : "bg-[#feecec] dark:bg-[#c81d25] text-[#c81d25] dark:text-white border border-[#f5c6c8] dark:border-transparent"
                  }`}>
                    {eventProductsCount} EVENTOS
                  </div>
                  <div className={`flex items-center justify-center h-13 w-13 sm:h-14 sm:w-14 rounded-full transition-all ${
                    selectedCategoria === "eventos"
                      ? "bg-white/18 text-white"
                      : "bg-[#fff3f3] dark:bg-[#261416] text-[#c81d25] dark:text-[#ff767d] border border-[#f6d8da] dark:border-white/10"
                  }`}>
                    <Flame size={24} strokeWidth={1.9} />
                  </div>
                  <p className={`text-xs font-bold truncate w-full ${selectedCategoria === "eventos" ? "text-white" : "text-[#1b1f2a] dark:text-gray-100"}`}>
                    Eventos
                  </p>
                </button>
              )}

              {activeCategorias.map((cat) => {
                const isSelected = selectedCategoria === cat.id || selectedCategoria === cat.idCategoriaProducto;
                const catPhoto = resolveCategoryThumbnail(cat, activeProductos);
                return (
                  <button
                    key={cat.id || cat.idCategoriaProducto || cat.nombre}
                    type="button"
                    onClick={() => setSelectedCategoria(cat.id || cat.idCategoriaProducto)}
                    aria-label={`Filtrar menú por categoría ${cat.nombre}`}
                    style={{ scrollSnapAlign: "start" }}
                    className={`group shrink-0 min-w-[126px] sm:min-w-[136px] px-2.5 py-3.5 rounded-2xl transition-all duration-200 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer border ${
                      isSelected
                        ? "bg-gradient-to-br from-[#e22633] via-[#c81d25] to-[#a6151e] text-white border-[#ff7c84]/50 shadow-[0_12px_28px_-6px_rgba(200,29,37,0.65)] scale-[1.02] font-bold"
                        : "bg-white dark:bg-[#1a1213]/92 text-[#1b1f2a] dark:text-gray-200 border-[#f2e2e2] dark:border-white/10 hover:border-[#e6a4a8] dark:hover:border-[#e83844]/60 hover:-translate-y-0.5 shadow-[0_4px_16px_-6px_rgba(28,20,20,0.08)] dark:shadow-[0_10px_24px_-8px_rgba(0,0,0,0.65)]"
                    }`}
                  >
                    {catPhoto ? (
                      <div className={`flex items-center justify-center h-13 w-13 sm:h-14 sm:w-14 rounded-full overflow-hidden transition-transform duration-300 group-hover:scale-105 ${
                        isSelected
                          ? "ring-2 ring-white/85 bg-white/95 shadow-md"
                          : "bg-[#faf5f5] dark:bg-[#23181a] ring-1 ring-[#f2e2e2] dark:ring-white/12 shadow-xs"
                      }`}>
                        <img
                          src={catPhoto}
                          alt=""
                          aria-hidden="true"
                          width="56"
                          height="56"
                          loading="lazy"
                          decoding="async"
                          style={{ aspectRatio: "1 / 1" }}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = "/hero-burger.webp";
                          }}
                        />
                      </div>
                    ) : (
                      <FoodIconBadge
                        name={cat.nombre}
                        category={cat.nombre}
                        size="lg"
                        isSelected={isSelected}
                      />
                    )}
                    <p className={`text-[11px] sm:text-xs font-bold leading-tight line-clamp-2 text-center w-full ${isSelected ? "text-white" : "text-[#1b1f2a] dark:text-gray-100"}`} title={cat.nombre}>
                      {cat.nombre}
                    </p>
                  </button>
                );
              })}
            </div>

            {categoryScrollState.hasOverflow && categoryScrollState.canScrollRight && (
              <button
                type="button"
                onClick={() => scrollCategories("right")}
                aria-label="Siguiente categoría"
                className="hidden sm:flex shrink-0 w-9 h-9 md:w-10 md:h-10 rounded-full bg-white/95 dark:bg-[#1e1416] border border-[#f0d8d8] dark:border-white/15 text-[#c81d25] dark:text-gray-200 hover:bg-[#fff5f5] dark:hover:bg-[#2a171a] shadow-sm transition-all active:scale-95 items-center justify-center cursor-pointer z-10"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Banda 4: Catálogo Principal de Productos — 5 Columnas en Escritorio (Referencia Imagen 3 Light & Imagen 4 Dark) */}
      <section className="w-full bg-white dark:bg-[#0d090a] py-9 sm:py-11 transition-colors">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 mb-6 sm:mb-7">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <ChefHat className="w-4 h-4 text-[#c81d25] dark:hidden" />
                <span className="text-[11px] font-extrabold uppercase tracking-[0.15em] text-[#c81d25] dark:text-[#ff6b72]">
                  Preparación al instante
                </span>
                <span className="hidden dark:inline-block w-10 h-[2px] bg-[#c81d25] rounded-full ml-1" />
              </div>
              <h3 className="text-2xl sm:text-[1.95rem] font-black text-[#1b1f2a] dark:text-white tracking-tight flex items-center gap-2 flex-wrap leading-tight">
                {selectedCategoria === "eventos" ? (
                  <>
                    <span className="flex items-center gap-1.5">
                      <Flame className="w-5 h-5 text-[#c81d25] dark:text-[#ff6b72] inline shrink-0" />
                      Edición Especial & Eventos Gastronómicos
                    </span>
                    <span className="text-xs font-bold bg-[#fff3f3] dark:bg-[#2b1315] text-[#c81d25] dark:text-[#ff8a92] px-2.5 py-1 rounded-full uppercase tracking-wider border border-[#f5cfcf] dark:border-[#e53945]/40">
                      Tiempo Limitado
                    </span>
                  </>
                ) : selectedCategoria ? (
                  activeCategorias.find((c) => (c.id === selectedCategoria || c.idCategoriaProducto === selectedCategoria))?.nombre
                ) : (
                  "Menú Principal"
                )}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-gray-400 mt-1">
                {selectedCategoria === "eventos"
                  ? "Platillos conmemorativos de edición limitada, recetas exclusivas y ahorros directos del festival"
                  : "Platos artesanales, ingredientes frescos y el auténtico sabor de Chazin Food."}
              </p>
            </div>

            {/* Píldora de atributos culinarios (Referencia Imagen 3) */}
            <div className="hidden lg:inline-flex items-center gap-5 px-5 py-2.5 rounded-2xl bg-[#fff8f8] dark:bg-[#191213] border border-[#f4e0e0] dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-gray-200 shrink-0 shadow-2xs">
              <span className="inline-flex items-center gap-1.5">
                <Leaf className="w-3.5 h-3.5 text-[#c81d25] dark:text-[#ff767d]" />
                <span>Ingredientes frescos</span>
              </span>
              <span className="w-px h-3.5 bg-[#ebd5d5] dark:bg-white/15" />
              <span className="inline-flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#c81d25] dark:text-[#ff767d]" />
                <span>Recetas artesanales</span>
              </span>
              <span className="w-px h-3.5 bg-[#ebd5d5] dark:bg-white/15" />
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#c81d25] dark:text-[#ff767d]" />
                <span>Preparación rápida</span>
              </span>
            </div>
          </div>

          <div id="catalogo-menu" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5 scroll-mt-24">
            {productosFiltrados.slice(0, maxVisibleProducts).map((producto, cardIdx) => {
              const hasRealImage = producto.imagen && (producto.imagen.includes('/') || producto.imagen.includes('.'));
              const isDrink = isDrinkProduct(producto);
              const activeEvent = getActiveEvent(producto);
              const hasEvent = Boolean(activeEvent);
              const prodStock = Number(producto.stock !== undefined ? producto.stock : 0);
              const liveCardMrp = getLiveAvailableStock
                ? getLiveAvailableStock(producto, { catalogProducts: activeProductos })
                : { maxOrderable: prodStock, isSharedConstrained: false, limitingInsumo: null };
              const hasAvailableVariant =
                liveCardMrp.maxOrderable <= 0 &&
                Array.isArray(producto.variantes) &&
                producto.variantes.some(
                  (v) =>
                    v &&
                    v.activo !== false &&
                    Number(v.estado ?? 1) !== 0 &&
                    !v.agotado &&
                    getLiveAvailableStock &&
                    getLiveAvailableStock(producto, { variant: v, catalogProducts: activeProductos }).maxOrderable > 0
                );
              const liveRemainingStock = liveCardMrp.maxOrderable;
              const isStoreExpired = Boolean(producto.vencido || producto.tieneInsumoVencido || producto.motivoAgotado === "INSUMO_VENCIDO");
              const isStoreAgotado = Boolean(isStoreExpired || producto.agotado || prodStock <= 0 || producto.estado === "Inactivo" || producto.estado === 0);
              const isCartExhausted = !isStoreAgotado && liveRemainingStock <= 0 && !hasAvailableVariant;
              const isAgotado = isStoreAgotado || isCartExhausted;

              const baseCardPrice = Number(producto.precio || 0);
              let finalCardPrice = baseCardPrice;
              if (activeEvent) {
                if (activeEvent.nuevoPrecio && Number(activeEvent.nuevoPrecio) > 0) {
                  finalCardPrice = Number(activeEvent.nuevoPrecio);
                } else if (activeEvent.descuento && Number(activeEvent.descuento) > 0) {
                  finalCardPrice = Math.round(baseCardPrice * (1 - Number(activeEvent.descuento) / 100));
                }
              }
              const hasRealDiscount = baseCardPrice > finalCardPrice;
              const cardDiscountPct = hasRealDiscount
                ? Math.round(((baseCardPrice - finalCardPrice) / baseCardPrice) * 100)
                : 0;

              return (
                <motion.div
                  key={producto.id || producto.idProducto}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.08 }}
                  transition={{ duration: 0.32, delay: Math.min(cardIdx % 5, 4) * 0.04, ease: "easeOut" }}
                  onClick={() => {
                    setModalInitialTab("personalizar");
                    handleProductClick(producto, "personalizar");
                  }}
                  className={`bg-white dark:bg-gradient-to-b dark:from-[#1b1314] dark:to-[#140e0f] cv-auto rounded-[20px] shadow-[0_6px_22px_-10px_rgba(28,20,20,0.10)] dark:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.78)] hover:shadow-[0_18px_36px_-14px_rgba(200,29,37,0.22)] dark:hover:shadow-[0_18px_36px_-12px_rgba(200,29,37,0.34)] transition-all overflow-hidden flex flex-col justify-between cursor-pointer group hover:-translate-y-1 duration-300 relative border ${
                    isAgotado
                      ? "border-gray-200 dark:border-white/10 opacity-85"
                      : "border-[#f0e3e3] dark:border-white/[0.08] hover:border-[#e6a4a8] dark:hover:border-[#e83844]/55"
                  }`}
                >
                  {/* Fotografía edge-to-edge full-bleed (comidas) / centrada limpia (bebidas) */}
                  <div
                    className={`relative aspect-[16/11] w-full flex items-center justify-center overflow-hidden border-b border-gray-100/90 dark:border-white/[0.06] ${
                      isDrink
                        ? "bg-gradient-to-b from-[#faf6f6] to-white dark:from-[#23191b] dark:to-[#181112]"
                        : "bg-[#faf5f5] dark:bg-[#161011]"
                    }`}
                  >
                    {hasEvent && !isAgotado && (
                      cardDiscountPct > 0 ? (
                        <span className="absolute top-3 left-3 z-20 inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r from-[#d92330] to-[#b81822] text-white text-[11px] font-extrabold tracking-wide shadow-md shadow-[#c81d25]/35">
                          -{cardDiscountPct}% OFF
                        </span>
                      ) : (
                        <span className="absolute top-3 left-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 text-[#1b1f2a] border border-gray-200/80 text-[11px] font-bold tracking-wide shadow-sm">
                          <Flame className="w-3 h-3 text-[#c81d25]" />
                          <span>Evento</span>
                        </span>
                      )
                    )}

                    {hasRealImage ? (
                      <img
                        src={getOptimizedImageUrl(producto.imagen, 560)}
                        alt={producto.nombre}
                        width="384"
                        height="264"
                        className={`relative z-10 w-full h-full transition-transform duration-500 ease-out group-hover:scale-105 ${
                          isDrink ? "object-contain p-4" : "object-cover"
                        }`}
                        loading="lazy"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80";
                        }}
                      />
                    ) : (
                      <div className="relative z-10 flex items-center justify-center w-20 h-20 rounded-2xl bg-white dark:bg-[#231718] border border-gray-200/80 dark:border-white/10 group-hover:scale-105 transition-all duration-300">
                        <FoodIcon
                          name={producto.nombre}
                          category={producto.categoria?.nombre || producto.categoria}
                          size={40}
                          stroke={1.7}
                          className="text-[#c81d25] dark:text-[#ff767d]"
                        />
                      </div>
                    )}

                    {/* Sutil fusión oscura inferior sobre fotos en Dark Mode (Referencia Imagen 4) */}
                    {!isDrink && (
                      <div className="hidden dark:block absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#191213] to-transparent z-10 pointer-events-none" />
                    )}

                    {/* Badge de Producto Agotado o Últimas Unidades */}
                    {isAgotado ? (
                      <div className="absolute inset-0 z-20 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3">
                        <span className="px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#1b1314]/95 text-[#c81d25] dark:text-[#ff8a92] font-bold text-xs uppercase tracking-wider shadow-md flex items-center gap-1.5 text-center">
                          <Ban className="w-3.5 h-3.5 stroke-[2.2] shrink-0" />
                          <span>
                            {isStoreExpired
                              ? "Insumo vencido"
                              : isCartExhausted
                              ? (liveCardMrp.limitingInsumo?.nombre
                                  ? "Insumo en tu carrito"
                                  : "Stock en tu carrito")
                              : "Agotado"}
                          </span>
                        </span>
                      </div>
                    ) : liveRemainingStock > 0 && liveRemainingStock <= 5 ? (
                      <span className="absolute bottom-2.5 right-2.5 z-20 px-2.5 py-0.5 rounded-full bg-white/95 dark:bg-[#1b1314]/92 text-amber-700 dark:text-amber-300 font-semibold text-[10.5px] shadow-xs border border-amber-200 dark:border-amber-700/50">
                        Solo quedan {liveRemainingStock}
                      </span>
                    ) : null}
                  </div>

                  <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-[14.5px] sm:text-[15px] text-[#1b1f2a] dark:text-white group-hover:text-[#c81d25] dark:group-hover:text-[#ff767d] transition-colors line-clamp-2 leading-snug">
                        {producto.nombre}
                      </h4>
                      <p className="text-[11.5px] sm:text-xs text-slate-500 dark:text-gray-400 line-clamp-2 leading-relaxed min-h-[2.2rem]">
                        {producto.descripcion || "Platillo artesanal preparado con ingredientes frescos de primera calidad."}
                      </p>

                      {/* Variantes y Calificación en fila limpia (Referencia Imagen 3 & 4) */}
                      <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                        {(() => {
                          const pId = producto.id || producto.idProducto;
                          const rInfo = ratingsMap[pId];
                          if (rInfo && rInfo.total > 0) {
                            return (
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setModalInitialTab("resenas");
                                  handleProductClick(producto, "resenas");
                                }}
                                className="flex items-center gap-1 hover:opacity-80 transition cursor-pointer"
                                title="Ver opiniones y calificaciones de comensales"
                              >
                                <StarRating value={rInfo.promedio} readonly size="xs" />
                                <span className="font-bold text-[#1b1f2a] dark:text-gray-100">{rInfo.promedio.toFixed(1)}</span>
                                <span className="text-gray-400 dark:text-gray-500">({rInfo.total})</span>
                              </div>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setModalInitialTab("resenas");
                                handleProductClick(producto, "resenas");
                              }}
                              aria-label={`Sin reseñas • Calificar ${producto.nombre}`}
                              className="text-[11px] text-gray-400 dark:text-gray-400 hover:text-[#c81d25] dark:hover:text-[#ff767d] flex items-center gap-1 transition cursor-pointer font-medium"
                            >
                              <Star className="w-3 h-3 text-amber-400" />
                              <span>Calificar</span>
                            </button>
                          );
                        })()}

                        {(() => {
                          const variantSummary = getProductVariantSummary(producto);
                          if (!variantSummary.hasVariants) return null;
                          return (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-gray-400 shrink-0"
                              title={`Variantes disponibles: ${variantSummary.names.join(", ")}`}
                            >
                              <Layers className="w-3 h-3 text-[#c81d25] dark:text-[#ff767d] shrink-0" />
                              <span>
                                {variantSummary.count} {variantSummary.count === 1 ? "variante" : "variantes"}
                              </span>
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100 dark:border-white/[0.07] flex items-center justify-between gap-2">
                      <div className="flex flex-col min-w-0">
                        {hasRealDiscount && (
                          <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 line-through tabular-nums leading-none mb-0.5">
                            ${baseCardPrice.toLocaleString("es-CO", { maximumFractionDigits: 0 })}
                          </span>
                        )}
                        <span className={`text-[17px] sm:text-[18px] 2xl:text-[19px] font-black tabular-nums tracking-tight leading-none ${
                          hasRealDiscount
                            ? "text-[#c81d25] dark:text-white"
                            : "text-[#1b1f2a] dark:text-white"
                        }`}>
                          ${finalCardPrice.toLocaleString("es-CO", { maximumFractionDigits: 0 })}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={isStoreAgotado}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleProductClick(producto, "personalizar");
                        }}
                        aria-label={isAgotado ? `${producto.nombre} no disponible` : `Agregar ${producto.nombre} al pedido`}
                        className={`shrink-0 px-3 py-1.5 sm:px-3.5 sm:py-2 text-white rounded-full transition-all font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] ${
                          isAgotado
                            ? "bg-gray-300 text-gray-500 dark:bg-white/10 dark:text-gray-500 shadow-none cursor-not-allowed"
                            : "bg-gradient-to-r from-[#d92330] to-[#b81822] hover:from-[#c41c28] hover:to-[#9e131b] shadow-[0_6px_16px_-4px_rgba(200,29,37,0.52)] cursor-pointer"
                        }`}
                      >
                        {isAgotado ? (
                          <>
                            <Ban className="w-3.5 h-3.5" />
                            <span>{isStoreExpired ? "Vencido" : "Agotado"}</span>
                          </>
                        ) : (
                          <>
                            <ShoppingCart className="w-3.5 h-3.5 stroke-[2.2]" />
                            <span>Agregar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {maxVisibleProducts < productosFiltrados.length && (
            <div ref={loadMoreRef} className="flex justify-center mt-8">
              <button
                type="button"
                onClick={() => setMaxVisibleProducts(productosFiltrados.length)}
                className="px-6 py-3 rounded-full bg-[#fff5f5] hover:bg-[#fdeaea] dark:bg-[#1b1314] dark:hover:bg-[#26181a] border border-[#f3d4d4] dark:border-white/12 text-[#c81d25] dark:text-[#ff8a92] font-bold text-sm transition shadow-2xs cursor-pointer"
              >
                Ver más productos ({productosFiltrados.length - maxVisibleProducts} restantes)
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ═══ MASTER FAST FOOD PRODUCT CUSTOMIZATION MODAL (EL MEJOR MODAL DEL MERCADO) ═══ */}
      {showProductModal && productoSeleccionado && (
        <Suspense fallback={null}>
          <FastFoodProductModal
            key={productoSeleccionado.producto?.id || productoSeleccionado.producto?.idProducto}
            isOpen={true}
            onClose={() => {
              const wasEditing = Boolean(editingCartItem);
              setShowProductModal(false);
              setProductoSeleccionado(null);
              setEditingCartItem(null);
              if (wasEditing) {
                setShowCart(true);
              }
            }}
            producto={productoSeleccionado?.producto}
            ficha={
              productoSeleccionado?.ficha ||
              (productoSeleccionado?.producto &&
                (fichasMap[productoSeleccionado.producto.id] ||
                  fichasMap[productoSeleccionado.producto.idProducto] ||
                  fichasTecnicasDefault[productoSeleccionado.producto.id]))
            }
            productosList={activeProductos}
            fichasMap={fichasMap}
            allAdiciones={foodAdiciones.length > 0 ? foodAdiciones : activeAdiciones}
            allBebidas={bebidasDisponibles}
            ratingsInfo={
              productoSeleccionado?.producto
                ? ratingsMap[productoSeleccionado.producto.id || productoSeleccionado.producto.idProducto]
                : null
            }
            onOpenResenas={() => {
              if (productoSeleccionado?.producto) {
                setProductoParaResenas(productoSeleccionado.producto);
                setShowResenasModal(true);
              }
            }}
            onReviewChanged={refreshRatingsMap}
            onConfirm={handleClientModalConfirm}
            mode="cliente"
            initialTab={modalInitialTab}
            editingCartItem={editingCartItem}
            onSwitchProduct={handleSwitchModalProduct}
          />
        </Suspense>
      )}

      {/* DRAWER MODULAR DE CARRITO DE COMPRAS ("TU CARRITO") */}
      {showCart && (
        <Suspense fallback={null}>
          <CartDrawer
            isOpen={showCart}
            onClose={() => setShowCart(false)}
            cart={cart}
            productosCatalogo={activeProductos}
            fichasMap={fichasMap}
            fichasDefault={fichasTecnicasDefault}
            onEnsureFicha={handleEnsureFichaForCart}
            foodAdiciones={foodAdiciones}
            complementosOrden={complementosOrden}
            clientSubtotal={clientSubtotal}
            discountPercent={discountPercent}
            clientDiscountMonto={clientDiscountMonto}
            totalCheckout={totalCheckout}
            updateQuantity={updateQuantity}
            updateItemAdiciones={updateItemAdiciones}
            replaceCartItem={replaceCartItem}
            removeFromCart={removeFromCart}
            clearCart={clearCart}
            getProductQuantityInCart={getProductQuantityInCart}
            onAddComplemento={handleAddComplemento}
            onProceedToCheckout={handleAbrirCheckout}
            onAutoAdjustCartStock={() => {
              const res = autoFitCartToStock?.(activeProductos);
              if (res?.changed) {
                success(
                  "Carrito ajustado al stock real",
                  `Se ajustaron ${res.adjustedCount} producto(s) y se retiraron ${res.removedCount} sin stock compartido disponible.`
                );
              }
            }}
            onStockLimitError={(itemName, maxStock) =>
              error(
                "Cantidad no disponible",
                `No es posible pedir esa cantidad porque solo hay ${maxStock} unidad(es) disponibles de ${itemName}.`
              )
            }
            getAdicionImage={getAdicionImage}
            isDrinkProduct={isDrinkProduct}
            resolveDrinkImage={resolveDrinkImage}
            complementosRef={complementosRef}
            onScrollComplementos={scrollComplementos}
          />
        </Suspense>
      )}

      {/* MODAL INICIAR SESIÓN / REGISTRO PARA PAGAR (EN LÍNEA SIN REDIRIGIR) */}
      {showEmptyCartLoginModal && (
        <Suspense fallback={null}>
          <ClienteAuthModal
            isOpen={showEmptyCartLoginModal}
            onClose={() => setShowEmptyCartLoginModal(false)}
            onSuccess={handleAuthModalSuccess}
            totalItems={getTotalItems()}
            cartTotal={clientSubtotal}
            initialView="choice"
          />
        </Suspense>
      )}

      </main>

      {/* ═══ 6. BARRA FLOTANTE RESUMEN DEL PEDIDO (PREVIEW) ═══ */}
      {cart.length > 0 && !showCart && (
        <aside
          aria-label="Resumen de tu Pedido"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[95%] max-w-xl animate-in slide-in-from-bottom-6 duration-300 pointer-events-auto"
        >
          <div className="bg-white/95 dark:bg-[#1a1213]/95 backdrop-blur-md text-[#1b1f2a] dark:text-white px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl shadow-xl border border-[#f2dcdc] dark:border-white/15 flex items-center justify-between gap-3">
            <div
              className="flex items-center gap-3 cursor-pointer select-none min-w-0 group"
              onClick={() => setShowCart(true)}
              title="Abrir detalle del carrito"
            >
              <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-[#d92330] to-[#b81822] flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                <ShoppingCart className="w-5 h-5 text-white" />
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-white text-[#c81d25] border border-[#f2cfcf] text-[11px] font-black flex items-center justify-center shadow-xs">
                  {getTotalItems()}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-gray-300">
                    Resumen de tu Pedido
                  </span>
                  <span className="text-[10px] text-slate-400">• {getTotalItems()} {getTotalItems() === 1 ? "ítem" : "ítems"}</span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <p className="text-sm font-black text-[#1b1f2a] dark:text-white truncate tabular-nums">
                    Total: <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">${clientSubtotal.toLocaleString("es-CO")}</span>
                  </p>
                  {/* Vista previa de miniaturas en barra flotante (Ítem #6) */}
                  <div className="hidden sm:flex items-center -space-x-1.5 overflow-hidden ml-1">
                    {cart.slice(0, 3).map((it, idx) => (
                      <div
                        key={idx}
                        className="w-5 h-5 rounded-full bg-[#fdf6f6] dark:bg-[#241618] border border-[#f3d6d6] dark:border-white/15 overflow-hidden shrink-0 shadow-2xs"
                        title={`${it.cantidad}x ${it.nombre}`}
                      >
                        {it.imagen ? (
                          <img src={it.imagen} alt={it.nombre} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[8px] font-bold text-[#c81d25] bg-[#fff5f5]">
                            {it.nombre?.[0] || 'P'}
                          </div>
                        )}
                      </div>
                    ))}
                    {cart.length > 3 && (
                      <span className="text-[10px] text-slate-400 font-bold pl-2">+{cart.length - 3}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCart(true)}
                className="hidden sm:inline-flex px-3.5 py-2 rounded-full bg-[#fdf5f5] hover:bg-[#faeaea] dark:bg-white/10 dark:hover:bg-white/20 text-xs font-bold text-slate-700 dark:text-gray-200 transition cursor-pointer"
              >
                Ver Detalle
              </button>
              <button
                type="button"
                onClick={handleAbrirCheckout}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#d92330] to-[#b81822] hover:from-[#c41c28] hover:to-[#9e131b] text-white font-bold text-xs sm:text-sm shadow-sm transition active:scale-95 cursor-pointer flex items-center gap-1.5"
              >
                <span>Pagar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Pie de Página / Sección de Créditos del Equipo */}
      <ClienteFooter />

      {/* Modal Reseñas de Producto */}
      {showResenasModal && (
        <Suspense fallback={null}>
          <ProductoResenasModal
            isOpen={true}
            onClose={() => {
              setShowResenasModal(false);
              refreshRatingsMap();
            }}
            onReviewChanged={refreshRatingsMap}
            producto={productoParaResenas}
          />
        </Suspense>
      )}
    </div>
  );
}

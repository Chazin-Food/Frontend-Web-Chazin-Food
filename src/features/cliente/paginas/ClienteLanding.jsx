import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { LogOut, LogIn, ShoppingCart, User, Search, Package, Clock, X, Plus, Minus, FileText, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, CheckCircle, Check, MapPin, CreditCard, Banknote, Smartphone, Phone, RefreshCw, Sun, Moon, Zap, Truck, Store, Info, Flame, Sparkles, AlertTriangle, ShieldCheck, Loader2, Star, Sliders, Coins, Beaker, Ban, ArrowRight, Globe, AlertCircle, CheckCircle2, Layers, Lock, Trash2, ChefHat } from "lucide-react";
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
const PersonalizarEventoModal = lazy(() => import("../componentes/PersonalizarEventoModal").then(m => ({ default: m.PersonalizarEventoModal })));
const CartDrawer = lazy(() => import("../componentes/CartDrawer"));

const defaultCategoryIcons = {
  "hamburguesas": { icon: "burger", color: "from-rose-100 to-orange-100" },
  "salchipapas": { icon: "fries", color: "from-amber-100 to-orange-100" },
  "perros calientes": { icon: "hotdog", color: "from-rose-100 to-pink-100" },
  "perros": { icon: "hotdog", color: "from-rose-100 to-pink-100" },
  "pollo": { icon: "chicken", color: "from-orange-100 to-amber-100" },
  "bebidas": { icon: "drink", color: "from-sky-100 to-blue-100" },
  "refrescos": { icon: "drink", color: "from-sky-100 to-blue-100" },
  "acompañamientos": { icon: "sides", color: "from-amber-100 to-yellow-100" },
  "combos": { icon: "combo", color: "from-rose-100 to-purple-100" },
  "postres": { icon: "cake", color: "from-pink-100 to-rose-100" },
  "helados": { icon: "icecream", color: "from-indigo-100 to-purple-100" },
  "entradas": { icon: "taco", color: "from-emerald-100 to-teal-100" },
  "pizzas": { icon: "pizza", color: "from-rose-100 to-amber-100" }
};

const getCategoryMeta = (nombre) => {
  const key = String(nombre || "").toLowerCase().trim();
  if (key.includes("hambur")) return { icon: "burger", color: "from-rose-100 to-orange-100" };
  if (key.includes("perro") || key.includes("hot dog")) return { icon: "hotdog", color: "from-rose-100 to-pink-100" };
  if (key.includes("salchipapa")) return { icon: "fries", color: "from-amber-100 to-orange-100" };
  if (key.includes("papa")) return { icon: "fries", color: "from-amber-100 to-orange-100" };
  if (key.includes("pollo") || key.includes("alitas") || key.includes("nugget")) return { icon: "chicken", color: "from-orange-100 to-amber-100" };
  if (key.includes("pizza")) return { icon: "pizza", color: "from-rose-100 to-amber-100" };
  if (key.includes("combo")) return { icon: "combo", color: "from-rose-100 to-purple-100" };
  if (key.includes("bebida") || key.includes("gaseosa") || key.includes("jugo") || key.includes("refresco")) return { icon: "drink", color: "from-sky-100 to-blue-100" };
  if (key.includes("postre") || key.includes("torta") || key.includes("pastel")) return { icon: "cake", color: "from-pink-100 to-rose-100" };
  if (key.includes("helado")) return { icon: "icecream", color: "from-indigo-100 to-purple-100" };
  if (key.includes("acompa") || key.includes("side") || key.includes("guarnic")) return { icon: "sides", color: "from-amber-100 to-yellow-100" };
  if (key.includes("ensalada")) return { icon: "salad", color: "from-emerald-100 to-green-100" };
  if (key.includes("entrada") || key.includes("snack") || key.includes("taco")) return { icon: "taco", color: "from-emerald-100 to-teal-100" };
  return defaultCategoryIcons[key] || { icon: "plate", color: "from-rose-100 to-red-100" };
};

const categoriasDefault = [
  { id: 1, nombre: "Perros Calientes", icon: "hotdog", color: "from-rose-100 to-pink-100" },
  { id: 2, nombre: "Combos", icon: "combo", color: "from-rose-100 to-purple-100" },
  { id: 3, nombre: "Hamburguesas", icon: "burger", color: "from-rose-100 to-orange-100" },
  { id: 4, nombre: "Bebidas", icon: "drink", color: "from-sky-100 to-blue-100" },
  { id: 5, nombre: "Salchipapas Gourmet", icon: "fries", color: "from-amber-100 to-orange-100" },
  { id: 6, nombre: "Acompañamientos", icon: "sides", color: "from-amber-100 to-yellow-100" }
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
  const [showPersonalizarEventoModal, setShowPersonalizarEventoModal] = useState(false);
  const [eventoParaPersonalizar, setEventoParaPersonalizar] = useState(null);
  const [productoParaEvento, setProductoParaEvento] = useState(null);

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
      } else if (showPersonalizarEventoModal) {
        setShowPersonalizarEventoModal(false);
      } else if (showResenasModal) {
        setShowResenasModal(false);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [showCart, showProductModal, showPersonalizarEventoModal, showResenasModal]);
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
    if (item.agotado || itemStock <= 0 || item.estado === "Inactivo" || item.estado === 0) {
      warning("Producto agotado por el momento", `Lo sentimos, "${item.nombre}" está agotado en este momento y no está disponible.`);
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
        adicionesService.getAdiciones(),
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
  const activeProductos = productosList.length > 0 ? productosList : productosDefault;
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

  const [maxVisibleProducts, setMaxVisibleProducts] = useState(8);
  const loadMoreRef = useRef(null);

  useEffect(() => {
    setMaxVisibleProducts(8);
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

  const handleSelectEventoFromCarousel = (evento, targetProd) => {
    if (evento?.esProductoAleatorio || String(evento?.idEvento).startsWith("showcase-prod-")) {
      const prodToOpen = evento.producto || targetProd || activeProductos.find(p => String(p.id || p.idProducto) === String(evento?.idProducto));
      if (prodToOpen) {
        handleProductClick(prodToOpen);
        return;
      }
    }
    setEventoParaPersonalizar(evento);
    setProductoParaEvento(targetProd || null);
    setShowPersonalizarEventoModal(true);
  };

  const handleProductClick = async (producto, targetTab = "personalizar") => {
    const prodStock = Number(producto?.stock !== undefined ? producto.stock : (producto?.stockActual !== undefined ? producto.stockActual : 0));
    const isAgotado = Boolean(producto?.agotado || prodStock <= 0 || producto?.estado === "Inactivo" || producto?.estado === 0);

    if (isAgotado && targetTab !== "resenas") {
      warning(
        "Producto agotado por el momento",
        `Lo sentimos, "${producto.nombre}" se encuentra agotado en este momento y no está disponible para pedir.`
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

    // Navegar a la vista independiente del producto (/producto/:id) en lugar de abrir modal
    navigate(`/producto/${prodId}`, {
      state: {
        producto,
        ficha: ficha || fichasTecnicasDefault[prodId] || null,
        productosList: activeProductos,
        fichasMap,
        allAdiciones: foodAdiciones.length > 0 ? foodAdiciones : activeAdiciones,
        allBebidas: bebidasDisponibles,
        ratingsInfo: ratingsMap[prodId] || null,
        initialTab: targetTab || "personalizar"
      }
    });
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

  return (
    <div className="min-h-[100dvh] bg-white dark:bg-gray-950 text-slate-900 dark:text-gray-100 transition-colors">
      {/* Header — Navbar luminoso blanco con acentos rojo pastel coral */}
      <header className="bg-white/92 dark:bg-gray-900/92 backdrop-blur-xl border-b border-[#f5e3e3] dark:border-gray-800 sticky top-0 z-40 transition-colors">
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 py-3 sm:py-3.5">
            <div
              className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 cursor-pointer select-none group"
              onClick={() => {
                if (isStaffUser) {
                  navigate("/menu");
                } else {
                  navigate("/");
                }
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              title="Ir al menú - Chazin Food"
            >
              <div className="shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden bg-white shadow-2xs ring-1 ring-[#f3d6d6] dark:ring-gray-700 group-hover:scale-105 group-hover:ring-[#c95454]/50 transition-all duration-200">
                <img
                  src={logoImg}
                  alt="Chazin Food"
                  width="44"
                  height="44"
                  fetchpriority="high"
                  loading="eager"
                  className="w-full h-full object-cover"
                  style={{ objectPosition: "50% 56%", aspectRatio: "1 / 1" }}
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-xl font-extrabold text-slate-800 dark:text-white group-hover:text-[#c95454] dark:group-hover:text-rose-300 transition-colors truncate tracking-tight">
                    Chazin <span className="text-[#c95454] dark:text-rose-300">Food</span>
                  </h1>
                  {isAuthenticated && hasClienteBenefits && (
                    <div className="hidden xs:inline-flex sm:inline-flex">
                      <FidelidadBadge
                        tipo={tipoFidelidad}
                        descuento={discountPercent}
                        enGracia={fidelidadCliente.enGracia}
                        size="sm"
                      />
                    </div>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-gray-400 truncate flex items-center gap-1.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  <span>{isAuthenticated ? `Hola, ${user?.nombre}` : "Medellín · Pedidos en línea"}</span>
                </p>
              </div>
            </div>

            {/* Navegación central interactiva en escritorio (estilo segmentado pastel) */}
            <nav aria-label="Navegación principal" className="hidden lg:flex items-center gap-1 bg-[#fdf6f6] dark:bg-gray-800/80 p-1 rounded-2xl border border-[#f5e0e0] dark:border-gray-700/70">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoria(null);
                  const menuEl = document.getElementById("catalogo-menu");
                  if (menuEl) menuEl.scrollIntoView({ behavior: "smooth" });
                  else window.scrollTo({ top: 380, behavior: "smooth" });
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  selectedCategoria !== "eventos"
                    ? "bg-[#c95454] text-white shadow-2xs"
                    : "text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Menú
              </button>
              {hasActiveEvents && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoria("eventos");
                    const menuEl = document.getElementById("catalogo-menu");
                    if (menuEl) menuEl.scrollIntoView({ behavior: "smooth" });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    selectedCategoria === "eventos"
                      ? "bg-[#ad4242] text-white shadow-2xs"
                      : "text-[#ad4242] dark:text-rose-300 hover:bg-[#fff0f0] dark:hover:bg-rose-950/40"
                  }`}
                >
                  <Sparkles className={`w-3.5 h-3.5 ${selectedCategoria === "eventos" ? "text-rose-100" : "text-[#c95454] dark:text-rose-300"}`} />
                  <span>Eventos</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const footerEl = document.querySelector("footer");
                  if (footerEl) footerEl.scrollIntoView({ behavior: "smooth" });
                }}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
              >
                Contacto y Horarios
              </button>
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                onClick={toggleDarkMode}
                aria-label={darkMode ? "Activar modo claro" : "Activar modo oscuro"}
                className="p-2 sm:p-2.5 text-slate-500 dark:text-gray-300 hover:bg-[#fdf5f5] dark:hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
                title="Cambiar Modo"
              >
                {darkMode ? <Sun className="w-4 h-4 sm:w-5 sm:h-5" /> : <Moon className="w-4 h-4 sm:w-5 sm:h-5" />}
              </button>

              {isAuthenticated && isStaffUser && (
                <button
                  onClick={() => navigate("/")}
                  aria-label="Ir al panel administrativo"
                  className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 text-slate-700 dark:text-gray-200 bg-[#fdf6f6] dark:bg-gray-800 hover:bg-[#faeaea] dark:hover:bg-gray-700 border border-[#f5e0e0] dark:border-gray-700 rounded-xl transition-colors text-xs sm:text-sm font-semibold cursor-pointer"
                  title="Volver al Panel"
                >
                  <Store className="w-4 h-4 text-[#c95454]" />
                  <span className="hidden sm:inline">Panel</span>
                </button>
              )}

              {isAuthenticated ? (
                <button
                  onClick={() => navigate("/perfil")}
                  aria-label="Ir a mi perfil"
                  className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 text-slate-700 dark:text-gray-300 hover:bg-[#fdf5f5] dark:hover:bg-gray-800 rounded-xl transition-colors text-xs sm:text-sm font-semibold cursor-pointer relative"
                  title={!isStaffUser && isGoogleUser && googlePendingFields.length > 0 ? "Datos pendientes en tu perfil" : "Mi Perfil"}
                >
                  <User className="w-4 h-4 sm:w-5 sm:h-5 text-[#c95454]" />
                  <span className="hidden sm:inline">Mi Perfil</span>
                  {!isStaffUser && isGoogleUser && googlePendingFields.length > 0 && (
                    <>
                      <span className="sm:hidden absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-gray-900 animate-pulse" />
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
                  className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 bg-[#fdf6f6] dark:bg-gray-800 text-slate-700 dark:text-gray-200 hover:bg-[#faeaea] dark:hover:bg-gray-700 border border-[#f5e0e0] dark:border-gray-700 rounded-xl transition-colors font-semibold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 shrink-0 text-[#c95454]" />
                  <span className="sm:hidden">Ingresar</span>
                  <span className="hidden sm:inline">Iniciar Sesión</span>
                </button>
              )}

              <button
                onClick={() => setShowCart(true)}
                aria-label="Abrir carrito de compras"
                className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 bg-[#c95454] hover:bg-[#ad4242] text-white rounded-xl transition-all shadow-xs shadow-[#c95454]/20 font-bold text-xs sm:text-sm cursor-pointer active:scale-95"
              >
                <ShoppingCart className="w-4 h-4" />
                <span className="hidden sm:inline">Carrito</span>
                {getTotalItems() > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[#ad4242] font-black text-[10.5px] leading-none min-w-[18px] text-center">
                    {getTotalItems()}
                  </span>
                )}
              </button>

              {isAuthenticated && (
                <button
                  onClick={handleLogout}
                  aria-label="Cerrar sesión"
                  className="p-2 sm:p-2.5 text-slate-500 dark:text-gray-400 hover:bg-[#fff5f5] hover:text-[#c95454] dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer"
                  title="Cerrar Sesión"
                >
                  <LogOut className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Banner de aviso amigable para completar datos de Google Auth (Sin toasts) */}
      {isAuthenticated && !isStaffUser && isGoogleUser && googlePendingFields.length > 0 && !dismissedGoogleBanner && (
        <div className="bg-[#fff5f5] dark:bg-gray-900 text-slate-800 dark:text-slate-100 border-b border-[#f5d6d6] dark:border-gray-800 relative z-30 transition-all">
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5 text-center sm:text-left">
              <span className="p-1.5 rounded-lg bg-white dark:bg-gray-800 border border-[#f5d6d6] dark:border-gray-700 shrink-0">
                <Globe className="w-4 h-4 text-[#c95454]" />
              </span>
              <p className="font-medium leading-tight text-slate-700 dark:text-slate-200">
                <span className="font-bold text-slate-900 dark:text-white">¡Bienvenido con Google, {user?.nombre}!</span>
                {" "}Para habilitar tus pedidos y entregas, completa tu{" "}
                <span className="underline font-bold bg-white/80 dark:bg-gray-800 px-1.5 py-0.5 rounded text-[#ad4242] dark:text-rose-300">
                  {googlePendingFields.join(", ")}
                </span>
                {" "}en tu perfil.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => navigate("/perfil?tab=editar")}
                className="px-3.5 py-1.5 bg-[#c95454] hover:bg-[#ad4242] text-white font-bold rounded-xl text-xs transition shadow-2xs cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <span>Completar datos</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  setDismissedGoogleBanner(true);
                  sessionStorage.setItem("chazin_google_banner_dismissed", "true");
                }}
                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-white/70 rounded-lg transition cursor-pointer"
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
        {/* Banda 1: Hero Pastel Rojo Suave (Promociones o Marca) */}
        {hasActiveEvents ? (
          <div className="w-full">
            <EventosCarousel
              eventos={eventosList}
              productos={activeProductos}
              ratingsMap={ratingsMap}
              onSelectEvento={handleSelectEventoFromCarousel}
              onThemeChange={setCurrentCarouselTheme}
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

      {/* Banda 2: Descanso Visual en Blanco Puro — Búsqueda y Fidelidad */}
      <section className="w-full bg-white dark:bg-gray-950 py-5 sm:py-6 transition-colors">
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xs p-3.5 sm:p-4 border border-[#f2e1e1] dark:border-gray-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            {hasActiveEvents && (
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="w-9 h-9 rounded-xl bg-[#fff5f5] dark:bg-rose-950/40 text-[#c95454] dark:text-rose-300 border border-[#f8d8da] dark:border-rose-900/50 flex items-center justify-center shrink-0">
                  <ChefHat className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                    ¡El sabor auténtico de Chazin Food!
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-gray-400">
                    Haz tu pedido en línea y recíbelo fresco en tu puerta
                  </p>
                </div>
              </div>
            )}
            <div className={`relative ${hasActiveEvents ? "flex-1 md:max-w-xl" : "w-full"}`}>
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4 sm:w-5 sm:h-5 pointer-events-none" />
              <input
                id="search-menu-input"
                type="text"
                aria-label="Buscar producto por nombre"
                placeholder="Buscar hamburguesa, perro, salchipapa o bebida..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-11 pr-4 py-2.5 sm:py-3 border border-slate-200/85 dark:border-gray-700 bg-[#fafafa] dark:bg-gray-800 text-slate-900 dark:text-gray-100 placeholder:text-slate-400 rounded-xl focus:ring-2 focus:ring-[#c95454]/20 focus:border-[#c95454] focus:bg-white dark:focus:bg-gray-800 transition-all text-sm outline-none"
              />
            </div>
          </div>

          {/* Banner de Fidelidad del Cliente */}
          {isAuthenticated && hasClienteBenefits && (
            <div className="bg-[#fffafa] dark:bg-gray-900 border border-[#f4dfdf] dark:border-gray-800 rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 sm:gap-4 shadow-2xs overflow-hidden">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 min-w-0 w-full lg:w-auto">
                <div className="w-full sm:w-auto sm:shrink-0">
                  <FidelidadBadge tipo={tipoFidelidad} size="lg" />
                </div>
                <div className="min-w-0 w-full sm:flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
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
                      <span className="px-2 py-0.5 bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 text-[10px] font-bold rounded-lg">
                        Membresía Permanente
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-gray-300 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <Flame className="w-3.5 h-3.5 text-[#c95454]" />
                    <span>
                      Racha: <strong className="text-slate-900 dark:text-white">{comprasCiclo} de 3</strong>
                    </span>
                    <span className="text-slate-300 dark:text-gray-600">•</span>
                    <span className="text-[#ad4242] dark:text-rose-300 font-bold flex items-center gap-1">
                      {comprasFaltantes === 0 
                        ? <><span>¡Meta alcanzada!</span> <Sparkles className="w-3.5 h-3.5 text-[#c95454] inline" /></> 
                        : tipoFidelidad === "VIP"
                          ? `${comprasFaltantes === 1 ? 'Falta 1 compra' : `Faltan ${comprasFaltantes} compras`} para renovar`
                          : `${comprasFaltantes === 1 ? 'Falta 1 compra' : `Faltan ${comprasFaltantes} compras`} para subir a ${siguienteNivel}`}
                    </span>
                    {!heroLiveStatus.esNuevo && heroLiveStatus.countdownStr && !heroLiveStatus.enGracia && (
                      <>
                        <span className="text-slate-300 dark:text-gray-600">•</span>
                        <span className="text-slate-600 dark:text-gray-300 flex items-center gap-1 font-mono font-bold bg-white dark:bg-gray-800/70 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-gray-700">
                          <Clock className="w-3 h-3 text-[#c95454]" />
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
                className="w-full sm:w-auto px-4 py-2.5 bg-[#c95454] hover:bg-[#ad4242] text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-rose-100" />
                <span>Ver Beneficios y Racha</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Banda 3: Retorno a Rojo Pastel Muy Suave — Categorías */}
      <section
        id="menu-categorias"
        className="w-full bg-gradient-to-b from-[#fff7f7] via-[#fff2f2] to-[#fff8f8] dark:from-gray-900/50 dark:via-gray-900/35 dark:to-gray-950 border-y border-[#f8e0e0]/85 dark:border-gray-800/80 py-7 sm:py-8 transition-colors"
      >
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="mb-3.5 sm:mb-4 flex items-end justify-between gap-3">
            <div>
              <span className="inline-block text-[10px] font-bold uppercase tracking-[0.16em] text-[#ad4242] dark:text-rose-300 mb-1">
                Explora por antojo
              </span>
              <h3 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">Categorías</h3>
              <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">Explora nuestro menú artesanal</p>
            </div>
          </div>

          {/* 2.1: Carrusel con flechas condicionales — se ocultan automáticamente si no hay más categorías para desplazar */}
          <div className="relative flex items-center gap-2 sm:gap-3 w-full">
            {categoryScrollState.hasOverflow && categoryScrollState.canScrollLeft && (
              <button
                type="button"
                onClick={() => scrollCategories("left")}
                aria-label="Anterior categoría"
                className="hidden sm:flex shrink-0 w-10 h-10 md:w-11 md:h-11 rounded-full bg-white/95 dark:bg-gray-900 border border-[#f3d6d6] dark:border-gray-800 text-[#ad4242] dark:text-gray-200 hover:bg-[#fff5f5] dark:hover:bg-gray-800 shadow-xs hover:shadow-sm transition-all active:scale-95 items-center justify-center cursor-pointer z-10"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {/* Horizontal Carousel Container */}
            <div
              ref={categoryCarouselRef}
              className={`flex-1 flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar touch-scroll-x py-2 px-1 ${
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
                className={`shrink-0 w-28 sm:w-32 p-3.5 rounded-2xl transition-all duration-200 flex flex-col items-center justify-center text-center gap-2 cursor-pointer border ${
                  selectedCategoria === null
                    ? "bg-[#c95454] text-white border-[#c95454] shadow-md shadow-[#c95454]/20 scale-[1.02] font-bold"
                    : "bg-white dark:bg-gray-900 text-slate-700 dark:text-gray-200 border-[#f4e1e1] dark:border-gray-800 hover:border-[#ebb2b2] hover:-translate-y-0.5 dark:hover:border-gray-700 shadow-2xs"
                }`}
              >
                <FoodIconBadge
                  name="todos"
                  category="todos"
                  size="lg"
                  isSelected={selectedCategoria === null}
                />
                <p className={`text-xs font-semibold truncate w-full ${selectedCategoria === null ? "text-white font-bold" : "text-slate-700 dark:text-gray-200"}`}>Todos</p>
              </button>

              {/* Quick Filter Pill: Edición Especial / Eventos */}
              {eventProductsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCategoria("eventos")}
                  aria-label={`${eventProductsCount} DROP - Edición Evento`}
                  style={{ scrollSnapAlign: "start" }}
                  className={`shrink-0 w-32 sm:w-36 p-3.5 rounded-2xl transition-all duration-200 flex flex-col items-center justify-center text-center gap-2 cursor-pointer relative overflow-hidden border ${
                    selectedCategoria === "eventos"
                      ? "bg-[#ad4242] text-white border-[#ad4242] shadow-md shadow-[#ad4242]/20 scale-[1.02] font-bold"
                      : "bg-white dark:bg-gray-900 dark:text-gray-200 border-[#ebb2b2] dark:border-rose-500/40 hover:bg-[#fff5f5] hover:-translate-y-0.5 dark:hover:bg-rose-950/25 shadow-2xs"
                  }`}
                >
                  <div aria-hidden="true" className={`absolute top-1.5 right-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-tighter ${
                    selectedCategoria === "eventos"
                      ? "bg-white/20 text-white"
                      : "bg-[#fde8e8] text-[#ad4242] border border-[#f5c6c6]"
                  }`}>
                    {eventProductsCount} EVENTOS
                  </div>
                  <div className={`flex items-center justify-center h-12 w-12 sm:h-14 sm:w-14 rounded-2xl transition-all ${
                    selectedCategoria === "eventos"
                      ? "bg-white/15 text-white"
                      : "bg-[#fff5f5] dark:bg-rose-950/55 text-[#c95454] dark:text-rose-200 border border-[#f7d4d4] dark:border-rose-800/50"
                  }`}>
                    <Flame size={24} strokeWidth={1.9} />
                  </div>
                  <p className={`text-xs font-bold truncate w-full ${selectedCategoria === "eventos" ? "text-white" : "text-[#ad4242] dark:text-rose-200"}`}>
                    Eventos
                  </p>
                </button>
              )}

              {activeCategorias.map((cat) => {
                const isSelected = selectedCategoria === cat.id || selectedCategoria === cat.idCategoriaProducto;
                return (
                  <button
                    key={cat.id || cat.idCategoriaProducto || cat.nombre}
                    type="button"
                    onClick={() => setSelectedCategoria(cat.id || cat.idCategoriaProducto)}
                    aria-label={`Filtrar menú por categoría ${cat.nombre}`}
                    style={{ scrollSnapAlign: "start" }}
                    className={`shrink-0 min-w-[116px] sm:min-w-[138px] px-2.5 sm:px-3 py-3 rounded-2xl transition-all duration-200 flex flex-col items-center justify-center text-center gap-2 cursor-pointer border ${
                      isSelected
                        ? "bg-[#c95454] text-white border-[#c95454] shadow-md shadow-[#c95454]/20 scale-[1.02] font-bold"
                        : "bg-white dark:bg-gray-900 text-slate-700 dark:text-gray-200 border-[#f4e1e1] dark:border-gray-800 hover:border-[#ebb2b2] hover:-translate-y-0.5 dark:hover:border-gray-700 shadow-2xs"
                    }`}
                  >
                    {cat.icon && (cat.icon.includes("/") || cat.icon.includes(".")) ? (
                      <div className="flex items-center justify-center h-12 w-12 sm:h-14 sm:w-14 rounded-2xl overflow-hidden bg-[#fdf8f8] dark:bg-gray-800/60 shadow-2xs border border-[#f4e1e1] dark:border-gray-700">
                        <img
                          src={getOptimizedImageUrl(cat.icon, 120)}
                          alt=""
                          aria-hidden="true"
                          width="56"
                          height="56"
                          loading="lazy"
                          decoding="async"
                          style={{ aspectRatio: "1 / 1" }}
                          className="w-full h-full object-cover"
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
                    <p className={`text-[11px] sm:text-xs font-semibold leading-tight line-clamp-2 break-words text-center w-full ${isSelected ? "text-white font-bold" : "text-slate-700 dark:text-gray-200"}`} title={cat.nombre}>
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
                className="hidden sm:flex shrink-0 w-10 h-10 md:w-11 md:h-11 rounded-full bg-white/95 dark:bg-gray-900 border border-[#f3d6d6] dark:border-gray-800 text-[#ad4242] dark:text-gray-200 hover:bg-[#fff5f5] dark:hover:bg-gray-800 shadow-xs hover:shadow-sm transition-all active:scale-95 items-center justify-center cursor-pointer z-10"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Banda 4: Descanso Visual en Blanco Puro — Catálogo Principal de Productos */}
      <section className="w-full bg-white dark:bg-gray-950 py-10 sm:py-12 transition-colors">
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-7">
            <div>
              <span className="inline-block text-[10px] font-bold uppercase tracking-[0.16em] text-[#ad4242] dark:text-rose-300 mb-1">
                Preparación al instante
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 flex-wrap">
                {selectedCategoria === "eventos" ? (
                  <>
                    <span className="flex items-center gap-1.5">
                      <Flame className="w-5 h-5 text-[#c95454] inline shrink-0" />
                      Edición Especial & Eventos Gastronómicos
                    </span>
                    <span className="text-xs font-bold bg-[#fff5f5] dark:bg-rose-950/60 text-[#ad4242] dark:text-rose-300 px-2.5 py-1 rounded-full uppercase tracking-wider border border-[#f5cfcf] dark:border-rose-900/50">
                      Tiempo Limitado
                    </span>
                  </>
                ) : selectedCategoria ? (
                  activeCategorias.find((c) => (c.id === selectedCategoria || c.idCategoriaProducto === selectedCategoria))?.nombre
                ) : (
                  "Menú Principal"
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                {selectedCategoria === "eventos"
                  ? "Platillos conmemorativos de edición limitada, recetas exclusivas y ahorros directos del festival"
                  : "Preparados al instante con los ingredientes más frescos"}
              </p>
            </div>
          </div>

          <div id="catalogo-menu" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 scroll-mt-24">
            {productosFiltrados.slice(0, maxVisibleProducts).map((producto, cardIdx) => {
              const hasRealImage = producto.imagen && (producto.imagen.includes('/') || producto.imagen.includes('.'));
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
              const isStoreAgotado = Boolean(producto.agotado || prodStock <= 0 || producto.estado === "Inactivo" || producto.estado === 0);
              const isCartExhausted = !isStoreAgotado && liveRemainingStock <= 0 && !hasAvailableVariant;
              const isAgotado = isStoreAgotado || isCartExhausted;

              return (
                <motion.div
                  key={producto.id || producto.idProducto}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.08 }}
                  transition={{ duration: 0.34, delay: Math.min(cardIdx % 4, 3) * 0.045, ease: "easeOut" }}
                  onClick={() => {
                    setModalInitialTab("personalizar");
                    handleProductClick(producto, "personalizar");
                  }}
                  className={`bg-white dark:bg-gray-900 cv-auto rounded-3xl shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] hover:shadow-[0_18px_36px_-14px_rgba(179,72,77,0.18)] transition-all overflow-hidden flex flex-col justify-between cursor-pointer group hover:-translate-y-1 duration-300 relative border ${
                    isAgotado
                      ? "border-slate-200 dark:border-gray-700 opacity-85"
                      : hasEvent
                        ? EVENT_UI_THEME.cardFrame
                        : "border-slate-200/75 dark:border-gray-800 hover:border-[#ebb2b2] dark:hover:border-gray-700"
                  }`}
                >
                  {/* Franja pastel superior para diferenciar productos en Evento */}
                  {hasEvent && !isAgotado && (
                    <div className={`h-1 w-full shrink-0 ${EVENT_UI_THEME.topAccentStripe}`} />
                  )}
                  {/* Escenario luminoso marfil-rosa suave (reemplaza fondo negro pesado) */}
                  <div className="relative h-48 sm:h-52 w-full bg-gradient-to-b from-[#fdf8f8] via-[#faf2f2] to-[#f6ebeb] dark:from-slate-900 dark:to-slate-950 flex items-center justify-center overflow-hidden border-b border-[#f5e6e6] dark:border-gray-800/80">
                    {hasEvent && (
                      <EventoTag size="xs" className="absolute top-2.5 left-2.5 z-20" />
                    )}
                    {/* Halo suave blanco central */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute w-40 h-40 rounded-full bg-white/75 dark:bg-rose-400/10 blur-2xl"
                    />
                    {hasRealImage ? (
                      <img
                        src={getOptimizedImageUrl(producto.imagen, 500)}
                        alt={producto.nombre}
                        width="384"
                        height="208"
                        style={{ aspectRatio: "384 / 208" }}
                        className="relative z-10 w-full h-full max-h-[88%] max-w-[88%] object-contain drop-shadow-[0_12px_18px_rgba(120,62,66,0.18)] dark:drop-shadow-[0_12px_18px_rgba(0,0,0,0.45)] group-hover:scale-105 group-hover:-rotate-1 transition-all duration-300 ease-out"
                        loading="lazy"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80";
                        }}
                      />
                    ) : (
                      <div className="relative z-10 flex items-center justify-center w-24 h-24 rounded-3xl bg-white/90 dark:bg-gray-800/80 border border-[#f5dbdb] dark:border-gray-700 group-hover:scale-105 transition-all duration-300 shadow-xs">
                        <FoodIcon
                          name={producto.nombre}
                          category={producto.categoria?.nombre || producto.categoria}
                          size={48}
                          stroke={1.7}
                          className="text-[#c95454] dark:text-rose-300"
                        />
                      </div>
                    )}

                    {/* Badge de Producto Agotado o Últimas Unidades */}
                    {isAgotado ? (
                      <div className="absolute inset-0 z-20 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3">
                        <span className={`px-4 py-2 rounded-2xl text-white font-bold text-xs uppercase tracking-wider shadow-md border border-white/25 flex items-center gap-1.5 text-center ${
                          isCartExhausted ? "bg-amber-600/95" : "bg-[#ad4242]/95"
                        }`}>
                          <Ban className="w-4 h-4 stroke-[2.2] shrink-0" />
                          <span>
                            {isCartExhausted
                              ? (liveCardMrp.limitingInsumo?.nombre
                                  ? "Insumo en tu carrito"
                                  : "Stock en tu carrito")
                              : "Agotado por el momento"}
                          </span>
                        </span>
                      </div>
                    ) : liveRemainingStock > 0 && liveRemainingStock <= 5 ? (
                      <span className="absolute bottom-2.5 right-2.5 z-20 px-2.5 py-1 rounded-full bg-[#fef3c7]/95 text-[#92400e] font-bold text-[10px] shadow-xs border border-[#fde68a]">
                        ¡Solo quedan {liveRemainingStock}!
                      </span>
                    ) : null}
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <h4 className="font-extrabold text-lg text-slate-900 dark:text-gray-100 group-hover:text-[#ad4242] dark:group-hover:text-rose-300 transition-colors line-clamp-1">
                        {producto.nombre}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                        {producto.descripcion || "Platillo gourmet preparado con ingredientes frescos de primera calidad."}
                      </p>

                      {(() => {
                        const variantSummary = getProductVariantSummary(producto);
                        if (!variantSummary.hasVariants) return null;
                        const basePrice = Number(producto.precio || 0);
                        return (
                          <div
                            className="mt-2.5 flex items-center flex-wrap gap-1"
                            title={`Variantes disponibles: ${variantSummary.names.join(", ")}`}
                          >
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#fdf6f6] dark:bg-gray-800 text-[#8b4b4e] dark:text-gray-300 border border-[#f5e0e0] dark:border-gray-700">
                              <Layers className="w-2.5 h-2.5 text-[#c95454] shrink-0" />
                              <span>
                                {variantSummary.count} {variantSummary.count === 1 ? "variante" : "variantes"}:
                              </span>
                            </span>
                            {variantSummary.variants.slice(0, 2).map((v, vIdx) => {
                              const vp = Number(v.precio || 0);
                              const customPrice = vp > 0 && vp !== basePrice;
                              return (
                                <span
                                  key={v.idVariante || v.id || `${v.nombre}-${vIdx}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-50 dark:bg-gray-800/80 text-slate-700 dark:text-gray-200 border border-slate-200/70 dark:border-gray-700 max-w-[135px] truncate"
                                >
                                  <span className="truncate">{v.nombre}</span>
                                  {customPrice && (
                                    <span className="text-[9.5px] font-bold text-slate-500 dark:text-gray-400 shrink-0 tabular-nums">
                                      ${vp.toLocaleString("es-CO")}
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                            {variantSummary.count > 2 && (
                              <span className="text-[10px] font-bold text-slate-500 dark:text-gray-400">
                                +{variantSummary.count - 2}
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      {/* Rating Stars Summary */}
                      <div className="mt-2.5 flex items-center justify-between">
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
                                className="flex items-center gap-1.5 hover:opacity-80 transition cursor-pointer group/rate"
                                title="Ver opiniones y calificaciones de comensales"
                              >
                                <StarRating value={rInfo.promedio} readonly size="xs" />
                                <span className="text-xs font-bold text-slate-800 dark:text-amber-300">{rInfo.promedio.toFixed(1)}</span>
                                <span className="text-[10.5px] text-slate-500 dark:text-gray-400">({rInfo.total})</span>
                                <span className="text-[10px] text-[#c95454] dark:text-rose-300 font-bold opacity-0 group-hover/rate:opacity-100 transition-opacity">
                                  • Calificar
                                </span>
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
                              className="text-[11px] text-slate-500 dark:text-gray-400 hover:text-[#c95454] dark:hover:text-rose-300 flex items-center gap-1 transition cursor-pointer font-medium"
                            >
                              <Star className="w-3.5 h-3.5 text-amber-400" />
                              <span>Sin reseñas • Calificar</span>
                            </button>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-gray-800/80">
                      <div className="flex flex-col">
                        {activeEvent ? (
                          <>
                            <div className="mb-1.5 flex items-center gap-1.5">
                              <EventoTag variant="soft" size="xs" />
                            </div>
                            {(activeEvent.tipoEvento === "Promoción Precio" || activeEvent.tipoEvento === "Descuento" || activeEvent.nuevoPrecio || activeEvent.descuento) ? (
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <span className="text-2xl font-black text-[#ad4242] dark:text-rose-300 tabular-nums tracking-tight">
                                  ${(() => {
                                    if (activeEvent.nuevoPrecio) return Number(activeEvent.nuevoPrecio).toLocaleString("es-CO", { maximumFractionDigits: 0 });
                                    if (activeEvent.descuento) return Math.round(Number(producto.precio || 0) * (1 - Number(activeEvent.descuento)/100)).toLocaleString("es-CO", { maximumFractionDigits: 0 });
                                    return Number(producto.precio || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 });
                                  })()}
                                </span>
                                <span className="text-xs font-semibold text-slate-400 dark:text-gray-500 line-through tabular-nums">
                                  ${Number(producto.precio || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 })}
                                </span>
                              </div>
                            ) : (
                              <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight">
                                ${Number(producto.precio || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 })}
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight">
                            ${Number(producto.precio || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 })}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleProductClick(producto, "personalizar");
                        }}
                        aria-label={isAgotado ? `${producto.nombre} agotado por el momento` : `Agregar ${producto.nombre} al pedido`}
                        className={`w-full py-2.5 text-white rounded-2xl transition-all font-bold text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] ${
                          isAgotado
                            ? "bg-slate-400 hover:bg-slate-500 dark:bg-gray-700 dark:hover:bg-gray-600 shadow-none"
                            : "bg-[#c95454] hover:bg-[#ad4242] shadow-xs shadow-[#c95454]/20"
                        }`}
                      >
                        {isAgotado ? (
                          <>
                            <Ban className="w-4 h-4" />
                            <span>{isCartExhausted ? "Stock reservado en carrito" : "Agotado por el momento"}</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4 stroke-[2.5]" />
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
                className="px-6 py-3 rounded-2xl bg-[#fff7f7] hover:bg-[#fdecec] dark:bg-gray-900 dark:hover:bg-gray-800 border border-[#f3d4d4] dark:border-gray-800 text-[#ad4242] dark:text-rose-300 font-bold text-sm transition shadow-2xs cursor-pointer"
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

      {/* Modal de Personalización Individual de Eventos */}
      {showPersonalizarEventoModal && (
        <Suspense fallback={null}>
          <PersonalizarEventoModal
            isOpen={true}
            onClose={() => setShowPersonalizarEventoModal(false)}
            evento={eventoParaPersonalizar}
            producto={productoParaEvento}
            productosList={activeProductos}
            adicionesList={foodAdiciones.length > 0 ? foodAdiciones : activeAdiciones}
            allBebidas={bebidasDisponibles}
            fichasMap={fichasMap}
            ratingsMap={ratingsMap}
            onOpenResenas={(prod) => {
              setProductoParaResenas(prod);
              setShowResenasModal(true);
            }}
            onReviewChanged={refreshRatingsMap}
            onAddToCart={(item, selectedDrinks = []) => {
              const itemsToBatch = [item];
              if (Array.isArray(selectedDrinks) && selectedDrinks.length > 0) {
                for (const b of selectedDrinks) {
                  itemsToBatch.push({
                    id: b.id || b.idProducto,
                    idProducto: b.idProducto || b.id,
                    idVariante: b.idVariante || b.id || b.idProducto,
                    nombre: b.nombre,
                    precio: Number(b.precio || 0),
                    cantidad: Number(b.cantidad || 1),
                    stock: Number(b.stock !== undefined ? b.stock : 0),
                    imagen: resolveDrinkImage(b),
                    esBebida: true,
                    categoria: "Bebidas",
                    adiciones: []
                  });
                }
              }
              const res = addToCart(itemsToBatch);
              if (res && res.success === false) {
                error("Cantidad no disponible", res.message || "No hay la cantidad requerida disponible para este producto.");
                return res;
              }
              const drinksNotice = selectedDrinks.length > 0 ? ` y ${selectedDrinks.length} bebida(s)` : "";
              success("¡Agregado al carrito!", `${item.nombre}${drinksNotice} se agregó correctamente.`);
              return res;
            }}
            getProductQuantityInCart={getProductQuantityInCart}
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
          <div className="bg-white/95 dark:bg-gray-900/95 backdrop-blur-md text-slate-900 dark:text-white px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl shadow-xl border border-[#f3d6d6] dark:border-gray-700/80 flex items-center justify-between gap-3">
            <div
              className="flex items-center gap-3 cursor-pointer select-none min-w-0 group"
              onClick={() => setShowCart(true)}
              title="Abrir detalle del carrito"
            >
              <div className="relative w-10 h-10 rounded-xl bg-[#c95454] flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                <ShoppingCart className="w-5 h-5 text-white" />
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#fff5f5] text-[#ad4242] border border-[#f2cfcf] text-[11px] font-black flex items-center justify-center shadow-xs">
                  {getTotalItems()}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-300">
                    Resumen de tu Pedido
                  </span>
                  <span className="text-[10px] text-slate-400">• {getTotalItems()} {getTotalItems() === 1 ? "ítem" : "ítems"}</span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <p className="text-sm font-black text-slate-900 dark:text-white truncate tabular-nums">
                    Total: <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">${clientSubtotal.toLocaleString("es-CO")}</span>
                  </p>
                  {/* Vista previa de miniaturas en barra flotante (Ítem #6) */}
                  <div className="hidden sm:flex items-center -space-x-1.5 overflow-hidden ml-1">
                    {cart.slice(0, 3).map((it, idx) => (
                      <div
                        key={idx}
                        className="w-5 h-5 rounded-full bg-[#fdf6f6] dark:bg-slate-800 border border-[#f3d6d6] dark:border-slate-700 overflow-hidden shrink-0 shadow-2xs"
                        title={`${it.cantidad}x ${it.nombre}`}
                      >
                        {it.imagen ? (
                          <img src={it.imagen} alt={it.nombre} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[8px] font-bold text-[#ad4242] bg-[#fff5f5]">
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
                className="hidden sm:inline-flex px-3 py-2 rounded-xl bg-[#fdf6f6] hover:bg-[#faeaea] dark:bg-white/10 dark:hover:bg-white/20 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                Ver Detalle
              </button>
              <button
                type="button"
                onClick={handleAbrirCheckout}
                className="px-4 py-2.5 rounded-xl bg-[#c95454] hover:bg-[#ad4242] text-white font-bold text-xs sm:text-sm shadow-xs transition active:scale-95 cursor-pointer flex items-center gap-1.5"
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

      {/* Modal Reseñas de Producto (renders over PersonalizarEventoModal) */}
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

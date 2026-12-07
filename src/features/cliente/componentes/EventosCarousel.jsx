import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Zap,
  Clock,
  ArrowRight,
  Gift,
  Flame,
  Star,
  CheckCircle2,
  Percent,
  ChefHat,
  ShoppingCart,
  Truck,
  Leaf,
  CreditCard,
  Calendar
} from "lucide-react";
import {
  FoodIcon,
  getEventBadgeConfig,
  StreamlineFlame,
  StreamlinePartyPopper,
  StreamlineCrown,
  IconCoupleHeart,
  IconLightningBolt,
  IconMeatSteak,
  IconExplosion,
  IconServingCloche,
  IconBaconStrip
} from "@/shared/components/ui/FoodIcon";
import { stripEmojis, formatTipoEvento, parseEventoInsumos, formatEventoToppingsText } from "@/shared/utils/foodEmojiUtils";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import { calculateCountdown, isEventActiveInColombia } from "@/shared/utils/dateUtils";

// Paleta institucional editorial de Eventos Chazin Food: Carmesí Marca + Restaurante Oscuro Cálido
const UNIFIED_EVENT_THEME = {
  bg: "from-[#fffaf6] via-[#fff5f4] to-[#fdeced] dark:from-[#120b0a] dark:via-[#160d0b] dark:to-[#0f0909]",
  glow: "rgba(200, 29, 37, 0.22)",
  border: "border-[#f3d8d9] dark:border-white/10",
  badgeBg: "bg-white/95 dark:bg-[#2b1113]/85 text-[#c81d25] dark:text-[#ff9aa0] border border-[#c81d25]/35 dark:border-[#e53945]/45",
  accent: "text-[#c81d25] dark:text-[#f03e47]",
  btnGrad: "from-[#d92330] to-[#b81822] hover:from-[#c41c28] hover:to-[#9e131b] text-white shadow-md",
  pillBg: "bg-white/90 dark:bg-white/10 border-gray-200/80 dark:border-white/15 text-gray-700 dark:text-gray-200",
  heroGradient: "from-[#fffaf6] via-[#fff5f4] to-[#fdeced]",
  heroSubtext: "text-slate-600 dark:text-gray-200/90"
};

/**
 * Resalta visualmente la firma "Chazin" o menciones clave del título sin alterar el texto real
 */
function renderEditorialEventTitle(rawTitle) {
  const clean = stripEmojis(rawTitle || "");
  if (!clean) return null;
  const chazinIdx = clean.toLowerCase().indexOf("chazin");
  if (chazinIdx !== -1) {
    const before = clean.slice(0, chazinIdx);
    const match = clean.slice(chazinIdx, chazinIdx + 6);
    const after = clean.slice(chazinIdx + 6);
    return (
      <>
        {before}
        <span className="text-[#c81d25] dark:text-[#f03e47] italic">{match}</span>
        {after}
      </>
    );
  }
  const promoRegex = /(\b2\s*[x×]\s*1\b|\d+%\s*OFF|\d+%)/i;
  const matchRes = clean.match(promoRegex);
  if (matchRes && matchRes.index !== undefined) {
    const idx = matchRes.index;
    const token = matchRes[0];
    return (
      <>
        {clean.slice(0, idx)}
        <span className="text-[#c81d25] dark:text-[#f03e47] italic">{token}</span>
        {clean.slice(idx + token.length)}
      </>
    );
  }
  return clean;
}

export const THEMES = {
  fire: {
    ...UNIFIED_EVENT_THEME,
    tag: "2X1 IMPERDIBLE",
    tagText: "2X1 IMPERDIBLE",
    TagIcon: StreamlineFlame,
    TitleIcon: null
  },
  violet: {
    ...UNIFIED_EVENT_THEME,
    tag: "PROMO FIN DE SEMANA",
    tagText: "PROMO FIN DE SEMANA",
    TagIcon: StreamlinePartyPopper,
    TitleIcon: null
  },
  ocean: {
    ...UNIFIED_EVENT_THEME,
    tag: "COMBO FESTIVO EN PAREJA",
    tagText: "COMBO FESTIVO EN PAREJA",
    TagIcon: IconCoupleHeart,
    TitleIcon: null
  },
  gold: {
    ...UNIFIED_EVENT_THEME,
    tag: "EDICIÓN LIMITADA CHEF",
    tagText: "EDICIÓN LIMITADA CHEF",
    TagIcon: StreamlineCrown,
    TitleIcon: StreamlineFlame
  },
  sunset: {
    ...UNIFIED_EVENT_THEME,
    tag: "OFERTA RELÁMPAGO CRISPY",
    tagText: "OFERTA RELÁMPAGO CRISPY",
    TagIcon: IconLightningBolt,
    TitleIcon: IconLightningBolt
  },
  ruby: {
    ...UNIFIED_EVENT_THEME,
    tag: "MASTER PARRILLA & BACON",
    tagText: "MASTER PARRILLA & BACON",
    TagIcon: IconMeatSteak,
    TitleIcon: IconExplosion
  },
  emerald: {
    ...UNIFIED_EVENT_THEME,
    tag: "FESTIVAL DE TOPPINGS",
    tagText: "FESTIVAL DE TOPPINGS",
    TagIcon: IconBaconStrip,
    TitleIcon: IconBaconStrip
  },
  teal: {
    ...UNIFIED_EVENT_THEME,
    tag: "COMBO ESPECIAL CHAZIN",
    tagText: "COMBO ESPECIAL CHAZIN",
    TagIcon: StreamlineFlame,
    TitleIcon: null
  }
};

/**
 * Asigna de forma inteligente un tema y etiqueta culinaria a cada evento
 * para garantizar máxima armonía visual y CERO colores repetidos en el carrusel.
 */
export const getEventThemeAndTag = (event, index) => {
  const name = String(event?.nombreEvento || event?.nombre || "").toLowerCase();
  const type = String(event?.tipoEvento || "").toLowerCase();
  const id = Number(event?.idEvento || 0);

  // Mapeo preciso por identidad de cada evento con iconos vectoriales SVG limpios (sin emojis unicode)
  if (name.includes("2x1") || type.includes("2x1")) {
    return {
      theme: "fire",
      tag: "2X1 IMPERDIBLE",
      tagText: "2X1 IMPERDIBLE",
      TagIcon: StreamlineFlame,
      TitleIcon: null
    };
  }
  if (name.includes("fin de semana")) {
    return {
      theme: "violet",
      tag: "PROMO FIN DE SEMANA",
      tagText: "PROMO FIN DE SEMANA",
      TagIcon: StreamlinePartyPopper,
      TitleIcon: null
    };
  }
  if (name.includes("pareja") || type.includes("combo")) {
    return {
      theme: "ocean",
      tag: "COMBO FESTIVO EN PAREJA",
      tagText: "COMBO FESTIVO EN PAREJA",
      TagIcon: IconCoupleHeart,
      TitleIcon: null
    };
  }
  if (id === 5 || name.includes("burger fest")) {
    return {
      theme: "gold",
      tag: "EDICIÓN LIMITADA CHEF",
      tagText: "EDICIÓN LIMITADA CHEF",
      TagIcon: StreamlineCrown,
      TitleIcon: StreamlineFlame
    };
  }
  if (name.includes("pollo crispy") || name.includes("relampago") || name.includes("relámpago")) {
    return {
      theme: "sunset",
      tag: "OFERTA RELÁMPAGO CRISPY",
      tagText: "OFERTA RELÁMPAGO CRISPY",
      TagIcon: IconLightningBolt,
      TitleIcon: IconLightningBolt
    };
  }
  if (name.includes("doble carne") || (name.includes("tocineta") && name.includes("20%"))) {
    return {
      theme: "ruby",
      tag: "MASTER PARRILLA & BACON",
      tagText: "MASTER PARRILLA & BACON",
      TagIcon: IconMeatSteak,
      TitleIcon: IconExplosion
    };
  }
  if (name.includes("toppings") || name.includes("perro suizo")) {
    return {
      theme: "emerald",
      tag: "FESTIVAL DE TOPPINGS",
      tagText: "FESTIVAL DE TOPPINGS",
      TagIcon: IconBaconStrip,
      TitleIcon: IconBaconStrip
    };
  }
  if (id === 9 || name.includes("edicion limitada") || name.includes("edición limitada") || type.includes("especial")) {
    return {
      theme: "teal",
      tag: "CREACIÓN DE AUTOR EXCLUSIVA",
      tagText: "CREACIÓN DE AUTOR EXCLUSIVA",
      TagIcon: IconServingCloche,
      TitleIcon: IconServingCloche
    };
  }

  // Secuencia de rotación única para cualquier evento adicional sin repetir
  const themeOrder = ["fire", "violet", "ocean", "gold", "sunset", "ruby", "emerald", "teal"];
  const selectedTheme = themeOrder[index % themeOrder.length];
  const tObj = THEMES[selectedTheme];
  return {
    theme: selectedTheme,
    tag: tObj?.tagText || "EXPERIENCIA CHAZIN",
    tagText: tObj?.tagText || "EXPERIENCIA CHAZIN",
    TagIcon: tObj?.TagIcon || StreamlinePartyPopper,
    TitleIcon: tObj?.TitleIcon || null
  };
};

export function EventosCarousel({ eventos = [], productos = [], ratingsMap = {}, onSelectEvento, onThemeChange, onVerTodasPromos }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [currentTick, setCurrentTick] = useState(() => Date.now());

  const touchStartX = useRef(0);
  const touchEndX = useRef(0);
  const slideDuration = 6000; // 6 segundos por diapositiva

  // Referencias y estado para arrastre horizontal con mouse (drag-to-scroll)
  const pillsRef = useRef(null);
  const [isPillsDragging, setIsPillsDragging] = useState(false);
  const pillsDragStartX = useRef(0);
  const pillsScrollLeft = useRef(0);
  const pillsHasDragged = useRef(false);

  const handlePillsMouseDown = (e) => {
    if (!pillsRef.current) return;
    setIsPillsDragging(true);
    pillsHasDragged.current = false;
    pillsDragStartX.current = e.pageX - pillsRef.current.offsetLeft;
    pillsScrollLeft.current = pillsRef.current.scrollLeft;
  };

  const handlePillsMouseMove = (e) => {
    if (!isPillsDragging || !pillsRef.current) return;
    e.preventDefault();
    const x = e.pageX - pillsRef.current.offsetLeft;
    const walk = (x - pillsDragStartX.current) * 1.5;
    if (Math.abs(walk) > 4) {
      pillsHasDragged.current = true;
    }
    pillsRef.current.scrollLeft = pillsScrollLeft.current - walk;
  };

  const handlePillsMouseUp = () => {
    setIsPillsDragging(false);
  };

  const handlePillsMouseLeave = () => {
    setIsPillsDragging(false);
  };

  // Desplazar suavemente hacia la píldora activa cuando cambie el slide (solo en interacción, nunca en montado inicial para no afectar scroll del documento ni LCP)
  useEffect(() => {
    if (!pillsRef.current || isPillsDragging || currentIndex === 0) return;
    const activeBtn = pillsRef.current.children[currentIndex];
    if (activeBtn) {
      const container = pillsRef.current;
      const left = activeBtn.offsetLeft - (container.clientWidth / 2) + (activeBtn.clientWidth / 2);
      container.scrollTo({ left, behavior: "smooth" });
    }
  }, [currentIndex, isPillsDragging]);

  // Fusionar eventos activos de base de datos con showcases culinarios
  const combinedEventos = useMemo(() => {
    const rawActive = eventos.filter((e) => isEventActiveInColombia(e, currentTick));

    const getEventRating = (e, prod) => {
      // 1. Verificar calificación del producto principal del evento en ratingsMap
      const prodId = e.idProducto || (prod ? (prod.id || prod.idProducto) : null);
      if (prodId && ratingsMap && ratingsMap[prodId]) {
        const rInfo = ratingsMap[prodId];
        if (rInfo && rInfo.total > 0 && rInfo.promedio > 0) {
          return {
            rating: Number(rInfo.promedio),
            totalResenas: Number(rInfo.total)
          };
        }
      }

      // 2. Si es un combo con productos asociados, calcular promedio real de sus productos
      if (e.productosAsociados && ratingsMap) {
        try {
          const parsed = typeof e.productosAsociados === "string" ? JSON.parse(e.productosAsociados) : e.productosAsociados;
          if (Array.isArray(parsed) && parsed.length > 0) {
            let sumPromedios = 0;
            let countRated = 0;
            let sumTotal = 0;
            parsed.forEach((asoc) => {
              const asocId = asoc.idProducto || asoc.id;
              if (asocId && ratingsMap[asocId] && ratingsMap[asocId].total > 0) {
                sumPromedios += Number(ratingsMap[asocId].promedio || 0);
                countRated += 1;
                sumTotal += Number(ratingsMap[asocId].total || 0);
              }
            });
            if (countRated > 0 && sumTotal > 0) {
              return {
                rating: Math.round((sumPromedios / countRated) * 10) / 10,
                totalResenas: sumTotal
              };
            }
          }
        } catch (err) {
          // ignore parsing error
        }
      }

      // 3. Si el evento trae rating explícito verificado con totalResenas
      if (e.totalResenas && Number(e.totalResenas) > 0 && e.rating) {
        return {
          rating: Number(e.rating),
          totalResenas: Number(e.totalResenas)
        };
      }

      // 4. Sin reseñas registradas
      return {
        rating: null,
        totalResenas: 0
      };
    };

    const enrichedDb = rawActive.map((e, idx) => {
      const meta = getEventThemeAndTag(e, idx);
      const theme = e.theme || meta.theme;
      const themeConfig = THEMES[theme] || THEMES.fire;
      const customTag = meta.tagText;
      const TagIcon = meta.TagIcon || themeConfig.TagIcon;
      const TitleIcon = meta.TitleIcon || themeConfig.TitleIcon;
      const prod = productos.find(
        (p) => String(p.id || p.idProducto) === String(e.idProducto)
      );
      const originalPrice = prod ? Number(prod.precio || 0) : 25000;
      let finalPrice = e.nuevoPrecio ? Number(e.nuevoPrecio) : null;
      if (!finalPrice && e.descuento && originalPrice) {
        finalPrice = Math.round(originalPrice * (1 - Number(e.descuento) / 100));
      }
      const ratingInfo = getEventRating(e, prod);

      return {
        ...e,
        theme,
        customTag,
        TagIcon,
        TitleIcon,
        precioOriginal: originalPrice,
        nuevoPrecio: finalPrice || originalPrice,
        perks: e.perks || [
          "Ingredientes 100% Frescos",
          "Personalización Completa",
          "Preparación al Momento",
          "Garantía de Calidad Chazin"
        ],
        tiempoPrep: e.tiempoPrep || "10-15 min",
        rating: ratingInfo.rating,
        totalResenas: ratingInfo.totalResenas,
        calorias: e.calorias || "~650 kcal"
      };
    });

    // Si no hay eventos activos registrados en la base de datos, no generamos simulaciones
    if (enrichedDb.length === 0) {
      return [];
    }

    return enrichedDb;
  }, [eventos, productos, ratingsMap]);

  const totalSlides = combinedEventos.length;

  // Autoplay continuo mediante temporizador limpio
  useEffect(() => {
    if (totalSlides <= 1 || isPaused) return;

    const timer = setInterval(() => {
      if (!document.hidden) {
        setCurrentIndex((prev) => (prev + 1) % totalSlides);
      }
    }, slideDuration);

    return () => clearInterval(timer);
  }, [totalSlides, isPaused, slideDuration]);

  // Reloj de cuenta regresiva en vivo (descuenta segundo a segundo con precisión absoluta sin demoras)
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) {
        setCurrentTick(Date.now());
      }
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Navegación fluida por teclado
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "ArrowLeft") {
        prevSlide();
      } else if (e.key === "ArrowRight") {
        nextSlide();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [totalSlides]);

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  const goToSlide = (idx) => {
    setCurrentIndex(idx);
  };

  const handleTouchStart = (e) => {
    setIsPaused(true);
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    setIsPaused(false);
    touchEndX.current = e.changedTouches[0].clientX;
    const diff = touchStartX.current - touchEndX.current;
    if (Math.abs(diff) > 40) {
      if (diff > 0) nextSlide();
      else prevSlide();
    }
  };

  const currentEvt = combinedEventos && combinedEventos.length > 0 ? (combinedEventos[currentIndex] || combinedEventos[0]) : null;
  const activeTheme = currentEvt ? (THEMES[currentEvt.theme] || THEMES.fire) : THEMES.fire;

  useEffect(() => {
    if (onThemeChange) {
      if (!combinedEventos || combinedEventos.length === 0) {
        onThemeChange(null);
      } else if (currentEvt) {
        onThemeChange({
          themeKey: currentEvt.theme || "fire",
          theme: activeTheme,
          hasEvents: true
        });
      }
    }
  }, [currentIndex, currentEvt, activeTheme, combinedEventos, onThemeChange]);

  if (!combinedEventos || combinedEventos.length === 0) {
    return null;
  }

  const resolveEventCardImage = (evt, prod) => {
    const isRealUrl = (url) => typeof url === "string" && (url.startsWith("http") || url.startsWith("/"));
    return (
      (isRealUrl(evt?.imagen) ? evt.imagen : null) ||
      (isRealUrl(prod?.imagen) ? prod.imagen : null) ||
      (evt.icono === "fries"
        ? "/images/Salchipapa-criolla.webp"
        : evt.icono === "hotdog"
        ? "/images/perro-colombiano-1.webp"
        : "/hero-burger.webp")
    );
  };

  return (
    <section
      aria-label="Eventos y Ofertas Exclusivas Chazin Food"
      className="w-full select-none transition-colors"
    >
      {/* ═══ HERO CINEMATOGRÁFICO FULL-BLEED (Dark: Restaurante Oscuro Cálido · Light: Editorial Cálido con Ola Carmesí) ═══ */}
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative w-full overflow-hidden bg-gradient-to-br from-[#fffaf6] via-[#fff5f4] to-[#fdeced] dark:from-[#120b0a] dark:via-[#160d0b] dark:to-[#0f0909]"
      >
        {/* Fondo Fotográfico Atmosférico de Restaurante Artesanal (Solo Modo Oscuro — Referencia Imagen 1) */}
        <img
          src="/images/hero-restaurant-dark.webp"
          alt=""
          aria-hidden="true"
          fetchpriority="high"
          loading="eager"
          decoding="async"
          className="hidden dark:block absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none opacity-100"
        />
        <div
          aria-hidden="true"
          className="hidden dark:block absolute inset-0 bg-gradient-to-r from-[#0d0807]/85 via-[#130b0a]/48 to-[#120a09]/12 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="hidden dark:block absolute inset-0 bg-gradient-to-t from-[#0e090a]/95 via-transparent to-[#0d0807]/30 pointer-events-none"
        />

        {/* Fondo Editorial con Ola Orgánica Carmesí y Marca de Agua (Solo Modo Claro — Referencia Imagen 2) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 580"
          preserveAspectRatio="none"
          className="dark:hidden absolute inset-0 w-full h-full pointer-events-none select-none"
        >
          <defs>
            <linearGradient id="chazinLightWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#c81d25" />
              <stop offset="100%" stopColor="#9d131c" />
            </linearGradient>
          </defs>
          <path
            d="M 520,580 C 615,435 760,360 935,280 C 1100,205 1220,65 1355,0 L 1440,0 L 1440,580 Z"
            fill="url(#chazinLightWaveGrad)"
            opacity="0.96"
          />
          <path
            d="M 480,580 C 595,455 750,385 925,305 C 1105,222 1245,95 1440,20 L 1440,580 Z"
            fill="#d92330"
            opacity="0.20"
          />
        </svg>
        {/* Silueta sutil de hamburguesa sobre la ola carmesí en Modo Claro */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="dark:hidden hidden lg:block absolute right-8 top-8 w-36 h-36 text-white/[0.15] pointer-events-none"
        >
          <path d="M22 52C22 33 40 24 60 24C80 24 98 33 98 52H22Z" />
          <path d="M18 64C26 58 34 70 42 64C50 58 58 70 66 64C74 58 82 70 90 64C96 60 100 64 102 64" />
          <rect x="20" y="72" width="80" height="12" rx="6" />
          <path d="M24 90H96C96 98 88 102 60 102C32 102 24 98 24 90Z" />
        </svg>
        {/* Esfera suave cálida izquierda en Modo Claro */}
        <div
          aria-hidden="true"
          className="dark:hidden absolute -top-20 -left-20 w-80 h-80 rounded-full bg-[#fde5e5]/55 blur-3xl pointer-events-none"
        />

        {/* Flechas Laterales Circulares de Navegación (Desktop/Tablet) */}
        {totalSlides > 1 && (
          <>
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Slide anterior"
              className="hidden md:flex absolute left-3 lg:left-6 top-[42%] -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/95 dark:bg-black/45 hover:bg-white dark:hover:bg-black/75 backdrop-blur-md border border-gray-200/90 dark:border-white/25 text-gray-700 dark:text-white hover:text-[#c81d25] dark:hover:text-white shadow-md items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Siguiente slide"
              className="hidden md:flex absolute right-3 lg:right-6 top-[42%] -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/95 dark:bg-black/45 hover:bg-white dark:hover:bg-black/75 backdrop-blur-md border border-gray-200/90 dark:border-white/25 text-gray-700 dark:text-white hover:text-[#c81d25] dark:hover:text-white shadow-md items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Slides del Carrusel */}
        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-14 lg:px-16 pt-6 sm:pt-8 lg:pt-9 pb-3">
          <div className="overflow-hidden">
            <div
              className="flex transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: `translateX(-${currentIndex * 100}%)` }}
            >
              {combinedEventos.map((evt, idx) => {
                const prod = productos.find(
                  (p) => String(p.id || p.idProducto) === String(evt.idProducto)
                );
                const targetProd = prod || evt.producto || null;
                const isEvtSoldOut = Boolean(
                  targetProd && (
                    targetProd.agotado === true ||
                    targetProd.estado === 0 ||
                    targetProd.estado === "Inactivo" ||
                    (targetProd.stock !== undefined && targetProd.stock !== null && Number(targetProd.stock) <= 0)
                  )
                );
                const origPrice = evt.precioOriginal || (prod ? Number(prod.precio) : 25000);
                const curPrice = evt.nuevoPrecio || (prod ? Number(prod.precio) : 20000);
                const saveAmount = Math.max(0, origPrice - curPrice);
                const savePct = origPrice > curPrice ? Math.round((saveAmount / origPrice) * 100) : Math.round(Number(evt.descuento || 0));
                const cardImage = resolveEventCardImage(evt, prod);

                return (
                  <div
                    key={evt.idEvento || idx}
                    className="w-full shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center"
                  >
                    {/* Columna Izquierda: Jerarquía Editorial de Oferta (Referencia Imagen 1 & 2) */}
                    <div className="lg:col-span-6 space-y-3.5 sm:space-y-4 text-left">
                      {/* Etiquetas superiores */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-white/95 dark:bg-[#2c1214]/85 text-[#c81d25] dark:text-[#ff9da3] border border-[#c81d25]/35 dark:border-[#e53945]/50 shadow-2xs backdrop-blur-xs">
                          {evt.TagIcon ? (
                            <evt.TagIcon size={13} className="shrink-0" />
                          ) : (
                            <Flame className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{evt.customTag || formatTipoEvento(evt.tipoEvento) || "Evento Activo"}</span>
                        </span>

                        {evt.fechaFin ? (() => {
                          const evtTimeLeft = calculateCountdown(evt.fechaFin, currentTick);
                          return (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/85 dark:bg-white/[0.08] text-slate-600 dark:text-gray-200 border border-gray-200/80 dark:border-white/15 backdrop-blur-xs tabular-nums">
                              <Clock className="w-3 h-3 text-[#c81d25] dark:text-[#ff767d]" />
                              {evtTimeLeft.expirado
                                ? "Finalizado"
                                : `${String(evtTimeLeft.dias).padStart(2, "0")}d ${String(evtTimeLeft.horas).padStart(2, "0")}h ${String(evtTimeLeft.minutos).padStart(2, "0")}m`}
                            </span>
                          );
                        })() : null}

                        {evt.rating && Number(evt.rating) > 0 && evt.totalResenas > 0 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/85 dark:bg-white/[0.08] text-slate-700 dark:text-gray-200 border border-gray-200/80 dark:border-white/15 backdrop-blur-xs">
                            <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                            <span>{Number(evt.rating).toFixed(1)} ({evt.totalResenas})</span>
                          </span>
                        )}
                      </div>

                      {/* Gran Título Editorial */}
                      <div className="space-y-2">
                        <h2 className="text-3xl sm:text-4xl lg:text-[2.95rem] font-black text-[#1b1f2a] dark:text-white tracking-tight leading-[1.06] dark:drop-shadow-[0_2px_14px_rgba(0,0,0,0.75)]">
                          {renderEditorialEventTitle(evt.nombreEvento || evt.nombre)}
                        </h2>
                        <p className="text-sm sm:text-[15px] text-slate-600 dark:text-gray-200/90 leading-relaxed max-w-xl line-clamp-3">
                          {evt.descripcion && !/^(test|prueba|asdf)$/i.test(evt.descripcion.trim())
                            ? evt.descripcion
                            : "Disfruta de este plato seleccionado preparado con los ingredientes más frescos de la casa."}
                        </p>
                      </div>

                      {parseEventoInsumos(evt).length > 0 && (
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-50/95 dark:bg-emerald-950/65 border border-emerald-200/90 dark:border-emerald-500/35 max-w-full w-fit backdrop-blur-xs">
                          <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                          <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 truncate">
                            Incluye Topping Extra Gratis: {formatEventoToppingsText(evt)}
                          </span>
                        </div>
                      )}

                      {/* Fila de Precios + Badge de Ahorro (Referencia Imagen 1 & 2) */}
                      <div className="flex items-center gap-3 flex-wrap pt-0.5">
                        <div className="text-3xl sm:text-[2.3rem] font-black text-[#c81d25] dark:text-white flex items-baseline gap-1 tracking-tight tabular-nums leading-none">
                          <span>${Number(curPrice).toLocaleString("es-CO")}</span>
                          <span className="text-xs sm:text-sm font-bold text-[#c81d25]/80 dark:text-gray-300 ml-0.5">COP</span>
                        </div>
                        {origPrice > curPrice && (
                          <span className="text-sm sm:text-base font-medium text-slate-400 dark:text-gray-400 line-through tabular-nums">
                            ${Number(origPrice).toLocaleString("es-CO")}
                          </span>
                        )}
                        {saveAmount > 0 && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#ddf7e7] dark:bg-[#0d3b28]/85 text-[#147949] dark:text-emerald-300 border border-[#b7e8cc] dark:border-emerald-400/50 shadow-2xs">
                            Ahorras ${Number(saveAmount).toLocaleString("es-CO")}
                          </span>
                        )}
                      </div>

                      {/* Botón CTA Principal Pill Carmesí */}
                      <div className="pt-1 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={isEvtSoldOut}
                          onClick={() => !isEvtSoldOut && onSelectEvento && onSelectEvento(evt, prod || evt.producto)}
                          className={`px-6 py-3 rounded-full font-bold text-sm inline-flex items-center justify-center gap-2.5 transition-all ${
                            isEvtSoldOut
                              ? "bg-slate-400 dark:bg-gray-700 text-white/90 cursor-not-allowed opacity-80"
                              : "bg-gradient-to-r from-[#e02431] to-[#b81822] hover:from-[#c91c28] hover:to-[#9e131b] text-white shadow-[0_12px_28px_-6px_rgba(224,36,49,0.6)] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                          }`}
                        >
                          <ShoppingCart className="w-4 h-4 shrink-0" />
                          <span>{isEvtSoldOut ? "Agotado" : evt.esProductoAleatorio ? "Pedir Ahora" : "Ver y Pedir Oferta"}</span>
                          {!isEvtSoldOut && <ArrowRight className="w-4 h-4 shrink-0" />}
                        </button>

                        {totalSlides > 1 && (
                          <div className="flex md:hidden items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              onClick={prevSlide}
                              aria-label="Slide anterior"
                              className="w-9 h-9 rounded-full bg-white/90 dark:bg-white/10 border border-gray-200 dark:border-white/15 text-gray-700 dark:text-white flex items-center justify-center cursor-pointer"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={nextSlide}
                              aria-label="Siguiente slide"
                              className="w-9 h-9 rounded-full bg-white/90 dark:bg-white/10 border border-gray-200 dark:border-white/15 text-gray-700 dark:text-white flex items-center justify-center cursor-pointer"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Columna Derecha: Fotografía Protagonista Limpia y Dramática (Sin cajas ni barras que tapen el plato) */}
                    <div className="lg:col-span-6 flex flex-col items-center justify-center relative">
                      {/* 3 trazos decorativos carmesí (Solo Modo Claro — Referencia Imagen 2) */}
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 60 50"
                        className="dark:hidden hidden sm:block absolute -top-4 left-4 lg:left-2 w-11 h-11 text-[#c81d25] pointer-events-none z-20"
                      >
                        <path d="M12 36 L22 18" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                        <path d="M27 30 L42 10" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                        <path d="M38 38 L52 28" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                      </svg>

                      <div
                        onClick={() => onSelectEvento && onSelectEvento(evt, prod || evt.producto)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectEvento && onSelectEvento(evt, prod || evt.producto);
                          }
                        }}
                        title={`Abrir ${stripEmojis(evt.nombreEvento || evt.nombre || "promoción")}`}
                        className="relative w-full max-w-[530px] aspect-[16/10] rounded-3xl overflow-hidden bg-[#fff5f4] dark:bg-[#140d0c] shadow-[0_24px_48px_-14px_rgba(140,20,30,0.38)] dark:shadow-[0_28px_64px_-12px_rgba(0,0,0,0.92)] ring-1 ring-black/5 dark:ring-white/10 cursor-pointer group"
                      >
                        <img
                          src={getOptimizedImageUrl(cardImage, 800)}
                          alt={evt.nombreEvento || "Plato Chazin Food"}
                          width="530"
                          height="331"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading={idx === 0 ? "eager" : "lazy"}
                          fetchpriority={idx === 0 ? "high" : "low"}
                          decoding="async"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = "/hero-burger.webp";
                          }}
                        />

                        {/* Sutil fusión oscura en los bordes para integrar la foto sobre la mesa del restaurante (Dark) */}
                        <div className="hidden dark:block absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_54%,rgba(14,9,10,0.62)_100%)] pointer-events-none" />

                        {savePct > 0 && (
                          <span className="absolute top-3.5 right-3.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#e02431] to-[#b81822] text-white text-xs font-extrabold shadow-lg shadow-[#c81d25]/45">
                            -{savePct}% OFF
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Indicadores de paginación centrados (Referencia Imagen 1 & 2) */}
          {totalSlides > 1 && (
            <div className="mt-4 flex items-center justify-center">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/92 dark:bg-transparent backdrop-blur-xs shadow-xs dark:shadow-none border border-white/80 dark:border-transparent">
                {combinedEventos.map((_, dotIdx) => (
                  <button
                    key={dotIdx}
                    type="button"
                    onClick={() => goToSlide(dotIdx)}
                    className="p-0.5 flex items-center justify-center cursor-pointer"
                    aria-label={`Diapositiva ${dotIdx + 1}`}
                  >
                    <span
                      className={`h-2 rounded-full transition-all duration-300 block ${
                        currentIndex === dotIdx
                          ? "w-6 bg-[#c81d25] dark:bg-[#e83844] shadow-[0_0_10px_rgba(232,56,68,0.65)]"
                          : "w-2 bg-gray-300 dark:bg-white/40 hover:bg-[#e5636b]"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Barra de Confianza Flotante / Glassmórfica (4 Pilares — Referencia Imagen 1 & 2) ── */}
        <div className="relative z-10 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pb-6 sm:pb-7">
          <div className="bg-white/96 dark:bg-[#211613]/68 backdrop-blur-md border border-[#f2e2e2] dark:border-white/15 rounded-2xl shadow-[0_12px_32px_-12px_rgba(28,20,20,0.14)] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.65)] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-gray-100 dark:divide-white/12">
            {[
              { Icon: Truck, title: "Envío rápido", sub: "En toda Medellín", iconColor: "text-[#c81d25] dark:text-[#ffb4b9]" },
              { Icon: Leaf, title: "Ingredientes frescos", sub: "Calidad garantizada", iconColor: "text-emerald-600 dark:text-emerald-300" },
              { Icon: Star, title: "Recetas de la casa", sub: "Sabor único", iconColor: "text-[#c81d25] dark:text-[#ffb4b9]" },
              { Icon: CreditCard, title: "Pago seguro", sub: "Compra sin preocupaciones", iconColor: "text-[#c81d25] dark:text-[#ffb4b9]" }
            ].map((item) => (
              <div key={item.title} className="flex items-center justify-center sm:justify-start lg:justify-center gap-3 px-4 py-3 sm:py-3.5">
                <div className="w-8 h-8 rounded-xl bg-[#fff5f5] dark:bg-white/[0.08] border border-[#f5d8d9] dark:border-white/12 flex items-center justify-center shrink-0">
                  <item.Icon className={`w-4 h-4 ${item.iconColor}`} />
                </div>
                <div className="min-w-0 text-left">
                  <p className="text-xs sm:text-[13px] font-bold text-[#1b1f2a] dark:text-white leading-tight truncate">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-gray-300/85 truncate mt-0.5">
                    {item.sub}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ═══ PROMOCIONES DESTACADAS — TARJETAS VISUALES 4-UP (Imagen 1 Dark: Texto sobre Foto · Imagen 2 Light: Foto + Base Blanca) ═══ */}
      {totalSlides > 1 && (
        <div
          id="promociones-destacadas"
          className="w-full bg-white dark:bg-[#0e090a] border-b border-[#f3e6e6] dark:border-white/[0.07] py-6 sm:py-7 transition-colors scroll-mt-20"
        >
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-4 sm:mb-5">
              <div className="flex items-center gap-2.5">
                {/* 3 destellos rojos editoriales (Referencia Imagen 1 & 2) */}
                <svg aria-hidden="true" viewBox="0 0 28 28" className="w-6 h-6 text-[#c81d25] dark:text-[#f03e47] shrink-0">
                  <path d="M10 4 L13 12" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                  <path d="M4 11 L11 16" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                  <path d="M4 21 L12 20" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                </svg>
                <h3 className="text-xl sm:text-2xl font-black tracking-tight text-[#1b1f2a] dark:text-white">
                  Promociones <span className="text-[#c81d25] dark:text-[#f03e47]">Destacadas</span>
                </h3>
              </div>

              {onVerTodasPromos && (
                <button
                  type="button"
                  onClick={onVerTodasPromos}
                  className="text-xs sm:text-sm font-bold text-[#c81d25] dark:text-[#ff767d] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Ver todas las promociones</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <div
              ref={pillsRef}
              onMouseDown={handlePillsMouseDown}
              onMouseMove={handlePillsMouseMove}
              onMouseUp={handlePillsMouseUp}
              onMouseLeave={handlePillsMouseLeave}
              className={`flex items-stretch gap-4 overflow-x-auto no-scrollbar touch-scroll-x py-1 px-0.5 select-none ${
                isPillsDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
              style={{ scrollBehavior: isPillsDragging ? "auto" : "smooth" }}
            >
              {combinedEventos.map((evt, idx) => {
                const isSelected = idx === currentIndex;
                const badgeConfig = getEventBadgeConfig(evt);
                const cleanName = badgeConfig?.fullLabel || stripEmojis(evt.nombreEvento || evt.nombre || "");
                const matchedProd = productos.find(
                  (p) => String(p.id || p.idProducto) === String(evt.idProducto)
                );
                const thumbImage = resolveEventCardImage(evt, matchedProd);
                const origP = evt.precioOriginal || (matchedProd ? Number(matchedProd.precio) : 0);
                const curP = evt.nuevoPrecio || (matchedProd ? Number(matchedProd.precio) : 0);
                const pctBadge = origP > curP
                  ? Math.round(((origP - curP) / origP) * 100)
                  : Math.round(Number(evt.descuento || 0));
                const subLabel = stripEmojis(matchedProd?.nombre || formatTipoEvento(evt.tipoEvento) || "Edición Especial");

                return (
                  <button
                    key={evt.idEvento || idx}
                    type="button"
                    onClick={() => {
                      if (pillsHasDragged.current) return;
                      if (isSelected) {
                        onSelectEvento?.(evt, matchedProd || evt.producto);
                      } else {
                        goToSlide(idx);
                      }
                    }}
                    className={`group relative shrink-0 w-[260px] sm:w-[290px] lg:w-[calc((100%-48px)/4)] min-w-[250px] dark:h-[172px] rounded-2xl overflow-hidden text-left transition-all duration-250 cursor-pointer border flex flex-col bg-white dark:bg-[#140d0e] ${
                      isSelected
                        ? "border-[#c81d25] dark:border-[#e83844] ring-2 ring-[#c81d25]/35 dark:ring-[#e83844]/45 shadow-[0_12px_28px_-10px_rgba(200,29,37,0.38)] -translate-y-0.5"
                        : "border-gray-200/85 dark:border-white/12 hover:border-[#e6a4a8] dark:hover:border-[#e83844]/55 shadow-[0_4px_14px_-6px_rgba(28,20,20,0.08)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.75)] hover:-translate-y-0.5"
                    }`}
                  >
                    {/* Imagen: top strip en Light (Imagen 2) · Full-bleed total en Dark (Imagen 1) */}
                    <div className="relative h-28 sm:h-32 dark:h-full w-full overflow-hidden bg-[#1a1314]">
                      <img
                        src={getOptimizedImageUrl(thumbImage, 460)}
                        alt={cleanName}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = "/hero-burger.webp";
                        }}
                      />
                      {/* En Modo Oscuro: degradado cinematográfico profundo para texto blanco sobre la foto (Referencia Imagen 1) */}
                      <div className="hidden dark:block absolute inset-0 bg-gradient-to-t from-[#0b0606]/95 via-[#0b0606]/45 to-black/15 pointer-events-none" />
                      {pctBadge > 0 && (
                        <span className="absolute top-2.5 right-2.5 z-20 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#e02431] to-[#b81822] text-white text-[11px] font-extrabold shadow-md">
                          -{pctBadge}%
                        </span>
                      )}
                    </div>

                    {/* Info: Base blanca limpia en Light (Imagen 2) · Overlay sobre foto en Dark (Imagen 1) */}
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-0.5 bg-white dark:bg-transparent dark:absolute dark:inset-x-0 dark:bottom-0 dark:z-10 dark:p-3.5">
                      <p className="text-[13.5px] font-extrabold text-[#1b1f2a] dark:text-white leading-snug line-clamp-1 group-hover:text-[#c81d25] dark:group-hover:text-[#ff8a92] transition-colors">
                        {cleanName}
                      </p>
                      <p className="text-[11.5px] text-slate-500 dark:text-gray-200/85 line-clamp-1">
                        {subLabel}
                      </p>
                      <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-gray-300/85 font-medium truncate">
                          <Calendar className="w-3 h-3 text-[#c81d25] dark:text-[#ff8a92] shrink-0" />
                          <span className="truncate">
                            {evt.customTag || "Oferta activa"}
                          </span>
                        </span>
                        {curP > 0 && (
                          <span className="font-extrabold text-[#c81d25] dark:text-white tabular-nums shrink-0">
                            ${Number(curP).toLocaleString("es-CO")}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

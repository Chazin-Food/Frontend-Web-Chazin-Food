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
  ChefHat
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

// Paleta institucional pastel unificada de Eventos Chazin Food: Cereza Pastel Fresca + Porcelana
const UNIFIED_EVENT_THEME = {
  bg: "from-white via-white to-[#fff7f7] dark:from-[#191c21] dark:via-[#191c21] dark:to-[#21191b]",
  glow: "rgba(229, 99, 107, 0.16)",
  border: "border-[#fbdce0] dark:border-gray-800",
  badgeBg: "bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/50",
  accent: "text-[#bf3742] dark:text-rose-300",
  btnGrad: "from-[#d2414c] to-[#bf3742] hover:from-[#bf3742] hover:to-[#a82f39] text-white shadow-sm",
  pillBg: "bg-[#faf8f8] dark:bg-gray-800 border-gray-200/80 dark:border-gray-700 text-gray-700 dark:text-gray-200",
  heroGradient: "from-[#fff7f7] via-white to-[#fff7f7]",
  heroSubtext: "text-gray-600 dark:text-gray-300"
};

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

export function EventosCarousel({ eventos = [], productos = [], ratingsMap = {}, onSelectEvento, onThemeChange }) {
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

  return (
    <section
      aria-label="Eventos y Ofertas Exclusivas Chazin Food"
      className="w-full py-6 sm:py-8 select-none bg-[#faf8f8] dark:bg-[#121417] border-b border-gray-200/70 dark:border-gray-800/80 transition-colors"
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* HEADER SUPERIOR CON CONTROLES DEDICADOS (SIN FLECHAS FLOTANTES SOBRE EL TEXTO) */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-10 h-10 rounded-xl bg-[#feeff0] dark:bg-rose-950/50 text-[#d2414c] dark:text-rose-300 flex items-center justify-center border border-[#fbdce0] dark:border-rose-800/40">
                <Flame className="w-5 h-5" />
              </div>
              <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border-2 border-white dark:border-gray-900"></span>
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-extrabold text-gray-900 dark:text-white tracking-tight">
                  Eventos & Promociones Especiales
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold tracking-wide uppercase bg-[#fff7f7] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/50">
                  En Vivo
                </span>
              </div>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                Promociones activas y platos recomendados preparados al instante.
              </p>
            </div>
          </div>

          {totalSlides > 1 && (
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 tabular-nums mr-1">
                {currentIndex + 1} / {totalSlides}
              </span>
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Slide anterior"
                className="w-9 h-9 rounded-xl bg-white dark:bg-gray-900 hover:bg-[#fff7f7] dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-[#fbdce0] text-gray-600 dark:text-gray-200 hover:text-[#bf3742] flex items-center justify-center transition cursor-pointer shadow-2xs"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Siguiente slide"
                className="w-9 h-9 rounded-xl bg-white dark:bg-gray-900 hover:bg-[#fff7f7] dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-[#fbdce0] text-gray-600 dark:text-gray-200 hover:text-[#bf3742] flex items-center justify-center transition cursor-pointer shadow-2xs"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* BARRA DE PROGRESO DISCRETA */}
        <div className="w-full flex items-center gap-1.5 mb-4">
          {combinedEventos.map((evt, idx) => {
            const isCurrent = idx === currentIndex;
            const isPast = idx < currentIndex;
            return (
              <button
                key={evt.idEvento || idx}
                type="button"
                onClick={() => goToSlide(idx)}
                aria-label={`Ver oferta ${idx + 1}`}
                className="flex-1 h-1.5 rounded-full overflow-hidden bg-gray-200/80 dark:bg-gray-800 transition-all cursor-pointer relative"
              >
                <div
                  className={`h-full transition-all ${
                    isCurrent
                      ? "bg-[#d2414c] w-full"
                      : isPast
                      ? "bg-[#f6b9c0] dark:bg-rose-900/70 w-full"
                      : "w-0"
                  }`}
                  style={{
                    transitionDuration: isCurrent ? `${slideDuration}ms` : "200ms",
                    transitionTimingFunction: "linear"
                  }}
                />
              </button>
            );
          })}
        </div>

        {/* CONTENEDOR PRINCIPAL EDITORIAL LIMPIO */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative"
        >
          <div className="relative overflow-hidden rounded-3xl border border-gray-200/85 dark:border-gray-800 shadow-[0_6px_24px_-12px_rgba(28,25,26,0.08)] bg-white dark:bg-[#191c21]">
            <div
              className="flex transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: `translateX(-${currentIndex * 100}%)` }}
            >
              {combinedEventos.map((evt, idx) => {
                const theme = THEMES[evt.theme] || THEMES.fire;
                const prod = productos.find(
                  (p) => String(p.id || p.idProducto) === String(evt.idProducto)
                );
                const origPrice = evt.precioOriginal || (prod ? Number(prod.precio) : 25000);
                const curPrice = evt.nuevoPrecio || (prod ? Number(prod.precio) : 20000);
                const saveAmount = Math.max(0, origPrice - curPrice);
                const savePct = origPrice > curPrice ? Math.round((saveAmount / origPrice) * 100) : Number(evt.descuento || 0);

                const isRealUrl = (url) => typeof url === "string" && (url.startsWith("http") || url.startsWith("/"));
                const cardImage =
                  (isRealUrl(evt?.imagen) ? evt.imagen : null) ||
                  (isRealUrl(prod?.imagen) ? prod.imagen : null) ||
                  (evt.icono === "fries"
                    ? "https://images.unsplash.com/photo-1576107232684-1279f3908594?w=800&auto=format&fit=crop&q=80"
                    : evt.icono === "hotdog"
                    ? "https://res.cloudinary.com/dckwtknmq/image/upload/f_auto,q_auto,w_800,c_limit/v1788993441/c9pne5jrmjv5po93xhhl.jpg"
                    : "/hero-burger.webp");

                return (
                  <div
                    key={evt.idEvento || idx}
                    className={`w-full shrink-0 relative bg-gradient-to-br ${theme.bg} text-gray-900 dark:text-white flex flex-col justify-between overflow-hidden`}
                  >
                    {/* Grid equilibrado 2 columnas */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                      {/* Columna Izquierda: Contenido limpio con máximo 2 etiquetas */}
                      <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-center gap-4 text-left">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#fff7f7] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/50">
                            {evt.TagIcon && <evt.TagIcon size={13} className="shrink-0" />}
                            <span>{evt.customTag || formatTipoEvento(evt.tipoEvento) || "Evento Activo"}</span>
                          </span>

                          {evt.fechaFin ? (() => {
                            const evtTimeLeft = calculateCountdown(evt.fechaFin, currentTick);
                            return (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#faf8f8] dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 tabular-nums">
                                <Clock className="w-3 h-3 text-[#d2414c] dark:text-rose-300" />
                                {evtTimeLeft.expirado
                                  ? "Finalizado"
                                  : `${String(evtTimeLeft.dias).padStart(2, "0")}d ${String(evtTimeLeft.horas).padStart(2, "0")}h ${String(evtTimeLeft.minutos).padStart(2, "0")}m`}
                              </span>
                            );
                          })() : null}

                          {evt.rating && Number(evt.rating) > 0 && evt.totalResenas > 0 && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#faf8f8] dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200/80 dark:border-gray-700">
                              <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                              <span>{Number(evt.rating).toFixed(1)} ({evt.totalResenas})</span>
                            </span>
                          )}
                        </div>

                        <div className="space-y-2">
                          <h3 className="text-2xl sm:text-3xl lg:text-[2rem] font-extrabold text-gray-900 dark:text-white tracking-tight leading-tight">
                            {stripEmojis(evt.nombreEvento || evt.nombre)}
                          </h3>
                          <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-w-xl line-clamp-2 sm:line-clamp-3">
                            {evt.descripcion && !/^(test|prueba|asdf)$/i.test(evt.descripcion.trim())
                              ? evt.descripcion
                              : "Disfruta de este plato seleccionado preparado con los ingredientes más frescos de la casa."}
                          </p>
                        </div>

                        {parseEventoInsumos(evt).length > 0 && (
                          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 max-w-full w-fit">
                            <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 truncate">
                              Incluye Topping Extra Gratis: {formatEventoToppingsText(evt)}
                            </span>
                          </div>
                        )}

                        {/* Precio y CTA en bloque claro */}
                        <div className="pt-1 flex flex-wrap items-center gap-4">
                          <div className="flex items-baseline gap-2.5 flex-wrap">
                            <div className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white flex items-baseline gap-1 tracking-tight tabular-nums">
                              <span className="text-[#d2414c] dark:text-rose-300">$</span>
                              <span>{Number(curPrice).toLocaleString("es-CO")}</span>
                              <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 ml-0.5">COP</span>
                            </div>
                            {origPrice > curPrice && (
                              <span className="text-sm font-medium text-gray-400 dark:text-gray-500 line-through tabular-nums">
                                ${Number(origPrice).toLocaleString("es-CO")}
                              </span>
                            )}
                            {saveAmount > 0 && (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50">
                                Ahorras ${Number(saveAmount).toLocaleString("es-CO")}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onSelectEvento && onSelectEvento(evt, prod || evt.producto)}
                            className="px-5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 bg-[#d2414c] hover:bg-[#bf3742] text-white shadow-xs transition-all hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                          >
                            <span>{evt.esProductoAleatorio ? "Pedir Ahora" : "Ver y Pedir Oferta"}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Columna Derecha: Fotografía protagonista amplia y limpia */}
                      <div className="lg:col-span-5 p-4 sm:p-6 lg:p-7 bg-[#fff7f7]/70 dark:bg-[#221a1c]/60 border-t lg:border-t-0 lg:border-l border-gray-100 dark:border-gray-800 flex items-center justify-center">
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
                          className="relative w-full max-w-[380px] aspect-[16/11] rounded-2xl overflow-hidden bg-white dark:bg-gray-900 border border-gray-200/70 dark:border-gray-700/70 shadow-md cursor-pointer group"
                        >
                          <img
                            src={getOptimizedImageUrl(cardImage, 640)}
                            alt={evt.nombreEvento || "Plato Chazin Food"}
                            width="380"
                            height="261"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            loading={idx === 0 ? "eager" : "lazy"}
                            fetchpriority={idx === 0 ? "high" : "low"}
                            decoding="async"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = "/hero-burger.webp";
                            }}
                          />

                          {savePct > 0 && (
                            <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#d2414c] text-white text-xs font-bold shadow-sm">
                              -{savePct}% OFF
                            </span>
                          )}

                          <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-white/92 dark:bg-gray-900/90 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-gray-200/70 dark:border-gray-700/70 flex items-center justify-between text-xs">
                            <span className="text-[11px] font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                              <ChefHat className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" />
                              Receta Chazin · {evt.tiempoPrep || "10-15 min"}
                            </span>
                            <span className="text-[10.5px] text-gray-500 dark:text-gray-400">{evt.calorias || "~650 kcal"}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Footer sutil del carrusel */}
                    <div className="px-6 sm:px-8 lg:px-10 py-3 flex items-center justify-between gap-4 border-t border-gray-100 dark:border-gray-800 bg-[#faf8f8]/70 dark:bg-gray-900/60">
                      <button
                        type="button"
                        onClick={() => onSelectEvento && onSelectEvento(evt, prod || evt.producto)}
                        className="text-xs font-semibold text-[#bf3742] dark:text-rose-300 hover:underline transition inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Personalizar y agregar al carrito</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex items-center justify-center gap-1">
                        {combinedEventos.map((_, dotIdx) => (
                          <button
                            key={dotIdx}
                            type="button"
                            onClick={() => goToSlide(dotIdx)}
                            className="p-1.5 flex items-center justify-center cursor-pointer"
                            aria-label={`Diapositiva ${dotIdx + 1}`}
                          >
                            <span
                              className={`h-1.5 rounded-full transition-all duration-300 block ${
                                currentIndex === dotIdx
                                  ? "w-6 bg-[#d2414c]"
                                  : "w-1.5 bg-gray-300 dark:bg-gray-700 hover:bg-[#e5636b]"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* DOCK INFERIOR: SELECTOR DE PÍLDORAS */}
        {totalSlides > 1 && (
          <div
            ref={pillsRef}
            onMouseDown={handlePillsMouseDown}
            onMouseMove={handlePillsMouseMove}
            onMouseUp={handlePillsMouseUp}
            onMouseLeave={handlePillsMouseLeave}
            className={`mt-3.5 flex items-center gap-2 overflow-x-auto no-scrollbar touch-scroll-x py-1 select-none ${
              isPillsDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
            style={{ scrollBehavior: isPillsDragging ? "auto" : "smooth" }}
          >
            {combinedEventos.map((evt, idx) => {
              const isSelected = idx === currentIndex;
              const badgeConfig = getEventBadgeConfig(evt);
              const BadgeIcon = badgeConfig?.Icon;
              const cleanName = badgeConfig?.fullLabel || stripEmojis(evt.nombreEvento || evt.nombre || "");

              return (
                <button
                  key={evt.idEvento || idx}
                  type="button"
                  onClick={() => {
                    if (pillsHasDragged.current) return;
                    if (isSelected) {
                      const matchedProd = productos.find(
                        (p) => String(p.id || p.idProducto) === String(evt.idProducto)
                      );
                      onSelectEvento?.(evt, matchedProd || evt.producto);
                    } else {
                      goToSlide(idx);
                    }
                  }}
                  className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-200 cursor-pointer border ${
                    isSelected
                      ? "bg-[#d2414c] text-white border-[#d2414c] shadow-2xs"
                      : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200/80 dark:border-gray-800 hover:border-[#fbdce0] hover:bg-[#fff7f7] dark:hover:bg-gray-800"
                  }`}
                >
                  {BadgeIcon ? (
                    <BadgeIcon size={14} stroke={2} className={isSelected ? "text-rose-100" : "text-[#d2414c] dark:text-rose-300"} />
                  ) : (
                    <FoodIcon name={evt.icono || "burger"} size={14} />
                  )}
                  <span className="truncate max-w-[160px] sm:max-w-[200px] whitespace-nowrap">{cleanName}</span>
                  {Number(evt.descuento) > 0 && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-[#fff7f7] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/50"
                      }`}
                    >
                      -{evt.descuento}%
                    </span>
                  )}
                </button>
              );
            })}
            <div className="w-2 shrink-0 pointer-events-none" />
          </div>
        )}
      </div>
    </section>
  );
}

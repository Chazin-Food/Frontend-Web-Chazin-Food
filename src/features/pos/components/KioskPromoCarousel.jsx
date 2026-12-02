import React, { useState, useEffect, useMemo } from "react";
import { Sparkles, ChevronRight, ChevronLeft, Tag } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { stripEmojis } from "@/shared/utils/foodEmojiUtils";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { isEventActiveInColombia } from "@/shared/utils/dateUtils";
import { isDrinkProduct, resolveDrinkImage } from "@/shared/components/ui/FastFoodProductModal";

export default function KioskPromoCarousel({ productos = [], onSelectProduct }) {
  const promoItems = useMemo(() => {
    const nowMs = Date.now();
    return (productos || []).filter((p) => {
      const evts = Array.isArray(p.eventos) ? p.eventos : [];
      return evts.some((e) => isEventActiveInColombia(e, nowMs));
    });
  }, [productos]);

  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (promoItems.length === 0) return;
    if (currentIndex >= promoItems.length) setCurrentIndex(0);
  }, [promoItems.length, currentIndex]);

  useEffect(() => {
    if (promoItems.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % promoItems.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [promoItems.length]);

  if (promoItems.length === 0) return null;

  const safeIdx = currentIndex % promoItems.length;
  const currentItem = promoItems[safeIdx] || promoItems[0];
  const activeEvent = Array.isArray(currentItem?.eventos) ? currentItem.eventos[0] : null;
  const eventTitle = stripEmojis(activeEvent?.nombre || activeEvent?.nombreEvento || "Oferta Destacada");

  const originalPrice = Number(currentItem?.precio || 0);
  let promoPrice = originalPrice;
  let discountPercent = 0;

  if (activeEvent) {
    if (activeEvent.nuevoPrecio && Number(activeEvent.nuevoPrecio) > 0) {
      promoPrice = Number(activeEvent.nuevoPrecio);
      if (originalPrice > promoPrice) {
        discountPercent = Math.round(((originalPrice - promoPrice) / originalPrice) * 100);
      }
    } else {
      const desc = Number(
        activeEvent.descuento ??
          activeEvent.descuentoPorcentaje ??
          activeEvent.porcentajeDescuento ??
          0
      );
      if (desc > 0) {
        discountPercent = Math.round(desc);
        promoPrice = Math.round(originalPrice * (1 - desc / 100));
      }
    }
  }

  // Evitar pill redundante de "15% OFF" si el nombre del evento ya incluye el porcentaje
  const eventTitleHasPct = /\d+\s*%\s*off/i.test(eventTitle);
  const showSeparateDiscountPill = discountPercent > 0 && !eventTitleHasPct;

  const formatPrice = (val) => `${Number(val || 0).toLocaleString("es-CO")}`;
  const cleanProdName = sanitizeBrandProductName(stripEmojis(currentItem?.nombre));
  const isDrink = isDrinkProduct(currentItem);

  const handleSelectBanner = () => {
    onSelectProduct({
      ...currentItem,
      nombre: cleanProdName,
      precio: promoPrice,
      precioOriginal: originalPrice,
      precioPromo: promoPrice,
      descuentoPorcentaje: discountPercent,
      activeEvent: activeEvent || null
    });
  };

  const itemImage = currentItem
    ? isDrink
      ? resolveDrinkImage(currentItem)
      : currentItem.imagen || currentItem.imagenUrl || currentItem.foto || ""
    : "";

  const goPrev = (e) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev - 1 + promoItems.length) % promoItems.length);
  };

  const goNext = (e) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % promoItems.length);
  };

  return (
    <div className="w-full mb-3.5 select-none">
      <div
        onClick={handleSelectBanner}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleSelectBanner();
          }
        }}
        aria-label={`${eventTitle}: ${cleanProdName}. Pedir por ${formatPrice(promoPrice)} COP`}
        className="relative w-full rounded-2xl overflow-hidden bg-gradient-to-r from-[#fff5f5] via-[#fdecec] to-[#fae2e2] dark:from-[#191d24] dark:via-[#221b20] dark:to-[#191c22] shadow-xs text-gray-900 dark:text-white cursor-pointer border border-[#f5d4d4] dark:border-red-900/40 group active:scale-[0.995] transition-all hover:shadow-md px-4 sm:px-5 py-3.5 sm:py-4"
      >
        {/* Brillo ambiental pastel sutil */}
        <div className="absolute top-0 right-1/4 w-48 h-48 bg-white/60 dark:bg-red-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-10 w-40 h-40 bg-[#efb1b3]/25 dark:bg-[#c95454]/10 rounded-full blur-xl pointer-events-none" />

        {/* Fila principal: contenido izquierdo flexible + imagen derecha (sin altura fija que corte texto) */}
        <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentItem?.id || currentItem?.idProducto || safeIdx}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.25 }}
              className="flex-1 min-w-0 flex flex-col gap-2"
            >
              {/* Etiqueta de evento (una sola fila limpia) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 bg-white/95 dark:bg-red-950/60 text-[#ad4242] dark:text-red-200 border border-[#f5d4d4] dark:border-red-800/50 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider shadow-2xs max-w-full">
                  <Tag className="w-3 h-3 text-[#c95454] stroke-[2.25] shrink-0" />
                  <span className="truncate">Evento · {eventTitle}</span>
                </span>
                {showSeparateDiscountPill && (
                  <span className="inline-flex items-center gap-1 bg-[#c95454] text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 shadow-2xs">
                    -{discountPercent}% OFF
                  </span>
                )}
              </div>

              {/* Título y descripción */}
              <div className="min-w-0">
                <h2 className="text-base sm:text-xl font-extrabold text-gray-900 dark:text-white leading-snug line-clamp-1">
                  {cleanProdName}
                </h2>
                <p className="text-xs text-gray-600 dark:text-gray-300 font-normal line-clamp-1 mt-0.5">
                  {stripEmojis(currentItem?.descripcion) ||
                    "Delicioso sabor recién preparado a la orden."}
                </p>
              </div>

              {/* Precio y CTA bien visibles sin recortes */}
              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-lg sm:text-2xl font-black text-[#ad4242] dark:text-red-300 tabular-nums leading-none">
                    ${formatPrice(promoPrice)}
                  </span>
                  {discountPercent > 0 && (
                    <span className="text-xs sm:text-sm font-semibold text-gray-400 dark:text-gray-500 line-through tabular-nums">
                      ${formatPrice(originalPrice)}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 bg-[#c95454] hover:bg-[#ad4242] text-white px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-all group-hover:scale-[1.02]">
                  <span>Agregar promo</span>
                  <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </span>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Imagen a la derecha en marco blanco limpio */}
          <div className="relative z-10 w-20 h-20 sm:w-28 sm:h-28 shrink-0 rounded-2xl bg-white dark:bg-gray-900 p-1.5 border border-white dark:border-gray-700 shadow-md overflow-hidden flex items-center justify-center">
            {itemImage ? (
              <motion.img
                key={`img-${currentItem?.id || safeIdx}`}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.3 }}
                src={itemImage}
                alt={cleanProdName}
                width="112"
                height="112"
                loading="lazy"
                decoding="async"
                className={`w-full h-full rounded-xl ${isDrink ? "object-contain p-1" : "object-cover"}`}
              />
            ) : (
              <Sparkles className="w-9 h-9 text-[#c95454]" />
            )}
          </div>
        </div>

        {/* Barra inferior dedicada para controles e indicadores del carrusel */}
        {promoItems.length > 1 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-20 mt-3 pt-2 border-t border-[#f5d4d4]/70 dark:border-white/10 flex items-center justify-between gap-2"
          >
            <span className="text-[10.5px] font-bold text-gray-500 dark:text-gray-400 tabular-nums">
              Promo {safeIdx + 1} de {promoItems.length}
            </span>

            <div className="flex items-center gap-1">
              {promoItems.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentIndex(i);
                  }}
                  aria-label={`Ver promoción ${i + 1} de ${promoItems.length}`}
                  className="p-1 flex items-center justify-center cursor-pointer"
                >
                  <span
                    className={`h-1.5 rounded-full transition-all block ${
                      i === safeIdx ? "w-6 bg-white" : "w-1.5 bg-white/40 hover:bg-white/75"
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Promoción anterior"
                className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Siguiente promoción"
                className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

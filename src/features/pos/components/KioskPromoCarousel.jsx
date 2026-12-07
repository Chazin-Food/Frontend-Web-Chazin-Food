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
  const isBannerSoldOut = Boolean(
    currentItem?.agotado === true ||
    currentItem?.estado === 0 ||
    currentItem?.estado === "Inactivo" ||
    (currentItem?.stock !== undefined && currentItem?.stock !== null && Number(currentItem.stock) <= 0)
  );

  const handleSelectBanner = () => {
    if (isBannerSoldOut) return;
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
    <div className="w-full mb-4 select-none">
      <div
        onClick={handleSelectBanner}
        role="button"
        tabIndex={isBannerSoldOut ? -1 : 0}
        aria-disabled={isBannerSoldOut}
        onKeyDown={(e) => {
          if (isBannerSoldOut) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleSelectBanner();
          }
        }}
        aria-label={isBannerSoldOut ? `${cleanProdName} — Agotado` : `${eventTitle}: ${cleanProdName}. Pedir por ${formatPrice(promoPrice)} COP`}
        className={`relative w-full rounded-2xl overflow-hidden bg-white dark:bg-gray-900 border border-[#fbdce0] dark:border-rose-900/40 border-l-4 shadow-[0_1px_3px_rgba(28,25,26,0.04)] group transition-all px-3.5 sm:px-4 py-3 ${
          isBannerSoldOut
            ? "border-l-gray-400 opacity-75 cursor-not-allowed"
            : "border-l-[#e5636b] hover:shadow-md hover:border-[#f6b9c0] dark:hover:border-rose-800/60 cursor-pointer"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Izquierda: miniatura + texto compacto */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentItem?.id || currentItem?.idProducto || safeIdx}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.22 }}
              className="flex items-center gap-3.5 min-w-0 flex-1"
            >
              <div className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-xl bg-[#faf8f8] dark:bg-gray-800 border border-gray-100 dark:border-gray-700 overflow-hidden flex items-center justify-center">
                {itemImage ? (
                  <img
                    src={itemImage}
                    alt={cleanProdName}
                    width="64"
                    height="64"
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full ${isDrink ? "object-contain p-1.5" : "object-cover"}`}
                  />
                ) : (
                  <Sparkles className="w-6 h-6 text-[#e5636b]" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                  <span className="inline-flex items-center gap-1 bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/50 px-2 py-0.5 rounded-full text-[10.5px] font-semibold tracking-wide max-w-full">
                    <Tag className="w-3 h-3 text-[#d2414c] shrink-0" />
                    <span className="truncate">{eventTitle}</span>
                  </span>
                  {showSeparateDiscountPill && (
                    <span className="inline-flex items-center bg-[#feeff0] dark:bg-rose-900/50 text-[#bf3742] dark:text-rose-200 px-2 py-0.5 rounded-full text-[10.5px] font-bold shrink-0">
                      -{discountPercent}%
                    </span>
                  )}
                  {isBannerSoldOut && (
                    <span className="inline-flex items-center bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0">
                      Agotado
                    </span>
                  )}
                </div>

                <h2 className="text-sm sm:text-[15px] font-bold text-gray-900 dark:text-white leading-snug truncate">
                  {cleanProdName}
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                  {stripEmojis(currentItem?.descripcion) ||
                    "Preparado al momento con ingredientes frescos."}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Derecha: precio + CTA + controles discretos */}
          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100 dark:border-gray-800">
            <div className="flex items-baseline gap-1.5">
              <span className="text-base sm:text-lg font-extrabold text-[#bf3742] dark:text-rose-300 tabular-nums leading-none">
                ${formatPrice(promoPrice)}
              </span>
              {discountPercent > 0 && originalPrice > promoPrice && (
                <span className="text-xs font-medium text-gray-400 dark:text-gray-500 line-through tabular-nums">
                  ${formatPrice(originalPrice)}
                </span>
              )}
            </div>

            <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold shadow-2xs transition-colors ${
              isBannerSoldOut
                ? "bg-gray-400 dark:bg-gray-700 text-white/90"
                : "bg-[#d2414c] hover:bg-[#bf3742] text-white"
            }`}>
              <span>{isBannerSoldOut ? "Agotado" : "Agregar"}</span>
              {!isBannerSoldOut && <ChevronRight className="w-3.5 h-3.5" />}
            </span>

            {promoItems.length > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1 pl-2 border-l border-gray-200/80 dark:border-gray-700"
              >
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Promoción anterior"
                  className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-[#feeff0] text-gray-600 hover:text-[#bf3742] dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-rose-950/60 flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 tabular-nums px-1">
                  {safeIdx + 1}/{promoItems.length}
                </span>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Siguiente promoción"
                  className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-[#feeff0] text-gray-600 hover:text-[#bf3742] dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-rose-950/60 flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

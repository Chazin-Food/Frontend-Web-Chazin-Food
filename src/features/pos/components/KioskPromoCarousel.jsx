import React, { useState, useEffect, useMemo } from "react";
import { Sparkles, ChevronRight, Tag } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { stripEmojis } from "@/shared/utils/foodEmojiUtils";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import { isEventActiveInColombia } from "@/shared/utils/dateUtils";
import { isDrinkProduct, resolveDrinkImage } from "@/shared/components/ui/FastFoodProductModal";

export default function KioskPromoCarousel({ productos = [], onSelectProduct }) {
  // Find products that have active events or 2x1 promotions or special discounts
  const promoItems = useMemo(() => {
    const nowMs = Date.now();
    const withEvents = (productos || []).filter((p) => {
      const evts = Array.isArray(p.eventos) ? p.eventos : [];
      return evts.some((e) => isEventActiveInColombia(e, nowMs));
    });

    if (withEvents.length > 0) return withEvents;
    // Si no hay eventos activos vigentes, no mostrar carrusel promocional ficticio
    return [];
  }, [productos]);

  const [currentIndex, setCurrentIndex] = useState(0);

  // Autoplay timer: advance every 4.5 seconds
  useEffect(() => {
    if (promoItems.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % promoItems.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [promoItems.length]);

  // Si no hay promociones activas, retornar null (después de registrar todos los hooks)
  if (promoItems.length === 0) return null;

  const currentItem = promoItems[currentIndex] || promoItems[0];
  const activeEvent = Array.isArray(currentItem?.eventos) ? currentItem.eventos[0] : null;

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

  const formatPrice = (val) => `${Number(val || 0).toLocaleString("es-CO")}`;

  const handleSelectBanner = () => {
    onSelectProduct({
      ...currentItem,
      precio: promoPrice,
      precioOriginal: originalPrice,
      precioPromo: promoPrice,
      descuentoPorcentaje: discountPercent,
      activeEvent: activeEvent || null
    });
  };

  const itemImage = currentItem
    ? (isDrinkProduct(currentItem)
        ? resolveDrinkImage(currentItem)
        : currentItem.imagen || currentItem.imagenUrl || currentItem.foto || "")
    : "";

  return (
    <div className="w-full mb-4 select-none">
      <div
        onClick={handleSelectBanner}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            handleSelectBanner();
          }
        }}
        aria-label={`${stripEmojis(activeEvent?.nombre || activeEvent?.nombreEvento || "Promoción destacada")}: ${sanitizeBrandProductName(stripEmojis(currentItem?.nombre))}. Pedir por ${formatPrice(promoPrice)} COP`}
        className="relative w-full min-h-[126px] sm:h-36 rounded-2xl overflow-hidden bg-gradient-to-r from-[#0F172A] via-[#881337] to-[#9F1239] shadow-md text-white flex items-center justify-between gap-2.5 sm:gap-4 p-3.5 sm:p-4 pb-6 sm:pb-4 cursor-pointer border border-[#9F1239]/50 group active:scale-[0.99] transition-transform"
      >
        {/* Ambient background particles/glow */}
        <div className="absolute top-0 right-1/4 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-10 w-40 h-40 bg-[#D9383A]/25 rounded-full blur-xl pointer-events-none" />

        <AnimatePresence mode="wait">
          <motion.div
            key={currentItem?.id || currentItem?.idProducto || currentIndex}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.35 }}
            className="relative z-10 flex-1 min-w-0 flex flex-col justify-between h-full pr-1 sm:pr-4 max-w-lg gap-1.5"
          >
            {/* Promo Tag */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1.5 bg-white text-[#881337] px-3 py-1 rounded-full text-xs sm:text-sm font-black uppercase tracking-wider shadow-sm">
                <Tag className="w-3.5 h-3.5 text-[#881337] stroke-[2.5]" />
                Evento · {stripEmojis(activeEvent?.nombre || activeEvent?.nombreEvento || "Oferta Destacada")}
              </span>
              {discountPercent > 0 && (
                <span className="inline-flex items-center gap-1 bg-black/40 text-rose-100 border border-rose-300/35 px-2.5 py-0.5 rounded-full text-xs font-black backdrop-blur-xs shadow-xs">
                  <Tag className="w-3.5 h-3.5 text-rose-200" />
                  {discountPercent}% OFF
                </span>
              )}
            </div>

            {/* Product Name */}
            <div>
              <h2 className="text-base sm:text-xl font-black text-white leading-tight line-clamp-1 drop-shadow-sm">
                {sanitizeBrandProductName(stripEmojis(currentItem?.nombre))}
              </h2>
              <p className="text-xs text-rose-100/90 font-medium line-clamp-1 mt-0.5 drop-shadow-xs">
                {stripEmojis(currentItem?.descripcion) || "Delicioso sabor recién preparado a la orden."}
              </p>
            </div>

            {/* Price & CTA */}
            <div className="flex items-center gap-3">
              <div className="flex items-baseline gap-2">
                <span className="text-lg sm:text-2xl font-black text-white drop-shadow-xs tabular-nums">
                  ${formatPrice(promoPrice)}
                </span>
                {discountPercent > 0 && (
                  <span className="text-xs sm:text-sm font-bold text-rose-200/75 line-through tabular-nums">
                    ${formatPrice(originalPrice)}
                  </span>
                )}
              </div>
              <span className="hidden sm:inline-flex items-center gap-1 bg-[#D9383A] hover:bg-[#B91C1C] text-white px-3.5 py-1.5 rounded-xl text-xs font-extrabold shadow-sm transition-all group-hover:scale-105 border border-white/15">
                <span>Agregar promo</span>
                <ChevronRight className="w-3.5 h-3.5 stroke-[3]" />
              </span>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Product Image Right Side */}
        <div className="relative z-10 w-20 h-20 sm:w-28 sm:h-28 shrink-0 rounded-xl bg-black/30 p-1 backdrop-blur-xs border border-rose-300/30 shadow-lg overflow-hidden flex items-center justify-center">
          {itemImage ? (
            <motion.img
              key={`img-${currentItem?.id || currentIndex}`}
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.4 }}
              src={itemImage}
              alt={stripEmojis(currentItem?.nombre)}
              width="144"
              height="144"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover rounded-xl"
            />
          ) : (
            <Sparkles className="w-12 h-12 text-rose-200" />
          )}
        </div>

        {/* Dots Indicators at bottom */}
        {promoItems.length > 1 && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-20">
            {promoItems.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex(i);
                }}
                aria-label={`Ver promoción ${i + 1} de ${promoItems.length}`}
                className="min-w-[28px] min-h-[28px] p-1 flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`h-2 rounded-full transition-all block ${
                    i === currentIndex ? "w-7 bg-white shadow-sm" : "w-2 bg-white/40 hover:bg-white/70"
                  }`}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

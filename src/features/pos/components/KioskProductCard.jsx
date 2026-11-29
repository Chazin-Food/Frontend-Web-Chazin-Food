import React from "react";
import { Sparkles, Plus, Ban, Layers } from "lucide-react";
import { stripEmojis } from "@/shared/utils/foodEmojiUtils";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { getProductVariantSummary } from "@/shared/utils/productVariantUtils";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import { EventoTag } from "@/shared/components/ui/FoodIcon";
import { EVENT_UI_THEME } from "@/shared/utils/eventoUtils";
import { isDrinkProduct, resolveDrinkImage } from "@/shared/components/ui/FastFoodProductModal";

export default function KioskProductCard({ producto, inCartQty = 0, onSelect }) {
  if (!producto) return null;

  const cleanName = sanitizeBrandProductName(stripEmojis(producto.nombre));
  const prodStock = Number(producto.stock !== undefined ? producto.stock : 0);
  const isAgotado = Boolean(
    producto.agotado || prodStock <= 0 || producto.estado === "Inactivo" || producto.estado === 0
  );
  const variantSummary = getProductVariantSummary(producto);
  const isDrink = isDrinkProduct(producto);

  const now = new Date();
  const eventos = Array.isArray(producto.eventos) ? producto.eventos : [];
  const activeEvent = eventos.find((e) => {
    if (e.estado !== 1 && e.estado !== "Activo" && e.estado !== undefined) return false;
    if (e.fechaFin && now > new Date(`${e.fechaFin}T23:59:59`)) return false;
    if (e.fechaInicio && now < new Date(`${e.fechaInicio}T00:00:00`)) return false;
    return true;
  });

  const is2x1Promo = Boolean(
    activeEvent?.tipo === "2X1" ||
      activeEvent?.tipoEvento === "2X1" ||
      activeEvent?.nombre?.toLowerCase().includes("2x1") ||
      activeEvent?.nombreEvento?.toLowerCase().includes("2x1") ||
      producto.is2x1Promo ||
      producto.nombre?.toLowerCase().includes("2x1")
  );

  const originalPrice = Number(producto.precio || 0);
  let finalPrice = originalPrice;
  let discountPercent = 0;

  if (activeEvent) {
    if (activeEvent.nuevoPrecio && Number(activeEvent.nuevoPrecio) > 0) {
      finalPrice = Number(activeEvent.nuevoPrecio);
      if (originalPrice > finalPrice) {
        discountPercent = Math.round(((originalPrice - finalPrice) / originalPrice) * 100);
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
        finalPrice = Math.round(originalPrice * (1 - desc / 100));
      }
    }
  }

  const formatPrice = (val) => `${Number(val || 0).toLocaleString("es-CO")}`;

  const displayImage = isDrink
    ? resolveDrinkImage(producto)
    : producto.imagen
      ? getOptimizedImageUrl(producto.imagen, 400)
      : "";

  const handleCardClick = () => {
    onSelect({
      ...producto,
      nombre: cleanName,
      precio: finalPrice,
      precioOriginal: originalPrice,
      precioPromo: finalPrice,
      descuentoPorcentaje: discountPercent,
      activeEvent: activeEvent || null
    });
  };

  const hasEventHighlight = Boolean(activeEvent || is2x1Promo || discountPercent > 0);

  return (
    <article
      onClick={handleCardClick}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCardClick();
        }
      }}
      className={`group relative flex flex-col justify-between rounded-2xl p-2.5 sm:p-3 transition-all cursor-pointer select-none overflow-hidden min-h-[214px] sm:min-h-[248px] bg-white dark:bg-gray-900 border shadow-2xs hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99] ${
        inCartQty > 0 && !isAgotado
          ? "border-slate-900 dark:border-red-500/80 ring-1 ring-slate-900/10 dark:ring-red-500/20"
          : hasEventHighlight && !isAgotado
            ? EVENT_UI_THEME.cardFrame
            : "border-slate-200/85 dark:border-gray-800 hover:border-slate-400 dark:hover:border-gray-600"
      }`}
    >
      {hasEventHighlight && !isAgotado && (
        <div className={`absolute top-0 inset-x-0 h-1 ${EVENT_UI_THEME.topAccentStripe}`} />
      )}

      {/* Etiqueta de Evento */}
      {hasEventHighlight && (
        <EventoTag size="xs" className="absolute top-3.5 left-3.5 z-10" />
      )}

      {/* Indicador de unidades ya agregadas al pedido actual */}
      {inCartQty > 0 && !isAgotado && (
        <span
          className="absolute top-3.5 right-3.5 z-10 inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-slate-900 dark:bg-[#D9383A] text-white text-[10.5px] font-black shadow-sm tabular-nums"
          title={`${inCartQty} en el pedido actual`}
        >
          {inCartQty} en pedido
        </span>
      )}

      {/* Imagen del producto */}
      <div className="relative w-full h-28 sm:h-32 rounded-xl bg-slate-50 dark:bg-gray-800/80 overflow-hidden flex items-center justify-center border border-slate-100 dark:border-gray-700/60">
        {displayImage ? (
          <img
            src={displayImage}
            alt={cleanName}
            width="200"
            height="150"
            loading="lazy"
            decoding="async"
            className={`w-full h-full transition-transform duration-300 group-hover:scale-105 ${
              isDrink ? "object-contain p-2" : "object-cover"
            }`}
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-300">
            <Sparkles className="w-7 h-7 text-amber-400/60" />
            <span className="text-[10px] font-bold text-slate-400 mt-1">Chazin Food</span>
          </div>
        )}
        {isAgotado && (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-2">
            <span className="px-2.5 py-1 rounded-xl bg-red-600 text-white font-black text-[10px] sm:text-xs uppercase tracking-wider flex items-center gap-1 shadow-md">
              <Ban className="w-3 h-3" />
              <span>Agotado</span>
            </span>
          </div>
        )}
      </div>

      {/* Información y precio */}
      <div className="mt-2 flex-1 flex flex-col justify-between gap-1.5">
        <div>
          <h3 className="text-[13px] sm:text-sm font-extrabold text-slate-900 dark:text-gray-100 leading-snug line-clamp-2 group-hover:text-[#D9383A] dark:group-hover:text-red-400 transition-colors">
            {cleanName}
          </h3>
          <div className="mt-1 flex items-center flex-wrap gap-1">
            {!isAgotado && prodStock > 0 && (
              <span className="text-[10px] font-semibold text-slate-500 dark:text-gray-400 bg-slate-100 dark:bg-gray-800 px-1.5 py-0.5 rounded-md tabular-nums">
                {prodStock} disp.
              </span>
            )}
            {variantSummary.hasVariants && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border border-slate-200/80 dark:border-gray-700 max-w-full"
                title={`Opciones: ${variantSummary.names.join(", ")}`}
              >
                <Layers className="w-2.5 h-2.5 shrink-0 text-slate-500" />
                <span className="truncate">
                  {variantSummary.count} {variantSummary.count === 1 ? "opción" : "opciones"}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-gray-800 flex items-end justify-between gap-1.5">
          <div className="flex flex-col justify-end min-w-0 flex-1">
            {discountPercent > 0 && (
              <span className="text-[10px] font-semibold text-slate-400 dark:text-gray-500 line-through leading-none mb-0.5 truncate tabular-nums">
                ${formatPrice(originalPrice)}
              </span>
            )}
            <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight truncate tabular-nums">
              ${formatPrice(finalPrice)}
            </span>
          </div>

          <div
            aria-label={
              isAgotado
                ? `Producto agotado: ${cleanName}`
                : `Agregar ${cleanName} por ${formatPrice(finalPrice)} COP`
            }
            role="button"
            tabIndex={0}
            className={`shrink-0 flex items-center justify-center gap-1 text-white text-[11px] font-extrabold px-2.5 py-1.5 rounded-xl shadow-2xs transition-all whitespace-nowrap ${
              isAgotado
                ? "bg-slate-400 dark:bg-gray-700 cursor-not-allowed opacity-90"
                : "bg-[#D9383A] hover:bg-[#B91C1C] active:scale-95 cursor-pointer"
            }`}
          >
            {isAgotado ? (
              <>
                <Ban className="w-3 h-3 shrink-0" />
                <span>Agotado</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 stroke-[2.75] shrink-0" />
                <span>Agregar</span>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

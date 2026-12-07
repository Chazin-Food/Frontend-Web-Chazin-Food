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
  const isVencido = Boolean(
    producto.vencido || producto.tieneInsumoVencido || producto.motivoAgotado === "INSUMO_VENCIDO"
  );
  const isAgotado = Boolean(
    isVencido || producto.agotado || prodStock <= 0 || producto.estado === "Inactivo" || producto.estado === 0
  );
  const unavailableLabel = isVencido ? "Vencido" : "Agotado";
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
    if (isAgotado) {
      onSelect({
        ...producto,
        nombre: cleanName,
        vencido: isVencido,
        agotado: true
      });
      return;
    }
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
      className={`group relative flex flex-col justify-between rounded-2xl transition-all select-none overflow-hidden bg-white dark:bg-gray-900 border shadow-[0_1px_2px_rgba(28,25,26,0.04)] ${
        isAgotado
          ? "opacity-65 border-gray-200/80 dark:border-gray-800 cursor-not-allowed"
          : inCartQty > 0
            ? "cursor-pointer hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99] border-[#e5636b] ring-1 ring-[#feeff0] dark:border-rose-500/80 dark:ring-rose-500/20"
            : "cursor-pointer hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99] border-gray-200/80 dark:border-gray-800 hover:border-[#f6b9c0] dark:hover:border-gray-700"
      }`}
    >
      {/* Imagen full-bleed limpia */}
      <div
        className={`relative w-full aspect-[16/10] overflow-hidden flex items-center justify-center ${
          isDrink
            ? "bg-gradient-to-b from-[#faf8f8] to-white dark:from-gray-800/80 dark:to-gray-900"
            : "bg-[#faf8f8] dark:bg-gray-800/80"
        }`}
      >
        {displayImage ? (
          <img
            src={displayImage}
            alt={cleanName}
            width="260"
            height="162"
            loading="lazy"
            decoding="async"
            className={`w-full h-full transition-transform duration-300 group-hover:scale-105 ${
              isDrink ? "object-contain p-3" : "object-cover"
            }`}
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-gray-300">
            <Sparkles className="w-7 h-7 text-[#f6b9c0]" />
            <span className="text-[10px] font-semibold text-gray-400 mt-1">Chazin Food</span>
          </div>
        )}

        {/* Etiqueta discreta de promoción */}
        {hasEventHighlight && !isAgotado && (
          <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center px-2 py-0.5 rounded-full bg-white/95 dark:bg-gray-900/90 text-[#bf3742] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-800/50 text-[10px] font-bold tracking-wide shadow-xs backdrop-blur-xs">
            {discountPercent > 0 ? `-${discountPercent}%` : is2x1Promo ? "2x1" : "Evento"}
          </span>
        )}

        {/* Indicador de unidades ya agregadas al pedido actual */}
        {inCartQty > 0 && !isAgotado && (
          <span
            className="absolute top-2.5 right-2.5 z-10 inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-[#d2414c] text-white text-[10.5px] font-bold shadow-xs tabular-nums"
            title={`${inCartQty} en el pedido actual`}
          >
            {inCartQty} en pedido
          </span>
        )}

        {isAgotado && (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-2">
            <span className="px-2.5 py-1 rounded-full bg-white/95 text-[#bf3742] font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 shadow-md">
              <Ban className="w-3 h-3" />
              <span>{isVencido ? "Insumo vencido" : "Agotado"}</span>
            </span>
          </div>
        )}
      </div>

      {/* Información y precio con aire visual */}
      <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-2.5">
        <div>
          <h3 className="text-[13.5px] font-bold text-gray-900 dark:text-gray-100 leading-snug line-clamp-2 min-h-[2.3rem] group-hover:text-[#bf3742] dark:group-hover:text-rose-300 transition-colors">
            {cleanName}
          </h3>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
            {!isAgotado && prodStock > 0 && (
              <span className="tabular-nums">{prodStock} disp.</span>
            )}
            {!isAgotado && prodStock > 0 && variantSummary.hasVariants && (
              <span className="text-gray-300 dark:text-gray-600">·</span>
            )}
            {variantSummary.hasVariants && (
              <span
                className="inline-flex items-center gap-1 truncate"
                title={`Opciones: ${variantSummary.names.join(", ")}`}
              >
                <Layers className="w-3 h-3 shrink-0 text-gray-400" />
                <span className="truncate">
                  {variantSummary.count} {variantSummary.count === 1 ? "opción" : "opciones"}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="pt-2.5 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
          <div className="flex flex-col justify-end min-w-0">
            {discountPercent > 0 && originalPrice > finalPrice && (
              <span className="text-[10.5px] font-medium text-gray-400 dark:text-gray-500 line-through leading-none mb-0.5 truncate tabular-nums">
                ${formatPrice(originalPrice)}
              </span>
            )}
            <span className="text-[15px] font-extrabold text-gray-900 dark:text-white leading-tight truncate tabular-nums">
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
            className={`shrink-0 flex items-center justify-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-xl transition-all whitespace-nowrap ${
              isAgotado
                ? "bg-gray-200 text-gray-500 dark:bg-gray-800 dark:text-gray-400 cursor-not-allowed"
                : "bg-[#d2414c] hover:bg-[#bf3742] text-white shadow-2xs active:scale-95 cursor-pointer"
            }`}
          >
            {isAgotado ? (
              <>
                <Ban className="w-3 h-3 shrink-0" />
                <span>{unavailableLabel}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                <span>Agregar</span>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

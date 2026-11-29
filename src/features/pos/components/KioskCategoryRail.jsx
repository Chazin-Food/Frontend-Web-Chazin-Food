import React from "react";
import { Utensils, Tag } from "lucide-react";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";
import { stripEmojis } from "@/shared/utils/foodEmojiUtils";

export default function KioskCategoryRail({
  categorias = [],
  categoriaActiva = null,
  onSelectCategoria,
  eventCount = 0
}) {
  return (
    <aside
      aria-label="Categorías del menú"
      className="w-full md:w-36 lg:w-40 shrink-0 flex flex-row md:flex-col gap-1.5 md:gap-2 py-0.5 pb-1.5 md:pb-1 overflow-x-auto md:overflow-x-visible md:overflow-y-auto md:sticky md:top-3 md:max-h-[calc(100dvh-7.5rem)] no-scrollbar touch-scroll-x select-none"
    >
      {/* Botón: Todos */}
      <button
        type="button"
        onClick={() => onSelectCategoria(null)}
        aria-pressed={categoriaActiva === null}
        className={`shrink-0 md:w-full min-h-[42px] md:min-h-[54px] px-3 py-2 rounded-xl flex flex-row items-center gap-2 text-left transition-all cursor-pointer border active:scale-[0.98] ${
          categoriaActiva === null
            ? "bg-slate-900 dark:bg-[#D9383A] text-white border-slate-900 dark:border-[#D9383A] shadow-sm"
            : "bg-white dark:bg-gray-900 text-slate-700 dark:text-gray-200 border-slate-200/85 dark:border-gray-800 hover:border-slate-300 dark:hover:border-gray-700 hover:bg-slate-50 dark:hover:bg-gray-800/80"
        }`}
      >
        <div
          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
            categoriaActiva === null
              ? "bg-white/15 text-white"
              : "bg-slate-100 dark:bg-gray-800 text-[#D9383A] dark:text-red-400"
          }`}
        >
          <Utensils className="w-4 h-4" />
        </div>
        <span className="text-xs font-extrabold leading-tight whitespace-nowrap md:whitespace-normal md:break-words">
          Todos
        </span>
      </button>

      {/* Botón: Promociones activas */}
      {eventCount > 0 && (
        <button
          type="button"
          onClick={() => onSelectCategoria("eventos")}
          aria-pressed={categoriaActiva === "eventos"}
          className={`shrink-0 md:w-full min-h-[42px] md:min-h-[54px] px-3 py-2 rounded-xl flex flex-row items-center justify-between gap-2 text-left transition-all cursor-pointer border active:scale-[0.98] ${
            categoriaActiva === "eventos"
              ? "bg-[#D9383A] text-white border-[#B91C1C] shadow-sm"
              : "bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200 border-rose-200/80 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                categoriaActiva === "eventos"
                  ? "bg-white/20 text-white"
                  : "bg-white dark:bg-rose-900/50 text-[#D9383A] dark:text-rose-300"
              }`}
            >
              <Tag className="w-3.5 h-3.5 stroke-[2.25]" />
            </div>
            <span className="text-xs font-extrabold leading-tight whitespace-nowrap md:whitespace-normal">
              Promos
            </span>
          </div>
          <span
            className={`text-[10px] font-black px-1.5 py-0.5 rounded-full shrink-0 tabular-nums ${
              categoriaActiva === "eventos"
                ? "bg-white text-[#B91C1C]"
                : "bg-[#D9383A] text-white"
            }`}
          >
            {eventCount}
          </span>
        </button>
      )}

      {/* Categorías del catálogo */}
      {categorias.map((cat) => {
        const catId = cat.id || cat.idCategoriaProducto;
        const isActive = categoriaActiva === catId;
        const catName = stripEmojis(cat.nombre || "Categoría");

        return (
          <button
            key={catId}
            type="button"
            onClick={() => onSelectCategoria(catId)}
            aria-pressed={isActive}
            className={`shrink-0 md:w-full min-h-[42px] md:min-h-[54px] px-3 py-2 rounded-xl flex flex-row items-center gap-2 text-left transition-all cursor-pointer border active:scale-[0.98] ${
              isActive
                ? "bg-slate-900 dark:bg-[#D9383A] text-white border-slate-900 dark:border-[#D9383A] shadow-sm"
                : "bg-white dark:bg-gray-900 text-slate-700 dark:text-gray-200 border-slate-200/85 dark:border-gray-800 hover:border-slate-300 dark:hover:border-gray-700 hover:bg-slate-50 dark:hover:bg-gray-800/80"
            }`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                isActive
                  ? "bg-white/15 text-white"
                  : "bg-slate-100 dark:bg-gray-800 text-[#D9383A] dark:text-red-400"
              }`}
            >
              <FoodIcon name={catName} size={16} />
            </div>
            <span className="text-xs font-extrabold leading-tight whitespace-nowrap md:whitespace-normal md:break-words">
              {catName}
            </span>
          </button>
        );
      })}
    </aside>
  );
}

import { useState, useMemo } from "react";
import { Flame, CupSoda, X, PanelRightClose, PanelRightOpen, Layers } from "lucide-react";
import {
  isKitchenDrinkItem,
  parseKdsProductName,
  getKdsBatchKey
} from "../utils/kdsUtils";

/**
 * Totalizador All-Day profesional para KDS:
 * - Separa estrictamente "Cocina Caliente" (parrilla/freidora) de "Bebidas / Empaque".
 * - En escritorio (`variant="rail"`): panel lateral colapsable que nunca roba altura above-the-fold.
 * - En tablet/móvil (`variant="strip"`): tira compacta de 1 sola fila deslizable horizontalmente.
 * - Al tocar un ítem filtra las comandas y resalta exactamente ese platillo dentro de cada tarjeta.
 */
export function TotalizadorCocina({
  pedidosActivos = [],
  filtroProductoSeleccionado = null, // { key, label } | null
  onSeleccionarProducto,
  variant = "rail", // "rail" | "strip"
  collapsed = false,
  onToggleCollapse
}) {
  const [stationTab, setStationTab] = useState("cocina"); // "cocina" | "bebidas"

  const { cocinaItems, bebidaItems, totalCocina, totalBebidas } = useMemo(() => {
    const cocinaMap = new Map();
    const bebidaMap = new Map();

    for (const ped of pedidosActivos) {
      const isListo = ped.estado === "Listo" || ped.estadoEntrega === "LISTO";
      if (isListo) continue;

      for (const item of ped.productos || []) {
        const qty = Number(item.cantidad) || 1;
        const { baseName, variantLabel, fullDisplayName } = parseKdsProductName(item);
        const key = getKdsBatchKey(item);
        const isDrink = isKitchenDrinkItem(item);
        const targetMap = isDrink ? bebidaMap : cocinaMap;

        const existing = targetMap.get(key);
        if (existing) {
          existing.cantidad += qty;
          existing.comandasCount += 1;
        } else {
          targetMap.set(key, {
            key,
            baseName,
            variantLabel,
            fullDisplayName,
            cantidad: qty,
            comandasCount: 1,
            isDrink
          });
        }
      }
    }

    const sortFn = (a, b) => b.cantidad - a.cantidad || a.baseName.localeCompare(b.baseName);
    const cList = Array.from(cocinaMap.values()).sort(sortFn);
    const bList = Array.from(bebidaMap.values()).sort(sortFn);

    return {
      cocinaItems: cList,
      bebidaItems: bList,
      totalCocina: cList.reduce((acc, i) => acc + i.cantidad, 0),
      totalBebidas: bList.reduce((acc, i) => acc + i.cantidad, 0)
    };
  }, [pedidosActivos]);

  const effectiveTab =
    stationTab === "bebidas" && bebidaItems.length > 0
      ? "bebidas"
      : cocinaItems.length > 0
        ? "cocina"
        : "bebidas";

  const activeItems = effectiveTab === "bebidas" ? bebidaItems : cocinaItems;
  const selectedKey =
    typeof filtroProductoSeleccionado === "string"
      ? filtroProductoSeleccionado
      : filtroProductoSeleccionado?.key || null;

  const handleToggleItem = (it) => {
    if (!onSeleccionarProducto) return;
    if (selectedKey === it.key) {
      onSeleccionarProducto(null);
    } else {
      onSeleccionarProducto({ key: it.key, label: it.fullDisplayName });
    }
  };

  if (cocinaItems.length === 0 && bebidaItems.length === 0) {
    return null;
  }

  // ── MODO TIRA COMPACTA DE 1 SOLA FILA (Tablet < xl y móvil) ──
  if (variant === "strip") {
    return (
      <div className="bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-800 rounded-2xl px-3 py-2 shadow-2xs flex items-center gap-2.5 overflow-hidden">
        {/* Switcher compacto Cocina / Bebidas */}
        <div className="flex items-center bg-slate-100 dark:bg-gray-800 p-0.5 rounded-xl shrink-0 border border-slate-200/70 dark:border-gray-700">
          <button
            type="button"
            onClick={() => setStationTab("cocina")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
              effectiveTab === "cocina"
                ? "bg-[#c95454] text-white shadow-2xs"
                : "text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>Parrilla</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${effectiveTab === "cocina" ? "bg-white/25" : "bg-slate-200 dark:bg-gray-700"}`}>
              {totalCocina}
            </span>
          </button>
          {totalBebidas > 0 && (
            <button
              type="button"
              onClick={() => setStationTab("bebidas")}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
                effectiveTab === "bebidas"
                  ? "bg-[#272a30] text-white shadow-2xs"
                  : "text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <CupSoda className="w-3.5 h-3.5 shrink-0" />
              <span>Bebidas</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${effectiveTab === "bebidas" ? "bg-white/25" : "bg-slate-200 dark:bg-gray-700"}`}>
                {totalBebidas}
              </span>
            </button>
          )}
        </div>

        {/* Tira scrollable horizontal de 1 sola línea */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-scroll-x flex-1 py-0.5">
          {activeItems.map((it) => {
            const isSelected = selectedKey === it.key;
            return (
              <button
                key={it.key}
                type="button"
                onClick={() => handleToggleItem(it)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-extrabold transition cursor-pointer select-none shrink-0 whitespace-nowrap border ${
                  isSelected
                    ? "bg-[#c95454] text-white border-[#c95454] shadow-xs"
                    : "bg-slate-50 dark:bg-gray-800 text-slate-800 dark:text-gray-100 border-slate-200 dark:border-gray-700 hover:border-[#c95454]/60"
                }`}
                title={`Filtrar comandas con ${it.fullDisplayName}`}
              >
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-black tabular-nums ${
                    isSelected
                      ? "bg-white/25 text-white"
                      : effectiveTab === "bebidas"
                        ? "bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-200"
                        : "bg-red-100 dark:bg-red-900/60 text-[#c95454] dark:text-red-200"
                  }`}
                >
                  {it.cantidad}×
                </span>
                <span>{it.baseName}</span>
                {it.variantLabel && (
                  <span
                    className={`text-[10.5px] font-bold px-1.5 py-0.5 rounded-md ${
                      isSelected
                        ? "bg-black/20 text-white"
                        : "bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-200"
                    }`}
                  >
                    {it.variantLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {selectedKey && (
          <button
            type="button"
            onClick={() => onSeleccionarProducto(null)}
            className="p-1.5 rounded-xl bg-red-50 dark:bg-red-950/50 text-[#c95454] dark:text-red-300 border border-red-200 dark:border-red-800 hover:bg-red-100 transition cursor-pointer shrink-0"
            title="Quitar filtro de platillo"
            aria-label="Quitar filtro de platillo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  // ── MODO RAIL LATERAL COLAPSABLE (Escritorio xl+) ──
  if (collapsed) {
    return (
      <aside className="hidden xl:flex flex-col items-center py-3 px-2 bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-800 rounded-2xl shadow-xs sticky top-[68px] h-fit gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="p-2 rounded-xl bg-red-50 dark:bg-red-950/50 text-[#c95454] dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 transition cursor-pointer"
          title="Expandir Resumen de Parrilla (All-Day)"
          aria-label="Expandir Resumen de Parrilla"
        >
          <PanelRightOpen className="w-4 h-4" />
        </button>
        <div className="flex flex-col items-center gap-1 text-center">
          <Flame className="w-4 h-4 text-[#c95454]" />
          <span className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
            {totalCocina}
          </span>
        </div>
        {totalBebidas > 0 && (
          <div className="flex flex-col items-center gap-1 text-center pt-2 border-t border-slate-100 dark:border-gray-800">
            <CupSoda className="w-4 h-4 text-sky-500" />
            <span className="text-xs font-black text-slate-700 dark:text-gray-300 tabular-nums">
              {totalBebidas}
            </span>
          </div>
        )}
      </aside>
    );
  }

  return (
    <aside className="hidden xl:flex flex-col w-[244px] 2xl:w-[258px] shrink-0 bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-800 rounded-2xl shadow-xs sticky top-[64px] max-h-[calc(100dvh-76px)] overflow-hidden">
      {/* Cabecera All-Day Rail */}
      <div className="px-3.5 py-3 border-b border-slate-100 dark:border-gray-800 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-gray-800/60 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-[#c95454] text-white flex items-center justify-center shrink-0 shadow-2xs">
            <Flame className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white truncate">
              En Marcha (All-Day)
            </h2>
            <p className="text-[10.5px] font-medium text-slate-500 dark:text-gray-400 truncate">
              Toca un ítem para filtrar
            </p>
          </div>
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-gray-200 hover:bg-slate-200/60 dark:hover:bg-gray-700 transition cursor-pointer shrink-0"
            title="Ocultar panel lateral"
            aria-label="Ocultar panel lateral"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Pestañas Cocina Caliente vs Bebidas */}
      <div className="p-2 border-b border-slate-100 dark:border-gray-800 shrink-0">
        <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-gray-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setStationTab("cocina")}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-black transition cursor-pointer ${
              effectiveTab === "cocina"
                ? "bg-[#c95454] text-white shadow-2xs"
                : "text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>Cocina</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none tabular-nums ${
              effectiveTab === "cocina" ? "bg-white/25 text-white" : "bg-slate-200 dark:bg-gray-700 text-slate-700 dark:text-gray-200"
            }`}>
              {totalCocina}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStationTab("bebidas")}
            disabled={totalBebidas === 0}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-black transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              effectiveTab === "bebidas"
                ? "bg-sky-600 text-white shadow-2xs"
                : "text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <CupSoda className="w-3.5 h-3.5 shrink-0" />
            <span>Bebidas</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none tabular-nums ${
              effectiveTab === "bebidas" ? "bg-white/25 text-white" : "bg-slate-200 dark:bg-gray-700 text-slate-700 dark:text-gray-200"
            }`}>
              {totalBebidas}
            </span>
          </button>
        </div>

        {selectedKey && (
          <button
            type="button"
            onClick={() => onSeleccionarProducto(null)}
            className="mt-2 w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/60 text-[#c95454] dark:text-red-300 border border-red-200 dark:border-red-800 text-[11px] font-black hover:bg-red-100 dark:hover:bg-red-900/60 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>Quitar filtro activo</span>
          </button>
        )}
      </div>

      {/* Lista vertical de ítems sin truncamientos agresivos */}
      <div className="p-2.5 space-y-1.5 overflow-y-auto flex-1 custom-modal-scrollbar">
        {activeItems.map((it) => {
          const isSelected = selectedKey === it.key;
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => handleToggleItem(it)}
              className={`w-full text-left p-2 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 select-none ${
                isSelected
                  ? "bg-[#c95454] border-[#c95454] text-white shadow-sm ring-2 ring-red-400/50"
                  : "bg-slate-50/80 dark:bg-gray-800/70 border-slate-200/80 dark:border-gray-700/80 text-slate-900 dark:text-gray-100 hover:border-[#c95454]/60 hover:bg-red-50/40 dark:hover:bg-gray-800"
              }`}
              title={`Clic para ver solo comandas con ${it.fullDisplayName}`}
            >
              <span
                className={`min-w-[38px] h-8 px-1.5 rounded-lg flex items-center justify-center text-sm font-black tabular-nums shrink-0 ${
                  isSelected
                    ? "bg-white/20 text-white"
                    : effectiveTab === "bebidas"
                      ? "bg-sky-600 text-white shadow-2xs"
                      : "bg-slate-900 dark:bg-[#c95454] text-white shadow-2xs"
                }`}
              >
                {it.cantidad}×
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold leading-snug line-clamp-2">
                  {it.baseName}
                </p>
                {it.variantLabel && (
                  <span
                    className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-tight ${
                      isSelected
                        ? "bg-black/20 text-white"
                        : "bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200"
                    }`}
                  >
                    <Layers className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate max-w-[165px]">{it.variantLabel}</span>
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

import { useState } from "react";
import {
  Clock,
  CheckCircle2,
  CheckCheck,
  RotateCcw,
  Bike,
  UtensilsCrossed,
  User,
  FileText,
  Eye,
  Printer,
  BookOpen,
  Ban,
  Plus,
  Layers,
  Tag,
  Check,
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  CupSoda,
  Flame
} from "lucide-react";
import { EventoTag } from "@/shared/components/ui/FoodIcon";
import { parseKitchenOrderNotes } from "@/shared/utils/orderUtils";
import { imprimirComanda } from "@/features/produccion/utils/comandaUtils";
import {
  parseKdsProductName,
  isKitchenDrinkItem,
  getKdsBatchKey,
  formatInlineKitchenUnits,
  extractRemovedIngredients,
  extractOrderCriticalAlerts,
  normalizeKitchenAdditions,
  cleanKitchenItemNote,
  resolveOrderChannelInfo,
  getLiveKitchenTimer
} from "../utils/kdsUtils";

const MAX_VISIBLE_ITEMS_COMPACT = 5;

function formatCleanClientName(name) {
  if (!name || typeof name !== "string") return "Cliente Mostrador";
  const words = name.trim().split(/\s+/);
  const seen = new Set();
  const cleanWords = [];
  for (const w of words) {
    const lower = w.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      cleanWords.push(w);
    }
  }
  return cleanWords.join(" ") || name;
}

export function KdsOrderCard({
  pedido,
  nowMs,
  timings,
  checkedItemsMap = {},
  onToggleItemCheck,
  onCambiarEstado,
  onDespachar,
  onVerDetalle,
  onVerReceta,
  filtroProductoBatchKey = null,
  hideDrinksInCard = false,
  isFading = false,
  autoFadeSegundos = 0,
  readyTimestamp = null,
  isPaused = false,
  pausedAt = null,
  onTogglePauseCountdown
}) {
  const [showAllItems, setShowAllItems] = useState(false);

  const orderId = pedido.id || pedido.idVenta;
  const isListo = pedido.estado === "Listo" || pedido.estadoEntrega === "LISTO";
  const isPreparando = pedido.estado === "En Preparación" || pedido.estadoEntrega === "PREPARANDO";
  const isPendiente = !isListo && !isPreparando;

  const channel = resolveOrderChannelInfo(pedido);
  const timer = getLiveKitchenTimer(pedido, nowMs, isListo, timings);
  const allItems = Array.isArray(pedido.productos) ? pedido.productos : [];

  const drinkCountInOrder = allItems
    .filter((p) => isKitchenDrinkItem(p))
    .reduce((acc, p) => acc + (Number(p.cantidad) || 1), 0);

  const filteredByStation = hideDrinksInCard
    ? allItems.filter((p) => !isKitchenDrinkItem(p))
    : allItems;

  const effectiveItems = filteredByStation.length > 0 ? filteredByStation : allItems;
  const totalUnits = allItems.reduce((sum, p) => sum + (Number(p.cantidad) || 1), 0);

  // Notas generales del pedido (siempre visibles, nunca escondidas tras un scroll)
  const parsedOrderNotes = parseKitchenOrderNotes(pedido.observaciones);
  const generalKitchenNote =
    cleanKitchenItemNote(pedido.observacionCocina) ||
    cleanKitchenItemNote(parsedOrderNotes.notaCliente);

  // Progreso táctil de ítems preparados en esta comanda
  const checkedCount = allItems.reduce((acc, _, idx) => acc + (checkedItemsMap[idx] ? 1 : 0), 0);
  const allChecked = allItems.length > 0 && checkedCount === allItems.length;

  // Cuenta regresiva para auto-archivo en estado Listo
  const effectiveNow = isPaused && pausedAt ? pausedAt : nowMs;
  const readyTs = readyTimestamp || nowMs;
  const elapsedReadySec = Math.max(0, Math.floor((effectiveNow - readyTs) / 1000));
  const remainingSec = Math.max(0, autoFadeSegundos - elapsedReadySec);
  const progressPercent = autoFadeSegundos > 0 ? Math.min(100, (elapsedReadySec / autoFadeSegundos) * 100) : 0;

  // Alertas críticas de toda la comanda (exclusiones, cambios de ingredientes y términos de cocción)
  const criticalAlerts = extractOrderCriticalAlerts(pedido);

  // Mostrar todos si hay filtro batch activo, si está expandida o si tiene <= 5 ítems.
  // Si está contraída, priorizar los platillos con exclusiones/cambios/términos para que NUNCA queden ocultos.
  const hasHiddenItems = !showAllItems && !filtroProductoBatchKey && effectiveItems.length > MAX_VISIBLE_ITEMS_COMPACT;
  const visibleItems = (() => {
    if (!hasHiddenItems) return effectiveItems;
    const prioritized = [...effectiveItems].sort((a, b) => {
      const idxA = allItems.indexOf(a);
      const idxB = allItems.indexOf(b);
      const flagA = criticalAlerts.itemFlags[idxA] || {};
      const flagB = criticalAlerts.itemFlags[idxB] || {};
      const scoreA = (flagA.hasRemoval ? 4 : 0) + (flagA.hasChanges ? 2 : 0) + (flagA.hasNote ? 1 : 0);
      const scoreB = (flagB.hasRemoval ? 4 : 0) + (flagB.hasChanges ? 2 : 0) + (flagB.hasNote ? 1 : 0);
      return scoreB - scoreA || idxA - idxB;
    });
    return prioritized.slice(0, MAX_VISIBLE_ITEMS_COMPACT);
  })();
  const hiddenCount = Math.max(0, effectiveItems.length - visibleItems.length);

  // Estilos semafóricos por estado y urgencia SLA
  const isOverdue = !isListo && timer.level === "critical";
  const isWarningTime = !isListo && timer.level === "warning";

  const topAccentClass = isListo
    ? "bg-emerald-600"
    : isOverdue
      ? "bg-[#d2414c]"
      : isPreparando
        ? "bg-[#5d82a8]"
        : isWarningTime
          ? "bg-[#be8636]"
          : "bg-[#d6a962]";

  const cardBorderClass = isListo
    ? "border-emerald-200/90 dark:border-emerald-800/70"
    : isOverdue
      ? "border-[#ee8a94] dark:border-red-700/80 ring-2 ring-[#d2414c]/15"
      : isPreparando
        ? "border-gray-200 dark:border-gray-700"
        : "border-gray-200/90 dark:border-gray-800";

  const timerPillClass = isListo
    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
    : timer.level === "critical"
      ? "bg-[#d2414c] text-white shadow-2xs"
      : timer.level === "warning"
        ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
        : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60";

  const channelBadgeClass = channel.isDelivery
    ? "bg-[#fff5f5] dark:bg-red-950/40 text-[#bf3742] dark:text-red-300 border border-[#f5d5d5] dark:border-red-900/50"
    : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700";

  return (
    <article
      className={`flex flex-col rounded-2xl bg-white dark:bg-gray-900 border shadow-xs hover:shadow-md transition-all duration-300 overflow-hidden ${cardBorderClass} ${
        isFading ? "opacity-0 scale-95 pointer-events-none -translate-y-3" : "opacity-100 scale-100"
      }`}
    >
      {/* Barra superior semafórica */}
      <div className={`h-1.5 w-full shrink-0 ${topAccentClass}`} />

      {/* ── CABECERA DE ALTO IMPACTO (Legible a 1.5 - 2 metros, compacta) ── */}
      <div className="px-3 py-2 border-b border-slate-200/80 dark:border-gray-800 bg-slate-50/90 dark:bg-gray-800/60 space-y-1.5 shrink-0">
        {/* Fila 1: Turno FIFO + Código + Canal sólido + Origen */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            {pedido.prioridad ? (
              <span
                className={`px-2 py-0.5 rounded-lg text-xs font-black tracking-tight shrink-0 tabular-nums shadow-2xs ${
                  pedido.prioridad === 1
                    ? "bg-[#d2414c] text-white ring-2 ring-red-300 dark:ring-red-900"
                    : "bg-slate-900 dark:bg-slate-700 text-white"
                }`}
                title={`Prioridad FIFO: Turno #${pedido.prioridad}`}
              >
                #{pedido.prioridad}
              </span>
            ) : null}

            <h3 className="font-mono font-black text-base text-slate-900 dark:text-white tracking-tight truncate">
              {pedido.codigo || `VEN-${String(orderId).padStart(4, "0")}`}
            </h3>

            {pedido.esDevolucion && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-amber-500 text-white uppercase tracking-wide shrink-0">
                Reposición
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-black uppercase tracking-wide inline-flex items-center gap-1 shadow-2xs ${channelBadgeClass}`}
            >
              {channel.isDelivery ? (
                <Bike className="w-3 h-3 shrink-0" />
              ) : (
                <UtensilsCrossed className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate max-w-[96px]">{channel.badgeLabel}</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                channel.originLabel === "WEB"
                  ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                  : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 border-slate-200 dark:border-gray-700"
              }`}
              title={channel.originLabel === "WEB" ? "Pedido Web / Online" : "Pedido en Punto de Venta físico"}
            >
              {channel.originLabel}
            </span>
          </div>
        </div>

        {/* Fila 2: Cronómetro EN VIVO + Meta SLA + Estado + Cliente compacto */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`px-2 py-0.5 rounded-lg text-xs font-mono font-black inline-flex items-center gap-1 shrink-0 tabular-nums ${timerPillClass}`}
              title={`${timer.subLabel} · Hora pedido: ${timer.exactTime || "Reciente"}`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{timer.timerText}</span>
            </span>
            <span className="text-[11px] font-bold text-slate-500 dark:text-gray-400 whitespace-nowrap shrink-0">
              {isListo ? "Listo" : isPreparando ? "Cocinando" : "En Cola"} · Meta {timer.targetMin}m
            </span>
          </div>

          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="text-[11px] font-semibold text-slate-600 dark:text-gray-300 truncate max-w-[115px] inline-flex items-center gap-1"
              title={formatCleanClientName(pedido.cliente || pedido.responsable)}
            >
              <User className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{formatCleanClientName(pedido.cliente || pedido.responsable)}</span>
            </span>
          </div>
        </div>

        {/* Mini barra de progreso táctil si ya hay ítems marcados */}
        {checkedCount > 0 && !isListo && (
          <div className="flex items-center gap-2 pt-0.5">
            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-gray-700 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.round((checkedCount / allItems.length) * 100)}%` }}
              />
            </div>
            <span className="text-[10.5px] font-black text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
              {checkedCount}/{allItems.length} armados
            </span>
          </div>
        )}
      </div>

      {/* ── ALERTA CRÍTICA VISIBLE DE FRENTE EN LA TARJETA (SI HAY EXCLUSIONES SIN...) ── */}
      {criticalAlerts.removedAll.length > 0 && (
        <div className="px-3 py-1.5 bg-red-600 text-white flex flex-wrap items-center gap-1.5 text-[11px] font-black uppercase tracking-tight shrink-0">
          <Ban className="w-3.5 h-3.5 shrink-0 stroke-[2.75]" />
          <span>OMITIR:</span>
          {criticalAlerts.removedAll.map((rem, idx) => (
            <span key={idx} className="px-1.5 py-0.5 rounded bg-black/20">
              SIN {rem}
            </span>
          ))}
        </div>
      )}

      {/* ── CUERPO DE PLATILLOS (Todo visible inline: Adiciones, SIN..., Cambios, Término, 2×1, Receta en 1 toque) ── */}
      <div className="p-2.5 space-y-1.5 flex-1">
        {hideDrinksInCard && drinkCountInOrder > 0 && filteredByStation.length > 0 && (
          <div className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800/60 text-[11px] font-bold text-sky-800 dark:text-sky-200 flex items-center gap-1.5">
            <CupSoda className="w-3.5 h-3.5 shrink-0" />
            <span>Incluye {drinkCountInOrder} bebida{drinkCountInOrder === 1 ? "" : "s"} para empaque</span>
          </div>
        )}

        {visibleItems.length === 0 ? (
          <p className="text-xs text-slate-400 italic text-center py-4">Sin platillos desglosados en orden</p>
        ) : (
          visibleItems.map((prod) => {
            const origIdx = allItems.indexOf(prod);
            const itemIdx = origIdx >= 0 ? origIdx : 0;
            const qty = Number(prod.cantidad) || 1;
            const { baseName, variantLabel } = parseKdsProductName(prod);
            const isDrink = isKitchenDrinkItem(prod);
            const batchKey = getKdsBatchKey(prod);
            const isBatchHighlighted = Boolean(filtroProductoBatchKey && batchKey === filtroProductoBatchKey);
            const isChecked = Boolean(checkedItemsMap[itemIdx]);

            const removedChips = extractRemovedIngredients(prod);
            const additions = normalizeKitchenAdditions(prod.adiciones);
            const rawObs = prod.observaciones || prod.observacion || prod.nota || prod.especificaciones || "";
            const isPromo2x1 = Boolean(
              prod.isPromo2x1 ||
                /2\s*[x×]\s*1/i.test(String(prod.nombre || "")) ||
                /2\s*[x×]\s*1/i.test(String(rawObs || ""))
            );
            const cookingNote = cleanKitchenItemNote(rawObs, {
              productName: baseName,
              removedIngredients: removedChips
            });
            const variantChanges = Array.isArray(prod.varianteCambios) ? prod.varianteCambios : [];

            const handleToggleDish = () => {
              if (onToggleItemCheck) onToggleItemCheck(orderId, itemIdx);
            };

            return (
              <div
                key={itemIdx}
                role="button"
                tabIndex={0}
                aria-pressed={isChecked}
                onClick={handleToggleDish}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleToggleDish();
                  }
                }}
                title={isChecked ? "Tocar para desmarcar platillo" : "Tocar en cualquier parte para tachar como armado"}
                className={`rounded-xl border p-2.5 transition-all space-y-1.5 cursor-pointer select-none active:scale-[0.99] ${
                  isChecked
                    ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/70 opacity-75"
                    : isBatchHighlighted
                      ? "bg-red-50/90 dark:bg-red-950/35 border-[#d2414c] ring-2 ring-red-400/40 shadow-2xs"
                      : removedChips.length > 0
                        ? "bg-red-50/40 dark:bg-red-950/20 border-red-300/90 dark:border-red-800/70 hover:border-red-500"
                        : "bg-slate-50/80 dark:bg-gray-800/60 border-slate-200/80 dark:border-gray-700/80 hover:border-emerald-400 dark:hover:border-emerald-600"
                }`}
              >
                {/* Fila principal táctil completa: Check grande + Cantidad grande + Nombre limpio + Botón Receta */}
                <div className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition border ${
                      isChecked
                        ? "bg-emerald-600 border-emerald-600 text-white shadow-2xs"
                        : "bg-white dark:bg-gray-900 border-slate-300 dark:border-gray-600 text-transparent"
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>

                  {/* Cantidad en bloque grande de alto contraste */}
                  <span
                    className={`min-w-[34px] h-7 px-1.5 rounded-lg inline-flex items-center justify-center text-sm font-black tabular-nums shrink-0 ${
                      isChecked
                        ? "bg-emerald-200 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200"
                        : isDrink
                          ? "bg-sky-600 text-white"
                          : "bg-[#d2414c] text-white shadow-2xs"
                    }`}
                  >
                    {qty}×
                  </span>

                  {/* Nombre del platillo (hasta 2 líneas, legible a distancia) */}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[14.5px] font-extrabold leading-snug line-clamp-2 ${
                        isChecked
                          ? "line-through text-slate-400 dark:text-gray-500"
                          : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {baseName}
                    </p>

                    {/* Chips de Variante, Promo 2x1, Evento o En Lote */}
                    {(variantLabel || isPromo2x1 || prod.esVarianteDeEvento || isBatchHighlighted) && (
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        {variantLabel && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-200 border border-purple-200/80 dark:border-purple-700/70 text-[11px] font-extrabold leading-tight">
                            <Layers className="w-3 h-3 shrink-0" />
                            <span>{variantLabel}</span>
                          </span>
                        )}
                        {isPromo2x1 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#bf3742] text-white text-[11px] font-black uppercase tracking-tight shadow-2xs">
                            <Tag className="w-3 h-3 shrink-0" />
                            <span>2×1 · Preparar {qty}</span>
                          </span>
                        )}
                        {prod.esVarianteDeEvento && !isPromo2x1 && <EventoTag size="xs" />}
                        {isBatchHighlighted && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#d2414c] text-white text-[10px] font-black uppercase">
                            <Flame className="w-2.5 h-2.5" />
                            <span>En lote</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Acceso en 1 toque a Ficha Técnica / Receta y Gramajes (solo comida, área táctil amplia) */}
                  {!isDrink && onVerReceta && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onVerReceta(pedido, prod);
                      }}
                      title={`Ver receta y gramajes de ${baseName}`}
                      aria-label={`Ver receta y gramajes de ${baseName}`}
                      className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 dark:text-gray-300 bg-white/80 dark:bg-gray-900/80 border border-slate-200 dark:border-gray-700 hover:text-[#d2414c] hover:border-[#d2414c] hover:bg-red-50 dark:hover:bg-red-950/40 dark:hover:text-red-300 transition cursor-pointer shrink-0"
                    >
                      <BookOpen className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* EXCLUSIONES CRÍTICAS (SIN ...) — Rojo sólido imposible de omitir */}
                {removedChips.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-9">
                    {removedChips.map((rem, rIdx) => (
                      <span
                        key={rIdx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-black uppercase tracking-tight shadow-2xs"
                      >
                        <Ban className="w-3 h-3 shrink-0 stroke-[2.5]" />
                        <span>SIN {rem}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* CAMBIOS DE INGREDIENTES DE VARIANTE VISIBLES INLINE (sin abrir modal) */}
                {variantChanges.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-9">
                    {variantChanges.map((vc, vcIdx) => (
                      <span
                        key={vcIdx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 border border-indigo-300/90 dark:border-indigo-700/80 text-[11px] font-extrabold"
                      >
                        <span>{formatInlineKitchenUnits(vc.texto || vc.insumoNombre)}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* ADICIONES VISIBLES INLINE (Cero clics para leer qué lleva extra) */}
                {additions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-9">
                    {additions.map((ad, aIdx) => (
                      <span
                        key={aIdx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300/90 dark:border-emerald-700/80 text-[11px] font-extrabold"
                      >
                        <Plus className="w-3 h-3 shrink-0 stroke-[3]" />
                        <span>
                          {ad.qty > 1 ? `${ad.qty}× ` : ""}
                          {ad.name}
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                {/* NOTA DE COCCIÓN / TÉRMINO VISIBLE INLINE */}
                {cookingNote && (
                  <div className="ml-9 px-2.5 py-1 rounded-lg bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300/90 dark:border-amber-700/80 text-amber-950 dark:text-amber-200 text-[11.5px] font-extrabold flex items-start gap-1.5 leading-snug">
                    <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{cookingNote}</span>
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Banner explícito e imposible de ignorar cuando una comanda grande tiene más ítems */}
        {(hasHiddenItems || (showAllItems && effectiveItems.length > MAX_VISIBLE_ITEMS_COMPACT)) && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAllItems((v) => !v)}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-1 cursor-pointer border ${
                hasHiddenItems
                  ? "bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                  : "bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 border-slate-200 dark:border-gray-700"
              }`}
            >
              {hasHiddenItems ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                  <span>
                    +{hiddenCount} más ({allItems.length} ítems · {totalUnits} und)
                  </span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                  <span>Contraer ({allItems.length})</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onVerDetalle(pedido)}
              className="py-1.5 px-2.5 rounded-xl text-xs font-black bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/60 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800 transition cursor-pointer shrink-0 inline-flex items-center gap-1"
              title="Ver todos los platillos en pantalla panorámica sin scroll"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Todo</span>
            </button>
          </div>
        )}
      </div>

      {/* NOTA GENERAL / EMPAQUE ESPECIAL — SIEMPRE VISIBLE ENCIMA DEL FOOTER */}
      {generalKitchenNote && (
        <div className="mx-2.5 mb-2 px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 border-2 border-amber-400/90 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs font-extrabold flex items-start gap-2 leading-snug shrink-0">
          <FileText className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
          <span className="break-words">{generalKitchenNote}</span>
        </div>
      )}

      {/* ── FOOTER ERGONÓMICO (Acción principal en 1 toque + Detalle/Imprimir) ── */}
      <div className="p-2.5 bg-slate-50/90 dark:bg-gray-800/60 border-t border-slate-200/80 dark:border-gray-800 space-y-2 shrink-0">
        {isListo && autoFadeSegundos > 0 && (
          <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl p-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900 dark:text-emerald-200 mb-1">
              <span className="flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                {isPaused ? "Auto-archivo pausado" : `Se archiva en ${remainingSec}s`}
              </span>
              <button
                type="button"
                onClick={() => onTogglePauseCountdown(orderId)}
                className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/70 text-emerald-900 dark:text-emerald-100 rounded-md font-black cursor-pointer"
              >
                {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                <span>{isPaused ? "Reanudar" : "Pausar"}</span>
              </button>
            </div>
            <div className="w-full bg-emerald-200/70 dark:bg-emerald-900/70 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-emerald-600 h-full transition-all duration-1000 ease-linear"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* Acción principal táctil (mínimo 46px alto, 1 toque directo) */}
          {isPendiente && (
            <button
              type="button"
              onClick={() => onCambiarEstado(orderId, "En Preparación", { oneTap: true })}
              className="flex-1 min-h-[46px] px-4 bg-[#d2414c] hover:bg-[#bf3742] active:scale-[0.98] text-white rounded-xl text-sm font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>Iniciar Preparación</span>
            </button>
          )}

          {isPreparando && (
            <button
              type="button"
              onClick={() => onCambiarEstado(orderId, "Listo", { oneTap: true })}
              className={`flex-1 min-h-[46px] px-4 active:scale-[0.98] text-white rounded-xl text-sm font-black transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer ${
                allChecked
                  ? "bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-400/50"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              <CheckCircle2 className="w-4.5 h-4.5 stroke-[2.5] shrink-0" />
              <span>Marcar Listo</span>
            </button>
          )}

          {isListo && (
            <>
              <button
                type="button"
                onClick={() => onDespachar(orderId)}
                className="flex-1 min-h-[46px] px-3.5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white rounded-xl text-xs sm:text-sm font-black transition flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <CheckCheck className="w-4 h-4 shrink-0" />
                <span>{channel.isDelivery ? "Despachar" : "Entregado"}</span>
              </button>
              <button
                type="button"
                onClick={() => onCambiarEstado(orderId, "En Preparación", { oneTap: true })}
                title="Devolver a preparación"
                aria-label="Devolver a preparación"
                className="min-h-[46px] px-3 bg-white dark:bg-gray-900 hover:bg-slate-100 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 border border-slate-200 dark:border-gray-700 rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1 shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Botones rápidos secundarios: Detalle completo (comanda + receta + gramajes) & Imprimir en 1 toque */}
          <button
            type="button"
            onClick={() => onVerDetalle(pedido)}
            title="Ver comanda, receta y gramajes en 1 clic"
            aria-label={`Ver comanda, receta y gramajes de ${pedido.codigo || orderId}`}
            className="min-h-[46px] min-w-[46px] bg-white dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-gray-700 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <Eye className="w-4.5 h-4.5" />
          </button>

          <button
            type="button"
            onClick={() => imprimirComanda(pedido)}
            title="Imprimir comanda térmica"
            aria-label={`Imprimir comanda ${pedido.codigo || orderId}`}
            className="min-h-[46px] min-w-[46px] bg-white dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-gray-700 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <Printer className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>
    </article>
  );
}

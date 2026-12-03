import { useState, useMemo, useEffect, Fragment } from "react";
import { matchesSmartSearch, extractKitchenSearchTokens } from "@/shared/utils/searchUtils";
import { resolveOrderTimings } from "@/features/produccion/utils/tiempoProduccionUtils";
import { imprimirComanda } from "@/features/produccion/utils/comandaUtils";
import { EventoTag } from "@/shared/components/ui/FoodIcon";
import {
  Search,
  Calendar,
  Clock,
  User,
  UtensilsCrossed,
  RotateCcw,
  CheckCircle2,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  Bike,
  Filter,
  Layers,
  BookOpen,
  CheckCheck,
  MapPin,
  Ban,
  Eye,
  Printer,
  Flame,
  CupSoda
} from "lucide-react";
import { parseKitchenOrderNotes } from "@/shared/utils/orderUtils";
import {
  getColombiaDateISO,
  addDaysColombiaISO,
  getColombiaDateParts,
  formatTime12h
} from "@/shared/utils/dateUtils";
import {
  parseKdsProductName,
  isKitchenDrinkItem,
  formatInlineKitchenUnits,
  extractRemovedIngredients,
  resolveOrderChannelInfo,
  cleanKitchenItemNote,
  normalizeKitchenAdditions
} from "../utils/kdsUtils";

function normalizeShortClock(str) {
  if (!str || typeof str !== "string") return str || "";
  return str.replace(/^(\d{1,2}:\d{2}):\d{2}(\s*[AP]M)$/i, "$1$2");
}

function resolveHistorialStatusBadge(ped, todayStr, timings = null) {
  const rawEstado = String(ped.estado || "").trim();
  const upperEstado = rawEstado.toUpperCase();
  const upperEntrega = String(ped.estadoEntrega || "").toUpperCase();
  const upperCocina = String(ped.estadoCocina || "").toUpperCase();

  // Priorizar estados definitivos (Despachado / Entregado / Completada) antes que "Listo (día anterior)"
  const hasDispatchedTimeline = Array.isArray(timings?.estadosAlcanzados)
    ? timings.estadosAlcanzados.some((st) => st.key === "despachado" || st.key === "entregado")
    : false;

  if (
    upperEstado === "ENTREGADO" ||
    upperEstado === "COMPLETADA" ||
    upperEntrega === "ENTREGADO" ||
    upperCocina === "ENTREGADO"
  ) {
    return { label: "Entregado", tone: "emerald" };
  }

  if (
    upperEstado === "DESPACHADO" ||
    upperEntrega === "DESPACHADO" ||
    upperCocina === "DESPACHADO" ||
    hasDispatchedTimeline
  ) {
    return { label: "Despachado", tone: "emerald" };
  }

  const rawDate = ped.fechaVenta || ped.fecha;
  const orderDateStr = rawDate ? getColombiaDateISO(rawDate) : "";
  const isListo = upperEstado === "LISTO" || upperEntrega === "LISTO";
  if (isListo && orderDateStr && todayStr && orderDateStr < todayStr) {
    return { label: "Listo (día anterior)", tone: "amber" };
  }
  return { label: rawEstado || "Despachado", tone: "emerald" };
}

function formatComandaDateAndTime(ped) {
  const raw = ped.fechaVenta || ped.fecha;
  const parts = raw ? getColombiaDateParts(raw) : null;
  let timeStr = normalizeShortClock(ped.horaInicio || "");
  let dateStr = "";
  if (parts) {
    timeStr = normalizeShortClock(formatTime12h(raw, timeStr || "12:00 PM"));
    dateStr = `${parts.day}/${parts.month}/${parts.year}`;
  }
  return { timeStr, dateStr };
}

export function HistorialComandasLista({
  pedidos = [],
  onReabrir,
  onVerReceta,
  onVerDetalle,
  onVolverAlTablero,
  isLoading = false
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroFecha, setFiltroFecha] = useState("todos"); // 'hoy' | 'ayer' | 'semana' | 'todos'
  const [filtroCanal, setFiltroCanal] = useState("todos"); // 'todos' | 'En Mesa' | 'Domicilio'
  const [expandedOrders, setExpandedOrders] = useState({});

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  const toggleExpand = (orderId) => {
    setExpandedOrders((prev) => ({
      ...prev,
      [orderId]: !prev[orderId]
    }));
  };

  // Reset pagination to page 1 on filter or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filtroFecha, filtroCanal, itemsPerPage]);

  // Helper date filter (horario Colombia America/Bogota)
  const filteredOrders = useMemo(() => {
    const todayStr = getColombiaDateISO();
    const yesterdayStr = addDaysColombiaISO(todayStr, -1);
    const weekStartStr = addDaysColombiaISO(todayStr, -6);

    return pedidos.filter((p) => {
      const hasSearch = Boolean(searchTerm && searchTerm.trim());

      const rawDate = p.fechaVenta || p.fecha;
      const orderDateStr = rawDate ? getColombiaDateISO(rawDate) : "";

      // 1. Date filter (anulado si hay búsqueda activa para permitir encontrar registros históricos)
      if (!hasSearch) {
        if (filtroFecha === "hoy" && orderDateStr !== todayStr) return false;
        if (filtroFecha === "ayer" && orderDateStr !== yesterdayStr) return false;
        if (filtroFecha === "semana" && (!orderDateStr || orderDateStr < weekStartStr)) return false;

        // 2. Channel filter (solo En Mesa o Domicilio según regla de negocio)
        if (filtroCanal !== "todos") {
          const ch = resolveOrderChannelInfo(p);
          if (filtroCanal === "En Mesa" && !ch.isMesa) return false;
          if (filtroCanal === "Domicilio" && !ch.isDelivery) return false;
        }
      }

            // 3. Search query multicriterio exacto en todas las columnas y detalles
      if (hasSearch) {
        const tokens = extractKitchenSearchTokens(p);
        return matchesSmartSearch(tokens, searchTerm);
      }

      return true;
    });
  }, [pedidos, filtroFecha, filtroCanal, searchTerm]);

  // Pagination slicing & numbers
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / itemsPerPage));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, filteredOrders.length);

  const paginatedOrders = useMemo(() => {
    return filteredOrders.slice(startIndex, endIndex);
  }, [filteredOrders, startIndex, endIndex]);

  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (validCurrentPage <= 3) {
        pages.push(1, 2, 3, 4, "...", totalPages);
      } else if (validCurrentPage >= totalPages - 2) {
        pages.push(1, "...", totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, "...", validCurrentPage - 1, validCurrentPage, validCurrentPage + 1, "...", totalPages);
      }
    }
    return pages;
  };

  // Quick Metrics for History
  const stats = useMemo(() => {
    const total = filteredOrders.length;
    const totalPlatillos = filteredOrders.reduce(
      (acc, p) => acc + (p.cantidad || (p.productos || []).reduce((s, i) => s + (i.cantidad || 1), 0)),
      0
    );
    return { total, totalPlatillos };
  }, [filteredOrders]);

  const todayColombiaStr = getColombiaDateISO();

  return (
    <div className="space-y-4 flex-1 flex flex-col">
      {/* ── Top Bar: Título y métricas del historial (sin botón duplicado de Volver) ── */}
      <div className="bg-white dark:bg-gray-900 p-4 rounded-2xl border border-gray-200/80 dark:border-gray-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/50 text-[#d2414c] dark:text-red-400 border border-red-100 dark:border-red-900/50 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-black text-gray-900 dark:text-gray-100 text-base">
              Historial de Comandas Despachadas
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
              Registro de órdenes entregadas y comandas listas de jornadas anteriores
            </p>
          </div>
        </div>

        {/* Stats Pills */}
        <div className="flex items-center gap-3 text-xs font-bold">
          <div className="px-3 py-1.5 bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800/60 rounded-xl text-green-700 dark:text-green-300 flex items-center gap-1.5">
            <CheckCheck className="w-4 h-4 text-green-600" />
            <span>
              Total Despachadas: <strong>{stats.total}</strong>
            </span>
          </div>
          <div className="px-3 py-1.5 bg-gray-100 dark:bg-gray-800 rounded-xl text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
            <UtensilsCrossed className="w-3.5 h-3.5 text-[#d2414c]" />
            <span>
              Platillos: <strong>{stats.totalPlatillos}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* ── Filters Strip ── */}
      <div className="bg-white dark:bg-gray-900 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-800 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 lg:max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar en historial por código, cliente o platillo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-gray-100 dark:bg-gray-800 border border-transparent focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-900 rounded-xl text-xs font-medium text-gray-800 dark:text-gray-200 placeholder-gray-400 outline-hidden transition"
          />
        </div>

        {/* Date Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          <span className="text-xs font-bold text-gray-400 flex items-center gap-1 mr-1">
            <Calendar className="w-3.5 h-3.5" />
            Fecha:
          </span>
          {[
            { id: "todos", label: "Todas" },
            { id: "hoy", label: "Hoy" },
            { id: "ayer", label: "Ayer" },
            { id: "semana", label: "Últimos 7 días" }
          ].map((df) => (
            <button
              key={df.id}
              type="button"
              onClick={() => setFiltroFecha(df.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                filtroFecha === df.id
                  ? "bg-[#d2414c] text-white shadow-2xs"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
              }`}
            >
              {df.label}
            </button>
          ))}
        </div>

        {/* Channel Filter (Regla de negocio: solo En Mesa y Domicilio) */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-bold text-gray-400 flex items-center gap-1 mr-1">
            <Filter className="w-3.5 h-3.5" />
            Canal:
          </span>
          {["todos", "En Mesa", "Domicilio"].map((canal) => (
            <button
              key={canal}
              type="button"
              onClick={() => setFiltroCanal(canal)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                filtroCanal === canal
                  ? "bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700"
              }`}
            >
              {canal === "todos" ? "Todos" : canal}
            </button>
          ))}
        </div>
      </div>

      {/* ── Table / List View of Orders ── */}
      {isLoading ? (
        <div className="p-8 sm:p-16 text-center bg-white dark:bg-gray-900 rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-xs flex-1 flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-3 border-[#d2414c] border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-xs text-gray-400 font-bold">Cargando historial...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-8 sm:p-16 text-center bg-white dark:bg-gray-900 rounded-3xl border-2 border-dashed border-gray-200 dark:border-gray-800 shadow-xs flex-1 flex flex-col items-center justify-center">
          <div className="w-16 h-16 rounded-full bg-green-50 dark:bg-green-950/30 text-green-600 flex items-center justify-center mx-auto mb-4">
            <CheckCheck className="w-8 h-8" />
          </div>
          <h3 className="font-black text-base text-gray-800 dark:text-gray-100">
            {searchTerm ? "No hay comandas que coincidan con la búsqueda" : "No hay comandas en este rango de historial"}
          </h3>
          <p className="text-xs text-gray-400 mt-1 max-w-md font-medium">
            Las comandas que sean completadas y despachadas en cocina se archivarán automáticamente en esta lista.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-xs overflow-hidden flex-1 flex flex-col">
          {/* Mobile / Tablet Cards (< lg) */}
          <div className="lg:hidden divide-y divide-gray-100 dark:divide-gray-800 flex-1">
            {paginatedOrders.map((ped) => {
              const orderId = ped.id || ped.idVenta;
              const isExpanded = Boolean(expandedOrders[orderId]);
              const items = Array.isArray(ped.productos) ? ped.productos : [];
              const channel = resolveOrderChannelInfo(ped);
              const mobileTimings = resolveOrderTimings(ped);
              const statusBadge = resolveHistorialStatusBadge(ped, todayColombiaStr, mobileTimings);
              const { timeStr, dateStr } = formatComandaDateAndTime(ped);

              return (
                <div key={orderId} className="p-4 space-y-3">
                  <div
                    onClick={() => toggleExpand(orderId)}
                    className="flex items-start justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-gray-900 dark:text-gray-100 font-mono">
                          {ped.codigo || `VEN-${orderId}`}
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          channel.isDelivery
                            ? "bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300"
                            : "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                        }`}>
                          {channel.isDelivery ? <Bike className="w-2.5 h-2.5" /> : <UtensilsCrossed className="w-2.5 h-2.5" />}
                          <span>{channel.badgeLabel}</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 flex-wrap">
                        <span className="inline-flex items-center gap-1 font-bold">
                          <User className="w-3.5 h-3.5 text-gray-400" />
                          {ped.cliente || ped.responsable || "Cliente Mostrador"}
                        </span>
                        {timeStr && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                            <Clock className="w-3 h-3 text-[#d2414c]" />
                            {timeStr}{dateStr ? ` · ${dateStr}` : ""}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={isExpanded ? "Ocultar platillos" : "Ver platillos"}
                      className="p-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-500 shrink-0"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4 text-[#d2414c]" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {items.slice(0, isExpanded ? items.length : 3).map((it, idx) => {
                      const parsed = parseKdsProductName(it);
                      return (
                        <div
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-bold max-w-full"
                        >
                          <span className="text-[#d2414c] font-black shrink-0">{it.cantidad}×</span>
                          <span className="truncate">{parsed.fullDisplayName}</span>
                          {isExpanded && onVerReceta && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onVerReceta(ped, it);
                              }}
                              className="ml-1 text-[10px] text-[#d2414c] underline font-black shrink-0 cursor-pointer"
                            >
                              Receta
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {!isExpanded && items.length > 3 && (
                      <span className="text-[11px] font-bold text-gray-400 self-center">+{items.length - 3} más</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black border ${
                      statusBadge.tone === "amber"
                        ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800"
                        : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                    }`}>
                      <Check className="w-3 h-3" />
                      {statusBadge.label}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReabrir(orderId);
                      }}
                      className="px-3 py-1.5 bg-amber-50 hover:bg-amber-500 text-amber-800 hover:text-white dark:bg-amber-950/40 dark:hover:bg-amber-600 dark:text-amber-200 dark:hover:text-white border border-amber-300 dark:border-amber-700 rounded-xl text-xs font-black transition cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reabrir</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (lg+) — sin scroll horizontal */}
          <div className="hidden lg:block w-full overflow-hidden flex-1">
            <table className="w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 text-[11px] font-black text-gray-400 uppercase tracking-wider">
                  <th className="py-3 px-3 w-[15%]">Comanda / Canal</th>
                  <th className="py-3 px-3 w-[15%]">Cliente</th>
                  <th className="py-3 px-3 w-[11%]">Fecha & Hora</th>
                  <th className="py-3 px-3 w-[34%]">Platillos Principales</th>
                  <th className="py-3 px-3 w-[14%] text-center">Estado & Tiempos</th>
                  <th className="py-3 px-3 w-[11%] text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs font-medium">
                {paginatedOrders.map((ped) => {
                  const orderId = ped.id || ped.idVenta;
                  const isExpanded = Boolean(expandedOrders[orderId]);
                  const items = Array.isArray(ped.productos) ? ped.productos : [];
                  const hotItems = items.filter((it) => !isKitchenDrinkItem(it));
                  const drinkItems = items.filter((it) => isKitchenDrinkItem(it));
                  const parsedNotes = parseKitchenOrderNotes(ped.observaciones);
                  const timings = resolveOrderTimings(ped);
                  const channel = resolveOrderChannelInfo(ped);
                  const statusBadge = resolveHistorialStatusBadge(ped, todayColombiaStr, timings);
                  const generalNote =
                    cleanKitchenItemNote(ped.observacionCocina) || cleanKitchenItemNote(parsedNotes.notaCliente);

                  // Date and time display (Colombia)
                  const { timeStr, dateStr } = formatComandaDateAndTime(ped);

                  return (
                    <Fragment key={orderId}>
                      <tr
                        onClick={() => toggleExpand(orderId)}
                        className={`hover:bg-gray-50/80 dark:hover:bg-gray-800/50 transition-colors group cursor-pointer ${
                          isExpanded ? "bg-slate-50/90 dark:bg-gray-800/50" : ""
                        }`}
                        title="Clic para desplegar todos los platillos a ancho completo"
                      >
                        {/* Code & Channel */}
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(orderId);
                              }}
                              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-400 hover:text-gray-600 transition cursor-pointer shrink-0"
                              title="Desplegar platillos de la comanda"
                            >
                              {isExpanded ? <ChevronUp className="w-4 h-4 text-[#d2414c]" /> : <ChevronDown className="w-4 h-4" />}
                            </button>
                            <div className="min-w-0">
                              <span className="font-black text-sm text-gray-900 dark:text-gray-100 block font-mono truncate">
                                {ped.codigo || `VEN-${orderId}`}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold mt-0.5 ${
                                  channel.isDelivery
                                    ? "bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300"
                                    : "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                                }`}
                              >
                                {channel.isDelivery ? (
                                  <Bike className="w-2.5 h-2.5 shrink-0" />
                                ) : (
                                  <UtensilsCrossed className="w-2.5 h-2.5 shrink-0" />
                                )}
                                <span className="truncate">{channel.badgeLabel}</span>
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Customer */}
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5 font-bold text-gray-800 dark:text-gray-200 min-w-0">
                            <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            <span className="truncate">{ped.cliente || ped.responsable || "Cliente Mostrador"}</span>
                          </div>
                        </td>

                        {/* Date & Time */}
                        <td className="py-3 px-3 text-gray-500 dark:text-gray-400 text-xs">
                          <div className="flex items-center gap-1 font-semibold text-gray-700 dark:text-gray-300 whitespace-nowrap">
                            <Clock className="w-3 h-3 text-[#d2414c] shrink-0" />
                            <span>{timeStr}</span>
                          </div>
                          {dateStr && <span className="text-[10.5px] text-gray-400 block">{dateStr}</span>}
                        </td>

                        {/* Products Summary (compact preview; full width grid opens below) */}
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1.5 items-center">
                            {items.slice(0, 3).map((it, idx) => {
                              const parsed = parseKdsProductName(it);
                              return (
                                <span
                                  key={idx}
                                  title={parsed.fullDisplayName}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-[11px] font-bold"
                                >
                                  <span className="text-[#d2414c] font-black shrink-0">{it.cantidad}×</span>
                                  <span className="truncate max-w-[210px]">{parsed.fullDisplayName}</span>
                                </span>
                              );
                            })}
                            {items.length > 3 && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-[10.5px] font-black">
                                +{items.length - 3} más
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Status & Timing Bar / Timeline por cada estado */}
                        <td className="py-3 px-3 text-center">
                          <div className="flex flex-col items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-black whitespace-nowrap ${
                              statusBadge.tone === "amber"
                                ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-800"
                                : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                            }`}>
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>{statusBadge.label}</span>
                            </span>

                            {/* Barra acumulativa con horas normalizadas (sin segundos inconsistentes) */}
                            <div className="flex flex-col items-stretch gap-0.5 bg-gray-50/90 dark:bg-gray-800/70 px-2 py-1 rounded-lg border border-gray-200/70 dark:border-gray-700/70 min-w-[128px] text-left">
                              {Array.isArray(timings.estadosAlcanzados) && timings.estadosAlcanzados.length > 0 ? (
                                timings.estadosAlcanzados.map((st) => (
                                  <div
                                    key={st.key}
                                    className={`flex items-center justify-between gap-1.5 text-[10px] font-mono leading-tight ${
                                      st.current
                                        ? "font-extrabold text-emerald-700 dark:text-emerald-300"
                                        : "font-semibold text-gray-500 dark:text-gray-400"
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-1">
                                      <Check className="w-2.5 h-2.5 text-emerald-500 shrink-0 stroke-[2.5]" />
                                      <span>{st.label}:</span>
                                    </span>
                                    <span>{normalizeShortClock(st.hora)}</span>
                                  </div>
                                ))
                              ) : (
                                <span className="text-[10px] font-mono font-semibold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                  <Clock className="w-2.5 h-2.5 text-gray-400" />
                                  <span>{timeStr || normalizeShortClock(timings.horaPedido) || "Despachado"}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Actions: Ver panorámico + Reabrir */}
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {onVerDetalle && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onVerDetalle(ped);
                                }}
                                title="Abrir vista panorámica completa"
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-blue-50 dark:bg-gray-800 dark:hover:bg-blue-950/50 text-slate-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 border border-slate-200 dark:border-gray-700 transition cursor-pointer shrink-0"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onReabrir(orderId);
                              }}
                              className="min-h-[38px] px-3 py-1.5 bg-amber-50 hover:bg-amber-500 text-amber-800 hover:text-white dark:bg-amber-950/40 dark:hover:bg-amber-600 dark:text-amber-200 dark:hover:text-white border border-amber-300 dark:border-amber-700 rounded-xl text-xs font-black transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                              title="Devolver comanda a cocina si el cliente solicitó cambios"
                            >
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                              <span>Reabrir</span>
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* ── DETALLE DESPLEGADO A ANCHO COMPLETO (100% DE LA TABLA EN GRILLA MULTI-COLUMNA) ── */}
                      {isExpanded && (
                        <tr className="bg-slate-50/95 dark:bg-gray-900/80">
                          <td colSpan={6} className="p-3.5 border-t border-slate-200/80 dark:border-gray-800">
                            <div className="space-y-2.5">
                              {/* Cabecera rápida del panel expandido */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-gray-300 inline-flex items-center gap-1.5">
                                    <Flame className="w-3.5 h-3.5 text-[#d2414c]" />
                                    <span>Detalle completo ({items.length} ítem{items.length === 1 ? "" : "s"})</span>
                                  </span>

                                  {generalNote && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-[11px] font-black">
                                      <FileText className="w-3 h-3 text-amber-700 dark:text-amber-300 shrink-0" />
                                      <span>{generalNote}</span>
                                    </span>
                                  )}

                                  {parsedNotes.direccion && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200 text-[11px] font-bold">
                                      <MapPin className="w-3 h-3 text-purple-600 shrink-0" />
                                      <span>{parsedNotes.direccion}</span>
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {onVerDetalle && (
                                    <button
                                      type="button"
                                      onClick={() => onVerDetalle(ped)}
                                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-700 dark:text-gray-200 hover:border-blue-400 hover:text-blue-600 text-[11px] font-black transition cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Vista panorámica</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => imprimirComanda(ped)}
                                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-700 dark:text-gray-200 hover:border-[#d2414c] hover:text-[#d2414c] text-[11px] font-black transition cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Printer className="w-3.5 h-3.5 text-[#d2414c]" />
                                    <span>Imprimir</span>
                                  </button>
                                </div>
                              </div>

                              {/* Grilla panorámica de platillos calientes (3-4 columnas = cero scroll en órdenes de 18 platos) */}
                              {hotItems.length > 0 && (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2">
                                  {hotItems.map((it, idx) => {
                                    const parsed = parseKdsProductName(it);
                                    const removed = extractRemovedIngredients(it);
                                    const adds = normalizeKitchenAdditions(it.adiciones);
                                    const rawNote =
                                      it.observaciones ||
                                      it.observacion ||
                                      it.especificaciones ||
                                      parsedNotes.productosObs.find((p) => p.nombre === it.nombre)?.obs ||
                                      "";
                                    const itemNote = cleanKitchenItemNote(rawNote, {
                                      productName: parsed.baseName,
                                      removedIngredients: removed
                                    });

                                    return (
                                      <div
                                        key={idx}
                                        className={`p-2.5 rounded-xl border bg-white dark:bg-gray-900 space-y-1.5 ${
                                          removed.length > 0
                                            ? "border-red-300 dark:border-red-800"
                                            : "border-slate-200 dark:border-gray-800"
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="flex items-start gap-1.5 min-w-0">
                                            <span className="px-1.5 py-0.5 rounded-md bg-[#d2414c] text-white text-[11px] font-black tabular-nums shrink-0">
                                              {it.cantidad}×
                                            </span>
                                            <div className="min-w-0">
                                              <p className="font-extrabold text-xs text-slate-900 dark:text-white leading-snug">
                                                {parsed.baseName}
                                              </p>
                                              {(parsed.variantLabel || it.esVarianteDeEvento) && (
                                                <div className="flex flex-wrap gap-1 mt-0.5">
                                                  {parsed.variantLabel && (
                                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 text-[10px] font-black">
                                                      <Layers className="w-2.5 h-2.5 shrink-0" />
                                                      {parsed.variantLabel}
                                                    </span>
                                                  )}
                                                  {it.esVarianteDeEvento && (
                                                    <EventoTag
                                                      size="xs"
                                                      label={it.eventoOrigenNombre ? it.eventoOrigenNombre : "Evento"}
                                                    />
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                          {onVerReceta && (
                                            <button
                                              type="button"
                                              onClick={() => onVerReceta(ped, it)}
                                              title="Ver receta"
                                              className="p-1 rounded-lg text-slate-400 hover:text-[#d2414c] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0 transition"
                                            >
                                              <BookOpen className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>

                                        {removed.length > 0 && (
                                          <div className="flex flex-wrap gap-1">
                                            {removed.map((rem, rIdx) => (
                                              <span
                                                key={rIdx}
                                                className="inline-flex items-center gap-1 text-[10px] font-black text-white bg-red-600 px-1.5 py-0.5 rounded uppercase"
                                              >
                                                <Ban className="w-2.5 h-2.5" />
                                                SIN {rem}
                                              </span>
                                            ))}
                                          </div>
                                        )}

                                        {adds.length > 0 && (
                                          <div className="flex flex-wrap gap-1">
                                            {adds.map((ad, aIdx) => (
                                              <span
                                                key={aIdx}
                                                className="text-[10px] font-extrabold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded"
                                              >
                                                + {ad.qty > 1 ? `${ad.qty}× ` : ""}{ad.name}
                                              </span>
                                            ))}
                                          </div>
                                        )}

                                        {Array.isArray(it.varianteCambios) && it.varianteCambios.length > 0 && (
                                          <div className="flex flex-wrap gap-1">
                                            {it.varianteCambios.map((vc, vcIdx) => (
                                              <span
                                                key={vcIdx}
                                                className="text-[10px] font-bold text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.5 rounded"
                                              >
                                                {formatInlineKitchenUnits(vc.texto || vc.insumoNombre)}
                                              </span>
                                            ))}
                                          </div>
                                        )}

                                        {itemNote && (
                                          <p className="text-[10.5px] font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-1 rounded-lg leading-snug">
                                            {itemNote}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Tira compacta de bebidas si existen */}
                              {drinkItems.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-black uppercase text-sky-700 dark:text-sky-300 mr-1">
                                    <CupSoda className="w-3.5 h-3.5" />
                                    Bebidas:
                                  </span>
                                  {drinkItems.map((it, idx) => {
                                    const parsed = parseKdsProductName(it);
                                    return (
                                      <span
                                        key={idx}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-[11px] font-bold"
                                      >
                                        <span className="font-black text-sky-700 dark:text-sky-300">{it.cantidad}×</span>
                                        <span>{parsed.fullDisplayName}</span>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ── Pagination Footer ── */}
          <div className="bg-gray-50/70 dark:bg-gray-800/50 px-4 py-3 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            {/* Left: Items per page selector & Total count */}
            <div className="flex flex-wrap items-center gap-3 text-gray-500 dark:text-gray-400">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-gray-600 dark:text-gray-300">Mostrar:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl font-bold text-gray-800 dark:text-gray-200 text-xs focus:ring-2 focus:ring-[#d2414c] outline-hidden cursor-pointer"
                >
                  <option value={5}>5 comandas</option>
                  <option value={8}>8 comandas</option>
                  <option value={15}>15 comandas</option>
                  <option value={25}>25 comandas</option>
                  <option value={50}>50 comandas</option>
                </select>
              </div>
              <span className="hidden sm:inline text-gray-300 dark:text-gray-700">|</span>
              <span>
                Mostrando <strong className="text-gray-800 dark:text-gray-200">{filteredOrders.length === 0 ? 0 : startIndex + 1}</strong> a{" "}
                <strong className="text-gray-800 dark:text-gray-200">{endIndex}</strong> de{" "}
                <strong className="text-gray-800 dark:text-gray-200">{filteredOrders.length}</strong> comandas
              </span>
            </div>

            {/* Right: Page Navigation Buttons */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={validCurrentPage === 1}
                className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                title="Primera página"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={validCurrentPage === 1}
                className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                title="Página anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Numbered Buttons */}
              <div className="flex items-center gap-1">
                {getPageNumbers().map((pageNum, idx) =>
                  pageNum === "..." ? (
                    <span key={`dots-${idx}`} className="px-1.5 text-gray-400 font-bold select-none">
                      ...
                    </span>
                  ) : (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`min-w-[28px] h-7 px-2 rounded-xl text-xs font-black transition cursor-pointer ${
                        validCurrentPage === pageNum
                          ? "bg-[#d2414c] text-white shadow-2xs"
                          : "hover:bg-white dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {pageNum}
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={validCurrentPage >= totalPages}
                className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                title="Página siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={validCurrentPage >= totalPages}
                className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                title="Última página"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

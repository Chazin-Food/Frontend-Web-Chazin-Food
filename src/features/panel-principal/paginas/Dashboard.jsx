import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { isResaleInventoryItem, getUnitShortLabel } from "@/shared/utils/unitUtils";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  ShoppingCart,
  Users,
  Package,
  DollarSign,
  AlertCircle,
  Settings,
  ChevronRight,
  Zap,
  CheckCircle2,
  Calendar,
  Layers,
  Clock,
  Star,
  MessageSquare,
  Heart,
  RotateCcw,
  BarChart3,
  Globe,
  Store,
  X
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell
} from "recharts";
import { useDashboardStats } from "../hooks/useDashboardStats";
import { formatDateSafe, formatTime12h, getColombiaDateISO, parseDateOnlySafe } from "@/shared/utils/dateUtils";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/shared/utils/privilegiosUtils";
import { HelpTooltip } from "@/shared/components/ui/HelpTooltip";
import { apiClient } from "@/shared/api/apiClient";

function StatVariation({ value, label = "vs mes anterior" }) {
  const num = Number(value || 0);
  if (num > 0) {
    return (
      <p className="text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1">
        <TrendingUp className="w-3.5 h-3.5 shrink-0" />
        <span>+{num}% {label}</span>
      </p>
    );
  }
  if (num < 0) {
    return (
      <p className="text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1">
        <TrendingDown className="w-3.5 h-3.5 shrink-0" />
        <span>{num}% {label}</span>
      </p>
    );
  }
  return (
    <p className="text-gray-500 dark:text-gray-400 text-xs font-medium flex items-center gap-1">
      <Minus className="w-3.5 h-3.5 shrink-0" />
      <span>0% {label}</span>
    </p>
  );
}

function useDarkMode() {
  const [isDark, setIsDark] = useState(
    typeof document !== "undefined" && document.documentElement.classList.contains("dark")
  );
  useEffect(() => {
    const obs = new MutationObserver(
      () => setIsDark(document.documentElement.classList.contains("dark"))
    );
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return isDark;
}

const defaultVentasData = [];
const defaultProductosPopulares = [];
const defaultAlertasStock = [];

const quickAccess = [
  {
    icon: ShoppingCart,
    label: "Compras",
    sub: "Gestión de insumos",
    to: "/compras/gestion",
    iconBg: "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-gray-700"
  },
  {
    icon: TrendingUp,
    label: "Ventas",
    sub: "Gestión comercial",
    to: "/ventas/gestion-ventas",
    iconBg: "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-gray-700"
  },
  {
    icon: Users,
    label: "Usuarios",
    sub: "Administrar accesos",
    to: "/configuracion/usuarios",
    iconBg: "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-gray-700"
  },
  {
    icon: Settings,
    label: "Configuración",
    sub: "Roles y permisos",
    to: "/configuracion/roles",
    iconBg: "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-gray-700"
  }
];

function CustomProductoTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload || {};
    const nombre = data.nombreLimpio || data.nombre || "Producto";
    const qty = Number(data.ventas || payload[0].value || 0);
    const unitPrice = Number(data.precioUnitario || 0);
    const totalVentas = Number(data.ingresos || (qty * unitPrice) || 0);
    const pct = data.porcentaje || 0;

    return (
      <div className="bg-white dark:bg-gray-800 border border-gray-150 dark:border-gray-700 p-3.5 rounded-2xl shadow-xl text-xs space-y-1 animate-in fade-in duration-150 min-w-[210px]">
        <p className="font-extrabold text-gray-900 dark:text-gray-100 text-sm leading-snug">
          {nombre}
        </p>
        <p className="font-extrabold text-[#3d9a72] text-sm">
          Unidades vendidas: {qty} {qty === 1 ? "unidad" : "unidades"}
        </p>
        {totalVentas > 0 && (
          <p className="font-bold text-teal-600 dark:text-teal-400 text-xs">
            Total facturado: ${totalVentas.toLocaleString("es-CO")} COP
          </p>
        )}
        {unitPrice > 0 && (
          <p className="text-gray-600 dark:text-gray-300 text-xs font-medium">
            Precio unitario: ${unitPrice.toLocaleString("es-CO")} COP c/u
          </p>
        )}
        {pct > 0 && (
          <p className="text-amber-600 dark:text-amber-400 text-xs font-semibold">
            Representación: {pct}% de los platos vendidos
            {Number(data.porcentajeIngresos || 0) > 0 ? ` · ${data.porcentajeIngresos}% de ingresos` : ""}
          </p>
        )}
      </div>
    );
  }
  return null;
}

export function Dashboard() {
  const isDark = useDarkMode();
  const { user } = useAuth();
  const canViewDevoluciones = hasPrivilege(user, "Devoluciones", "ver");

  useEffect(() => {
    if (hasPrivilege(user, "Insumos", "ver")) {
      apiClient.get("/insumos", { params: { limit: 1 } }).catch(() => {});
    }
  }, [user]);
  const {
    stats,
    ventasChart,
    productosPopulares,
    alertasStock,
    ventasRecientes,
    devolucionesPendientes,
    comentariosObservaciones,
    loading,
    periodo,
    setPeriodo,
    year,
    selectYear,
    currentColombiaYear,
    startDate,
    endDate,
    applyCustomDateRange
  } = useDashboardStats();
  const todayISO = getColombiaDateISO();
  const isCustomRangeActive = periodo === "personalizado" && Boolean(startDate || endDate);
  const isPastYearActive = periodo === "este_ano" && year !== currentColombiaYear;
  const pendingDevoluciones = Array.isArray(devolucionesPendientes) ? devolucionesPendientes : [];

  const axisColor = isDark ? "#e0ecf8" : "#374151";
  const axisColorMuted = isDark ? "#b8cde0" : "#706869";
  const comprasColor = isDark ? "#9a9ca8" : "#7f7678";
  const ventasColor = isDark ? "#ee8a94" : "#d2414c";
  const tooltipStyle = {
    borderRadius: "12px",
    border: "none",
    boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.15)",
    backgroundColor: isDark ? "#1f2937" : "#ffffff",
    color: isDark ? "#f3f4f6" : "#111827",
    padding: "10px 14px"
  };
  const tooltipLabelStyle = { color: isDark ? "#f3f4f6" : "#111827", fontWeight: 700 };
  const tooltipItemStyle = { color: isDark ? "#e5e7eb" : "#374151" };

  const finalVentasData = Array.isArray(ventasChart) && ventasChart.length > 0 ? ventasChart : defaultVentasData;
  const finalPopulares = Array.isArray(productosPopulares) && productosPopulares.length > 0 ? productosPopulares : defaultProductosPopulares;

  const totalPopularesUnidades = finalPopulares.reduce((acc, p) => acc + (Number(p.ventas || p.cantidad) || 0), 0);

  const enrichedPopulares = finalPopulares
    .map((p) => {
      const cleanName = (p.nombre || "").replace(/\s*\(.*?\)/g, "").replace(/\s*-\s*base/i, "").trim();
      const qty = Number(p.ventas || p.cantidad || 0);

      const unitPrice = Number(p.precioUnitario || 0);
      const totalIngresos = Number(p.ingresos > 0 ? p.ingresos : (qty * unitPrice));
      const backendPct = Number(p.porcentaje);
      const pct = Number.isFinite(backendPct) && backendPct > 0
        ? backendPct
        : (totalPopularesUnidades > 0 ? Number(((qty / totalPopularesUnidades) * 100).toFixed(1)) : 0);

      return {
        ...p,
        nombreLimpio: cleanName,
        nombreShort: cleanName,
        ventas: qty,
        precioUnitario: unitPrice,
        ingresos: totalIngresos,
        porcentaje: pct
      };
    })
    .sort((a, b) => {
      if (b.ventas !== a.ventas) return b.ventas - a.ventas;
      if (b.porcentaje !== a.porcentaje) return b.porcentaje - a.porcentaje;
      return (b.ingresos || 0) - (a.ingresos || 0);
    });

  // Ticks para el eje X en unidades enteras (0, 1, 2, 3...) sin decimales
  const maxVentas = Math.max(1, ...enrichedPopulares.map(p => Number(p.ventas) || 0));
  const xAxisTicks = (() => {
    if (maxVentas <= 6) {
      return Array.from({ length: maxVentas + 1 }, (_, i) => i);
    }
    const step = Math.ceil(maxVentas / 5);
    const ticks = [];
    for (let i = 0; i <= maxVentas; i += step) {
      ticks.push(i);
    }
    if (ticks[ticks.length - 1] < maxVentas) {
      ticks.push(ticks[ticks.length - 1] + step);
    }
    return ticks;
  })();
  const maxTick = xAxisTicks[xAxisTicks.length - 1] || maxVentas;

  // Filtrar estrictamente comandas en cola, preparación o ventas online pendientes de aprobación (nada de listos ni entregados)
  const platosEnCurso = (Array.isArray(ventasRecientes) ? ventasRecientes : []).filter((v) => {
    const st = String(v.estado || '').toLowerCase().trim();
    const stEnt = String(v.estadoEntrega || '').toLowerCase().trim();
    const stAprob = String(v.estadoAprobacion || '').toLowerCase().trim();

    // Excluir órdenes listas, entregadas, completadas, canceladas o rechazadas
    if (st.includes('list') || stEnt.includes('list')) return false;
    if (st.includes('complet') || st.includes('entreg') || st.includes('despach')) return false;
    if (stEnt.includes('complet') || stEnt.includes('entreg') || stEnt.includes('despach') || stEnt.includes('camino')) return false;
    if (st.includes('anul') || st.includes('cancel') || stEnt.includes('cancel') || stAprob.includes('rechaz')) return false;

    // Solo aceptar: cola, preparación, cocina, o ventas online pendientes de aprobación
    const isEnCola = st.includes('cola') || stEnt.includes('cola') || st.includes('pendiente') || stEnt.includes('pend');
    const isPreparacion = st.includes('prepar') || stEnt.includes('prepar') || st.includes('cocina') || st.includes('produc');
    const isOnlinePendienteAprobacion = (
      (v.tipoVenta === 'Online' || v.origen === 'ONLINE' || v.origenNombre === 'Venta Online') &&
      (stAprob.includes('pend') || v.pagoAprobado === false || st.includes('pend'))
    );

    return isEnCola || isPreparacion || isOnlinePendienteAprobacion;
  });

  const finalAlertas = Array.isArray(alertasStock) && alertasStock.length > 0 ? alertasStock : defaultAlertasStock;
  const totalAlertasCocina = Number(stats.insumosBajoStock || 0);
  const totalAlertasReventa = Number(stats.productosReventaBajoStock || 0);
  const totalAlertasStock = Math.max(
    Number(stats.insumosBajoStock || 0) + totalAlertasReventa,
    Number(stats.alertasStockTotal || 0),
    finalAlertas.length
  );

  // Balance Operativo (Ventas - Compras en COP) con escala equilibrada alrededor de $0
  const balanceOperativoData = finalVentasData.map((row) => {
    const ventasVal = Number(row.ventas || 0);
    const comprasVal = Number(row.compras || 0);
    return {
      mes: row.mes,
      ventas: ventasVal,
      compras: comprasVal,
      balance: ventasVal - comprasVal
    };
  });
  const balanceResumenPeriodo = balanceOperativoData.reduce(
    (acc, item) => ({
      ventas: acc.ventas + item.ventas,
      compras: acc.compras + item.compras,
      balance: acc.balance + item.balance
    }),
    { ventas: 0, compras: 0, balance: 0 }
  );
  const balanceNetoAcumulado = balanceResumenPeriodo.balance;
  const balanceAxisConfig = (() => {
    const vals = balanceOperativoData.map((d) => d.balance);
    const maxPos = Math.max(0, ...vals);
    const minNeg = Math.min(0, ...vals);
    const absMax = Math.max(Math.abs(maxPos), Math.abs(minNeg));
    if (absMax === 0) {
      return { domain: [0, 100000], ticks: [0, 50000, 100000], hasNegative: false };
    }
    const rawStep = absMax / 2;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const niceStep = Math.ceil(rawStep / magnitude) * magnitude;
    const niceLimit = niceStep * 2;
    if (minNeg < 0 && maxPos === 0) {
      return {
        domain: [-niceLimit, niceStep],
        ticks: [-niceLimit, -niceStep, 0, niceStep],
        hasNegative: true
      };
    }
    if (minNeg < 0 && maxPos > 0) {
      return {
        domain: [-niceLimit, niceLimit],
        ticks: [-niceLimit, -niceStep, 0, niceStep, niceLimit],
        hasNegative: true
      };
    }
    return {
      domain: [0, niceLimit],
      ticks: [0, niceStep, niceLimit],
      hasNegative: false
    };
  })();

  // Distribución exacta de pedidos por canal sobre TODAS las ventas válidas del período (Punto Físico vs Online/Domicilio)
  const canalesPedidosData = (() => {
    const canales = stats?.canalesPedidos;
    if (!canales || typeof canales !== "object") return [];
    const pfPedidos = Number(canales.puntoFisico?.pedidos || 0);
    const pfIngresos = Number(canales.puntoFisico?.ingresos || 0);
    const onPedidos = Number(canales.onlineDomicilio?.pedidos || 0);
    const onIngresos = Number(canales.onlineDomicilio?.ingresos || 0);
    const total = pfPedidos + onPedidos;
    if (total === 0) return [];
    const onlinePct = Number.isFinite(Number(canales.onlineDomicilio?.porcentaje))
      ? Number(canales.onlineDomicilio.porcentaje)
      : Math.round((onPedidos / total) * 100);
    const fisicoPct = Number.isFinite(Number(canales.puntoFisico?.porcentaje))
      ? Number(canales.puntoFisico.porcentaje)
      : (100 - onlinePct);
    return [
      {
        name: "Punto Físico / Mesa",
        value: pfPedidos,
        ingresos: pfIngresos,
        pct: pfPedidos > 0 ? fisicoPct : 0,
        color: "#5d82a8"
      },
      {
        name: "Online / Domicilio",
        value: onPedidos,
        ingresos: onIngresos,
        pct: onPedidos > 0 ? onlinePct : 0,
        color: "#3d9a72"
      }
    ].filter((d) => d.value > 0);
  })();
  const totalPedidosCanales = canalesPedidosData.reduce((acc, d) => acc + d.value, 0);

  const periods = [
    { id: "hoy", label: "Hoy" },
    { id: "7_dias", label: "7 días" },
    { id: "este_mes", label: "Este mes" },
    { id: "este_ano", label: "Este año" },
    { id: "todos", label: "Histórico" }
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 bg-[#faf8f8] dark:bg-gray-950 min-h-full">
      <div className="max-w-[1600px] mx-auto space-y-6">

      {/* ── Header + Barra de Filtros Reorganizada (2 niveles limpios, sin cortes raros) ── */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-[26px] font-extrabold text-gray-900 dark:text-gray-100 tracking-tight">
                Panel de Control
              </h1>
              <HelpTooltip
                title="Panel de Control"
                content="Filtra por período, año o rango de fechas para recalcular ventas, balance operativo, productos más vendidos y canales de atención."
              />
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Indicadores financieros, operación en vivo y analítica comercial
            </p>
          </div>

          {/* Selector de Período Rápido (Segmented Control limpio) */}
          <div className="bg-white dark:bg-gray-900 p-1 rounded-xl border border-gray-200/85 dark:border-gray-800 shadow-[0_1px_2px_rgba(28,25,26,0.03)] inline-flex items-center gap-0.5 overflow-x-auto no-scrollbar max-w-full self-start lg:self-auto">
            {periods.map((p) => {
              const isSelected = p.id === "este_ano"
                ? (periodo === "este_ano" && year === currentColombiaYear)
                : periodo === p.id;
              return (
                <button
                  key={p.id}
                  id={`filter-periodo-${p.id}`}
                  type="button"
                  onClick={() => setPeriodo(p.id)}
                  aria-pressed={isSelected}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "bg-[#d2414c] text-white shadow-2xs"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100/80 dark:hover:bg-gray-800"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-barra dedicada para Año y Rango Personalizado (alineada a izquierda y derecha) */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/80 dark:border-gray-800 px-3.5 py-2.5 shadow-[0_1px_2px_rgba(28,25,26,0.02)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Izquierda: Selector de Año */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border transition-colors ${
              isPastYearActive
                ? "bg-[#fff7f7] dark:bg-rose-950/30 border-[#fbdce0] dark:border-rose-900/50"
                : "bg-[#faf8f8] dark:bg-gray-800 border-gray-200/80 dark:border-gray-700"
            }`}>
              <Calendar className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300 shrink-0" />
              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">Año</span>
              <select
                id="select-filter-year"
                value={year}
                onChange={(e) => selectYear(Number(e.target.value))}
                aria-label="Filtrar por año"
                className="bg-transparent text-xs font-bold text-gray-800 dark:text-gray-100 pr-1 border-0 outline-none cursor-pointer"
              >
                {[currentColombiaYear, currentColombiaYear - 1, currentColombiaYear - 2, currentColombiaYear - 3].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <span className="text-[11px] text-gray-400 dark:text-gray-500 hidden md:inline">
              {isCustomRangeActive
                ? (startDate && endDate
                    ? `Rango: ${formatDateSafe(startDate)} — ${formatDateSafe(endDate)}`
                    : startDate
                      ? `Desde ${formatDateSafe(startDate)}`
                      : `Hasta ${formatDateSafe(endDate)}`)
                : isPastYearActive
                  ? `Vista activa: Año ${year}`
                  : `Vista activa: ${periods.find((p) => p.id === periodo)?.label || "Este mes"}`}
            </span>
            {loading && (
              <span className="text-[11px] font-medium text-[#bf3742] dark:text-rose-300 animate-pulse">
                Actualizando...
              </span>
            )}
          </div>

          {/* Derecha: Selector de Rango de Fechas Exactas (Desde / Hasta) */}
          <div
            className={`flex flex-wrap items-center gap-2 rounded-xl transition-colors ${
              isCustomRangeActive ? "bg-[#fff7f7] dark:bg-rose-950/30 px-2.5 py-1 border border-[#fbdce0] dark:border-rose-900/50" : ""
            }`}
          >
            <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider hidden xl:inline mr-0.5">
              Rango
            </span>
            <div className="inline-flex items-center gap-1.5">
              <label htmlFor="dashboard-date-start" className="text-[11px] font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                Desde
              </label>
              <input
                id="dashboard-date-start"
                type="date"
                value={startDate}
                max={endDate || todayISO}
                onChange={(e) => applyCustomDateRange(e.target.value, endDate)}
                className="bg-[#faf8f8] dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200 border border-gray-200/90 dark:border-gray-700 rounded-lg px-2.5 py-1 outline-none focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-800"
              />
            </div>
            <span className="text-gray-300 dark:text-gray-700 text-xs hidden sm:inline">—</span>
            <div className="inline-flex items-center gap-1.5">
              <label htmlFor="dashboard-date-end" className="text-[11px] font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                Hasta
              </label>
              <input
                id="dashboard-date-end"
                type="date"
                value={endDate}
                min={startDate || undefined}
                max={todayISO}
                onChange={(e) => applyCustomDateRange(startDate, e.target.value)}
                className="bg-[#faf8f8] dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200 border border-gray-200/90 dark:border-gray-700 rounded-lg px-2.5 py-1 outline-none focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-800"
              />
            </div>
            {isCustomRangeActive && (
              <button
                type="button"
                onClick={() => setPeriodo("este_mes")}
                title="Limpiar rango personalizado"
                aria-label="Limpiar rango personalizado"
                className="p-1 rounded-lg text-[#bf3742] hover:bg-[#feeff0] dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Mobile Quick Access (solo móviles) ── */}
      <div className="lg:hidden">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Acceso Rápido</h2>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {quickAccess.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="bg-white dark:bg-gray-900 rounded-2xl p-4 shadow-2xs border border-gray-200/80 dark:border-gray-800 flex flex-col gap-2.5 active:scale-95 transition-transform"
            >
              <div className={`${item.iconBg} w-9 h-9 rounded-xl flex items-center justify-center shrink-0`}>
                <item.icon className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-gray-800 dark:text-gray-100 text-sm">{item.label}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{item.sub}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* ── SECCIÓN 1: RESUMEN FINANCIERO (4 KPIs ejecutivos equilibrados) ── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500">
            Resumen Financiero
          </h2>
        </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        {/* 1. Total de Ventas (COP) - Ítem 31 y 30 */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 border-t-2 border-t-[#e5636b] p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider block mb-1.5">
                Total de ventas (COP)
              </span>
              <span
                title={`$${Number(stats.totalVentasGlobal ?? stats.ventasTotal ?? 0).toLocaleString("es-CO")} COP`}
                className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-gray-100 block tracking-tight leading-tight break-words tabular-nums"
              >
                ${Number(stats.totalVentasGlobal ?? stats.ventasTotal ?? 0).toLocaleString("es-CO")} <span className="text-xs font-semibold text-gray-400 dark:text-gray-500">COP</span>
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#fff7f7] dark:bg-rose-950/35 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 stroke-[2.2]" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800/80 flex flex-wrap items-center justify-between gap-1 text-xs">
            {Number(stats.totalReembolsosGlobal || 0) > 0 ? (
              <span
                className="text-[11px] font-medium text-gray-500 dark:text-gray-400 tabular-nums"
                title={`Ventas brutas: $${Number(stats.totalVentasBrutasGlobal || 0).toLocaleString("es-CO")} · Reembolsos aprobados: -$${Number(stats.totalReembolsosGlobal || 0).toLocaleString("es-CO")}`}
              >
                Bruto ${Number(stats.totalVentasBrutasGlobal || 0).toLocaleString("es-CO")} ·{" "}
                <span className="text-[#bf3742] dark:text-rose-300 font-semibold">
                  -${Number(stats.totalReembolsosGlobal || 0).toLocaleString("es-CO")} reemb.
                </span>
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md text-[11px]">
                COP Neto Oficial
              </span>
            )}
            <span className="text-gray-400 dark:text-gray-500 font-medium text-[11px]">Acumulado neto</span>
          </div>
        </div>

        {/* 2. Ventas del Período / Mes (COP) - Ítem 30 */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider block mb-1.5">
                Ventas Netas del Período
              </span>
              <span
                title={`Neto: $${Number(stats.ventasTotal || 0).toLocaleString("es-CO")} COP${Number(stats.reembolsosPeriodo || 0) > 0 ? ` (Bruto $${Number(stats.ventasBrutasPeriodo || 0).toLocaleString("es-CO")} - Reembolsos $${Number(stats.reembolsosPeriodo || 0).toLocaleString("es-CO")})` : ""}`}
                className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-gray-100 block tracking-tight leading-tight break-words tabular-nums"
              >
                ${Number(stats.ventasTotal || 0).toLocaleString("es-CO")} <span className="text-xs font-semibold text-gray-400 dark:text-gray-500">COP</span>
              </span>
              {Number(stats.reembolsosPeriodo || 0) > 0 && (
                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mt-1 tabular-nums">
                  Bruto ${Number(stats.ventasBrutasPeriodo || 0).toLocaleString("es-CO")} ·{" "}
                  <span className="text-[#bf3742] dark:text-rose-300 font-semibold">
                    Reemb. -${Number(stats.reembolsosPeriodo || 0).toLocaleString("es-CO")}
                  </span>
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#faf8f8] dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4 stroke-[2.2]" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800/80 flex items-center justify-between text-xs">
            <StatVariation value={stats.ventasVariacion} label={stats.labelVariacion} />
            <span className="text-gray-400 dark:text-gray-500 font-medium text-[11px]">COP</span>
          </div>
        </div>

        {/* 3. Pedidos del Período */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider block mb-1.5">
                Pedidos del Período
              </span>
              <span className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-gray-100 block tracking-tight truncate tabular-nums">
                {Number(stats.pedidosTotal || 0).toLocaleString("es-CO")}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#faf8f8] dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 flex items-center justify-center shrink-0">
              <ShoppingCart className="w-4 h-4 stroke-[2.2]" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800/80 flex items-center justify-between text-xs gap-2">
            <StatVariation value={stats.pedidosVariacion} label={stats.labelVariacion} />
            {stats.frecuenciaVentas !== undefined && (
              <span className="text-gray-600 dark:text-gray-300 font-semibold bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700 px-2 py-0.5 rounded-md flex items-center gap-1 text-[11px] whitespace-nowrap">
                <Zap className="w-3 h-3 text-gray-400 shrink-0" />
                <span>{Number(stats.frecuenciaVentas || 0).toFixed(1)} / día</span>
              </span>
            )}
          </div>
        </div>

        {/* 4. Ticket Promedio & Rentabilidad por Orden */}
        {(() => {
          const ventasPer = Number(stats.ventasTotal || 0);
          const pedidosPer = Number(stats.pedidosTotal || 0);
          const ticketPromedioReal =
            stats.ticketPromedio !== undefined && Number(stats.ticketPromedio) > 0
              ? Number(stats.ticketPromedio)
              : pedidosPer > 0
                ? Math.round(ventasPer / pedidosPer)
                : 0;
          const totalVentasChart = balanceOperativoData.reduce((acc, r) => acc + Number(r.ventas || 0), 0);
          const totalComprasChart = balanceOperativoData.reduce((acc, r) => acc + Number(r.compras || 0), 0);
          const margenPct =
            stats.margenOperativoPct !== undefined && stats.ventasTotal > 0
              ? Number(stats.margenOperativoPct)
              : totalVentasChart > 0
                ? Number((((totalVentasChart - totalComprasChart) / totalVentasChart) * 100).toFixed(1))
                : 0;
          const ticketVar =
            stats.ticketVariacion !== undefined
              ? Number(stats.ticketVariacion)
              : 0;

          return (
            <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider truncate">
                      Ticket Promedio / Orden
                    </span>
                    <HelpTooltip
                      title="Ticket Promedio y Margen"
                      content="Mide cuánto gasta en promedio cada cliente por pedido (Ventas ÷ Pedidos) y el margen bruto frente a compras de insumos. Si baja, activa combos, bebidas familiares (2.5L) o adiciones sugeridas en el carrito."
                    />
                  </div>
                  <span
                    title={`$${ticketPromedioReal.toLocaleString("es-CO")} COP por pedido`}
                    className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-gray-100 block tracking-tight leading-tight break-words tabular-nums"
                  >
                    ${ticketPromedioReal.toLocaleString("es-CO")}{" "}
                    <span className="text-xs font-semibold text-gray-400 dark:text-gray-500">COP</span>
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#faf8f8] dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4 stroke-[2.2]" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800/80 flex items-center justify-between text-xs gap-2">
                <StatVariation value={ticketVar} label={stats.labelVariacion || "vs período ant."} />
                <span
                  title="Margen bruto operativo estimado (Ventas menos Compras de insumos)"
                  className={`font-semibold px-2 py-0.5 rounded-md text-[11px] whitespace-nowrap tabular-nums ${
                    margenPct >= 25
                      ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40"
                      : margenPct >= 0
                        ? "text-gray-600 dark:text-gray-300 bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700"
                        : "text-[#bf3742] dark:text-rose-300 bg-[#fff7f7] dark:bg-rose-950/40"
                  }`}
                >
                  Margen {margenPct}%
                </span>
              </div>
            </div>
          );
        })()}

      </div>
      </section>

      {/* ── SECCIÓN 2: OPERACIÓN EN TIEMPO REAL (Devoluciones + Stock Crítico + Cocina en Vivo) ── */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500">
            Operación en Tiempo Real
          </h2>
        </div>

      {/* Solicitudes de Devolución Pendientes por Revisión (renderizado estrictamente condicional) */}
      {pendingDevoluciones.length > 0 && (
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/85 dark:border-gray-800 border-l-4 border-l-[#e5636b] p-4 sm:p-5 min-w-0 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border bg-[#fff7f7] dark:bg-rose-950/35 text-[#d2414c] dark:text-rose-300 border-[#fbdce0] dark:border-rose-900/50">
                <RotateCcw className="w-4 h-4 stroke-[2.1]" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base leading-tight">
                  Solicitudes de Devolución en Espera de Revisión
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Haz clic en una solicitud para abrirla directamente en Devoluciones y gestionarla
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#bf3742] dark:text-rose-200 bg-[#fff7f7] dark:bg-rose-950/50 px-2.5 py-1 rounded-full border border-[#fbdce0] dark:border-rose-800/60 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[#e5636b]" />
                <span>
                  {pendingDevoluciones.length}{" "}
                  {pendingDevoluciones.length === 1 ? "pendiente" : "pendientes"}
                </span>
              </span>
              {canViewDevoluciones && (
                <Link
                  to="/ventas/devoluciones?estado=PENDIENTE"
                  className="text-xs text-[#bf3742] dark:text-rose-300 inline-flex items-center gap-0.5 hover:underline font-semibold whitespace-nowrap"
                >
                  <span>Ver todas</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>

          <div
            className={`grid grid-cols-1 ${pendingDevoluciones.length > 1 ? "lg:grid-cols-2" : ""} gap-3 max-h-[260px] overflow-y-auto custom-modal-scrollbar pr-1`}
          >
            {pendingDevoluciones.map((dev, idx) => {
              const idDev = dev.idDevolucion || dev.id;
              const codigoDev = dev.codigoDevolucion || `DEV-${String(idDev || 0).padStart(4, "0")}`;
              const codigoVen = dev.codigoVenta || (dev.idVenta ? `VEN-${String(dev.idVenta).padStart(4, "0")}` : "");
              const clienteLabel = dev.clienteNombre || "Cliente General";
              const valorDev = Number(dev.valorDevuelto || 0);
              const parsedDevDate = dev.fecha ? parseDateOnlySafe(dev.fecha) : null;
              const fechaTexto = parsedDevDate
                ? `${parsedDevDate.toLocaleDateString("es-CO", {
                    timeZone: "America/Bogota",
                    day: "2-digit",
                    month: "short"
                  })} · ${formatTime12h(dev.fecha)}`
                : (dev.fechaFormatted || "");

              const cardInner = (
                <>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="font-extrabold text-xs sm:text-sm text-gray-900 dark:text-gray-100 whitespace-nowrap shrink-0">
                        {codigoDev}
                      </span>
                      {codigoVen && (
                        <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-900 px-2 py-0.5 rounded-full border border-gray-200/80 dark:border-gray-700 whitespace-nowrap shrink-0">
                          {codigoVen}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 whitespace-nowrap shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#e5636b]" />
                        <span>Pendiente por revisión</span>
                      </span>
                    </div>
                    {fechaTexto && (
                      <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 whitespace-nowrap shrink-0">
                        {fechaTexto}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs min-w-0 overflow-hidden">
                        <span
                          className="font-bold text-gray-800 dark:text-gray-100 truncate min-w-0"
                          title={clienteLabel}
                        >
                          {clienteLabel}
                        </span>
                        <span className="text-gray-300 dark:text-gray-600 shrink-0">·</span>
                        <span
                          className="text-[#bf3742] dark:text-rose-300 font-semibold truncate shrink-0 max-w-[55%]"
                          title={dev.motivo}
                        >
                          {dev.motivo}
                        </span>
                      </div>
                      <p
                        className="text-[11px] text-gray-500 dark:text-gray-400 truncate"
                        title={`${dev.tipoResolucion || ""}${dev.productosResumen ? ` · ${dev.productosResumen}` : ""}`}
                      >
                        <span className="font-semibold text-gray-600 dark:text-gray-300">{dev.tipoResolucion}</span>
                        {dev.productosResumen ? ` · ${dev.productosResumen}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right hidden sm:block">
                        {valorDev > 0 ? (
                          <>
                            <p className="font-extrabold text-xs sm:text-sm text-gray-900 dark:text-gray-100 tabular-nums whitespace-nowrap">
                              ${valorDev.toLocaleString("es-CO")}
                            </p>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">COP</p>
                          </>
                        ) : (
                          <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-900 px-2.5 py-0.5 rounded-md border border-gray-200 dark:border-gray-700 whitespace-nowrap">
                            Reposición
                          </span>
                        )}
                      </div>
                      {canViewDevoluciones && (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#d2414c] group-hover:bg-[#bf3742] text-white text-xs font-semibold shadow-2xs transition-colors whitespace-nowrap">
                          <span>Revisar</span>
                          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      )}
                    </div>
                  </div>
                </>
              );

              if (canViewDevoluciones && idDev) {
                return (
                  <Link
                    key={idDev || idx}
                    to={`/ventas/devoluciones?ver=${idDev}`}
                    className="group p-3.5 bg-[#faf8f8] dark:bg-gray-800/50 hover:bg-gray-100/80 dark:hover:bg-gray-800 rounded-xl border border-gray-200/80 dark:border-gray-700/80 hover:border-gray-300 dark:hover:border-gray-600 transition-all space-y-2 min-w-0 block focus:outline-none focus:ring-2 focus:ring-[#d2414c]/40"
                  >
                    {cardInner}
                  </Link>
                );
              }

              return (
                <div
                  key={idDev || idx}
                  className="p-3.5 bg-[#faf8f8] dark:bg-gray-800/50 rounded-xl border border-gray-200/80 dark:border-gray-700/80 space-y-2 min-w-0"
                >
                  {cardInner}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Stock Crítico & Prioridad / Platos en Curso — ubicados en zona operativa prioritaria */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">

        {/* Stock Crítico / Bajo */}
        <div className="xl:col-span-5 bg-white dark:bg-gray-900 p-4 sm:p-5 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 min-w-0 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-3.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center shrink-0">
                <Package className="w-4 h-4 stroke-[2.1]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base leading-tight">
                    Stock Crítico
                  </h3>
                  <HelpTooltip
                    title="Alertas de Stock Crítico"
                    content="Separa las alertas de insumos de cocina (bodega de recetas) y productos de reventa (bebidas/listos) cuyo stock vigente está en o por debajo del mínimo configurado."
                  />
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {totalAlertasReventa > 0 || totalAlertasCocina > 0
                    ? `${totalAlertasCocina} insumos cocina · ${totalAlertasReventa} productos reventa`
                    : "Insumos de cocina y productos de reventa bajo su stock mínimo"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${totalAlertasStock > 0 ? "text-[#bf3742] dark:text-rose-200 bg-[#fff7f7] dark:bg-rose-950/40 border-[#fbdce0] dark:border-rose-800/60" : "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/60"}`}>
                {totalAlertasStock > 0
                  ? `${totalAlertasStock} ${totalAlertasStock === 1 ? "alerta" : "alertas"}`
                  : "Al día"}
              </span>
              <Link
                to="/compras/insumos"
                className="text-xs text-[#bf3742] dark:text-rose-300 inline-flex items-center gap-0.5 hover:underline font-semibold whitespace-nowrap"
              >
                <span>Insumos</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/ventas/productos?tipo=REVENTA"
                className="text-xs text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-0.5 hover:underline font-semibold whitespace-nowrap"
              >
                <span>Reventa</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {finalAlertas.length > 0 ? (
            <div className="flex-1 flex flex-col gap-3 min-h-0">
              <div className="space-y-2.5 max-h-[260px] overflow-y-auto custom-modal-scrollbar pr-1">
                {finalAlertas.map((item, index) => {
                  const stockVal = Number(item.stock ?? 0);
                  const minVal = Number(item.minimo ?? item.stockMinimo ?? 0);
                  const unidad = getUnitShortLabel(item.unidadMedida);
                  const esReventaItem = isResaleInventoryItem(item);
                  const targetHref = esReventaItem ? "/ventas/productos?tipo=REVENTA" : "/compras/insumos";
                  const ratioPct = minVal > 0 ? Math.max(6, Math.min(100, Math.round((stockVal / minVal) * 100))) : 10;

                  return (
                    <Link
                      to={targetHref}
                      key={item.idInsumo || item.id || index}
                      className="block p-3 bg-[#fff7f7] dark:bg-rose-950/20 hover:bg-[#feeff0]/80 dark:hover:bg-rose-950/35 rounded-xl border border-[#fbdce0] dark:border-rose-900/40 space-y-2 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2.5 min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-lg bg-[#feeff0] dark:bg-rose-900/40 flex items-center justify-center shrink-0">
                            <AlertCircle className="w-4 h-4 text-[#d2414c] dark:text-rose-300" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="font-bold text-sm text-gray-800 dark:text-gray-100 truncate" title={item.nombre}>
                                {item.nombre}
                              </p>
                              <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold border shrink-0 ${
                                esReventaItem
                                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                              }`}>
                                {esReventaItem ? "Reventa" : "Insumo"}
                              </span>
                            </div>
                            <p className="text-xs text-[#bf3742] dark:text-rose-300 font-medium truncate">
                              Mínimo requerido: <span className="font-bold tabular-nums">{minVal} {unidad}</span>
                            </p>
                          </div>
                        </div>
                        <div className="px-2.5 py-1 bg-white dark:bg-gray-900 text-[#bf3742] dark:text-rose-300 rounded-lg text-xs font-bold shrink-0 whitespace-nowrap tabular-nums border border-[#fbdce0] dark:border-rose-800/60">
                          Stock: {stockVal} {unidad}
                        </div>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#fbdce0]/70 dark:bg-rose-950/70 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#e5636b] transition-all"
                          style={{ width: `${ratioPct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>

              {totalAlertasStock > finalAlertas.length && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#faf8f8] dark:bg-gray-800/40 rounded-xl border border-gray-200/75 dark:border-gray-800 text-[11px] text-gray-500 dark:text-gray-400">
                  <span>
                    Mostrando los <strong className="text-gray-700 dark:text-gray-200">{finalAlertas.length}</strong> más críticos de <strong className="text-[#bf3742] dark:text-rose-300">{totalAlertasStock}</strong> en alerta.
                  </span>
                  <Link
                    to="/compras/insumos"
                    className="font-semibold text-[#bf3742] dark:text-rose-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    Ver todos
                  </Link>
                </div>
              )}

              {totalAlertasStock <= 2 && (
                <div className="flex items-center gap-3 p-3 bg-emerald-50/40 dark:bg-emerald-950/15 rounded-xl border border-dashed border-emerald-200/80 dark:border-emerald-900/40">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-700 dark:text-gray-200">
                      Resto del inventario en niveles óptimos
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Solo {totalAlertasStock === 1 ? "este insumo requiere" : `estos ${totalAlertasStock} insumos requieren`} reposición prioritaria.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex items-center gap-3 px-4 py-5 bg-[#faf8f8] dark:bg-gray-800/30 rounded-xl border border-dashed border-gray-200 dark:border-gray-800">
              <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200">Inventario al día</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Todos los insumos activos cuentan con stock suficiente
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Prioridad / Platos en Curso */}
        <div className="xl:col-span-7 bg-white dark:bg-gray-900 p-4 sm:p-5 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 min-w-0 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-3.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4 stroke-[2.1]" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base leading-tight">
                  Prioridad / Platos en Curso
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Órdenes activas en cola o en preparación en cocina
                </p>
              </div>
            </div>
            <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${platosEnCurso.length > 0 ? "text-[#bf3742] dark:text-rose-200 bg-[#fff7f7] dark:bg-rose-950/40 border-[#fbdce0] dark:border-rose-800/60" : "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/60"}`}>
              {platosEnCurso.length} {platosEnCurso.length === 1 ? "orden" : "órdenes"}
            </span>
          </div>

          {platosEnCurso.length > 0 ? (
            <div className="space-y-2.5 max-h-[260px] overflow-y-auto custom-modal-scrollbar pr-1 flex-1">
              {platosEnCurso.map((venta, index) => {
                const isCompletado = venta.estado === "Completada" || venta.estadoEntrega === "ENTREGADO" || venta.estadoEntrega === "LISTO";
                const isAnulado = venta.estado === "Anulada" || venta.estadoEntrega === "CANCELADO";

                const badgeStyle = isCompletado
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50"
                  : isAnulado
                  ? "bg-[#fff7f7] dark:bg-rose-950/40 text-[#bf3742] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-800/50"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200/80 dark:border-gray-700";

                const getHoraCambioEstado = (v) => {
                  if (v.horaCambioEstado && v.horaCambioEstado !== "12:30 PM") {
                    return formatTime12h(v.horaCambioEstado);
                  }
                  if (v.horaEstado && v.horaEstado !== "12:30 PM") {
                    return formatTime12h(v.horaEstado);
                  }
                  if (Array.isArray(v.historialEstados) && v.historialEstados.length > 0) {
                    const ultimo = v.historialEstados[v.historialEstados.length - 1];
                    if (ultimo?.hora) return formatTime12h(ultimo.hora);
                    if (ultimo?.fecha) return formatTime12h(ultimo.fecha);
                  }
                  if (v.fechaCambioEstado) {
                    return formatTime12h(v.fechaCambioEstado);
                  }
                  if (v.updatedAt) {
                    return formatTime12h(v.updatedAt);
                  }
                  if (v.fechaVenta || v.fecha) {
                    return formatTime12h(v.fechaVenta || v.fecha);
                  }
                  if (v.horario) {
                    return formatTime12h(v.horario);
                  }
                  return formatTime12h(new Date());
                };

                const horaEstado = getHoraCambioEstado(venta);

                const getHoraAproxEntrega = (v) => {
                  if (v.horaEstimadaEntrega) return formatTime12h(v.horaEstimadaEntrega);
                  if (v.tiempoEstimadoEntrega) return formatTime12h(v.tiempoEstimadoEntrega);
                  const base = v.createdAt || v.fechaVenta || v.fecha;
                  const d = base ? new Date(base) : new Date();
                  if (isNaN(d.getTime())) return "20-25 min";
                  const deliveryDate = new Date(d.getTime() + 25 * 60 * 1000);
                  return formatTime12h(deliveryDate);
                };

                const horaEntregaAprox = getHoraAproxEntrega(venta);
                const codigoOrden = venta.codigoPedido || venta.numeroVenta || `#${String(venta.id).padStart(4, "0")}`;
                const clienteLabel = venta.clienteNombre || venta.cliente || "Cliente General";
                const origenLabel = venta.origenNombre || (venta.tipoEntrega === "Domicilio" ? "Venta Online" : "Punto Físico");

                return (
                  <div
                    key={venta.id || index}
                    className="flex items-center justify-between gap-3 p-3 bg-[#faf8f8] dark:bg-gray-800/50 rounded-xl hover:bg-gray-100/80 dark:hover:bg-gray-800 transition-colors border border-gray-200/70 dark:border-gray-800 min-w-0"
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-xs sm:text-sm text-gray-900 dark:text-gray-100 whitespace-nowrap shrink-0">
                          {codigoOrden}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 ${badgeStyle}`}>
                          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
                          <span>{venta.estado || "Pendiente"}</span>
                        </span>
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-900/70 px-2 py-0.5 rounded-full border border-gray-200/70 dark:border-gray-700/60 whitespace-nowrap"
                          title="Hora de actualización de estado"
                        >
                          <Clock className="w-3 h-3 text-gray-400 dark:text-gray-500 shrink-0" />
                          <span>{horaEstado}</span>
                        </span>
                        {!isCompletado && !isAnulado && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#bf3742] dark:text-rose-300 bg-[#fff7f7] dark:bg-rose-950/40 px-2 py-0.5 rounded-full border border-[#fbdce0] dark:border-rose-800/60 whitespace-nowrap"
                            title="Tiempo aproximado de entrega del pedido"
                          >
                            <Clock className="w-3 h-3 text-[#e5636b] shrink-0" />
                            <span>Entrega: {horaEntregaAprox}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 min-w-0 overflow-hidden">
                        <span
                          className="truncate min-w-0 font-medium text-gray-700 dark:text-gray-300"
                          title={clienteLabel}
                        >
                          {clienteLabel}
                        </span>
                        <span className="text-gray-300 dark:text-gray-600 shrink-0">·</span>
                        <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-gray-500 dark:text-gray-400">
                          {origenLabel}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0 pl-3 border-l border-gray-200/70 dark:border-gray-700/60 min-w-[82px]">
                      <p className="font-extrabold text-sm text-gray-900 dark:text-gray-100 tabular-nums whitespace-nowrap">
                        ${Number(venta.total || 0).toLocaleString("es-CO")}
                      </p>
                      <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">COP</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex items-center gap-3 px-4 py-5 bg-[#faf8f8] dark:bg-gray-800/30 rounded-xl border border-dashed border-gray-200 dark:border-gray-800">
              <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200">Cocina al día</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  No hay comandas en cola ni en preparación en este momento
                </p>
              </div>
            </div>
          )}
        </div>

      </div>
      </section>

      {/* ── SECCIÓN 3: ANALÍTICA COMERCIAL Y FINANCIERA (Grilla 2×2 equilibrada) ── */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500">
            Analítica Comercial y Financiera
          </h2>
        </div>

      {/* Fila 1: Compras y Ventas + Productos más vendidos */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-5">

        {/* 1. Compras y Ventas */}
        <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base">Compras y Ventas</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">Flujo monetario comparativo en COP</p>
            </div>
            <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/75 dark:border-gray-700 px-2.5 py-0.5 rounded-full">
              Valores en COP
            </span>
          </div>

          {finalVentasData.length > 0 ? (
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={finalVentasData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#374151" : "#f1f5f9"} />
                <XAxis dataKey="mes" tick={{ fill: axisColorMuted, fontSize: 11 }} />
                <YAxis
                  tick={{ fill: axisColorMuted, fontSize: 10 }}
                  width={72}
                  tickFormatter={(val) => {
                    if (!val || val === 0) return "$ 0";
                    if (val >= 1000000) return `$ ${(val / 1000000).toLocaleString("es-CO", { maximumFractionDigits: 1 })}M COP`;
                    return `$ ${val.toLocaleString("es-CO")}`;
                  }}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                  formatter={(value, name) => [`$${Number(value || 0).toLocaleString("es-CO")} COP`, name || "Monto"]}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Area type="monotone" dataKey="ventas" name="Ventas" stroke={ventasColor} strokeWidth={2.5} fill={ventasColor} fillOpacity={0.16} />
                <Area type="monotone" dataKey="compras" name="Compras" stroke={comprasColor} strokeWidth={2.5} fill={comprasColor} fillOpacity={0.14} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[240px] text-gray-400 dark:text-gray-600 text-sm">
              Sin datos de compras y ventas para este período
            </div>
          )}
        </div>

        {/* 2. Productos más vendidos */}
        <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base">Productos más vendidos</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">Top 5 platos con mayor volumen de ventas en el período</p>
            </div>
            <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/75 dark:border-gray-700 px-2.5 py-0.5 rounded-full">
              Unidades Vendidas
            </span>
          </div>

          {enrichedPopulares.length > 0 ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart
                layout="vertical"
                data={enrichedPopulares}
                margin={{ top: 10, right: 16, left: 4, bottom: 26 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={isDark ? "#374151" : "#f1f5f9"} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  domain={[0, maxTick]}
                  ticks={xAxisTicks}
                  interval={0}
                  tick={{ fontSize: 10, fill: axisColorMuted }}
                  tickFormatter={(val) => Math.round(val)}
                  label={{
                    value: "Unidades vendidas",
                    position: "insideBottom",
                    offset: -16,
                    fill: axisColorMuted,
                    fontSize: 11,
                    fontWeight: 600
                  }}
                />
                <YAxis
                  type="category"
                  dataKey="nombreShort"
                  width={102}
                  tick={{ fontSize: 11, fill: axisColor }}
                  tickLine={false}
                  tickFormatter={(val) => (val && val.length > 18 ? `${val.substring(0, 16)}...` : val)}
                  label={{
                    value: "Productos",
                    angle: -90,
                    position: "insideLeft",
                    offset: -8,
                    fill: axisColorMuted,
                    fontSize: 11,
                    fontWeight: 600
                  }}
                />
                <Tooltip
                  content={<CustomProductoTooltip />}
                  cursor={{ fill: "rgba(156, 163, 175, 0.12)" }}
                  allowEscapeViewBox={{ x: true, y: true }}
                  wrapperStyle={{ zIndex: 1000, pointerEvents: "none" }}
                />
                <Bar dataKey="ventas" radius={[0, 6, 6, 0]} barSize={20}>
                  {enrichedPopulares.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? "#d2414c" : "#e5636b"} fillOpacity={1 - index * 0.13} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[240px] text-gray-400 dark:text-gray-600 text-sm">
              Sin ventas registradas para este período
            </div>
          )}
        </div>

      </div>

      {/* Fila 2: Balance Operativo + Canales de Venta y Entrega */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-5">

        {/* 3. Balance Operativo (Ventas − Compras) */}
        <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0" />
                <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base">
                  Balance Operativo
                </h3>
                <HelpTooltip
                  title="Balance Operativo"
                  content="Muestra el margen bruto del período restando las compras de insumos a las ventas registradas. Barras verdes indican utilidad operativa y barras rojas indican períodos con inversión superior en abastecimiento."
                />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Diferencia entre ingresos por ventas y compras de insumos (COP)
              </p>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap tabular-nums ${
                balanceNetoAcumulado >= 0
                  ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/60"
                  : "text-[#bf3742] dark:text-rose-300 bg-[#fff7f7] dark:bg-rose-950/40 border-[#fbdce0] dark:border-rose-800/60"
              }`}
            >
              {balanceNetoAcumulado >= 0 ? "+" : "-"}$
              {Math.abs(balanceNetoAcumulado).toLocaleString("es-CO")} COP
            </span>
          </div>

          {balanceOperativoData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={225}>
                <BarChart data={balanceOperativoData} margin={{ top: 12, right: 14, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? "#374151" : "#f1f5f9"} />
                  <XAxis
                    dataKey="mes"
                    axisLine={{ stroke: isDark ? "#374151" : "#e2e8f0" }}
                    tickLine={false}
                    tick={{ fill: axisColorMuted, fontSize: 11, fontWeight: 500 }}
                  />
                  <YAxis
                    domain={balanceAxisConfig.domain}
                    ticks={balanceAxisConfig.ticks}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: axisColorMuted, fontSize: 11 }}
                    width={66}
                    tickFormatter={(val) => {
                      if (!val || val === 0) return "$0";
                      const sign = val < 0 ? "-" : balanceAxisConfig.hasNegative ? "+" : "";
                      const abs = Math.abs(val);
                      if (abs >= 1000000) return `${sign}$${(abs / 1000000).toLocaleString("es-CO", { maximumFractionDigits: 1 })}M`;
                      if (abs >= 1000) return `${sign}$${Math.round(abs / 1000).toLocaleString("es-CO")}K`;
                      return `${sign}$${abs.toLocaleString("es-CO")}`;
                    }}
                  />
                  <ReferenceLine
                    y={0}
                    stroke={isDark ? "#64748b" : "#94a3b8"}
                    strokeWidth={1.5}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.04)" }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload || !payload.length) return null;
                      const row = payload[0]?.payload || {};
                      const bal = Number(row.balance || 0);
                      const vVal = Number(row.ventas || 0);
                      const cVal = Number(row.compras || 0);
                      return (
                        <div
                          className="rounded-xl border px-3.5 py-2.5 text-xs shadow-lg space-y-1.5"
                          style={tooltipStyle}
                        >
                          <p className="font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-700 pb-1">
                            {label}
                          </p>
                          <div className="flex items-center justify-between gap-4 text-gray-600 dark:text-gray-300">
                            <span>Ingresos (Ventas):</span>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              ${vVal.toLocaleString("es-CO")}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-gray-600 dark:text-gray-300">
                            <span>Compras insumos:</span>
                            <span className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                              ${cVal.toLocaleString("es-CO")}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 pt-1 border-t border-gray-100 dark:border-gray-700 font-bold">
                            <span className="text-gray-800 dark:text-gray-100">Balance neto:</span>
                            <span className={`tabular-nums ${bal >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-[#d2414c] dark:text-rose-400"}`}>
                              {bal >= 0 ? "+" : "-"}${Math.abs(bal).toLocaleString("es-CO")} COP
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="balance" name="Balance neto" radius={[6, 6, 0, 0]} maxBarSize={38}>
                    {balanceOperativoData.map((entry, idx) => (
                      <Cell
                        key={`balance-cell-${idx}`}
                        fill={entry.balance >= 0 ? "#3d9a72" : "#d2414c"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>

              <div className="mt-2 pt-2.5 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 dark:text-gray-400">
                <div className="flex items-center gap-3.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#3d9a72]" />
                    <span>Utilidad (+)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#d2414c]" />
                    <span>Inversión &gt; Ventas (−)</span>
                  </span>
                </div>
                <div className="flex items-center gap-2.5 tabular-nums font-medium">
                  <span>
                    Ventas: <strong className="text-gray-700 dark:text-gray-200">${balanceResumenPeriodo.ventas.toLocaleString("es-CO")}</strong>
                  </span>
                  <span className="text-gray-300 dark:text-gray-700">·</span>
                  <span>
                    Compras: <strong className="text-gray-700 dark:text-gray-200">${balanceResumenPeriodo.compras.toLocaleString("es-CO")}</strong>
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-[230px] text-gray-400 dark:text-gray-600 text-sm">
              Sin movimientos suficientes para calcular el balance operativo
            </div>
          )}
        </div>

        {/* 4. Distribución de Pedidos por Canal (Punto Físico vs. Online/Domicilio) */}
        <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0" />
                <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base">
                  Canales de Venta y Entrega
                </h3>
                <HelpTooltip
                  title="Canales de Venta"
                  content="Compara todos los pedidos válidos del período en punto físico / mesa frente a pedidos online y a domicilio (ingresos netos tras reembolsos) para orientar el personal de salón y despachos."
                />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Participación entre punto físico (POS) y tienda online / domicilio en el período
              </p>
            </div>
            <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/75 dark:border-gray-700 px-2.5 py-0.5 rounded-full whitespace-nowrap">
              {totalPedidosCanales} {totalPedidosCanales === 1 ? "pedido" : "pedidos"}
            </span>
          </div>

          {canalesPedidosData.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-6 h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={canalesPedidosData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={82}
                      paddingAngle={4}
                    >
                      {canalesPedidosData.map((entry, idx) => (
                        <Cell key={`canal-cell-${idx}`} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                      itemStyle={tooltipItemStyle}
                      formatter={(value, name, props) => [
                        `${value} ped. (${props?.payload?.pct || 0}%) · $${Number(props?.payload?.ingresos || 0).toLocaleString("es-CO")} COP`,
                        name
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="sm:col-span-6 space-y-2.5">
                {canalesPedidosData.map((canal) => {
                  const isOnline = canal.name.includes("Online");
                  return (
                    <div
                      key={canal.name}
                      className="p-3 rounded-xl bg-[#faf8f8] dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: canal.color }}
                          />
                          {isOnline ? (
                            <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <Store className="w-3.5 h-3.5 text-gray-600 dark:text-gray-300 shrink-0" />
                          )}
                          <span className="text-xs font-bold text-gray-800 dark:text-gray-100 truncate">
                            {canal.name}
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-gray-900 dark:text-gray-100 tabular-nums shrink-0">
                          {canal.pct}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
                        <span>{canal.value} {canal.value === 1 ? "orden" : "órdenes"}</span>
                        <span className="font-bold text-gray-700 dark:text-gray-200 tabular-nums">
                          ${Number(canal.ingresos || 0).toLocaleString("es-CO")} COP
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-gray-200/80 dark:bg-gray-700/70 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${canal.pct}%`, backgroundColor: canal.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-[220px] text-gray-400 dark:text-gray-600 text-sm">
              Sin pedidos registrados en este período para analizar distribución por canal
            </div>
          )}
        </div>

      </div>
      </section>

      {/* ── SECCIÓN 4: VOZ DEL CLIENTE (Observaciones y Comentarios Recibidos) ── */}
      {(() => {
        const reviewsList = Array.isArray(comentariosObservaciones?.resenas)
          ? comentariosObservaciones.resenas
          : [];
        const totalResenas = Number(comentariosObservaciones?.totalResenas ?? reviewsList.length);
        const promedioGlobal = Number(comentariosObservaciones?.promedioGlobal || 0);
        const orderObservations = Array.isArray(comentariosObservaciones?.observaciones)
          ? comentariosObservaciones.observaciones
          : [];

        return (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500">
                  Voz del Cliente · Observaciones y Comentarios
                </h2>
              </div>
              {totalResenas > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 px-3 py-1 rounded-full whitespace-nowrap shadow-2xs">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>Promedio {promedioGlobal.toFixed(1)} / 5.0</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-700 px-3 py-1 rounded-full whitespace-nowrap">
                  <Star className="w-3.5 h-3.5 text-gray-400" />
                  <span>Sin calificaciones aún</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-5 items-stretch">
              {/* Izquierda: Comentarios y Calificaciones de Clientes */}
              <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 min-w-0 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#fff7f7] dark:bg-rose-950/35 border border-[#fbdce0] dark:border-rose-900/50 text-[#d2414c] dark:text-rose-300 flex items-center justify-center shrink-0">
                      <Heart className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base leading-tight truncate">
                        Comentarios y Calificaciones
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {totalResenas > 0
                          ? `Opiniones verificadas · Promedio ${promedioGlobal.toFixed(1)} / 5.0`
                          : "Las reseñas publicadas en el catálogo aparecerán aquí"}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 bg-[#faf8f8] dark:bg-gray-800 px-2.5 py-0.5 rounded-full border border-gray-200/75 dark:border-gray-700 shrink-0 whitespace-nowrap">
                    {totalResenas} {totalResenas === 1 ? "reseña" : "reseñas"}
                  </span>
                </div>

                {reviewsList.length > 0 ? (
                  <div className="space-y-2.5 max-h-[320px] overflow-y-auto custom-modal-scrollbar pr-1 flex-1">
                    {reviewsList.map((rev, idx) => {
                      const authorName =
                        rev.nombre ||
                        (rev.usuario ? `${rev.usuario.nombre || ""} ${rev.usuario.apellidos || ""}`.trim() : "") ||
                        "Cliente registrado";
                      const score = Math.min(5, Math.max(1, Number(rev.puntuacion || 0)));
                      return (
                        <div
                          key={rev.id || rev.idResena || idx}
                          className="p-3.5 bg-[#faf8f8] dark:bg-gray-800/50 rounded-xl border border-gray-200/70 dark:border-gray-800 space-y-1.5 min-w-0"
                        >
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                              <span
                                className="font-bold text-xs sm:text-sm text-gray-900 dark:text-gray-100 truncate min-w-0"
                                title={authorName}
                              >
                                {authorName}
                              </span>
                              {rev.productoNombre && (
                                <span
                                  className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 text-[#bf3742] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 truncate max-w-[45%] sm:max-w-[200px] min-w-0 shrink"
                                  title={rev.productoNombre}
                                >
                                  {rev.productoNombre}
                                </span>
                              )}
                            </div>
                            <span
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-700 text-[11px] shrink-0 whitespace-nowrap"
                              aria-label={`${score} de 5 estrellas`}
                            >
                              {Array.from({ length: score }).map((_, sIdx) => (
                                <Star key={sIdx} className="w-3 h-3 fill-amber-400 text-amber-400" />
                              ))}
                            </span>
                          </div>
                          {rev.comentario ? (
                            <p
                              className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed break-words [overflow-wrap:anywhere] line-clamp-3"
                              title={rev.comentario}
                            >
                              &ldquo;{rev.comentario}&rdquo;
                            </p>
                          ) : (
                            <p className="text-[11px] italic text-gray-400 dark:text-gray-500">
                              Calificación registrada sin comentario escrito.
                            </p>
                          )}
                          {rev.fecha && (() => {
                            const parsedRevDate = parseDateOnlySafe(rev.fecha);
                            return parsedRevDate ? (
                              <p className="text-[10.5px] text-gray-400 font-medium">
                                {parsedRevDate.toLocaleDateString("es-CO", {
                                  timeZone: "America/Bogota",
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric"
                                })}
                              </p>
                            ) : null;
                          })()}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center py-8 text-center bg-[#faf8f8] dark:bg-gray-800/20 rounded-xl border border-dashed border-gray-200 dark:border-gray-800">
                    <div className="w-10 h-10 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center mb-2">
                      <Star className="w-5 h-5 text-amber-400" />
                    </div>
                    <p className="text-sm font-bold text-gray-700 dark:text-gray-200">Sin reseñas registradas aún</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 max-w-xs">
                      Cuando los clientes califiquen y comenten sus productos comprados, sus opiniones aparecerán aquí automáticamente.
                    </p>
                  </div>
                )}
              </div>

              {/* Derecha: Observaciones Recibidas en Ventas */}
              <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] border border-gray-200/80 dark:border-gray-800 min-w-0 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center shrink-0">
                      <MessageSquare className="w-4 h-4 stroke-[2]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base leading-tight truncate">
                        Observaciones Recibidas en Ventas
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Notas e indicaciones reales enviadas por clientes en sus compras
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 bg-[#faf8f8] dark:bg-gray-800 px-2.5 py-0.5 rounded-full border border-gray-200/75 dark:border-gray-700 whitespace-nowrap">
                      {orderObservations.length} {orderObservations.length === 1 ? "nota" : "notas"}
                    </span>
                    <Link
                      to="/ventas/gestion-ventas"
                      className="text-xs text-[#bf3742] dark:text-rose-300 inline-flex items-center gap-0.5 hover:underline font-semibold whitespace-nowrap"
                    >
                      <span>Ver ventas</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {orderObservations.length > 0 ? (
                  <div className="space-y-2.5 max-h-[320px] overflow-y-auto custom-modal-scrollbar pr-1 flex-1">
                    {orderObservations.map((obs, idx) => (
                      <div
                        key={obs.id || idx}
                        className="p-3.5 bg-[#faf8f8] dark:bg-gray-800/50 rounded-xl border border-gray-200/70 dark:border-gray-800 space-y-1.5 min-w-0"
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                            <span className="font-bold text-xs text-gray-900 dark:text-gray-100 whitespace-nowrap shrink-0">
                              {obs.codigo}
                            </span>
                            <span
                              className="text-xs font-medium text-gray-600 dark:text-gray-300 truncate min-w-0 flex-1"
                              title={obs.cliente}
                            >
                              {obs.cliente}
                            </span>
                          </div>
                          <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 shrink-0 whitespace-nowrap">
                            {obs.origen}{obs.fecha ? ` · ${obs.fecha}` : ""}
                          </span>
                        </div>
                        <p
                          className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed break-words [overflow-wrap:anywhere] line-clamp-3"
                          title={obs.nota}
                        >
                          &ldquo;{obs.nota}&rdquo;
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center py-8 text-center bg-[#faf8f8] dark:bg-gray-800/20 rounded-xl border border-dashed border-gray-200 dark:border-gray-800">
                    <div className="w-10 h-10 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center mb-2">
                      <MessageSquare className="w-5 h-5 text-gray-400" />
                    </div>
                    <p className="text-sm font-bold text-gray-700 dark:text-gray-200">Sin observaciones en este período</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 max-w-xs">
                      Las instrucciones especiales que escriban los clientes en sus compras aparecerán aquí.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      </div>
    </div>
  );
}

import { useState, useMemo, useEffect, useCallback } from "react";
import {
  TrendingUp,
  Calendar,
  History,
  FileSpreadsheet,
  FileText,
  Filter,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
  RotateCw,
  DollarSign,
  Package,
  AlertTriangle,
  CheckCircle2,
  Receipt
} from "lucide-react";
import { SearchableSelect } from "@/shared/components/ui/SearchableSelect";
import logoImg from "@/shared/assets/logo_optimized.webp";
import { getColombiaDateISO, formatDateSafe } from "@/shared/utils/dateUtils";
import { exportWorkbookToExcel, EXCEL_FORMATS } from "@/shared/utils/excelExport";
import { escapeHtml } from "@/shared/utils/htmlSanitizer";
import {
  BRAND_REPORT_CSS,
  buildBrandReportHeaderHtml,
  buildBrandReportFooterHtml,
  buildReportPeriodLabel,
  buildReportFileDateSuffix,
  formatIsoDateShort
} from "@/shared/utils/reportBranding";
import {
  computeSalesReportMetrics,
  extractAvailableReportProducts
} from "../../utils/ventasReportMetrics";
import { HelpTooltip } from "@/shared/components/ui/HelpTooltip";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from "recharts";

const CustomChartTooltip = ({ active, payload, label, mode = "money" }) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload || {};
  const titleLabel =
    row.nombreLimpio ||
    row.nombre ||
    row.mesCompleto ||
    row.fechaCompleta ||
    row.dia ||
    label;

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3.5 rounded-2xl shadow-xl text-xs space-y-1.5 min-w-[205px] max-w-[280px]">
      <p className="font-extrabold text-gray-900 dark:text-gray-100 text-sm leading-snug border-b border-gray-100 dark:border-gray-700 pb-1">
        {titleLabel}
      </p>

      {mode === "money" && (
        <>
          <div className="flex justify-between gap-3">
            <span className="text-gray-500 dark:text-gray-400">Ventas brutas:</span>
            <span className="font-bold text-gray-800 dark:text-gray-200">
              ${Number(row.ventasBrutas ?? row.ventas ?? 0).toLocaleString("es-CO")}
            </span>
          </div>
          {Number(row.reembolsos || 0) > 0 && (
            <div className="flex justify-between gap-3 text-rose-600 dark:text-rose-400">
              <span>Devoluciones / Reemb.:</span>
              <span className="font-bold">-${Number(row.reembolsos).toLocaleString("es-CO")}</span>
            </div>
          )}
          <div className="flex justify-between gap-3 text-emerald-600 dark:text-emerald-400 pt-1 border-t border-gray-100 dark:border-gray-700">
            <span className="font-bold">Ingreso neto real:</span>
            <span className="font-extrabold">${Number(row.ventas || 0).toLocaleString("es-CO")}</span>
          </div>
          {row.cantidadVentas !== undefined && (
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              {row.cantidadVentas} {row.cantidadVentas === 1 ? "venta" : "ventas"}
              {row.unidadesNetas !== undefined ? ` · ${row.unidadesNetas} und. netas` : ""}
              {Number(row.unidadesDevueltas || 0) > 0 ? ` (${row.unidadesDevueltas} dev.)` : ""}
            </p>
          )}
        </>
      )}

      {mode === "volume" && (
        <>
          <div className="flex justify-between gap-3 text-blue-600 dark:text-blue-400">
            <span className="font-semibold">Ventas procesadas:</span>
            <span className="font-extrabold">{Number(row.cantidadVentas || 0)}</span>
          </div>
          <div className="flex justify-between gap-3 text-emerald-600 dark:text-emerald-400">
            <span className="font-semibold">Unidades netas:</span>
            <span className="font-bold">{Number(row.unidadesNetas || 0)} und.</span>
          </div>
          {Number(row.unidadesDevueltas || 0) > 0 && (
            <div className="flex justify-between gap-3 text-rose-600 dark:text-rose-400">
              <span>Unidades devueltas:</span>
              <span className="font-bold">-{Number(row.unidadesDevueltas)} und.</span>
            </div>
          )}
        </>
      )}

      {mode === "product" && (
        <>
          <div className="flex justify-between gap-3">
            <span className="text-gray-500 dark:text-gray-400">Vendidas (bruto):</span>
            <span className="font-bold text-gray-800 dark:text-gray-200">{Number(row.cantidadBruta || 0)} und.</span>
          </div>
          {Number(row.cantidadDevuelta || 0) > 0 && (
            <div className="flex justify-between gap-3 text-rose-600 dark:text-rose-400">
              <span>Devueltas:</span>
              <span className="font-bold">-{Number(row.cantidadDevuelta)} und.</span>
            </div>
          )}
          <div className="flex justify-between gap-3 text-emerald-600 dark:text-emerald-400">
            <span className="font-bold">Unidades netas:</span>
            <span className="font-extrabold">{Number(row.cantidadNeta || 0)} und.</span>
          </div>
          <div className="pt-1 border-t border-gray-100 dark:border-gray-700 space-y-0.5">
            <div className="flex justify-between gap-3">
              <span className="text-gray-500 dark:text-gray-400">Venta bruta:</span>
              <span className="font-semibold">${Number(row.ingresosBrutos || 0).toLocaleString("es-CO")}</span>
            </div>
            {Number(row.montoReembolsado || 0) > 0 && (
              <div className="flex justify-between gap-3 text-rose-600 dark:text-rose-400">
                <span>Reembolsado:</span>
                <span className="font-bold">-${Number(row.montoReembolsado).toLocaleString("es-CO")}</span>
              </div>
            )}
            <div className="flex justify-between gap-3 text-teal-600 dark:text-teal-400 font-bold">
              <span>Ingreso neto:</span>
              <span>${Number(row.ingresosNetos || 0).toLocaleString("es-CO")}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const PERIOD_LABELS = {
  hoy: "Hoy",
  "7_dias": "Últimos 7 días",
  este_mes: "Este mes",
  este_ano: "Este año",
  personalizado: "Histórico completo"
};

function formatCompactMoney(val = 0) {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num === 0) return "$0";
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    return `${sign}$${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${Math.round(abs / 1_000)}k`;
  }
  return `${sign}$${Math.round(abs)}`;
}

function getYesterdayColombiaISO() {
  const todayIso = getColombiaDateISO();
  const [y, m, d] = todayIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10);
}

function inferProductReportGroup(name = "") {
  const low = String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (low.includes("combo")) return "Combos";
  if (low.includes("hamburguesa") || low.includes("burger")) return "Hamburguesas";
  if (low.includes("perro") || low.includes("hot dog")) return "Perros Calientes";
  if (low.includes("salchipapa")) return "Salchipapas";
  if (low.includes("papa") || low.includes("casco") || low.includes("patacon") || low.includes("arepa")) {
    return "Papas y Acompañamientos";
  }
  if (
    low.includes("gaseosa") ||
    low.includes("agua") ||
    low.includes("coca") ||
    low.includes("pepsi") ||
    low.includes("postobon") ||
    low.includes("jugo") ||
    low.includes("limonada") ||
    low.includes("malteada") ||
    low.includes("bebida") ||
    low.includes("quatro") ||
    low.includes("sprite") ||
    low.includes("colombiana") ||
    low.includes("manzana")
  ) {
    return "Bebidas";
  }
  return "Otros productos";
}

export function VentasReportesView({
  ventas = [],
  devoluciones = [],
  selectedPeriod = "personalizado",
  filterFecha,
  filterFechaInicio,
  filterFechaFin,
  onFilterFechaChange,
  onFilterFechaInicioChange,
  onFilterFechaFinChange,
  onClearDateFilters,
  loading = false
}) {
  const [activeIndex, setActiveIndex] = useState(null);
  const [vistaTemporal, setVistaTemporal] = useState("historico"); // "historico" | "semanal" | "fechas"
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark")
  );

  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return undefined;
    const htmlEl = document.documentElement;
    const syncTheme = () => setIsDark(htmlEl.classList.contains("dark"));
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(htmlEl, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const todayISO = getColombiaDateISO();
  const yesterdayISO = useMemo(() => getYesterdayColombiaISO(), [todayISO]);

  // Fechas específicas sincronizadas con el padre/backend (con fallback local si se monta aislado)
  const isDateControlled =
    typeof onFilterFechaChange === "function" ||
    typeof onFilterFechaInicioChange === "function" ||
    typeof onFilterFechaFinChange === "function";

  const [localFechaUnica, setLocalFechaUnica] = useState("");
  const [localFechaInicio, setLocalFechaInicio] = useState("");
  const [localFechaFin, setLocalFechaFin] = useState("");

  const fechaUnica = isDateControlled ? (filterFecha || "") : localFechaUnica;
  const fechaInicio = isDateControlled ? (filterFechaInicio || "") : localFechaInicio;
  const fechaFin = isDateControlled ? (filterFechaFin || "") : localFechaFin;

  const setFechaUnica = useCallback(
    (v) => {
      if (isDateControlled) {
        onFilterFechaChange?.(v);
      } else {
        setLocalFechaUnica(v);
        if (v) {
          setLocalFechaInicio("");
          setLocalFechaFin("");
        }
      }
    },
    [isDateControlled, onFilterFechaChange]
  );

  const setFechaInicio = useCallback(
    (v) => {
      if (isDateControlled) {
        onFilterFechaInicioChange?.(v);
      } else {
        setLocalFechaInicio(v);
        if (v) setLocalFechaUnica("");
      }
    },
    [isDateControlled, onFilterFechaInicioChange]
  );

  const setFechaFin = useCallback(
    (v) => {
      if (isDateControlled) {
        onFilterFechaFinChange?.(v);
      } else {
        setLocalFechaFin(v);
        if (v) setLocalFechaUnica("");
      }
    },
    [isDateControlled, onFilterFechaFinChange]
  );

  const clearDates = useCallback(() => {
    if (isDateControlled && typeof onClearDateFilters === "function") {
      onClearDateFilters();
    } else {
      setFechaUnica("");
      setFechaInicio("");
      setFechaFin("");
    }
  }, [isDateControlled, onClearDateFilters, setFechaUnica, setFechaInicio, setFechaFin]);

  const effectiveFechaInicio = fechaUnica || fechaInicio;
  const effectiveFechaFin = fechaUnica || fechaFin;
  const hasCustomDates = Boolean(effectiveFechaInicio || effectiveFechaFin);

  const [origen, setOrigen] = useState("Todos");
  const [metodoPago, setMetodoPago] = useState("Todos");
  const [tipoEntrega, setTipoEntrega] = useState("Todos");
  const [fidelidad, setFidelidad] = useState("Todos");
  const [producto, setProducto] = useState("Todos");
  const [estadoDevolucion, setEstadoDevolucion] = useState("Todos");
  const [busqueda, setBusqueda] = useState("");
  const [montoMin, setMontoMin] = useState("");
  const [montoMax, setMontoMax] = useState("");

  // En modo no controlado, limpiar el rango interno al cambiar el período global
  useEffect(() => {
    if (!isDateControlled) {
      setLocalFechaUnica("");
      setLocalFechaInicio("");
      setLocalFechaFin("");
    }
  }, [selectedPeriod, isDateControlled]);

  useEffect(() => {
    if (hasCustomDates || selectedPeriod === "este_mes" || selectedPeriod === "hoy") {
      setVistaTemporal("fechas");
    } else if (selectedPeriod === "7_dias") {
      setVistaTemporal("semanal");
    } else {
      setVistaTemporal("historico");
    }
  }, [selectedPeriod, hasCustomDates]);

  const activePeriodLabel = useMemo(
    () =>
      buildReportPeriodLabel({
        selectedPeriod,
        fechaUnica,
        fechaInicio,
        fechaFin,
        periodLabels: PERIOD_LABELS
      }),
    [selectedPeriod, fechaUnica, fechaInicio, fechaFin]
  );

  const productosDisponibles = useMemo(
    () => extractAvailableReportProducts(ventas),
    [ventas]
  );

  const groupedProductOptions = useMemo(() => {
    const groupOrder = [
      "Hamburguesas",
      "Perros Calientes",
      "Salchipapas",
      "Papas y Acompañamientos",
      "Combos",
      "Bebidas",
      "Otros productos"
    ];
    return productosDisponibles
      .map((pName) => ({
        value: pName,
        label: pName,
        group: inferProductReportGroup(pName)
      }))
      .sort((a, b) => {
        const ga = groupOrder.indexOf(a.group);
        const gb = groupOrder.indexOf(b.group);
        if (ga !== gb) return ga - gb;
        return a.label.localeCompare(b.label, "es");
      });
  }, [productosDisponibles]);

  // Paginación y búsqueda local para las tablas del reporte (escalable a 50-200+ productos, fechas y devoluciones)
  const [prodTableSearch, setProdTableSearch] = useState("");
  const [prodTablePage, setProdTablePage] = useState(1);
  const [prodTablePageSize, setProdTablePageSize] = useState(10);
  const [dateTablePage, setDateTablePage] = useState(1);
  const [dateTablePageSize, setDateTablePageSize] = useState(10);
  const [devTablePage, setDevTablePage] = useState(1);
  const [devTablePageSize, setDevTablePageSize] = useState(5);

  const reportFilters = useMemo(
    () => ({
      fechaInicio: effectiveFechaInicio,
      fechaFin: effectiveFechaFin,
      origen,
      metodoPago,
      tipoEntrega,
      fidelidad,
      producto,
      estadoDevolucion,
      busqueda,
      montoMin,
      montoMax
    }),
    [
      effectiveFechaInicio,
      effectiveFechaFin,
      origen,
      metodoPago,
      tipoEntrega,
      fidelidad,
      producto,
      estadoDevolucion,
      busqueda,
      montoMin,
      montoMax
    ]
  );

  const reportData = useMemo(
    () =>
      computeSalesReportMetrics({
        ventas,
        devoluciones,
        filters: reportFilters
      }),
    [ventas, devoluciones, reportFilters]
  );

  // Reiniciar paginación de tablas internas al cambiar filtros del reporte o búsqueda local
  useEffect(() => {
    setProdTablePage(1);
    setDateTablePage(1);
    setDevTablePage(1);
  }, [reportFilters, prodTableSearch, prodTablePageSize, dateTablePageSize, devTablePageSize]);

  const dateTotalPages = Math.max(1, Math.ceil(reportData.historicoFechas.length / dateTablePageSize));
  const safeDatePage = Math.min(dateTablePage, dateTotalPages);
  const paginatedHistoricoFechas = useMemo(() => {
    const start = (safeDatePage - 1) * dateTablePageSize;
    return reportData.historicoFechas.slice(start, start + dateTablePageSize);
  }, [reportData.historicoFechas, safeDatePage, dateTablePageSize]);

  const filteredProductosDetalle = useMemo(() => {
    const q = prodTableSearch
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!q) return reportData.productosDetalle;
    return reportData.productosDetalle.filter((p) =>
      String(p.nombreLimpio || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes(q)
    );
  }, [reportData.productosDetalle, prodTableSearch]);

  const prodTotalPages = Math.max(1, Math.ceil(filteredProductosDetalle.length / prodTablePageSize));
  const safeProdPage = Math.min(prodTablePage, prodTotalPages);
  const paginatedProductosDetalle = useMemo(() => {
    const start = (safeProdPage - 1) * prodTablePageSize;
    return filteredProductosDetalle.slice(start, start + prodTablePageSize);
  }, [filteredProductosDetalle, safeProdPage, prodTablePageSize]);

  const devTotalPages = Math.max(1, Math.ceil(reportData.devolucionesAplicadas.length / devTablePageSize));
  const safeDevPage = Math.min(devTablePage, devTotalPages);
  const paginatedDevolucionesAplicadas = useMemo(() => {
    const start = (safeDevPage - 1) * devTablePageSize;
    return reportData.devolucionesAplicadas.slice(start, start + devTablePageSize);
  }, [reportData.devolucionesAplicadas, safeDevPage, devTablePageSize]);

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (fechaUnica) {
      chips.push({
        key: "fechas",
        label: `Día específico: ${formatIsoDateShort(fechaUnica)}`,
        clear: clearDates
      });
    } else if (fechaInicio || fechaFin) {
      chips.push({
        key: "fechas",
        label: `Rango: ${fechaInicio ? formatIsoDateShort(fechaInicio) : "Inicio"} → ${fechaFin ? formatIsoDateShort(fechaFin) : "Hoy"}`,
        clear: clearDates
      });
    }
    if (origen !== "Todos") {
      chips.push({
        key: "origen",
        label: `Canal: ${origen === "ONLINE" ? "Venta Online" : "Punto Físico"}`,
        clear: () => setOrigen("Todos")
      });
    }
    if (metodoPago !== "Todos") {
      chips.push({
        key: "metodo",
        label: `Pago: ${metodoPago}`,
        clear: () => setMetodoPago("Todos")
      });
    }
    if (tipoEntrega !== "Todos") {
      chips.push({
        key: "entrega",
        label: `Entrega: ${tipoEntrega}`,
        clear: () => setTipoEntrega("Todos")
      });
    }
    if (producto !== "Todos") {
      chips.push({
        key: "producto",
        label: `Producto: ${producto}`,
        clear: () => setProducto("Todos")
      });
    }
    if (fidelidad !== "Todos") {
      chips.push({
        key: "fidelidad",
        label: `Fidelidad: ${fidelidad}`,
        clear: () => setFidelidad("Todos")
      });
    }
    if (estadoDevolucion !== "Todos") {
      chips.push({
        key: "devolucion",
        label:
          estadoDevolucion === "con_devolucion"
            ? "Solo con devolución/reembolso"
            : "Solo sin devoluciones",
        clear: () => setEstadoDevolucion("Todos")
      });
    }
    if (montoMin !== "" || montoMax !== "") {
      chips.push({
        key: "monto",
        label: `Monto: $${Number(montoMin || 0).toLocaleString("es-CO")} - ${montoMax !== "" ? `$${Number(montoMax).toLocaleString("es-CO")}` : "∞"}`,
        clear: () => {
          setMontoMin("");
          setMontoMax("");
        }
      });
    }
    if (busqueda.trim()) {
      chips.push({
        key: "busqueda",
        label: `Búsqueda: "${busqueda.trim()}"`,
        clear: () => setBusqueda("")
      });
    }
    return chips;
  }, [
    fechaUnica,
    fechaInicio,
    fechaFin,
    clearDates,
    origen,
    metodoPago,
    tipoEntrega,
    producto,
    fidelidad,
    estadoDevolucion,
    montoMin,
    montoMax,
    busqueda
  ]);

  const clearReportFilters = () => {
    clearDates();
    setOrigen("Todos");
    setMetodoPago("Todos");
    setTipoEntrega("Todos");
    setFidelidad("Todos");
    setProducto("Todos");
    setEstadoDevolucion("Todos");
    setBusqueda("");
    setMontoMin("");
    setMontoMax("");
  };

  const filtersSummaryText = useMemo(() => {
    const nonDateChips = activeFilterChips.filter((c) => c.key !== "fechas");
    if (nonDateChips.length === 0) {
      return `Período: ${activePeriodLabel}${hasCustomDates ? "" : " (sin filtros adicionales)"}`;
    }
    return `Período: ${activePeriodLabel} | ${nonDateChips.map((c) => c.label).join(" · ")}`;
  }, [activePeriodLabel, hasCustomDates, activeFilterChips]);

  const chartConfig = useMemo(() => {
    if (vistaTemporal === "historico") {
      return {
        data: reportData.historicoMensual,
        xKey: "mes",
        barTitle: "Ingresos netos vs. devoluciones por mes (COP)",
        lineTitle: "Volumen de ventas y unidades netas por mes"
      };
    }
    if (vistaTemporal === "fechas") {
      return {
        data: reportData.historicoFechas,
        xKey: "fecha",
        barTitle: "Ingresos netos vs. devoluciones por fecha (COP)",
        lineTitle: "Volumen de ventas y unidades netas por fecha"
      };
    }
    return {
      data: reportData.ingresosDiarios,
      xKey: "dia",
      barTitle: "Ingresos netos vs. devoluciones por día de la semana (COP)",
      lineTitle: "Volumen de ventas y unidades netas por día"
    };
  }, [vistaTemporal, reportData]);

  const { kpis } = reportData;

  const handleExportExcel = async () => {
    const periodSubtitle = activePeriodLabel;
    const dateSuffix = buildReportFileDateSuffix({
      fechaUnica,
      fechaInicio,
      fechaFin,
      fallbackIso: getColombiaDateISO()
    });
    const resumenDestacados = reportData.resumen.slice(6).map((r) => [
      r.label,
      r.value,
      "Indicador destacado del período",
      "Informativo"
    ]);

    await exportWorkbookToExcel({
      fileName: `Reporte_Ventas_Neto_ChazinFood_${dateSuffix}.xlsx`,
      sheets: [
        {
          kind: "sections",
          sheetName: "Resumen Ejecutivo",
          title: "Reporte Comercial de Ventas, Devoluciones y Reembolsos",
          subtitle: periodSubtitle,
          filtersText: filtersSummaryText,
          colWidths: [46, 38, 40, 22],
          kpis: [
            { label: "Ventas Brutas", value: kpis.ingresosBrutos, format: "currency", tone: "slate" },
            {
              label: "Reembolsos Aplicados",
              value: kpis.totalReembolsos > 0 ? -kpis.totalReembolsos : 0,
              format: "currency",
              tone: kpis.totalReembolsos > 0 ? "rose" : "slate"
            },
            { label: "Ingresos Netos Reales", value: kpis.ingresosNetos, format: "currency", tone: "emerald" },
            { label: "Unidades Netas", value: kpis.unidadesNetas, format: "integer", tone: "blue" }
          ],
          sections: [
            {
              title: "Conciliación Financiera y Operativa (Bruto − Devoluciones = Neto Real)",
              headers: ["Indicador Financiero / Operativo", "Valor / Cifra", "Detalle y Referencia", "Estado"],
              columnTypes: ["text", "text", "text", "status"],
              rows: [
                [
                  "Ventas brutas del período",
                  { value: kpis.ingresosBrutos, format: EXCEL_FORMATS.currency, fontWeight: "bold", align: "right" },
                  `${kpis.unidadesBrutas} und. brutas · ${kpis.totalVentasCount} ventas procesadas`,
                  "Completado"
                ],
                [
                  "Devoluciones y reembolsos aplicados",
                  {
                    value: kpis.totalReembolsos > 0 ? -kpis.totalReembolsos : 0,
                    format: EXCEL_FORMATS.currency,
                    fontWeight: "bold",
                    textColor: kpis.totalReembolsos > 0 ? "#991B1B" : "#475569",
                    backgroundColor: kpis.totalReembolsos > 0 ? "#FEF2F2" : undefined,
                    align: "right"
                  },
                  `${kpis.devolucionesAprobadasCount} devoluciones · ${kpis.unidadesDevueltas} und. devueltas`,
                  kpis.totalReembolsos > 0 ? "Anulada" : "Óptimo"
                ],
                [
                  "Reembolsos ya desembolsados",
                  { value: kpis.reembolsosRealizados > 0 ? -kpis.reembolsosRealizados : 0, format: EXCEL_FORMATS.currency, align: "right" },
                  "Reintegros confirmados al cliente",
                  "Realizado"
                ],
                [
                  "Reembolsos pendientes por desembolsar",
                  { value: kpis.reembolsosPendientes > 0 ? -kpis.reembolsosPendientes : 0, format: EXCEL_FORMATS.currency, align: "right" },
                  `${kpis.devolucionesPendientesCount} solicitud(es) pendiente(s) de cierre`,
                  kpis.reembolsosPendientes > 0 ? "Pendiente" : "Óptimo"
                ],
                [
                  { value: "INGRESOS NETOS REALES (BRUTO − REEMBOLSOS)", fontWeight: "bold", textColor: "#166534", backgroundColor: "#F0FDF4" },
                  {
                    value: kpis.ingresosNetos,
                    format: EXCEL_FORMATS.currency,
                    fontWeight: "bold",
                    textColor: "#166534",
                    backgroundColor: "#DCFCE7",
                    align: "right"
                  },
                  {
                    value: `${kpis.unidadesNetas} und. netas vendidas efectivamente`,
                    fontWeight: "bold",
                    textColor: "#166534",
                    backgroundColor: "#F0FDF4"
                  },
                  "Activo"
                ],
                [
                  "Ticket promedio neto por venta",
                  { value: kpis.ticketPromedioNeto, format: EXCEL_FORMATS.currency, fontWeight: "bold", align: "right" },
                  `Ticket promedio bruto: $${kpis.ticketPromedioBruto.toLocaleString("es-CO")} COP`,
                  "Óptimo"
                ],
                [
                  "Tasa de devolución (unidades / dinero)",
                  `${kpis.tasaDevolucionUnidades}% und.  |  ${kpis.tasaReembolsoDinero}% COP`,
                  `${kpis.unidadesDevueltasReembolso} und. reembolsadas · ${kpis.unidadesCambiadas} und. en cambio`,
                  kpis.tasaDevolucionUnidades > 10 ? "Bajo" : "Óptimo"
                ],
                ...resumenDestacados
              ]
            },
            {
              title: "Distribución de Ventas por Método de Pago",
              headers: ["Método de Pago", "N° Ventas", "% Participación", "Clasificación"],
              columnTypes: ["text", "integer", "percent", "status"],
              emptyText: "Sin registros de métodos de pago en el período seleccionado",
              rows: reportData.metodosPago.map((m) => [
                m.name,
                m.count,
                Number(m.value || 0) / 100,
                m.name.toLowerCase().includes("wompi") ? "Wompi" : "Activo"
              ]),
              totals: {
                0: "TOTAL MÉTODOS DE PAGO",
                1: "sum",
                2: "sum"
              }
            }
          ]
        },
        {
          kind: "table",
          sheetName: "Cuadre por Producto",
          title: "Cuadre por Producto — Vendidas vs. Devueltas vs. Netas",
          subtitle: periodSubtitle,
          filtersText: filtersSummaryText,
          sectionTitle: "Desglose de unidades e ingresos conciliados por producto",
          kpis: [
            { label: "Productos Analizados", value: reportData.productosDetalle.length, format: "integer", tone: "slate" },
            { label: "Unidades Vendidas", value: kpis.unidadesBrutas, format: "integer", tone: "blue" },
            { label: "Unidades Devueltas", value: kpis.unidadesDevueltas, format: "integer", tone: kpis.unidadesDevueltas > 0 ? "rose" : "slate" },
            { label: "Unidades Netas", value: kpis.unidadesNetas, format: "integer", tone: "emerald" },
            { label: "Venta Neta Total", value: kpis.ingresosNetos, format: "currency", tone: "emerald" }
          ],
          headers: [
            "Producto",
            "Und. Vendidas",
            "Und. Devueltas",
            "Und. Netas",
            "Venta Bruta (COP)",
            "Reembolsos (COP)",
            "Venta Neta (COP)",
            "% Participación"
          ],
          columnTypes: ["text", "integer", "integer", "integer", "currency", "currency", "currency", "percent"],
          colWidths: [34, 15, 16, 15, 20, 20, 20, 16],
          rows: reportData.productosDetalle.map((p) => [
            p.nombreLimpio,
            p.cantidadBruta,
            p.cantidadDevuelta > 0
              ? { value: p.cantidadDevuelta, textColor: "#991B1B", backgroundColor: "#FEE2E2", fontWeight: "bold", align: "right" }
              : 0,
            { value: p.cantidadNeta, fontWeight: "bold", align: "right" },
            p.ingresosBrutos,
            p.montoReembolsado > 0 ? -p.montoReembolsado : 0,
            { value: p.ingresosNetos, fontWeight: "bold", textColor: "#166534", align: "right" },
            Number(p.porcentaje || 0) / 100
          ]),
          totals: {
            0: "TOTAL GENERAL",
            1: "sum",
            2: "sum",
            3: "sum",
            4: "sum",
            5: "sum",
            6: "sum",
            7: "sum"
          }
        },
        {
          kind: "table",
          sheetName: "Devoluciones",
          title: "Detalle de Devoluciones y Reembolsos Aplicados",
          subtitle: periodSubtitle,
          filtersText: filtersSummaryText,
          sectionTitle: "Registro auditado de devoluciones confirmadas que impactan el cuadre",
          kpis: [
            { label: "Devoluciones Aplicadas", value: kpis.devolucionesAprobadasCount, format: "integer", tone: "slate" },
            { label: "Unidades Devueltas", value: kpis.unidadesDevueltas, format: "integer", tone: "amber" },
            { label: "Total Reembolsado", value: kpis.totalReembolsos > 0 ? -kpis.totalReembolsos : 0, format: "currency", tone: "rose" },
            { label: "Reembolsos Pendientes", value: kpis.reembolsosPendientes > 0 ? -kpis.reembolsosPendientes : 0, format: "currency", tone: kpis.reembolsosPendientes > 0 ? "amber" : "emerald" }
          ],
          headers: [
            "Código Dev.",
            "Venta Asociada",
            "Fecha",
            "Cliente",
            "Productos Devueltos",
            "Resolución",
            "Estado Reembolso",
            "Monto Reembolsado (COP)"
          ],
          columnTypes: ["textId", "textId", "date", "text", "text", "status", "status", "currency"],
          colWidths: [16, 18, 15, 24, 34, 20, 18, 22],
          rows: reportData.devolucionesAplicadas.map((d) => [
            d.codigoDevolucion,
            d.codigoVenta,
            formatDateSafe(d.fecha, "—"),
            d.clienteNombre,
            d.productosResumen || "—",
            d.tipoResolucion,
            d.estadoReembolso,
            d.valorDevuelto > 0 ? -d.valorDevuelto : 0
          ]),
          totals: {
            0: "TOTAL REEMBOLSOS",
            1: "count",
            7: "sum"
          }
        },
        {
          kind: "table",
          sheetName: "Detalle por Fecha",
          title: "Desglose Diario — Ventas Brutas, Reembolsos e Ingreso Neto",
          subtitle: periodSubtitle,
          filtersText: filtersSummaryText,
          sectionTitle: `Consolidado día por día (${reportData.historicoFechas.length} fecha(s) con actividad)`,
          kpis: [
            { label: "Días con Actividad", value: reportData.historicoFechas.length, format: "integer", tone: "slate" },
            { label: "Ventas Brutas", value: kpis.ingresosBrutos, format: "currency", tone: "blue" },
            { label: "Reembolsos", value: kpis.totalReembolsos > 0 ? -kpis.totalReembolsos : 0, format: "currency", tone: "rose" },
            { label: "Ingresos Netos", value: kpis.ingresosNetos, format: "currency", tone: "emerald" }
          ],
          headers: [
            "Fecha",
            "Ventas Brutas (COP)",
            "Reembolsos (COP)",
            "Ingresos Netos (COP)",
            "N° Ventas",
            "Und. Vendidas",
            "Und. Devueltas",
            "Und. Netas"
          ],
          columnTypes: ["date", "currency", "currency", "currency", "integer", "integer", "integer", "integer"],
          colWidths: [16, 22, 20, 22, 14, 15, 16, 15],
          rows: reportData.historicoFechas.map((f) => [
            f.fechaCompleta || f.fecha,
            f.ventasBrutas,
            f.reembolsos > 0 ? -f.reembolsos : 0,
            { value: f.ventas, fontWeight: "bold", textColor: "#166534", align: "right" },
            f.cantidadVentas,
            f.unidadesBrutas ?? 0,
            f.unidadesDevueltas ?? 0,
            f.unidadesNetas ?? 0
          ]),
          totals: {
            0: "TOTAL DIARIO",
            1: "sum",
            2: "sum",
            3: "sum",
            4: "sum",
            5: "sum",
            6: "sum",
            7: "sum"
          }
        },
        {
          kind: "table",
          sheetName: "Histórico Mensual",
          title: "Evolución Mensual — Ventas Brutas, Reembolsos e Ingreso Neto",
          subtitle: periodSubtitle,
          filtersText: filtersSummaryText,
          sectionTitle: "Consolidado mensual del año operativo",
          kpis: [
            { label: "Ventas Brutas", value: kpis.ingresosBrutos, format: "currency", tone: "slate" },
            { label: "Reembolsos", value: kpis.totalReembolsos > 0 ? -kpis.totalReembolsos : 0, format: "currency", tone: "rose" },
            { label: "Ingresos Netos", value: kpis.ingresosNetos, format: "currency", tone: "emerald" },
            { label: "Total Transacciones", value: kpis.totalVentasCount, format: "integer", tone: "blue" }
          ],
          headers: [
            "Mes",
            "Ventas Brutas (COP)",
            "Reembolsos (COP)",
            "Ingresos Netos (COP)",
            "N° Ventas",
            "Und. Vendidas",
            "Und. Devueltas",
            "Und. Netas"
          ],
          columnTypes: ["text", "currency", "currency", "currency", "integer", "integer", "integer", "integer"],
          colWidths: [18, 22, 20, 22, 14, 15, 16, 15],
          rows: reportData.historicoMensual.map((m) => [
            m.mesCompleto,
            m.ventasBrutas,
            m.reembolsos > 0 ? -m.reembolsos : 0,
            { value: m.ventas, fontWeight: "bold", textColor: "#166534", align: "right" },
            m.cantidadVentas,
            m.unidadesBrutas ?? 0,
            m.unidadesDevueltas ?? 0,
            m.unidadesNetas ?? 0
          ]),
          totals: {
            0: "TOTAL CONSOLIDADO",
            1: "sum",
            2: "sum",
            3: "sum",
            4: "sum",
            5: "sum",
            6: "sum",
            7: "sum"
          }
        }
      ]
    });
  };

  const handleExportPDF = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const headerHtml = buildBrandReportHeaderHtml({
      title: "Reporte Comercial de Ventas, Devoluciones y Reembolsos",
      subtitle: activePeriodLabel,
      metaItems: [
        { label: "Ventas analizadas", value: `${kpis.totalVentasCount}` },
        { label: "Devoluciones aplicadas", value: `${kpis.devolucionesAprobadasCount}` }
      ],
      filtersSummary: filtersSummaryText
    });

    const kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Ventas Brutas</div>
          <div class="kpi-value">$${escapeHtml(kpis.ingresosBrutos.toLocaleString("es-CO"))}</div>
          <div class="kpi-sub">${escapeHtml(kpis.unidadesBrutas)} und. vendidas · ${escapeHtml(kpis.totalVentasCount)} ventas</div>
        </div>
        <div class="kpi-card refund">
          <div class="kpi-label">Devoluciones y Reembolsos</div>
          <div class="kpi-value">-$${escapeHtml(kpis.totalReembolsos.toLocaleString("es-CO"))}</div>
          <div class="kpi-sub">${escapeHtml(kpis.unidadesDevueltas)} und. devueltas · ${escapeHtml(kpis.devolucionesAprobadasCount)} dev.</div>
        </div>
        <div class="kpi-card net">
          <div class="kpi-label">Ingresos Netos Reales</div>
          <div class="kpi-value">$${escapeHtml(kpis.ingresosNetos.toLocaleString("es-CO"))}</div>
          <div class="kpi-sub">${escapeHtml(kpis.unidadesNetas)} und. netas · Ticket neto $${escapeHtml(kpis.ticketPromedioNeto.toLocaleString("es-CO"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tasa de Devolución</div>
          <div class="kpi-value">${escapeHtml(kpis.tasaDevolucionUnidades)}%</div>
          <div class="kpi-sub">Impacto financiero: ${escapeHtml(kpis.tasaReembolsoDinero)}%</div>
        </div>
      </div>
    `;

    const prodRowsHtml = reportData.productosDetalle.length > 0
      ? reportData.productosDetalle
          .map(
            (p) => `
          <tr>
            <td><strong>${escapeHtml(p.nombreLimpio)}</strong></td>
            <td class="num">${escapeHtml(p.cantidadBruta)}</td>
            <td class="num ${p.cantidadDevuelta > 0 ? "neg" : ""}">${p.cantidadDevuelta > 0 ? `-${escapeHtml(p.cantidadDevuelta)}` : "0"}</td>
            <td class="num pos">${escapeHtml(p.cantidadNeta)}</td>
            <td class="num">$${escapeHtml(p.ingresosBrutos.toLocaleString("es-CO"))}</td>
            <td class="num ${p.montoReembolsado > 0 ? "neg" : ""}">${p.montoReembolsado > 0 ? `-$${escapeHtml(p.montoReembolsado.toLocaleString("es-CO"))}` : "$0"}</td>
            <td class="num pos">$${escapeHtml(p.ingresosNetos.toLocaleString("es-CO"))}</td>
            <td class="num">${escapeHtml(p.porcentaje)}%</td>
          </tr>
        `
          )
          .join("")
      : `<tr><td colspan="8" class="center">Sin productos registrados para los filtros seleccionados.</td></tr>`;

    const devRowsHtml = reportData.devolucionesAplicadas.length > 0
      ? reportData.devolucionesAplicadas
          .map(
            (d) => `
          <tr>
            <td><strong>${escapeHtml(d.codigoDevolucion)}</strong></td>
            <td>${escapeHtml(d.codigoVenta)}</td>
            <td>${escapeHtml(formatDateSafe(d.fecha, "—"))}</td>
            <td>${escapeHtml(d.clienteNombre)}</td>
            <td>${escapeHtml(d.productosResumen || "—")}</td>
            <td>${escapeHtml(d.tipoResolucion)}</td>
            <td><span class="badge ${d.estadoReembolso === "REALIZADO" ? "" : "badge-amber"}">${escapeHtml(d.estadoReembolso)}</span></td>
            <td class="num neg">${d.valorDevuelto > 0 ? `-$${escapeHtml(d.valorDevuelto.toLocaleString("es-CO"))}` : "$0"}</td>
          </tr>
        `
          )
          .join("")
      : `<tr><td colspan="8" class="center">No se registran devoluciones ni reembolsos aprobados/completados en este período.</td></tr>`;

    const dateRowsHtml = reportData.historicoFechas.length > 0
      ? reportData.historicoFechas
          .map(
            (f) => `
          <tr>
            <td><strong>${escapeHtml(f.fechaCompleta || f.fecha)}</strong></td>
            <td class="num">${escapeHtml(f.cantidadVentas)}</td>
            <td class="num">${escapeHtml(f.unidadesBrutas ?? 0)}</td>
            <td class="num ${Number(f.unidadesDevueltas || 0) > 0 ? "neg" : ""}">${Number(f.unidadesDevueltas || 0) > 0 ? `-${escapeHtml(f.unidadesDevueltas)}` : "0"}</td>
            <td class="num pos">${escapeHtml(f.unidadesNetas ?? 0)}</td>
            <td class="num">$${escapeHtml(f.ventasBrutas.toLocaleString("es-CO"))}</td>
            <td class="num ${f.reembolsos > 0 ? "neg" : ""}">${f.reembolsos > 0 ? `-$${escapeHtml(f.reembolsos.toLocaleString("es-CO"))}` : "$0"}</td>
            <td class="num pos">$${escapeHtml(f.ventas.toLocaleString("es-CO"))}</td>
          </tr>
        `
          )
          .join("")
      : `<tr><td colspan="8" class="center">Sin ventas registradas para las fechas seleccionadas.</td></tr>`;

    const activeMonths = reportData.historicoMensual.filter((m) => m.cantidadVentas > 0 || m.reembolsos > 0);
    const monthRowsHtml = activeMonths.length > 0
      ? activeMonths
          .map(
            (m) => `
          <tr>
            <td><strong>${escapeHtml(m.mesCompleto)}</strong></td>
            <td class="num">${escapeHtml(m.cantidadVentas)}</td>
            <td class="num">${escapeHtml(m.unidadesNetas)}</td>
            <td class="num">$${escapeHtml(m.ventasBrutas.toLocaleString("es-CO"))}</td>
            <td class="num ${m.reembolsos > 0 ? "neg" : ""}">${m.reembolsos > 0 ? `-$${escapeHtml(m.reembolsos.toLocaleString("es-CO"))}` : "$0"}</td>
            <td class="num pos">$${escapeHtml(m.ventas.toLocaleString("es-CO"))}</td>
          </tr>
        `
          )
          .join("")
      : `<tr><td colspan="6" class="center">Sin movimientos mensuales en el rango seleccionado.</td></tr>`;

    const html = `
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>Reporte de Ventas Neto - Chazin Food</title>
          <style>${BRAND_REPORT_CSS}</style>
        </head>
        <body>
          ${headerHtml}
          ${kpiHtml}

          <h2 class="section-title">1. Cuadre de Unidades e Ingresos por Producto</h2>
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th class="num">Vendidas</th>
                <th class="num">Devueltas</th>
                <th class="num">Netas</th>
                <th class="num">Venta Bruta</th>
                <th class="num">Reembolsos</th>
                <th class="num">Venta Neta</th>
                <th class="num">% Part.</th>
              </tr>
            </thead>
            <tbody>
              ${prodRowsHtml}
              <tr class="total-row">
                <td>TOTAL CONCILIADO</td>
                <td class="num">${escapeHtml(kpis.unidadesBrutas)}</td>
                <td class="num neg">${kpis.unidadesDevueltas > 0 ? `-${escapeHtml(kpis.unidadesDevueltas)}` : "0"}</td>
                <td class="num pos">${escapeHtml(kpis.unidadesNetas)}</td>
                <td class="num">$${escapeHtml(kpis.ingresosBrutos.toLocaleString("es-CO"))}</td>
                <td class="num neg">${kpis.totalReembolsos > 0 ? `-$${escapeHtml(kpis.totalReembolsos.toLocaleString("es-CO"))}` : "$0"}</td>
                <td class="num pos">$${escapeHtml(kpis.ingresosNetos.toLocaleString("es-CO"))}</td>
                <td class="num">100%</td>
              </tr>
            </tbody>
          </table>

          <h2 class="section-title">2. Detalle de Devoluciones y Reembolsos Aplicados</h2>
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Venta</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Productos Devueltos</th>
                <th>Resolución</th>
                <th>Reembolso</th>
                <th class="num">Monto Descontado</th>
              </tr>
            </thead>
            <tbody>
              ${devRowsHtml}
            </tbody>
          </table>

          <h2 class="section-title">3. Desglose Diario por Fecha (${escapeHtml(reportData.historicoFechas.length)} día(s) con actividad)</h2>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th class="num">N° Ventas</th>
                <th class="num">Und. Vendidas</th>
                <th class="num">Und. Devueltas</th>
                <th class="num">Und. Netas</th>
                <th class="num">Ventas Brutas</th>
                <th class="num">Reembolsos</th>
                <th class="num">Ingreso Neto</th>
              </tr>
            </thead>
            <tbody>
              ${dateRowsHtml}
              ${
                reportData.historicoFechas.length > 0
                  ? `<tr class="total-row">
                <td>TOTAL DEL PERÍODO</td>
                <td class="num">${escapeHtml(kpis.totalVentasCount)}</td>
                <td class="num">${escapeHtml(kpis.unidadesBrutas)}</td>
                <td class="num neg">${kpis.unidadesDevueltas > 0 ? `-${escapeHtml(kpis.unidadesDevueltas)}` : "0"}</td>
                <td class="num pos">${escapeHtml(kpis.unidadesNetas)}</td>
                <td class="num">$${escapeHtml(kpis.ingresosBrutos.toLocaleString("es-CO"))}</td>
                <td class="num neg">${kpis.totalReembolsos > 0 ? `-$${escapeHtml(kpis.totalReembolsos.toLocaleString("es-CO"))}` : "$0"}</td>
                <td class="num pos">$${escapeHtml(kpis.ingresosNetos.toLocaleString("es-CO"))}</td>
              </tr>`
                  : ""
              }
            </tbody>
          </table>

          <h2 class="section-title">4. Consolidado Mensual (Bruto vs. Reembolsos vs. Neto)</h2>
          <table>
            <thead>
              <tr>
                <th>Mes</th>
                <th class="num">N° Ventas</th>
                <th class="num">Und. Netas</th>
                <th class="num">Ventas Brutas</th>
                <th class="num">Reembolsos</th>
                <th class="num">Ingreso Neto</th>
              </tr>
            </thead>
            <tbody>
              ${monthRowsHtml}
            </tbody>
          </table>

          ${buildBrandReportFooterHtml("Reporte Financiero de Ventas y Devoluciones")}
          <script>
            window.onload = function() {
              setTimeout(function() { window.print(); }, 250);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.opener = null;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const productColors = ["#3d9a72", "#3d9a72", "#34D399", "#6EE7B7", "#A7F3D0", "#D1FAE5"];
  const paymentColors = ["#3d9a72", "#5d82a8", "#be8636", "#826fb0"];
  const chartAxisTickColor = isDark ? "#94A3B8" : "#475569";
  const chartGridColor = isDark ? "#334155" : "#CBD5E1";
  const chartGridOpacity = isDark ? 0.45 : 0.65;
  const chartCursorFill = isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(100, 116, 139, 0.10)";

  return (
    <div className="space-y-6">
      {/* Encabezado corporativo con Logo de Chazin Food y controles de exportación */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-gray-800">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-red-50/80 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900/50 p-1.5 flex items-center justify-center shrink-0 shadow-2xs">
            <img
              src={logoImg}
              alt="Logo Chazin Food"
              width="40"
              height="40"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-gray-100">
                Reportes Comerciales &amp; Conciliación Neta
              </h2>
              <HelpTooltip
                title="Conciliación Bruto vs. Neto"
                content="Los totales netos descuentan automáticamente las unidades devueltas y reembolsos aprobados o completados. Puedes combinar los filtros inferiores antes de exportar a Excel o PDF."
              />
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                {activePeriodLabel.toUpperCase()}
              </span>
              {loading && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                  <RotateCw className="w-3 h-3 animate-spin" />
                  <span>Actualizando…</span>
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Cruce real de unidades vendidas, devoluciones, reembolsos e ingresos netos de Chazin Food
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          {/* Selector de Vista Temporal */}
          <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-2xl p-1 border border-gray-200/80 dark:border-gray-700/80 shadow-2xs overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setVistaTemporal("historico")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                vistaTemporal === "historico"
                  ? "bg-white dark:bg-gray-700 text-[#d2414c] shadow-xs"
                  : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>Mensual</span>
            </button>
            <button
              type="button"
              onClick={() => setVistaTemporal("semanal")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                vistaTemporal === "semanal"
                  ? "bg-white dark:bg-gray-700 text-[#d2414c] shadow-xs"
                  : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Semanal</span>
            </button>
            <button
              type="button"
              onClick={() => setVistaTemporal("fechas")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                vistaTemporal === "fechas"
                  ? "bg-white dark:bg-gray-700 text-[#d2414c] shadow-xs"
                  : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              <History className="w-3.5 h-3.5 shrink-0" />
              <span>Por Fecha</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="px-3.5 py-2 bg-[#d2414c] hover:bg-[#bf3742] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <FileText className="w-4 h-4" />
            <span>PDF con Logo</span>
          </button>
        </div>
      </div>

      {/* PANEL DE FILTROS ESPECÍFICOS DE REPORTES */}
      <div className="bg-gray-50/80 dark:bg-gray-800/40 rounded-2xl border border-gray-200/80 dark:border-gray-800 overflow-visible">
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-gray-200/70 dark:border-gray-800">
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className="flex items-center gap-2 text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-100 cursor-pointer"
          >
            <Filter className="w-4 h-4 text-[#d2414c]" />
            <span>Filtros Específicos del Reporte</span>
            {activeFilterChips.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-extrabold">
                {activeFilterChips.length}
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-gray-400 transition-transform ${filtersOpen ? "rotate-180" : ""}`}
            />
          </button>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-gray-500 dark:text-gray-400 font-medium">
              Analizando <strong className="text-gray-900 dark:text-gray-100">{kpis.totalVentasCount}</strong> ventas y{" "}
              <strong className="text-rose-600 dark:text-rose-400">{kpis.devolucionesAprobadasCount}</strong> devoluciones aplicadas
            </span>
            {activeFilterChips.length > 0 && (
              <button
                type="button"
                onClick={clearReportFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#d2414c] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpiar filtros</span>
              </button>
            )}
          </div>
        </div>

        {filtersOpen && (
          <div className="p-4 space-y-3.5">
            {/* Filtro dedicado por fechas específicas (sincronizado con backend) */}
            <div className="p-3 rounded-xl bg-white dark:bg-gray-900/80 border border-gray-200/80 dark:border-gray-700/80 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-100">
                  <Calendar className="w-3.5 h-3.5 text-[#d2414c]" />
                  <span>Consulta por Fecha Específica o Rango de Fechas</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFechaUnica(todayISO)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      fechaUnica === todayISO
                        ? "bg-[#d2414c] text-white border-[#d2414c]"
                        : "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-[#d2414c]/60 hover:text-[#d2414c]"
                    }`}
                  >
                    Hoy
                  </button>
                  <button
                    type="button"
                    onClick={() => setFechaUnica(yesterdayISO)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      fechaUnica === yesterdayISO
                        ? "bg-[#d2414c] text-white border-[#d2414c]"
                        : "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-[#d2414c]/60 hover:text-[#d2414c]"
                    }`}
                  >
                    Ayer
                  </button>
                  {hasCustomDates && (
                    <button
                      type="button"
                      onClick={clearDates}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors cursor-pointer"
                    >
                      Quitar fechas
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Día específico */}
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                    Día específico (fecha exacta)
                  </label>
                  <input
                    type="date"
                    value={fechaUnica}
                    max={todayISO}
                    aria-label="Filtrar reporte por día específico"
                    onChange={(e) => setFechaUnica(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50/70 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c]"
                  />
                </div>

                {/* Fecha Desde */}
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                    Fecha inicio (Desde)
                  </label>
                  <input
                    type="date"
                    value={fechaInicio}
                    max={fechaFin || todayISO}
                    aria-label="Fecha inicio del reporte"
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50/70 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c]"
                  />
                </div>

                {/* Fecha Hasta */}
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                    Fecha fin (Hasta)
                  </label>
                  <input
                    type="date"
                    value={fechaFin}
                    min={fechaInicio || undefined}
                    max={todayISO}
                    aria-label="Fecha fin del reporte"
                    onChange={(e) => setFechaFin(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50/70 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Búsqueda específica */}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                  Buscar por cliente, cédula, factura o producto
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Ej: VEN-0024, María, Hamburguesa Clásica..."
                    className="w-full pl-9 pr-8 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c]"
                  />
                  {busqueda && (
                    <button
                      type="button"
                      onClick={() => setBusqueda("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Producto específico (Combobox buscable y agrupado por categoría, escalable a 100+ productos) */}
              <div>
                <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                  Producto específico
                </label>
                <SearchableSelect
                  value={producto}
                  onChange={setProducto}
                  options={groupedProductOptions}
                  allOptionValue="Todos"
                  allOptionLabel={`Todos los productos (${productosDisponibles.length})`}
                  placeholder="Todos los productos"
                  searchPlaceholder="Buscar producto o categoría..."
                  emptyMessage="Ningún producto coincide con tu búsqueda"
                  ariaLabel="Filtrar reporte por producto específico"
                />
              </div>

              {/* Canal / Origen */}
              <div>
                <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                  Canal de Venta
                </label>
                <select
                  value={origen}
                  onChange={(e) => setOrigen(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c] cursor-pointer"
                >
                  <option value="Todos">Todos los canales</option>
                  <option value="ONLINE">Venta Online (Web)</option>
                  <option value="PUNTO_FISICO">Punto Físico (POS)</option>
                </select>
              </div>

              {/* Método de pago */}
              <div>
                <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                  Método de Pago
                </label>
                <select
                  value={metodoPago}
                  onChange={(e) => setMetodoPago(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c] cursor-pointer"
                >
                  <option value="Todos">Todos los métodos</option>
                  <option value="Wompi">Wompi (En Línea)</option>
                  <option value="Efectivo">Efectivo (Punto Físico)</option>
                  <option value="Tarjeta">Tarjeta</option>
                  <option value="Transferencia">Transferencia</option>
                </select>
              </div>

              {/* Tipo de Entrega */}
              <div>
                <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                  Modalidad de Entrega
                </label>
                <select
                  value={tipoEntrega}
                  onChange={(e) => setTipoEntrega(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c] cursor-pointer"
                >
                  <option value="Todos">Todas las modalidades</option>
                  <option value="Domicilio">Domicilio</option>
                  <option value="En Mesa">En Mesa</option>
                </select>
              </div>

              {/* Filtro de Devoluciones / Reembolsos */}
              <div>
                <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                  Impacto de Devoluciones
                </label>
                <select
                  value={estadoDevolucion}
                  onChange={(e) => setEstadoDevolucion(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c] cursor-pointer"
                >
                  <option value="Todos">Todas las ventas</option>
                  <option value="con_devolucion">Solo ventas con devolución</option>
                  <option value="sin_devolucion">Solo ventas sin devolución</option>
                </select>
              </div>

              {/* Fidelidad Cliente */}
              <div>
                <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                  Nivel de Fidelidad
                </label>
                <select
                  value={fidelidad}
                  onChange={(e) => setFidelidad(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c] cursor-pointer"
                >
                  <option value="Todos">Todos los niveles</option>
                  <option value="VIP">VIP (15%)</option>
                  <option value="Frecuente">Frecuente (10%)</option>
                  <option value="Regular">Regular (5%)</option>
                  <option value="Nuevo">Nuevo</option>
                </select>
              </div>

              {/* Rango de monto */}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                  Rango de valor de venta (COP)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    placeholder="Mínimo ej: 15000"
                    value={montoMin}
                    onChange={(e) => setMontoMin(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c]"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Máximo ej: 120000"
                    value={montoMax}
                    onChange={(e) => setMontoMax(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c]"
                  />
                </div>
              </div>
            </div>

            {activeFilterChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-200/60 dark:border-gray-700/60">
                {activeFilterChips.map((chip) => (
                  <span
                    key={chip.key}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[11px] font-semibold text-gray-700 dark:text-gray-200"
                  >
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      onClick={chip.clear}
                      className="text-gray-400 hover:text-[#d2414c] cursor-pointer"
                      aria-label={`Quitar filtro ${chip.label}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4 TARJETAS DE CONCILIACIÓN FINANCIERA Y DE UNIDADES */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* 1. Ventas Brutas */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl p-4 border border-gray-200/80 dark:border-gray-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Ventas Brutas
            </span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-gray-900 dark:text-gray-100">
            ${kpis.ingresosBrutos.toLocaleString("es-CO")}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            {kpis.unidadesBrutas} und. vendidas · {kpis.totalVentasCount}{" "}
            {kpis.totalVentasCount === 1 ? "venta" : "ventas"}
          </p>
        </div>

        {/* 2. Devoluciones y Reembolsos */}
        <div className="bg-rose-50/50 dark:bg-rose-950/20 rounded-2xl p-4 border border-rose-200/80 dark:border-rose-900/50 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              Devoluciones &amp; Reembolsos
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <RotateCw className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-rose-700 dark:text-rose-400">
            {kpis.totalReembolsos > 0 ? `-$${kpis.totalReembolsos.toLocaleString("es-CO")}` : "$0"}
          </p>
          <p className="text-xs text-rose-700/80 dark:text-rose-300/80 font-medium">
            {kpis.unidadesDevueltas} und. devueltas · {kpis.devolucionesAprobadasCount}{" "}
            {kpis.devolucionesAprobadasCount === 1 ? "devolución" : "devoluciones"}
          </p>
        </div>

        {/* 3. Ingresos Netos Reales */}
        <div className="bg-emerald-50/60 dark:bg-emerald-950/20 rounded-2xl p-4 border border-emerald-200/90 dark:border-emerald-900/50 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Ingresos Netos Reales
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400">
            ${kpis.ingresosNetos.toLocaleString("es-CO")}
          </p>
          <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 font-medium">
            {kpis.unidadesNetas} und. netas · Ticket neto ${kpis.ticketPromedioNeto.toLocaleString("es-CO")}
          </p>
        </div>

        {/* 4. Impacto y Tasa de Devolución */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl p-4 border border-gray-200/80 dark:border-gray-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Tasa de Devolución
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-gray-900 dark:text-gray-100">
            {kpis.tasaDevolucionUnidades}%
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            Financiero: {kpis.tasaReembolsoDinero}%
            {kpis.devolucionesPendientesCount > 0 && (
              <span className="ml-1 text-amber-600 dark:text-amber-400 font-bold">
                · {kpis.devolucionesPendientesCount} en revisión
              </span>
            )}
          </p>
        </div>
      </div>

      {/* CHART 1: Ingresos Netos vs. Devoluciones/Reembolsos */}
      <div className="bg-gray-50 dark:bg-gray-900 rounded-2xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <p className="font-bold text-gray-800 dark:text-gray-100 text-sm">
              {chartConfig.barTitle}
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Comparativo real entre ingresos netos retenidos y montos reembolsados por devoluciones
            </p>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800/60">
            COP ($) Neto
          </span>
        </div>
        {chartConfig.data.length === 0 ? (
          <div className="h-[220px] flex flex-col items-center justify-center text-center px-4 text-gray-500 dark:text-gray-400">
            <Calendar className="w-8 h-8 text-gray-300 dark:text-gray-600 mb-2" />
            <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
              No se registran movimientos financieros para {activePeriodLabel.toLowerCase()}
            </p>
            <p className="text-[11px] mt-0.5">
              Prueba seleccionando otra fecha específica o ampliando el rango de consulta.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={chartConfig.data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} strokeOpacity={chartGridOpacity} />
              <XAxis dataKey={chartConfig.xKey} tick={{ fontSize: 11, fill: chartAxisTickColor }} />
              <YAxis tickFormatter={formatCompactMoney} tick={{ fontSize: 11, fill: chartAxisTickColor }} width={58} />
              <Tooltip
                content={<CustomChartTooltip mode="money" />}
                cursor={{ fill: chartCursorFill }}
              />
              <Legend wrapperStyle={{ fontSize: "11px", color: chartAxisTickColor }} />
              <Bar dataKey="ventas" name="Ingresos Netos" fill="#3d9a72" radius={[5, 5, 0, 0]} maxBarSize={48} />
              <Bar dataKey="reembolsos" name="Reembolsos" fill="#d2414c" radius={[5, 5, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* CHART 2: Volumen de Ventas y Unidades Netas */}
      <div className="bg-gray-50 dark:bg-gray-900 rounded-2xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <p className="font-bold text-gray-800 dark:text-gray-100 text-sm">
              {chartConfig.lineTitle}
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Seguimiento de transacciones y unidades netas descontando devoluciones confirmadas
            </p>
          </div>
          <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-0.5 rounded-lg border border-blue-200 dark:border-blue-800/60">
            Transacciones &amp; Unidades
          </span>
        </div>
        {chartConfig.data.length === 0 ? (
          <div className="h-[190px] flex flex-col items-center justify-center text-center px-4 text-gray-500 dark:text-gray-400">
            <TrendingUp className="w-7 h-7 text-gray-300 dark:text-gray-600 mb-2" />
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
              Sin volumen de ventas en el rango seleccionado
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartConfig.data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} strokeOpacity={chartGridOpacity} />
              <XAxis dataKey={chartConfig.xKey} tick={{ fontSize: 11, fill: chartAxisTickColor }} />
              <YAxis tick={{ fontSize: 11, fill: chartAxisTickColor }} allowDecimals={false} />
              <Tooltip
                content={<CustomChartTooltip mode="volume" />}
                cursor={{ stroke: "rgba(59, 130, 246, 0.4)", strokeWidth: 1.5 }}
              />
              <Legend wrapperStyle={{ fontSize: "11px", color: chartAxisTickColor }} />
              <Line
                type="monotone"
                dataKey="cantidadVentas"
                name="Ventas"
                stroke="#5d82a8"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: "#5d82a8" }}
                activeDot={{ r: 6 }}
              />
              <Line
                type="monotone"
                dataKey="unidadesNetas"
                name="Unidades Netas"
                stroke="#3d9a72"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={{ r: 3, fill: "#3d9a72" }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* GRID: Top Productos (Netas) & Métodos de pago */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-gray-50 dark:bg-gray-900 rounded-2xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="font-bold text-gray-800 dark:text-gray-100 text-sm">
              Top Productos por Unidades Netas
            </p>
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 bg-gray-200/60 dark:bg-gray-800 px-2 py-0.5 rounded-md">
              Descontando devoluciones
            </span>
          </div>
          {reportData.productosMasVendidos.length === 0 ? (
            <div className="h-[250px] flex flex-col items-center justify-center text-center px-4 text-gray-500 dark:text-gray-400">
              <Package className="w-7 h-7 text-gray-300 dark:text-gray-600 mb-2" />
              <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Sin productos vendidos para los criterios aplicados
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                layout="vertical"
                data={reportData.productosMasVendidos}
                margin={{ top: 5, right: 12, left: 0, bottom: 22 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} strokeOpacity={chartGridOpacity} horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: chartAxisTickColor }}
                  label={{
                    value: "Unidades netas vendidas",
                    position: "insideBottom",
                    offset: -12,
                    fill: chartAxisTickColor,
                    fontSize: 11,
                    fontWeight: 600
                  }}
                />
                <YAxis
                  dataKey="nombreLimpio"
                  type="category"
                  tick={{ fontSize: 11, fill: chartAxisTickColor }}
                  width={120}
                  tickLine={false}
                  tickFormatter={(val) => (val && val.length > 18 ? `${val.substring(0, 16)}...` : val)}
                />
                <Tooltip
                  content={<CustomChartTooltip mode="product" />}
                  cursor={{ fill: chartCursorFill }}
                  allowEscapeViewBox={{ x: true, y: true }}
                  wrapperStyle={{ zIndex: 1000, pointerEvents: "none" }}
                />
                <Bar dataKey="cantidadNeta" name="Unidades netas" radius={[0, 4, 4, 0]} barSize={18}>
                  {reportData.productosMasVendidos.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={productColors[index % productColors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Métodos de pago */}
        <div className="bg-gray-50 dark:bg-gray-900 rounded-2xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="font-bold text-gray-800 dark:text-gray-100 text-sm">
              Distribución por Método de Pago
            </p>
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 bg-gray-200/60 dark:bg-gray-800 px-2 py-0.5 rounded-md">
              Distribución 100%
            </span>
          </div>
          {reportData.metodosPago.length === 0 ? (
            <div className="h-[250px] flex flex-col items-center justify-center text-center px-4 text-gray-500 dark:text-gray-400">
              <DollarSign className="w-7 h-7 text-gray-300 dark:text-gray-600 mb-2" />
              <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Sin pagos registrados para las fechas seleccionadas
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="w-full sm:w-[55%] max-w-[240px] mx-auto h-[190px] relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={reportData.metodosPago}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={75}
                      paddingAngle={3}
                      dataKey="value"
                      onMouseEnter={(_, index) => setActiveIndex(index)}
                      onMouseLeave={() => setActiveIndex(null)}
                    >
                      {reportData.metodosPago.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={paymentColors[index % paymentColors.length]}
                          style={{
                            filter: activeIndex === index ? "drop-shadow(0px 4px 6px rgba(0,0,0,0.15))" : "none",
                            transition: "all 0.2s ease",
                            cursor: "pointer"
                          }}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                {(() => {
                  const activeMethod = activeIndex !== null ? reportData.metodosPago[activeIndex] : null;
                  return (
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                      <span className="text-[11px] text-gray-400 dark:text-gray-500 font-bold uppercase tracking-wider truncate max-w-[110px]">
                        {activeMethod ? activeMethod.name : "Total Ventas"}
                      </span>
                      <span className="text-xl font-extrabold text-gray-900 dark:text-gray-100">
                        {activeMethod ? `${activeMethod.value}%` : `${reportData.totalMetodosCount}`}
                      </span>
                      <span className="text-[10px] text-gray-400 font-medium">
                        {activeMethod ? `${activeMethod.count} vnt.` : "ventas"}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-col justify-center gap-3 w-full sm:w-auto">
                {reportData.metodosPago.map((entry, index) => (
                  <div
                    key={entry.name}
                    className={`flex items-center gap-2 cursor-pointer transition-all duration-200 ${
                      activeIndex === index ? "font-bold text-gray-800 dark:text-gray-100 scale-105" : "text-gray-600 dark:text-gray-400"
                    }`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                  >
                    <span
                      className="w-3 h-3 rounded-full inline-block shrink-0"
                      style={{
                        backgroundColor: paymentColors[index % paymentColors.length],
                        transform: activeIndex === index ? "scale(1.2)" : "scale(1)",
                        transition: "all 0.2s ease"
                      }}
                    />
                    <span className="text-xs sm:text-sm">
                      {entry.name} <span className="font-bold">({entry.value}%)</span>
                      <span className="text-[11px] text-gray-400 block sm:inline sm:ml-1">
                        · {entry.count} {entry.count === 1 ? "venta" : "ventas"}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* DESGLOSE DIARIO POR FECHA */}
      <div className="border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden bg-white dark:bg-gray-900 shadow-2xs">
        <div className="bg-gray-50 dark:bg-gray-800/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-gray-200/80 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#d2414c] shrink-0" />
            <div>
              <p className="font-bold text-gray-800 dark:text-gray-100 text-sm">
                Desglose Diario por Fecha
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Consolidado día por día para {activePeriodLabel} (Ventas Brutas − Reembolsos = Ingreso Neto)
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-800 whitespace-nowrap self-start sm:self-auto">
            {reportData.historicoFechas.length}{" "}
            {reportData.historicoFechas.length === 1 ? "día con ventas" : "días con ventas"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50/70 dark:bg-gray-800/40 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
                <th className="px-4 py-2.5">Fecha</th>
                <th className="px-3 py-2.5 text-right">N° Ventas</th>
                <th className="px-3 py-2.5 text-right">Und. Vendidas</th>
                <th className="px-3 py-2.5 text-right">Und. Devueltas</th>
                <th className="px-3 py-2.5 text-right">Und. Netas</th>
                <th className="px-3 py-2.5 text-right">Ventas Brutas</th>
                <th className="px-3 py-2.5 text-right">Reembolsos</th>
                <th className="px-4 py-2.5 text-right">Ingreso Neto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {reportData.historicoFechas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                    No se registraron ventas para las fechas y filtros seleccionados.
                  </td>
                </tr>
              ) : (
                paginatedHistoricoFechas.map((f) => (
                  <tr key={f.fechaKey} className="hover:bg-gray-50/60 dark:hover:bg-gray-800/30 transition-colors">
                    <td className="px-4 py-2.5 font-bold text-gray-900 dark:text-gray-100 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setFechaUnica(f.fechaKey)}
                        title="Filtrar solo esta fecha específica"
                        className="hover:text-[#d2414c] hover:underline transition-colors cursor-pointer"
                      >
                        {f.fechaCompleta || f.fecha}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-gray-700 dark:text-gray-300 tabular-nums">
                      {f.cantidadVentas}
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-700 dark:text-gray-300 tabular-nums">
                      {f.unidadesBrutas ?? 0}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${Number(f.unidadesDevueltas || 0) > 0 ? "text-rose-600 dark:text-rose-400" : "text-gray-400"}`}>
                      {Number(f.unidadesDevueltas || 0) > 0 ? `-${f.unidadesDevueltas}` : "0"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {f.unidadesNetas ?? 0}
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-700 dark:text-gray-300 tabular-nums">
                      ${f.ventasBrutas.toLocaleString("es-CO")}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${f.reembolsos > 0 ? "text-rose-600 dark:text-rose-400" : "text-gray-400"}`}>
                      {f.reembolsos > 0 ? `-$${f.reembolsos.toLocaleString("es-CO")}` : "$0"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      ${f.ventas.toLocaleString("es-CO")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {reportData.historicoFechas.length > 0 && (
              <tfoot>
                <tr className="bg-gray-100/90 dark:bg-gray-800/80 border-t-2 border-gray-200 dark:border-gray-700 font-extrabold text-gray-900 dark:text-gray-100">
                  <td className="px-4 py-3">TOTAL CONCILIADO</td>
                  <td className="px-3 py-3 text-right tabular-nums">{kpis.totalVentasCount}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{kpis.unidadesBrutas}</td>
                  <td className="px-3 py-3 text-right text-rose-600 dark:text-rose-400 tabular-nums">
                    {kpis.unidadesDevueltas > 0 ? `-${kpis.unidadesDevueltas}` : "0"}
                  </td>
                  <td className="px-3 py-3 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {kpis.unidadesNetas}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    ${kpis.ingresosBrutos.toLocaleString("es-CO")}
                  </td>
                  <td className="px-3 py-3 text-right text-rose-600 dark:text-rose-400 tabular-nums">
                    {kpis.totalReembolsos > 0 ? `-$${kpis.totalReembolsos.toLocaleString("es-CO")}` : "$0"}
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                    ${kpis.ingresosNetos.toLocaleString("es-CO")}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {reportData.historicoFechas.length > 10 && (
          <div className="px-4 py-2.5 bg-gray-50/70 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-gray-500 dark:text-gray-400">
            <div className="flex items-center gap-2">
              <span>Mostrar:</span>
              <select
                value={dateTablePageSize}
                onChange={(e) => setDateTablePageSize(Number(e.target.value))}
                aria-label="Fechas por página"
                className="px-2 py-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg font-semibold text-gray-700 dark:text-gray-200 cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
              <span>
                Mostrando {(safeDatePage - 1) * dateTablePageSize + 1}–
                {Math.min(safeDatePage * dateTablePageSize, reportData.historicoFechas.length)} de{" "}
                <strong className="text-gray-800 dark:text-gray-200">{reportData.historicoFechas.length}</strong> fechas
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="mr-1.5">
                Página {safeDatePage} de {dateTotalPages}
              </span>
              <button
                type="button"
                onClick={() => setDateTablePage(1)}
                disabled={safeDatePage === 1}
                className="p-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Primera página"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDateTablePage((p) => Math.max(1, p - 1))}
                disabled={safeDatePage === 1}
                className="p-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Página anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 py-0.5 bg-[#d2414c] text-white font-bold rounded-lg text-xs">
                {safeDatePage}
              </span>
              <button
                type="button"
                onClick={() => setDateTablePage((p) => Math.min(dateTotalPages, p + 1))}
                disabled={safeDatePage === dateTotalPages}
                className="p-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Página siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDateTablePage(dateTotalPages)}
                disabled={safeDatePage === dateTotalPages}
                className="p-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Última página"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* TABLA DETALLADA DE CUADRE POR PRODUCTO: VENDIDAS - DEVUELTAS = NETAS */}
      <div className="border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden bg-white dark:bg-gray-900 shadow-2xs">
        <div className="bg-gray-50 dark:bg-gray-800/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-gray-200/80 dark:border-gray-800">
          <div>
            <p className="font-bold text-gray-800 dark:text-gray-100 text-sm">
              Cuadre de Unidades e Ingresos por Producto
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Descuento exacto de unidades devueltas y reembolsos por producto (Bruto − Devoluciones = Neto)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {reportData.productosDetalle.length > 5 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={prodTableSearch}
                  onChange={(e) => setProdTableSearch(e.target.value)}
                  placeholder="Filtrar producto..."
                  aria-label="Filtrar tabla de cuadre por producto"
                  className="w-44 sm:w-52 pl-8 pr-7 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/20"
                />
                {prodTableSearch && (
                  <button
                    type="button"
                    onClick={() => setProdTableSearch("")}
                    aria-label="Limpiar búsqueda de producto"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#d2414c] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
              {filteredProductosDetalle.length === reportData.productosDetalle.length
                ? `${reportData.productosDetalle.length} productos`
                : `${filteredProductosDetalle.length} de ${reportData.productosDetalle.length}`}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50/70 dark:bg-gray-800/40 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
                <th className="px-4 py-2.5">Producto</th>
                <th className="px-3 py-2.5 text-right">Vendidas</th>
                <th className="px-3 py-2.5 text-right">Devueltas</th>
                <th className="px-3 py-2.5 text-right">Netas</th>
                <th className="px-3 py-2.5 text-right">Venta Bruta</th>
                <th className="px-3 py-2.5 text-right">Reembolsos</th>
                <th className="px-3 py-2.5 text-right">Venta Neta</th>
                <th className="px-4 py-2.5 text-right">% Part.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {filteredProductosDetalle.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                    {prodTableSearch.trim() ? (
                      <div className="flex flex-col items-center gap-2">
                        <span>No hay productos que coincidan con &ldquo;{prodTableSearch}&rdquo;.</span>
                        <button
                          type="button"
                          onClick={() => setProdTableSearch("")}
                          className="text-xs font-bold text-[#d2414c] hover:underline cursor-pointer"
                        >
                          Limpiar búsqueda
                        </button>
                      </div>
                    ) : (
                      "No hay productos vendidos con los filtros seleccionados."
                    )}
                  </td>
                </tr>
              ) : (
                paginatedProductosDetalle.map((p) => (
                  <tr key={p.nombreLimpio} className="hover:bg-gray-50/60 dark:hover:bg-gray-800/30 transition-colors">
                    <td className="px-4 py-2.5 font-semibold text-gray-900 dark:text-gray-100">
                      {p.nombreLimpio}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-gray-700 dark:text-gray-300 tabular-nums">
                      {p.cantidadBruta}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${p.cantidadDevuelta > 0 ? "text-rose-600 dark:text-rose-400" : "text-gray-400"}`}>
                      {p.cantidadDevuelta > 0 ? `-${p.cantidadDevuelta}` : "0"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {p.cantidadNeta}
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-700 dark:text-gray-300 tabular-nums">
                      ${p.ingresosBrutos.toLocaleString("es-CO")}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${p.montoReembolsado > 0 ? "text-rose-600 dark:text-rose-400" : "text-gray-400"}`}>
                      {p.montoReembolsado > 0 ? `-$${p.montoReembolsado.toLocaleString("es-CO")}` : "$0"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      ${p.ingresosNetos.toLocaleString("es-CO")}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                      {p.porcentaje}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {reportData.productosDetalle.length > 0 && (
              <tfoot>
                <tr className="bg-gray-100/90 dark:bg-gray-800/80 border-t-2 border-gray-200 dark:border-gray-700 font-extrabold text-gray-900 dark:text-gray-100">
                  <td className="px-4 py-3">
                    {prodTableSearch.trim() ? "TOTAL CONCILIADO (GLOBAL)" : "TOTAL CONCILIADO"}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{kpis.unidadesBrutas}</td>
                  <td className="px-3 py-3 text-right text-rose-600 dark:text-rose-400 tabular-nums">
                    {kpis.unidadesDevueltas > 0 ? `-${kpis.unidadesDevueltas}` : "0"}
                  </td>
                  <td className="px-3 py-3 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {kpis.unidadesNetas}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    ${kpis.ingresosBrutos.toLocaleString("es-CO")}
                  </td>
                  <td className="px-3 py-3 text-right text-rose-600 dark:text-rose-400 tabular-nums">
                    {kpis.totalReembolsos > 0 ? `-$${kpis.totalReembolsos.toLocaleString("es-CO")}` : "$0"}
                  </td>
                  <td className="px-3 py-3 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                    ${kpis.ingresosNetos.toLocaleString("es-CO")}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">100%</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Paginación de la tabla de Cuadre por Producto */}
        {filteredProductosDetalle.length > 10 && (
          <div className="px-4 py-2.5 bg-gray-50/70 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-gray-500 dark:text-gray-400">
            <div className="flex items-center gap-2">
              <span>Mostrar:</span>
              <select
                value={prodTablePageSize}
                onChange={(e) => setProdTablePageSize(Number(e.target.value))}
                aria-label="Productos por página"
                className="px-2 py-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg font-semibold text-gray-700 dark:text-gray-200 cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
              <span>
                Mostrando {(safeProdPage - 1) * prodTablePageSize + 1}–
                {Math.min(safeProdPage * prodTablePageSize, filteredProductosDetalle.length)} de{" "}
                <strong className="text-gray-800 dark:text-gray-200">{filteredProductosDetalle.length}</strong> productos
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="mr-1.5">
                Página {safeProdPage} de {prodTotalPages}
              </span>
              <button
                type="button"
                onClick={() => setProdTablePage(1)}
                disabled={safeProdPage === 1}
                className="p-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Primera página"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setProdTablePage((p) => Math.max(1, p - 1))}
                disabled={safeProdPage === 1}
                className="p-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Página anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 py-0.5 bg-[#d2414c] text-white font-bold rounded-lg text-xs">
                {safeProdPage}
              </span>
              <button
                type="button"
                onClick={() => setProdTablePage((p) => Math.min(prodTotalPages, p + 1))}
                disabled={safeProdPage === prodTotalPages}
                className="p-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Página siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setProdTablePage(prodTotalPages)}
                disabled={safeProdPage === prodTotalPages}
                className="p-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Última página"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* DETALLE DE DEVOLUCIONES Y REEMBOLSOS APLICADOS */}
      <div className="border border-rose-200/70 dark:border-rose-900/50 rounded-2xl overflow-hidden bg-white dark:bg-gray-900 shadow-2xs">
        <div className="bg-rose-50/60 dark:bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-rose-100 dark:border-rose-900/50">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <div>
              <p className="font-bold text-gray-900 dark:text-gray-100 text-sm">
                Devoluciones y Reembolsos Descontados del Reporte
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Solo se descuentan devoluciones en estado Aprobada o Completada
                {kpis.reembolsosRealizados > 0 || kpis.reembolsosPendientes > 0
                  ? ` · Realizados: $${kpis.reembolsosRealizados.toLocaleString("es-CO")} · Por desembolsar: $${kpis.reembolsosPendientes.toLocaleString("es-CO")}`
                  : ""}
              </p>
            </div>
          </div>
          {kpis.devolucionesPendientesCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{kpis.devolucionesPendientesCount} en revisión (no descontadas aún)</span>
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50/70 dark:bg-gray-800/40 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
                <th className="px-4 py-2.5">Devolución</th>
                <th className="px-3 py-2.5">Venta</th>
                <th className="px-3 py-2.5">Fecha</th>
                <th className="px-3 py-2.5">Cliente</th>
                <th className="px-3 py-2.5">Productos Devueltos</th>
                <th className="px-3 py-2.5">Resolución / Medio</th>
                <th className="px-3 py-2.5 text-center">Reembolso</th>
                <th className="px-4 py-2.5 text-right">Monto Descontado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {reportData.devolucionesAplicadas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-gray-400">
                    No hay devoluciones ni reembolsos aprobados/completados para las ventas filtradas.
                  </td>
                </tr>
              ) : (
                paginatedDevolucionesAplicadas.map((d) => (
                  <tr key={d.idDevolucion} className="hover:bg-rose-50/30 dark:hover:bg-rose-950/15 transition-colors">
                    <td className="px-4 py-2.5 font-bold text-gray-900 dark:text-gray-100 whitespace-nowrap">
                      {d.codigoDevolucion}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-gray-700 dark:text-gray-300 whitespace-nowrap">
                      {d.codigoVenta}
                    </td>
                    <td className="px-3 py-2.5 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                      {formatDateSafe(d.fecha, "—")}
                    </td>
                    <td className="px-3 py-2.5 text-gray-800 dark:text-gray-200">
                      {d.clienteNombre}
                    </td>
                    <td className="px-3 py-2.5 text-gray-700 dark:text-gray-300">
                      {d.productosResumen || `${d.unidadesDevueltas} und.`}
                    </td>
                    <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400">
                      <div className="font-semibold text-gray-800 dark:text-gray-200">{d.tipoResolucion}</div>
                      <div className="text-[10.5px] text-gray-400">{d.metodoReembolso}</div>
                    </td>
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          d.estadoReembolso === "REALIZADO"
                            ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                            : d.estadoReembolso === "NO_APLICA"
                            ? "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400"
                            : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {d.estadoReembolso === "NO_APLICA" ? "Reposición" : d.estadoReembolso}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-extrabold text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                      {d.valorDevuelto > 0 ? `-$${d.valorDevuelto.toLocaleString("es-CO")}` : "$0"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación de devoluciones aplicadas */}
        {reportData.devolucionesAplicadas.length > 5 && (
          <div className="px-4 py-2.5 bg-rose-50/30 dark:bg-rose-950/15 border-t border-rose-100 dark:border-rose-900/40 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-gray-500 dark:text-gray-400">
            <div className="flex items-center gap-2">
              <span>Mostrar:</span>
              <select
                value={devTablePageSize}
                onChange={(e) => setDevTablePageSize(Number(e.target.value))}
                aria-label="Devoluciones por página"
                className="px-2 py-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg font-semibold text-gray-700 dark:text-gray-200 cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
              <span>
                Mostrando {(safeDevPage - 1) * devTablePageSize + 1}–
                {Math.min(safeDevPage * devTablePageSize, reportData.devolucionesAplicadas.length)} de{" "}
                <strong className="text-gray-800 dark:text-gray-200">{reportData.devolucionesAplicadas.length}</strong> devoluciones
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="mr-1.5">
                Página {safeDevPage} de {devTotalPages}
              </span>
              <button
                type="button"
                onClick={() => setDevTablePage(1)}
                disabled={safeDevPage === 1}
                className="p-1 rounded-lg hover:bg-rose-100/70 dark:hover:bg-rose-900/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Primera página"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDevTablePage((p) => Math.max(1, p - 1))}
                disabled={safeDevPage === 1}
                className="p-1 rounded-lg hover:bg-rose-100/70 dark:hover:bg-rose-900/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Página anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 py-0.5 bg-[#d2414c] text-white font-bold rounded-lg text-xs">
                {safeDevPage}
              </span>
              <button
                type="button"
                onClick={() => setDevTablePage((p) => Math.min(devTotalPages, p + 1))}
                disabled={safeDevPage === devTotalPages}
                className="p-1 rounded-lg hover:bg-rose-100/70 dark:hover:bg-rose-900/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Página siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDevTablePage(devTotalPages)}
                disabled={safeDevPage === devTotalPages}
                className="p-1 rounded-lg hover:bg-rose-100/70 dark:hover:bg-rose-900/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Última página"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* RESUMEN EJECUTIVO DEL PERÍODO */}
      <div className="border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-2xs">
        <div className="bg-gray-100/80 dark:bg-gray-800/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-gray-800 dark:text-gray-100 text-sm">
            Resumen ejecutivo y cuadre contable del período
          </p>
          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
            Chazin Food Analytics
          </span>
        </div>
        <div className="divide-y divide-gray-100 dark:divide-gray-800 bg-white dark:bg-gray-900">
          {reportData.resumen.map((item) => (
            <div
              key={item.label}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4 px-4 py-3 text-xs sm:text-sm"
            >
              <span className="text-gray-600 dark:text-gray-400 font-medium">{item.label}</span>
              <span
                className={`font-bold ${
                  item.tone === "positive"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : item.tone === "negative"
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-gray-900 dark:text-gray-100"
                }`}
              >
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

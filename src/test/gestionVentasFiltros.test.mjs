import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeSalesReportMetrics } from "../features/ventas/utils/ventasReportMetrics.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("ventasService desactiva caché cliente (noCache: true) en getVentas, getStats y getVentaById y reenvía filtros a /stats", () => {
  const src = fs.readFileSync(path.join(rootDir, "features", "ventas", "servicios", "ventasService.js"), "utf8");
  assert.match(src, /apiClient\.get\(`\/ventas\$\{qs \? `\?\$\{qs\}` : ""\}`,\s*\{\s*noCache:\s*true\s*\}\)/);
  assert.match(src, /apiClient\.get\(`\/ventas\/stats\$\{qs \? `\?\$\{qs\}` : ""\}`,\s*\{\s*noCache:\s*true\s*\}\)/);
  assert.match(src, /apiClient\.get\(`\/ventas\/\$\{id\}`,\s*\{\s*noCache:\s*true\s*\}\)/);
  assert.match(src, /if\s*\(params\.origen\s*&&\s*params\.origen\s*!==\s*"Todos"\)\s*query\.append\("origen"/);
  assert.match(src, /if\s*\(params\.tipoEntrega\s*&&\s*params\.tipoEntrega\s*!==\s*"Todos"\)\s*query\.append\("tipoEntrega"/);
  assert.match(src, /if\s*\(params\.metodoPago\s*&&\s*params\.metodoPago\s*!==\s*"Todos"\)\s*query\.append\("metodoPago"/);
});

test("useGestionVentas sincroniza período vs rango de fechas (inicio y fin) con backend en todas las pestañas", () => {
  const src = fs.readFileSync(path.join(rootDir, "features", "ventas", "hooks", "useGestionVentas.js"), "utf8");
  // Cambiar período limpia desde/hasta para no ocultar ventas de Hoy
  assert.match(src, /setSelectedPeriod[\s\S]*?periodo:\s*v,\s*desde:\s*"",\s*hasta:\s*""/);
  // Elegir desde o hasta activa periodo personalizado automáticamente (sin filtro de día específico)
  assert.doesNotMatch(src, /setFilterFecha\b/);
  assert.match(src, /setFilterFechaInicio[\s\S]*?desde:\s*v,\s*periodo:\s*"personalizado"/);
  assert.match(src, /setFilterFechaFin[\s\S]*?hasta:\s*v,\s*periodo:\s*"personalizado"/);
  // useCustomDates aplica también en la pestaña reportes y cubre únicamente desde/hasta
  assert.match(src, /validInicio[\s\S]*?useCustomDates\s*=\s*Boolean\(validInicio\s*\|\|\s*validFin\)/);
  assert.doesNotMatch(src, /useCustomDates\s*=\s*activeTab\s*!==\s*"reportes"/);
  // Protección anti race-condition con secuencia monotónica
  assert.match(src, /requestSeqRef/);
  // getStats recibe filtros del servidor cuando se pagina en servidor
  assert.match(src, /ventasService\.getStats\(statsParams\)/);
});

test("GestionVentas, VentasBuscadorMulticriterio y VentasReportesView mantienen contadores, chips, exportación y fechas consistentes", () => {
  const gestionSrc = fs.readFileSync(path.join(rootDir, "features", "ventas", "paginas", "GestionVentas.jsx"), "utf8");
  const buscadorSrc = fs.readFileSync(
    path.join(rootDir, "features", "ventas", "componentes", "gestion", "VentasBuscadorMulticriterio.jsx"),
    "utf8"
  );
  const reportesSrc = fs.readFileSync(
    path.join(rootDir, "features", "ventas", "componentes", "gestion", "VentasReportesView.jsx"),
    "utf8"
  );

  // Historial no cuenta LISTO como Completada y usa pagination.total en filteredRecords cuando serverPaginated=true
  assert.doesNotMatch(gestionSrc, /isCompletedSale[\s\S]*?stEnt\.includes\("list"\)/);
  assert.match(gestionSrc, /filteredRecords=\{serverPaginated \? pagination\.total : historialVentas\.length\}/);
  // Exportación envía fechaInicio/fechaFin (y soporta filterFecha), excluye reembolsos NO_VALIDO e incluye tarjetas KPI en PDF
  assert.match(gestionSrc, /resolveFullExportSource[\s\S]*?fechaInicio:\s*validInicio[\s\S]*?fechaFin:\s*validFin/);
  assert.match(gestionSrc, /getRefundForVenta[\s\S]*?NO_VALIDO/);
  assert.match(gestionSrc, /handleExportPDF[\s\S]*?class="kpi-grid"/);
  // Pasa rango de fechas controlado del backend a VentasReportesView (sin filtro de día específico)
  assert.match(gestionSrc, /<VentasReportesView[\s\S]*?filterFechaInicio=\{filterFechaInicio\}[\s\S]*?onFilterFechaInicioChange=\{setFilterFechaInicio\}/);

  // Quick chips Domicilios y Venta Online (Wompi) limpian ambos filtros al desactivar
  assert.match(buscadorSrc, /if \(filterTipoEntrega === "Domicilio" \|\| filterOrigen === "ONLINE"\)\s*\{\s*setFilterTipoEntrega\("Todos"\);\s*setFilterOrigen\("Todos"\);/);
  assert.match(buscadorSrc, /if \(filterOrigen === "ONLINE" \|\| filterMetodoPago === "Wompi"\)\s*\{\s*setFilterOrigen\("Todos"\);\s*setFilterMetodoPago\("Todos"\);/);

  // VentasReportesView deja únicamente Fecha de inicio y Fecha de fin (sin "Día específico"), impide fechas futuras, muestra desglose diario y lo exporta a Excel y PDF
  assert.doesNotMatch(reportesSrc, /Día específico \(fecha exacta\)/);
  assert.match(reportesSrc, /Fecha de inicio \(Desde\)/);
  assert.match(reportesSrc, /Fecha de fin \(Hasta\)/);
  assert.match(reportesSrc, /max=\{todayISO\}/);
  assert.match(reportesSrc, /if \(hasCustomDates \|\| selectedPeriod === "este_mes" \|\| selectedPeriod === "hoy"\)\s*\{\s*setVistaTemporal\("fechas"\);/);
  assert.match(reportesSrc, /sheetName:\s*"Detalle por Fecha"/);
  assert.match(reportesSrc, /3\. Desglose Diario por Fecha/);
  assert.match(reportesSrc, /function formatCompactMoney/);
});

test("PDFs de Insumos y Usuarios incluyen tarjetas KPI corporativas, filtros aplicados y formato monetario", () => {
  const insumosSrc = fs.readFileSync(path.join(rootDir, "features", "compras", "paginas", "Insumos.jsx"), "utf8");
  const usuariosSrc = fs.readFileSync(path.join(rootDir, "features", "configuracion", "paginas", "Usuarios.jsx"), "utf8");

  assert.match(insumosSrc, /exportarPDF[\s\S]*?class="kpi-grid"/);
  assert.match(insumosSrc, /exportarPDF[\s\S]*?filtersSummary:/);
  assert.match(insumosSrc, /exportarPDF[\s\S]*?\$\$\{escapeHtml\(costoUnit\.toLocaleString\("es-CO"\)\)\}/);

  assert.match(usuariosSrc, /exportarPDF[\s\S]*?class="kpi-grid"/);
  assert.match(usuariosSrc, /exportarPDF[\s\S]*?filtersSummary:/);
});

test("computeSalesReportMetrics filtra correctamente por día específico, rango y genera historicoFechas exacto", () => {
  const ventas = [
    {
      idVenta: 1,
      numeroVenta: "VEN-0001",
      fechaVenta: "2026-11-10T15:30:00.000Z",
      total: 40000,
      estado: "Completada",
      origen: "PUNTO_FISICO",
      metodoPago: "Efectivo",
      detalles: [{ nombreProducto: "Hamburguesa Clásica", cantidad: 2, precioUnitario: 20000 }]
    },
    {
      idVenta: 2,
      numeroVenta: "VEN-0002",
      fechaVenta: "2026-11-12T18:00:00.000Z",
      total: 60000,
      estado: "Completada",
      origen: "ONLINE",
      metodoPago: "Wompi",
      detalles: [{ nombreProducto: "Combo Pareja", cantidad: 1, precioUnitario: 60000 }]
    },
    {
      idVenta: 3,
      numeroVenta: "VEN-0003",
      fechaVenta: "2026-11-15T20:00:00.000Z",
      total: 25000,
      estado: "Completada",
      origen: "PUNTO_FISICO",
      metodoPago: "Tarjeta",
      detalles: [{ nombreProducto: "Salchipapa", cantidad: 1, precioUnitario: 25000 }]
    }
  ];

  // Día específico (2026-11-12)
  const singleDay = computeSalesReportMetrics({
    ventas,
    devoluciones: [],
    filters: { fechaInicio: "2026-11-12", fechaFin: "2026-11-12" }
  });
  assert.equal(singleDay.kpis.totalVentasCount, 1);
  assert.equal(singleDay.kpis.ingresosNetos, 60000);
  assert.equal(singleDay.historicoFechas.length, 1);
  assert.equal(singleDay.historicoFechas[0].fechaCompleta, "12/11/2026");

  // Rango (2026-11-10 al 2026-11-12)
  const rangeRes = computeSalesReportMetrics({
    ventas,
    devoluciones: [],
    filters: { fechaInicio: "2026-11-10", fechaFin: "2026-11-12" }
  });
  assert.equal(rangeRes.kpis.totalVentasCount, 2);
  assert.equal(rangeRes.kpis.ingresosNetos, 100000);
  assert.deepEqual(
    rangeRes.historicoFechas.map((d) => d.fechaKey),
    ["2026-11-10", "2026-11-12"]
  );

  // Solo fechaInicio (desde 2026-11-12 en adelante)
  const fromOnly = computeSalesReportMetrics({
    ventas,
    devoluciones: [],
    filters: { fechaInicio: "2026-11-12", fechaFin: "" }
  });
  assert.equal(fromOnly.kpis.totalVentasCount, 2);
  assert.equal(fromOnly.kpis.ingresosNetos, 85000);
});

test("searchUtils.matchVentaMultiCriteria alinea En Mesa con Para Llevar/Recoger, separa Completada de Listo y respeta total=0", () => {
  const src = fs.readFileSync(path.join(rootDir, "shared", "utils", "searchUtils.js"), "utf8");
  // Completada ya no incluye estadoEntrega.includes("list")
  assert.doesNotMatch(src, /target === "completada" \|\| target === "entregado"[\s\S]{0,200}estadoEntrega\.includes\("list"\)/);
  // En Mesa acepta todas las entregas no-domicilio
  assert.match(src, /else if \(targetTipo\.includes\("mesa"\) \|\| targetTipo\.includes\("local"\)\)\s*\{\s*if \(isDomicilio\) return false;/);
  // Monto usa ?? en vez de ||
  assert.match(src, /const totalNum = Number\(venta\.total \?\? venta\.subtotal \?\? 0\);/);
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

test("useGestionVentas sincroniza período vs rango Desde/Hasta y envía filtros activos a stats", () => {
  const src = fs.readFileSync(path.join(rootDir, "features", "ventas", "hooks", "useGestionVentas.js"), "utf8");
  // Cambiar período limpia fecha/desde/hasta para no ocultar ventas de Hoy
  assert.match(src, /setSelectedPeriod[\s\S]*?periodo:\s*v,\s*fecha:\s*"",\s*desde:\s*"",\s*hasta:\s*""/);
  // Elegir desde o hasta activa periodo personalizado automáticamente
  assert.match(src, /setFilterFechaInicio[\s\S]*?desde:\s*v,\s*periodo:\s*"personalizado"/);
  assert.match(src, /setFilterFechaFin[\s\S]*?hasta:\s*v,\s*periodo:\s*"personalizado"/);
  // useCustomDates no depende de que selectedPeriod ya fuera personalizado y no corta Reportes
  assert.match(src, /useCustomDates\s*=\s*activeTab\s*!==\s*"reportes"\s*&&\s*Boolean\(validInicio\s*\|\|\s*validFin\)/);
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
  // Exportación envía fechaInicio/fechaFin
  assert.match(gestionSrc, /resolveFullExportSource[\s\S]*?fechaInicio:\s*validInicio[\s\S]*?fechaFin:\s*validFin/);

  // Quick chips Domicilios y Venta Online (Wompi) limpian ambos filtros al desactivar
  assert.match(buscadorSrc, /if \(filterTipoEntrega === "Domicilio" \|\| filterOrigen === "ONLINE"\)\s*\{\s*setFilterTipoEntrega\("Todos"\);\s*setFilterOrigen\("Todos"\);/);
  assert.match(buscadorSrc, /if \(filterOrigen === "ONLINE" \|\| filterMetodoPago === "Wompi"\)\s*\{\s*setFilterOrigen\("Todos"\);\s*setFilterMetodoPago\("Todos"\);/);

  // VentasReportesView limpia fechaInicio/fechaFin al cambiar selectedPeriod
  assert.match(reportesSrc, /useEffect\(\(\)\s*=>\s*\{\s*setFechaInicio\(""\);\s*setFechaFin\(""\);\s*\},\s*\[selectedPeriod\]\)/);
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

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("dashboardService desactiva caché del navegador (noCache: true) en los 7 endpoints del Dashboard", () => {
  const src = fs.readFileSync(
    path.join(rootDir, "features/panel-principal/servicios/dashboardService.js"),
    "utf8"
  );
  const endpoints = [
    "/dashboard/stats",
    "/dashboard/ventas-chart",
    "/dashboard/productos-populares",
    "/dashboard/alertas-stock",
    "/dashboard/ventas-recientes",
    "/dashboard/comentarios-observaciones",
    "/dashboard/devoluciones-pendientes"
  ];
  for (const ep of endpoints) {
    assert.ok(src.includes(ep), `Falta endpoint ${ep}`);
  }
  const noCacheCount = (src.match(/noCache:\s*true/g) || []).length;
  assert.ok(noCacheCount >= 7, `Se esperaban al menos 7 usos de noCache: true, encontrados: ${noCacheCount}`);
});

test("useDashboardStats previene race conditions con requestSeqRef, usa año Colombia y mantiene tiempo real en cocina/stock", () => {
  const src = fs.readFileSync(
    path.join(rootDir, "features/panel-principal/hooks/useDashboardStats.js"),
    "utf8"
  );
  assert.match(src, /requestSeqRef/);
  assert.match(src, /if\s*\(\s*seq\s*!==\s*requestSeqRef\.current\s*\)\s*return/);
  assert.match(src, /getColombiaDateParts/);
  assert.match(src, /dashboardService\.getAlertasStock\(\)/);
  assert.match(src, /dashboardService\.getVentasRecientes\(\)/);
  assert.match(src, /selectYear/);
});

test("Dashboard.jsx usa stats.canalesPedidos, conteo real de Stock Crítico y timeZone America/Bogota en fechas", () => {
  const src = fs.readFileSync(
    path.join(rootDir, "features/panel-principal/paginas/Dashboard.jsx"),
    "utf8"
  );
  // Canales lee stats.canalesPedidos y no depende de ventasRecientes
  assert.match(src, /stats\?\.canalesPedidos/);
  assert.doesNotMatch(src, /Sin pedidos recientes para analizar/);

  // Stock Crítico usa totalAlertasStock basado en stats.insumosBajoStock
  assert.match(src, /totalAlertasStock\s*=\s*Math\.max\(\s*Number\(stats\.insumosBajoStock/);

  // Fechas de devoluciones y reseñas fijan America/Bogota
  const bogotaMatches = src.match(/timeZone:\s*["']America\/Bogota["']/g) || [];
  assert.ok(bogotaMatches.length >= 2, `Se esperaban >=2 formatos con America/Bogota, encontrados: ${bogotaMatches.length}`);

  // Selector de año usa currentColombiaYear y selectYear
  assert.match(src, /selectYear\(Number\(e\.target\.value\)\)/);
  assert.match(src, /Vista activa: Año \$\{year\}/);
});

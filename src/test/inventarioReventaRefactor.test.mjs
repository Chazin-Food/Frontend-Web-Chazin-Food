import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  normalizeUnit,
  getUnitShortLabel,
  convertUnits,
  getCompatibleUnits,
  isResaleInventoryItem,
  resolveProductType
} from "../shared/utils/unitUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const readSrc = (relPath) => fs.readFileSync(path.join(rootDir, relPath), "utf8");

test("FE unitUtils: unifica variantes dispares y convierte peso, volumen y paquetes", () => {
  assert.equal(normalizeUnit("Unidad"), "und");
  assert.equal(normalizeUnit("und — unidad"), "und");
  assert.equal(normalizeUnit("Kg"), "kg");
  assert.equal(normalizeUnit("Paquete"), "paq");
  assert.equal(normalizeUnit("porcion"), "porción");
  assert.equal(normalizeUnit("L"), "lt");
  assert.equal(getUnitShortLabel("Unidad"), "und");

  assert.equal(convertUnits(500, "g", "kg"), 0.5);
  assert.equal(convertUnits(1, "lb", "gr"), 453.592);
  assert.equal(convertUnits(12, "und", "paq", { tamanioPaquete: "1x12" }), 1);

  const weightUnits = getCompatibleUnits("Kg").map((u) => u.value);
  assert.deepEqual(weightUnits, ["gr", "kg", "lb", "mg"]);

  assert.equal(isResaleInventoryItem({ esProducto: 1 }), true);
  assert.equal(isResaleInventoryItem({ tipoItem: "PRODUCTO_REVENTA" }), true);
  assert.equal(isResaleInventoryItem({ nombre: "Coca-Cola Original 400ml", esProducto: 0 }), true);
  assert.equal(isResaleInventoryItem({ nombre: "Gaseosa Naranja Postobón 400ml", esProducto: 0, categoria: "Salsas y Aderezos" }), true);
  assert.equal(isResaleInventoryItem({ nombre: "Agua Cristal sin Gas 500ml", esProducto: 0 }), true);
  assert.equal(isResaleInventoryItem({ nombre: "Pan Brioche Artesanal", esProducto: 0 }), false);
  assert.equal(isResaleInventoryItem({ nombre: "Salsa BBQ Ahumada", esProducto: 0 }), false);
  assert.equal(isResaleInventoryItem({ esProducto: 0 }), false);

  assert.equal(resolveProductType({ tipoProducto: "REVENTA" }), "REVENTA");
  assert.equal(resolveProductType({ esCombo: true }), "COMBO");
  assert.equal(resolveProductType({ nombre: "Hamburguesa Clásica" }), "ELABORADO");
});

test("Arquitectura de dominio: Productos de Reventa gestionados en Producción, Insumos aislados a cocina y Compras unificadas", () => {
  const layoutSrc = readSrc("shared/components/layout/Layout.jsx");
  const useInsumosSrc = readSrc("features/compras/hooks/useInsumos.js");
  const insumosPageSrc = readSrc("features/compras/paginas/Insumos.jsx");
  const productosPageSrc = readSrc("features/ventas/paginas/Productos.jsx");
  const productoModalSrc = readSrc("features/ventas/componentes/productos/ProductoModal.jsx");
  const verProductoSrc = readSrc("features/ventas/componentes/productos/VerProductoModal.jsx");
  const nuevaCompraSrc = readSrc("features/compras/componentes/gestion/NuevaCompraModal.jsx");
  const gestionComprasSrc = readSrc("features/compras/paginas/GestionCompras.jsx");
  const fichaProdSrc = readSrc("features/fichas-tecnicas/componentes/FichaTecnicaProducto.jsx");
  const fichaInsSrc = readSrc("features/fichas-tecnicas/componentes/FichaTecnicaInsumo.jsx");
  const dashboardSrc = readSrc("features/panel-principal/paginas/Dashboard.jsx");

  const productosTableSrc = readSrc("features/ventas/componentes/productos/ProductosTable.jsx");

  // 1. Regla de negocio: NO crear módulo nuevo ni mover Reventa a Ventas; Productos sigue bajo Producción
  assert.match(layoutSrc, /Producción/);
  assert.match(layoutSrc, /label:\s*"Productos"/);
  assert.doesNotMatch(layoutSrc, /Productos Terminados/);
  assert.doesNotMatch(productoModalSrc, /Producto Base \(Terminado\)/);
  assert.match(nuevaCompraSrc, /Guardar Compra/);
  assert.doesNotMatch(nuevaCompraSrc, /Confirmar Compra/);
  assert.doesNotMatch(productosTableSrc, /ShoppingCart|onReabastecer/);

  // 2. Insumos de Cocina aislados (no muestran productos de reventa)
  assert.match(useInsumosSrc, /tipoItem:\s*"INSUMO_COCINA"/);
  assert.match(useInsumosSrc, /!isResaleInventoryItem/);
  assert.match(insumosPageSrc, /Gestión de Insumos de Cocina/);
  assert.match(insumosPageSrc, /\/ventas\/productos\?tipo=REVENTA/);

  // 3. Productos de Reventa gestionados dentro de Producción (Productos.jsx + ProductoModal + VerProductoModal)
  assert.match(productosPageSrc, /Productos de Reventa/);
  assert.match(productosPageSrc, /filterTipo/);
  assert.match(productosPageSrc, /filterEstado/);
  assert.match(productosPageSrc, /filterStock/);
  assert.match(productoModalSrc, /Control de Inventario · Producto de Reventa/);
  assert.match(productoModalSrc, /tipoProducto:\s*resolvedTipoProductoSave/);
  assert.match(verProductoSrc, /Inventario de Reventa/);

  // 4. Gestión de Compras unificada y tipada (Insumos + Reventa + Mixtas)
  assert.match(nuevaCompraSrc, /tipoItem:\s*"TODOS"/);
  assert.match(nuevaCompraSrc, /catalogTypeFilter/);
  assert.match(nuevaCompraSrc, /Productos Reventa/);
  assert.match(gestionComprasSrc, /filterTipoCompra/);
  assert.match(gestionComprasSrc, /Productos de reventa/);

  // 5. Fichas Técnicas excluyen productos de reventa como ingredientes
  assert.match(fichaProdSrc, /tipoItem:\s*"INSUMO_COCINA"/);
  assert.match(fichaInsSrc, /tipoItem:\s*"INSUMO_COCINA"/);

  // 6. Dashboard separa alertas de Insumos de Cocina vs Productos de Reventa
  assert.match(dashboardSrc, /productosReventaBajoStock/);
  assert.match(dashboardSrc, /\/ventas\/productos\?tipo=REVENTA/);
});

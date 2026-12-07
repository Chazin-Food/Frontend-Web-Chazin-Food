import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("CancelarCompraModal usa totalRevertirConIva (sin ReferenceError totalRevertidoConIva), recarga insumos sin caché y valida montos de reembolso", () => {
  const src = fs.readFileSync(
    path.join(rootDir, "features", "compras", "componentes", "gestion", "CancelarCompraModal.jsx"),
    "utf8"
  );

  // Regresión exacta del bug: nunca debe quedar shorthand `totalRevertidoConIva,` sin valor asignado
  assert.doesNotMatch(src, /^\s*totalRevertidoConIva,\s*$/m);
  assert.match(src, /totalRevertidoConIva:\s*totalRevertirConIva/);

  // Al abrir el modal consulta insumos frescos sin caché para validar stock máximo real (incluyendo reventa)
  assert.match(src, /insumosService\.getInsumos\(\{[^}]*noCache:\s*true[^}]*\}\)/);

  // Valida monto de reembolso (> 0 y <= totalOriginalCompra) cuando aplica dinero
  assert.match(src, /Ingresa un monto de reembolso mayor a \$0/);
  assert.match(src, /no puede superar el total de la compra/);
});

test("DetalleCompraModal y GestionCompras muestran movimientos de stock aplicados y conservan inversión neta en cambios sin reembolso", () => {
  const detalleSrc = fs.readFileSync(
    path.join(rootDir, "features", "compras", "componentes", "gestion", "DetalleCompraModal.jsx"),
    "utf8"
  );
  const gestionSrc = fs.readFileSync(
    path.join(rootDir, "features", "compras", "paginas", "GestionCompras.jsx"),
    "utf8"
  );

  // DetalleCompraModal renderiza movimientosStock (salidas y entradas por cambio)
  assert.match(detalleSrc, /Movimientos Aplicados en Inventario/);
  assert.match(detalleSrc, /gestionInfo\.movimientosStock\.salidas/);
  assert.match(detalleSrc, /gestionInfo\.movimientosStock\.entradas/);

  // GestionCompras conserva inversión neta en CANCELADA con estadoDinero === NO_APLICA y evita doble refetch
  assert.match(gestionSrc, /estDinero === "NO_APLICA"[\s\S]*?montoTotal \+= totalCompraVal/);
  assert.doesNotMatch(gestionSrc, /setCancelarCompraModal\(null\);\s*await refetch\(\);/);
});

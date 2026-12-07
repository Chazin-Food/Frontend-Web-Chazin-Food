import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeEffectiveAdicionMaxPerDish,
  sanitizeDishAdicionesList
} from "../shared/utils/adicionUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(__dirname, "..");

test("Punto 1 y 2: adicionUtils elimina tope artificial (3/4/8/12), limita solo por stock real y bloquea insumos vencidos", () => {
  const disponible = { idAdicion: 1, nombre: "Queso Cheddar", precio: 3000, controlarStock: true, stock: 25 };
  const res = computeEffectiveAdicionMaxPerDish({
    adicion: disponible,
    producto: { nombre: "Hamburguesa Especial" },
    stockMaxPerDish: 25,
    currentAdditions: []
  });
  assert.equal(res.maxPerDish, 25);
  assert.equal(res.limitReason, "stock");

  const sanitized = sanitizeDishAdicionesList(
    [{ idAdicion: 1, nombre: "Queso Cheddar", precio: 3000, cantidad: 15, stock: 25 }],
    { nombre: "Hamburguesa Especial" }
  );
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].cantidad, 15);

  const vencida = { idAdicion: 2, nombre: "Tocineta", precio: 4000, vencido: true, motivoNoDisponible: "VENCIDO", stock: 0 };
  const resExp = computeEffectiveAdicionMaxPerDish({
    adicion: vencida,
    producto: { nombre: "Hamburguesa Especial" },
    stockMaxPerDish: 10,
    currentAdditions: []
  });
  assert.equal(resExp.maxPerDish, 0);
  assert.equal(resExp.limitReason, "expired");

  const sanitizedExp = sanitizeDishAdicionesList(
    [{ idAdicion: 2, nombre: "Tocineta", vencido: true, cantidad: 2 }],
    { nombre: "Hamburguesa Especial" }
  );
  assert.equal(sanitizedExp.length, 0);
});

test("Punto 1: PosCheckoutModal configura límite sugerido de $15.000 sin bloquear pagos de $100.000 o superiores", () => {
  const src = fs.readFileSync(path.join(srcDir, "features", "pos", "components", "PosCheckoutModal.jsx"), "utf8");
  assert.match(src, /LIMITE_CAMBIO_SUGERIDO\s*=\s*15000/);
  assert.match(src, /const isEfectivoValid = montoPagaNum >= finalTotal;/);
  assert.doesNotMatch(src, /vueltoEfectivo\s*<=\s*100000/);
});

test("Puntos 3, 4 y 5: Agregar producto es vista completa desde perfil, sin 'Pagar después' y con factura independiente", () => {
  const perfilSrc = fs.readFileSync(path.join(srcDir, "features", "cliente", "paginas", "ClientePerfil.jsx"), "utf8");
  const addViewSrc = fs.readFileSync(
    path.join(srcDir, "features", "ventas", "componentes", "gestion", "AgregarProductosPedidoModal.jsx"),
    "utf8"
  );
  const detalleSrc = fs.readFileSync(
    path.join(srcDir, "features", "ventas", "componentes", "gestion", "VentaDetalleModal.jsx"),
    "utf8"
  );

  // Punto 3: Vista completa (asPageView) desde ClientePerfil
  assert.match(perfilSrc, /<AgregarProductosPedidoModal[\s\S]*?asPageView=\{true\}/);
  assert.match(addViewSrc, /ModalOrPageView/);

  // Punto 4: Sin opción "Pagar después" ni saldo pendiente diferido
  assert.doesNotMatch(addViewSrc, /pagar después/i);
  assert.doesNotMatch(addViewSrc, /saldo adicional por cancelar/i);
  assert.doesNotMatch(perfilSrc, /handlePagarSaldoAdicional/);

  // Punto 5: Muestra únicamente el valor de la nueva factura independiente y permite imprimir cada factura
  assert.match(addViewSrc, /Total a pagar \(nueva factura\)/);
  assert.doesNotMatch(addViewSrc, /Nuevo total estimado/);
  assert.match(detalleSrc, /Facturas adicionales independientes/);
  assert.match(perfilSrc, /handlePrintFacturaCliente/);
});

test("Punto 6 y 7: Sin filtro 'Día específico' y carrito rediseñado más amplio y claro", () => {
  const reportesSrc = fs.readFileSync(
    path.join(srcDir, "features", "ventas", "componentes", "gestion", "VentasReportesView.jsx"),
    "utf8"
  );
  const cartSrc = fs.readFileSync(
    path.join(srcDir, "features", "cliente", "componentes", "CartDrawer.jsx"),
    "utf8"
  );

  assert.doesNotMatch(reportesSrc, /Día específico/i);
  assert.match(reportesSrc, /Fecha de inicio \(Desde\)/);
  assert.match(reportesSrc, /Fecha de fin \(Hasta\)/);

  assert.match(cartSrc, /2xl:max-w-\[1540px\]/);
  assert.match(cartSrc, /Producto, precio unitario y personalización/);
  assert.match(cartSrc, /Subtotal línea/);
});

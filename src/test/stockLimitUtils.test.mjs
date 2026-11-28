import assert from "node:assert/strict";
import {
  is2x1PromoEvent,
  getLineKitchenUnits,
  getOrderableStockLimit,
  buildStockLimitMessage
} from "../shared/utils/stockLimitUtils.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✅ [PASS] ${name}`);
}

console.log("🧪 Verificando utilidades de límites de stock y 2x1...");

test("is2x1PromoEvent detecta tipo PROMOCION_2X1 o textos 2x1 / lleva 2 / paga 1", () => {
  assert.equal(is2x1PromoEvent({ tipoEvento: "PROMOCION_2X1" }), true);
  assert.equal(is2x1PromoEvent({ nombreEvento: "Jueves 2x1 Burger" }), true);
  assert.equal(is2x1PromoEvent({ descripcion: "Lleva 2 y paga 1" }), true);
  assert.equal(is2x1PromoEvent({ nombreEvento: "Combo Viernes", descuento: 20 }), false);
  assert.equal(is2x1PromoEvent(null), false);
});

test("getLineKitchenUnits duplica el consumo físico cuando is2x1Promo está activo", () => {
  assert.equal(getLineKitchenUnits({ cantidad: 3, is2x1Promo: false }), 3);
  assert.equal(getLineKitchenUnits({ cantidad: 3, is2x1Promo: true }), 6);
  assert.equal(getLineKitchenUnits({ cantidad: 0, is2x1Promo: true }), 0);
});

test("getOrderableStockLimit calcula límite exacto descontando carrito y 2x1", () => {
  assert.equal(
    getOrderableStockLimit({ rawStock: 95, reservedKitchenUnits: 9, is2x1Promo: false }),
    86
  );
  assert.equal(
    getOrderableStockLimit({ rawStock: 5, reservedKitchenUnits: 0, is2x1Promo: true }),
    2
  );
  assert.equal(
    getOrderableStockLimit({ rawStock: 1, reservedKitchenUnits: 0, is2x1Promo: true }),
    0
  );
  assert.equal(
    getOrderableStockLimit({ rawStock: 4, reservedKitchenUnits: 5, is2x1Promo: false }),
    0
  );
});

test("buildStockLimitMessage informa cuando se excede la cantidad o no hay stock", () => {
  const excessMsg = buildStockLimitMessage({
    productName: "Burger Especial",
    attemptedQty: 12,
    maxOrderableQty: 8,
    is2x1Promo: false
  });
  assert.match(excessMsg, /No es posible pedir 12 unidades/);
  assert.match(excessMsg, /8 unidades disponibles/);

  const zeroMsg = buildStockLimitMessage({
    productName: "Salchipapa",
    attemptedQty: 1,
    maxOrderableQty: 0
  });
  assert.match(zeroMsg, /no hay la cantidad requerida en stock/i);

  const promoMsg = buildStockLimitMessage({
    productName: "Perro 2x1",
    attemptedQty: 3,
    maxOrderableQty: 2,
    is2x1Promo: true
  });
  assert.match(promoMsg, /promoción 2x1/i);
});

console.log(`🎉 ${passed}/${passed} pruebas de stockLimitUtils pasaron correctamente.`);

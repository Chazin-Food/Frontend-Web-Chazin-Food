import test from "node:test";
import assert from "node:assert/strict";
import {
  getItemStockBucketKey,
  resolveComboDrinkConfig,
  getBucketReservedUnitsInCart,
  getDrinkRemainingStock,
  getComboDrinkAvailability,
  mergeComboDrinksList,
  trimComboDrinksList,
  formatComboDrinksObservation
} from "../shared/utils/comboDrinkUtils.js";

test("SAT-03: Las bebidas 1.5L y 2.5L tienen bucket de stock completamente aparte de 400ml", () => {
  const coca400 = { idProducto: 8, esVarianteBase: true, nombre: "Gaseosa Coca-Cola (400 ml)", cantidad: 83, stock: 83 };
  const coca15 = { idProducto: 8, idVariante: 61, esVarianteBase: false, varianteNombre: "1.5 Litros", nombre: "Gaseosa Coca-Cola (1.5 Litros)", cantidad: 10, stock: 25 };
  const coca25 = { idProducto: 8, idVariante: 62, esVarianteBase: false, varianteNombre: "2.5 Litros", nombre: "Gaseosa Coca-Cola (2.5 Litros)", cantidad: 5, stock: 20 };

  assert.equal(getItemStockBucketKey(coca400), "prod:8");
  assert.equal(getItemStockBucketKey(coca15), "prod:8::size:1.5L");
  assert.equal(getItemStockBucketKey(coca25), "prod:8::size:2.5L");

  const cart = [coca400, coca15, coca25];
  // Vaciar todas las 83 unidades de 400ml NO afecta el stock reservado de 1.5L (10) ni 2.5L (5)
  assert.equal(getBucketReservedUnitsInCart(cart, coca400), 83);
  assert.equal(getBucketReservedUnitsInCart(cart, coca15), 10);
  assert.equal(getBucketReservedUnitsInCart(cart, coca25), 5);
  // Y el stock restante de Coca-Cola 400ml para combos solo cuenta las 83 de 400ml, nunca 1.5L ni 2.5L
  assert.equal(getDrinkRemainingStock({ idProducto: 8, nombre: "Gaseosa Coca-Cola 400ml", stock: 83 }, [coca15, coca25]), 83);
});

test("SAT-01: Combo con bebidas incluidas se marca agotado cuando TODAS las bebidas elegibles están agotadas", () => {
  const comboPerro = {
    idProducto: 36,
    nombre: "Combo Perro Amigos (2 Personas)",
    stock: 41,
    configuracionCombo: { esCombo: true, cantidadBebidas: 2, bebidasPermitidas: [] }
  };
  const allBebidas = [
    { idProducto: 8, nombre: "Gaseosa Coca-Cola 400ml", stock: 10 },
    { idProducto: 9, nombre: "Gaseosa Manzana Postobón 400ml", stock: 5 }
  ];
  // Carrito satura TODAS las botellas de 400ml (10 Coca-Cola + 5 Manzana), dejando solo 1.5L con stock
  const saturatedCart = [
    { idProducto: 8, esVarianteBase: true, nombre: "Gaseosa Coca-Cola (400 ml)", cantidad: 10, stock: 10 },
    { idProducto: 9, esVarianteBase: true, nombre: "Gaseosa Manzana Postobón (400 ml)", cantidad: 5, stock: 5 },
    { idProducto: 8, idVariante: 61, esVarianteBase: false, nombre: "Gaseosa Coca-Cola (1.5 Litros)", cantidad: 1, stock: 25 }
  ];

  const avail = getComboDrinkAvailability(comboPerro, allBebidas, saturatedCart);
  assert.equal(avail.isComboWithDrinks, true);
  assert.equal(avail.requiredDrinksPerUnit, 2);
  assert.equal(avail.totalAvailableDrinks, 0);
  assert.equal(avail.maxCombosByDrinks, 0);
  assert.equal(avail.drinksExhausted, true);
});

test("SAT-01B: Bebidas gratis reservadas en combos descuentan del stock base 400ml y acotan máximos", () => {
  const comboPareja = {
    idProducto: 36,
    nombre: "Combo Perro Amigos (2 Personas)",
    stock: 41,
    configuracionCombo: { esCombo: true, cantidadBebidas: 2 }
  };
  const allBebidas = [
    { idProducto: 8, nombre: "Gaseosa Coca-Cola 400ml", stock: 5 }
  ];
  const cartWith1Combo = [
    {
      cartItemId: "c1",
      idProducto: 36,
      nombre: "Combo Perro Amigos (2 Personas)",
      cantidad: 1,
      isComboWithDrinks: true,
      requiredDrinksPerUnit: 2,
      bebidasDelCombo: [{ idProducto: 8, nombre: "Gaseosa Coca-Cola 400ml", cantidad: 2 }]
    }
  ];

  // Quedan 5 - 2 = 3 botellas => solo cabe 1 combo adicional (floor(3/2) = 1)
  assert.equal(getDrinkRemainingStock(allBebidas[0], cartWith1Combo), 3);
  const avail = getComboDrinkAvailability(comboPareja, allBebidas, cartWith1Combo);
  assert.equal(avail.totalAvailableDrinks, 3);
  assert.equal(avail.maxCombosByDrinks, 1);
  assert.equal(avail.drinksExhausted, false);

  // Al aumentar +1 combo con 2 bebidas y luego disminuir -1, se fusionan y recortan limpiamente
  const merged = mergeComboDrinksList(cartWith1Combo[0].bebidasDelCombo, [
    { idProducto: 8, nombre: "Gaseosa Coca-Cola 400ml", cantidad: 1 },
    { idProducto: 9, nombre: "Gaseosa Manzana 400ml", cantidad: 1 }
  ]);
  assert.deepEqual(merged.map((d) => [d.idProducto, d.cantidad]), [[8, 3], [9, 1]]);
  const trimmed = trimComboDrinksList(merged, 2);
  assert.deepEqual(trimmed.map((d) => [d.idProducto, d.cantidad]), [[8, 2]]);
  const obs = formatComboDrinksObservation("Sin cebolla • Bebidas combo: 3x Coca-Cola", trimmed);
  assert.equal(obs, "Bebidas combo: 2x Gaseosa Coca-Cola 400ml • Sin cebolla");
});

test("SAT-02: Productos con '+ Bebida' (ej. Papas con Tocineta Mediana + Bebida) son detectados como combos obligatorios", () => {
  const papasConBebida = {
    idProducto: 42,
    nombre: "Papas con Tocineta Mediana + Bebida",
    categoria: "Acompañamientos",
    precio: 17500,
    stock: 20
  };
  const papasSolas = {
    idProducto: 17,
    nombre: "Papas Chazin Grandes",
    categoria: "Acompañamientos",
    precio: 10500,
    stock: 20
  };

  assert.equal(resolveComboDrinkConfig(papasConBebida).isComboWithDrinks, true);
  assert.equal(resolveComboDrinkConfig(papasConBebida).requiredDrinksPerUnit, 1);
  assert.equal(resolveComboDrinkConfig(papasSolas).isComboWithDrinks, false);
});

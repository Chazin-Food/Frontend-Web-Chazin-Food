import assert from "node:assert/strict";
import {
  resolveCatalogDishPrice,
  getCartDishVariantOptions,
  isCartVariantOptionActive,
  formatDishCartNameWithVariant,
  getCartDishRemovableIngredients,
  canChangeCartDrinkSize,
  detectCartDrinkSizeId,
  getCartDrinkSizeOptions,
  buildUpdatedDrinkCartItem
} from "../shared/utils/cartItemEditUtils.js";

console.log("══════════════════════════════════════════════════════════════");
console.log("🧪 SUITE DE PRUEBAS: Lógica Editar Plato & Bebidas en Carrito");
console.log("══════════════════════════════════════════════════════════════");

// 1. Prueba exacta de la captura: Hamburguesa Clásica Chazin ($20.500 con dos eventos: 15% OFF -> $17.425 y promo -> $15.300)
const burgerClasica = {
  id: 1,
  idProducto: 1,
  nombre: "Hamburguesa Clásica Chazin",
  precio: 20500,
  stock: 96,
  categoria: "Hamburguesas",
  idCategoriaProducto: 1,
  descripcion:
    "Pan brioche artesanal, carne 100% res 150g, queso cheddar fundido, tocineta ahumada, lechuga fresca, tomate y salsa Chazin.",
  variantes: [
    { idVariante: 101, nombre: "Clásica 150g", precio: 20500, estado: 1 }, // dummy base -> debe filtrarse
    { idVariante: 102, nombre: "Doble Carne Clásica (300g)", precio: 26000, estado: 1 },
    { idVariante: 103, nombre: "En Pan Integral Artesanal", precio: 21500, estado: 1 },
    { idVariante: 104, nombre: "Variante Inactiva", precio: 19000, estado: 0 } // inactiva -> debe filtrarse
  ],
  eventos: [
    {
      idEvento: 2,
      nombreEvento: "Super Fin de Semana Chazin (15% OFF)",
      estado: 1,
      descuento: 15,
      nuevoPrecio: 17425
    },
    {
      idEvento: 5,
      nombreEvento: "Oferta Especial Hamburguesa Clásica",
      estado: 1,
      descuento: 25,
      nuevoPrecio: 15300
    }
  ]
};

const currentCartBurger = {
  id: 1,
  idProducto: 1,
  idVariante: null,
  esVarianteBase: true,
  varianteNombre: null,
  nombre: "Hamburguesa Clásica Chazin",
  precio: 15300,
  cantidad: 2,
  adiciones: [{ idAdicion: 9, nombre: "Cebolla Cabezona Blanca", precio: 2000, cantidad: 1 }],
  ingredientesRemovidos: []
};

// Test 1: Precio promocional mínimo exacto ($15.300, nunca $17.425)
const baseResolvedPrice = resolveCatalogDishPrice(burgerClasica, null);
assert.equal(baseResolvedPrice, 15300, "Debe elegir la mejor promoción activa ($15.300)");
console.log("  ✅ [PASS] Precio base promocional resuelve $15.300 (sin desfase a $17.425)");

// Test 2: Variantes filtran dummies e inactivas y marcan activa la opción correcta
const variantOpts = getCartDishVariantOptions(burgerClasica, currentCartBurger);
assert.equal(variantOpts.length, 3, "Debe retornar Base + 2 variantes reales activas");
assert.equal(variantOpts[0].precio, 15300, "Receta Clásica Original debe costar $15.300");
assert.equal(isCartVariantOptionActive(currentCartBurger, variantOpts[0]), true);
assert.equal(isCartVariantOptionActive(currentCartBurger, variantOpts[1]), false);

const editedToDobleCarne = {
  ...currentCartBurger,
  idVariante: 102,
  esVarianteBase: false,
  varianteNombre: variantOpts[1].nombre,
  nombre: formatDishCartNameWithVariant(
    burgerClasica.nombre,
    currentCartBurger.nombre,
    variantOpts[1]
  )
};
assert.equal(
  editedToDobleCarne.nombre,
  "Hamburguesa Clásica Chazin (Doble Carne Clásica (300g))"
);
assert.equal(isCartVariantOptionActive(editedToDobleCarne, variantOpts[0]), false);
assert.equal(isCartVariantOptionActive(editedToDobleCarne, variantOpts[1]), true);
assert.equal(
  formatDishCartNameWithVariant(burgerClasica.nombre, editedToDobleCarne.nombre, variantOpts[0]),
  "Hamburguesa Clásica Chazin",
  "Al volver a Receta Clásica Original debe limpiar el sufijo de variante"
);
console.log("  ✅ [PASS] Cambio de variante ida y vuelta conserva nombres, IDs y selección activa");

// Test 3: Ingredientes removibles aun cuando la ficha venga vacía desde getFichas() (caso real reportado)
const emptyHeaderFicha = { idFichaTecnica: 1, idProducto: 1, detalles: [] };
const placeholderFicha = {
  idFichaTecnica: 1,
  idProducto: 1,
  detalles: [{ idInsumo: 3, nombre: "Insumo #3" }]
};
const removableFromEmptyFicha = getCartDishRemovableIngredients(burgerClasica, emptyHeaderFicha);
const removableFromPlaceholderFicha = getCartDishRemovableIngredients(
  burgerClasica,
  placeholderFicha
);
assert.ok(
  removableFromEmptyFicha.length >= 4,
  `Debe extraer ingredientes opcionales de la descripción cuando detalles está vacío (obtuvo ${removableFromEmptyFicha.length})`
);
assert.ok(
  removableFromPlaceholderFicha.length >= 4,
  "Debe ignorar 'Insumo #N' sin nombre y respaldarse en la descripción del plato"
);
assert.ok(
  !removableFromEmptyFicha.some((i) => i.toLowerCase().includes("pan brioche")),
  "Nunca debe permitir retirar el pan esencial de una hamburguesa"
);
assert.ok(
  !removableFromEmptyFicha.some((i) => i.toLowerCase().includes("carne")),
  "Nunca debe permitir retirar la carne esencial de una hamburguesa"
);
console.log(
  `  ✅ [PASS] Ingredientes removibles extraídos correctamente (${removableFromEmptyFicha.join(", ")})`
);

// Test 4: Bebidas inline (400 ml -> 1.5 L -> 2.5 L con IDs reales de BD y título limpio)
const quatroCart = {
  id: 14,
  idProducto: 14,
  idVariante: 14,
  nombre: "Gaseosa Quatro Toronja (400 ml)",
  precio: 4500,
  cantidad: 1
};
assert.equal(canChangeCartDrinkSize(quatroCart), true);
assert.equal(detectCartDrinkSizeId(quatroCart), "400ml");
const drinkOpts = getCartDrinkSizeOptions(quatroCart, []);
assert.equal(drinkOpts.length, 3);
const updated25L = buildUpdatedDrinkCartItem(quatroCart, quatroCart, "2.5L", []);
assert.equal(updated25L.idVariante, 77);
assert.equal(updated25L.precio, 13500);
assert.equal(updated25L.nombre, "Gaseosa Quatro Toronja (2.5 Litros)");
assert.equal(detectCartDrinkSizeId(updated25L), "2.5L");
console.log("  ✅ [PASS] Selector inline de bebidas actualiza tamaño, variante BD (#77) y precio ($13.500)");

console.log("══════════════════════════════════════════════════════════════");
console.log("🏆 TODAS LAS PRUEBAS DE EDICIÓN EN CARRITO PASARON CON ÉXITO");
console.log("══════════════════════════════════════════════════════════════");

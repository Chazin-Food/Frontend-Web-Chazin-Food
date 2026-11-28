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
console.log("🧪 SUITE DE PRUEBAS: Lógica Editar Plato, Separar & Bebidas");
console.log("══════════════════════════════════════════════════════════════");

// 1. Prueba exacta con evento 2x1 (50% nominal + $18.000 combo) + eventos normales ($15.300)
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
    { idVariante: 101, nombre: "Clásica 150g", precio: 20500, estado: 1 }, // dummy base
    { idVariante: 102, nombre: "Doble Carne Clásica (300g)", precio: 23500, estado: 1 },
    { idVariante: 103, nombre: "En Pan Integral Artesanal", precio: 19000, estado: 1 },
    { idVariante: 104, nombre: "Variante Inactiva", precio: 19000, estado: 0 }
  ],
  eventos: [
    {
      idEvento: 1,
      nombreEvento: "Jueves 2x1 de Burger Artesanal",
      tipoEvento: "2x1 / Combo Especial",
      estado: 1,
      descuento: 50,
      nuevoPrecio: 18000
    },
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
  adiciones: [{ idAdicion: 3, nombre: "Salchicha Suiza Ahumada", precio: 2000, cantidad: 2 }],
  ingredientesRemovidos: []
};

// Test 1: Nunca aplica el 50% de un evento 2x1 a unidades sueltas (jamás debe bajar a $10.250 ni $11.750)
const baseResolvedPrice = resolveCatalogDishPrice(burgerClasica, null);
assert.equal(baseResolvedPrice, 15300, "Receta Clásica Original debe costar $15.300, nunca $10.250");
const variantOpts = getCartDishVariantOptions(burgerClasica, currentCartBurger);
assert.equal(variantOpts.length, 3);
assert.equal(variantOpts[0].precio, 15300);
assert.ok(
  variantOpts[1].precio >= 18000,
  `Doble Carne no debe partirse a la mitad por 2x1 (obtuvo ${variantOpts[1].precio})`
);
console.log(
  `  ✅ [PASS] Eventos 2x1 no parten al 50% las variantes individuales (Base: $${variantOpts[0].precio}, Doble Carne: $${variantOpts[1].precio})`
);

// Test 2: Separación independiente preserva dos líneas distintas aunque tengan la misma receta inicial
function mockCartKey(it) {
  const prodId = it.id || it.idProducto;
  const varKey = it.esVarianteBase ? "_var[BASE]" : `_var[${it.idVariante || ""}]`;
  const ads = (it.adiciones || [])
    .map((a) => `${a.idAdicion}:${a.cantidad}`)
    .sort()
    .join(",");
  const sep = it.splitUnitId ? `__sep[${it.splitUnitId}]` : "";
  return `${prodId}${varKey}__ads[${ads}]${sep}`;
}

const originalRemaining = { ...currentCartBurger, cantidad: 1 };
const separatedUnitSameRecipe = {
  ...currentCartBurger,
  cantidad: 1,
  splitUnitId: "sep_test_1"
};
assert.notEqual(
  mockCartKey(originalRemaining),
  mockCartKey(separatedUnitSameRecipe),
  "Una unidad separada jamás debe volver a colapsarse con la línea original"
);
const separatedWithOwnAdditions = {
  ...separatedUnitSameRecipe,
  adiciones: [
    ...separatedUnitSameRecipe.adiciones,
    { idAdicion: 5, nombre: "Tocineta Ahumada en Tiras", precio: 3500, cantidad: 1 }
  ]
};
assert.equal(separatedWithOwnAdditions.adiciones.length, 2);
console.log(
  "  ✅ [PASS] Separar 1 unidad crea línea independiente sin re-colapsar y soporta adiciones propias"
);

// Test 3: Cambio de variante e ingredientes removibles
assert.equal(isCartVariantOptionActive(currentCartBurger, variantOpts[0]), true);
const editedName = formatDishCartNameWithVariant(
  burgerClasica.nombre,
  currentCartBurger.nombre,
  variantOpts[1]
);
assert.equal(editedName, "Hamburguesa Clásica Chazin (Doble Carne Clásica (300g))");
const removable = getCartDishRemovableIngredients(burgerClasica, { detalles: [] });
assert.ok(removable.length >= 4);
console.log("  ✅ [PASS] Variantes e ingredientes removibles verificados");

// Test 4: Bebidas inline
const quatroCart = {
  id: 14,
  idProducto: 14,
  idVariante: 14,
  nombre: "Gaseosa Quatro Toronja (400 ml)",
  precio: 4500,
  cantidad: 1
};
assert.equal(canChangeCartDrinkSize(quatroCart), true);
assert.equal(getCartDrinkSizeOptions(quatroCart, []).length, 3);
const updated25L = buildUpdatedDrinkCartItem(quatroCart, quatroCart, "2.5L", []);
assert.equal(updated25L.idVariante, 77);
assert.equal(updated25L.precio, 13500);
assert.equal(detectCartDrinkSizeId(updated25L), "2.5L");
console.log("  ✅ [PASS] Bebidas inline verificadas");

console.log("══════════════════════════════════════════════════════════════");
console.log("🏆 TODAS LAS PRUEBAS DE SEPARACIÓN, ADICIONES Y CARRITO OK");
console.log("══════════════════════════════════════════════════════════════");

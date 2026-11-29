import assert from "node:assert/strict";
import {
  sanitizeBrandProductName,
  sanitizeCatalogProduct
} from "../shared/utils/brandUtils.js";

// 1. Reemplazo de marca externa en acompañamientos
assert.equal(sanitizeBrandProductName("Papas Corral Grandes"), "Papas Chazin Grandes");
assert.equal(sanitizeBrandProductName("Papas Corral Medianas"), "Papas Chazin Medianas");
assert.equal(sanitizeBrandProductName("papas corral grandes"), "Papas Chazin grandes");
assert.equal(sanitizeBrandProductName("Estilo El Corral"), "Estilo Chazin Food");
assert.equal(sanitizeBrandProductName("Hamburguesa BBQ Bacon Chazin"), "Hamburguesa BBQ Bacon Chazin");
assert.equal(sanitizeBrandProductName(""), "");

// 2. Sanitización completa de objeto producto y sus variantes
const rawProd = {
  idProducto: 17,
  nombre: "Papas Corral Grandes",
  precio: 10500,
  variantes: [
    { idVariante: 101, nombre: "Papas Corral Grandes - base", precio: 10500 },
    { idVariante: 102, nombre: "Con Cheddar", precio: 13000 }
  ]
};

const cleanProd = sanitizeCatalogProduct(rawProd);
assert.equal(cleanProd.nombre, "Papas Chazin Grandes");
assert.equal(cleanProd.variantes[0].nombre, "Papas Chazin Grandes - base");
assert.equal(cleanProd.variantes[1].nombre, "Con Cheddar");
assert.equal(rawProd.nombre, "Papas Corral Grandes", "No debe mutar el objeto original");

// 3. Producto ya limpio mantiene referencia idéntica
const alreadyClean = { idProducto: 1, nombre: "Hamburguesa Clásica Chazin", variantes: [] };
assert.equal(sanitizeCatalogProduct(alreadyClean), alreadyClean);

console.log("OK brandUtils.test.mjs: todas las aserciones pasaron.");

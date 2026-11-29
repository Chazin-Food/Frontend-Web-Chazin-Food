import assert from "node:assert/strict";
import {
  analyzeKitchenObservation,
  doesTermMatchInsumo,
  extractAllDishInsumosForValidation,
  mergeRemovedIngredientNames
} from "../shared/utils/observationInsumoUtils.js";

const mockBurger = {
  idProducto: 10,
  nombre: "Hamburguesa Clásica Chazin",
  categoria: "Hamburguesas"
};

const mockFicha = {
  idProducto: 10,
  detalles: [
    { idInsumo: 1, insumo: { idInsumo: 1, nombre: "Pan Brioche Artesanal" } },
    { idInsumo: 2, insumo: { idInsumo: 2, nombre: "Carne de Res 150g" } },
    { idInsumo: 3, insumo: { idInsumo: 3, nombre: "Cebolla Cabezona Blanca" } },
    { idInsumo: 4, insumo: { idInsumo: 4, nombre: "Tomate Chonto" } },
    { idInsumo: 5, insumo: { idInsumo: 5, nombre: "Salsa Tártara de la Casa" } },
    { idInsumo: 88, insumo: { idInsumo: 88, nombre: "Maíz Dulce Tierno" } },
    { idInsumo: 89, insumo: { idInsumo: 89, nombre: "Pepinillo Artesanal" } }
  ]
};

const dishInsumos = extractAllDishInsumosForValidation(mockBurger, mockFicha);

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✅ ${name}`);
}

test("Extrae insumos esenciales y retirables incluyendo insumos nuevos con palabra 'Artesanal'", () => {
  const pan = dishInsumos.find((i) => i.idInsumo === 1);
  const carne = dishInsumos.find((i) => i.idInsumo === 2);
  const cebolla = dishInsumos.find((i) => i.idInsumo === 3);
  const pepinillo = dishInsumos.find((i) => i.idInsumo === 89);

  assert.equal(pan?.esencial, true);
  assert.equal(carne?.esencial, true);
  assert.equal(cebolla?.esencial, false);
  assert.equal(pepinillo?.esencial, false);
});

test("Valida sin distinguir mayúsculas/minúsculas ni tildes y soporta insumos nuevos", () => {
  const res = analyzeKitchenObservation("SIN CEBOLLA, sin tartara y sin MAIZ", dishInsumos);
  assert.equal(res.isValid, true, res.errorMessage || "");
  assert.deepEqual(
    res.matchedRemovable.map((m) => m.nombre).sort(),
    ["Cebolla Cabezona Blanca", "Maíz Dulce Tierno", "Salsa Tártara de la Casa"]
  );
});

test("Rechaza insumos inexistentes, esenciales y texto basura", () => {
  const invalidUnknown = analyzeKitchenObservation("SIN CUALQUIERCOSA", dishInsumos);
  assert.equal(invalidUnknown.isValid, false);
  assert.match(invalidUnknown.errorMessage, /CUALQUIERCOSA/i);

  const invalidEssential = analyzeKitchenObservation("sin carne", dishInsumos);
  assert.equal(invalidEssential.isValid, false);

  const invalidGibberish = analyzeKitchenObservation("qwerty1234", dishInsumos);
  assert.equal(invalidGibberish.isValid, false);
});

test("Acepta indicaciones válidas de bebida/servicio y notas de entrega sin falsos positivos", () => {
  assert.equal(analyzeKitchenObservation("Sin hielo y sin pitillo", [], { isDrink: true }).isValid, true);
  assert.equal(
    analyzeKitchenObservation("Salsas aparte, dejar en portería apto 302B", dishInsumos, { scope: "order" }).isValid,
    true
  );
  assert.equal(doesTermMatchInsumo("sal", "Salsa Tártara de la Casa"), false);
});

test("mergeRemovedIngredientNames fusiona sin duplicados ignorando mayúsculas y tildes", () => {
  const merged = mergeRemovedIngredientNames(
    ["Cebolla Cabezona Blanca"],
    ["cebolla cabezona blanca", "Maíz Dulce Tierno", "MAIZ DULCE TIERNO"]
  );
  assert.deepEqual(merged, ["Cebolla Cabezona Blanca", "Maíz Dulce Tierno"]);
});

console.log(`\n🎉 Todas las pruebas frontend de observaciones (${passed}) pasaron correctamente.`);

import assert from "node:assert/strict";
import {
  buildCatalogInventoryIndex,
  computeCartInsumoReservations,
  computeLiveAvailableStock,
  analyzeCartSharedConflicts,
  reconcileCartToSharedInventory
} from "../shared/utils/sharedInventoryUtils.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    console.error(`  FAIL: ${name}\n   -> ${err.message}`);
    process.exitCode = 1;
  }
}

const CATALOG = [
  {
    idProducto: 1,
    id: 1,
    nombre: "Hamburguesa Clásica Chazin",
    categoria: "Hamburguesas",
    estado: "Activo",
    stock: 88,
    fichaTecnica: {
      detalles: [
        { idInsumo: 12, cantidad: 1, unidadMedida: "und", insumo: { idInsumo: 12, nombre: "Pan Brioche Artesanal", unidadMedida: "und", stockVigente: 88, controlarStock: true } },
        { idInsumo: 14, cantidad: 0.15, unidadMedida: "kg", insumo: { idInsumo: 14, nombre: "Carne de Res 80/20", unidadMedida: "kg", stockVigente: 52.43, controlarStock: true } },
        { idInsumo: 18, cantidad: 0.03, unidadMedida: "kg", insumo: { idInsumo: 18, nombre: "Tocineta Ahumada", unidadMedida: "kg", stockVigente: 3.0, controlarStock: true } }
      ]
    }
  },
  {
    idProducto: 2,
    id: 2,
    nombre: "Hamburguesa Doble Carne & Tocineta",
    categoria: "Hamburguesas",
    estado: "Activo",
    stock: 81,
    fichaTecnica: {
      detalles: [
        { idInsumo: 12, cantidad: 1, unidadMedida: "und", insumo: { idInsumo: 12, nombre: "Pan Brioche Artesanal", unidadMedida: "und", stockVigente: 88, controlarStock: true } },
        { idInsumo: 14, cantidad: 0.3, unidadMedida: "kg", insumo: { idInsumo: 14, nombre: "Carne de Res 80/20", unidadMedida: "kg", stockVigente: 52.43, controlarStock: true } },
        { idInsumo: 18, cantidad: 0.06, unidadMedida: "kg", insumo: { idInsumo: 18, nombre: "Tocineta Ahumada", unidadMedida: "kg", stockVigente: 3.0, controlarStock: true } }
      ]
    }
  },
  {
    idProducto: 4,
    id: 4,
    nombre: "Perro Caliente Especial Americano",
    categoria: "Perros Calientes",
    estado: "Activo",
    stock: 89,
    fichaTecnica: {
      detalles: [
        { idInsumo: 13, cantidad: 1, unidadMedida: "und", insumo: { idInsumo: 13, nombre: "Pan Perro Americano", unidadMedida: "und", stockVigente: 89, controlarStock: true } },
        { idInsumo: 18, cantidad: 0.03, unidadMedida: "kg", insumo: { idInsumo: 18, nombre: "Tocineta Ahumada", unidadMedida: "kg", stockVigente: 3.0, controlarStock: true } }
      ]
    }
  },
  {
    idProducto: 7,
    id: 7,
    nombre: "Combo Pareja Chazin",
    categoria: "Combos",
    estado: "Activo",
    esCombo: true,
    stock: 44,
    configuracionCombo: { esCombo: true, cantidadBebidas: 2, bebidasPermitidas: [] },
    fichaTecnica: {
      detalles: [
        { idInsumo: 12, cantidad: 2, unidadMedida: "und", insumo: { idInsumo: 12, nombre: "Pan Brioche Artesanal", unidadMedida: "und", stockVigente: 88, controlarStock: true } },
        { idInsumo: 29, cantidad: 2, unidadMedida: "und", insumo: { idInsumo: 29, nombre: "Coca-Cola Original 400ml", unidadMedida: "und", stockVigente: 83, controlarStock: true } }
      ]
    }
  },
  {
    idProducto: 8,
    id: 8,
    idCategoriaProducto: 4,
    nombre: "Gaseosa Coca-Cola 400ml",
    categoria: "Bebidas",
    estado: "Activo",
    stock: 83,
    fichaTecnica: {
      detalles: [
        { idInsumo: 29, cantidad: 1, unidadMedida: "und", insumo: { idInsumo: 29, nombre: "Coca-Cola Original 400ml", unidadMedida: "und", stockVigente: 83, controlarStock: true } }
      ]
    }
  },
  {
    idProducto: 11,
    id: 11,
    idCategoriaProducto: 4,
    nombre: "Gaseosa Pepsi 400ml",
    categoria: "Bebidas",
    estado: "Activo",
    stock: 67,
    fichaTecnica: {
      detalles: [
        { idInsumo: 33, cantidad: 1, unidadMedida: "und", insumo: { idInsumo: 33, nombre: "Pepsi Regular 400ml", unidadMedida: "und", stockVigente: 67, controlarStock: true } }
      ]
    },
    variantes: [
      {
        idVariante: 63,
        nombre: "Botella 1.5 Litros",
        stock: 30,
        fichaTecnica: {
          detalles: [
            { idInsumo: 133, cantidad: 1, unidadMedida: "und", insumo: { idInsumo: 133, nombre: "Pepsi Regular 1.5L", unidadMedida: "und", stockVigente: 30, controlarStock: true } }
          ]
        }
      },
      {
        idVariante: 64,
        nombre: "Mega Botella 2.5 Litros",
        stock: 20,
        fichaTecnica: {
          detalles: [
            { idInsumo: 233, cantidad: 1, unidadMedida: "und", insumo: { idInsumo: 233, nombre: "Pepsi Regular 2.5L", unidadMedida: "und", stockVigente: 20, controlarStock: true } }
          ]
        }
      }
    ]
  }
];

console.log("=== Pruebas Unitarias Frontend MRP: Insumos Compartidos en Carrito ===");

test("Reservar 88 Hamburguesas Clásicas agota Pan Brioche para Doble Carne y Combo Pareja, pero deja Perro Caliente disponible", () => {
  const cart = [
    { id: 1, idProducto: 1, nombre: "Hamburguesa Clásica Chazin", cantidad: 88, stock: 88, cartItemId: "line-1" }
  ];
  const doble = computeLiveAvailableStock(CATALOG[1], cart, CATALOG);
  assert.equal(doble.maxOrderable, 0);
  assert.equal(doble.isSharedConstrained, true);
  assert.equal(doble.limitingInsumo.nombre, "Pan Brioche Artesanal");

  const combo = computeLiveAvailableStock(CATALOG[3], cart, CATALOG);
  assert.equal(combo.maxOrderable, 0);

  // Tocineta: 3.0 - (88 * 0.03 = 2.64) = 0.36 kg -> 12 Perros Calientes aún disponibles!
  const perro = computeLiveAvailableStock(CATALOG[2], cart, CATALOG);
  assert.equal(perro.maxOrderable, 12);
  assert.equal(perro.limitingInsumo.nombre, "Tocineta Ahumada");
});

test("Omitir ingrediente (Sin tocineta) libera ese insumo en el cálculo MRP", () => {
  const cart = [
    {
      id: 1,
      idProducto: 1,
      nombre: "Hamburguesa Clásica Chazin",
      cantidad: 88,
      stock: 88,
      ingredientesRemovidos: ["Tocineta"],
      cartItemId: "line-1-notoc"
    }
  ];
  const perro = computeLiveAvailableStock(CATALOG[2], cart, CATALOG);
  // Sin tocineta en las 88 hamburguesas, quedan los 3.0 kg completos -> 89 perros (limitado por Pan Perro 89)
  assert.equal(perro.maxOrderable, 89);
});

test("Combo con bebidasDelCombo descuenta únicamente las bebidas elegidas y NO doble-descuenta Coca-Cola plantilla", () => {
  const cart = [
    {
      id: 7,
      idProducto: 7,
      nombre: "Combo Pareja Chazin",
      cantidad: 10,
      stock: 44,
      esCombo: true,
      configuracionCombo: { esCombo: true, cantidadBebidas: 2 },
      bebidasDelCombo: [{ idProducto: 11, nombre: "Gaseosa Pepsi 400ml", cantidad: 20 }],
      cartItemId: "combo-1"
    }
  ];
  const { usedByInsumo } = computeCartInsumoReservations(cart, CATALOG);
  assert.equal(usedByInsumo.get(12), 20); // 10 combos * 2 panes
  assert.equal(usedByInsumo.get(33), 20); // 20 Pepsi elegidas
  assert.equal(usedByInsumo.get(29) || 0, 0); // 0 Coca-Cola descontada!
});

test("Agotar bebidas 400ml no reduce el stock independiente de botellas 1.5L ni 2.5L", () => {
  const cart = [
    { id: 11, idProducto: 11, esVarianteBase: true, nombre: "Gaseosa Pepsi 400ml", cantidad: 67, stock: 67, cartItemId: "pepsi-400" }
  ];
  const pepsi400 = computeLiveAvailableStock(CATALOG[5], cart, CATALOG);
  const pepsi15L = computeLiveAvailableStock(CATALOG[5], cart, CATALOG, { variant: CATALOG[5].variantes[0] });
  const pepsi25L = computeLiveAvailableStock(CATALOG[5], cart, CATALOG, { variant: CATALOG[5].variantes[1] });
  assert.equal(pepsi400.maxOrderable, 0);
  assert.equal(pepsi15L.maxOrderable, 30);
  assert.equal(pepsi25L.maxOrderable, 20);
});

test("reconcileCartToSharedInventory ajusta un carrito saturado para que ningún insumo supere stockVigente", () => {
  const saturatedCart = [
    { id: 1, idProducto: 1, nombre: "Hamburguesa Clásica Chazin", cantidad: 88, stock: 88, cartItemId: "c1" },
    { id: 2, idProducto: 2, nombre: "Hamburguesa Doble Carne & Tocineta", cantidad: 81, stock: 81, cartItemId: "c2" },
    { id: 4, idProducto: 4, nombre: "Perro Caliente Especial Americano", cantidad: 89, stock: 89, cartItemId: "c3" },
    {
      id: 7,
      idProducto: 7,
      nombre: "Combo Pareja Chazin",
      cantidad: 41,
      stock: 44,
      esCombo: true,
      configuracionCombo: { esCombo: true, cantidadBebidas: 2 },
      bebidasDelCombo: [{ idProducto: 11, nombre: "Gaseosa Pepsi 400ml", cantidad: 82 }],
      cartItemId: "c4"
    },
    { id: 11, idProducto: 11, esVarianteBase: true, nombre: "Gaseosa Pepsi 400ml", cantidad: 67, stock: 67, cartItemId: "c5" },
    { id: 11, idProducto: 11, idVariante: 63, esVarianteBase: false, varianteNombre: "Botella 1.5 Litros", nombre: "Gaseosa Pepsi 400ml", cantidad: 30, stock: 30, cartItemId: "c6" }
  ];

  const reconciled = reconcileCartToSharedInventory(saturatedCart, CATALOG);
  assert.ok(reconciled.adjustedCount > 0 || reconciled.removedCount > 0);

  // Verificar invariante estricta MRP: NINGÚN insumo puede exceder stockVigente tras reconciliar
  const { usedByInsumo } = computeCartInsumoReservations(reconciled.nextCart, CATALOG);
  const { insumoMap } = buildCatalogInventoryIndex(CATALOG);
  for (const [insId, used] of usedByInsumo.entries()) {
    const meta = insumoMap.get(insId);
    assert.ok(
      used <= meta.stockVigente + 1e-6,
      `Insumo ${meta.nombre} excedió stock tras reconciliar: ${used} > ${meta.stockVigente}`
    );
  }

  // Verificar que Pepsi 1.5L (stock aparte) conservó sus 30 unidades intactas
  const line15 = reconciled.nextCart.find((l) => l.idVariante === 63);
  assert.ok(line15 && line15.cantidad === 30);
});

test("analyzeCartSharedConflicts no muestra alertas en pedidos normales y señala productos exactos solo en conflicto", () => {
  // Pedido normal: 0 conflictos
  const normalCart = [
    { id: 1, idProducto: 1, nombre: "Hamburguesa Clásica Chazin", cantidad: 2, stock: 88, uiLineId: "n1", cartItemId: "n1" },
    { id: 4, idProducto: 4, nombre: "Perro Caliente Especial Americano", cantidad: 2, stock: 89, uiLineId: "n2", cartItemId: "n2" }
  ];
  const normalRes = analyzeCartSharedConflicts(normalCart, CATALOG);
  assert.equal(normalRes.hasConflicts, false);
  assert.equal(normalRes.conflicts.length, 0);
  assert.equal(normalRes.affectedProducts.length, 0);

  // Pedido saturado con conflicto real de Pan Brioche y Tocineta
  const overCart = [
    { id: 1, idProducto: 1, nombre: "Hamburguesa Clásica Chazin", cantidad: 88, stock: 88, uiLineId: "o1", cartItemId: "o1" },
    { id: 2, idProducto: 2, nombre: "Hamburguesa Doble Carne & Tocineta", cantidad: 81, stock: 81, uiLineId: "o2", cartItemId: "o2" }
  ];
  const overRes = analyzeCartSharedConflicts(overCart, CATALOG);
  assert.equal(overRes.hasConflicts, true);
  assert.ok(overRes.conflicts.some((c) => c.insumoNombre === "Pan Brioche Artesanal" && c.productos.length === 2));
  assert.equal(overRes.affectedProducts.length, 2);
  assert.ok(overRes.conflictsByLineKey.get("o1").length >= 1);
  assert.ok(overRes.conflictsByLineKey.get("o2").length >= 1);

  // En vivo al agregar otro producto con 60 Clásicas en carrito, informa competingProducts
  const partialCart = [
    { id: 1, idProducto: 1, nombre: "Hamburguesa Clásica Chazin", cantidad: 60, stock: 88, uiLineId: "p1", cartItemId: "p1" }
  ];
  const liveDoble = computeLiveAvailableStock(CATALOG[1], partialCart, CATALOG);
  assert.equal(liveDoble.isSharedConstrained, true);
  assert.ok(liveDoble.limitingInsumo.competingProducts.includes("Hamburguesa Clásica Chazin"));
});

test("FastFoodProductModal.jsx pasa requiredDrinksPerUnit: requiredDrinkCountPerUnit sin ReferenceError", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const modalPath = path.resolve(process.cwd(), "src/shared/components/ui/FastFoodProductModal.jsx");
  const src = fs.readFileSync(modalPath, "utf8");
  assert.ok(src.includes("requiredDrinksPerUnit: requiredDrinkCountPerUnit"));
  assert.equal(/^\s*requiredDrinksPerUnit,\s*$/m.test(src), false);
});

if (!process.exitCode) {
  console.log(`\nOK: ${passed}/7 pruebas MRP de inventario compartido pasaron.`);
}

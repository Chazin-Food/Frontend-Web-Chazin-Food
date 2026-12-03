import assert from "node:assert/strict";
import {
  isKitchenDrinkItem,
  parseKdsProductName,
  formatKitchenIngredientQty,
  scaleKitchenIngredientQty,
  formatInlineKitchenUnits,
  dedupeSpecifications,
  cleanKitchenItemNote,
  normalizeKitchenAdditions,
  extractRemovedIngredients,
  extractOrderCriticalAlerts,
  resolveOrderChannelInfo,
  sortOrdersFIFO,
  distributeOrdersIntoFifoColumns,
  getKdsBatchKey,
  getLiveKitchenTimer,
  buildOrderMiseEnPlaceSummary
} from "../features/cocinero/utils/kdsUtils.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    throw err;
  }
}

// 1. Separación de bebidas vs cocina caliente
test("isKitchenDrinkItem distingue bebidas embotelladas de comidas y combos", () => {
  assert.equal(isKitchenDrinkItem({ nombre: "Coca-Cola Original 400ml" }), true);
  assert.equal(isKitchenDrinkItem({ nombre: "Pepsi Light 400 ml" }), true);
  assert.equal(isKitchenDrinkItem({ nombre: "Agua Cristal sin Gas 600ml" }), true);
  assert.equal(isKitchenDrinkItem({ nombre: "Postobón Manzana 400ml" }), true);
  assert.equal(isKitchenDrinkItem({ nombre: "Limonada Natural", categoria: "Bebidas" }), true);

  assert.equal(isKitchenDrinkItem({ nombre: "Hamburguesa Clásica Chazin" }), false);
  assert.equal(isKitchenDrinkItem({ nombre: "Combo Hamburguesa + Coca-Cola" }), false);
  assert.equal(isKitchenDrinkItem({ nombre: "Papas en Casco" }), false);
  assert.equal(isKitchenDrinkItem({ nombre: "Perro Caliente Especial Americano" }), false);
});

// 2. Deduplicación de variantes repetidas en nombres de platillos
test("parseKdsProductName elimina variantes repetidas como (Jitomate) (Jitomate)", () => {
  const res1 = parseKdsProductName({
    nombre: "Hamburguesa Clásica Chazin (Jitomate) (Jitomate)",
    varianteNombre: "Jitomate",
    esVarianteBase: false
  });
  assert.equal(res1.baseName, "Hamburguesa Clásica Chazin");
  assert.equal(res1.variantLabel, "Jitomate");
  assert.equal(res1.fullDisplayName, "Hamburguesa Clásica Chazin (Jitomate)");

  const res2 = parseKdsProductName({
    nombre: "Hamburguesa Clásica Chazin (Doble Carne Clásica (300g)) (Doble Carne Clásica (300g))",
    varianteNombre: "Doble Carne Clásica (300g)",
    esVarianteBase: false
  });
  assert.equal(res2.baseName, "Hamburguesa Clásica Chazin");
  assert.equal(res2.variantLabel, "Doble Carne Clásica (300g)");
  assert.equal(res2.fullDisplayName, "Hamburguesa Clásica Chazin (Doble Carne Clásica (300g))");

  const resDrink = parseKdsProductName({
    nombre: "Agua Cristal sin Gas (600 ml)",
    esVarianteBase: true
  });
  assert.equal(resDrink.baseName, "Agua Cristal sin Gas (600 ml)");
  assert.equal(resDrink.variantLabel, "");

  // Limpieza oficial de marca Chazin Food
  const resBrand = parseKdsProductName({
    nombre: "Papas Corral Grandes",
    esVarianteBase: true
  });
  assert.equal(resBrand.baseName, "Papas Chazin Grandes");
  assert.equal(resBrand.fullDisplayName, "Papas Chazin Grandes");
});

// 3. Conversión operativa kg/L -> g/ml + detección de Ajuste Variante
test("formatKitchenIngredientQty convierte decimales de kg/L a g/ml y separa Ajuste Variante", () => {
  assert.deepEqual(formatKitchenIngredientQty("0.02 kg"), {
    display: "20 g",
    isVariantAdjustment: false
  });
  assert.deepEqual(formatKitchenIngredientQty("0.15 kg"), {
    display: "150 g",
    isVariantAdjustment: false
  });
  assert.deepEqual(formatKitchenIngredientQty("0.6 kg (Ajuste Variante)"), {
    display: "600 g",
    isVariantAdjustment: true
  });
  assert.deepEqual(formatKitchenIngredientQty("0.25 L"), {
    display: "250 ml",
    isVariantAdjustment: false
  });
  assert.deepEqual(formatKitchenIngredientQty("1.5 kg"), {
    display: "1.5 kg",
    isVariantAdjustment: false
  });
  assert.deepEqual(formatKitchenIngredientQty("4 unidad"), {
    display: "4 und",
    isVariantAdjustment: false
  });
  assert.equal(
    formatInlineKitchenUnits("▲ Carne de Res Molida 80/20: 0.3 kg · Salsa: 0.05 L"),
    "▲ Carne de Res Molida 80/20: 300 g · Salsa: 50 ml"
  );
});

// 4. Deduplicación de especificaciones técnicas
test("dedupeSpecifications elimina oraciones repetidas", () => {
  const txt = dedupeSpecifications(
    "Asar carne a fuego alto 4 min por lado • Servir caliente",
    "Asar carne a fuego alto 4 min por lado",
    "Servir caliente."
  );
  assert.equal(txt, "Asar carne a fuego alto 4 min por lado • Servir caliente");
});

// 5. Limpieza de notas de platillo sin perder instrucciones reales
test("cleanKitchenItemNote conserva término/salsas y retira redundancias de exclusión o 2x1", () => {
  const res = cleanKitchenItemNote(
    "¡PROMO 2×1! Preparar 2 unidades • Sin tomate chonto maduro • Término 3/4 • Salsas aparte",
    {
      productName: "Hamburguesa Clásica Chazin",
      removedIngredients: ["Tomate Chonto Maduro"]
    }
  );
  assert.equal(res, "Término 3/4 · Salsas aparte");

  const onlyExcluded = cleanKitchenItemNote("Sin cebolla cabezona", {
    removedIngredients: ["Cebolla Cabezona"]
  });
  assert.equal(onlyExcluded, "");
});

// 6. Adiciones normalizadas y exclusiones consolidadas
test("normalizeKitchenAdditions y extractRemovedIngredients normalizan correctamente", () => {
  const adds = normalizeKitchenAdditions([
    { nombre: "+ 2x Tocineta", cantidad: 1 },
    { nombre: "Queso Cheddar", cantidad: 2 },
    "3x Salsa de Ajo"
  ]);
  assert.deepEqual(adds, [
    { name: "Tocineta", qty: 2 },
    { name: "Queso Cheddar", qty: 2 },
    { name: "Salsa de Ajo", qty: 3 }
  ]);

  const removed = extractRemovedIngredients({
    ingredientesRemovidos: ["Tomate Chonto Maduro"],
    observaciones: "Sin cebolla • Término 3/4 • Sin observaciones",
    receta: {
      ingredientes: [
        { nombre: "Tomate Chonto Maduro (OMITIR - pedido cliente)", omitido: true },
        { nombre: "Cebolla Roja", omitido: true },
        { nombre: "Pan Brioche", omitido: false }
      ]
    }
  });
  assert.deepEqual(removed, ["Tomate Chonto Maduro", "Cebolla Roja", "cebolla"]);

  const summary = extractOrderCriticalAlerts({
    productos: [
      { nombre: "Papas Corral Grandes" },
      {
        nombre: "Hamburguesa Clásica Chazin",
        observaciones: "Sin pepinillos • Término 3/4",
        varianteCambios: [{ texto: "▲ Carne: 0.3 kg" }]
      }
    ]
  });
  assert.deepEqual(summary.removedAll, ["pepinillos"]);
  assert.equal(summary.dishesWithAlerts, 1);
  assert.equal(summary.itemFlags[0].hasAlert, false);
  assert.equal(summary.itemFlags[1].hasRemoval, true);
  assert.equal(summary.itemFlags[1].hasChanges, true);
  assert.equal(summary.itemFlags[1].hasNote, true);
});

// 7. Ordenamiento estricto FIFO
test("sortOrdersFIFO posiciona Turno #1 primero y deja Listo al final", () => {
  const input = [
    { id: 105, prioridad: 5, estado: "En Cola", fechaVenta: "2026-11-29T15:05:00-05:00" },
    { id: 102, prioridad: 2, estado: "Listo", fechaVenta: "2026-11-29T14:50:00-05:00" },
    { id: 103, prioridad: 3, estado: "En Preparación", fechaVenta: "2026-11-29T15:01:00-05:00" },
    { id: 101, prioridad: 1, estado: "En Cola", fechaVenta: "2026-11-29T15:00:00-05:00" },
    { id: 104, prioridad: 4, estado: "En Cola", fechaVenta: "2026-11-29T15:02:00-05:00" }
  ];
  const sorted = sortOrdersFIFO(input);
  assert.deepEqual(
    sorted.map((o) => o.prioridad),
    [1, 3, 4, 5, 2]
  );
});

// 8. Resolución de canal según regla de negocio (solo En Mesa / Domicilio) y origen POS/WEB
test("resolveOrderChannelInfo solo clasifica En Mesa o Domicilio (sin Llevar)", () => {
  assert.equal(resolveOrderChannelInfo({ tipoEntrega: "Domicilio", origen: "ONLINE" }).channelKey, "domicilio");
  assert.equal(resolveOrderChannelInfo({ tipoEntrega: "Domicilio", origen: "ONLINE" }).originLabel, "WEB");
  assert.equal(resolveOrderChannelInfo({ tipoEntrega: "Para Llevar", origen: "POS" }).channelKey, "mesa");
  assert.equal(resolveOrderChannelInfo({ tipoEntrega: "Para Llevar", origen: "POS" }).badgeLabel, "En Mesa");
  assert.equal(resolveOrderChannelInfo({ mesa: "Mesa 4", origen: "POS" }).badgeLabel, "Mesa 4");
  assert.equal(resolveOrderChannelInfo({ mesa: "En Local", origen: "POS" }).badgeLabel, "En Mesa");
});

// 8b. Distribución FIFO en columnas sin huecos blancos
test("distributeOrdersIntoFifoColumns ubica #1-#3 arriba en orden FIFO y apila #4 debajo de la columna más corta", () => {
  const o1 = { id: 1, prioridad: 1, productos: [{ nombre: "Hamburguesa" }] };
  const o2 = {
    id: 2,
    prioridad: 2,
    productos: [
      { nombre: "Hamburguesa", adiciones: [{ nombre: "Tocineta" }], observaciones: "3/4" },
      { nombre: "Perro" },
      { nombre: "Papas" },
      { nombre: "Coca" }
    ]
  };
  const o3 = { id: 3, prioridad: 3, productos: [{ nombre: "Perro" }, { nombre: "Papas" }] };
  const o4 = { id: 4, prioridad: 4, productos: [{ nombre: "Agua" }] };

  const cols = distributeOrdersIntoFifoColumns([o1, o2, o3, o4], 3);
  assert.equal(cols.length, 3);
  assert.equal(cols[0][0].prioridad, 1);
  assert.equal(cols[1][0].prioridad, 2);
  assert.equal(cols[2][0].prioridad, 3);
  // o1 es la tarjeta más corta, así que o4 se apila justo debajo de o1 sin dejar hueco blanco
  assert.equal(cols[0][1].prioridad, 4);
});

// 9. Batch key unifica nombres con variantes duplicadas
test("getKdsBatchKey genera la misma clave para variantes con o sin duplicación", () => {
  const k1 = getKdsBatchKey({ nombre: "Hamburguesa Clásica Chazin (Jitomate) (Jitomate)", varianteNombre: "Jitomate" });
  const k2 = getKdsBatchKey({ nombre: "Hamburguesa Clásica Chazin", varianteNombre: "Jitomate" });
  assert.equal(k1, k2);
});

// 10. Cronómetro vivo MM:SS y semáforo SLA
test("getLiveKitchenTimer calcula MM:SS y semáforo fresh/warning/critical", () => {
  const baseMs = new Date("2026-11-29T15:30:00-05:00").getTime();

  const fresh = getLiveKitchenTimer(
    { estado: "En Cola", fechaVenta: "2026-11-29T15:24:30-05:00" },
    baseMs,
    false,
    { tiempoMinutos: 12, esDeHoy: true, horaPedido: "03:24 PM" }
  );
  assert.equal(fresh.timerText, "05:30");
  assert.equal(fresh.level, "fresh");

  const warning = getLiveKitchenTimer(
    { estado: "En Preparación", fechaInicioPreparacion: "2026-11-29T15:16:00-05:00" },
    baseMs,
    false,
    { tiempoMinutos: 12, esDeHoy: true, horaPedido: "03:15 PM" }
  );
  assert.equal(warning.timerText, "14:00");
  assert.equal(warning.level, "warning");

  const critical = getLiveKitchenTimer(
    { estado: "En Preparación", fechaInicioPreparacion: "2026-11-29T15:10:00-05:00" },
    baseMs,
    false,
    { tiempoMinutos: 12, esDeHoy: true, horaPedido: "03:09 PM" }
  );
  assert.equal(critical.timerText, "20:00");
  assert.equal(critical.level, "critical");

  const done = getLiveKitchenTimer(
    { estado: "Listo", fechaVenta: "2026-11-29T15:10:00-05:00" },
    baseMs,
    true,
    { tiempoMinutos: 12, esDeHoy: true, horaListo: "03:22 PM" }
  );
  assert.equal(done.timerText, "03:22 PM");
  assert.equal(done.level, "completed");
  assert.equal(done.isCompleted, true);
});

// 11. Escalado de gramajes por número de porciones en el modal unificado de Receta y Gramajes
test("scaleKitchenIngredientQty escala gramos, kilogramos, mililitros y unidades correctamente", () => {
  assert.deepEqual(scaleKitchenIngredientQty("0.18 kg", 1), {
    display: "180 g",
    isVariantAdjustment: false
  });
  assert.deepEqual(scaleKitchenIngredientQty("0.18 kg", 2), {
    display: "360 g",
    isVariantAdjustment: false
  });
  assert.deepEqual(scaleKitchenIngredientQty("0.18 kg", 6), {
    display: "1.08 kg",
    isVariantAdjustment: false
  });
  assert.deepEqual(scaleKitchenIngredientQty("180 g", 6), {
    display: "1.08 kg",
    isVariantAdjustment: false
  });
  assert.deepEqual(scaleKitchenIngredientQty("250 ml", 4), {
    display: "1 L",
    isVariantAdjustment: false
  });
  assert.deepEqual(scaleKitchenIngredientQty("1 und", 3), {
    display: "3 und",
    isVariantAdjustment: false
  });
  assert.deepEqual(scaleKitchenIngredientQty("0.04 kg (Ajuste Variante)", 2), {
    display: "80 g",
    isVariantAdjustment: true
  });
});

// 12. Consolidación de Mise & Place total de una comanda masiva (gramajes + variantes + exclusiones SIN + adiciones + bebidas)
test("buildOrderMiseEnPlaceSummary suma gramajes entre múltiples platos, descuenta SIN y totaliza adiciones y bebidas", () => {
  const productos = [
    {
      nombre: "Hamburguesa Clásica Chazin",
      varianteNombre: "Doble Carne",
      esVarianteBase: false,
      cantidad: 2,
      observaciones: "Sin cebolla • Término 3/4",
      adiciones: [{ nombre: "Tocineta", cantidad: 1 }, { nombre: "Queso Cheddar", cantidad: 2 }],
      receta: {
        ingredientes: [
          { nombre: "Pan Brioche Artesanal", cantidad: "1 und", tipo: "BASE" },
          { nombre: "Carne de Res Molida", cantidad: "0.3 kg (Ajuste Variante)", tipo: "MODIFICADO_VARIANTE" },
          { nombre: "Cebolla Cabezona (OMITIR - pedido cliente)", cantidad: "20 g", omitido: true, tipo: "REMOVIDO_CLIENTE" },
          { nombre: "Queso Mozzarella", cantidad: "40 g", tipo: "BASE" }
        ]
      }
    },
    {
      nombre: "Hamburguesa Pollo Crispy Gourmet",
      cantidad: 3,
      observaciones: "Salsas aparte",
      adiciones: [{ nombre: "Tocineta", cantidad: 2 }],
      receta: {
        ingredientes: [
          { nombre: "Pan Brioche Artesanal", cantidad: "1 und", tipo: "BASE" },
          { nombre: "Pechuga de Pollo Fresca", cantidad: "180 g", tipo: "BASE" },
          { nombre: "Queso Mozzarella", cantidad: "40 g", tipo: "BASE" }
        ]
      }
    },
    {
      nombre: "Coca-Cola Original 400ml",
      categoria: "Bebidas",
      cantidad: 4
    }
  ];

  const summary = buildOrderMiseEnPlaceSummary(productos);
  const byName = Object.fromEntries(summary.ingredients.map((i) => [i.name, i.displayQty]));

  // Pan: 2*1 + 3*1 = 5 und
  assert.equal(byName["Pan Brioche Artesanal"], "5 und");
  // Carne: 2 * 300 g = 600 g
  assert.equal(byName["Carne de Res Molida"], "600 g");
  // Pollo: 3 * 180 g = 540 g
  assert.equal(byName["Pechuga de Pollo Fresca"], "540 g");
  // Queso: 2*40g + 3*40g = 200 g
  assert.equal(byName["Queso Mozzarella"], "200 g");
  // Cebolla fue omitida -> NO debe aparecer en los insumos a alistar
  assert.equal(byName["Cebolla Cabezona"], undefined);

  // Adiciones: Tocineta = 2*1 + 3*2 = 8x; Queso Cheddar = 2*2 = 4x
  const addsByName = Object.fromEntries(summary.additions.map((a) => [a.name, a.totalQty]));
  assert.equal(addsByName["Tocineta"], 8);
  assert.equal(addsByName["Queso Cheddar"], 4);

  // Exclusiones y notas
  assert.equal(summary.exclusions.length, 1);
  assert.equal(summary.notes.length, 2);
  assert.equal(summary.drinks.length, 1);
  assert.equal(summary.drinks[0].qty, 4);
});

console.log(`\n✅ Todas las pruebas KDS pasaron (${passed}/${passed}).`);

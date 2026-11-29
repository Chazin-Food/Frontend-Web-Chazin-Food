import assert from "node:assert/strict";
import {
  isPureDrinkSizeVariant,
  detectDrinkProfile,
  resolveActiveDrinkContext,
  buildDrinkSizeOptions,
  buildDrinkDisplayDescription,
  detectDrinkSizeIdFromItem,
  buildExclusiveDrinkSizeNotice
} from "../shared/utils/drinkVariantUtils.js";
import {
  canChangeCartDrinkSize,
  getCartDrinkSizeOptions,
  buildUpdatedDrinkCartItem,
  detectCartDrinkSizeId
} from "../shared/utils/cartItemEditUtils.js";

console.log("══════════════════════════════════════════════════════════════");
console.log("🧪 SUITE DE PRUEBAS: Tamaños y Variantes Reales de Bebidas");
console.log("══════════════════════════════════════════════════════════════");

// Catálogo espejo 1:1 del backend de producción (/api/productos)
const LIVE_DRINKS_CATALOG = [
  {
    id: 8,
    idProducto: 8,
    idVarianteBase: 360012,
    nombre: "Gaseosa Coca-Cola 400ml",
    precio: 4500,
    stock: 83,
    descripcion: "Gaseosa Coca-Cola original personal 400ml en botella PET bien fría.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135864/hynoiytmhuddsnatwcxz.png",
    variantes: [
      { idVariante: 58, nombre: "Sin Azúcar / Light 400ml", precio: 4500, stock: 58, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789342941/rcxdoursw1roe9f8bmpw.png" },
      { idVariante: 61, nombre: "Botella 1.5 Litros", precio: 9500, stock: 83, estado: 1, imagen: "/images/drinks/coca_cola_1.5-LITROS-removebg-preview.png" },
      { idVariante: 62, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 83, estado: 1, imagen: "/images/drinks/mega_coca_cola-removebg-preview.png" }
    ]
  },
  {
    id: 16,
    idProducto: 16,
    idVarianteBase: null,
    nombre: "Gaseosa Coca-Cola Sin Azúcar / Light 400ml",
    precio: 4500,
    stock: 58,
    descripcion: "Gaseosa Coca-Cola Sin Azúcar / Light personal 400ml en botella PET, todo el sabor original sin azúcar ni calorías.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1793062723/givdl1gp71wnqnpw4rue.png",
    variantes: [
      { idVariante: 78, nombre: "Con Azúcar 400ml", precio: 4500, stock: 83, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136235/wrexzfrkodlfb3n4cp7w.png" },
      { idVariante: 79, nombre: "Botella 1.5 Litros", precio: 9500, stock: 58, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136235/cuhvubrfxj5vcwbedq24.jpg" },
      { idVariante: 80, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 58, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136235/sianbch6fdcmoasvwugn.jpg" }
    ]
  },
  {
    id: 9,
    idProducto: 9,
    idVarianteBase: null,
    nombre: "Gaseosa Manzana Postobón 400ml",
    precio: 8500,
    stock: 68,
    descripcion: "Gaseosa Manzana Postobón tradicional 400ml bien fría.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135903/lhmojjdrn1bzp3dsz47f.png",
    variantes: [
      { idVariante: 59, nombre: "Botella 1.5 Litros", precio: 10500, stock: 68, estado: 1, imagen: "/images/drinks/manzana_1.5_L-removebg-preview.png" },
      { idVariante: 60, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 68, estado: 1, imagen: "/images/drinks/Manzana-Super-Gigante-25-Litros-223182_a-removebg-preview.png" },
      { idVariante: 71, nombre: "Sabor Uva 400ml", precio: 8500, stock: 48, estado: 1, imagen: "/images/drinks/uva_postobon-removebg-preview.png" },
      { idVariante: 72, nombre: "Sabor Naranja 400ml", precio: 8500, stock: 60, estado: 1, imagen: "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png" },
      { idVariante: 73, nombre: "Gaseosa Colombiana Postobón 400ml", precio: 8500, stock: 64, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136069/w7lobhfvjxbjafr2co3x.png" }
    ]
  },
  {
    id: 12,
    idProducto: 12,
    idVarianteBase: null,
    nombre: "Gaseosa Colombiana Postobón 400ml",
    precio: 8500,
    stock: 64,
    descripcion: "La bebida de nuestra tierra: Gaseosa Colombiana Postobón tradicional 400ml refrescante.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png",
    variantes: [
      { idVariante: 66, nombre: "Botella 1.5 Litros", precio: 10500, stock: 64, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136012/cvrko0myywmpm9uu29y6.png" },
      { idVariante: 67, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 64, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136012/vkjyox7pahkfvpvvd704.png" },
      { idVariante: 68, nombre: "Sabor Uva 400ml", precio: 8500, stock: 48, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136013/fdhjpw2iyq3jrp5y4val.png" },
      { idVariante: 69, nombre: "Sabor Naranja 400ml", precio: 8500, stock: 60, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136013/upl99pgij1ibrm5bga6o.png" },
      { idVariante: 70, nombre: "Sabor Manzana 400ml", precio: 8500, stock: 68, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136013/puq7ofiaex69bes5yhly.png" }
    ]
  },
  {
    id: 38,
    idProducto: 38,
    idVarianteBase: null,
    nombre: "Gaseosa sabor a uva presentación PET 400ml.",
    precio: 8500,
    stock: 48,
    descripcion: "Bebida gaseosa refrescante sabor a uva en presentación personal PET de 400ml.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790137310/fxidthj8xu1nuvp0khfo.png",
    variantes: [
      { idVariante: 81, nombre: "Botella 1.5 Litros", precio: 10500, stock: 48, estado: 1, imagen: "/images/drinks/bebida-uva-1500ml_00-600x600-removebg-preview.png" },
      { idVariante: 82, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 48, estado: 1, imagen: "/images/drinks/Uva_mega-removebg-preview.png" },
      { idVariante: 83, nombre: "Sabor Naranja 400ml", precio: 8500, stock: 60, estado: 1, imagen: "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png" },
      { idVariante: 84, nombre: "Sabor Manzana 400ml", precio: 8500, stock: 68, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790137311/kiyyjb6ar74oyzdtdcyg.png" },
      { idVariante: 85, nombre: "Sabor Colombiana 400ml", precio: 8500, stock: 64, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790137311/uhp9lcertbfyn5wzicpb.png" }
    ]
  },
  {
    id: 39,
    idProducto: 39,
    idVarianteBase: null,
    nombre: "Gaseosa Naranja Postobón 400ml",
    precio: 8500,
    stock: 60,
    descripcion: "Refrescante gaseosa sabor a naranja tradicional de Postobón.",
    imagen: "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png",
    variantes: [
      { idVariante: 86, nombre: "Botella 1.5 Litros", precio: 10500, stock: 60, estado: 1, imagen: "/images/drinks/naranga_1.5-removebg-preview.png" },
      { idVariante: 87, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 60, estado: 1, imagen: "/images/drinks/postob_n_naranja_2.5l_1_-removebg-preview.png" },
      { idVariante: 88, nombre: "Sabor Uva 400ml", precio: 8500, stock: 48, estado: 1, imagen: "/images/drinks/uva_postobon-removebg-preview.png" },
      { idVariante: 89, nombre: "Sabor Manzana 400ml", precio: 8500, stock: 68, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790140466/xnkmahkxmrvwlrueok5y.png" },
      { idVariante: 90, nombre: "Sabor Colombiana 400ml", precio: 8500, stock: 64, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790140466/mwzer41bv7rr3y5xbela.png" }
    ]
  },
  {
    id: 11,
    idProducto: 11,
    idVarianteBase: null,
    nombre: "Gaseosa Pepsi 400ml",
    precio: 8500,
    stock: 67,
    descripcion: "Gaseosa Pepsi personal 400ml en botella PET bien fría.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135953/upv7fsv9osr2f7ap6cbn.png",
    variantes: [
      { idVariante: 63, nombre: "Botella 1.5 Litros", precio: 10500, stock: 67, estado: 1, imagen: "/images/drinks/pepsi_1.5-removebg-preview.png" },
      { idVariante: 64, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 67, estado: 1, imagen: "/images/drinks/mega_pepsi-removebg-preview.png" },
      { idVariante: 65, nombre: "Sin Azúcar / Light 400ml", precio: 8500, stock: 45, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789872832/akjyapmemvunluyjl0vo.png" }
    ]
  },
  {
    id: 13,
    idProducto: 13,
    idVarianteBase: null,
    nombre: "Gaseosa Sprite 400ml",
    precio: 8500,
    stock: 53,
    descripcion: "Gaseosa Sprite lima-limón 400ml.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136141/cpxa3npdfd0lyxjizicy.png",
    variantes: [
      { idVariante: 74, nombre: "Botella 1.5 Litros", precio: 10500, stock: 53, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136146/krtmjhqcdyagp6jlk1t0.webp" },
      { idVariante: 75, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 53, estado: 1, imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136142/yh8hi4excjrn95lxsvpi.png" }
    ]
  },
  {
    id: 14,
    idProducto: 14,
    idVarianteBase: null,
    nombre: "Gaseosa Quatro Toronja 400ml",
    precio: 8500,
    stock: 49,
    descripcion: "Gaseosa Quatro sabor toronja cítrica 400ml.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789342730/tqchagzkgl2z1jckvyrb.png",
    variantes: [
      { idVariante: 76, nombre: "Botella 1.5 Litros", precio: 10500, stock: 49, estado: 1, imagen: "/images/drinks/gaseosa-quatro-15-lt-removebg-preview.png" },
      { idVariante: 77, nombre: "Mega Botella 2.5 Litros", precio: 13500, stock: 49, estado: 1, imagen: "/images/drinks/quatro_mega-removebg-preview.png" }
    ]
  },
  {
    id: 10,
    idProducto: 10,
    idVarianteBase: 19,
    nombre: "Agua Cristal sin Gas 600ml",
    precio: 3000,
    stock: 58,
    descripcion: "Agua pura sin gas en botella de 500ml.",
    imagen: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789342838/pj5qlfpmxeddkkmjauyw.png",
    variantes: []
  }
];

const byId = (id) => LIVE_DRINKS_CATALOG.find((p) => p.id === id);

// 1. Regresión Captura 1: Colombiana (#12) 400ml JAMÁS debe mostrar imagen o variante de Uva (#68)
const colombiana = byId(12);
assert.equal(isPureDrinkSizeVariant(colombiana.variantes[2], colombiana), false, "Sabor Uva 400ml NO es un tamaño puro");
assert.equal(isPureDrinkSizeVariant(colombiana.variantes[0], colombiana), true, "Botella 1.5 Litros SÍ es un tamaño puro");
const colSizes = buildDrinkSizeOptions({
  baseProduct: colombiana,
  selectedFlavorVariant: { idVariante: "ORIG-12", idProducto: 12, nombre: "Gaseosa Colombiana Postobón", esOriginal: true },
  productosList: LIVE_DRINKS_CATALOG
});
assert.equal(colSizes.length, 3);
assert.equal(colSizes[0].id, "400ml");
assert.equal(colSizes[0].esVarianteBase, true);
assert.equal(colSizes[0].idProducto, 12);
assert.equal(colSizes[0].idVariante, null);
assert.equal(colSizes[0].imagen, colombiana.imagen, "400 ml de Colombiana debe usar la botella de Colombiana, jamás Uva");
assert.notEqual(colSizes[0].imagen, colombiana.variantes[2].imagen);
assert.equal(colSizes[1].idVariante, 66);
assert.equal(colSizes[2].idVariante, 67);
console.log("  ✅ [PASS] Regresión Captura 1: Colombiana 400ml usa su propia imagen y jamás cruza con Uva (#68)");

// 2. Regresión Captura 2: En /producto/12 (Colombiana), elegir Manzana Postobón + 2.5 Litros
const manzanaVarOnCol = {
  ...colombiana.variantes[4],
  nombre: "Gaseosa Manzana Postobón",
  esOriginal: false
};
const manzCtx = resolveActiveDrinkContext(colombiana, manzanaVarOnCol, LIVE_DRINKS_CATALOG);
assert.equal(manzCtx.targetProductId, 9);
assert.equal(manzCtx.activeProduct.id, 9);
const manzSizes = buildDrinkSizeOptions({
  baseProduct: colombiana,
  selectedFlavorVariant: manzanaVarOnCol,
  productosList: LIVE_DRINKS_CATALOG
});
assert.equal(manzSizes.length, 3);
assert.equal(manzSizes[0].idProducto, 9);
assert.equal(manzSizes[0].esVarianteBase, true);
assert.equal(manzSizes[0].stock, 68);
assert.equal(manzSizes[0].imagen, byId(9).imagen, "400ml al elegir Manzana debe mostrar Manzana 400ml");
assert.equal(manzSizes[1].idVariante, 59);
assert.equal(manzSizes[1].imagen, "/images/drinks/manzana_1.5_L-removebg-preview.png", "1.5L al elegir Manzana debe mostrar Manzana 1.5L");
assert.equal(manzSizes[2].idVariante, 60);
assert.equal(manzSizes[2].price, 13500);
assert.equal(manzSizes[2].stock, 68);
assert.equal(
  manzSizes[2].imagen,
  "/images/drinks/Manzana-Super-Gigante-25-Litros-223182_a-removebg-preview.png",
  "2.5L al elegir Manzana debe mostrar Manzana 2.5L (jamás quedarse en 400ml ni en Colombiana)"
);
const manz25Desc = buildDrinkDisplayDescription(manzCtx.activeProduct, manzCtx.profile, manzSizes[2]);
assert.ok(manz25Desc.includes("Manzana") && manz25Desc.includes("2.5 Litros"), `Descripción coherente: ${manz25Desc}`);
assert.ok(!manz25Desc.includes("Colombiana") && !manz25Desc.includes("400ml"));
console.log("  ✅ [PASS] Regresión Captura 2: Manzana + 2.5L desde /producto/12 resuelve P#9, idVariante 60, imágenes Manzana y stock 68");

// 3. Naranja Postobón (#39): IDs reales de BD son 86 (1.5L) y 87 (2.5L), JAMÁS 83/84
const naranjaVarOnCol = { ...colombiana.variantes[3], nombre: "Gaseosa Naranja Postobón", esOriginal: false };
const naranjaSizes = buildDrinkSizeOptions({
  baseProduct: colombiana,
  selectedFlavorVariant: naranjaVarOnCol,
  productosList: LIVE_DRINKS_CATALOG
});
assert.equal(naranjaSizes[0].idProducto, 39);
assert.equal(naranjaSizes[0].esVarianteBase, true);
assert.equal(naranjaSizes[1].idVariante, 86, "Naranja 1.5L DEBE ser idVariante 86 (no 83)");
assert.equal(naranjaSizes[2].idVariante, 87, "Naranja 2.5L DEBE ser idVariante 87 (no 84)");
assert.equal(detectDrinkSizeIdFromItem({ idProducto: 39, idVariante: 86 }), "1.5L");
assert.equal(detectDrinkSizeIdFromItem({ idProducto: 39, idVariante: 87 }), "2.5L");
console.log("  ✅ [PASS] Naranja Postobón usa IDs reales de BD (86 y 87) en modal y carrito");

// 4. Coca-Cola (#8) <-> Coca-Cola Sin Azúcar / Light (#16)
const cocaReg = byId(8);
const cocaDietVarOnReg = { ...cocaReg.variantes[0], nombre: "Coca-Cola Sin Azúcar / Light", esOriginal: false };
const cocaDietSizes = buildDrinkSizeOptions({
  baseProduct: cocaReg,
  selectedFlavorVariant: cocaDietVarOnReg,
  productosList: LIVE_DRINKS_CATALOG
});
assert.equal(cocaDietSizes.length, 3);
assert.equal(cocaDietSizes[0].idProducto, 16);
assert.equal(cocaDietSizes[0].esVarianteBase, true, "Coca-Cola Sin Azúcar 400ml en P#16 debe viajar como base, no idVariante 58");
assert.equal(cocaDietSizes[0].stock, 58);
assert.equal(cocaDietSizes[1].idVariante, 79);
assert.equal(cocaDietSizes[2].idVariante, 80);

const cocaLightProd = byId(16);
const cocaLightSelfSizes = buildDrinkSizeOptions({
  baseProduct: cocaLightProd,
  selectedFlavorVariant: null,
  productosList: LIVE_DRINKS_CATALOG
});
assert.equal(cocaLightSelfSizes[0].imagen, cocaLightProd.imagen, "Coca-Cola Sin Azúcar 400ml jamás debe tomar la foto de Con Azúcar (#78)");
console.log("  ✅ [PASS] Coca-Cola Original y Sin Azúcar sincronizan P#8/P#16, stock (83 vs 58) e imágenes reales");

// 5. Pepsi Regular (#11) vs Pepsi Light (#65) y aviso exclusivo 100% dinámico (sin fallbacks)
const pepsi = byId(11);
const pepsiOrigVar = { idVariante: "ORIG-11", idProducto: 11, nombre: "Pepsi Regular", esOriginal: true, esVarianteBase: true };
const pepsiLightVar = { ...pepsi.variantes[2], nombre: "Pepsi Light / Black", esOriginal: false };
const pepsiFormulaList = [pepsiOrigVar, pepsiLightVar];

const pepsiLightSizes = buildDrinkSizeOptions({
  baseProduct: pepsi,
  selectedFlavorVariant: pepsiLightVar,
  productosList: LIVE_DRINKS_CATALOG
});
assert.equal(pepsiLightSizes.length, 1, "Pepsi Light actualmente solo existe en 400ml en BD");
assert.equal(pepsiLightSizes[0].id, "400ml");
assert.equal(pepsiLightSizes[0].idProducto, 11);
assert.equal(pepsiLightSizes[0].idVariante, 65);
assert.equal(pepsiLightSizes[0].esVarianteBase, false);
assert.equal(pepsiLightSizes[0].stock, 45);
assert.equal(
  canChangeCartDrinkSize({ id: 11, idProducto: 11, idVariante: 65, esVarianteBase: false, nombre: "Pepsi Light / Black (400 ml)" }, LIVE_DRINKS_CATALOG),
  false,
  "Pepsi Light sin tamaños extra no muestra cambio de tamaño en carrito"
);

// 5a. Aviso aparece cuando Pepsi Light (1 tamaño) coexiste con Pepsi Regular (1.5 L y 2.5 L)
const pepsiLightNotice = buildExclusiveDrinkSizeNotice({
  baseProduct: pepsi,
  selectedFlavorVariant: pepsiLightVar,
  formulaVariants: pepsiFormulaList,
  displayedSizes: pepsiLightSizes,
  productosList: LIVE_DRINKS_CATALOG
});
assert.ok(pepsiLightNotice, "Debe mostrarse el aviso cuando Pepsi Regular tiene tamaños adicionales");
assert.equal(pepsiLightNotice.title, "Presentación exclusiva de 400 ml");
assert.equal(pepsiLightNotice.extraSizesText, "1.5 L y 2.5 L");
assert.equal(pepsiLightNotice.referenceVariantName, "Pepsi Regular con azúcar");

// 5b. Aviso NO aparece cuando está seleccionada Pepsi Regular (que sí tiene 3 tamaños)
const pepsiRegNotice = buildExclusiveDrinkSizeNotice({
  baseProduct: pepsi,
  selectedFlavorVariant: pepsiOrigVar,
  formulaVariants: pepsiFormulaList,
  productosList: LIVE_DRINKS_CATALOG
});
assert.equal(pepsiRegNotice, null, "Al seleccionar Pepsi Regular no debe mostrarse aviso exclusivo");

// 5c. Si admin desactiva 2.5L en Pepsi Regular, el texto cambia dinámicamente a solo "1.5 L"
const pepsiOnly15 = {
  ...pepsi,
  variantes: [
    pepsi.variantes[0],
    { ...pepsi.variantes[1], estado: 0 },
    pepsi.variantes[2]
  ]
};
const pepsiLightNoticeOnly15 = buildExclusiveDrinkSizeNotice({
  baseProduct: pepsiOnly15,
  selectedFlavorVariant: pepsiLightVar,
  formulaVariants: pepsiFormulaList,
  productosList: [pepsiOnly15]
});
assert.ok(pepsiLightNoticeOnly15);
assert.equal(pepsiLightNoticeOnly15.sizesLeadPhrase, "El tamaño 1.5 L corresponde");

// 5d. Si admin desactiva TODOS los tamaños grandes en Pepsi Regular, el aviso NO aparece (cero fallback!)
const pepsiNoLargeSizes = {
  ...pepsi,
  variantes: [
    { ...pepsi.variantes[0], estado: 0 },
    { ...pepsi.variantes[1], estado: 0 },
    pepsi.variantes[2]
  ]
};
const pepsiNoSizesNotice = buildExclusiveDrinkSizeNotice({
  baseProduct: pepsiNoLargeSizes,
  selectedFlavorVariant: pepsiLightVar,
  formulaVariants: pepsiFormulaList,
  productosList: [pepsiNoLargeSizes]
});
assert.equal(pepsiNoSizesNotice, null, "Sin tamaños adicionales en otra variante el aviso NO debe aparecer");

// 5e. Si admin agrega en el futuro "Sin Azúcar / Light 1.5 Litros" en Pepsi, Pepsi Light habilita 1.5L y desaparece el aviso
const pepsiWithLight15 = {
  ...pepsi,
  variantes: [
    ...pepsi.variantes,
    { idVariante: 9065, nombre: "Sin Azúcar / Light 1.5 Litros", precio: 10500, stock: 30, estado: 1, imagen: "" }
  ]
};
const pepsiLightExpandedSizes = buildDrinkSizeOptions({
  baseProduct: pepsiWithLight15,
  selectedFlavorVariant: pepsiLightVar,
  productosList: [pepsiWithLight15]
});
assert.equal(pepsiLightExpandedSizes.length, 2, "Si admin agrega 1.5L a Pepsi Light, se muestra dinámicamente sin bloqueo only400ml");
assert.deepEqual(pepsiLightExpandedSizes.map((s) => s.id), ["400ml", "1.5L"]);
assert.equal(
  canChangeCartDrinkSize({ id: 11, idProducto: 11, idVariante: 65, esVarianteBase: false, nombre: "Pepsi Light / Black (400 ml)" }, [pepsiWithLight15]),
  true
);
assert.equal(
  buildExclusiveDrinkSizeNotice({
    baseProduct: pepsiWithLight15,
    selectedFlavorVariant: pepsiLightVar,
    formulaVariants: pepsiFormulaList,
    displayedSizes: pepsiLightExpandedSizes,
    productosList: [pepsiWithLight15]
  }),
  null
);

// 5f. Bebida nueva creada por admin con variante y tamaño: el aviso funciona dinámicamente sin depender de Pepsi
const customTea = {
  id: 501,
  idProducto: 501,
  nombre: "Té Durazno 500ml",
  precio: 5000,
  stock: 20,
  variantes: [
    { idVariante: 9501, nombre: "Botella 1.5 Litros", precio: 9000, stock: 20, estado: 1 },
    { idVariante: 9502, nombre: "Té Limón 500ml", precio: 5000, stock: 15, estado: 1 }
  ]
};
const teaOrig = { idVariante: "ORIG-501", idProducto: 501, nombre: "Té Durazno", esOriginal: true, esVarianteBase: true };
const teaLemon = { ...customTea.variantes[1], nombre: "Té Limón", esOriginal: false };
const teaNotice = buildExclusiveDrinkSizeNotice({
  baseProduct: customTea,
  selectedFlavorVariant: teaLemon,
  formulaVariants: [teaOrig, teaLemon],
  productosList: [customTea]
});
assert.ok(teaNotice, "Bebida custom con variante de 1 tamaño y base con 1.5L debe mostrar aviso real");
assert.equal(teaNotice.title, "Presentación exclusiva de 500 ml");
assert.equal(teaNotice.sizesLeadPhrase, "El tamaño 1.5 L corresponde");
assert.equal(teaNotice.referenceVariantName, "Té Durazno");

// Bebida custom con variante pero SIN tamaños en ninguna versión: NO muestra aviso
const customNoSizes = { ...customTea, variantes: [customTea.variantes[1]] };
assert.equal(
  buildExclusiveDrinkSizeNotice({
    baseProduct: customNoSizes,
    selectedFlavorVariant: teaLemon,
    formulaVariants: [teaOrig, teaLemon],
    productosList: [customNoSizes]
  }),
  null,
  "Bebida con variante pero sin tamaños adicionales jamás muestra el aviso"
);
console.log("  ✅ [PASS] Aviso exclusivo opera 100% por condiciones reales (Pepsi, desactivaciones y bebidas nuevas, cero fallbacks)");

// 6. Agua Cristal (#10): SIN tamaño agregado en BD -> NO debe mostrar 1.5L ni selector de tamaños
const agua = byId(10);
const aguaSizes = buildDrinkSizeOptions({
  baseProduct: agua,
  selectedFlavorVariant: null,
  productosList: LIVE_DRINKS_CATALOG
});
assert.equal(aguaSizes.length, 1, "Agua Cristal sin tamaño agregado solo expone su presentación base (600ml)");
assert.equal(aguaSizes[0].id, "600ml");
assert.equal(aguaSizes[0].price, 3000);
assert.equal(aguaSizes[0].esVarianteBase, true);
assert.equal(aguaSizes[0].idVariante, 19);
assert.equal(canChangeCartDrinkSize(agua, LIVE_DRINKS_CATALOG), false, "Agua sin tamaños no ofrece selector de tamaño en carrito");
assert.equal(
  canChangeCartDrinkSize({ id: 10, idProducto: 10, nombre: "Agua Cristal sin Gas 600ml", precio: 3000 }, []),
  false,
  "Incluso sin catálogo en memoria, Agua Cristal jamás fabrica un tamaño 1.5L de respaldo"
);
assert.equal(
  buildExclusiveDrinkSizeNotice({ baseProduct: agua, formulaVariants: [], productosList: LIVE_DRINKS_CATALOG }),
  null
);

// 6b. Si en el futuro el admin SÍ agrega una variante de tamaño a Agua Cristal, aparece dinámicamente
const aguaConTamanoAdmin = {
  ...agua,
  variantes: [{ idVariante: 99001, nombre: "Botella 1.5 Litros", precio: 5500, stock: 30, estado: 1, imagen: "" }]
};
const aguaAdminSizes = buildDrinkSizeOptions({
  baseProduct: aguaConTamanoAdmin,
  selectedFlavorVariant: null,
  productosList: [aguaConTamanoAdmin]
});
assert.equal(aguaAdminSizes.length, 2, "Si admin agrega explícitamente 1.5L a Agua, aparece dinámicamente");
assert.equal(aguaAdminSizes[1].id, "1.5L");
assert.equal(aguaAdminSizes[1].idVariante, 99001);
assert.equal(canChangeCartDrinkSize(aguaConTamanoAdmin, [aguaConTamanoAdmin]), true);
const aguaUpdated15 = buildUpdatedDrinkCartItem(aguaConTamanoAdmin, aguaConTamanoAdmin, "1.5L", [aguaConTamanoAdmin]);
assert.equal(aguaUpdated15.idVariante, 99001);
assert.equal(aguaUpdated15.precio, 5500);
assert.equal(detectCartDrinkSizeId(aguaUpdated15), "1.5L");
console.log("  ✅ [PASS] Agua Cristal sin tamaños agregados NO muestra selector ni 1.5L; si admin agrega un tamaño sí lo muestra dinámicamente");

// 7. Quatro Toronja (#14) 1.5L (#76) y 2.5L (#77) JAMÁS se marcan como Sin Azúcar / Diet
const quatro = byId(14);
assert.equal(detectDrinkProfile({ ...quatro, idVariante: 76 }).isDiet, false);
assert.equal(detectDrinkProfile({ ...quatro, idVariante: 77 }).isDiet, false);
console.log("  ✅ [PASS] Quatro Toronja 1.5L (#76) y 2.5L (#77) jamás se clasifican como Sin Azúcar");

// 8. Respeto a variantes desactivadas por admin en BD (ej. desactivar 2.5L en Sprite)
const spriteNo25 = {
  ...byId(13),
  variantes: [
    { ...byId(13).variantes[0], estado: 1 },
    { ...byId(13).variantes[1], estado: 0 }
  ]
};
const spriteSizes = buildDrinkSizeOptions({
  baseProduct: spriteNo25,
  selectedFlavorVariant: null,
  productosList: [spriteNo25]
});
assert.equal(spriteSizes.length, 2, "Si admin desactiva 2.5L en BD, solo aparecen 400ml y 1.5L");
assert.deepEqual(spriteSizes.map((s) => s.id), ["400ml", "1.5L"]);
console.log("  ✅ [PASS] Tamaños respetan dinámicamente variantes activas/inactivas en BD");

// 9. CartDrawer inline: cambiar Colombiana 400ml en carrito jamás toma Uva (#68)
const colCartItem = {
  id: 12,
  idProducto: 12,
  idVariante: null,
  esVarianteBase: true,
  nombre: "Gaseosa Colombiana Postobón (400 ml)",
  precio: 8500,
  cantidad: 1
};
const cartColOpts = getCartDrinkSizeOptions(colCartItem, LIVE_DRINKS_CATALOG);
assert.equal(cartColOpts.length, 3);
assert.equal(cartColOpts[0].esVarianteBase, true);
assert.equal(cartColOpts[0].imagen, colombiana.imagen);
const colToNaranja25 = buildUpdatedDrinkCartItem(colCartItem, byId(39), "2.5L", LIVE_DRINKS_CATALOG);
assert.equal(colToNaranja25.id, 39);
assert.equal(colToNaranja25.idProducto, 39);
assert.equal(colToNaranja25.idVariante, 87);
assert.equal(colToNaranja25.precio, 13500);
console.log("  ✅ [PASS] CartDrawer inline sincroniza sabores, tamaños, imágenes e IDs exactos");

console.log("══════════════════════════════════════════════════════════════");
console.log("🏆 TODAS LAS PRUEBAS DE TAMAÑOS Y VARIANTES DE BEBIDAS OK");
console.log("══════════════════════════════════════════════════════════════");

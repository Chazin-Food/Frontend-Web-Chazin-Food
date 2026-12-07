import { isVariantActive, isDummyOrBaseVariant } from "./productVariantUtils.js";

/**
 * Única fuente de verdad para tamaños, sabores/fórmulas, imágenes, stock y mapeo real
 * contra catálogo/BD de bebidas (usado por FastFoodProductModal, CartDrawer y CartContext).
 *
 * Reglas invariantes:
 * 1. Una variante de sabor/fórmula (ej. "Sabor Uva 400ml", "Sin Azúcar / Light 400ml",
 *    "Con Azúcar 400ml") JAMÁS coincide con una ranura de tamaño puro ("400ml", "1.5L", "2.5L").
 * 2. Al elegir otro sabor con producto hermano en el catálogo (ej. Manzana #9 desde Colombiana #12,
 *    o Coca-Cola Sin Azúcar #16 desde Coca-Cola #8), los tamaños, precios, imágenes, descripción,
 *    stock, idProducto e idVariante se resuelven desde ese producto real.
 * 3. Las presentaciones base (400ml / 600ml del producto padre) viajan con `esVarianteBase: true`
 *    e `idVariante: prod.idVarianteBase || null` para que Wompi, VentaService y CartContext
 *    nunca confundan un idProducto (ej. 10) con una variante de otro producto (ej. variante #10).
 * 4. Las variantes de fórmula exclusivas sin producto hermano (ej. Pepsi Light #65) exponen
 *    únicamente su tamaño real disponible (400ml) con su idVariante, stock e imagen exactos.
 */

export const OFFICIAL_DRINK_IMAGES = {
  coca_cola: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135864/hynoiytmhuddsnatwcxz.png",
  coca_cola_light: "/images/drinks/coca_cola_light_400ml.png",
  manzana: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135903/lhmojjdrn1bzp3dsz47f.png",
  pepsi: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135953/upv7fsv9osr2f7ap6cbn.png",
  colombiana: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png",
  sprite: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136141/cpxa3npdfd0lyxjizicy.png",
  quatro: "/images/drinks/quatro_400ml.png",
  agua: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789342838/pj5qlfpmxeddkkmjauyw.png",
  uva: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790137310/fxidthj8xu1nuvp0khfo.png",
  naranja: "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png"
};

export const VARIANT_IDS_1_5L = new Set([59, 61, 63, 66, 74, 76, 79, 81, 86]);
export const VARIANT_IDS_2_5L = new Set([60, 62, 64, 67, 75, 77, 80, 82, 87]);
export const DIET_VARIANT_IDS = new Set([20, 22, 58, 65, 79, 80]);

export const STANDARD_DRINK_SIZES = [
  {
    id: "400ml",
    sizeKey: "400",
    shortLabel: "400 ml",
    label: "400 ml",
    title: "Botella 400 ml",
    tag: "Personal",
    porciones: "1 porción (400ml)",
    servings: "1 vaso",
    subtext: "Personal • 400 ml bien fría",
    iconSize: 14,
    highlightBadge: null,
    sortMl: 400,
    defaultPostobonPrice: 4000,
    defaultPremiumPrice: 4500
  },
  {
    id: "1.5L",
    sizeKey: "1.5",
    shortLabel: "1.5 L",
    label: "1.5 Litros",
    title: "Botella 1.5 Litros",
    tag: "Familiar",
    porciones: "4 a 5 vasos (1.5L)",
    servings: "4–5 vasos",
    subtext: "Familiar • 1.5 L para compartir",
    iconSize: 17,
    highlightBadge: "Popular",
    sortMl: 1500,
    defaultPostobonPrice: 8500,
    defaultPremiumPrice: 9500
  },
  {
    id: "2.5L",
    sizeKey: "2.5",
    shortLabel: "2.5 L",
    label: "2.5 Litros",
    title: "Mega Botella 2.5 Litros",
    tag: "Mega Familiar",
    porciones: "7 a 8 vasos (2.5L)",
    servings: "7–8 vasos",
    subtext: "Mega familiar • 2.5 L máximo ahorro",
    iconSize: 20,
    highlightBadge: "Mejor ahorro",
    sortMl: 2500,
    defaultPostobonPrice: 12000,
    defaultPremiumPrice: 13500
  }
];

const WATER_600ML_SPEC = {
  id: "600ml",
  sizeKey: "600",
  shortLabel: "600 ml",
  label: "600 ml",
  title: "Botella 600 ml",
  tag: "Personal",
  porciones: "1 botella (600ml)",
  servings: "1 botella",
  subtext: "Personal • 600 ml bien fría",
  iconSize: 14,
  highlightBadge: null,
  sortMl: 600,
  defaultPostobonPrice: 3000,
  defaultPremiumPrice: 3000
};

/**
 * Mapeo verificado contra la BD real de producción (usado como respaldo si el catálogo
 * completo aún no está en memoria y para vincular variantes de sabor con su producto hermano).
 */
export const KNOWN_DRINK_DB_MAP = {
  coca_reg: {
    idProducto: 8,
    baseSizeId: "400ml",
    basePrice: 4500,
    sizeVariantIds: { "1.5L": 61, "2.5L": 62 },
    sizePrices: { "400ml": 4500, "1.5L": 9500, "2.5L": 13500 }
  },
  coca_diet: {
    idProducto: 16,
    baseSizeId: "400ml",
    basePrice: 4500,
    sizeVariantIds: { "1.5L": 79, "2.5L": 80 },
    sizePrices: { "400ml": 4500, "1.5L": 9500, "2.5L": 13500 }
  },
  manzana_reg: {
    idProducto: 9,
    baseSizeId: "400ml",
    basePrice: 8500,
    sizeVariantIds: { "1.5L": 59, "2.5L": 60 },
    sizePrices: { "400ml": 8500, "1.5L": 10500, "2.5L": 13500 }
  },
  colombiana_reg: {
    idProducto: 12,
    baseSizeId: "400ml",
    basePrice: 8500,
    sizeVariantIds: { "1.5L": 66, "2.5L": 67 },
    sizePrices: { "400ml": 8500, "1.5L": 10500, "2.5L": 13500 }
  },
  uva_reg: {
    idProducto: 38,
    baseSizeId: "400ml",
    basePrice: 8500,
    sizeVariantIds: { "1.5L": 81, "2.5L": 82 },
    sizePrices: { "400ml": 8500, "1.5L": 10500, "2.5L": 13500 }
  },
  naranja_reg: {
    idProducto: 39,
    baseSizeId: "400ml",
    basePrice: 8500,
    sizeVariantIds: { "1.5L": 86, "2.5L": 87 },
    sizePrices: { "400ml": 8500, "1.5L": 10500, "2.5L": 13500 }
  },
  pepsi_reg: {
    idProducto: 11,
    baseSizeId: "400ml",
    basePrice: 8500,
    sizeVariantIds: { "1.5L": 63, "2.5L": 64 },
    sizePrices: { "400ml": 8500, "1.5L": 10500, "2.5L": 13500 }
  },
  pepsi_diet: {
    idProducto: 11,
    baseSizeId: "400ml",
    basePrice: 8500,
    standaloneVariantId: 65,
    sizeVariantIds: {},
    sizePrices: { "400ml": 8500 }
  },
  sprite_reg: {
    idProducto: 13,
    baseSizeId: "400ml",
    basePrice: 8500,
    sizeVariantIds: { "1.5L": 74, "2.5L": 75 },
    sizePrices: { "400ml": 8500, "1.5L": 10500, "2.5L": 13500 }
  },
  quatro_reg: {
    idProducto: 14,
    baseSizeId: "400ml",
    basePrice: 8500,
    sizeVariantIds: { "1.5L": 76, "2.5L": 77 },
    sizePrices: { "400ml": 8500, "1.5L": 10500, "2.5L": 13500 }
  },
  agua_reg: {
    idProducto: 10,
    baseSizeId: "600ml",
    basePrice: 3000,
    sizeVariantIds: {},
    sizePrices: { "600ml": 3000 }
  }
};

function cleanImageUrl(url) {
  return typeof url === "string" && url.trim() ? url.trim() : "";
}

function detectRawFlavorToken(text = "") {
  const s = String(text || "").toLowerCase();
  if (!s) return null;
  if (s.includes("agua") || s.includes("cristal")) return "agua";
  if (s.includes("uva")) return "uva";
  if (s.includes("naranja")) return "naranja";
  if (s.includes("colombiana")) return "colombiana";
  if (s.includes("manzana")) return "manzana";
  if (s.includes("sprite")) return "sprite";
  if (s.includes("quatro") || s.includes("cuatro") || s.includes("toronja")) return "quatro";
  if (s.includes("pepsi")) return "pepsi";
  if (s.includes("coca")) return "coca";
  return null;
}

function detectDietFlagFromText(text = "") {
  const s = String(text || "").toLowerCase();
  if (!s) return null;
  if (s.includes("con az") || s.includes("original") || s.includes("regular")) return false;
  if (
    s.includes("sin az") ||
    s.includes("light") ||
    s.includes("zero") ||
    s.includes("cero") ||
    s.includes("black")
  ) {
    return true;
  }
  return null;
}

/**
 * Determina si una variante de bebida representa EXCLUSIVAMENTE un tamaño/presentación
 * del mismo sabor/fórmula (ej. "Botella 1.5 Litros", "Mega Botella 2.5 Litros")
 * y NO un cambio de sabor o fórmula (ej. "Sabor Uva 400ml", "Sin Azúcar / Light 400ml").
 */
export function isPureDrinkSizeVariant(variant, parentProduct = null) {
  if (!variant || typeof variant !== "object") return false;
  const rawName = String(variant.nombre || "").trim();
  if (!rawName) return false;
  if (parentProduct && isDummyOrBaseVariant(rawName, parentProduct.nombre)) return false;

  const vn = rawName.toLowerCase();
  const varId = Number(variant.idVariante || variant.id || 0);

  if (VARIANT_IDS_1_5L.has(varId) || VARIANT_IDS_2_5L.has(varId)) {
    return true;
  }

  // Si explícitamente menciona un sabor/fórmula (ej. "Sabor Uva 400ml", "Sin Azúcar / Light 400ml", "Con Azúcar 400ml")
  if (/\bsabor\b/i.test(vn)) return false;

  const varDiet = detectDietFlagFromText(vn);
  const parentDiet = detectDietFlagFromText(parentProduct?.nombre || "") === true;
  if (varDiet !== null && varDiet !== parentDiet) {
    return false;
  }
  if (vn.includes("con az") || vn.includes("sin az") || vn.includes("light") || vn.includes("zero") || vn.includes("black")) {
    // Una variante que declara fórmula dietética/azúcar solo sería tamaño puro si además es 1.5L / 2.5L del mismo diet
    const hasLargeSize = /\b(1[.,]5|2[.,]5|3[.,]0|mega|litro)/i.test(vn);
    if (!hasLargeSize || varDiet !== parentDiet) return false;
  }

  const varFlavor = detectRawFlavorToken(vn);
  const parentFlavor = detectRawFlavorToken(parentProduct?.nombre || "");
  if (varFlavor && parentFlavor && varFlavor !== parentFlavor) {
    return false;
  }
  if (varFlavor && !parentFlavor && !/\b(1[.,]5|2[.,]5|mega|litro)/i.test(vn)) {
    return false;
  }

  return (
    vn.includes("1.5") ||
    vn.includes("1,5") ||
    vn.includes("2.5") ||
    vn.includes("2,5") ||
    vn.includes("mega") ||
    vn.includes("litro") ||
    vn.includes("botella 1.") ||
    vn.includes("botella 2.") ||
    vn.includes("botella 3.") ||
    /\b\d+(?:[.,]\d+)?\s*(?:l|lt|lts|litros?)\b/i.test(vn) ||
    (/\b(?:botella|lata|personal|familiar|grande|mediana|pequeñ)\b/i.test(vn) &&
      /\b\d+\s*ml\b/i.test(vn) &&
      !varFlavor)
  );
}

/**
 * Parsea la especificación de tamaño (id, etiquetas, porciones, orden en ml)
 * desde un nombre de producto o variante de bebida.
 */
export function parseDrinkSizeSpec(text = "", fallbackSizeId = "400ml") {
  const s = String(text || "").toLowerCase();

  if (s.includes("2.5") || s.includes("2,5") || s.includes("mega")) {
    return { ...STANDARD_DRINK_SIZES[2] };
  }
  if (s.includes("1.5") || s.includes("1,5")) {
    return { ...STANDARD_DRINK_SIZES[1] };
  }
  if (/\b600\s*ml\b/i.test(s)) {
    return { ...WATER_600ML_SPEC };
  }
  if (/\b500\s*ml\b/i.test(s)) {
    return {
      id: "500ml",
      sizeKey: "500",
      shortLabel: "500 ml",
      label: "500 ml",
      title: "Botella 500 ml",
      tag: "Personal",
      porciones: "1 botella (500ml)",
      servings: "1 botella",
      subtext: "Personal • 500 ml bien fría",
      iconSize: 14,
      highlightBadge: null,
      sortMl: 500,
      defaultPostobonPrice: 3500,
      defaultPremiumPrice: 4000
    };
  }
  if (/\b400\s*ml\b/i.test(s)) {
    return { ...STANDARD_DRINK_SIZES[0] };
  }

  // Tamaños personalizados creados en BD (ej. "3 Litros", "2 Litros", "330 ml", "1 Litro")
  const literMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:l\b|lt\b|lts\b|litros?\b)/i);
  if (literMatch) {
    const num = Number(literMatch[1].replace(",", "."));
    if (Number.isFinite(num) && num > 0) {
      const cleanNum = Number.isInteger(num) ? String(num) : String(num);
      const isPlural = num !== 1;
      const sortMl = Math.round(num * 1000);
      const estServings = Math.max(2, Math.round(num * 3));
      return {
        id: `${cleanNum}L`,
        sizeKey: cleanNum,
        shortLabel: `${cleanNum} L`,
        label: `${cleanNum} ${isPlural ? "Litros" : "Litro"}`,
        title: `Botella ${cleanNum} ${isPlural ? "Litros" : "Litro"}`,
        tag: num >= 2.5 ? "Mega Familiar" : "Familiar",
        porciones: `${estServings} vasos (${cleanNum}L)`,
        servings: `${estServings} vasos`,
        subtext: `${num >= 2.5 ? "Mega familiar" : "Familiar"} • ${cleanNum} L para compartir`,
        iconSize: num >= 2.5 ? 20 : 17,
        highlightBadge: num >= 2.5 ? "Mejor ahorro" : "Popular",
        sortMl,
        defaultPostobonPrice: Math.round(4500 * num),
        defaultPremiumPrice: Math.round(5000 * num)
      };
    }
  }

  const mlMatch = s.match(/(\d{2,4})\s*ml\b/i);
  if (mlMatch) {
    const ml = Number(mlMatch[1]);
    if (Number.isFinite(ml) && ml > 0) {
      return {
        id: `${ml}ml`,
        sizeKey: String(ml),
        shortLabel: `${ml} ml`,
        label: `${ml} ml`,
        title: `Botella ${ml} ml`,
        tag: "Personal",
        porciones: `1 porción (${ml}ml)`,
        servings: "1 porción",
        subtext: `Personal • ${ml} ml bien fría`,
        iconSize: 14,
        highlightBadge: null,
        sortMl: ml,
        defaultPostobonPrice: 4000,
        defaultPremiumPrice: 4500
      };
    }
  }

  if (fallbackSizeId === "600ml") return { ...WATER_600ML_SPEC };
  if (fallbackSizeId === "1.5L") return { ...STANDARD_DRINK_SIZES[1] };
  if (fallbackSizeId === "2.5L") return { ...STANDARD_DRINK_SIZES[2] };
  if (fallbackSizeId && fallbackSizeId !== text && fallbackSizeId !== "400ml") {
    return parseDrinkSizeSpec(fallbackSizeId, "400ml");
  }
  return { ...STANDARD_DRINK_SIZES[0] };
}

/**
 * Detecta el perfil canónico de sabor/fórmula de una bebida o ítem del carrito,
 * priorizando una variante de sabor/fórmula explícita cuando se está seleccionando en el modal.
 */
export function detectDrinkProfile(productOrItem, activeVariant = null) {
  const prodId = Number(productOrItem?.idProducto || productOrItem?.id || 0);
  const itemVarId = Number(productOrItem?.idVariante || 0);
  const prodName = String(productOrItem?.nombre || "").trim();
  const itemExtraText = `${productOrItem?.varianteNombre || ""} ${productOrItem?.sabor || ""}`.trim();

  const useExplicitVariant = Boolean(
    activeVariant &&
      !activeVariant.esOriginal &&
      !activeVariant.esVarianteBase &&
      !isPureDrinkSizeVariant(activeVariant, productOrItem)
  );
  const explicitVarName = useExplicitVariant ? String(activeVariant?.nombre || "").trim() : "";
  const explicitVarId = useExplicitVariant ? Number(activeVariant?.idVariante || activeVariant?.id || 0) : 0;

  // 1. Sabor: priorizar la variante explícita de sabor, luego texto del ítem, luego IDs de producto/variante
  let flavor =
    detectRawFlavorToken(explicitVarName) ||
    detectRawFlavorToken(`${prodName} ${itemExtraText}`);

  if (!flavor) {
    if (prodId === 10) flavor = "agua";
    else if (prodId === 38 || [81, 82].includes(itemVarId)) flavor = "uva";
    else if (prodId === 39 || [86, 87].includes(itemVarId)) flavor = "naranja";
    else if (prodId === 12 || [66, 67].includes(itemVarId)) flavor = "colombiana";
    else if (prodId === 9 || [59, 60].includes(itemVarId)) flavor = "manzana";
    else if (prodId === 13 || [74, 75].includes(itemVarId)) flavor = "sprite";
    else if (prodId === 14 || [76, 77].includes(itemVarId)) flavor = "quatro";
    else if (prodId === 16 || prodId === 8 || [58, 61, 62, 78, 79, 80].includes(itemVarId)) flavor = "coca";
    else if (prodId === 11 || [63, 64, 65].includes(itemVarId)) flavor = "pepsi";
    else flavor = "other";
  }

  // 2. Diet / Sin Azúcar: priorizar la variante explícita si declara fórmula
  let isDiet = false;
  if (useExplicitVariant) {
    const varDiet = detectDietFlagFromText(explicitVarName);
    if (varDiet !== null) {
      isDiet = varDiet;
    } else if (explicitVarId === 78) {
      isDiet = false;
    } else if (DIET_VARIANT_IDS.has(explicitVarId)) {
      isDiet = true;
    } else if (flavor === detectRawFlavorToken(prodName)) {
      isDiet = detectDietFlagFromText(prodName) === true || prodId === 16;
    }
  } else {
    const itemDiet = detectDietFlagFromText(`${prodName} ${itemExtraText}`);
    if (itemDiet !== null) {
      isDiet = itemDiet;
    } else if (itemVarId === 78) {
      isDiet = false;
    } else if (prodId === 16 || DIET_VARIANT_IDS.has(itemVarId)) {
      isDiet = true;
    }
  }

  const isWater = flavor === "agua";
  const isPostobon =
    flavor === "manzana" ||
    flavor === "colombiana" ||
    flavor === "uva" ||
    flavor === "naranja" ||
    `${prodName} ${explicitVarName}`.toLowerCase().includes("postob");

  const profileKey = `${flavor}_${isDiet ? "diet" : "reg"}`;
  const knownDb = KNOWN_DRINK_DB_MAP[profileKey] || null;
  const canonicalProductId = knownDb?.idProducto || prodId || null;

  let baseTitle = "";
  let flavorBadge = "Bien fría";
  let drinkGroup = "clasicas";
  let defaultDescription = "";

  if (flavor === "coca") {
    baseTitle = isDiet ? "Coca-Cola Sin Azúcar / Light" : "Coca-Cola Original";
    flavorBadge = isDiet ? "0% Azúcar" : "Sabor Original";
    drinkGroup = isDiet ? "sin_azucar_agua" : "clasicas";
    defaultDescription = isDiet
      ? "Gaseosa Coca-Cola Sin Azúcar / Light bien fría, todo el sabor original con 0% azúcar ni calorías."
      : "Gaseosa Coca-Cola original bien fría en botella PET sellada.";
  } else if (flavor === "pepsi") {
    baseTitle = isDiet ? "Pepsi Light / Black" : "Pepsi Regular";
    flavorBadge = isDiet ? "0% Azúcar" : "Sabor Cola";
    drinkGroup = isDiet ? "sin_azucar_agua" : "clasicas";
    defaultDescription = isDiet
      ? "Gaseosa Pepsi Light / Black bien fría, todo el sabor cola con 0% azúcar."
      : "Gaseosa Pepsi bien fría, con su inconfundible sabor burbujeante.";
  } else if (flavor === "manzana") {
    baseTitle = "Gaseosa Manzana Postobón";
    flavorBadge = "Rosada";
    drinkGroup = "frutales";
    defaultDescription = "Gaseosa Manzana Postobón tradicional bien fría, refrescante y frutal.";
  } else if (flavor === "colombiana") {
    baseTitle = "Gaseosa Colombiana Postobón";
    flavorBadge = "La Nuestra";
    drinkGroup = "frutales";
    defaultDescription = "La bebida de nuestra tierra: Gaseosa Colombiana Postobón tradicional refrescante.";
  } else if (flavor === "uva") {
    baseTitle = "Gaseosa Uva Postobón";
    flavorBadge = "Uva Dulce";
    drinkGroup = "frutales";
    defaultDescription = "Refrescante Gaseosa Uva Postobón bien fría, sabor dulce tradicional.";
  } else if (flavor === "naranja") {
    baseTitle = "Gaseosa Naranja Postobón";
    flavorBadge = "Cítrica";
    drinkGroup = "frutales";
    defaultDescription = "Refrescante Gaseosa Naranja Postobón bien fría, sabor cítrico tradicional.";
  } else if (flavor === "sprite") {
    baseTitle = "Gaseosa Sprite";
    flavorBadge = "Lima-Limón";
    drinkGroup = "clasicas";
    defaultDescription = "Gaseosa Sprite lima-limón bien fría, refrescante sabor cítrico y gasificación intensa.";
  } else if (flavor === "quatro") {
    baseTitle = "Gaseosa Quatro Toronja";
    flavorBadge = "Toronja";
    drinkGroup = "frutales";
    defaultDescription = "Gaseosa Quatro sabor toronja cítrica bien fría, ideal para acompañar tu pedido.";
  } else if (flavor === "agua") {
    baseTitle = "Agua Cristal sin Gas";
    flavorBadge = "100% Pura";
    drinkGroup = "sin_azucar_agua";
    defaultDescription = "Agua pura sin gas, refrescante y sellada.";
  } else {
    const sourceName = explicitVarName || prodName || "Bebida";
    baseTitle =
      sourceName
        .replace(/\s*\((?:400|500|600)\s*ml|1[.,]5\s*(?:l|litros?)|2[.,]5\s*(?:l|litros?)|personal|familiar|mega[^)]*\)\s*/gi, "")
        .replace(/\s*(?:400|500|600)\s*ml\s*$/gi, "")
        .replace(/\s*(?:1[.,]5|2[.,]5)\s*(?:l|litros?)\s*$/gi, "")
        .trim() || "Bebida";
    defaultDescription = productOrItem?.descripcion || "";
  }

  return {
    flavor,
    isDiet,
    isWater,
    isPostobon,
    profileKey,
    canonicalProductId,
    knownDb,
    baseTitle,
    flavorBadge,
    drinkGroup,
    defaultDescription
  };
}

/**
 * Imagen de botella garantizada para una combinación (tamaño + perfil de sabor/fórmula).
 */
export function getDrinkBottleImageForProfile(sizeId, profile, fallbackImg = "") {
  const flavor = profile?.flavor || "other";
  const isDiet = Boolean(profile?.isDiet);
  const normalizedSize =
    sizeId === "1.5L" || sizeId === "2.5L"
      ? sizeId
      : "base";

  if (normalizedSize === "base") {
    if (flavor === "uva") return "/images/drinks/uva_postobon-removebg-preview.png";
    if (flavor === "naranja") return OFFICIAL_DRINK_IMAGES.naranja;
    if (flavor === "colombiana") return OFFICIAL_DRINK_IMAGES.colombiana;
    if (flavor === "manzana") return "/images/drinks/manzana_400ml-removebg-preview.png";
    if (flavor === "coca") {
      return isDiet ? OFFICIAL_DRINK_IMAGES.coca_cola_light : OFFICIAL_DRINK_IMAGES.coca_cola;
    }
    if (flavor === "pepsi") {
      return isDiet
        ? "/images/drinks/pepsi_light-removebg-preview.png"
        : "/images/drinks/pepsi_400ml-removebg-preview.png";
    }
    if (flavor === "sprite") return "/images/drinks/sprite-removebg-preview.png";
    if (flavor === "quatro") return OFFICIAL_DRINK_IMAGES.quatro;
    if (flavor === "agua") return OFFICIAL_DRINK_IMAGES.agua;
    return cleanImageUrl(fallbackImg) || OFFICIAL_DRINK_IMAGES.coca_cola;
  }

  if (normalizedSize === "1.5L") {
    if (flavor === "uva") return "/images/drinks/bebida-uva-1500ml_00-600x600-removebg-preview.png";
    if (flavor === "naranja") return "/images/drinks/naranga_1.5-removebg-preview.png";
    if (flavor === "colombiana") return "/images/drinks/colombiana_1.5_L-removebg-preview.png";
    if (flavor === "manzana") return "/images/drinks/manzana_1.5_L-removebg-preview.png";
    if (flavor === "coca") {
      return isDiet
        ? "/images/drinks/coca_cola_zero_1.5L.jpg"
        : "/images/drinks/coca_cola_1.5-LITROS-removebg-preview.png";
    }
    if (flavor === "pepsi") return "/images/drinks/pepsi_1.5-removebg-preview.png";
    if (flavor === "sprite") return "/images/drinks/komx_mx_sprite_15.webp";
    if (flavor === "quatro") return "/images/drinks/gaseosa-quatro-15-lt-removebg-preview.png";
    if (flavor === "agua") return OFFICIAL_DRINK_IMAGES.agua;
    return cleanImageUrl(fallbackImg) || OFFICIAL_DRINK_IMAGES.coca_cola;
  }

  if (normalizedSize === "2.5L") {
    if (flavor === "uva") return "/images/drinks/Uva_mega-removebg-preview.png";
    if (flavor === "naranja") return "/images/drinks/postob_n_naranja_2.5l_1_-removebg-preview.png";
    if (flavor === "colombiana") return "/images/drinks/colombiana_pet_2.5l-removebg-preview.png";
    if (flavor === "manzana") {
      return "/images/drinks/Manzana-Super-Gigante-25-Litros-223182_a-removebg-preview.png";
    }
    if (flavor === "coca") {
      return isDiet
        ? "/images/drinks/coca_cola_zero_2.5L.jpg"
        : "/images/drinks/mega_coca_cola-removebg-preview.png";
    }
    if (flavor === "pepsi") return "/images/drinks/mega_pepsi-removebg-preview.png";
    if (flavor === "sprite") return "/images/drinks/spr-limalimo-nor-pet-2.5l-removebg-preview.png";
    if (flavor === "quatro") return "/images/drinks/quatro_mega-removebg-preview.png";
    if (flavor === "agua") return OFFICIAL_DRINK_IMAGES.agua;
    return cleanImageUrl(fallbackImg) || OFFICIAL_DRINK_IMAGES.coca_cola;
  }

  return cleanImageUrl(fallbackImg) || OFFICIAL_DRINK_IMAGES.coca_cola;
}

/**
 * Clave canónica de fórmula/sabor para agrupar variantes que representan
 * la misma fórmula en distintos tamaños (ej. "Sin Azúcar / Light 400ml" y "Sin Azúcar / Light 1.5 Litros").
 */
export function normalizeDrinkFormulaKey(baseProduct, variant = null) {
  const prof = detectDrinkProfile(baseProduct, variant);
  if (prof.flavor && prof.flavor !== "other") {
    return `${prof.flavor}_${prof.isDiet ? "diet" : "reg"}`;
  }
  const raw = String(variant?.nombre || baseProduct?.nombre || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(?:mega\s+)?(?:botella|lata|jarra|vaso|personal|familiar|grande|mediana|pequena|pequeno)\b/gi, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:ml|l|lt|lts|litros?)\b/gi, " ")
    .replace(/[()\-_/.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return raw || `var_${variant?.idVariante || variant?.id || "base"}`;
}

/**
 * Resuelve el producto real del catálogo al que corresponde la combinación
 * (producto actual + variante de sabor/fórmula seleccionada).
 *
 * Ejemplo: si estás en Colombiana (#12) y eliges "Gaseosa Manzana Postobón",
 * devuelve el producto real #9 (Manzana) de `productosList` para usar SUS propios
 * tamaños, SUS imágenes (400ml/1.5L/2.5L), SU precio, SU stock y SU descripción.
 */
export function resolveActiveDrinkContext(baseProduct, selectedFlavorVariant = null, productosList = []) {
  const baseProdId = Number(baseProduct?.id || baseProduct?.idProducto || 0);
  const profile = detectDrinkProfile(baseProduct, selectedFlavorVariant);
  const catalog = Array.isArray(productosList) ? productosList : [];

  const isSelectingDifferentFormula = Boolean(
    selectedFlavorVariant &&
      !selectedFlavorVariant.esOriginal &&
      !selectedFlavorVariant.esVarianteBase &&
      !isPureDrinkSizeVariant(selectedFlavorVariant, baseProduct)
  );

  // Caso A/B: la fórmula/sabor seleccionada apunta a un producto hermano real distinto en catálogo
  if (isSelectingDifferentFormula) {
    const targetPid = Number(
      profile.canonicalProductId ||
        selectedFlavorVariant?.idProducto ||
        0
    );

    // Buscar dinámicamente un producto hermano distinto en catálogo (por ID o por perfil real cuando el sabor es conocido)
    const siblingById =
      targetPid && targetPid !== baseProdId
        ? catalog.find((p) => Number(p?.id || p?.idProducto) === targetPid) || null
        : null;
    const siblingByProfile =
      !siblingById && profile.flavor && profile.flavor !== "other"
        ? catalog.find((p) => {
            const pId = Number(p?.id || p?.idProducto || 0);
            if (!pId || pId === baseProdId) return false;
            const candProf = detectDrinkProfile(p);
            return candProf.flavor === profile.flavor && candProf.isDiet === profile.isDiet;
          }) || null
        : null;
    const sibling = siblingById || siblingByProfile;

    if (sibling) {
      return {
        profile,
        activeProduct: sibling,
        targetProductId: Number(sibling?.id || sibling?.idProducto || targetPid),
        isSwitchedSibling: true,
        isStandaloneFormulaVariant: false,
        standaloneVariant: null
      };
    }

    // Respaldo solo si el catálogo aún no está en memoria y existe un producto hermano conocido distinto
    if (catalog.length === 0 && targetPid && targetPid !== baseProdId) {
      return {
        profile,
        activeProduct: null,
        targetProductId: targetPid,
        isSwitchedSibling: true,
        isStandaloneFormulaVariant: false,
        standaloneVariant: null
      };
    }

    // Variante de sabor/fórmula sobre este mismo producto sin producto hermano independiente en catálogo
    return {
      profile,
      activeProduct: baseProduct,
      targetProductId: baseProdId,
      isSwitchedSibling: false,
      isStandaloneFormulaVariant: true,
      standaloneVariant: selectedFlavorVariant
    };
  }

  // Caso C: sabor/fórmula original del producto actual (respetando su versión más fresca en productosList si existe)
  const freshBase =
    catalog.find((p) => Number(p?.id || p?.idProducto) === baseProdId) || baseProduct;

  return {
    profile,
    activeProduct: freshBase,
    targetProductId: baseProdId || profile.canonicalProductId,
    isSwitchedSibling: false,
    isStandaloneFormulaVariant: false,
    standaloneVariant: null
  };
}

/**
 * Construye la lista EXACTA y coherente de tamaños disponibles para la bebida/variante activa.
 * Cada opción devuelta contiene el mapeo definitivo:
 * - id, label, shortLabel, title, tag, porciones, servings, subtext, iconSize, highlightBadge
 * - idProducto, idVariante, esVarianteBase, varianteNombre
 * - price, stock, agotado, imagen, formattedName
 */
export function buildDrinkSizeOptions({
  baseProduct,
  selectedFlavorVariant = null,
  productosList = []
}) {
  if (!baseProduct) return [];

  const ctx = resolveActiveDrinkContext(baseProduct, selectedFlavorVariant, productosList);
  const {
    profile,
    activeProduct,
    targetProductId,
    isSwitchedSibling,
    isStandaloneFormulaVariant,
    standaloneVariant
  } = ctx;

  // 1. Variante de fórmula sin producto hermano (ej. Pepsi Light #65 o variante custom del mismo producto)
  // Recopila dinámicamente todas las variantes activas de esa misma fórmula en el producto base.
  if (isStandaloneFormulaVariant && standaloneVariant) {
    const baseParsedSpec = parseDrinkSizeSpec(
      baseProduct?.nombre,
      profile.knownDb?.baseSizeId || (profile.isWater ? "600ml" : "400ml")
    );
    const defaultSizeFallback = baseParsedSpec.id;
    const targetFormulaKey = normalizeDrinkFormulaKey(baseProduct, standaloneVariant);
    const parentVars = Array.isArray(activeProduct?.variantes)
      ? activeProduct.variantes
      : Array.isArray(baseProduct?.variantes)
        ? baseProduct.variantes
        : [];

    const matchingFormulaVars = [];
    const seenVarIds = new Set();

    const pushCandidate = (v) => {
      if (!v) return;
      const vid = String(v.idVariante || v.id || v.nombre || "");
      if (vid && seenVarIds.has(vid)) return;
      if (vid) seenVarIds.add(vid);
      matchingFormulaVars.push(v);
    };

    pushCandidate(standaloneVariant);
    for (const v of parentVars) {
      if (!isVariantActive(v)) continue;
      if (isDummyOrBaseVariant(v.nombre, baseProduct.nombre)) continue;
      if (isPureDrinkSizeVariant(v, baseProduct)) continue;
      if (normalizeDrinkFormulaKey(baseProduct, v) === targetFormulaKey) {
        pushCandidate(v);
      }
    }

    const optionsById = new Map();
    for (const v of matchingFormulaVars) {
      const spec = parseDrinkSizeSpec(v.rawNombre || v.nombre || baseProduct.nombre, defaultSizeFallback);
      if (optionsById.has(spec.id)) continue;

      const realVarId =
        Number(
          v.idVariante ||
            v.id ||
            (v === standaloneVariant ? profile.knownDb?.standaloneVariantId : 0) ||
            0
        ) || null;
      const price = Number(v.precio || baseProduct.precio || profile.knownDb?.basePrice || 0);
      const rawStock =
        v.stock !== undefined && v.stock !== null
          ? Number(v.stock)
          : Number(activeProduct?.stock ?? baseProduct?.stock ?? 0);
      const agotado = Boolean(v.agotado || rawStock <= 0);
      const img =
        cleanImageUrl(v.customImagen) ||
        cleanImageUrl(v.imagen) ||
        getDrinkBottleImageForProfile(spec.id, profile, baseProduct?.imagen);

      optionsById.set(spec.id, {
        ...spec,
        idProducto: targetProductId,
        idVariante: realVarId,
        idVarianteBase: activeProduct?.idVarianteBase || baseProduct?.idVarianteBase || null,
        esVarianteBase: false,
        varianteNombre: v.nombre || profile.baseTitle,
        price: Math.round(price),
        stock: Math.max(0, rawStock),
        agotado,
        imagen: img,
        baseTitle: profile.baseTitle,
        formattedName: `${profile.baseTitle} (${spec.label})`
      });
    }

    return Array.from(optionsById.values()).sort((a, b) => (a.sortMl || 0) - (b.sortMl || 0));
  }

  // 2. Producto real en catálogo (propio o hermano resuelto por sabor)
  if (activeProduct) {
    const baseSpec = parseDrinkSizeSpec(
      activeProduct.nombre,
      profile.knownDb?.baseSizeId || (profile.isWater ? "600ml" : "400ml")
    );
    const baseStock = Math.max(
      0,
      Number(
        activeProduct.stock !== undefined
          ? activeProduct.stock
          : activeProduct.stockActual !== undefined
            ? activeProduct.stockActual
            : 0
      )
    );
    const basePrice = Math.round(Number(activeProduct.precio || profile.knownDb?.basePrice || 0));
    const baseImg =
      cleanImageUrl(activeProduct.imagen) ||
      getDrinkBottleImageForProfile(baseSpec.id, profile);

    const baseOption = {
      ...baseSpec,
      idProducto: Number(activeProduct.id || activeProduct.idProducto || targetProductId),
      idVariante: activeProduct.idVarianteBase || null,
      idVarianteBase: activeProduct.idVarianteBase || null,
      esVarianteBase: true,
      varianteNombre: null,
      price: basePrice,
      stock: baseStock,
      agotado: Boolean(activeProduct.agotado || baseStock <= 0),
      imagen: baseImg,
      baseTitle: profile.baseTitle,
      formattedName: `${profile.baseTitle} (${baseSpec.label})`
    };

    // Extraer únicamente variantes activas que sean TAMAÑOS PUROS del producto activo
    const rawVars = Array.isArray(activeProduct.variantes) ? activeProduct.variantes : [];
    const pureSizeVars = rawVars.filter(
      (v) => isVariantActive(v) && isPureDrinkSizeVariant(v, activeProduct)
    );

    const optionsById = new Map();
    optionsById.set(baseOption.id, baseOption);

    for (const v of pureSizeVars) {
      const spec = parseDrinkSizeSpec(v.nombre, "1.5L");
      // Evitar sobrescribir la opción base si un dato antiguo duplicara 400ml/600ml
      if (spec.id === baseOption.id) continue;
      if (optionsById.has(spec.id)) continue;

      const vPrice = Math.round(
        Number(v.precio) > 0
          ? Number(v.precio)
          : profile.knownDb?.sizePrices?.[spec.id] ||
              (profile.isPostobon ? spec.defaultPostobonPrice : spec.defaultPremiumPrice)
      );
      const vStock = Math.max(
        0,
        Number(v.stock !== undefined && v.stock !== null ? v.stock : baseStock)
      );
      const vImg =
        cleanImageUrl(v.imagen) ||
        getDrinkBottleImageForProfile(spec.id, profile, baseImg);

      optionsById.set(spec.id, {
        ...spec,
        idProducto: Number(activeProduct.id || activeProduct.idProducto || targetProductId),
        idVariante: Number(v.idVariante || v.id),
        idVarianteBase: activeProduct.idVarianteBase || null,
        esVarianteBase: false,
        varianteNombre: v.nombre || spec.title,
        price: vPrice,
        stock: vStock,
        agotado: Boolean(v.agotado || vStock <= 0),
        imagen: vImg,
        baseTitle: profile.baseTitle,
        formattedName: `${profile.baseTitle} (${spec.label})`
      });
    }

    // Si el objeto es ligero (ej. ítem del carrito o prueba sin propiedad `variantes` del catálogo)
    // y es una bebida estándar conocida, reconstruir sus tamaños reales conocidos como respaldo.
    if (!Array.isArray(activeProduct.variantes) && profile.knownDb) {
      const fallbackEntries = Object.entries(profile.knownDb.sizeVariantIds || {});
      for (const [sizeId, varId] of fallbackEntries) {
        if (optionsById.has(sizeId)) continue;
        const spec = parseDrinkSizeSpec(sizeId, sizeId);
        const fPrice = Math.round(
          profile.knownDb.sizePrices?.[sizeId] ||
            (profile.isPostobon ? spec.defaultPostobonPrice : spec.defaultPremiumPrice)
        );
        optionsById.set(sizeId, {
          ...spec,
          idProducto: Number(activeProduct.id || activeProduct.idProducto || targetProductId),
          idVariante: varId,
          idVarianteBase: activeProduct.idVarianteBase || null,
          esVarianteBase: false,
          varianteNombre: spec.title,
          price: fPrice,
          stock: baseStock,
          agotado: Boolean(activeProduct.agotado || baseStock <= 0),
          imagen: getDrinkBottleImageForProfile(sizeId, profile, baseImg),
          baseTitle: profile.baseTitle,
          formattedName: `${profile.baseTitle} (${spec.label})`
        });
      }
    }

    return Array.from(optionsById.values()).sort((a, b) => (a.sortMl || 0) - (b.sortMl || 0));
  }

  // 3. Respaldo cuando se cambió a un sabor hermano y `productosList` aún no ha cargado en memoria
  if (isSwitchedSibling && profile.knownDb) {
    const db = profile.knownDb;
    const baseSpec = parseDrinkSizeSpec(db.baseSizeId, db.baseSizeId);
    const fallbackStock = Math.max(
      0,
      Number(
        selectedFlavorVariant?.stock !== undefined && selectedFlavorVariant?.stock !== null
          ? selectedFlavorVariant.stock
          : baseProduct?.stock ?? 0
      )
    );
    const basePrice = Math.round(
      Number(selectedFlavorVariant?.precio || db.basePrice || baseProduct?.precio || 0)
    );
    const baseImg =
      cleanImageUrl(selectedFlavorVariant?.customImagen) ||
      cleanImageUrl(selectedFlavorVariant?.imagen) ||
      getDrinkBottleImageForProfile(baseSpec.id, profile);

    const opts = [
      {
        ...baseSpec,
        idProducto: db.idProducto,
        idVariante: null,
        idVarianteBase: null,
        esVarianteBase: true,
        varianteNombre: null,
        price: basePrice,
        stock: fallbackStock,
        agotado: fallbackStock <= 0,
        imagen: baseImg,
        baseTitle: profile.baseTitle,
        formattedName: `${profile.baseTitle} (${baseSpec.label})`
      }
    ];

    for (const [sizeId, varId] of Object.entries(db.sizeVariantIds || {})) {
      const spec = parseDrinkSizeSpec(sizeId, sizeId);
      const price = Math.round(
        db.sizePrices?.[sizeId] ||
          (profile.isPostobon ? spec.defaultPostobonPrice : spec.defaultPremiumPrice)
      );
      opts.push({
        ...spec,
        idProducto: db.idProducto,
        idVariante: varId,
        idVarianteBase: null,
        esVarianteBase: false,
        varianteNombre: spec.title,
        price,
        stock: fallbackStock,
        agotado: fallbackStock <= 0,
        imagen: getDrinkBottleImageForProfile(sizeId, profile),
        baseTitle: profile.baseTitle,
        formattedName: `${profile.baseTitle} (${spec.label})`
      });
    }

    return opts.sort((a, b) => (a.sortMl || 0) - (b.sortMl || 0));
  }

  return [];
}

/**
 * Genera una descripción coherente con el sabor/fórmula y tamaño actualmente seleccionados,
 * evitando contradicciones como mostrar "Colombiana 400ml" cuando se eligió "Manzana 2.5 Litros".
 */
export function buildDrinkDisplayDescription(activeProduct, profile, selectedSizeOption) {
  const sizeLabel = selectedSizeOption?.label || "";
  const rawDesc = String(activeProduct?.descripcion || "").trim();

  // Usar descripción del producto real si corresponde al mismo perfil de sabor/fórmula
  let baseDesc = "";
  if (rawDesc) {
    const descFlavor = detectRawFlavorToken(rawDesc);
    const matchesFlavor = !descFlavor || !profile?.flavor || descFlavor === profile.flavor;
    const descDiet = detectDietFlagFromText(rawDesc);
    const matchesDiet = descDiet === null || descDiet === Boolean(profile?.isDiet);
    if (matchesFlavor && matchesDiet) {
      baseDesc = rawDesc;
    }
  }

  if (!baseDesc) {
    baseDesc = profile?.defaultDescription || rawDesc || "";
  }

  if (!baseDesc || !sizeLabel) return baseDesc;

  // Limpiar menciones desactualizadas de volumen (ej. "400ml" o "500ml" cuando eligió "2.5 Litros" o "1.5 Litros")
  const hasVolumeMention = /\b(?:400|500|600)\s*ml\b/i.test(baseDesc);
  if (hasVolumeMention) {
    return baseDesc
      .replace(/\b(?:400|500|600)\s*ml\b/gi, sizeLabel)
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  return baseDesc;
}

/**
 * Detecta el ID de tamaño activo de un ítem del carrito o producto de bebida.
 */
export function detectDrinkSizeIdFromItem(item) {
  if (!item) return "400ml";
  const varId = Number(item.idVariante || 0);
  if (!item.esVarianteBase) {
    if (VARIANT_IDS_2_5L.has(varId)) return "2.5L";
    if (VARIANT_IDS_1_5L.has(varId)) return "1.5L";
  }

  const combined = `${item.nombre || ""} ${item.varianteNombre || ""} ${item.sabor || ""} ${(
    item.personalizaciones || []
  ).join(" ")} ${item.observaciones || ""}`.toLowerCase();

  if (combined.includes("2.5") || combined.includes("2,5") || combined.includes("mega")) {
    return "2.5L";
  }
  if (combined.includes("1.5") || combined.includes("1,5")) {
    return "1.5L";
  }
  if (/\b600\s*ml\b/i.test(combined)) {
    return "600ml";
  }
  if (/\b500\s*ml\b/i.test(combined)) {
    return "500ml";
  }

  const prof = detectDrinkProfile(item);
  if (prof.isWater) return "600ml";
  return "400ml";
}

/**
 * Evalúa con datos reales del catálogo/BD (sin fallbacks hardcodeados) si la versión
 * actualmente seleccionada de una bebida tiene presentación única mientras al menos
 * otra variante de la misma bebida sí ofrece tamaños/presentaciones adicionales.
 *
 * Condiciones obligatorias:
 * 1. La bebida tiene por lo menos una variante de fórmula/sabor adicional (`formulaVariants.length >= 2`).
 * 2. La versión actualmente seleccionada únicamente tiene 1 tamaño/presentación disponible.
 * 3. Al menos otra variante de esa misma bebida tiene más de 1 tamaño/presentación real
 *    (tamaños adicionales distintos al de la versión actual).
 */
export function buildExclusiveDrinkSizeNotice({
  baseProduct,
  selectedFlavorVariant = null,
  formulaVariants = [],
  displayedSizes = null,
  productosList = []
}) {
  if (!baseProduct) return null;
  if (!Array.isArray(formulaVariants) || formulaVariants.length < 2) return null;

  const currentSizes = Array.isArray(displayedSizes)
    ? displayedSizes
    : buildDrinkSizeOptions({
        baseProduct,
        selectedFlavorVariant,
        productosList
      });

  if (currentSizes.length !== 1) return null;

  const onlySize = currentSizes[0];
  const activeVariant =
    selectedFlavorVariant ||
    formulaVariants.find((v) => v?.esOriginal) ||
    formulaVariants[0];

  const isSameFormulaOption = (a, b) => {
    if (!a || !b) return false;
    if (a.esOriginal && b.esOriginal) return true;
    if (a.esOriginal || b.esOriginal) return false;
    const aId = String(a.idVariante || a.id || "");
    const bId = String(b.idVariante || b.id || "");
    if (aId && bId) return aId === bId;
    return String(a.nombre || "").trim().toLowerCase() === String(b.nombre || "").trim().toLowerCase();
  };

  const otherVariantsWithSizes = [];
  for (const candidate of formulaVariants) {
    if (isSameFormulaOption(candidate, activeVariant)) continue;
    const candSizes = buildDrinkSizeOptions({
      baseProduct,
      selectedFlavorVariant: candidate,
      productosList
    });
    const extraSizes = candSizes.filter((s) => s.id !== onlySize.id);
    if (candSizes.length > 1 && extraSizes.length > 0) {
      otherVariantsWithSizes.push({
        variant: candidate,
        sizes: candSizes,
        extraSizes
      });
    }
  }

  if (otherVariantsWithSizes.length === 0) return null;

  const preferred =
    otherVariantsWithSizes.find((entry) => entry.variant?.esOriginal) ||
    otherVariantsWithSizes[0];

  const extraLabels = preferred.extraSizes
    .map((s) => s.shortLabel || s.label)
    .filter(Boolean);
  if (extraLabels.length === 0) return null;

  const currentProfile = detectDrinkProfile(baseProduct, activeVariant);
  const refProfile = detectDrinkProfile(baseProduct, preferred.variant);

  const currentVersionName = String(
    activeVariant?.nombre || currentProfile.baseTitle || baseProduct.nombre || ""
  ).trim();

  let referenceVariantName = String(
    preferred.variant?.nombre || refProfile.baseTitle || baseProduct.nombre || ""
  ).trim();
  const refLower = referenceVariantName.toLowerCase();
  if (
    currentProfile.isDiet &&
    !refProfile.isDiet &&
    currentProfile.flavor === refProfile.flavor &&
    !refLower.includes("azúcar") &&
    !refLower.includes("azucar")
  ) {
    referenceVariantName = `${referenceVariantName} con azúcar`;
  }

  const extraSizesText =
    extraLabels.length === 1
      ? extraLabels[0]
      : `${extraLabels.slice(0, -1).join(", ")} y ${extraLabels[extraLabels.length - 1]}`;

  const sizesLeadPhrase =
    extraLabels.length === 1
      ? `El tamaño ${extraSizesText} corresponde`
      : `Los tamaños ${extraSizesText} corresponden`;

  return {
    sizeId: onlySize.id,
    sizeLabel: onlySize.label,
    sizeShortLabel: onlySize.shortLabel || onlySize.label,
    title: `Presentación exclusiva de ${onlySize.label}`,
    currentVersionName,
    referenceVariantName,
    referenceVariant: preferred.variant,
    extraSizeLabels: extraLabels,
    extraSizesText,
    sizesLeadPhrase,
    isReferenceOriginal: Boolean(preferred.variant?.esOriginal)
  };
}

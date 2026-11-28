import { isEssentialIngredient } from "./ingredientUtils.js";
import {
  isVariantActive,
  getDisplayProductVariants,
  isVariantFromEvent,
  isDummyOrBaseVariant
} from "./productVariantUtils.js";
import { isEventActiveInColombia } from "./dateUtils.js";

/**
 * Utilidades ligeras (0 dependencias pesadas) para la experiencia UX/UI inline
 * de bebidas (tamaño táctil proporcional + cambio de sabor con precio exacto)
 * y de edición de platos (variantes reales, ingredientes con iconos, notas y comparador de platos)
 * directamente dentro de `CartDrawer`.
 */

export const OFFICIAL_CART_DRINK_IMAGES = {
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

export const CART_DRINK_SIZES = [
  {
    id: "400ml",
    shortLabel: "400 ml",
    label: "400 ml",
    tag: "Personal",
    servings: "1 vaso",
    iconSize: 14,
    highlightBadge: null,
    defaultPostobonPrice: 4000,
    defaultPremiumPrice: 4500
  },
  {
    id: "1.5L",
    shortLabel: "1.5 L",
    label: "1.5 Litros",
    tag: "Familiar",
    servings: "4–5 vasos",
    iconSize: 17,
    highlightBadge: "Popular",
    defaultPostobonPrice: 8500,
    defaultPremiumPrice: 9500
  },
  {
    id: "2.5L",
    shortLabel: "2.5 L",
    label: "2.5 Litros",
    tag: "Mega Familiar",
    servings: "7–8 vasos",
    iconSize: 20,
    highlightBadge: "Mejor ahorro",
    defaultPostobonPrice: 12000,
    defaultPremiumPrice: 13500
  }
];

const VARIANT_IDS_1_5L = new Set([59, 61, 63, 66, 74, 76, 79, 81, 83]);
const VARIANT_IDS_2_5L = new Set([60, 62, 64, 67, 75, 77, 80, 82, 84]);

export function detectDrinkFlavorProfile(item) {
  const name = `${item?.nombre || ""} ${item?.varianteNombre || ""} ${item?.sabor || ""}`
    .toLowerCase()
    .trim();
  const prodId = Number(item?.idProducto || item?.id || 0);
  const varId = Number(item?.idVariante || 0);

  const isExplicitRegular =
    name.includes("con az") || name.includes("original") || name.includes("regular");
  const isDiet = isExplicitRegular
    ? false
    : prodId === 16 ||
      [58, 79, 80, 65].includes(varId) ||
      name.includes("sin az") ||
      name.includes("light") ||
      name.includes("zero") ||
      name.includes("cero") ||
      name.includes("black");

  let flavor = "other";
  if (prodId === 10 || name.includes("agua") || name.includes("cristal")) flavor = "agua";
  else if (prodId === 38 || [81, 82].includes(varId) || name.includes("uva")) flavor = "uva";
  else if (prodId === 39 || [83, 84].includes(varId) || name.includes("naranja")) flavor = "naranja";
  else if (prodId === 12 || [66, 67].includes(varId) || name.includes("colombiana")) flavor = "colombiana";
  else if (prodId === 9 || [59, 60].includes(varId) || name.includes("manzana")) flavor = "manzana";
  else if (prodId === 13 || [74, 75].includes(varId) || name.includes("sprite")) flavor = "sprite";
  else if (
    prodId === 14 ||
    [76, 77].includes(varId) ||
    name.includes("quatro") ||
    name.includes("cuatro") ||
    name.includes("toronja")
  ) {
    flavor = "quatro";
  } else if (prodId === 8 || prodId === 16 || [8, 58, 61, 62, 79, 80].includes(varId) || name.includes("coca")) {
    flavor = "coca";
  } else if (prodId === 11 || [11, 63, 64, 65].includes(varId) || name.includes("pepsi")) {
    flavor = "pepsi";
  }

  const isPostobon =
    flavor === "manzana" ||
    flavor === "colombiana" ||
    flavor === "uva" ||
    flavor === "naranja" ||
    name.includes("postobon") ||
    name.includes("postobón");

  const isWater = flavor === "agua";
  const isOnly400ml = isWater || (flavor === "pepsi" && isDiet);

  let baseTitle = "";
  let flavorBadge = "Bien fría";
  let drinkGroup = "clasicas";

  if (flavor === "coca") {
    baseTitle = isDiet ? "Coca-Cola Sin Azúcar / Light" : "Coca-Cola Original";
    flavorBadge = isDiet ? "0% Azúcar" : "Sabor Original";
    drinkGroup = isDiet ? "sin_azucar_agua" : "clasicas";
  } else if (flavor === "pepsi") {
    baseTitle = isDiet ? "Pepsi Light / Black" : "Pepsi Regular";
    flavorBadge = isDiet ? "0% Azúcar" : "Sabor Cola";
    drinkGroup = isDiet ? "sin_azucar_agua" : "clasicas";
  } else if (flavor === "manzana") {
    baseTitle = "Gaseosa Manzana Postobón";
    flavorBadge = "Postobón";
    drinkGroup = "frutales";
  } else if (flavor === "colombiana") {
    baseTitle = "Gaseosa Colombiana Postobón";
    flavorBadge = "La Nuestra";
    drinkGroup = "frutales";
  } else if (flavor === "uva") {
    baseTitle = "Gaseosa Uva Postobón";
    flavorBadge = "Postobón";
    drinkGroup = "frutales";
  } else if (flavor === "naranja") {
    baseTitle = "Gaseosa Naranja Postobón";
    flavorBadge = "Cítrica";
    drinkGroup = "frutales";
  } else if (flavor === "sprite") {
    baseTitle = "Gaseosa Sprite";
    flavorBadge = "Lima-Limón";
    drinkGroup = "clasicas";
  } else if (flavor === "quatro") {
    baseTitle = "Gaseosa Quatro Toronja";
    flavorBadge = "Toronja";
    drinkGroup = "frutales";
  } else if (flavor === "agua") {
    baseTitle = "Agua Cristal sin Gas";
    flavorBadge = "100% Pura";
    drinkGroup = "sin_azucar_agua";
  } else {
    baseTitle =
      String(item?.nombre || "Bebida")
        .replace(/\s*\((400\s*ml|1\.?5\s*litros?|2\.?5\s*litros?|personal|familiar|mega[^)]*)\)\s*/gi, "")
        .replace(/\s*(400\s*ml|1\.?5\s*litros?|2\.?5\s*litros?|1\.?5\s*l|2\.?5\s*l)\s*$/gi, "")
        .trim() || "Bebida";
  }

  return {
    flavor,
    isDiet,
    isPostobon,
    isWater,
    isOnly400ml,
    baseTitle,
    flavorBadge,
    drinkGroup
  };
}

export function detectCartDrinkSizeId(item) {
  if (!item) return "400ml";
  const varId = Number(item.idVariante || 0);
  if (VARIANT_IDS_2_5L.has(varId)) return "2.5L";
  if (VARIANT_IDS_1_5L.has(varId)) return "1.5L";

  const combined = `${item.nombre || ""} ${item.varianteNombre || ""} ${item.sabor || ""} ${(
    item.personalizaciones || []
  ).join(" ")} ${item.observaciones || ""}`.toLowerCase();

  if (combined.includes("2.5") || combined.includes("2,5") || combined.includes("mega")) {
    return "2.5L";
  }
  if (combined.includes("1.5") || combined.includes("1,5")) {
    return "1.5L";
  }
  return "400ml";
}

export function canChangeCartDrinkSize(item) {
  if (!item) return false;
  const profile = detectDrinkFlavorProfile(item);
  return !profile.isWater && !profile.isOnly400ml;
}

export function getCartDrinkBottleImage(sizeId, profile, fallbackImg = "") {
  const { flavor, isDiet } = profile;

  if (sizeId === "400ml") {
    if (flavor === "uva") return "/images/drinks/uva_postobon-removebg-preview.png";
    if (flavor === "naranja") return OFFICIAL_CART_DRINK_IMAGES.naranja;
    if (flavor === "colombiana") return OFFICIAL_CART_DRINK_IMAGES.colombiana;
    if (flavor === "manzana") return "/images/drinks/manzana_400ml-removebg-preview.png";
    if (flavor === "coca") {
      return isDiet ? OFFICIAL_CART_DRINK_IMAGES.coca_cola_light : OFFICIAL_CART_DRINK_IMAGES.coca_cola;
    }
    if (flavor === "pepsi") {
      return isDiet
        ? "/images/drinks/pepsi_light-removebg-preview.png"
        : "/images/drinks/pepsi_400ml-removebg-preview.png";
    }
    if (flavor === "sprite") return "/images/drinks/sprite-removebg-preview.png";
    if (flavor === "quatro") return OFFICIAL_CART_DRINK_IMAGES.quatro;
    if (flavor === "agua") return OFFICIAL_CART_DRINK_IMAGES.agua;
    return fallbackImg || OFFICIAL_CART_DRINK_IMAGES.coca_cola;
  }

  if (sizeId === "1.5L") {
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
    return fallbackImg || "/images/drinks/manzana_1.5_L-removebg-preview.png";
  }

  if (sizeId === "2.5L") {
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
    return fallbackImg || "/images/drinks/Manzana-Super-Gigante-25-Litros-223182_a-removebg-preview.png";
  }

  return fallbackImg || OFFICIAL_CART_DRINK_IMAGES.coca_cola;
}

function resolveDrinkDbMapping(profile, sizeId, fallbackProdId) {
  const { flavor, isDiet } = profile;
  let idProducto = Number(fallbackProdId || 0);
  let idVariante = idProducto;

  if (flavor === "coca") {
    if (isDiet) {
      idProducto = 16;
      idVariante = sizeId === "1.5L" ? 79 : sizeId === "2.5L" ? 80 : 58;
    } else {
      idProducto = 8;
      idVariante = sizeId === "1.5L" ? 61 : sizeId === "2.5L" ? 62 : 8;
    }
  } else if (flavor === "pepsi") {
    idProducto = 11;
    if (isDiet) {
      idVariante = 65;
    } else {
      idVariante = sizeId === "1.5L" ? 63 : sizeId === "2.5L" ? 64 : 11;
    }
  } else if (flavor === "manzana") {
    idProducto = 9;
    idVariante = sizeId === "1.5L" ? 59 : sizeId === "2.5L" ? 60 : 9;
  } else if (flavor === "colombiana") {
    idProducto = 12;
    idVariante = sizeId === "1.5L" ? 66 : sizeId === "2.5L" ? 67 : 12;
  } else if (flavor === "uva") {
    idProducto = 38;
    idVariante = sizeId === "1.5L" ? 81 : sizeId === "2.5L" ? 82 : 38;
  } else if (flavor === "naranja") {
    idProducto = 39;
    idVariante = sizeId === "1.5L" ? 83 : sizeId === "2.5L" ? 84 : 39;
  } else if (flavor === "sprite") {
    idProducto = 13;
    idVariante = sizeId === "1.5L" ? 74 : sizeId === "2.5L" ? 75 : 13;
  } else if (flavor === "quatro") {
    idProducto = 14;
    idVariante = sizeId === "1.5L" ? 76 : sizeId === "2.5L" ? 77 : 14;
  } else if (flavor === "agua") {
    idProducto = 10;
    idVariante = 10;
  }

  return { idProducto, idVariante };
}

export function getCartDrinkSizeOptions(item, catalogProductos = []) {
  const profile = detectDrinkFlavorProfile(item);
  if (profile.isWater || profile.isOnly400ml) return [];

  return CART_DRINK_SIZES.map((size) => {
    const fallbackProdId = item?.idProducto || item?.id;
    const mapped = resolveDrinkDbMapping(profile, size.id, fallbackProdId);
    const liveProd = (Array.isArray(catalogProductos) ? catalogProductos : []).find(
      (p) => String(p?.id || p?.idProducto) === String(mapped.idProducto)
    );

    const activeVariants = Array.isArray(liveProd?.variantes)
      ? liveProd.variantes.filter((v) => isVariantActive(v))
      : [];

    const matchedVar =
      activeVariants.find((v) => Number(v.idVariante || v.id) === Number(mapped.idVariante)) ||
      activeVariants.find((v) => {
        const vn = String(v.nombre || "").toLowerCase();
        if (size.id === "400ml") return vn.includes("400") || vn.includes("personal");
        if (size.id === "1.5L") return vn.includes("1.5") || vn.includes("1,5");
        if (size.id === "2.5L") return vn.includes("2.5") || vn.includes("2,5") || vn.includes("mega");
        return false;
      });

    const defaultPrice = profile.isPostobon ? size.defaultPostobonPrice : size.defaultPremiumPrice;
    let resolvedPrice = defaultPrice;

    if (matchedVar && Number(matchedVar.precio) > 0) {
      resolvedPrice = Number(matchedVar.precio);
    } else if (
      size.id === "400ml" &&
      liveProd &&
      Number(liveProd.precio) > 0 &&
      Number(liveProd.precio) <= 7500
    ) {
      resolvedPrice = Number(liveProd.precio);
    }

    const finalVarId = matchedVar?.idVariante || mapped.idVariante;
    const stock = Number(
      liveProd?.stock !== undefined
        ? liveProd.stock
        : liveProd?.stockActual !== undefined
          ? liveProd.stockActual
          : item?.stock ?? 99
    );
    const imagen =
      (typeof matchedVar?.imagen === "string" && matchedVar.imagen.trim()) ||
      getCartDrinkBottleImage(size.id, profile, liveProd?.imagen || item?.imagen);

    return {
      id: size.id,
      shortLabel: size.shortLabel,
      label: size.label,
      tag: size.tag,
      servings: size.servings,
      iconSize: size.iconSize,
      highlightBadge: size.highlightBadge,
      price: Math.round(resolvedPrice),
      idProducto: liveProd?.id || liveProd?.idProducto || mapped.idProducto,
      idVariante: finalVarId,
      stock,
      imagen,
      baseTitle: profile.baseTitle,
      formattedName: `${profile.baseTitle} (${size.label})`
    };
  });
}

export function buildUpdatedDrinkCartItem(
  currentItem,
  targetSource,
  targetSizeId,
  catalogProductos = []
) {
  const options = getCartDrinkSizeOptions(targetSource || currentItem, catalogProductos);
  const chosen = options.find((o) => o.id === targetSizeId) || options[0];

  if (!chosen) {
    const profile = detectDrinkFlavorProfile(targetSource || currentItem);
    const prodId =
      targetSource?.id || targetSource?.idProducto || currentItem?.idProducto || currentItem?.id;
    const mapped = resolveDrinkDbMapping(profile, "400ml", prodId);
    const liveProd = (Array.isArray(catalogProductos) ? catalogProductos : []).find(
      (p) => String(p?.id || p?.idProducto) === String(mapped.idProducto)
    );
    const price = Number(liveProd?.precio || targetSource?.precio || currentItem?.precio || 4000);
    const stock = Number(liveProd?.stock ?? targetSource?.stock ?? currentItem?.stock ?? 99);
    const img = getCartDrinkBottleImage("400ml", profile, liveProd?.imagen || targetSource?.imagen);
    const formattedName = profile.isWater ? profile.baseTitle : `${profile.baseTitle} (400 ml)`;

    return {
      ...currentItem,
      id: mapped.idProducto,
      idProducto: mapped.idProducto,
      idVariante: mapped.idVariante,
      esVarianteBase: false,
      varianteNombre: null,
      sabor: null,
      nombre: formattedName,
      precio: Math.round(price),
      stock,
      imagen: img,
      esBebida: true,
      categoria: "Bebidas",
      adiciones: [],
      ingredientesRemovidos: [],
      personalizaciones: profile.isWater ? [] : ["Presentación: 400 ml"],
      observaciones: profile.isWater ? "" : "Presentación: 400 ml",
      observacion: profile.isWater ? "" : "Presentación: 400 ml"
    };
  }

  return {
    ...currentItem,
    id: chosen.idProducto,
    idProducto: chosen.idProducto,
    idVariante: chosen.idVariante,
    esVarianteBase: false,
    varianteNombre: null,
    varianteDescripcion: null,
    varianteEspecificaciones: null,
    varianteCambios: [],
    sabor: null,
    nombre: chosen.formattedName,
    precio: chosen.price,
    precioOriginal: undefined,
    stock: chosen.stock,
    imagen: chosen.imagen,
    esBebida: true,
    categoria: "Bebidas",
    adiciones: [],
    ingredientesRemovidos: [],
    personalizaciones: [`Presentación: ${chosen.label}`],
    observaciones: `Presentación: ${chosen.label}`,
    observacion: `Presentación: ${chosen.label}`
  };
}

/**
 * Construye las opciones de cambio de bebida calculando el precio y la botella exacta
 * en el mismo tamaño que el cliente tiene seleccionado actualmente (`currentSizeId`).
 */
export function getAlternativeDrinksPreview(
  currentItem,
  activeDrinkCatalog = [],
  currentSizeId = "400ml",
  catalogProductos = []
) {
  const currentProfile = detectDrinkFlavorProfile(currentItem);
  const currentProdId = Number(currentItem?.idProducto || currentItem?.id || 0);
  const seenKeys = new Set([`${currentProfile.flavor}_${currentProfile.isDiet ? "diet" : "reg"}`]);
  const results = [];

  for (const drinkProd of activeDrinkCatalog) {
    const dId = Number(drinkProd?.id || drinkProd?.idProducto || 0);
    if (!dId) continue;
    const prof = detectDrinkFlavorProfile(drinkProd);
    const profKey =
      prof.flavor === "other"
        ? `id_${dId}`
        : `${prof.flavor}_${prof.isDiet ? "diet" : "reg"}`;
    if (seenKeys.has(profKey) || (dId === currentProdId && prof.flavor === currentProfile.flavor)) {
      continue;
    }
    seenKeys.add(profKey);

    const previewItem = buildUpdatedDrinkCartItem(
      currentItem,
      drinkProd,
      currentSizeId,
      catalogProductos
    );
    const effectiveSizeLabel = prof.isWater
      ? "Botella personal"
      : prof.isOnly400ml
        ? "400 ml (único)"
        : CART_DRINK_SIZES.find((s) => s.id === currentSizeId)?.shortLabel || "400 ml";

    results.push({
      key: profKey,
      sourceProd: drinkProd,
      baseTitle: prof.baseTitle,
      flavorBadge: prof.flavorBadge,
      isDiet: prof.isDiet,
      drinkGroup: prof.drinkGroup,
      effectiveSizeLabel,
      price: Number(previewItem.precio || 0),
      priceDiff: Number(previewItem.precio || 0) - Number(currentItem?.precio || 0),
      imagen: previewItem.imagen
    });
  }

  return results;
}

/**
 * Evalúa el precio promocional de un evento individual para un producto/variante
 * con la misma regla exacta de `CartContext` y `FastFoodProductModal`.
 */
function evaluateSingleEventDishPrice(rawBase, evt, prodId, catalogBase, isCustomVariant) {
  if (!evt || !(rawBase > 0)) return null;

  const rawEvtText = `${evt.tipoEvento || ""} ${evt.tipo || ""} ${evt.nombreEvento || evt.nombre || ""}`
    .toLowerCase();
  const is2x1Event = rawEvtText.includes("2x1") || rawEvtText.includes("paga 1");
  // Las promos 2x1 solo aplican al pedir el combo 2x1, nunca parten al 50% el precio de una unidad individual
  if (is2x1Event) return null;

  let asociacion = null;
  if (evt.productosAsociados) {
    try {
      const list =
        typeof evt.productosAsociados === "string"
          ? JSON.parse(evt.productosAsociados)
          : evt.productosAsociados;
      if (Array.isArray(list)) {
        asociacion =
          list.find((a) => String(a?.idProducto || a?.id) === String(prodId)) || null;
      }
    } catch (_) {}
  }

  const hasExplicitTarget =
    (evt.idProducto !== undefined && evt.idProducto !== null) || Boolean(evt.productosAsociados);
  const isPrimaryProduct = String(evt.idProducto) === String(prodId);
  if (hasExplicitTarget && !asociacion && !isPrimaryProduct) return null;

  const descuento = Number(
    asociacion?.descuento ??
      evt.descuento ??
      evt.descuentoPorcentaje ??
      evt.porcentajeDescuento ??
      0
  );
  const nuevoPrecio = asociacion
    ? Number(asociacion.precioPromocional || asociacion.nuevoPrecio || 0)
    : Number(evt.nuevoPrecio || 0);

  if (isCustomVariant) {
    if (
      Number.isFinite(nuevoPrecio) &&
      nuevoPrecio > 0 &&
      catalogBase > 0 &&
      nuevoPrecio < catalogBase
    ) {
      return Math.max(0, Math.round(rawBase - (catalogBase - nuevoPrecio)));
    }
    if (Number.isFinite(descuento) && descuento > 0 && descuento < 100) {
      return Math.max(0, Math.round(rawBase * (1 - descuento / 100)));
    }
    return null;
  }

  if (Number.isFinite(nuevoPrecio) && nuevoPrecio > 0) {
    return Math.round(nuevoPrecio);
  }
  if (Number.isFinite(descuento) && descuento > 0 && descuento < 100) {
    return Math.max(0, Math.round(rawBase * (1 - descuento / 100)));
  }
  return null;
}

/**
 * Calcula el precio efectivo real de un plato o variante eligiendo la mejor oferta activa
 * en horario Colombia (100% consistente con `FastFoodProductModal` y `CartContext`).
 */
export function resolveCatalogDishPrice(prod, variantOrPrice = null) {
  if (!prod) return 0;
  const prodId = prod.id || prod.idProducto;
  const catalogBase = Number(prod.precio || 0);

  const isVariantObject = variantOrPrice && typeof variantOrPrice === "object";
  const customVariantPrice = isVariantObject
    ? Number(variantOrPrice.precio || 0)
    : variantOrPrice !== null && Number(variantOrPrice) > 0
      ? Number(variantOrPrice)
      : null;

  const isCustomNonBase = isVariantObject
    ? Boolean(
        !variantOrPrice.esOriginal &&
          !variantOrPrice.esVarianteBase &&
          !isDummyOrBaseVariant(variantOrPrice.nombre, prod.nombre)
      )
    : customVariantPrice !== null && Math.abs(customVariantPrice - catalogBase) > 0.01;

  // Las variantes creadas desde un evento ya tienen su precio definitivo guardado en BD
  if (
    isVariantObject &&
    isCustomNonBase &&
    isVariantFromEvent(variantOrPrice) &&
    Number(variantOrPrice.precio) > 0
  ) {
    return Math.round(Number(variantOrPrice.precio));
  }

  const rawBase =
    customVariantPrice !== null && customVariantPrice > 0 ? customVariantPrice : catalogBase;

  let bestPrice = Math.round(rawBase);

  if (!isCustomNonBase && prod.precioPromo !== undefined && Number(prod.precioPromo) > 0) {
    bestPrice = Math.min(bestPrice, Math.round(Number(prod.precioPromo)));
  }

  const evts = Array.isArray(prod.eventos)
    ? prod.eventos.filter((e) => isEventActiveInColombia(e))
    : [];

  for (const evt of evts) {
    const candidate = evaluateSingleEventDishPrice(
      rawBase,
      evt,
      prodId,
      catalogBase,
      isCustomNonBase && Math.abs(rawBase - catalogBase) > 0.01
    );
    if (candidate !== null && candidate > 0 && candidate < bestPrice) {
      bestPrice = candidate;
    }
  }

  return bestPrice;
}

/**
 * Formatea el título limpio del plato en el carrito según si usa la receta base o una variante.
 */
export function formatDishCartNameWithVariant(catalogProdName, currentItemName, varOpt = null) {
  let cleanBase = String(catalogProdName || "").trim();
  if (!cleanBase) {
    cleanBase = String(currentItemName || "Plato")
      .replace(/\s*\([^)]+\)\s*$/, "")
      .trim();
  }
  if (!varOpt || varOpt.esVarianteBase) {
    return cleanBase;
  }
  const vName = String(varOpt.nombre || "").trim();
  if (!vName || cleanBase.toLowerCase().includes(vName.toLowerCase())) {
    return cleanBase;
  }
  return `${cleanBase} (${vName})`;
}

/**
 * Determina de forma inequívoca si una opción de variante es la que tiene activa el ítem del carrito.
 */
export function isCartVariantOptionActive(item, vOpt) {
  if (!item || !vOpt) return false;
  const prodId = String(item.idProducto || item.id || "");
  const varId = String(item.idVariante || "");
  const varName = String(item.varianteNombre || "").trim().toLowerCase();

  const itemIsBase = Boolean(
    item.esVarianteBase ||
      (!varName && (!varId || varId === prodId || varId === "BASE"))
  );

  if (vOpt.esVarianteBase) {
    return itemIsBase;
  }
  if (itemIsBase) return false;

  if (varId && vOpt.idVariante && varId === String(vOpt.idVariante)) {
    return true;
  }
  if (varName && vOpt.nombre && varName === String(vOpt.nombre).trim().toLowerCase()) {
    return true;
  }
  return false;
}

/**
 * Obtiene las opciones de variante reales y limpias para un plato de comida dentro del carrito.
 */
export function getCartDishVariantOptions(prod, currentItem = null) {
  if (!prod) return [];
  const validDisplayVars = getDisplayProductVariants(prod);
  if (validDisplayVars.length === 0) return [];

  let basePrice = resolveCatalogDishPrice(prod, null);
  // Si el ítem actual ya está en la variante base de este mismo producto con un precio promocional menor, respetarlo
  const sameProduct =
    currentItem &&
    String(currentItem.idProducto || currentItem.id) === String(prod.id || prod.idProducto);
  const currentIsBase =
    sameProduct &&
    Boolean(
      currentItem.esVarianteBase ||
        (!currentItem.varianteNombre &&
          (!currentItem.idVariante ||
            String(currentItem.idVariante) === String(prod.id || prod.idProducto) ||
            String(currentItem.idVariante) === "BASE"))
    );
  if (currentIsBase && Number(currentItem.precio) > 0 && Number(currentItem.precio) < basePrice) {
    basePrice = Math.round(Number(currentItem.precio));
  }

  return [
    {
      key: "BASE",
      idVariante: prod.idVarianteBase || null,
      esVarianteBase: true,
      nombre: "Receta Clásica Original",
      descripcion: "Preparación tradicional de la casa",
      especificaciones: "",
      creadaPorEvento: false,
      fichaTecnica: null,
      insumosModificados: [],
      precio: basePrice,
      imagen: prod.imagen || ""
    },
    ...validDisplayVars.map((v) => ({
      key: String(v.idVariante || v.id || v.nombre),
      idVariante: v.idVariante || v.id,
      esVarianteBase: false,
      nombre: v.nombre,
      descripcion: v.descripcion || v.especificaciones || "Variante especial",
      especificaciones: v.fichaTecnica?.especificaciones || v.especificaciones || "",
      creadaPorEvento: Boolean(v.creadaPorEvento || isVariantFromEvent(v)),
      fichaTecnica: v.fichaTecnica || null,
      insumosModificados: Array.isArray(v.insumosModificados) ? v.insumosModificados : [],
      precio: resolveCatalogDishPrice(prod, v),
      imagen: (typeof v.imagen === "string" && v.imagen.trim()) || prod.imagen || ""
    }))
  ];
}

function capitalizeIngredientLabel(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function isBeverageOrPlaceholderInsumo(name) {
  const n = String(name || "").toLowerCase().trim();
  if (!n) return true;
  if (/^insumo\s*#\d+$/i.test(n)) return true;
  return (
    n.includes("gaseosa") ||
    n.includes("bebida") ||
    n.includes("refresco") ||
    n.includes("postob") ||
    n.includes("coca") ||
    n.includes("pepsi") ||
    n.includes("sprite") ||
    n.includes("quatro") ||
    n.includes("agua cristal") ||
    n.includes("jugo")
  );
}

/**
 * Extrae la lista limpia de ingredientes opcionales (removibles) combinando:
 * 1) Ficha técnica de la variante activa o deltas (`insumosModificados`),
 * 2) Ficha técnica del producto (`detalles` / `ingredientes`), y
 * 3) Respaldo garantizado desde `prod.descripcion` si la ficha aún no tiene detalles nombrados.
 */
export function getCartDishRemovableIngredients(prod, ficha = null, activeVariantOpt = null) {
  if (!prod) return [];

  const varFichaDetalles =
    Array.isArray(activeVariantOpt?.fichaTecnica?.detalles) &&
    activeVariantOpt.fichaTecnica.detalles.length > 0
      ? activeVariantOpt.fichaTecnica.detalles
      : null;

  let detalles = varFichaDetalles
    ? [...varFichaDetalles]
    : Array.isArray(ficha?.detallesFichaTecnica) && ficha.detallesFichaTecnica.length > 0
      ? [...ficha.detallesFichaTecnica]
      : Array.isArray(ficha?.detalles) && ficha.detalles.length > 0
        ? [...ficha.detalles]
        : Array.isArray(ficha?.insumos) && ficha.insumos.length > 0
          ? [...ficha.insumos]
          : Array.isArray(prod?.fichaTecnica?.detalles) && prod.fichaTecnica.detalles.length > 0
            ? [...prod.fichaTecnica.detalles]
            : [];

  const varDeltas =
    !varFichaDetalles && Array.isArray(activeVariantOpt?.insumosModificados)
      ? activeVariantOpt.insumosModificados
      : [];

  if (varDeltas.length > 0) {
    for (const delta of varDeltas) {
      const accion = String(delta?.tipoAccion || "AGREGAR").toUpperCase();
      if (accion === "AGREGAR") {
        if (delta?.insumo?.nombre) {
          detalles.push({ idInsumo: delta.idInsumo, nombre: delta.insumo.nombre, insumo: delta.insumo });
        }
      } else if (accion === "REEMPLAZAR") {
        if (delta?.idInsumoReemplazado) {
          detalles = detalles.filter(
            (d) => Number(d?.idInsumo || d?.insumo?.idInsumo) !== Number(delta.idInsumoReemplazado)
          );
        }
        if (delta?.insumo?.nombre) {
          detalles.push({ idInsumo: delta.idInsumo, nombre: delta.insumo.nombre, insumo: delta.insumo });
        }
      } else if (accion === "QUITAR") {
        detalles = detalles.filter(
          (d) => Number(d?.idInsumo || d?.insumo?.idInsumo) !== Number(delta.idInsumo)
        );
      }
    }
  }

  let rawNames = [];

  if (detalles.length > 0) {
    rawNames = detalles
      .map(
        (d) => d?.insumo?.nombre || d?.nombreInsumo || d?.nombre || (typeof d === "string" ? d : "")
      )
      .map((s) => String(s || "").trim())
      .filter((s) => s && !isBeverageOrPlaceholderInsumo(s));
  }

  if (rawNames.length === 0 && Array.isArray(ficha?.ingredientes) && ficha.ingredientes.length > 0) {
    rawNames = ficha.ingredientes
      .map((s) => String(s || "").trim())
      .filter((s) => s && !isBeverageOrPlaceholderInsumo(s));
  }

  // Respaldo inmediato y garantizado desde la descripción gastronómica del plato
  if (rawNames.length === 0 && typeof prod.descripcion === "string" && prod.descripcion.trim()) {
    const cleanedDesc = prod.descripcion
      .replace(/^[^:]{3,35}:\s*/, "")
      .replace(/\s*\(ahorras[^)]*\)/gi, "")
      .replace(/\s+a\s+un\s+precio\b.*$/i, "")
      .replace(/\.$/, "");

    // Si hay varias frases separadas por punto (ej. "Creada para Burger Fest 2026. 180g de carne..."), usar la frase de ingredientes
    const sentences = cleanedDesc
      .split(/\.\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const bestSentence =
      sentences.find((s) => s.includes(",")) || sentences[sentences.length - 1] || cleanedDesc;

    rawNames = bestSentence
      .split(/,|(?:\s+y\s+)|(?:\s*\+\s*)/i)
      .map((s) => capitalizeIngredientLabel(s))
      .filter((s) => s.length >= 3 && s.length <= 46 && !isBeverageOrPlaceholderInsumo(s));
  }

  const seen = new Set();
  const result = [];
  for (const name of rawNames) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    if (isEssentialIngredient(name, prod)) continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}

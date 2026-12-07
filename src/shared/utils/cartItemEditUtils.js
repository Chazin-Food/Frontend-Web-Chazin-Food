import { isEssentialIngredient } from "./ingredientUtils.js";
import {
  isVariantActive,
  getDisplayProductVariants,
  isVariantFromEvent,
  isDummyOrBaseVariant
} from "./productVariantUtils.js";
import { isEventActiveInColombia } from "./dateUtils.js";
import {
  OFFICIAL_DRINK_IMAGES,
  STANDARD_DRINK_SIZES,
  isPureDrinkSizeVariant,
  detectDrinkProfile,
  detectDrinkSizeIdFromItem,
  getDrinkBottleImageForProfile,
  buildDrinkSizeOptions
} from "./drinkVariantUtils.js";

/**
 * Utilidades ligeras (0 dependencias pesadas) para la experiencia UX/UI inline
 * de bebidas (tamaño táctil proporcional + cambio de sabor con precio exacto)
 * y de edición de platos (variantes reales, ingredientes con iconos, notas y comparador de platos)
 * directamente dentro de `CartDrawer`.
 */

export const OFFICIAL_CART_DRINK_IMAGES = OFFICIAL_DRINK_IMAGES;

export const CART_DRINK_SIZES = STANDARD_DRINK_SIZES;

export function detectDrinkFlavorProfile(item) {
  return detectDrinkProfile(item);
}

export function detectCartDrinkSizeId(item) {
  return detectDrinkSizeIdFromItem(item);
}

export function canChangeCartDrinkSize(item, catalogProductos = []) {
  if (!item) return false;
  const opts = getCartDrinkSizeOptions(item, catalogProductos);
  return opts.length > 1;
}

export function getCartDrinkBottleImage(sizeId, profile, fallbackImg = "") {
  return getDrinkBottleImageForProfile(sizeId, profile, fallbackImg);
}

export function getCartDrinkSizeOptions(item, catalogProductos = []) {
  if (!item) return [];
  const profile = detectDrinkProfile(item);

  const catalog = Array.isArray(catalogProductos) ? catalogProductos : [];
  const targetProdId = Number(profile.canonicalProductId || item?.idProducto || item?.id || 0);
  const liveByExactProfile =
    profile.flavor && profile.flavor !== "other"
      ? catalog.find((p) => {
          const pProf = detectDrinkProfile(p);
          return pProf.flavor === profile.flavor && pProf.isDiet === profile.isDiet;
        }) || null
      : null;
  const liveProd =
    liveByExactProfile ||
    catalog.find((p) => Number(p?.id || p?.idProducto) === targetProdId) ||
    null;

  const baseSource = liveProd || {
    ...item,
    id: targetProdId || item.id,
    idProducto: targetProdId || item.idProducto || item.id
  };

  // Si el ítem del carrito corresponde a una variante de fórmula distinta a la del producto padre
  // (ej. Pepsi Light #65 sobre Pepsi #11), pasar esa variante real para resolver SUS tamaños reales.
  let activeFormulaVariant = null;
  if (liveProd) {
    const liveProf = detectDrinkProfile(liveProd);
    const differsFormula =
      liveProf.isDiet !== profile.isDiet ||
      (profile.flavor && liveProf.flavor && profile.flavor !== liveProf.flavor);
    const rawVars = Array.isArray(liveProd.variantes) ? liveProd.variantes : [];
    const itemVarId = Number(item.idVariante || 0);

    if (itemVarId && !item.esVarianteBase) {
      const matched = rawVars.find(
        (v) => Number(v.idVariante || v.id) === itemVarId && !isPureDrinkSizeVariant(v, liveProd)
      );
      if (matched) activeFormulaVariant = matched;
    }

    if (!activeFormulaVariant && differsFormula) {
      activeFormulaVariant =
        rawVars.find((v) => {
          if (isPureDrinkSizeVariant(v, liveProd)) return false;
          const vProf = detectDrinkProfile(liveProd, v);
          return vProf.flavor === profile.flavor && vProf.isDiet === profile.isDiet;
        }) || {
          idVariante: itemVarId || profile.knownDb?.standaloneVariantId || null,
          nombre: item.varianteNombre || item.nombre || profile.baseTitle,
          precio: item.precio,
          stock: item.stock,
          imagen: item.imagen,
          esOriginal: false,
          esVarianteBase: false
        };
    }
  } else if (
    !item.esVarianteBase &&
    profile.knownDb?.standaloneVariantId &&
    (!item.idVariante || Number(item.idVariante) === Number(profile.knownDb.standaloneVariantId))
  ) {
    activeFormulaVariant = {
      idVariante: Number(item.idVariante || profile.knownDb.standaloneVariantId),
      nombre: item.varianteNombre || item.nombre || profile.baseTitle,
      precio: item.precio,
      stock: item.stock,
      imagen: item.imagen,
      esOriginal: false,
      esVarianteBase: false
    };
  }

  return buildDrinkSizeOptions({
    baseProduct: baseSource,
    selectedFlavorVariant: activeFormulaVariant,
    productosList: catalog
  });
}

export function buildUpdatedDrinkCartItem(
  currentItem,
  targetSource,
  targetSizeId,
  catalogProductos = []
) {
  const source = targetSource || currentItem;
  const profile = detectDrinkProfile(source);
  const options = getCartDrinkSizeOptions(source, catalogProductos);
  const chosen = options.find((o) => o.id === targetSizeId) || options[0];

  if (!chosen) {
    const catalog = Array.isArray(catalogProductos) ? catalogProductos : [];
    const targetProdId = Number(
      profile.canonicalProductId ||
        source?.idProducto ||
        source?.id ||
        currentItem?.idProducto ||
        currentItem?.id ||
        0
    );
    const liveProd = catalog.find((p) => Number(p?.id || p?.idProducto) === targetProdId) || null;
    const standaloneVarId = profile.knownDb?.standaloneVariantId || null;
    const matchedStandaloneVar =
      standaloneVarId && Array.isArray(liveProd?.variantes)
        ? liveProd.variantes.find((v) => Number(v.idVariante || v.id) === Number(standaloneVarId))
        : null;

    const esVarianteBase = !standaloneVarId;
    const resolvedVarId = esVarianteBase
      ? liveProd?.idVarianteBase || null
      : matchedStandaloneVar?.idVariante || standaloneVarId;
    const price = Number(
      matchedStandaloneVar?.precio ||
        liveProd?.precio ||
        source?.precio ||
        currentItem?.precio ||
        4000
    );
    const stock = Number(
      matchedStandaloneVar?.stock ??
        liveProd?.stock ??
        source?.stock ??
        currentItem?.stock ??
        99
    );
    const img =
      (typeof matchedStandaloneVar?.imagen === "string" && matchedStandaloneVar.imagen.trim()) ||
      getDrinkBottleImageForProfile(
        profile.isWater ? "600ml" : "400ml",
        profile,
        liveProd?.imagen || source?.imagen
      );
    const sizeLabel = profile.isWater ? "600 ml" : "400 ml";
    const formattedName = `${profile.baseTitle} (${sizeLabel})`;

    return {
      ...currentItem,
      id: targetProdId,
      idProducto: targetProdId,
      idVariante: resolvedVarId,
      esVarianteBase,
      varianteNombre: esVarianteBase ? null : (matchedStandaloneVar?.nombre || profile.baseTitle),
      varianteDescripcion: null,
      varianteEspecificaciones: null,
      varianteCambios: [],
      sabor: null,
      nombre: formattedName,
      precio: Math.round(price),
      precioOriginal: undefined,
      stock,
      imagen: img,
      esBebida: true,
      categoria: "Bebidas",
      adiciones: [],
      ingredientesRemovidos: [],
      personalizaciones: [`Presentación: ${sizeLabel}`],
      observaciones: `Presentación: ${sizeLabel}`,
      observacion: `Presentación: ${sizeLabel}`
    };
  }

  const isBase = Boolean(chosen.esVarianteBase);

  return {
    ...currentItem,
    id: chosen.idProducto,
    idProducto: chosen.idProducto,
    idVariante: isBase ? (chosen.idVarianteBase || null) : chosen.idVariante,
    esVarianteBase: isBase,
    varianteNombre: isBase ? null : (chosen.varianteNombre || chosen.title || null),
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

    const candSizes = getCartDrinkSizeOptions(drinkProd, catalogProductos);
    const effectiveTargetSizeId = candSizes.some((s) => s.id === currentSizeId)
      ? currentSizeId
      : (candSizes[0]?.id || (prof.isWater ? "600ml" : "400ml"));

    const previewItem = buildUpdatedDrinkCartItem(
      currentItem,
      drinkProd,
      effectiveTargetSizeId,
      catalogProductos
    );
    const matchedPreviewSize = candSizes.find((s) => s.id === effectiveTargetSizeId);
    const effectiveSizeLabel =
      candSizes.length === 1 && candSizes[0]?.id !== currentSizeId
        ? `${candSizes[0].shortLabel || candSizes[0].label} (único)`
        : matchedPreviewSize?.shortLabel ||
          (prof.isWater ? "600 ml" : CART_DRINK_SIZES.find((s) => s.id === currentSizeId)?.shortLabel || "400 ml");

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
      stock: prod.stock !== undefined && prod.stock !== null ? Number(prod.stock) : undefined,
      agotado: Boolean(prod.agotado || (prod.stock !== undefined && prod.stock !== null && Number(prod.stock) <= 0)),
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
      stock: v.stock !== undefined && v.stock !== null ? Number(v.stock) : (prod.stock !== undefined ? Number(prod.stock) : undefined),
      agotado: Boolean(v.agotado || v.estado === 0 || (v.stock !== undefined && v.stock !== null && Number(v.stock) <= 0)),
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

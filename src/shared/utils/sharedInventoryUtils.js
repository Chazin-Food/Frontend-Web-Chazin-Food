import { getLineKitchenUnits, getOrderableStockLimit } from "./stockLimitUtils.js";
import {
  getBucketReservedUnitsInCart,
  resolveComboDrinkConfig,
  trimComboDrinksList,
  formatComboDrinksObservation
} from "./comboDrinkUtils.js";

const EPSILON = 1e-6;

export const BASE_400ML_DRINK_INSUMO_IDS = new Set([29, 30, 31, 32, 33, 34, 35, 36, 37, 47, 48]);
const DRINK_INSUMO_NAME_RE =
  /\b(gaseosa|coca[- ]?cola|pepsi|sprite|quatro|cuatro|postob[oó]n|agua\s+cristal|bebida|refresco)\b/i;

function normalizeText(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function isDrinkInsumoMeta(idInsumo, nombre = "") {
  if (idInsumo !== null && idInsumo !== undefined && BASE_400ML_DRINK_INSUMO_IDS.has(Number(idInsumo))) {
    return true;
  }
  return DRINK_INSUMO_NAME_RE.test(String(nombre || ""));
}

export function convertRecipeToInsumoUnit(recetaCantidad, recetaUnidad, insumoUnidad) {
  const rCant = Number(recetaCantidad) || 0;
  const rUni = normalizeText(recetaUnidad);
  const iUni = normalizeText(insumoUnidad);

  if (!rCant || !rUni || !iUni || rUni === iUni) return rCant;

  if ((rUni === "g" || rUni === "gr" || rUni.includes("gram")) && (iUni === "kg" || iUni.includes("kilo"))) {
    return rCant / 1000;
  }
  if ((rUni === "kg" || rUni.includes("kilo")) && (iUni === "g" || iUni === "gr" || iUni.includes("gram"))) {
    return rCant * 1000;
  }
  if ((rUni === "g" || rUni === "gr") && (iUni === "lb" || iUni.includes("libra"))) {
    return rCant / 500;
  }
  if ((rUni === "ml" || rUni.includes("mili")) && (iUni === "l" || iUni === "lt" || iUni.includes("litro"))) {
    return rCant / 1000;
  }
  if ((rUni === "l" || rUni === "lt") && (iUni === "ml" || iUni.includes("mili"))) {
    return rCant * 1000;
  }
  return rCant;
}

function isInsumoNameRemoved(insumoName = "", removedList = []) {
  if (!Array.isArray(removedList) || removedList.length === 0) return false;
  const normIns = normalizeText(insumoName);
  if (!normIns) return false;
  return removedList.some((rem) => {
    const normRem = normalizeText(rem);
    if (!normRem || normRem.length < 3) return false;
    return normIns === normRem || normIns.includes(normRem) || normRem.includes(normIns);
  });
}

/**
 * Construye índices rápidos en memoria a partir del catálogo cargado del backend:
 * - `productById`: Map<string, product>
 * - `insumoMap`: Map<number, { idInsumo, nombre, unidadMedida, stockVigente, controlarStock }>
 */
export function buildCatalogInventoryIndex(catalogProducts = []) {
  const productById = new Map();
  const insumoMap = new Map();

  const registerDetalles = (detalles = []) => {
    if (!Array.isArray(detalles)) return;
    for (const det of detalles) {
      const ins = det?.insumo;
      const insId = Number(det?.idInsumo || ins?.idInsumo || 0);
      if (!insId || !ins) continue;
      const rawVigente =
        ins.stockVigente !== undefined && ins.stockVigente !== null
          ? Number(ins.stockVigente)
          : Number(ins.stock ?? 0);
      const controlar = ins.controlarStock !== false;
      const existing = insumoMap.get(insId);
      if (!existing) {
        insumoMap.set(insId, {
          idInsumo: insId,
          nombre: String(ins.nombre || `Insumo #${insId}`),
          unidadMedida: String(ins.unidadMedida || det.unidadMedida || "und"),
          stockVigente: Number.isFinite(rawVigente) ? Math.max(0, rawVigente) : 0,
          controlarStock: controlar
        });
      } else if (ins.stockVigente !== undefined && ins.stockVigente !== null) {
        existing.stockVigente = Math.max(0, Number(ins.stockVigente));
        existing.controlarStock = controlar;
      }
    }
  };

  if (Array.isArray(catalogProducts)) {
    for (const prod of catalogProducts) {
      if (!prod) continue;
      const pid = prod.idProducto ?? prod.id;
      if (pid !== undefined && pid !== null) {
        productById.set(String(pid), prod);
      }
      registerDetalles(prod.fichaTecnica?.detalles);
      if (Array.isArray(prod.variantes)) {
        for (const v of prod.variantes) {
          registerDetalles(v?.fichaTecnica?.detalles);
        }
      }
    }
  }

  return { productById, insumoMap };
}

/**
 * Resuelve la variante efectiva de un producto o línea de carrito dentro del catálogo.
 */
function resolveVariantObj(itemOrProduct, catalogProd, explicitVariant = null) {
  if (explicitVariant) return explicitVariant;
  if (!catalogProd || !Array.isArray(catalogProd.variantes) || catalogProd.variantes.length === 0) {
    return null;
  }
  if (itemOrProduct?.esVarianteBase) return null;
  const varId = itemOrProduct?.idVariante;
  if (varId !== undefined && varId !== null) {
    const byId = catalogProd.variantes.find(
      (v) => String(v.idVariante ?? v.id) === String(varId)
    );
    if (byId) return byId;
  }
  const varName = normalizeText(itemOrProduct?.varianteNombre || "");
  if (varName) {
    const byName = catalogProd.variantes.find((v) => normalizeText(v.nombre) === varName);
    if (byName) return byName;
  }
  return null;
}

/**
 * Retorna la lista de demandas de insumos POR UNIDAD DE COCINA de un producto/ítem.
 * Respeta:
 * - Ficha técnica de la variante seleccionada (si existe) o del producto base.
 * - Omisión de bebida plantilla en combos configurables (para no descontar doble junto con `bebidasDelCombo`).
 * - Omisión de ingredientes removidos por el cliente (`ingredientesRemovidos`).
 */
export function resolveItemUnitInsumoDemands(
  itemOrProduct,
  index,
  { variant = null, excludeComboPlaceholderDrinks = true, removedIngredients = null } = {}
) {
  if (!itemOrProduct || !index) return [];
  const pid = itemOrProduct.idProducto ?? itemOrProduct.id;
  const catalogProd =
    (pid !== undefined && pid !== null ? index.productById.get(String(pid)) : null) ||
    itemOrProduct;

  const resolvedVar = resolveVariantObj(itemOrProduct, catalogProd, variant);
  const rawDetalles =
    (Array.isArray(resolvedVar?.fichaTecnica?.detalles) && resolvedVar.fichaTecnica.detalles.length > 0
      ? resolvedVar.fichaTecnica.detalles
      : null) ||
    (Array.isArray(catalogProd?.fichaTecnica?.detalles) && catalogProd.fichaTecnica.detalles.length > 0
      ? catalogProd.fichaTecnica.detalles
      : null) ||
    (Array.isArray(itemOrProduct?.fichaTecnica?.detalles) ? itemOrProduct.fichaTecnica.detalles : []);

  if (!Array.isArray(rawDetalles) || rawDetalles.length === 0) return [];

  const comboCfg = resolveComboDrinkConfig(catalogProd || itemOrProduct);
  const skipPlaceholderDrink = Boolean(excludeComboPlaceholderDrinks && comboCfg.isComboWithDrinks);
  const removedList = Array.isArray(removedIngredients)
    ? removedIngredients
    : Array.isArray(itemOrProduct.ingredientesRemovidos)
      ? itemOrProduct.ingredientesRemovidos
      : [];

  const aggregated = new Map();

  for (const det of rawDetalles) {
    const insId = Number(det?.idInsumo || det?.insumo?.idInsumo || 0);
    const rawQty = Number(det?.cantidad || 0);
    if (!insId || !(rawQty > 0)) continue;

    const meta = index.insumoMap.get(insId) || (det.insumo
      ? {
          idInsumo: insId,
          nombre: String(det.insumo.nombre || `Insumo #${insId}`),
          unidadMedida: String(det.insumo.unidadMedida || det.unidadMedida || "und"),
          stockVigente: Math.max(
            0,
            Number(
              det.insumo.stockVigente !== undefined && det.insumo.stockVigente !== null
                ? det.insumo.stockVigente
                : det.insumo.stock ?? 0
            )
          ),
          controlarStock: det.insumo.controlarStock !== false
        }
      : null);

    if (!meta || !meta.controlarStock) continue;
    if (skipPlaceholderDrink && isDrinkInsumoMeta(insId, meta.nombre)) continue;
    if (removedList.length > 0 && isInsumoNameRemoved(meta.nombre, removedList)) continue;

    const convertedQty = convertRecipeToInsumoUnit(
      rawQty,
      det.unidadMedida || meta.unidadMedida,
      meta.unidadMedida
    );
    if (!(convertedQty > 0)) continue;

    const prev = aggregated.get(insId);
    if (prev) {
      prev.perUnitQty += convertedQty;
    } else {
      aggregated.set(insId, {
        ...meta,
        perUnitQty: convertedQty
      });
    }
  }

  return Array.from(aggregated.values());
}

/**
 * Calcula el consumo total reservado por cada `idInsumo` en TODO el carrito
 * (recetas base, variantes, bebidas elegidas en combos y adiciones).
 */
export function computeCartInsumoReservations(cart = [], catalogProducts = [], { excludeLineId = null } = {}) {
  const index =
    catalogProducts && catalogProducts.productById && catalogProducts.insumoMap
      ? catalogProducts
      : buildCatalogInventoryIndex(catalogProducts);

  const usedByInsumo = new Map();
  const contributorsByInsumo = new Map();
  const addUsage = (insId, qty, lineMeta = null) => {
    const id = Number(insId || 0);
    const amount = Number(qty || 0);
    if (!id || !(amount > 0)) return;
    usedByInsumo.set(id, (usedByInsumo.get(id) || 0) + amount);
    if (lineMeta) {
      if (!contributorsByInsumo.has(id)) {
        contributorsByInsumo.set(id, []);
      }
      const list = contributorsByInsumo.get(id);
      const existing = list.find((c) => c.lineKey === lineMeta.lineKey);
      if (existing) {
        existing.amount += amount;
      } else {
        list.push({ ...lineMeta, amount });
      }
    }
  };

  for (let idx = 0; idx < (Array.isArray(cart) ? cart.length : 0); idx++) {
    const line = cart[idx];
    if (!line) continue;
    if (
      excludeLineId &&
      (line.cartItemId === excludeLineId || line.uiLineId === excludeLineId)
    ) {
      continue;
    }

    const lineQty = Math.max(0, Number(line.cantidad || 0));
    if (lineQty <= 0) continue;
    const kitchenUnits = getLineKitchenUnits(line);
    const lineKey = line.uiLineId || line.cartItemId || `${line.idProducto ?? line.id ?? "item"}-${idx}`;
    const lineMeta = {
      lineKey,
      productId: line.idProducto ?? line.id ?? null,
      nombre: String(line.nombre || "Producto"),
      varianteNombre: line.esVarianteBase ? null : (line.varianteNombre || null),
      cantidad: lineQty
    };

    const hasExplicitComboDrinks =
      Array.isArray(line.bebidasDelCombo) &&
      line.bebidasDelCombo.some(
        (d) => Number(d?.idProducto || d?.id || 0) > 0 && Number(d?.cantidad || 0) > 0
      );

    // 1. Insumos de receta del producto o variante
    const unitDemands = resolveItemUnitInsumoDemands(line, index, {
      excludeComboPlaceholderDrinks: hasExplicitComboDrinks
    });
    for (const dm of unitDemands) {
      addUsage(dm.idInsumo, dm.perUnitQty * kitchenUnits, lineMeta);
    }

    // 2. Bebidas elegidas dentro de combos (`bebidasDelCombo`)
    if (hasExplicitComboDrinks) {
      for (const cd of line.bebidasDelCombo) {
        const cdId = Number(cd?.idProducto || cd?.id || 0);
        const cdQty = Math.max(0, Number(cd?.cantidad || 0));
        if (!cdId || cdQty <= 0) continue;
        const drinkProd = index.productById.get(String(cdId));
        const drinkDemands = drinkProd
          ? resolveItemUnitInsumoDemands(drinkProd, index, { excludeComboPlaceholderDrinks: false })
          : [];
        for (const dm of drinkDemands) {
          addUsage(dm.idInsumo, dm.perUnitQty * cdQty, lineMeta);
        }
      }
    }

    // 3. Adiciones con control de stock presentes en el índice de insumos
    if (Array.isArray(line.adiciones) && line.adiciones.length > 0) {
      for (const ad of line.adiciones) {
        const adId = Number(ad?.idAdicion || ad?.idInsumo || ad?.id || 0);
        const adQty = Math.max(1, Number(ad?.cantidad || 1));
        if (!adId) continue;
        const insMeta = index.insumoMap.get(adId);
        if (!insMeta || !insMeta.controlarStock) continue;
        const portionRaw = Number(ad.porcionMinimaCantidad || 0);
        const perAddQty =
          portionRaw > 0
            ? convertRecipeToInsumoUnit(
                portionRaw,
                ad.porcionMinimaUnidad || ad.unidadMedida || insMeta.unidadMedida,
                insMeta.unidadMedida
              )
            : 1;
        addUsage(adId, perAddQty * adQty * lineQty, lineMeta);
      }
    }
  }

  return { usedByInsumo, contributorsByInsumo, index };
}

/**
 * Calcula las unidades adicionales realmente ordenables para un producto o variante,
 * combinando:
 * 1) El cupo individual del producto/variante (respetando buckets 400ml vs 1.5L vs 2.5L).
 * 2) El stock remanente de TODOS los insumos compartidos (`idInsumo`) ya reservados
 *    por otros productos en el carrito (MRP en tiempo real).
 */
export function computeLiveAvailableStock(
  targetProductOrItem,
  cart = [],
  catalogProducts = [],
  {
    variant = null,
    excludeLineId = null,
    is2x1Promo = false,
    removedIngredients = null,
    additionalReservedUnits = 0
  } = {}
) {
  if (!targetProductOrItem) {
    return {
      maxOrderable: 0,
      rawStock: 0,
      byBucketCap: 0,
      bySharedInsumoCap: 0,
      limitingInsumo: null,
      isSharedConstrained: false
    };
  }

  const index =
    catalogProducts && catalogProducts.productById && catalogProducts.insumoMap
      ? catalogProducts
      : buildCatalogInventoryIndex(catalogProducts);

  const pid = targetProductOrItem.idProducto ?? targetProductOrItem.id;
  const catalogProd =
    (pid !== undefined && pid !== null ? index.productById.get(String(pid)) : null) ||
    targetProductOrItem;
  const resolvedVar = resolveVariantObj(targetProductOrItem, catalogProd, variant);

  const rawStock = Math.max(
    0,
    Number(
      resolvedVar?.stock !== undefined && resolvedVar?.stock !== null
        ? resolvedVar.stock
        : targetProductOrItem.stock !== undefined && targetProductOrItem.stock !== null
          ? targetProductOrItem.stock
          : catalogProd?.stock !== undefined && catalogProd?.stock !== null
            ? catalogProd.stock
            : targetProductOrItem.stockActual ?? 0
    )
  );

  const targetWithVariant = resolvedVar
    ? {
        ...targetProductOrItem,
        id: pid ?? targetProductOrItem.id,
        idProducto: pid ?? targetProductOrItem.idProducto,
        idVariante: resolvedVar.idVariante ?? resolvedVar.id,
        varianteNombre: resolvedVar.nombre,
        esVarianteBase: false
      }
    : targetProductOrItem;

  const bucketReserved =
    getBucketReservedUnitsInCart(cart, targetWithVariant, {
      excludeLineId,
      getUnits: getLineKitchenUnits
    }) + Math.max(0, Number(additionalReservedUnits || 0));

  const byBucketCap = getOrderableStockLimit({
    rawStock,
    reservedKitchenUnits: bucketReserved,
    is2x1Promo: Boolean(is2x1Promo)
  });

  if (index.insumoMap.size === 0 || byBucketCap <= 0) {
    return {
      maxOrderable: byBucketCap,
      rawStock,
      byBucketCap,
      bySharedInsumoCap: byBucketCap,
      limitingInsumo: null,
      isSharedConstrained: false
    };
  }

  const { usedByInsumo, contributorsByInsumo } = computeCartInsumoReservations(cart, index, { excludeLineId });
  const unitDemands = resolveItemUnitInsumoDemands(targetWithVariant, index, {
    variant: resolvedVar,
    excludeComboPlaceholderDrinks: true,
    removedIngredients
  });

  let bySharedInsumoCap = Infinity;
  let limitingInsumo = null;
  const unitsPerOrder = is2x1Promo ? 2 : 1;

  for (const dm of unitDemands) {
    const used = usedByInsumo.get(dm.idInsumo) || 0;
    const remaining = Math.max(0, dm.stockVigente - used);
    const maxKitchenUnits = Math.floor((remaining + EPSILON) / dm.perUnitQty);
    const maxOrders = Math.floor(maxKitchenUnits / unitsPerOrder);
    if (maxOrders < bySharedInsumoCap) {
      bySharedInsumoCap = maxOrders;
      const contributors = contributorsByInsumo.get(dm.idInsumo) || [];
      const competingNames = Array.from(
        new Set(
          contributors
            .filter((c) => String(c.productId) !== String(pid))
            .map((c) => (c.varianteNombre ? `${c.nombre} (${c.varianteNombre})` : c.nombre))
        )
      );
      limitingInsumo = {
        idInsumo: dm.idInsumo,
        nombre: dm.nombre,
        unidadMedida: dm.unidadMedida,
        stockVigente: dm.stockVigente,
        reservadoEnCarrito: used,
        restante: remaining,
        competingProducts: competingNames
      };
    }
  }

  // Si es un combo que exige selección de bebidas incluidas, limitar también por el pool remanente de bebidas elegibles
  const comboCfg = resolveComboDrinkConfig(catalogProd || targetProductOrItem);
  if (comboCfg.isComboWithDrinks && bySharedInsumoCap > 0) {
    const perCombo = comboCfg.requiredDrinksPerUnit || 1;
    const allowedSet =
      Array.isArray(comboCfg.bebidasPermitidas) && comboCfg.bebidasPermitidas.length > 0
        ? new Set(comboCfg.bebidasPermitidas.map((id) => Number(id)))
        : null;
    // Calcular unidades remanentes por insumo único de bebidas elegibles (evitar doble conteo entre variantes 400ml)
    const eligibleDrinkInsumoIds = new Set();
    let totalRemainingDrinks = 0;
    for (const prod of index.productById.values()) {
      if (!prod) continue;
      const est = String(prod.estado || "Activo").toLowerCase();
      if (est === "inactivo" || prod.estado === 0 || Number(prod.eliminado || 0) === 1) continue;
      const cat = String(prod.categoria || "").toLowerCase();
      if (Number(prod.idCategoriaProducto) !== 4 && !/bebida|gaseos|refresco/.test(cat)) continue;
      const dPid = Number(prod.idProducto ?? prod.id);
      if (allowedSet && !allowedSet.has(dPid)) continue;
      const dDemands = resolveItemUnitInsumoDemands(prod, index, { excludeComboPlaceholderDrinks: false });
      if (dDemands.length > 0) {
        const primaryIns = dDemands[0];
        if (eligibleDrinkInsumoIds.has(primaryIns.idInsumo)) continue;
        eligibleDrinkInsumoIds.add(primaryIns.idInsumo);
        const used = usedByInsumo.get(primaryIns.idInsumo) || 0;
        const rem = Math.max(0, Math.floor((primaryIns.stockVigente - used + EPSILON) / primaryIns.perUnitQty));
        totalRemainingDrinks += rem;
      } else {
        const rawD = Math.max(0, Number(prod.stock || 0));
        const resD = getBucketReservedUnitsInCart(cart, prod, { excludeLineId, getUnits: getLineKitchenUnits });
        totalRemainingDrinks += Math.max(0, rawD - resD);
      }
    }
    const maxCombosByDrinks = Math.floor(totalRemainingDrinks / (perCombo * unitsPerOrder));
    if (maxCombosByDrinks < bySharedInsumoCap) {
      bySharedInsumoCap = maxCombosByDrinks;
      limitingInsumo = {
        idInsumo: null,
        nombre: "Bebidas disponibles para combo",
        unidadMedida: "und",
        stockVigente: totalRemainingDrinks,
        reservadoEnCarrito: 0,
        restante: totalRemainingDrinks
      };
    }
  }

  const effectiveSharedCap = bySharedInsumoCap === Infinity ? byBucketCap : Math.max(0, bySharedInsumoCap);
  const maxOrderable = Math.max(0, Math.min(byBucketCap, effectiveSharedCap));

  return {
    maxOrderable,
    rawStock,
    byBucketCap,
    bySharedInsumoCap: effectiveSharedCap,
    limitingInsumo: effectiveSharedCap < byBucketCap ? limitingInsumo : null,
    isSharedConstrained: effectiveSharedCap < byBucketCap
  };
}

/**
 * Detecta en vivo si el carrito actual supera el stock disponible de uno o más
 * insumos compartidos (útil solo cuando existe conflicto real, p. ej. carrito saturado
 * o recorte de inventario) y devuelve el mapeo exacto por ingrediente y por línea de producto.
 */
export function analyzeCartSharedConflicts(cart = [], catalogProducts = []) {
  const empty = {
    hasConflicts: false,
    conflicts: [],
    conflictsByLineKey: new Map(),
    affectedProducts: []
  };
  if (!Array.isArray(cart) || cart.length === 0) return empty;

  const index =
    catalogProducts && catalogProducts.productById && catalogProducts.insumoMap
      ? catalogProducts
      : buildCatalogInventoryIndex(catalogProducts);
  if (index.insumoMap.size === 0) return empty;

  const { usedByInsumo, contributorsByInsumo } = computeCartInsumoReservations(cart, index);
  const conflicts = [];
  const conflictsByLineKey = new Map();
  const affectedMap = new Map();

  for (const [insId, used] of usedByInsumo.entries()) {
    const meta = index.insumoMap.get(insId);
    if (!meta || !meta.controlarStock) continue;
    if (used <= meta.stockVigente + EPSILON) continue;

    const contributors = contributorsByInsumo.get(insId) || [];
    const productos = contributors.map((c) => ({
      lineKey: c.lineKey,
      productId: c.productId,
      nombre: c.varianteNombre ? `${c.nombre} (${c.varianteNombre})` : c.nombre,
      cantidad: c.cantidad,
      consumo: c.amount
    }));

    const conflictItem = {
      idInsumo: insId,
      insumoNombre: meta.nombre,
      unidad: meta.unidadMedida || "und",
      stockVigente: Number(meta.stockVigente.toFixed(2)),
      requerido: Number(used.toFixed(2)),
      exceso: Number((used - meta.stockVigente).toFixed(2)),
      productos
    };
    conflicts.push(conflictItem);

    for (const prod of productos) {
      if (!conflictsByLineKey.has(prod.lineKey)) {
        conflictsByLineKey.set(prod.lineKey, []);
      }
      conflictsByLineKey.get(prod.lineKey).push({
        idInsumo: insId,
        insumoNombre: meta.nombre,
        unidad: meta.unidadMedida || "und",
        stockVigente: conflictItem.stockVigente,
        requerido: conflictItem.requerido
      });

      const prevAff = affectedMap.get(prod.lineKey);
      if (prevAff) {
        prevAff.conflictIngredients.push(meta.nombre);
      } else {
        affectedMap.set(prod.lineKey, {
          lineKey: prod.lineKey,
          nombre: prod.nombre,
          cantidad: prod.cantidad,
          conflictIngredients: [meta.nombre]
        });
      }
    }
  }

  conflicts.sort((a, b) => (b.requerido / Math.max(0.01, b.stockVigente)) - (a.requerido / Math.max(0.01, a.stockVigente)));

  return {
    hasConflicts: conflicts.length > 0,
    conflicts,
    conflictsByLineKey,
    affectedProducts: Array.from(affectedMap.values())
  };
}

/**
 * Reconcilia automáticamente un carrito que excede el inventario real de insumos
 * compartidos (por ejemplo, tras restaurar un carrito saturado o recibir HTTP 409).
 * Garantiza que la suma de TODOS los insumos de las líneas resultantes sea <= stockVigente.
 */
export function reconcileCartToSharedInventory(cart = [], catalogProducts = [], generateCartItemIdFn = null) {
  if (!Array.isArray(cart) || cart.length === 0) {
    return { nextCart: [], adjustedCount: 0, removedCount: 0, changes: [] };
  }

  const index = buildCatalogInventoryIndex(catalogProducts);
  if (index.insumoMap.size === 0) {
    return { nextCart: [...cart], adjustedCount: 0, removedCount: 0, changes: [] };
  }

  const remainingByInsumo = new Map();
  for (const [insId, meta] of index.insumoMap.entries()) {
    remainingByInsumo.set(insId, meta.stockVigente);
  }

  const nextCart = [];
  const changes = [];
  let adjustedCount = 0;
  let removedCount = 0;

  // Listar bebidas elegibles del catálogo con su insumo para poder reasignar/ajustar bebidasDelCombo si hace falta
  const drinkProductsCatalog = Array.from(index.productById.values()).filter((p) => {
    if (!p) return false;
    const est = String(p.estado || "Activo").toLowerCase();
    if (est === "inactivo" || p.estado === 0 || Number(p.eliminado || 0) === 1) return false;
    const cat = String(p.categoria || "").toLowerCase();
    return Number(p.idCategoriaProducto) === 4 || /bebida|gaseos|refresco/.test(cat);
  });

  for (const line of cart) {
    if (!line) continue;
    const originalQty = Math.max(1, Math.floor(Number(line.cantidad || 1)));
    const is2x1 = Boolean(line.is2x1Promo);
    const unitsPerQty = is2x1 ? 2 : 1;

    const pid = line.idProducto ?? line.id;
    const catalogProd = index.productById.get(String(pid));
    if (!catalogProd || catalogProd.estado === "Inactivo" || catalogProd.estado === 0) {
      removedCount += 1;
      changes.push({ nombre: line.nombre, antes: originalQty, despues: 0, motivo: "No disponible" });
      continue;
    }

    const comboCfg = resolveComboDrinkConfig(catalogProd);
    const hasExplicitComboDrinks =
      Array.isArray(line.bebidasDelCombo) &&
      line.bebidasDelCombo.some((d) => Number(d?.idProducto || d?.id || 0) > 0 && Number(d?.cantidad || 0) > 0);

    const unitDemands = resolveItemUnitInsumoDemands(line, index, {
      excludeComboPlaceholderDrinks: hasExplicitComboDrinks || comboCfg.isComboWithDrinks
    });

    // Máximo permitido por insumos de receta del plato
    let maxFitQty = originalQty;
    for (const dm of unitDemands) {
      const rem = Math.max(0, remainingByInsumo.get(dm.idInsumo) ?? 0);
      const fitUnits = Math.floor((rem + EPSILON) / dm.perUnitQty);
      const fitOrders = Math.floor(fitUnits / unitsPerQty);
      maxFitQty = Math.min(maxFitQty, fitOrders);
    }

    // Máximo permitido por adiciones
    if (Array.isArray(line.adiciones) && line.adiciones.length > 0 && maxFitQty > 0) {
      for (const ad of line.adiciones) {
        const adId = Number(ad?.idAdicion || ad?.idInsumo || ad?.id || 0);
        const adQty = Math.max(1, Number(ad?.cantidad || 1));
        const insMeta = index.insumoMap.get(adId);
        if (!insMeta || !insMeta.controlarStock) continue;
        const rem = Math.max(0, remainingByInsumo.get(adId) ?? 0);
        const portionRaw = Number(ad.porcionMinimaCantidad || 0);
        const perAdd =
          portionRaw > 0
            ? convertRecipeToInsumoUnit(
                portionRaw,
                ad.porcionMinimaUnidad || ad.unidadMedida || insMeta.unidadMedida,
                insMeta.unidadMedida
              )
            : 1;
        const fitOrders = Math.floor((rem + EPSILON) / (perAdd * adQty));
        maxFitQty = Math.min(maxFitQty, fitOrders);
      }
    }

    // Máximo permitido por bebidas incluidas en combo (si requiere elección de bebida)
    let fittedComboDrinks = line.bebidasDelCombo;
    if (comboCfg.isComboWithDrinks && maxFitQty > 0) {
      const perCombo = comboCfg.requiredDrinksPerUnit || 1;
      const allowedSet =
        Array.isArray(comboCfg.bebidasPermitidas) && comboCfg.bebidasPermitidas.length > 0
          ? new Set(comboCfg.bebidasPermitidas.map((id) => Number(id)))
          : null;

      // Construir lista de bebidas disponibles en orden: primero las ya elegidas por el cliente, luego otras elegibles
      const preferredOrder = [];
      const seenDrinkIds = new Set();
      if (hasExplicitComboDrinks) {
        for (const cd of line.bebidasDelCombo) {
          const cid = Number(cd?.idProducto || cd?.id || 0);
          if (!cid || seenDrinkIds.has(cid)) continue;
          const dp = index.productById.get(String(cid));
          if (dp) {
            seenDrinkIds.add(cid);
            preferredOrder.push({ prod: dp, desired: Math.max(0, Math.floor(Number(cd.cantidad || 0))) });
          }
        }
      }
      for (const dp of drinkProductsCatalog) {
        const cid = Number(dp.idProducto ?? dp.id);
        if (seenDrinkIds.has(cid)) continue;
        if (allowedSet && !allowedSet.has(cid)) continue;
        seenDrinkIds.add(cid);
        preferredOrder.push({ prod: dp, desired: Infinity });
      }

      // Calcular cuántas bebidas totales quedan disponibles en inventario
      const drinkSlots = preferredOrder.map(({ prod, desired }) => {
        const dDemands = resolveItemUnitInsumoDemands(prod, index, { excludeComboPlaceholderDrinks: false });
        let avail = Math.max(0, Number(prod.stock || 0));
        for (const dm of dDemands) {
          const rem = Math.max(0, remainingByInsumo.get(dm.idInsumo) ?? 0);
          avail = Math.min(avail, Math.floor((rem + EPSILON) / dm.perUnitQty));
        }
        return { prod, demands: dDemands, avail, desired };
      });

      const totalDrinksAvail = drinkSlots.reduce((s, slot) => s + slot.avail, 0);
      const maxByDrinks = Math.floor(totalDrinksAvail / perCombo);
      maxFitQty = Math.min(maxFitQty, maxByDrinks);

      if (maxFitQty > 0) {
        let needed = maxFitQty * perCombo;
        const picked = [];
        // Primera pasada: respetar bebidas elegidas por el cliente hasta su disponibilidad
        for (const slot of drinkSlots) {
          if (needed <= 0) break;
          if (!Number.isFinite(slot.desired) || slot.desired <= 0) continue;
          const take = Math.min(needed, slot.avail, slot.desired);
          if (take > 0) {
            picked.push({
              idProducto: Number(slot.prod.idProducto ?? slot.prod.id),
              nombre: slot.prod.nombre,
              cantidad: take,
              slot
            });
            slot.avail -= take;
            needed -= take;
          }
        }
        // Segunda pasada: completar faltantes con cualquier bebida elegible disponible
        for (const slot of drinkSlots) {
          if (needed <= 0) break;
          if (slot.avail <= 0) continue;
          const take = Math.min(needed, slot.avail);
          if (take > 0) {
            const existingPick = picked.find(
              (p) => p.idProducto === Number(slot.prod.idProducto ?? slot.prod.id)
            );
            if (existingPick) {
              existingPick.cantidad += take;
            } else {
              picked.push({
                idProducto: Number(slot.prod.idProducto ?? slot.prod.id),
                nombre: slot.prod.nombre,
                cantidad: take,
                slot
              });
            }
            slot.avail -= take;
            needed -= take;
          }
        }
        fittedComboDrinks = picked.map(({ idProducto, nombre, cantidad }) => ({
          idProducto,
          nombre,
          cantidad
        }));
      }
    }

    if (maxFitQty <= 0) {
      removedCount += 1;
      changes.push({ nombre: line.nombre, antes: originalQty, despues: 0, motivo: "Insumos agotados en otros ítems" });
      continue;
    }

    // Descontar del pool remanente
    const finalKitchenUnits = maxFitQty * unitsPerQty;
    for (const dm of unitDemands) {
      const rem = remainingByInsumo.get(dm.idInsumo) ?? 0;
      remainingByInsumo.set(dm.idInsumo, Math.max(0, rem - dm.perUnitQty * finalKitchenUnits));
    }

    if (Array.isArray(fittedComboDrinks) && fittedComboDrinks.length > 0) {
      for (const cd of fittedComboDrinks) {
        const dp = index.productById.get(String(cd.idProducto));
        if (!dp) continue;
        const dDemands = resolveItemUnitInsumoDemands(dp, index, { excludeComboPlaceholderDrinks: false });
        for (const dm of dDemands) {
          const rem = remainingByInsumo.get(dm.idInsumo) ?? 0;
          remainingByInsumo.set(dm.idInsumo, Math.max(0, rem - dm.perUnitQty * Number(cd.cantidad || 0)));
        }
      }
    }

    if (Array.isArray(line.adiciones) && line.adiciones.length > 0) {
      for (const ad of line.adiciones) {
        const adId = Number(ad?.idAdicion || ad?.idInsumo || ad?.id || 0);
        const adQty = Math.max(1, Number(ad?.cantidad || 1));
        const insMeta = index.insumoMap.get(adId);
        if (!insMeta || !insMeta.controlarStock) continue;
        const portionRaw = Number(ad.porcionMinimaCantidad || 0);
        const perAdd =
          portionRaw > 0
            ? convertRecipeToInsumoUnit(
                portionRaw,
                ad.porcionMinimaUnidad || ad.unidadMedida || insMeta.unidadMedida,
                insMeta.unidadMedida
              )
            : 1;
        const rem = remainingByInsumo.get(adId) ?? 0;
        remainingByInsumo.set(adId, Math.max(0, rem - perAdd * adQty * maxFitQty));
      }
    }

    let nextObs = line.observaciones || line.observacion || "";
    if (Array.isArray(fittedComboDrinks) && fittedComboDrinks.length > 0) {
      nextObs = formatComboDrinksObservation(nextObs, fittedComboDrinks);
    } else if (hasExplicitComboDrinks && maxFitQty < originalQty) {
      const perCombo = comboCfg.requiredDrinksPerUnit || 1;
      const curTotal = line.bebidasDelCombo.reduce((s, d) => s + Number(d.cantidad || 0), 0);
      const targetTotal = maxFitQty * perCombo;
      if (curTotal > targetTotal) {
        fittedComboDrinks = trimComboDrinksList(line.bebidasDelCombo, curTotal - targetTotal);
        nextObs = formatComboDrinksObservation(nextObs, fittedComboDrinks);
      }
    }

    const updatedLine = {
      ...line,
      cantidad: maxFitQty,
      cantidadCocina: finalKitchenUnits,
      ...(fittedComboDrinks !== undefined ? { bebidasDelCombo: fittedComboDrinks } : {}),
      ...(nextObs !== (line.observaciones || line.observacion || "")
        ? { observacion: nextObs, observaciones: nextObs }
        : {})
    };
    if (typeof generateCartItemIdFn === "function") {
      updatedLine.cartItemId = generateCartItemIdFn(updatedLine);
    }

    if (maxFitQty !== originalQty) {
      adjustedCount += 1;
      changes.push({ nombre: line.nombre, antes: originalQty, despues: maxFitQty, motivo: "Ajustado al stock compartido" });
    }
    nextCart.push(updatedLine);
  }

  return { nextCart, adjustedCount, removedCount, changes };
}

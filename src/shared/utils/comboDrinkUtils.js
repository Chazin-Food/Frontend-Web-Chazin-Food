import { detectDrinkSizeIdFromItem } from "./drinkVariantUtils.js";

/**
 * Utilidades centralizadas para:
 *  1) Stock separado por tamaño de bebida (400ml/base vs 1.5L vs 2.5L).
 *  2) Detección y disponibilidad real de combos/productos con bebidas incluidas gratis.
 *  3) Reserva de bebidas incluidas dentro del carrito y actualización limpia de notas.
 */

const LARGE_DRINK_SIZES = new Set(["1.5L", "2.5L"]);

/**
 * Resuelve la clave de bucket de stock de un producto o ítem del carrito.
 * - Las bebidas familiares (1.5L y 2.5L) tienen stock independiente de la presentación base (400ml/500ml/600ml).
 * - Los platos de comida y presentaciones base comparten el bucket `prod:<id>`.
 *
 * @param {object|number|string} itemOrProdId
 * @param {object|null} [hint]
 * @returns {string}
 */
export function getItemStockBucketKey(itemOrProdId, hint = null) {
  if (itemOrProdId === null || itemOrProdId === undefined) return "";

  const isObj = typeof itemOrProdId === "object";
  const prodId = isObj
    ? (itemOrProdId.idProducto ?? itemOrProdId.productoId ?? itemOrProdId.id)
    : itemOrProdId;
  if (prodId === null || prodId === undefined || prodId === "") return "";

  const probe = isObj
    ? (hint ? { ...itemOrProdId, ...hint } : itemOrProdId)
    : (hint ? { idProducto: prodId, ...hint } : null);

  if (probe) {
    const explicitSize = String(probe.sizeId || probe.drinkSizeId || "").trim();
    if (LARGE_DRINK_SIZES.has(explicitSize)) {
      return `prod:${prodId}::size:${explicitSize}`;
    }

    const nameText = `${probe.nombre || ""} ${probe.varianteNombre || ""} ${probe.label || ""}`;
    const isLikelyDrink = Boolean(
      probe.isDrink ||
      Number(probe.idCategoriaProducto ?? probe.categoria ?? 0) === 4 ||
      /gaseosa|coca|postob|pepsi|colombiana|sprite|quatro|cuatro|agua\s+cristal|manzana|uva|naranja|1[.,]5\s*l|2[.,]5\s*l/i.test(nameText)
    ) && !/hamburguesa|perro|salchipapa|combo|\+\s*bebida|\+\s*gaseosa/i.test(String(probe.nombre || ""));

    if (isLikelyDrink && !probe.esVarianteBase) {
      const detectedSize = detectDrinkSizeIdFromItem(probe);
      if (LARGE_DRINK_SIZES.has(detectedSize)) {
        return `prod:${prodId}::size:${detectedSize}`;
      }
    }
  }

  return `prod:${prodId}`;
}

/**
 * Resuelve si un producto es un combo / producto que incluye bebidas gratis obligatorias.
 *
 * @param {object|null|undefined} producto
 * @returns {{ isComboWithDrinks: boolean, requiredDrinksPerUnit: number, bebidasPermitidas: Array }}
 */
export function resolveComboDrinkConfig(producto) {
  if (!producto || typeof producto !== "object") {
    return { isComboWithDrinks: false, requiredDrinksPerUnit: 0, bebidasPermitidas: [] };
  }

  if (producto.isComboWithDrinks && Number(producto.requiredDrinksPerUnit) > 0) {
    return {
      isComboWithDrinks: true,
      requiredDrinksPerUnit: Math.max(1, Math.floor(Number(producto.requiredDrinksPerUnit))),
      bebidasPermitidas: Array.isArray(producto.bebidasPermitidas) ? producto.bebidasPermitidas : []
    };
  }

  let raw = producto.configuracionCombo;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = null;
    }
  }
  if (raw && typeof raw === "object" && raw.esCombo !== undefined) {
    const isCombo = Boolean(raw.esCombo);
    const cant = isCombo ? Math.max(1, Math.floor(Number(raw.cantidadBebidas) || 1)) : 0;
    return {
      isComboWithDrinks: isCombo && cant > 0,
      requiredDrinksPerUnit: cant,
      bebidasPermitidas: Array.isArray(raw.bebidasPermitidas) ? raw.bebidasPermitidas : []
    };
  }

  const pLower = String(producto.nombre || "").toLowerCase();
  const cLower = String(producto.categoria || producto.categoriaNombre || "").toLowerCase();
  const dLower = String(producto.descripcion || "").toLowerCase();

  const isCombo =
    cLower.includes("combo") ||
    pLower.includes("combo") ||
    pLower.includes("+ bebida") ||
    pLower.includes("+bebida") ||
    pLower.includes("con bebida") ||
    pLower.includes("+ gaseosa") ||
    pLower.includes("+gaseosa") ||
    pLower.includes("con gaseosa") ||
    dLower.includes("+ gaseosa") ||
    dLower.includes("+ bebida") ||
    dLower.includes("bebida a elección") ||
    dLower.includes("bebida a eleccion") ||
    dLower.includes("gaseosa a elección") ||
    dLower.includes("gaseosa a eleccion");

  if (!isCombo) {
    return { isComboWithDrinks: false, requiredDrinksPerUnit: 0, bebidasPermitidas: [] };
  }

  let cant = 1;
  if (pLower.includes("familiar") || pLower.includes("4 personas") || pLower.includes("4 pers")) {
    cant = 4;
  } else if (
    pLower.includes("pareja") ||
    pLower.includes("amigos") ||
    pLower.includes("2 personas") ||
    pLower.includes("duo") ||
    pLower.includes("dúo")
  ) {
    cant = 2;
  }

  return {
    isComboWithDrinks: true,
    requiredDrinksPerUnit: cant,
    bebidasPermitidas: []
  };
}

/**
 * Calcula cuántas botellas base (400ml/600ml) de una bebida ya están reservadas
 * como bebidas incluidas gratis dentro de combos actualmente en el carrito.
 *
 * @param {Array} cartItems
 * @param {number|string} drinkProdId
 * @param {string|null} [excludeLineId]
 * @returns {number}
 */
export function getReservedComboDrinkQty(cartItems = [], drinkProdId, excludeLineId = null) {
  if (!Array.isArray(cartItems) || !drinkProdId) return 0;
  let total = 0;
  for (const line of cartItems) {
    if (!line) continue;
    if (
      excludeLineId &&
      (line.cartItemId === excludeLineId || line.uiLineId === excludeLineId)
    ) {
      continue;
    }
    const comboDrinks = Array.isArray(line.bebidasDelCombo) ? line.bebidasDelCombo : [];
    for (const cd of comboDrinks) {
      const cdId = cd?.idProducto ?? cd?.id;
      if (String(cdId) === String(drinkProdId)) {
        total += Math.max(0, Math.floor(Number(cd?.cantidad || 0)));
      }
    }
  }
  return total;
}

/**
 * Calcula las unidades reservadas en el carrito para un bucket de stock exacto.
 * - Para el bucket base `prod:<id>`, incluye tanto líneas directas del mismo bucket
 *   como reservas de bebidas incluidas en combos (`bebidasDelCombo`).
 * - Para buckets `prod:<id>::size:1.5L` y `prod:<id>::size:2.5L`, solo cuenta líneas
 *   de ese mismo tamaño familiar (nunca mezcla 400ml ni combos).
 *
 * @param {Array} cartItems
 * @param {object|number|string} targetOrProdId
 * @param {{ hint?: object|null, excludeLineId?: string|null, getUnits?: (item: object) => number }} [opts]
 * @returns {number}
 */
export function getBucketReservedUnitsInCart(cartItems = [], targetOrProdId, opts = {}) {
  if (!Array.isArray(cartItems) || targetOrProdId === null || targetOrProdId === undefined) return 0;
  const { hint = null, excludeLineId = null, getUnits } = opts;
  const targetKey = getItemStockBucketKey(targetOrProdId, hint);
  if (!targetKey) return 0;

  const lineUnitsFn =
    typeof getUnits === "function"
      ? getUnits
      : (it) => {
          const q = Math.max(0, Number(it?.cantidad || 0));
          return it?.is2x1Promo ? q * 2 : q;
        };

  let reserved = 0;
  for (const it of cartItems) {
    if (!it) continue;
    if (
      excludeLineId &&
      (it.cartItemId === excludeLineId || it.uiLineId === excludeLineId)
    ) {
      continue;
    }
    if (getItemStockBucketKey(it) === targetKey) {
      reserved += lineUnitsFn(it);
    }
  }

  // Las bebidas gratis de combo consumen únicamente del bucket base (400ml/600ml), nunca de 1.5L o 2.5L
  if (!targetKey.includes("::size:")) {
    const prodId = targetKey.replace(/^prod:/, "");
    reserved += getReservedComboDrinkQty(cartItems, prodId, excludeLineId);
  }

  return reserved;
}

/**
 * Calcula el stock disponible restante de una bebida base (400ml/600ml) elegible para combo,
 * descontando tanto las botellas directas de 400ml en carrito como las reservadas en otros combos
 * (excluyendo las presentaciones independientes de 1.5L y 2.5L).
 *
 * @param {object} drink
 * @param {Array} cartItems
 * @param {{ excludeLineId?: string|null }} [opts]
 * @returns {number}
 */
export function getDrinkRemainingStock(drink, cartItems = [], { excludeLineId = null } = {}) {
  if (!drink) return 0;
  const isInactive =
    drink.estado === 0 || drink.estado === "Inactivo" || drink.estado === false || Boolean(drink.agotado);
  if (isInactive) return 0;
  const dId = drink.idProducto ?? drink.id;
  const rawStock = Math.max(0, Math.floor(Number(drink.stock ?? drink.stockActual ?? 0)));
  if (rawStock <= 0) return 0;
  const reserved = getBucketReservedUnitsInCart(cartItems, dId, {
    hint: { esVarianteBase: true },
    excludeLineId
  });
  return Math.max(0, rawStock - reserved);
}

/**
 * Evalúa la disponibilidad real de un combo frente a las bebidas elegibles en inventario y carrito.
 *
 * @param {object} comboProd
 * @param {Array} allBebidas
 * @param {Array} cartItems
 * @param {{ excludeLineId?: string|null }} [opts]
 */
export function getComboDrinkAvailability(comboProd, allBebidas = [], cartItems = [], { excludeLineId = null } = {}) {
  const cfg = resolveComboDrinkConfig(comboProd);
  if (!cfg.isComboWithDrinks) {
    return {
      ...cfg,
      eligibleDrinks: [],
      totalAvailableDrinks: Infinity,
      maxCombosByDrinks: Infinity,
      drinksExhausted: false
    };
  }

  const baseList = Array.isArray(allBebidas) ? allBebidas : [];
  const filteredByAllowlist =
    cfg.bebidasPermitidas.length > 0
      ? baseList.filter((b) =>
          cfg.bebidasPermitidas.some((allowedId) => String(allowedId) === String(b.idProducto ?? b.id))
        )
      : baseList;

  const eligibleDrinks = filteredByAllowlist.map((b) => ({
    ...b,
    remainingStock: getDrinkRemainingStock(b, cartItems, { excludeLineId })
  }));

  const totalAvailableDrinks = eligibleDrinks.reduce((sum, b) => sum + b.remainingStock, 0);
  const maxCombosByDrinks =
    cfg.requiredDrinksPerUnit > 0
      ? Math.floor(totalAvailableDrinks / cfg.requiredDrinksPerUnit)
      : Infinity;

  return {
    ...cfg,
    eligibleDrinks,
    totalAvailableDrinks,
    maxCombosByDrinks,
    drinksExhausted: maxCombosByDrinks <= 0
  };
}

/**
 * Fusiona dos listas de bebidas incluidas de combo sumando cantidades por idProducto.
 */
export function mergeComboDrinksList(existingDrinks = [], addedDrinks = []) {
  const map = new Map();
  for (const list of [existingDrinks, addedDrinks]) {
    if (!Array.isArray(list)) continue;
    for (const d of list) {
      if (!d) continue;
      const key = String(d.idProducto ?? d.id ?? d.nombre);
      const qty = Math.max(0, Math.floor(Number(d.cantidad || 0)));
      if (qty <= 0) continue;
      const prev = map.get(key);
      if (prev) {
        map.set(key, { ...prev, cantidad: prev.cantidad + qty });
      } else {
        map.set(key, {
          id: d.id ?? d.idProducto,
          idProducto: d.idProducto ?? d.id,
          nombre: d.nombre || "Bebida",
          cantidad: qty,
          imagen: d.imagen || "",
          precio: Number(d.precio || 0)
        });
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Recorta `removeCount` unidades de bebidas incluidas desde el final de la lista (al disminuir cantidad del combo).
 */
export function trimComboDrinksList(existingDrinks = [], removeCount = 0) {
  let toRemove = Math.max(0, Math.floor(Number(removeCount || 0)));
  if (toRemove <= 0 || !Array.isArray(existingDrinks)) return Array.isArray(existingDrinks) ? existingDrinks : [];
  const copy = existingDrinks.map((d) => ({ ...d, cantidad: Math.max(0, Math.floor(Number(d.cantidad || 0))) }));
  for (let i = copy.length - 1; i >= 0 && toRemove > 0; i--) {
    const take = Math.min(copy[i].cantidad, toRemove);
    copy[i].cantidad -= take;
    toRemove -= take;
  }
  return copy.filter((d) => d.cantidad > 0);
}

/**
 * Actualiza el segmento "Bebidas combo: ..." dentro de la observación de cocina sin duplicarlo.
 */
export function formatComboDrinksObservation(currentObs = "", bebidasDelCombo = []) {
  const parts = String(currentObs || "")
    .split("•")
    .map((p) => p.trim())
    .filter((p) => p && !/^bebidas?\s+combo\s*:/i.test(p));

  const validDrinks = (Array.isArray(bebidasDelCombo) ? bebidasDelCombo : []).filter(
    (d) => d && Number(d.cantidad || 0) > 0
  );
  if (validDrinks.length > 0) {
    const summary = validDrinks.map((d) => `${d.cantidad}x ${d.nombre}`).join(", ");
    parts.unshift(`Bebidas combo: ${summary}`);
  }
  return parts.join(" • ");
}

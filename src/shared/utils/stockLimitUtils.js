/**
 * Utilidades compartidas para cálculo estricto de stock disponible,
 * consumo real en cocina (incluyendo promociones 2x1) y alertas al usuario.
 */

/**
 * Determina si un evento promocional corresponde a una oferta 2x1 ("paga 1 y lleva 2").
 * @param {object|null|undefined} evt
 * @returns {boolean}
 */
export function is2x1PromoEvent(evt) {
  if (!evt || typeof evt !== "object") return false;
  return Boolean(
    evt.tipo === "PROMOCION_2X1" ||
    evt.tipoEvento === "PROMOCION_2X1" ||
    String(evt.nombreEvento || evt.nombre || "").toLowerCase().includes("2x1") ||
    String(evt.descripcion || "").toLowerCase().includes("lleva 2") ||
    String(evt.descripcion || "").toLowerCase().includes("paga 1")
  );
}

/**
 * Calcula las unidades físicas consumidas en cocina para una línea del carrito o pedido.
 * @param {object|null|undefined} item
 * @returns {number}
 */
export function getLineKitchenUnits(item) {
  const qty = Math.max(0, Number(item?.cantidad || 0));
  if (qty <= 0) return 0;
  return Boolean(item?.is2x1Promo) ? qty * 2 : qty;
}

/**
 * Calcula el máximo de unidades pedibles dado el stock bruto y las unidades ya reservadas.
 * @param {{ rawStock?: number, reservedKitchenUnits?: number, is2x1Promo?: boolean }} params
 * @returns {number}
 */
export function getOrderableStockLimit({
  rawStock = 0,
  reservedKitchenUnits = 0,
  is2x1Promo = false
} = {}) {
  const availableRaw = Math.max(
    0,
    Math.floor(Number(rawStock || 0)) - Math.max(0, Number(reservedKitchenUnits || 0))
  );
  return is2x1Promo ? Math.floor(availableRaw / 2) : availableRaw;
}

/**
 * Genera el mensaje claro de alerta cuando la cantidad solicitada supera el stock disponible.
 * @param {{ productName?: string, attemptedQty?: number|null, maxOrderableQty?: number, is2x1Promo?: boolean }} params
 * @returns {string}
 */
export function buildStockLimitMessage({
  productName = "este producto",
  attemptedQty = null,
  maxOrderableQty = 0,
  is2x1Promo = false
} = {}) {
  const safeLimit = Math.max(0, Math.floor(Number(maxOrderableQty || 0)));
  if (safeLimit <= 0) {
    return `No es posible pedir "${productName}" porque no hay la cantidad requerida en stock en este momento.`;
  }
  const unitWord = safeLimit === 1 ? "unidad disponible" : "unidades disponibles";
  const promoNote = is2x1Promo
    ? " (promoción 2x1: cada unidad consume 2 en cocina)"
    : "";
  if (attemptedQty && Number(attemptedQty) > safeLimit) {
    return `No es posible pedir ${attemptedQty} unidades porque solo hay ${safeLimit} ${unitWord} de "${productName}"${promoNote}.`;
  }
  return `No es posible pedir más unidades porque solo hay ${safeLimit} ${unitWord} de "${productName}"${promoNote}.`;
}

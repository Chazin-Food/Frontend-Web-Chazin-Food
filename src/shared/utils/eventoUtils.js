/**
 * Helpers puros y tokens de diseño unificados para eventos en Chazin Food.
 * Paleta oficial de Eventos: Vinotinto / Carmesí Chazin (#881337 / #9F1239) sobre acentos #D9383A y #0F172A (sin naranja).
 */
export const EVENT_UI_THEME = {
  solidBg: "bg-[#881337] hover:bg-[#9F1239] text-white",
  gradient: "bg-gradient-to-r from-[#881337] via-[#9F1239] to-[#D9383A] text-white",
  pillSolid: "bg-[#881337] text-white border border-rose-300/35 shadow-sm",
  pillSoft: "bg-rose-50 dark:bg-rose-950/55 text-[#881337] dark:text-rose-200 border border-[#9F1239]/30 dark:border-rose-700/60",
  cardFrame: "border-[#9F1239]/45 ring-1 ring-[#9F1239]/15 dark:border-rose-500/50 hover:border-[#881337] dark:hover:border-rose-400",
  topAccentStripe: "bg-gradient-to-r from-[#0F172A] via-[#881337] to-[#D9383A]",
  iconBox: "bg-gradient-to-br from-[#881337] to-[#9F1239] text-white",
  panelBox: "bg-rose-50/75 dark:bg-rose-950/35 border-[#9F1239]/25 dark:border-rose-800/55",
  accentText: "text-[#881337] dark:text-rose-300"
};

export const formatTipoEvento = (tipo) => {
  if (!tipo) return "Evento Activo";
  const str = String(tipo).trim();
  const lower = str.toLowerCase();
  if (lower.includes("insumo") || lower.includes("topping")) {
    return "Topping Extra";
  }
  if (lower === "edicion_limitada") return "Edición Limitada";
  if (lower === "combo_especial") return "Combo Especial";
  if (lower === "promocion_2x1") return "Promoción 2x1";
  if (lower === "descuento_general" || lower === "descuento") return "Descuento";
  return str;
};

/**
 * Extrae y normaliza los toppings/insumos de cortesía asociados a un evento.
 * Tolera JSON strings, arrays y objetos individuales.
 */
export const parseEventoInsumos = (evtOrRaw) => {
  if (!evtOrRaw) return [];
  const raw = (typeof evtOrRaw === "object" && !Array.isArray(evtOrRaw) && ("insumosAsociados" in evtOrRaw || "insumos" in evtOrRaw))
    ? (evtOrRaw.insumosAsociados ?? evtOrRaw.insumos)
    : evtOrRaw;

  if (!raw) return [];

  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
      else if (parsed && typeof parsed === "object") list = [parsed];
    } catch {
      return [];
    }
  } else if (typeof raw === "object") {
    list = [raw];
  }

  return list
    .filter((item) => item && typeof item === "object" && (item.nombre || item.idInsumo || item.id))
    .map((item) => {
      const idVal = item.idInsumo ?? item.id ?? null;
      const unidadVal = String(item.unidadMedida || item.unidad || "und").trim() || "und";
      const cantNum = Number(item.cantidad);
      const cantidad = Number.isFinite(cantNum) && cantNum > 0 ? cantNum : 1;
      return {
        id: idVal,
        idInsumo: idVal,
        nombre: String(item.nombre || "Topping extra").trim(),
        cantidad,
        unidad: unidadVal,
        unidadMedida: unidadVal
      };
    });
};

export const formatEventoToppingItem = (item, includeQuantity = true) => {
  if (!item) return "";
  const nombre = String(item.nombre || "Topping extra").trim();
  if (!includeQuantity) return nombre;
  const qty = Number(item.cantidad) > 0 ? Number(item.cantidad) : 1;
  const unit = String(item.unidadMedida || item.unidad || "und").trim() || "und";
  return `${nombre} (${qty} ${unit})`;
};

export const formatEventoToppingsText = (evtOrInsumos, includeQuantity = true) => {
  const list = parseEventoInsumos(evtOrInsumos);
  if (list.length === 0) return "";
  return list.map((item) => formatEventoToppingItem(item, includeQuantity)).join(" + ");
};

export const isToppingEvento = (evt) => {
  if (!evt) return false;
  const tipoLow = String(evt.tipoEvento || evt.tipo || "").toLowerCase();
  return (
    tipoLow.includes("insumo") ||
    tipoLow.includes("topping") ||
    parseEventoInsumos(evt).length > 0
  );
};

/**
 * Normaliza el tipo de evento a una clave canónica para agrupar productos que
 * comparten el mismo tipo promocional aunque pertenezcan a eventos distintos.
 */
export const normalizeTipoEventoKey = (tipo) => {
  const clean = String(tipo || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!clean) return "";
  if (clean.includes("insumo") || clean.includes("topping")) return "topping_extra";
  if (clean.includes("2x1")) return "promocion_2x1";
  if (clean.includes("combo")) return "combo_especial";
  if (clean.includes("edicion") || clean.includes("especial")) return "edicion_limitada";
  if (clean.includes("promoci") && clean.includes("precio")) return "promocion_precio";
  if (clean.includes("descuento")) return "descuento";
  return clean.replace(/\s+/g, "_");
};

/**
 * Extrae el arreglo normalizado de `productosAsociados` de un evento.
 */
export const parseEventoProductosAsociados = (evtOrRaw) => {
  if (!evtOrRaw) return [];
  const raw =
    typeof evtOrRaw === "object" && !Array.isArray(evtOrRaw) && "productosAsociados" in evtOrRaw
      ? evtOrRaw.productosAsociados
      : evtOrRaw;
  if (!raw) return [];

  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  }
  return list.filter((item) => item && typeof item === "object" && (item.idProducto || item.id || item.nombre));
};

const isCatalogProductActive = (p) => {
  if (!p) return false;
  if (p.eliminado === 1 || p.eliminado === "1" || p.eliminado === true) return false;
  if (p.estado === "Inactivo" || p.estado === 0 || p.estado === "0" || p.estado === false) return false;
  return true;
};

const computeEventPromoForProduct = (prodObj, evtObj, assocItem = null) => {
  const basePrice = Number(prodObj?.precio || 0);
  const assocPrice = Number(assocItem?.precioPromocional || assocItem?.nuevoPrecio || 0);
  const evtPrice = assocPrice > 0 ? assocPrice : Number(evtObj?.nuevoPrecio || 0);
  const rawDesc =
    assocItem?.descuento !== undefined && assocItem?.descuento !== null
      ? Number(assocItem.descuento)
      : Number(evtObj?.descuento || 0);

  let promoPrice = basePrice;
  if (evtPrice > 0) {
    promoPrice = evtPrice;
  } else if (rawDesc > 0 && basePrice > 0) {
    promoPrice = Math.round(basePrice * (1 - rawDesc / 100));
  }

  const discountPercent =
    basePrice > 0 && promoPrice < basePrice
      ? Math.round(((basePrice - promoPrice) / basePrice) * 100)
      : rawDesc > 0
        ? Math.round(rawDesc)
        : 0;

  return {
    basePrice,
    promoPrice,
    discountPercent
  };
};

/**
 * Resuelve los productos relacionados al evento actual o al mismo tipo de evento
 * (excluyendo el producto actual e ítems inactivos/eliminados), priorizando
 * primero los integrantes del mismo evento y luego otros del mismo `tipoEvento`.
 */
export const resolveSameEventTypeProducts = ({
  currentProduct,
  currentEvent,
  productosList = [],
  isEventActiveFn = null,
  nowMs = Date.now()
} = {}) => {
  if (!currentProduct || !currentEvent) return [];

  const currentProdId = Number(currentProduct.id || currentProduct.idProducto || 0);
  const currentEventId = Number(currentEvent.idEvento || currentEvent.id || 0);
  const currentTypeKey = normalizeTipoEventoKey(currentEvent.tipoEvento || currentEvent.tipo);

  const hasCatalog = Array.isArray(productosList) && productosList.length > 0;
  const catalogById = new Map();
  if (hasCatalog) {
    for (const p of productosList) {
      const pid = Number(p?.id || p?.idProducto || 0);
      if (!pid || !isCatalogProductActive(p)) continue;
      catalogById.set(pid, p);
    }
  }

  const results = [];
  const seenProdIds = new Set();
  if (currentProdId) seenProdIds.add(currentProdId);

  const pushMatch = ({ prodObj, matchedEvent, assocItem = null, sameEvent = false }) => {
    const pid = Number(prodObj?.id || prodObj?.idProducto || 0);
    if (!pid || seenProdIds.has(pid)) return;
    seenProdIds.add(pid);

    const { basePrice, promoPrice, discountPercent } = computeEventPromoForProduct(prodObj, matchedEvent, assocItem);
    const tipoRaw = matchedEvent?.tipoEvento || matchedEvent?.tipo || currentEvent?.tipoEvento || currentEvent?.tipo;
    const stockVal = prodObj?.stock !== undefined ? Number(prodObj.stock) : null;

    results.push({
      id: pid,
      idProducto: pid,
      nombre: String(prodObj.nombre || assocItem?.nombre || "Producto").trim(),
      categoria:
        typeof prodObj.categoria === "string"
          ? prodObj.categoria
          : prodObj.categoriaNombre || prodObj.categoria?.nombre || "",
      precio: basePrice,
      promoPrice,
      discountPercent,
      sameEvent,
      eventName: matchedEvent?.nombreEvento || matchedEvent?.nombre || currentEvent?.nombre || "",
      tipoLabel: formatTipoEvento(tipoRaw),
      agotado: Boolean(prodObj?.agotado || (stockVal !== null && stockVal <= 0)),
      producto: prodObj
    });
  };

  // 1. Integrantes directos declarados en `productosAsociados` del evento actual
  const asociados = parseEventoProductosAsociados(currentEvent);
  for (const assoc of asociados) {
    const pid = Number(assoc.idProducto || assoc.id || 0);
    if (!pid || seenProdIds.has(pid)) continue;
    const catalogProd = catalogById.get(pid);
    if (hasCatalog && !catalogProd) continue;
    const fallbackProd = catalogProd || {
      id: pid,
      idProducto: pid,
      nombre: assoc.nombre || "Producto",
      precio: Number(assoc.precioPromocional || assoc.nuevoPrecio || 0),
      eventos: [currentEvent]
    };
    pushMatch({ prodObj: fallbackProd, matchedEvent: currentEvent, assocItem: assoc, sameEvent: true });
  }

  // 2. Producto principal del evento si difiere del producto actual
  const mainEvtProdId = Number(currentEvent.idProducto || currentEvent.producto?.idProducto || currentEvent.producto?.id || 0);
  if (mainEvtProdId && !seenProdIds.has(mainEvtProdId)) {
    const catalogProd = catalogById.get(mainEvtProdId);
    if (catalogProd || (!hasCatalog && currentEvent.producto)) {
      pushMatch({
        prodObj: catalogProd || currentEvent.producto,
        matchedEvent: currentEvent,
        sameEvent: true
      });
    }
  }

  // 3. Otros productos del catálogo pertenecientes al mismo evento o al mismo tipoEvento activo
  if (hasCatalog) {
    const sameEventQueue = [];
    const sameTypeQueue = [];

    for (const prod of catalogById.values()) {
      const pid = Number(prod.id || prod.idProducto || 0);
      if (!pid || seenProdIds.has(pid)) continue;

      const prodEvents = Array.isArray(prod.eventos) ? prod.eventos : [];
      const activeEvents = prodEvents.filter((ev) => {
        if (!ev) return false;
        if (typeof isEventActiveFn === "function") return isEventActiveFn(ev, nowMs);
        return ev.estado === undefined || ev.estado === 1 || ev.estado === true || ev.estado === "Activo";
      });
      if (activeEvents.length === 0) continue;

      const exactEventMatch =
        currentEventId > 0
          ? activeEvents.find((ev) => Number(ev.idEvento || ev.id || 0) === currentEventId)
          : null;
      if (exactEventMatch) {
        sameEventQueue.push({ prodObj: prod, matchedEvent: exactEventMatch, sameEvent: true });
        continue;
      }

      if (currentTypeKey) {
        const sameTypeMatch = activeEvents.find(
          (ev) => normalizeTipoEventoKey(ev.tipoEvento || ev.tipo) === currentTypeKey
        );
        if (sameTypeMatch) {
          sameTypeQueue.push({ prodObj: prod, matchedEvent: sameTypeMatch, sameEvent: false });
        }
      }
    }

    for (const entry of sameEventQueue) pushMatch(entry);
    for (const entry of sameTypeQueue) pushMatch(entry);
  }

  return results;
};


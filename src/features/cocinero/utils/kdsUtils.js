import { sanitizeBrandProductName } from "../../../shared/utils/brandUtils.js";

function getColombiaDateISOLocal(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Bogota",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(d);
    const y = parts.find((p) => p.type === "year")?.value || "";
    const m = parts.find((p) => p.type === "month")?.value || "";
    const day = parts.find((p) => p.type === "day")?.value || "";
    return y && m && day ? `${y}-${m}-${day}` : "";
  } catch {
    return "";
  }
}

function evaluateSemaphoreLocal(minutes, targetMin = 12) {
  const safeTarget = Number(targetMin) > 0 ? Number(targetMin) : 12;
  if (minutes <= safeTarget) return "fresh";
  if (minutes <= safeTarget + 5) return "warning";
  return "critical";
}

const FOOD_KEYWORDS = [
  "hamburguesa",
  "burger",
  "perro",
  "hot dog",
  "salchipapa",
  "combo",
  "papa",
  "papas chazin",
  "casco",
  "espiral",
  "chili",
  "tocineta",
  "arepa",
  "patacon",
  "patacón",
  "sanduche",
  "sánduche",
  "sandwich",
  "alitas",
  "nuggets",
  "pollo",
  "carne",
  "chorizo",
  "suizo",
  "choriperro",
  "desgranado",
  "mazorcada",
  "wrap",
  "taco",
  "burrito",
  "nachos",
  "picada",
  "costilla",
  "empanada"
];

const DRINK_KEYWORDS = [
  "gaseosa",
  "coca-cola",
  "coca cola",
  "postobón",
  "postobon",
  "pepsi",
  "colombiana",
  "manzana",
  "uva",
  "naranja",
  "quatro",
  "sprite",
  "7up",
  "seven up",
  "fanta",
  "premio",
  "ginger",
  "bretaña",
  "bretana",
  "agua",
  "cristal",
  "brisa",
  "manantial",
  "hato",
  "jugo",
  "hit",
  "limonada",
  "malteada",
  "té ",
  "te ",
  "fuze",
  "mr tea",
  "hatsu",
  "cerveza",
  "soda",
  "bebida",
  "botella",
  "lata"
];

function escapeRegExp(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeCmp(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Determina si un ítem de comanda es una bebida fría/embotellada (estación barra/empaque)
 * en lugar de un platillo de cocina caliente (parrilla/freidora).
 */
export function isKitchenDrinkItem(item) {
  if (!item) return false;
  const cat = normalizeCmp(
    typeof item === "string"
      ? ""
      : item.categoria || item.categoriaNombre || item.categoriaProducto || ""
  );
  if (cat.includes("bebida") || cat.includes("gaseosa") || cat.includes("refresco")) {
    return true;
  }

  const rawName = typeof item === "string" ? item : item.nombre || item.platilloNombre || "";
  const lower = normalizeCmp(rawName);
  if (!lower) return false;

  // Los combos o platos de comida que mencionan una bebida siguen siendo cocina caliente
  if (FOOD_KEYWORDS.some((kw) => lower.includes(normalizeCmp(kw)))) {
    return false;
  }
  return DRINK_KEYWORDS.some((kw) => lower.includes(normalizeCmp(kw)));
}

/**
 * Limpia el nombre de un platillo evitando variantes repetidas como:
 * "Hamburguesa Clásica Chazin (Jitomate) (Jitomate)" -> { baseName: "Hamburguesa Clásica Chazin", variantLabel: "Jitomate" }
 * "Hamburguesa Clásica Chazin (Doble Carne (300g)) (Doble Carne (300g))" -> baseName + variantLabel limpio
 */
export function parseKdsProductName(prod) {
  let rawName = sanitizeBrandProductName(
    String(prod?.nombre || prod?.platilloNombre || "Platillo").trim()
  );
  const explicitVariant =
    prod?.varianteNombre && !prod?.esVarianteBase
      ? sanitizeBrandProductName(String(prod.varianteNombre).trim())
      : "";

  // 1. Eliminar repeticiones consecutivas idénticas entre paréntesis al final: "(X) (X)" -> "(X)"
  rawName = rawName.replace(/\s*(\([^()]*(?:\([^()]*\)[^()]*)*\))\s*\1\s*$/i, " $1").trim();

  let baseName = rawName;
  let variantLabel = explicitVariant;

  // 2. Si viene variante explícita y ya está anexada al final de rawName como "(variante)", separarla una sola vez
  if (explicitVariant) {
    const parenPattern = new RegExp(`(?:\\s*\\(${escapeRegExp(explicitVariant)}\\))+\\s*$`, "i");
    if (parenPattern.test(baseName)) {
      baseName = baseName.replace(parenPattern, "").trim();
    } else {
      // Fallback tolerante a acentos / espacios
      const tailMatch = baseName.match(/\s*\(([^()]+(?:\([^()]*\)[^()]*)?)\)\s*$/);
      if (tailMatch && normalizeCmp(tailMatch[1]) === normalizeCmp(explicitVariant)) {
        baseName = baseName.slice(0, tailMatch.index).trim();
      }
    }
  } else {
    // 3. Si NO vino varianteNombre explícita pero el nombre tiene "(Variante)" no-tamaño en platillo
    const tailMatch = baseName.match(/\s*\(([^()]+(?:\([^()]*\)[^()]*)?)\)\s*$/);
    if (tailMatch) {
      const candidate = tailMatch[1].trim();
      const candLower = normalizeCmp(candidate);
      const isSizeOnly = /^\d+\s*(ml|l|lt|litro|litros|g|gr|oz)\b/i.test(candLower);
      if (!isSizeOnly && candidate.length >= 2 && candidate.length <= 45) {
        const prefix = baseName.slice(0, tailMatch.index).trim();
        if (prefix.length >= 3) {
          baseName = prefix;
          variantLabel = candidate;
        }
      }
    }
  }

  // Limpiar cualquier doble paréntesis residual
  baseName = baseName.replace(/\s{2,}/g, " ").trim();
  variantLabel = variantLabel.replace(/\s{2,}/g, " ").trim();

  const fullDisplayName = variantLabel ? `${baseName} (${variantLabel})` : baseName;

  return {
    baseName: baseName || rawName,
    variantLabel,
    fullDisplayName
  };
}

/**
 * Convierte cantidades técnicas en kg/L decimales a unidades operativas de cocina (g / ml).
 * También separa etiquetas como "(Ajuste Variante)" para evitar truncamientos en chips.
 * Ej: "0.03 kg" -> { display: "30 g", isVariantAdjustment: false }
 * Ej: "0.6 kg (Ajuste Variante)" -> { display: "600 g", isVariantAdjustment: true }
 */
export function formatKitchenIngredientQty(rawQty) {
  const str = String(rawQty ?? "").trim();
  if (!str) return { display: "", isVariantAdjustment: false };

  const isVariantAdjustment = /\(\s*ajuste\s+variante\s*\)/i.test(str);
  const cleaned = str.replace(/\s*\(\s*ajuste\s+variante\s*\)\s*/gi, "").trim();

  const match = cleaned.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(kg|kilo|kilos|kilogramo|kilogramos|l|lt|litro|litros|g|gr|gramo|gramos|ml|und|unidad|unidades|u|porci[oó]n|porciones)?\b(.*)$/i);
  if (!match) {
    return { display: cleaned, isVariantAdjustment };
  }

  const num = parseFloat(match[1].replace(",", "."));
  const rawUnit = (match[2] || "").toLowerCase();
  const trailing = (match[3] || "").trim();

  if (!Number.isFinite(num)) {
    return { display: cleaned, isVariantAdjustment };
  }

  const fmtNum = (val) => {
    const rounded = Math.round(val * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  };

  if (["kg", "kilo", "kilos", "kilogramo", "kilogramos"].includes(rawUnit)) {
    if (Math.abs(num) > 0 && Math.abs(num) < 1) {
      const grams = Math.round(num * 1000);
      return {
        display: `${grams} g${trailing ? ` ${trailing}` : ""}`,
        isVariantAdjustment
      };
    }
    return {
      display: `${fmtNum(num)} kg${trailing ? ` ${trailing}` : ""}`,
      isVariantAdjustment
    };
  }

  if (["l", "lt", "litro", "litros"].includes(rawUnit)) {
    if (Math.abs(num) > 0 && Math.abs(num) < 1) {
      const ml = Math.round(num * 1000);
      return {
        display: `${ml} ml${trailing ? ` ${trailing}` : ""}`,
        isVariantAdjustment
      };
    }
    return {
      display: `${fmtNum(num)} L${trailing ? ` ${trailing}` : ""}`,
      isVariantAdjustment
    };
  }

  if (["g", "gr", "gramo", "gramos"].includes(rawUnit)) {
    return {
      display: `${fmtNum(num)} g${trailing ? ` ${trailing}` : ""}`,
      isVariantAdjustment
    };
  }

  if (["u", "und", "unidad", "unidades"].includes(rawUnit)) {
    return {
      display: `${fmtNum(num)} und${trailing ? ` ${trailing}` : ""}`,
      isVariantAdjustment
    };
  }

  return { display: cleaned, isVariantAdjustment };
}

/**
 * Escala la cantidad de un ingrediente de ficha técnica por el número de porciones de la comanda.
 * Ej: ("0.18 kg", 3) -> { display: "540 g", isVariantAdjustment: false }
 * Ej: ("1 und", 2) -> { display: "2 und", isVariantAdjustment: false }
 */
export function scaleKitchenIngredientQty(rawQty, multiplier = 1) {
  const safeMult = Number(multiplier);
  if (!Number.isFinite(safeMult) || safeMult <= 1) {
    return formatKitchenIngredientQty(rawQty);
  }

  const str = String(rawQty ?? "").trim();
  if (!str) return { display: "", isVariantAdjustment: false };

  const isVariantAdjustment = /\(\s*ajuste\s+variante\s*\)/i.test(str);
  const cleaned = str.replace(/\s*\(\s*ajuste\s+variante\s*\)\s*/gi, "").trim();

  const match = cleaned.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(kg|kilo|kilos|kilogramo|kilogramos|l|lt|litro|litros|g|gr|gramo|gramos|ml|und|unidad|unidades|u|porci[oó]n|porciones)?\b(.*)$/i);
  if (!match) {
    return { display: cleaned, isVariantAdjustment };
  }

  const baseNum = parseFloat(match[1].replace(",", "."));
  const rawUnit = (match[2] || "").toLowerCase();
  const trailing = (match[3] || "").trim();

  if (!Number.isFinite(baseNum)) {
    return { display: cleaned, isVariantAdjustment };
  }

  const scaled = baseNum * safeMult;
  const fmtNum = (val) => {
    const rounded = Math.round(val * 100) / 100;
    return String(rounded);
  };

  if (["g", "gr", "gramo", "gramos"].includes(rawUnit) && Math.abs(scaled) >= 1000) {
    return {
      display: `${fmtNum(scaled / 1000)} kg${trailing ? ` ${trailing}` : ""}`,
      isVariantAdjustment
    };
  }

  if (rawUnit === "ml" && Math.abs(scaled) >= 1000) {
    return {
      display: `${fmtNum(scaled / 1000)} L${trailing ? ` ${trailing}` : ""}`,
      isVariantAdjustment
    };
  }

  const recomposed = `${scaled}${rawUnit ? ` ${rawUnit}` : ""}${trailing ? ` ${trailing}` : ""}`;
  const formatted = formatKitchenIngredientQty(recomposed);
  return {
    display: formatted.display,
    isVariantAdjustment: isVariantAdjustment || formatted.isVariantAdjustment
  };
}

/**
 * Convierte menciones decimales de kg/L dentro de textos cortos de variante a g/ml.
 * Ej: "▲ Carne de Res Molida 80/20: 0.3 kg" -> "▲ Carne de Res Molida 80/20: 300 g"
 */
export function formatInlineKitchenUnits(text) {
  if (!text || typeof text !== "string") return text || "";
  return text.replace(
    /\b(0[.,]\d+)\s*(kg|kilos?|kilogramos?|l|lt|litros?)\b/gi,
    (full, numStr, unit) => {
      const n = parseFloat(numStr.replace(",", "."));
      if (!Number.isFinite(n) || n <= 0 || n >= 1) return full;
      const lower = unit.toLowerCase();
      if (lower.startsWith("k")) return `${Math.round(n * 1000)} g`;
      return `${Math.round(n * 1000)} ml`;
    }
  );
}

/**
 * Deduplica textos de especificaciones repetidos (separados por "•", "|", ";" o saltos de línea).
 */
export function dedupeSpecifications(...sources) {
  const seen = new Set();
  const parts = [];

  for (const src of sources) {
    if (!src || typeof src !== "string") continue;
    const chunks = src.split(/\s*[•|\n]\s*/);
    for (const chunk of chunks) {
      const trimmed = chunk.trim();
      if (!trimmed) continue;
      const key = normalizeCmp(trimmed).replace(/[.]+$/, "");
      if (!key || seen.has(key)) continue;
      seen.add(key);
      parts.push(trimmed);
    }
  }

  return parts.join(" • ");
}

/**
 * Limpia la nota individual de un platillo retirando fragmentos ya representados
 * en badges dedicados (ej. "SIN TOMATE..." o "¡PROMO 2×1! ...") para que el cocinero
 * lea solo instrucciones reales de cocción/empaque ("Término 3/4", "Salsas aparte").
 */
export function cleanKitchenItemNote(rawNote, { productName = "", removedIngredients = [] } = {}) {
  if (!rawNote || typeof rawNote !== "string") return "";
  let trimmed = rawNote.trim();

  if (
    trimmed.startsWith("{") ||
    trimmed.startsWith("[") ||
    trimmed.includes('"horario"') ||
    trimmed.includes('"codigoPedido"') ||
    trimmed.includes('"tipoEntrega"')
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      const sub = parsed.especificaciones || parsed.nota || parsed.observaciones || "";
      return cleanKitchenItemNote(sub, { productName, removedIngredients });
    } catch {
      return "";
    }
  }

  const normProd = normalizeCmp(productName);
  const normRemoved = (Array.isArray(removedIngredients) ? removedIngredients : [])
    .map((r) => normalizeCmp(r))
    .filter(Boolean);

  // Separar cláusulas por "•" o "|" o ";"
  const segments = trimmed
    .split(/\s*(?:•|\||;)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  const kept = [];
  const seen = new Set();

  for (const seg of segments) {
    const cleanSeg = seg.replace(/^["'“”]+|["'“”]+$/g, "").trim();
    const normSeg = normalizeCmp(cleanSeg);
    if (!normSeg) continue;

    // Ignorar placeholders genéricos
    if (
      ["sin observaciones", "ninguna", "ninguno", "n/a", "null", "mesa", "en local"].includes(normSeg)
    ) {
      continue;
    }

    // Ignorar repetición del nombre del producto o resumen de adiciones "(+ ...)"
    if (normProd && (normSeg === normProd || normSeg.startsWith(`${normProd} (`))) {
      continue;
    }
    if (normSeg.startsWith("(+") || normSeg.startsWith("( +") || normSeg.startsWith("+")) {
      continue;
    }

    // Ignorar banner de promo 2x1 ya mostrado como badge rojo vino dedicado
    if (/promo\s*2\s*[x×]\s*1|2\s*[x×]\s*1.*pagada/i.test(cleanSeg)) {
      continue;
    }

    // Si la cláusula es únicamente "Sin <ingrediente>" ya presente en removedIngredients, evitar redundancia
    if (normRemoved.length > 0 && /^sin\s+/i.test(normSeg)) {
      const withoutSin = normSeg.replace(/^sin\s+/i, "").trim();
      const alreadyShown = normRemoved.some(
        (rem) =>
          rem === withoutSin ||
          rem.includes(withoutSin) ||
          withoutSin.includes(rem)
      );
      if (alreadyShown) continue;
    }

    if (!seen.has(normSeg)) {
      seen.add(normSeg);
      kept.push(cleanSeg);
    }
  }

  return kept.join(" · ");
}

/**
 * Extrae las adiciones de un platillo con nombre limpio y cantidad.
 */
export function normalizeKitchenAdditions(adiciones = []) {
  if (!Array.isArray(adiciones)) return [];
  return adiciones
    .map((ad) => {
      if (typeof ad === "object" && ad !== null) {
        let name = String(ad.nombre || ad.nombreAdicion || "Adición").trim();
        let qty = Number(ad.cantidad) || 1;
        const mPrefix = name.match(/^\+?\s*(\d+)\s*x\s*(.+)$/i);
        const mSuffix = name.match(/^(.+?)\s*\(?x?(\d+)\)?$/i);
        if (mPrefix) {
          qty = parseInt(mPrefix[1], 10) || qty;
          name = mPrefix[2].trim();
        } else if (mSuffix && /\bx\s*\d+|\(\s*x?\d+\s*\)$/i.test(name)) {
          name = mSuffix[1].trim();
          qty = parseInt(mSuffix[2], 10) || qty;
        }
        return { name: name.replace(/^\+\s*/, ""), qty: qty > 0 ? qty : 1 };
      }
      const str = String(ad || "").trim().replace(/^\+\s*/, "");
      if (!str) return null;
      const mPrefix = str.match(/^(\d+)\s*x\s*(.+)$/i);
      if (mPrefix) {
        return { qty: parseInt(mPrefix[1], 10) || 1, name: mPrefix[2].trim() };
      }
      return { name: str, qty: 1 };
    })
    .filter((a) => a && a.name);
}

/**
 * Extrae de forma consolidada y sin duplicados la lista de ingredientes removidos de un platillo
 * (desde ingredientesRemovidos, receta.ingredientes omitidos o cláusulas explícitas "Sin ..." en observaciones).
 */
export function extractRemovedIngredients(prod) {
  const seen = new Set();
  const out = [];

  const IGNORED_SIN_PHRASES = new Set([
    "observaciones",
    "observacion",
    "novedad",
    "novedades",
    "comentarios",
    "comentario",
    "cambios",
    "cambio",
    "notas",
    "nota",
    "costo",
    "cargo",
    "problema",
    "problemas"
  ]);

  const fromList = Array.isArray(prod?.ingredientesRemovidos)
    ? prod.ingredientesRemovidos.map((r) => String(r || "").trim()).filter(Boolean)
    : [];

  const fromRecipe = Array.isArray(prod?.receta?.ingredientes)
    ? prod.receta.ingredientes
        .filter((ing) => ing?.omitido)
        .map((ing) =>
          String(ing.nombre || "")
            .replace(/^[+🔄]\s*/, "")
            .replace(/\s*\(OMITIR.*\)\s*$/i, "")
            .trim()
        )
        .filter(Boolean)
    : [];

  // También capturar cláusulas explícitas "Sin <ingrediente>" escritas en la observación libre del plato
  const fromObs = [];
  const rawObs = prod?.observaciones || prod?.observacion || prod?.nota || "";
  if (typeof rawObs === "string" && rawObs.trim() && !rawObs.trim().startsWith("{")) {
    const clauses = rawObs.split(/\s*(?:•|\||;|,|\n)\s*/);
    for (const clause of clauses) {
      const m = clause.trim().match(/^sin\s+([a-záéíóúñü0-9][a-záéíóúñü0-9\s/-]{1,36})$/i);
      if (!m) continue;
      const candidate = m[1].trim();
      const normCand = normalizeCmp(candidate);
      if (!normCand || IGNORED_SIN_PHRASES.has(normCand)) continue;
      // Evitar frases largas que no son ingredientes (ej. "sin que se derrame...")
      if (candidate.split(/\s+/).length > 4) continue;
      fromObs.push(candidate);
    }
  }

  for (const name of [...fromList, ...fromRecipe, ...fromObs]) {
    const key = normalizeCmp(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }

  return out;
}

/**
 * Analiza todas las alertas críticas de una comanda (exclusiones SIN..., cambios de ingredientes
 * de variante y notas/términos de cocción) para que siempre se vean en el tablero principal.
 */
export function extractOrderCriticalAlerts(pedido) {
  const items = Array.isArray(pedido?.productos) ? pedido.productos : [];
  const removedSeen = new Set();
  const removedAll = [];
  const itemFlags = [];
  let dishesWithAlerts = 0;

  for (const prod of items) {
    const { baseName } = parseKdsProductName(prod);
    const removed = extractRemovedIngredients(prod);
    const cambios = Array.isArray(prod?.varianteCambios) ? prod.varianteCambios : [];
    const rawObs = prod?.observaciones || prod?.observacion || prod?.nota || prod?.especificaciones || "";
    const note = cleanKitchenItemNote(rawObs, {
      productName: baseName,
      removedIngredients: removed
    });

    const hasAlert = removed.length > 0 || cambios.length > 0 || Boolean(note);
    if (hasAlert) dishesWithAlerts += 1;

    for (const rem of removed) {
      const k = normalizeCmp(rem);
      if (k && !removedSeen.has(k)) {
        removedSeen.add(k);
        removedAll.push(rem);
      }
    }

    itemFlags.push({
      hasAlert,
      hasRemoval: removed.length > 0,
      hasChanges: cambios.length > 0,
      hasNote: Boolean(note)
    });
  }

  return {
    removedAll,
    dishesWithAlerts,
    itemFlags
  };
}

/**
 * Resuelve canal operativo según regla de negocio de Chazin Food (solo "En Mesa" o "Domicilio")
 * y origen (POS / WEB) de una comanda.
 */
export function resolveOrderChannelInfo(ped) {
  const rawTipo = String(ped?.tipo || ped?.tipoEntrega || "").toLowerCase();
  const rawMesa = String(ped?.mesa || "").toLowerCase();
  const rawVenta = String(ped?.tipoVenta || "").toLowerCase();
  const rawOrigen = String(ped?.origen || "").toUpperCase();

  const isDelivery =
    rawTipo.includes("domicilio") || rawVenta.includes("domicilio") || rawMesa.includes("domicilio");

  let channelKey = "mesa";
  let badgeLabel = "En Mesa";

  if (isDelivery) {
    channelKey = "domicilio";
    badgeLabel = "Domicilio";
  } else {
    const cleanMesa = String(ped?.mesa || "").trim();
    const lowerMesa = cleanMesa.toLowerCase();
    const isGenericMesa =
      !cleanMesa ||
      ["en local", "mesa", "en mesa", "para llevar", "llevar", "recoger", "mostrador"].includes(lowerMesa) ||
      lowerMesa.includes("llevar") ||
      lowerMesa.includes("recoger");
    if (!isGenericMesa) {
      badgeLabel = lowerMesa.startsWith("mesa") ? cleanMesa : `Mesa ${cleanMesa}`;
    }
  }

  const isOnline = rawOrigen === "ONLINE" || (!rawOrigen && isDelivery);
  const originLabel = isOnline ? "WEB" : "POS";

  return {
    channelKey, // "mesa" | "domicilio"
    isDelivery,
    isMesa: channelKey === "mesa",
    badgeLabel,
    originLabel
  };
}

/**
 * Ordenamiento estricto FIFO para tablero KDS:
 * - Las comandas activas ("En Preparación" / "En Cola") siempre van primero ordenadas
 *   estrictamente por Turno ascendente (#1, #2, #3...) y fecha más antigua primero.
 * - Las comandas ya marcadas "Listo" se ubican al final para no desplazar al Turno #1.
 */
export function sortOrdersFIFO(orders = []) {
  const list = Array.isArray(orders) ? [...orders] : [];

  const getRankGroup = (p) => {
    const isListo = p?.estado === "Listo" || p?.estadoEntrega === "LISTO";
    return isListo ? 1 : 0;
  };

  const getPriorityNum = (p) => {
    const num = Number(p?.prioridad);
    return Number.isFinite(num) && num > 0 ? num : Number.MAX_SAFE_INTEGER;
  };

  const getTimestamp = (p) => {
    const raw = p?.fechaVenta || p?.fecha || p?.fechaCreacion;
    if (!raw) return Number.MAX_SAFE_INTEGER;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
  };

  return list.sort((a, b) => {
    const groupDiff = getRankGroup(a) - getRankGroup(b);
    if (groupDiff !== 0) return groupDiff;

    const prioDiff = getPriorityNum(a) - getPriorityNum(b);
    if (prioDiff !== 0) return prioDiff;

    const timeDiff = getTimestamp(a) - getTimestamp(b);
    if (timeDiff !== 0) return timeDiff;

    return Number(a?.id || a?.idVenta || 0) - Number(b?.id || b?.idVenta || 0);
  });
}

/**
 * Estima el peso visual relativo de una tarjeta de comanda para equilibrar columnas
 * y evitar huecos blancos verticales debajo de tarjetas cortas.
 */
function estimateOrderCardWeight(order, maxCompactItems = 6) {
  const items = Array.isArray(order?.productos) ? order.productos : [];
  const visible = items.slice(0, maxCompactItems);
  let weight = 3; // cabecera + footer
  for (const prod of visible) {
    weight += 1.6;
    if (Array.isArray(prod?.adiciones) && prod.adiciones.length > 0) weight += 0.6;
    if (Array.isArray(prod?.ingredientesRemovidos) && prod.ingredientesRemovidos.length > 0) weight += 0.6;
    if (prod?.observaciones || prod?.observacion || prod?.nota) weight += 0.5;
  }
  if (items.length > maxCompactItems) weight += 1;
  if (order?.observacionCocina || order?.observaciones) weight += 0.8;
  return weight;
}

/**
 * Distribuye comandas ordenadas en FIFO dentro de N columnas flex independientes:
 * - La primera fila visual SIEMPRE respeta FIFO de izquierda a derecha (#1 col 0, #2 col 1, #3 col 2...).
 * - Las siguientes comandas se apilan inmediatamente en la columna más corta disponible,
 *   eliminando por completo los huecos blancos debajo de tarjetas pequeñas.
 */
export function distributeOrdersIntoFifoColumns(orders = [], columnCount = 3) {
  const safeCols = Math.max(1, Math.min(4, Math.floor(Number(columnCount) || 1)));
  const columns = Array.from({ length: safeCols }, () => []);
  const heights = Array.from({ length: safeCols }, () => 0);

  const list = Array.isArray(orders) ? orders : [];
  list.forEach((order, idx) => {
    let targetCol = 0;
    if (idx < safeCols) {
      // Primera fila estrictamente FIFO de izquierda a derecha
      targetCol = idx;
    } else {
      // Siguientes filas: columna con menor altura acumulada (desempate por izquierda)
      let minHeight = heights[0];
      targetCol = 0;
      for (let c = 1; c < safeCols; c += 1) {
        if (heights[c] < minHeight) {
          minHeight = heights[c];
          targetCol = c;
        }
      }
    }
    columns[targetCol].push(order);
    heights[targetCol] += estimateOrderCardWeight(order);
  });

  return columns;
}

/**
 * Calcula la clave canónica de agrupación para el Totalizador Batch (All-Day)
 * evitando duplicados de variante y unificando variantes iguales.
 */
export function getKdsBatchKey(prod) {
  const { fullDisplayName } = parseKdsProductName(prod);
  return normalizeCmp(fullDisplayName);
}

/**
 * Calcula cronómetro en vivo (MM:SS) y nivel semafórico SLA en tiempo real para una comanda.
 */
export function getLiveKitchenTimer(order, nowMs = Date.now(), isListo = false, resolvedTimings = null) {
  const timings = resolvedTimings || {};
  const formattedTime = timings.horaPedido || order?.horaInicio || "12:00 PM";
  const targetMin = Number(timings.tiempoMinutos) > 0 ? Number(timings.tiempoMinutos) : 12;

  const rawDate = order?.fechaVenta || order?.fecha;
  const orderColDate = timings.fechaColombia || (rawDate ? getColombiaDateISOLocal(rawDate) : "");
  const todayColDate = getColombiaDateISOLocal(new Date(nowMs));
  const esDeHoy = timings.esDeHoy !== undefined ? timings.esDeHoy : (!orderColDate || orderColDate === todayColDate);

  let datePrefix = "";
  if (!esDeHoy && orderColDate) {
    const yesterdayCol = getColombiaDateISOLocal(new Date(nowMs - 86400000));
    if (orderColDate === yesterdayCol) {
      datePrefix = "Ayer";
    } else {
      const meses = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
      const parts = orderColDate.split("-");
      if (parts.length === 3) {
        const mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
        datePrefix = `${parseInt(parts[2], 10)} ${meses[mIdx]}`;
      } else {
        datePrefix = orderColDate;
      }
    }
  }

  if (isListo) {
    const readyTime = timings.horaListo || timings.horaEstado || formattedTime;
    return {
      timerText: readyTime || "Listo",
      subLabel: datePrefix ? `${datePrefix} · Listo` : "Listo para entrega",
      exactTime: readyTime,
      targetMin,
      targetPrep: timings.tiempoPreparacion || `${targetMin} min`,
      elapsedSeconds: 0,
      slaPct: 100,
      level: "completed",
      isCompleted: true,
      isPastDay: Boolean(datePrefix)
    };
  }

  const refIso =
    order?.estado === "En Preparación" && order?.fechaInicioPreparacion
      ? order.fechaInicioPreparacion
      : order?.fechaVenta || order?.fecha || order?.fechaCambioEstado;
  const refDate = refIso ? new Date(refIso) : null;

  if (!refDate || Number.isNaN(refDate.getTime())) {
    return {
      timerText: "00:00",
      subLabel: formattedTime,
      exactTime: formattedTime,
      targetMin,
      targetPrep: timings.tiempoPreparacion || `${targetMin} min`,
      elapsedSeconds: 0,
      slaPct: 0,
      level: "fresh",
      isCompleted: false,
      isPastDay: false
    };
  }

  const diffSec = Math.max(0, Math.floor((nowMs - refDate.getTime()) / 1000));
  const totalMin = Math.floor(diffSec / 60);
  const remSec = diffSec % 60;
  const hours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  const days = Math.floor(hours / 24);
  const pad = (n) => String(n).padStart(2, "0");

  // Comanda de días anteriores (ej. pendiente atrasada de ayer)
  if (days > 0 || datePrefix) {
    return {
      timerText: `${datePrefix || `${days}d`} · ${formattedTime}`,
      subLabel: `Atrasada · Meta ${targetMin}m`,
      exactTime: formattedTime,
      targetMin,
      targetPrep: timings.tiempoPreparacion || `${targetMin} min`,
      elapsedSeconds: diffSec,
      slaPct: 100,
      level: "critical",
      isCompleted: false,
      isPastDay: true
    };
  }

  // Hoy, más de 1 hora
  if (hours > 0) {
    return {
      timerText: `${hours}h ${pad(remMin)}m`,
      subLabel: `${formattedTime} · Meta ${targetMin}m`,
      exactTime: formattedTime,
      targetMin,
      targetPrep: timings.tiempoPreparacion || `${targetMin} min`,
      elapsedSeconds: diffSec,
      slaPct: 100,
      level: "critical",
      isCompleted: false,
      isPastDay: false
    };
  }

  const semLevel = evaluateSemaphoreLocal(totalMin, targetMin);
  const slaPct = Math.min(100, Math.round((diffSec / (targetMin * 60)) * 100));

  return {
    timerText: `${pad(totalMin)}:${pad(remSec)}`,
    subLabel: `${formattedTime} · Meta ${targetMin}m`,
    exactTime: formattedTime,
    targetMin,
    targetPrep: timings.tiempoPreparacion || `${targetMin} min`,
    elapsedSeconds: diffSec,
    slaPct,
    level: semLevel, // "fresh" | "warning" | "critical"
    isCompleted: false,
    isPastDay: false
  };
}

function parseQtyToBaseUnit(rawQty) {
  const cleaned = String(rawQty ?? "")
    .replace(/\s*\(\s*ajuste\s+variante\s*\)\s*/gi, "")
    .trim();
  const match = cleaned.match(
    /^([+-]?\d+(?:[.,]\d+)?)\s*(kg|kilo|kilos|kilogramo|kilogramos|l|lt|litro|litros|g|gr|gramo|gramos|ml|und|unidad|unidades|u|porci[oó]n|porciones)?\b/i
  );
  if (!match) return null;
  const num = parseFloat(match[1].replace(",", "."));
  if (!Number.isFinite(num) || num <= 0) return null;

  const u = (match[2] || "").toLowerCase();
  if (["kg", "kilo", "kilos", "kilogramo", "kilogramos"].includes(u)) {
    return { family: "mass", value: num * 1000, unit: "g" };
  }
  if (["g", "gr", "gramo", "gramos"].includes(u)) {
    return { family: "mass", value: num, unit: "g" };
  }
  if (["l", "lt", "litro", "litros"].includes(u)) {
    return { family: "volume", value: num * 1000, unit: "ml" };
  }
  if (u === "ml") {
    return { family: "volume", value: num, unit: "ml" };
  }
  if (["u", "und", "unidad", "unidades"].includes(u)) {
    return { family: "count", value: num, unit: "und" };
  }
  return { family: u || "other", value: num, unit: u || "und" };
}

function formatBaseUnitTotal(family, totalVal, fallbackUnit) {
  const fmt = (v) => String(Math.round(v * 100) / 100);
  if (family === "mass") {
    return totalVal >= 1000 ? `${fmt(totalVal / 1000)} kg` : `${fmt(totalVal)} g`;
  }
  if (family === "volume") {
    return totalVal >= 1000 ? `${fmt(totalVal / 1000)} L` : `${fmt(totalVal)} ml`;
  }
  if (family === "count") {
    return `${fmt(totalVal)} und`;
  }
  return `${fmt(totalVal)} ${fallbackUnit || "und"}`.trim();
}

/**
 * Consolida el Mise & Place total de toda una comanda (sumando gramajes de todos los
 * platillos por su cantidad, descontando ingredientes omitidos SIN..., totalizando
 * adiciones extra, exclusiones críticas, notas y bebidas para empaque).
 */
export function buildOrderMiseEnPlaceSummary(productos = [], resolveRecetaFn = null) {
  const ingredientMap = new Map();
  const additionMap = new Map();
  const exclusions = [];
  const notes = [];
  const drinks = [];

  (Array.isArray(productos) ? productos : []).forEach((prod, idx) => {
    if (!prod) return;
    const dishQty = Math.max(1, Number(prod.cantidad) || 1);
    const { baseName, variantLabel } = parseKdsProductName(prod);
    const dishLabel = variantLabel ? `${baseName} (${variantLabel})` : baseName;

    if (isKitchenDrinkItem(prod)) {
      drinks.push({ idx, qty: dishQty, name: dishLabel });
      return;
    }

    const removed = extractRemovedIngredients(prod);
    if (removed.length > 0) {
      exclusions.push({ idx, qty: dishQty, dishLabel, removed });
    }

    const rawObs = prod.observaciones || prod.observacion || prod.especificaciones || prod.nota || "";
    const cleanedNote = cleanKitchenItemNote(rawObs, {
      productName: baseName,
      removedIngredients: removed
    });
    if (cleanedNote) {
      notes.push({ idx, qty: dishQty, dishLabel, note: cleanedNote });
    }

    const adds = normalizeKitchenAdditions(prod.adiciones);
    adds.forEach((ad) => {
      const addKey = normalizeCmp(ad.name);
      if (!addKey) return;
      const totalAddQty = Math.max(1, Number(ad.qty) || 1) * dishQty;
      const existing = additionMap.get(addKey);
      if (existing) {
        existing.totalQty += totalAddQty;
        existing.dishCount += 1;
      } else {
        additionMap.set(addKey, {
          name: ad.name,
          totalQty: totalAddQty,
          dishCount: 1
        });
      }
    });

    const resolvedReceta = resolveRecetaFn ? resolveRecetaFn(prod, idx) : prod.receta;
    const ingList = Array.isArray(resolvedReceta?.ingredientes) ? resolvedReceta.ingredientes : [];

    ingList.forEach((ing) => {
      if (!ing) return;
      const isOmitted = Boolean(ing.omitido || ing.tipo === "REMOVIDO_CLIENTE");
      if (isOmitted) return;

      const cleanName = String(ing.nombre || "")
        .replace(/^[+🔄]\s*/, "")
        .replace(/\s*\((?:Variante|Reemplazo Variante|Ajuste Variante|OMITIR[^)]*)\)\s*$/gi, "")
        .trim();
      if (!cleanName) return;

      const parsed = parseQtyToBaseUnit(ing.cantidad);
      const family = parsed ? parsed.family : "raw";
      const key = `${normalizeCmp(cleanName)}::${family}`;
      const existing = ingredientMap.get(key);

      if (existing) {
        if (parsed && existing.numeric) {
          existing.totalVal += parsed.value * dishQty;
        }
        existing.dishLines += 1;
        existing.totalPortions += dishQty;
      } else {
        ingredientMap.set(key, {
          name: cleanName,
          family,
          unit: parsed?.unit || "",
          numeric: Boolean(parsed),
          totalVal: parsed ? parsed.value * dishQty : 0,
          rawFallback: formatKitchenIngredientQty(ing.cantidad).display || String(ing.cantidad || ""),
          dishLines: 1,
          totalPortions: dishQty
        });
      }
    });
  });

  const ingredients = Array.from(ingredientMap.values())
    .map((item) => ({
      name: item.name,
      displayQty: item.numeric
        ? formatBaseUnitTotal(item.family, item.totalVal, item.unit)
        : item.totalPortions > 1
          ? `${item.totalPortions}× ${item.rawFallback}`
          : item.rawFallback,
      dishLines: item.dishLines,
      totalPortions: item.totalPortions
    }))
    .sort((a, b) => b.totalPortions - a.totalPortions || a.name.localeCompare(b.name, "es"));

  const additions = Array.from(additionMap.values()).sort(
    (a, b) => b.totalQty - a.totalQty || a.name.localeCompare(b.name, "es")
  );

  return {
    ingredients,
    additions,
    exclusions,
    notes,
    drinks
  };
}

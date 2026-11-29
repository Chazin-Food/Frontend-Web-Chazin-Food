/**
 * Motor dinámico de validación y resolución de insumos en observaciones de cocina (Frontend).
 *
 * Trabaja directamente contra los insumos reales cargados de las fichas técnicas / BD
 * (incluyendo cualquier insumo nuevo que se agregue en el futuro), sin listas fijas
 * de ingredientes. Valida mayúsculas, minúsculas, tildes, plurales y evita texto basura.
 */

import { isEssentialIngredient } from "./ingredientUtils.js";

const STOP_WORDS = new Set([
  "el", "la", "los", "las", "un", "una", "unos", "unas",
  "de", "del", "al", "en", "a", "con", "para", "por",
  "favor", "porfa", "porfis", "porfi", "gracias", "pls", "please",
  "tampoco", "absolutamente", "nada", "muy", "mas", "menos",
  "todo", "toda", "todos", "todas", "esto", "esta", "ese", "esa",
  "plato", "platos", "hamburguesa", "hamburguesas", "perro", "perros",
  "salchipapa", "salchipapas", "comida", "pedido", "orden", "unidad", "unidades"
]);

const NON_REMOVAL_MODIFIER_WORDS = new Set([
  "aparte", "extra", "extras", "adicional", "adicionales", "mas", "doble",
  "poco", "poca", "poquito", "poquita", "bastante", "mucho", "mucha",
  "bien", "termino", "cocida", "cocido", "asada", "asado", "dorada", "dorado", "tostada", "tostado",
  "dejar", "porteria", "timbre", "llamar", "avisar", "tocar", "entregar",
  "apartamento", "apto", "torre", "casa", "calle", "carrera", "piso", "edificio", "bloque", "unidad",
  "partir", "cortar", "mitad", "caliente", "frio", "fria", "hielo", "vaso", "vasos",
  "pitillo", "pajilla", "cubiertos", "servilleta", "servilletas", "bolsa", "bolsas", "empaque",
  "regalo", "llevar", "mesa", "recoger", "domicilio", "urgente", "rapido"
]);

const ALLOWED_NON_INSUMO_REMOVAL_PHRASES = new Set([
  "sal", "sal adicional", "sal extra", "mucha sal",
  "picante", "aji", "chile",
  "hielo", "azucar", "gas", "lactosa", "gluten",
  "pitillo", "pitillos", "pajilla", "pajillas", "popote", "popotes", "sorbete",
  "cubiertos", "cubierto", "tenedor", "cuchara", "cuchillo",
  "servilleta", "servilletas",
  "bolsa", "bolsas", "empaque", "empaque especial", "caja", "icopor",
  "factura", "recibo", "tirilla",
  "timbre", "tocar timbre", "tocar el timbre", "llamar", "llamada", "golpear",
  "observaciones", "observacion", "notas", "nota", "cambios", "cambio", "comentarios", "comentario",
  "adiciones", "adicionales", "extras", "toppings",
  "iva", "costo", "domicilio", "envio", "grasa", "aceite"
]);

const SYNONYM_GROUPS = [
  ["tocineta", "bacon", "tocino"],
  ["mayonesa", "mayo"],
  ["bbq", "barbecue", "barbacoa"],
  ["pepinillo", "pickle"],
  ["champinon", "hongo"],
  ["maiz", "choclo", "maicito"],
  ["ketchup", "catsup"],
  ["cebolla", "onion"],
  ["tomate", "tomato"],
  ["lechuga", "lettuce"],
  ["queso", "cheese"],
  ["aguacate", "avocado"]
];

const SYNONYM_MAP = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const w of group) {
    SYNONYM_MAP.set(w, new Set(group));
  }
}

const PHRASE_SYNONYMS = {
  ketchup: "salsa de tomate",
  catsup: "salsa de tomate",
  "salsa catsup": "salsa de tomate",
  "salsa ketchup": "salsa de tomate"
};

const KEYBOARD_MASH_SUBSTRINGS = [
  "asdf", "qwer", "zxcv", "hjkl", "uiop", "fghj", "vbnm",
  "dfgh", "xcvb", "qwerty", "lkjh", "mnbv", "poiu", "jklm", "tyui"
];

const SYSTEM_NOTE_PREFIX_RE = /^(?:empaque\s+especial\s+para\s+llevar\s+solicitado|¡?promo\s+2x1!?.*|topping\s+extra\s+evento.*|bebidas?\s+combo\s*:.*|presentaci[oó]n\s*:.*|versi[oó]n\s*:.*|tama[nñ]o\s*:.*|sabor\s*:.*)$/i;

const REMOVAL_TRIGGER_START_RE = /^(?:por\s+favor\s+|porfa\s+)?(?:sin|quitar(?:le|les)?|retirar(?:le|les)?|sacar(?:le|les)?|excluir(?:le|les)?|omitir(?:le|les)?|nada\s+de|no\s+(?:poner(?:le|les)?|echar(?:le|les)?|incluir(?:le|les)?|agregar(?:le|les)?|llevar|traer|quiero|deseo|le\s+pongan|le\s+echen|con))\b\s*(.*)$/i;

const REMOVAL_TRIGGER_INLINE_RE = /\b(?:sin|quitar(?:le|les)?|retirar(?:le|les)?|sacar(?:le|les)?|excluir(?:le|les)?|omitir(?:le|les)?|nada\s+de|no\s+(?:poner(?:le|les)?|echar(?:le|les)?|incluir(?:le|les)?|agregar(?:le|les)?|llevar|traer|quiero|deseo|le\s+pongan|le\s+echen))\b/gi;

const ALLOWED_CHARS_RE = /^[a-zA-Z0-9ñÑáéíóúÁÉÍÓÚüÜ\s.,;:/#°º()\-+'"!?¡¿•&%]+$/;

export function normalizeInsumoText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getTokenForms(token) {
  const clean = normalizeInsumoText(token).replace(/\s+/g, "");
  const forms = new Set();
  if (!clean) return forms;
  forms.add(clean);

  if (clean.length >= 5 && clean.endsWith("ces")) {
    forms.add(`${clean.slice(0, -3)}z`);
  }
  if (clean.length >= 5 && clean.endsWith("es")) {
    forms.add(clean.slice(0, -1));
    const prev = clean[clean.length - 3];
    if ("nrldjsz".includes(prev)) {
      forms.add(clean.slice(0, -2));
    }
  } else if (clean.length >= 4 && clean.endsWith("s") && !clean.endsWith("ss")) {
    forms.add(clean.slice(0, -1));
  }

  for (const f of Array.from(forms)) {
    const syns = SYNONYM_MAP.get(f);
    if (syns) {
      for (const s of syns) forms.add(s);
    }
  }

  return forms;
}

export function getSignificantTokens(text) {
  const norm = normalizeInsumoText(text);
  if (!norm) return [];
  const rawTokens = norm.split(" ").filter(Boolean);
  const filtered = rawTokens.filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return filtered.length > 0 ? filtered : rawTokens;
}

function stripLeadingTrailingFillers(rawTerm) {
  let clean = String(rawTerm || "").trim();
  clean = clean
    .replace(/^(?:por\s+favor|porfa|porfis|porfi|gracias|pls|please|nada\s+de|tampoco|absolutamente|el|la|los|las|un|una|unos|unas|de|del)\b\s*/gi, "")
    .replace(/\b(?:por\s+favor|porfa|porfis|porfi|gracias|pls|please|tampoco|en\s+absoluto|para\s+nada|en\s+la\s+hamburguesa|en\s+el\s+perro|en\s+las\s+papas|en\s+el\s+plato|en\s+los\s+platos|en\s+la\s+comida|en\s+todas|en\s+todos)\s*$/gi, "")
    .replace(/^[\s\-:.,;!?¡¿()]+|[\s\-:.,;!?¡¿()]+$/g, "")
    .trim();

  clean = clean
    .replace(/^(?:el|la|los|las|un|una|unos|unas|de|del)\b\s*/i, "")
    .replace(/\b(?:por\s+favor|porfa|gracias)\s*$/i, "")
    .trim();

  return clean;
}

export function doesTermMatchInsumo(rawTerm, insumoName) {
  const normTermRaw = normalizeInsumoText(rawTerm);
  const normInsumo = normalizeInsumoText(insumoName);
  if (!normTermRaw || !normInsumo || normTermRaw.length < 3) return false;

  const candidateTerms = [normTermRaw];
  if (PHRASE_SYNONYMS[normTermRaw]) {
    candidateTerms.push(PHRASE_SYNONYMS[normTermRaw]);
  }

  const insumoTokens = getSignificantTokens(normInsumo);
  if (insumoTokens.length === 0) return false;
  const insumoTokenFormSets = insumoTokens.map((t) => getTokenForms(t));

  const tokensMatch = (tA, formsB) => {
    const formsA = getTokenForms(tA);
    for (const f of formsA) {
      if (formsB.has(f)) return true;
    }
    return false;
  };

  for (const cand of candidateTerms) {
    if (cand === normInsumo) return true;

    const termTokens = getSignificantTokens(cand);
    if (termTokens.length === 0) continue;

    const allTermTokensInInsumo = termTokens.every((tt) =>
      insumoTokenFormSets.some((insForms) => tokensMatch(tt, insForms))
    );
    if (allTermTokensInInsumo) return true;

    const hasMeaningfulInsumoToken = insumoTokens.some((t) => t.length >= 3);
    if (hasMeaningfulInsumoToken && termTokens.length >= insumoTokens.length) {
      const termTokenFormSets = termTokens.map((t) => getTokenForms(t));
      const allInsumoTokensInTerm = insumoTokens.every((it) =>
        termTokenFormSets.some((tForms) => tokensMatch(it, tForms))
      );
      if (allInsumoTokensInTerm) return true;
    }
  }

  return false;
}

export function validateObservationGibberish(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return null;

  if (!ALLOWED_CHARS_RE.test(trimmed)) {
    return "Usa solo letras, números y puntuación básica en las observaciones.";
  }

  const alphaNum = trimmed.replace(/[^a-zA-Z0-9ñÑáéíóúÁÉÍÓÚüÜ]/g, "");
  if (alphaNum.length < 3) {
    return 'Escribe una indicación clara (ej. "Sin cebolla", "Salsas aparte" o "Timbre 201").';
  }

  if (/^\d+$/.test(alphaNum)) {
    return 'Agrega contexto a los números (ej. "Timbre 201" o "Apto 402").';
  }

  if (/([a-zA-ZñÑáéíóúÁÉÍÓÚüÜ.,!?\-+/])\1{3,}/u.test(trimmed)) {
    return "La observación contiene caracteres repetidos no válidos. Escribe una indicación clara para cocina.";
  }

  const normalized = normalizeInsumoText(trimmed);

  if (/\b([a-z]{2,4})\1{2,}\b/.test(normalized)) {
    return "Escribe una observación válida para cocina o entrega (no texto repetitivo).";
  }

  const words = normalized.split(" ").filter(Boolean);
  for (const w of words) {
    if (w.length >= 4 && KEYBOARD_MASH_SUBSTRINGS.some((mash) => w.includes(mash))) {
      return `El texto "${w}" no parece una indicación válida para cocina.`;
    }

    if (/^[a-z]+$/.test(w)) {
      if (w.length >= 5 && !/[aeiouy]/.test(w)) {
        return `El texto "${w}" no parece una palabra válida. Escribe una indicación clara.`;
      }
      if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(w)) {
        return `El texto "${w}" no parece una indicación válida. Revisa la escritura.`;
      }
    }

    if (/^[a-z0-9]+$/.test(w) && /[a-z]/.test(w) && /\d/.test(w)) {
      const transitions = (w.match(/[a-z](?=\d)|\d(?=[a-z])/g) || []).length;
      if (transitions >= 3) {
        return `El texto "${w}" no parece una indicación válida para cocina.`;
      }
    }
  }

  return null;
}

function splitCompoundRemovalPhrase(rawBody) {
  if (!rawBody) return [];
  const cleaned = String(rawBody)
    .replace(/\b(?:y|e|ni)\s+(?:sin|quitar(?:le|les)?|retirar(?:le|les)?|sacar(?:le|les)?|nada\s+de|no\s+(?:poner(?:le|les)?|echar(?:le|les)?|incluir(?:le|les)?))\b/gi, "|")
    .replace(/\b(?:sin|quitar(?:le|les)?|retirar(?:le|les)?|sacar(?:le|les)?|nada\s+de)\b/gi, "|")
    .replace(/\s+(?:y|e|ni)\s+/gi, "|");

  return cleaned
    .split("|")
    .map((part) => stripLeadingTrailingFillers(part))
    .filter(Boolean);
}

function segmentHasNonRemovalModifier(segment) {
  const words = normalizeInsumoText(segment).split(" ").filter(Boolean);
  return words.some((w) => NON_REMOVAL_MODIFIER_WORDS.has(w));
}

function stripSystemSegments(rawText) {
  if (!rawText || typeof rawText !== "string") return "";
  const parts = rawText.split(/[•|\n]+/);
  const userParts = parts
    .map((p) => p.trim())
    .filter((p) => p && !SYSTEM_NOTE_PREFIX_RE.test(p));
  return userParts.join(" • ");
}

function isBeverageInsumoName(name) {
  const n = normalizeInsumoText(name);
  if (!n || /^insumo\s+\d+$/.test(n)) return true;
  return /\b(gaseosa|bebida|refresco|postobon|coca|pepsi|sprite|quatro|agua cristal|jugo)\b/.test(n);
}

/**
 * Extrae TODOS los insumos reales (esenciales y retirables) de un plato a partir de
 * su ficha técnica, ficha de variante, deltas `insumosModificados` o `varianteCambios`,
 * e incluso combos si se provee `fichasByProduct`.
 */
export function extractAllDishInsumosForValidation(prod, ficha = null, activeVariantOpt = null, fichasByProduct = null) {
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
      : !varFichaDetalles && Array.isArray(prod?.varianteCambios)
        ? prod.varianteCambios
        : [];

  if (varDeltas.length > 0) {
    for (const delta of varDeltas) {
      const accion = String(delta?.tipoAccion || "AGREGAR").toUpperCase();
      const deltaName = delta?.insumo?.nombre || delta?.insumoNombre || "";
      if (accion === "AGREGAR") {
        if (deltaName) {
          detalles.push({ idInsumo: delta.idInsumo, nombre: deltaName, insumo: delta.insumo });
        }
      } else if (accion === "REEMPLAZAR") {
        if (delta?.idInsumoReemplazado) {
          detalles = detalles.filter(
            (d) => Number(d?.idInsumo || d?.insumo?.idInsumo) !== Number(delta.idInsumoReemplazado)
          );
        }
        if (deltaName) {
          detalles.push({ idInsumo: delta.idInsumo, nombre: deltaName, insumo: delta.insumo });
        }
      } else if (accion === "QUITAR") {
        detalles = detalles.filter(
          (d) => Number(d?.idInsumo || d?.insumo?.idInsumo) !== Number(delta.idInsumo)
        );
      }
    }
  }

  // Soporte para combos: incluir insumos de los productos hijos del combo si están en fichasByProduct
  let cfg = prod.configuracionCombo;
  if (typeof cfg === "string") {
    try {
      cfg = JSON.parse(cfg);
    } catch (_) {
      cfg = null;
    }
  }
  const comboChildren = Array.isArray(cfg?.productosAsociados)
    ? cfg.productosAsociados
    : Array.isArray(cfg?.itemsCombo)
      ? cfg.itemsCombo
      : [];

  if (detalles.length === 0 && comboChildren.length > 0 && fichasByProduct) {
    for (const child of comboChildren) {
      const childId = child?.idProducto || child?.id;
      const childFicha = childId ? fichasByProduct[childId] : null;
      const childDets = Array.isArray(childFicha?.detalles)
        ? childFicha.detalles
        : Array.isArray(childFicha?.detallesFichaTecnica)
          ? childFicha.detallesFichaTecnica
          : [];
      if (childDets.length > 0) {
        detalles.push(...childDets);
      }
    }
  }

  const dishName = String(prod.nombre || "").trim();
  const seen = new Set();
  const result = [];

  for (const det of detalles) {
    const nombre = String(
      det?.insumo?.nombre || det?.nombreInsumo || det?.nombre || (typeof det === "string" ? det : "")
    ).trim();
    if (!nombre || isBeverageInsumoName(nombre)) continue;
    const key = normalizeInsumoText(nombre);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const idInsumo = det?.idInsumo ?? det?.insumo?.idInsumo ?? null;
    result.push({
      idInsumo: idInsumo !== null && idInsumo !== undefined ? Number(idInsumo) || null : null,
      nombre,
      esencial: isEssentialIngredient(nombre, prod),
      dishName
    });
  }

  return result;
}

function normalizeInsumoEntries(dishInsumos = []) {
  if (!Array.isArray(dishInsumos)) return [];
  const entries = [];
  for (const item of dishInsumos) {
    if (!item) continue;
    if (typeof item === "string") {
      const nombre = item.trim();
      if (nombre) {
        entries.push({ idInsumo: null, nombre, esencial: false, dishName: "" });
      }
    } else if (typeof item === "object") {
      const nombre = String(item.nombre || item.nombreInsumo || item.insumo?.nombre || "").trim();
      if (!nombre) continue;
      const idInsumo = item.idInsumo ?? item.insumo?.idInsumo ?? item.id ?? null;
      const dishName = String(item.dishName || item.productName || "").trim();
      const esencial =
        typeof item.esencial === "boolean"
          ? item.esencial
          : Boolean(dishName && isEssentialIngredient(nombre, { nombre: dishName }));
      entries.push({
        idInsumo: idInsumo !== null && idInsumo !== undefined ? Number(idInsumo) || null : null,
        nombre,
        esencial,
        dishName
      });
    }
  }
  return entries;
}

export function extractRemovalClausesFromText(rawText, insumoEntries = []) {
  const userText = stripSystemSegments(rawText);
  if (!userText) {
    return { terms: [], hasEmptyRemovalTrigger: false, nonRemovalSegments: [] };
  }

  const terms = [];
  const nonRemovalSegments = [];
  let hasEmptyRemovalTrigger = false;

  const majorBlocks = userText
    .split(/[;•|\n.]+/)
    .map((b) => b.trim())
    .filter(Boolean);

  for (const block of majorBlocks) {
    const commaParts = block
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    let afterRemovalClause = false;

    for (const seg of commaParts) {
      const startMatch = seg.match(REMOVAL_TRIGGER_START_RE);
      if (startMatch) {
        const body = String(startMatch[1] || "").trim();
        const extracted = splitCompoundRemovalPhrase(body);
        if (extracted.length === 0) {
          hasEmptyRemovalTrigger = true;
        } else {
          for (const t of extracted) {
            terms.push({ raw: t, normalized: normalizeInsumoText(t) });
          }
        }
        afterRemovalClause = true;
        continue;
      }

      const inlineMatches = Array.from(seg.matchAll(REMOVAL_TRIGGER_INLINE_RE));
      if (inlineMatches.length > 0) {
        const firstIdx = inlineMatches[0].index;
        const prefix = seg.slice(0, firstIdx).trim();
        if (prefix) nonRemovalSegments.push(prefix);

        const triggerEnd = firstIdx + inlineMatches[0][0].length;
        const body = seg.slice(triggerEnd).trim();
        const extracted = splitCompoundRemovalPhrase(body);
        if (extracted.length === 0) {
          hasEmptyRemovalTrigger = true;
        } else {
          for (const t of extracted) {
            terms.push({ raw: t, normalized: normalizeInsumoText(t) });
          }
        }
        afterRemovalClause = true;
        continue;
      }

      const bareNoMatch = seg.match(/^no\s+(.+)$/i);
      if (bareNoMatch && insumoEntries.length > 0 && !segmentHasNonRemovalModifier(bareNoMatch[1])) {
        const candidateParts = splitCompoundRemovalPhrase(bareNoMatch[1]);
        if (
          candidateParts.length > 0 &&
          candidateParts.every((p) => insumoEntries.some((ins) => doesTermMatchInsumo(p, ins.nombre)))
        ) {
          for (const t of candidateParts) {
            terms.push({ raw: t, normalized: normalizeInsumoText(t) });
          }
          afterRemovalClause = true;
          continue;
        }
      }

      if (afterRemovalClause && insumoEntries.length > 0 && !segmentHasNonRemovalModifier(seg)) {
        const candidateParts = splitCompoundRemovalPhrase(seg);
        if (
          candidateParts.length > 0 &&
          candidateParts.every((p) => insumoEntries.some((ins) => doesTermMatchInsumo(p, ins.nombre)))
        ) {
          for (const t of candidateParts) {
            terms.push({ raw: t, normalized: normalizeInsumoText(t) });
          }
          continue;
        }
      }

      afterRemovalClause = false;
      nonRemovalSegments.push(seg);
    }
  }

  return { terms, hasEmptyRemovalTrigger, nonRemovalSegments };
}

export function analyzeKitchenObservation(rawText, dishInsumos = [], options = {}) {
  const {
    isDrink = false,
    insumosLoaded = true,
    scope = "item"
  } = options;

  const userText = stripSystemSegments(rawText);
  const insumoEntries = normalizeInsumoEntries(dishInsumos);

  if (!userText) {
    return {
      isValid: true,
      hasRemovalTerms: false,
      matchedRemovable: [],
      blockedEssential: [],
      unknownTerms: [],
      allowedServiceTerms: [],
      gibberishError: null,
      emptyRemovalError: null,
      errorMessage: null,
      availableRemovableNames: []
    };
  }

  const gibberishError = validateObservationGibberish(userText);
  const { terms, hasEmptyRemovalTrigger } = extractRemovalClausesFromText(userText, insumoEntries);

  const emptyRemovalError = hasEmptyRemovalTrigger
    ? 'Especifica qué ingrediente deseas retirar (ej. "Sin cebolla").'
    : null;

  const matchedRemovableMap = new Map();
  const blockedEssentialMap = new Map();
  const unknownTerms = [];
  const allowedServiceTerms = [];

  const availableRemovableNames = [];
  const seenRemovablePreview = new Set();
  for (const ins of insumoEntries) {
    if (ins.esencial) continue;
    const key = normalizeInsumoText(ins.nombre);
    if (!key || seenRemovablePreview.has(key)) continue;
    seenRemovablePreview.add(key);
    availableRemovableNames.push(ins.nombre);
  }

  for (const termObj of terms) {
    const rawTerm = termObj.raw;
    const normTerm = termObj.normalized;
    if (!normTerm) continue;

    const remMatches = [];
    const essMatches = [];

    for (const ins of insumoEntries) {
      if (doesTermMatchInsumo(normTerm, ins.nombre)) {
        if (ins.esencial) {
          essMatches.push(ins);
        } else {
          remMatches.push(ins);
        }
      }
    }

    if (remMatches.length > 0) {
      for (const m of remMatches) {
        const key = m.idInsumo ? `id:${m.idInsumo}` : `name:${normalizeInsumoText(m.nombre)}`;
        if (!matchedRemovableMap.has(key)) {
          matchedRemovableMap.set(key, {
            idInsumo: m.idInsumo,
            nombre: m.nombre,
            matchedTerms: [rawTerm],
            dishNames: m.dishName ? [m.dishName] : []
          });
        } else {
          const prev = matchedRemovableMap.get(key);
          if (!prev.matchedTerms.includes(rawTerm)) prev.matchedTerms.push(rawTerm);
          if (m.dishName && !prev.dishNames.includes(m.dishName)) prev.dishNames.push(m.dishName);
        }
      }
      continue;
    }

    if (essMatches.length > 0) {
      for (const m of essMatches) {
        const key = m.idInsumo ? `id:${m.idInsumo}` : `name:${normalizeInsumoText(m.nombre)}`;
        if (!blockedEssentialMap.has(key)) {
          blockedEssentialMap.set(key, {
            idInsumo: m.idInsumo,
            nombre: m.nombre,
            term: rawTerm,
            dishNames: m.dishName ? [m.dishName] : []
          });
        }
      }
      continue;
    }

    const isAllowedService =
      ALLOWED_NON_INSUMO_REMOVAL_PHRASES.has(normTerm) ||
      (isDrink && ["limon", "vaso", "vasos", "tapa", "escarchado"].includes(normTerm));

    if (isAllowedService) {
      allowedServiceTerms.push(rawTerm);
      continue;
    }

    if (insumosLoaded) {
      unknownTerms.push({ raw: rawTerm, normalized: normTerm });
    }
  }

  const matchedRemovable = Array.from(matchedRemovableMap.values());
  const blockedEssential = Array.from(blockedEssentialMap.values());

  let errorMessage = null;
  if (gibberishError) {
    errorMessage = gibberishError;
  } else if (emptyRemovalError) {
    errorMessage = emptyRemovalError;
  } else if (blockedEssential.length > 0) {
    const firstEss = blockedEssential[0];
    errorMessage = `"${firstEss.nombre}" es un ingrediente base esencial y no se puede retirar desde observaciones.`;
  } else if (unknownTerms.length > 0) {
    const missingLabel = unknownTerms.map((u) => `"${u.raw}"`).join(", ");
    if (availableRemovableNames.length > 0) {
      const previewList = availableRemovableNames.slice(0, 6).join(", ");
      const moreSuffix = availableRemovableNames.length > 6 ? "…" : "";
      errorMessage =
        scope === "order"
          ? `El insumo ${missingLabel} no hace parte de los productos de tu pedido. Ingredientes que puedes retirar: ${previewList}${moreSuffix}.`
          : `El insumo ${missingLabel} no hace parte de este plato. Ingredientes que puedes retirar: ${previewList}${moreSuffix}.`;
    } else {
      errorMessage =
        scope === "order"
          ? `Los productos de tu pedido no tienen un ingrediente retirable llamado ${missingLabel}.`
          : `Este producto no tiene un ingrediente retirable llamado ${missingLabel}.`;
    }
  }

  return {
    isValid: !errorMessage,
    hasRemovalTerms: terms.length > 0,
    matchedRemovable,
    blockedEssential,
    unknownTerms,
    allowedServiceTerms,
    gibberishError,
    emptyRemovalError,
    errorMessage,
    availableRemovableNames
  };
}

/**
 * Fusiona nombres de ingredientes removidos evitando duplicados sin distinguir mayúsculas/tildes.
 */
export function mergeRemovedIngredientNames(existing = [], newlyMatched = []) {
  const result = [];
  const seen = new Set();

  for (const item of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(newlyMatched) ? newlyMatched : [])]) {
    const name = typeof item === "string" ? item.trim() : String(item?.nombre || "").trim();
    if (!name) continue;
    const key = normalizeInsumoText(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }

  return result;
}

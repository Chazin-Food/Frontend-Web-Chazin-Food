/**
 * Fuente única de verdad para unidades de medida en el Frontend de Chazin Food.
 * Garantiza consistencia absoluta entre Insumos, Compras, Producción, Fichas Técnicas y KDS.
 */

export const CANONICAL_UNITS = Object.freeze([
  { value: "und", label: "Unidad (und)", shortLabel: "und", group: "conteo" },
  { value: "paq", label: "Paquete (paq)", shortLabel: "paq", group: "conteo" },
  { value: "porción", label: "Porción", shortLabel: "porción", group: "conteo" },
  { value: "gr", label: "Gramo (gr)", shortLabel: "gr", group: "peso" },
  { value: "kg", label: "Kilogramo (kg)", shortLabel: "kg", group: "peso" },
  { value: "lb", label: "Libra (lb)", shortLabel: "lb", group: "peso" },
  { value: "mg", label: "Miligramo (mg)", shortLabel: "mg", group: "peso" },
  { value: "ml", label: "Mililitro (ml)", shortLabel: "ml", group: "volumen" },
  { value: "lt", label: "Litro (lt)", shortLabel: "lt", group: "volumen" }
]);

export const BASE_INSUMO_UNIT_OPTIONS = CANONICAL_UNITS.filter((u) =>
  ["kg", "gr", "lb", "lt", "ml", "und", "paq", "porción"].includes(u.value)
);

export const PREPARADO_INSUMO_UNIT_OPTIONS = CANONICAL_UNITS.filter((u) =>
  ["und", "porción", "gr", "ml"].includes(u.value)
);

export const ADICION_UNIT_OPTIONS = CANONICAL_UNITS.filter((u) =>
  ["gr", "kg", "ml", "lt", "und", "porción", "paq"].includes(u.value)
);

export const REVENTA_UNIT_OPTIONS = CANONICAL_UNITS.filter((u) =>
  ["und", "paq", "ml", "lt", "gr"].includes(u.value)
);

export const WEIGHT_TO_GR = Object.freeze({
  kg: 1000,
  gr: 1,
  mg: 0.001,
  lb: 453.592
});

export const VOL_TO_ML = Object.freeze({
  lt: 1000,
  ml: 1
});

const CANONICAL_SET = new Set(CANONICAL_UNITS.map((u) => u.value));

export function normalizeUnit(raw, fallback = "und") {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return fallback;
  }
  const s = String(raw)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (!s) return fallback;

  if (s === "kg" || s === "k" || s.includes("(kg)") || s.startsWith("kilo") || s === "kgs") return "kg";
  if (s === "mg" || s.includes("(mg)") || s.startsWith("miligram")) return "mg";
  if (s === "gr" || s === "g" || s === "g." || s === "grs" || s.includes("(gr)") || s.includes("(g)") || s.startsWith("gram")) return "gr";
  if (s === "lb" || s === "lbs" || s.includes("(lb)") || s.startsWith("libra")) return "lb";

  if (s === "ml" || s === "cc" || s.includes("(ml)") || s.startsWith("mililit") || s.startsWith("mili")) return "ml";
  if (s === "lt" || s === "l" || s === "l." || s === "lts" || s.includes("(lt)") || s.includes("(l)") || s.startsWith("litr")) return "lt";

  if (s === "paq" || s === "pkt" || s === "pack" || s.includes("(paq)") || s.startsWith("paquet") || s === "bolsa" || s === "caja") return "paq";
  if (s === "porcion" || s === "porc" || s.startsWith("porci")) return "porción";

  if (
    s === "und" ||
    s === "u" ||
    s === "ud" ||
    s === "uds" ||
    s === "unds" ||
    s.startsWith("und") ||
    s.startsWith("unidad") ||
    s === "botella" ||
    s === "lata" ||
    s === "pieza" ||
    s === "pz"
  ) {
    return "und";
  }

  return CANONICAL_SET.has(s) ? s : fallback;
}

export function getUnitMeta(raw) {
  const code = normalizeUnit(raw);
  return CANONICAL_UNITS.find((u) => u.value === code) || CANONICAL_UNITS[0];
}

export function getUnitLabel(raw) {
  return getUnitMeta(raw).label;
}

export function getUnitShortLabel(raw) {
  return getUnitMeta(raw).shortLabel;
}

export function parsePackageSize(tamanioPaquete) {
  if (!tamanioPaquete) return 1;
  if (typeof tamanioPaquete === "number") {
    return Number.isFinite(tamanioPaquete) && tamanioPaquete > 0 ? tamanioPaquete : 1;
  }
  const str = String(tamanioPaquete).trim();
  const matchX = str.match(/^\d+\s*[xX×]\s*(\d+(?:[.,]\d+)?)$/);
  if (matchX) {
    const val = parseFloat(matchX[1].replace(",", "."));
    return Number.isFinite(val) && val > 0 ? val : 1;
  }
  const matchNum = str.match(/(\d+(?:[.,]\d+)?)/);
  if (matchNum) {
    const val = parseFloat(matchNum[1].replace(",", "."));
    return Number.isFinite(val) && val > 0 ? val : 1;
  }
  return 1;
}

export function convertUnits(amount, fromUnit, toUnit, insumoOrPackageSize = null) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num === 0) return 0;
  if (!fromUnit || !toUnit) return num;

  const from = normalizeUnit(fromUnit, "");
  const to = normalizeUnit(toUnit, "");
  if (!from || !to || from === to) return num;

  const pkgRaw =
    insumoOrPackageSize && typeof insumoOrPackageSize === "object"
      ? insumoOrPackageSize.tamanioPaquete
      : insumoOrPackageSize;

  if (to === "paq" && (from === "und" || from === "porción")) {
    return num / parsePackageSize(pkgRaw);
  }
  if ((to === "und" || to === "porción") && from === "paq") {
    return num * parsePackageSize(pkgRaw);
  }
  if (WEIGHT_TO_GR[from] && WEIGHT_TO_GR[to]) {
    return (num * WEIGHT_TO_GR[from]) / WEIGHT_TO_GR[to];
  }
  if (VOL_TO_ML[from] && VOL_TO_ML[to]) {
    return (num * VOL_TO_ML[from]) / VOL_TO_ML[to];
  }
  return num;
}

export function getCompatibleUnits(baseUnitRaw, options = {}) {
  const { excludePaquete = false } = options;
  const base = normalizeUnit(baseUnitRaw);
  let allowed = [];
  if (WEIGHT_TO_GR[base]) {
    allowed = ["gr", "kg", "lb", "mg"];
  } else if (VOL_TO_ML[base]) {
    allowed = ["ml", "lt"];
  } else if (base === "paq") {
    allowed = excludePaquete ? ["und", "porción"] : ["paq", "und", "porción"];
  } else {
    allowed = excludePaquete ? ["und", "porción"] : ["und", "porción", "paq"];
  }
  return CANONICAL_UNITS.filter((u) => allowed.includes(u.value));
}

export function isCommercialBottledDrinkName(rawName) {
  const s = String(rawName || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  if (!s) return false;
  if (
    /\b(aguacate|salsa|queso|carne|pollo|pan|papa|tocineta|salchicha|cebolla|tomate|lechuga|jalapeno|chili|guacamole|suero|mayonesa|mostaza|zanahoria|harina|aceite|mantequilla|azucar|sal\b|batido|smoothie|malteada|limonada|frappe|shake|coctel|artesanal)\b/.test(
      s
    )
  ) {
    return false;
  }
  return /\b(gaseosa|coca[\s-]?cola|pepsi|postobon|manzana\s+postobon|colombiana|sprite|quatro|cuatro\s+toronja|gaseosa\s+cuatro|agua\s+cristal|agua\s+sin\s+gas|agua\s+con\s+gas|agua\s+\d+\s*ml|agua\s+botella|uva\s+postobon|naranja\s+postobon|jugo\s+hit|hit\b|cerveza|pony\s+malta|bretana|soda|7up|fanta|kola\s+roman|premio|mr\s*tea|fuze\s*tea|hatsu)\b/.test(
    s
  );
}

export function isResaleCategoryName(rawCategory) {
  const s = String(rawCategory || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  if (!s) return false;
  return (
    s === "bebidas" ||
    s.includes("bebidas embotelladas") ||
    s.includes("bebida embotellada") ||
    s.includes("bebidas comerciales") ||
    s.includes("gaseosa") ||
    s.includes("reventa")
  );
}

export function isResaleInventoryItem(item) {
  if (!item) return false;
  if (
    Number(item.esProducto || 0) === 1 ||
    item.esProducto === true ||
    String(item.tipoItem || "").toUpperCase() === "PRODUCTO_REVENTA"
  ) {
    return true;
  }
  const catName =
    typeof item.categoria === "object" && item.categoria
      ? item.categoria.nombre
      : (item.categoriaNombre || item.categoria || "");
  return isCommercialBottledDrinkName(item.nombre) || isResaleCategoryName(catName);
}

export function resolveProductType(prod) {
  if (!prod) return "ELABORADO";
  const explicit = String(prod.tipoProducto || "").toUpperCase().trim();
  if (explicit === "REVENTA" || explicit === "COMBO" || explicit === "ELABORADO") {
    return explicit;
  }
  if (prod.esCombo || prod.configuracionCombo?.esCombo) return "COMBO";
  if (prod.esReventa || prod.tipoElaboracion === "base") return "REVENTA";
  return "ELABORADO";
}

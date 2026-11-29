/**
 * Normaliza nombres de productos del catálogo para garantizar que no aparezcan
 * referencias a marcas externas (ej. "Papas Corral Grandes" -> "Papas Chazin Grandes").
 */
export function sanitizeBrandProductName(rawName) {
  if (typeof rawName !== "string" || !rawName) return rawName || "";
  return rawName
    .replace(/\bPapas\s+Corral\b/gi, "Papas Chazin")
    .replace(/\bEl\s+Corral\b/gi, "Chazin Food")
    .replace(/\bCorral\b/gi, "Chazin");
}

/**
 * Aplica limpieza de marca sobre un objeto producto del catálogo y sus variantes.
 */
export function sanitizeCatalogProduct(producto) {
  if (!producto || typeof producto !== "object") return producto;
  const cleanName = sanitizeBrandProductName(producto.nombre);
  const hasVariants = Array.isArray(producto.variantes) && producto.variantes.length > 0;
  let variantsChanged = false;
  const cleanVariants = hasVariants
    ? producto.variantes.map((v) => {
        if (!v || typeof v !== "object") return v;
        const nextVarName = sanitizeBrandProductName(v.nombre);
        if (nextVarName !== v.nombre) {
          variantsChanged = true;
          return { ...v, nombre: nextVarName };
        }
        return v;
      })
    : producto.variantes;

  if (cleanName === producto.nombre && !variantsChanged) {
    return producto;
  }

  return {
    ...producto,
    nombre: cleanName,
    ...(hasVariants ? { variantes: cleanVariants } : {})
  };
}

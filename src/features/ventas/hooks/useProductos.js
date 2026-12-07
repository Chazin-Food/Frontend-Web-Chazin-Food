import { useState, useEffect, useCallback, useMemo } from "react";
import { productosService } from "../servicios/productosService";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { matchesSmartSearch, formatStatusTokens, formatIdTokens, formatCurrencyTokens, formatNumericWithUnit } from "@/shared/utils/searchUtils";
import { getProductVariantSummary } from "@/shared/utils/productVariantUtils";
import { getActiveProductEvents } from "../componentes/productos/ProductosTable";
import { getEventBadgeConfig } from "@/shared/components/ui/FoodIcon";
import { parseEventoInsumos, formatEventoToppingsText, formatTipoEvento } from "@/shared/utils/foodEmojiUtils";
import { useUrlFilters } from "@/shared/hooks/useUrlFilters";
import { resolveProductType } from "@/shared/utils/unitUtils";

const PRODUCTOS_URL_DEFAULTS = {
  view: "activos",
  q: "",
  categoria: "Todas",
  estado: "Todos",
  tipo: "Todos",
  stock: "Todos",
  page: 1,
  limit: 5
};

export function useProductos(allEventos = []) {
  const notify = useNotifications();
  const { filters, setFilter, setFilters } = useUrlFilters(PRODUCTOS_URL_DEFAULTS);

  const [productos, setProductos] = useState([]);
  const [papeleraProductos, setPapeleraProductos] = useState([]);
  const [lastDeletedProducto, setLastDeletedProducto] = useState(null);
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);

  const viewMode = filters.view;
  const searchTerm = filters.q;
  const filterCategoria = filters.categoria;
  const filterEstado = filters.estado;
  const filterTipo = filters.tipo || "Todos";
  const filterStock = filters.stock || "Todos";
  const currentPage = filters.page;
  const pageSize = filters.limit;

  const setViewMode = useCallback((v) => setFilters({ view: v, page: 1 }), [setFilters]);
  const setSearchTerm = useCallback((v) => setFilter("q", v), [setFilter]);
  const setFilterCategoria = useCallback((v) => setFilter("categoria", v), [setFilter]);
  const setFilterEstado = useCallback((v) => setFilter("estado", v), [setFilter]);
  const setFilterTipo = useCallback((v) => setFilter("tipo", v), [setFilter]);
  const setFilterStock = useCallback((v) => setFilter("stock", v), [setFilter]);
  const setCurrentPage = useCallback((v) => setFilter("page", v, { resetPage: false }), [setFilter]);
  const setPageSize = useCallback((v) => setFilters({ limit: v, page: 1 }), [setFilters]);

  const fetchPapelera = useCallback(async () => {
    try {
      const trash = await productosService.getPapeleraProductos();
      setPapeleraProductos(Array.isArray(trash) ? trash : []);
    } catch {
      setPapeleraProductos([]);
    }
  }, []);

  const fetchProductos = useCallback(async () => {
    try {
      setLoading(true);
      const [prods, cats, fichas, trash] = await Promise.all([
        productosService.getProductos(),
        productosService.getCategorias(),
        fichasTecnicasService.getFichas().catch(() => []),
        productosService.getPapeleraProductos().catch(() => [])
      ]);
      const fichaMap = new Map();
      const variantFichaMap = new Map();
      if (Array.isArray(fichas)) {
        fichas.forEach((f) => {
          if (f && f.tipo === "VARIANTE" && f.idVariante) {
            variantFichaMap.set(Number(f.idVariante), f);
          } else if (f && f.idProducto && !fichaMap.has(Number(f.idProducto))) {
            fichaMap.set(Number(f.idProducto), f);
          }
        });
      }
      const enrichedProds = (prods || []).map((p) => {
        const prodId = Number(p.idProducto || p.id);
        const ficha = fichaMap.get(prodId);
        const ent = ficha?.datosEntidad;
        const enrichedVars = Array.isArray(p.variantes)
          ? p.variantes.map((v) => {
              const vf = v.fichaTecnica || variantFichaMap.get(Number(v.idVariante || v.id)) || null;
              return vf ? { ...v, fichaTecnica: vf } : v;
            })
          : p.variantes;
        if (!ent) {
          return ficha || enrichedVars !== p.variantes
            ? { ...p, variantes: enrichedVars, fichaTecnica: p.fichaTecnica || ficha }
            : p;
        }
        return {
          ...p,
          variantes: enrichedVars,
          fichaTecnica: p.fichaTecnica || ficha,
          precio: ent.precio !== undefined && Number(ent.precio) > 0 ? Number(ent.precio) : p.precio,
          descripcion: ent.descripcion !== undefined ? ent.descripcion : p.descripcion
        };
      });
      setProductos(enrichedProds);
      setPapeleraProductos(Array.isArray(trash) ? trash : []);
      setCategorias(cats || []);
    } catch (err) {
      console.error(err);
      notify.error("Error", err.message || "Error al cargar productos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProductos();
  }, [fetchProductos]);

  // Buscador generalizado por todas las columnas (nombre, variantes, gramajes, precios, categoría, stock, unidades, estado, tipo de evento/venta)
  const filteredProductos = useMemo(() => {
    return productos.filter((p) => {
      if (!p) return false;

      const variantSummary = getProductVariantSummary(p, { includeInactive: true });
      const rawVariantes = Array.isArray(p.variantes) ? p.variantes : [];
      const variantTokens = [];
      if (variantSummary.hasVariants) {
        variantTokens.push(
          String(variantSummary.count),
          `${variantSummary.count} ${variantSummary.count === 1 ? "variante" : "variantes"}`,
          `${variantSummary.count} variante`,
          `${variantSummary.count} variantes`,
          "variantes"
        );
        if (variantSummary.hasDifferentPrices) {
          variantTokens.push(...formatCurrencyTokens(variantSummary.minPrice), ...formatCurrencyTokens(variantSummary.maxPrice));
        }
      }

      // Indexar nombre, precio y gramaje/cantidad (con o sin paréntesis) de TODAS las variantes
      const seenVarKeys = new Set();
      [...variantSummary.variants, ...rawVariantes].forEach((v) => {
        if (!v || typeof v !== "object") return;
        const vKey = String(v.idVariante || v.id || v.nombre || "");
        if (seenVarKeys.has(vKey)) return;
        seenVarKeys.add(vKey);

        const vNombre = String(v.nombre || "").trim();
        if (vNombre) {
          variantTokens.push(vNombre);
          // Extraer gramajes/medidas dentro del nombre (ej: "(300g)", "150g", "400ml", "2.5 Litros")
          const matches = vNombre.matchAll(/\(?\s*(\d+(?:[.,]\d+)?)\s*(g|gr|grs|gramos?|kg|kgs|kilogramos?|ml|l|lt|lts|litros?|oz|lb|und|unidades?)\s*\)?/gi);
          for (const m of matches) {
            variantTokens.push(...formatNumericWithUnit(m[1], m[2]));
          }
        }
        if (v.precio !== undefined && v.precio !== null && Number(v.precio) > 0) {
          variantTokens.push(...formatCurrencyTokens(v.precio));
        }
        const extraGramaje = v.gramaje ?? v.peso ?? v.cantidad ?? v.porcion;
        if (extraGramaje !== undefined && extraGramaje !== null && String(extraGramaje).trim() !== "") {
          const gStr = String(extraGramaje).trim();
          const unitStr = v.unidad || v.unidadMedida || "g";
          variantTokens.push(gStr, `(${gStr})`, ...formatNumericWithUnit(gStr, unitStr));
        }
      });

      const adicionesText = Array.isArray(p.adiciones)
        ? p.adiciones.map((a) => (typeof a === "object" ? a.nombre : String(a))).join(" ")
        : "";

      let comboItemsText = "";
      let isCombo = false;
      if (p.configuracionCombo) {
        try {
          const cfg = typeof p.configuracionCombo === "string" ? JSON.parse(p.configuracionCombo) : p.configuracionCombo;
          if (cfg?.esCombo) isCombo = true;
          if (Array.isArray(cfg?.productosAsociados)) {
            comboItemsText = cfg.productosAsociados.map(a => a.nombre || "").join(" ");
          }
        } catch (_) {}
      }

      // Todos los eventos activos asociados al producto (promociones, precios promo, descuentos, toppings de cortesía y variantes)
      const activeEvents = getActiveProductEvents(p, allEventos);
      const prodIdStr = String(p.id || p.idProducto || "");
      const eventTokens = [];
      activeEvents.forEach((evt) => {
        const badgeCfg = getEventBadgeConfig(evt, p);
        if (badgeCfg?.label) eventTokens.push(badgeCfg.label);
        if (badgeCfg?.fullLabel) eventTokens.push(badgeCfg.fullLabel);
        if (evt.tipoEvento) {
          eventTokens.push(evt.tipoEvento, formatTipoEvento(evt.tipoEvento));
        }
        if (evt.nombreEvento) eventTokens.push(evt.nombreEvento);
        if (evt.nombre) eventTokens.push(evt.nombre);
        if (evt.descripcion) eventTokens.push(evt.descripcion);

        // Precio promocional o descuento específico del producto en productosAsociados (si existe)
        let assocEntry = null;
        if (evt.productosAsociados) {
          try {
            const list = typeof evt.productosAsociados === "string"
              ? JSON.parse(evt.productosAsociados)
              : evt.productosAsociados;
            if (Array.isArray(list)) {
              assocEntry = list.find((a) => String(a?.idProducto || a?.id) === prodIdStr) || null;
            }
          } catch (_) {}
        }

        const effectiveDesc = Number(assocEntry?.descuento ?? evt.descuento ?? 0);
        if (Number.isFinite(effectiveDesc) && effectiveDesc > 0) {
          eventTokens.push(`-${effectiveDesc}%`, `${effectiveDesc}%`, `${effectiveDesc}% off`, `(-${effectiveDesc}% OFF)`, "descuento", "promo", "promocion");
          const finalP = Math.round(Number(p.precio || 0) * (1 - effectiveDesc / 100));
          eventTokens.push(...formatCurrencyTokens(finalP));
        }

        const effectiveNuevoPrecio = Number(assocEntry?.nuevoPrecio ?? evt.nuevoPrecio ?? 0);
        if (Number.isFinite(effectiveNuevoPrecio) && effectiveNuevoPrecio > 0) {
          const roundedPromo = Math.round(effectiveNuevoPrecio);
          eventTokens.push(
            "promo",
            "promo:",
            "promocion",
            `(Promo: $${roundedPromo.toLocaleString("es-CO")})`,
            `Promo: $${roundedPromo.toLocaleString("es-CO")}`,
            ...formatCurrencyTokens(effectiveNuevoPrecio)
          );
        }

        const toppings = parseEventoInsumos(evt);
        if (toppings.length > 0) {
          const toppingsTxt = formatEventoToppingsText(toppings);
          eventTokens.push(
            toppingsTxt,
            `+ ${toppingsTxt}`,
            `(+ ${toppingsTxt})`,
            "topping",
            "toppings",
            "topping extra"
          );
          toppings.forEach((t) => {
            if (t.nombre) eventTokens.push(t.nombre);
            eventTokens.push(...formatNumericWithUnit(t.cantidad, t.unidadMedida || t.unidad));
          });
        }

        if (Array.isArray(evt.variantesCreadas)) {
          evt.variantesCreadas.forEach((vc) => {
            if (vc?.nombre) eventTokens.push(vc.nombre);
            if (vc?.precio && Number(vc.precio) > 0) eventTokens.push(...formatCurrencyTokens(vc.precio));
          });
        }

        eventTokens.push("evento", "promocion activa");
      });

      // Stock exacto renderizado en ProductosTable (priorizando stockDisponible)
      const effectiveStock = Number(
        p.stockDisponible !== undefined ? p.stockDisponible : (p.stock !== undefined ? p.stock : 0)
      );
      const isAgotado = effectiveStock <= 0;
      const stockStatus = isAgotado
        ? "Agotado (0) Agotado agotada sin_stock sin stock cero 0 agotados agotadas"
        : `${effectiveStock} unidades ${effectiveStock} unidad disponible en stock en_stock suficiente`;

      const precioNum = Number(p.precio || 0);

      const hasDesc = Boolean(p.descripcion && String(p.descripcion).trim());
      const descText = hasDesc ? `${p.descripcion} con_descripcion con descripcion` : "sin_descripcion sin descripcion";
      const hasCat = Boolean((p.categoria || p.categoriaNombre) && String(p.categoria || p.categoriaNombre).trim());
      const catText = hasCat ? `${p.categoria || ""} ${p.categoriaNombre || ""} con_categoria con categoria` : "sin_categoria sin categoria";

      const prodTipo = resolveProductType(p);
      const tipoTokens =
        prodTipo === "REVENTA"
          ? "reventa producto reventa venta directa bebida embotellada"
          : prodTipo === "COMBO"
            ? "combo paquete promocion"
            : "elaborado preparado receta cocina";

      const matchSearch = matchesSmartSearch(
        [
          p.nombre,
          p.codigo || `PRD-${p.id || p.idProducto}`,
          ...formatIdTokens(p.id || p.idProducto),
          p.categoria,
          p.categoriaNombre,
          catText,
          descText,
          ...formatCurrencyTokens(precioNum),
          formatStatusTokens(p.estado),
          stockStatus,
          effectiveStock,
          String(effectiveStock),
          p.ventas !== undefined ? `${p.ventas} ventas` : "",
          p.tipoVenta,
          p.tipo,
          tipoTokens,
          p.proveedorNombre,
          isCombo ? "combo paquete" : "",
          ...variantTokens,
          ...eventTokens,
          adicionesText,
          comboItemsText
        ],
        searchTerm
      );

      const isActivo = p.estado === "Activo" || p.estado === 1 || p.estado === "1";
      const matchEstado =
        filterEstado === "Todos" ||
        (filterEstado === "Activo" && isActivo) ||
        (filterEstado === "Inactivo" && !isActivo);

      const matchCategoria = filterCategoria === "Todas" || p.categoria === filterCategoria;
      const matchTipo = filterTipo === "Todos" || prodTipo === filterTipo;

      const stockMinThreshold = prodTipo === "REVENTA" ? Number(p.stockMinimo || 0) : 5;
      const isBajoStock = prodTipo === "REVENTA"
        ? Boolean(p.bajoStockMinimo || (p.controlarStock !== false && effectiveStock <= stockMinThreshold))
        : effectiveStock <= 5;
      const matchStock =
        filterStock === "Todos" ||
        (filterStock === "AGOTADO" && effectiveStock <= 0) ||
        (filterStock === "BAJO" && (effectiveStock <= 0 || isBajoStock));

      return matchSearch && matchCategoria && matchEstado && matchTipo && matchStock;
    });
  }, [productos, allEventos, searchTerm, filterCategoria, filterEstado, filterTipo, filterStock]);

  const createProducto = async (data) => {
    try {
      const created = await productosService.createProducto(data);
      const createdId = created?.idProducto || created?.id || created?._id;
      // Los combos y los productos de reventa no llevan ficha técnica culinaria
      const esCombo = data.configuracionCombo?.esCombo;
      const esReventa = data.tipoProducto === "REVENTA" || data.esReventa === true || data.tipoElaboracion === "base";
      let createdFicha = null;
      if (data.fichaTecnica && createdId && !esCombo && !esReventa) {
        try {
          createdFicha = await fichasTecnicasService.saveFichaProducto(createdId, data.fichaTecnica);
        } catch (e) {
          console.error("Error guardando ficha técnica del producto:", e);
        }
      }
      if (esReventa) {
        notify.success("Producto de Reventa Creado", "Se registró el producto de reventa y su control de stock para compras y ventas.");
      } else {
        const finalVersion = Number(createdFicha?.versionActual || data.fichaTecnica?.versionActual || 1).toFixed(1);
        notify.success("Producto Creado", `Producto creado exitosamente con la versión ${finalVersion}`);
      }
      await fetchProductos();
      return true;
    } catch (err) {
      notify.error("Error", err.message || "Error al crear el producto");
      return false;
    }
  };

  const updateProducto = async (id, data) => {
    try {
      // 1. Guardar primero la ficha técnica con su versionamiento (combos y reventa no llevan ficha culinaria)
      const esCombo = data.configuracionCombo?.esCombo;
      const esReventa = data.tipoProducto === "REVENTA" || data.esReventa === true || data.tipoElaboracion === "base";
      let fichaGuardada = false;
      if (data.fichaTecnica && id && !esCombo && !esReventa) {
        try {
          await fichasTecnicasService.saveFichaProducto(id, data.fichaTecnica);
          fichaGuardada = true;
        } catch (e) {
          console.error("Error guardando ficha técnica del producto:", e);
        }
      }

      // 2. Actualizar los datos generales del producto
      try {
        await productosService.updateProducto(id, data);
      } catch (prodErr) {
        const msg = String(prodErr?.message || "");
        // Si el servidor remoto restringe cambios generales por ventas previas pero ya guardamos la ficha técnica
        if (fichaGuardada && msg.toLowerCase().includes("ventas registradas")) {
          if (data.estado !== undefined) {
            await productosService.updateProducto(id, { estado: data.estado }).catch(() => {});
          }
        } else {
          throw prodErr;
        }
      }

      notify.success(
        esReventa ? "Producto de reventa actualizado" : "Producto actualizado",
        esReventa
          ? "El producto de reventa y sus parámetros de inventario fueron actualizados correctamente"
          : "El producto y su ficha técnica fueron actualizados correctamente"
      );
      await fetchProductos();
      return true;
    } catch (err) {
      notify.error("Error", err.message || "Error al actualizar el producto");
      return false;
    }
  };

  const toggleEstadoProducto = async (producto) => {
    if (!producto) return false;
    const id = producto.id || producto.idProducto;
    const isActivo = producto.estado === "Activo" || producto.estado === 1 || producto.estado === "1";
    const nuevoEstado = isActivo ? "Inactivo" : "Activo";
    const confirmed = await notify.confirmAction(
      isActivo ? "¿Inactivar producto?" : "¿Activar producto?",
      isActivo
        ? `¿Estás seguro de que deseas inactivar "${producto.nombre}"? No estará disponible para ventas ni en el catálogo hasta que sea activado nuevamente.`
        : `¿Deseas activar nuevamente "${producto.nombre}"? Volverá a estar disponible para ventas y en el catálogo.`,
      isActivo ? "Sí, inactivar" : "Sí, activar"
    );
    if (!confirmed) return false;
    try {
      await productosService.updateProducto(id, { estado: nuevoEstado });
      await fetchProductos();
      notify.success(
        nuevoEstado === "Activo" ? "Producto activado" : "Producto inactivado",
        `"${producto.nombre}" ahora está ${nuevoEstado}.`
      );
      return true;
    } catch (err) {
      notify.error("Error al cambiar estado", err.message || "No se pudo actualizar el estado del producto");
      return false;
    }
  };

  const deleteProducto = async (id, nombre, options = {}) => {
    const confirmed = await notify.confirmDelete(
      "¿Eliminar producto?",
      `¿Estás seguro de que deseas eliminar "${nombre}"? El producto se moverá a la papelera de reciclaje y podrás recuperarlo cuando lo necesites.`
    );
    if (!confirmed) return false;
    try {
      await productosService.deleteProducto(id);
      setLastDeletedProducto({ id, nombre });
      await fetchProductos();
      notify.success(
        "Producto enviado a la papelera",
        `"${nombre}" se movió a la papelera.`,
        options?.onGoToTrash
          ? {
              duration: 7000,
              action: {
                label: "Ir a la papelera",
                onClick: options.onGoToTrash
              }
            }
          : undefined
      );
      return true;
    } catch (err) {
      notify.error("Error al eliminar", err.message || "No se pudo eliminar el producto");
      return false;
    }
  };

  const restoreProducto = async (itemOrId) => {
    const id = typeof itemOrId === "object" && itemOrId !== null
      ? (itemOrId.id || itemOrId.idProducto)
      : itemOrId;
    const nombre = typeof itemOrId === "object" && itemOrId !== null
      ? itemOrId.nombre
      : "";
    if (!id) return false;
    try {
      await productosService.restoreProducto(id);
      setLastDeletedProducto((prev) => (prev && Number(prev.id) === Number(id) ? null : prev));
      await fetchProductos();
      notify.success(
        "Producto recuperado",
        nombre ? `"${nombre}" volvió al catálogo activo.` : "El producto volvió al catálogo activo."
      );
      return true;
    } catch (err) {
      notify.error("Error al recuperar", err.message || "No se pudo recuperar el producto");
      return false;
    }
  };

  const deleteDefinitivoProducto = async (id, nombre) => {
    const confirmed = await notify.confirmDelete(
      "¿Eliminar definitivamente?",
      `Esta acción eliminará permanentemente "${nombre}" de la base de datos y no se podrá recuperar.`
    );
    if (!confirmed) return false;
    try {
      await productosService.hardDeleteProducto(id);
      setLastDeletedProducto((prev) => (prev && Number(prev.id) === Number(id) ? null : prev));
      await fetchPapelera();
      notify.success("Eliminado permanente", `"${nombre}" fue eliminado definitivamente.`);
      return true;
    } catch (err) {
      notify.error("Error al eliminar", err.message || "No se pudo eliminar permanentemente");
      return false;
    }
  };

  const dismissLastDeleted = useCallback(() => {
    setLastDeletedProducto(null);
  }, []);

  return {
    productos,
    papeleraProductos,
    filteredProductos,
    categorias,
    loading,
    viewMode,
    setViewMode,
    searchTerm,
    setSearchTerm,
    filterCategoria,
    setFilterCategoria,
    filterEstado,
    setFilterEstado,
    filterTipo,
    setFilterTipo,
    filterStock,
    setFilterStock,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    lastDeletedProducto,
    dismissLastDeleted,
    refetch: fetchProductos,
    createProducto,
    updateProducto,
    toggleEstadoProducto,
    deleteProducto,
    restoreProducto,
    deleteDefinitivoProducto
  };
}

import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { posService } from "../servicios/posService";
import { subscribeCatalogUpdates, notifyCatalogUpdated } from "@/shared/utils/secureStorage";
import { isVariantActive } from "@/shared/utils/productVariantUtils";
import { getLineKitchenUnits, getOrderableStockLimit } from "@/shared/utils/stockLimitUtils";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { isDrinkProduct, resolveDrinkImage } from "@/shared/components/ui/FastFoodProductModal";

let posLineCounter = 1;
function createPosUiLineId(productoId) {
  posLineCounter += 1;
  return `pos-${productoId || "item"}-${Date.now()}-${posLineCounter}`;
}

function normalizePosCartItem(raw, prodMeta = null, existingLineId = null) {
  const productoId = Number(raw.productoId ?? raw.idProducto ?? raw.id ?? prodMeta?.id ?? prodMeta?.idProducto);
  const esVarianteBase = Boolean(raw.esVarianteBase);
  const varianteId = esVarianteBase
    ? (raw.varianteId ?? raw.idVariante ?? prodMeta?.idVarianteBase ?? null)
    : (raw.varianteId ?? raw.idVariante ?? productoId);
  const cleanName = sanitizeBrandProductName(raw.nombre || prodMeta?.nombre || "Producto");
  const adiciones = Array.isArray(raw.adiciones)
    ? raw.adiciones.map((a) => ({
        ...a,
        idAdicion: Number(a.idAdicion || a.id || a.idInsumo),
        id: Number(a.idAdicion || a.id || a.idInsumo),
        nombre: sanitizeBrandProductName(a.nombre || a.nombreAdicion || "Adición"),
        precio: Number(a.precio || 0),
        cantidad: Math.max(1, Number(a.cantidad || 1))
      }))
    : [];
  const qty = Math.max(1, Number(raw.cantidad) || 1);
  const is2x1Promo = Boolean(raw.is2x1Promo);
  const cantidadCocina = Number(raw.cantidadCocina) || (is2x1Promo ? qty * 2 : qty);
  const obsText = String(raw.observacion ?? raw.observaciones ?? "").trim();
  const stock = Number(
    raw.stock !== undefined && raw.stock !== null
      ? raw.stock
      : (prodMeta?.stock !== undefined ? prodMeta.stock : prodMeta?.stockActual ?? 0)
  );
  const resolvedImage =
    (typeof raw.imagen === "string" && raw.imagen.trim()) ||
    (prodMeta && isDrinkProduct(prodMeta)
      ? resolveDrinkImage({ ...prodMeta, nombre: cleanName })
      : prodMeta?.imagen || "");

  const uiLineId = existingLineId || raw.uiLineId || raw.cartItemId || createPosUiLineId(productoId);

  return {
    ...raw,
    id: productoId,
    idProducto: productoId,
    productoId,
    idVariante: varianteId,
    varianteId,
    esVarianteBase,
    varianteNombre: esVarianteBase ? null : (raw.varianteNombre || null),
    varianteDescripcion: esVarianteBase ? null : (raw.varianteDescripcion || null),
    varianteEspecificaciones: esVarianteBase ? null : (raw.varianteEspecificaciones || null),
    varianteCambios: !esVarianteBase && Array.isArray(raw.varianteCambios) ? raw.varianteCambios : [],
    esVarianteDeEvento: Boolean(!esVarianteBase && raw.esVarianteDeEvento),
    nombre: cleanName,
    precio: Number(raw.precio || 0),
    precioOriginal: raw.precioOriginal ? Number(raw.precioOriginal) : undefined,
    imagen: resolvedImage,
    categoria: raw.categoria ?? prodMeta?.categoria ?? prodMeta?.categoriaNombre,
    idCategoriaProducto: raw.idCategoriaProducto ?? prodMeta?.idCategoriaProducto,
    descripcion: raw.descripcion ?? prodMeta?.descripcion ?? "",
    configuracionCombo: raw.configuracionCombo ?? prodMeta?.configuracionCombo ?? null,
    adiciones,
    cantidad: qty,
    cantidadCocina,
    is2x1Promo,
    observacion: obsText,
    observaciones: obsText,
    ingredientesRemovidos: Array.isArray(raw.ingredientesRemovidos) ? raw.ingredientesRemovidos : [],
    personalizaciones: raw.personalizaciones || {},
    stock,
    splitUnitId: raw.splitUnitId || null,
    uiLineId,
    cartItemId: uiLineId
  };
}

function findCartItemIndex(
  cart,
  productoId,
  varianteId,
  adicionIds,
  observacion = "",
  ingredientesRemovidos = [],
  esVarianteBase = false,
  splitUnitId = null
) {
  if (splitUnitId) return -1;
  const normObs = String(observacion || "").trim().toLowerCase();
  const normRemoved = Array.isArray(ingredientesRemovidos)
    ? ingredientesRemovidos.map((r) => String(r).trim().toLowerCase()).sort().join(",")
    : "";
  return cart.findIndex((it) => {
    if (it.splitUnitId) return false;
    if (Number(it.productoId) !== Number(productoId)) return false;
    if (Boolean(it.esVarianteBase) !== Boolean(esVarianteBase)) return false;
    if (String(it.varianteId ?? "") !== String(varianteId ?? "")) return false;
    const existingAdIds = (it.adiciones || [])
      .map((a) => (typeof a === "object" ? `${a.id || a.idAdicion}x${a.cantidad || 1}` : a))
      .sort()
      .join(",");
    const newAdIds = (adicionIds || []).slice().sort().join(",");
    if (existingAdIds !== newAdIds) return false;
    const existingObs = String(it.observacion || "").trim().toLowerCase();
    const existingRemoved = Array.isArray(it.ingredientesRemovidos)
      ? it.ingredientesRemovidos.map((r) => String(r).trim().toLowerCase()).sort().join(",")
      : "";
    return existingObs === normObs && existingRemoved === normRemoved;
  });
}

function resolveLineIndex(list, keyOrIndex) {
  if (typeof keyOrIndex === "number" && keyOrIndex >= 0 && keyOrIndex < list.length) {
    return keyOrIndex;
  }
  const key = String(keyOrIndex || "");
  if (!key) return -1;
  return list.findIndex((it) => String(it.uiLineId || it.cartItemId) === key);
}

export function usePOS({ initialClienteId = null, onStockLimit = null } = {}) {
  const { user } = useAuth();
  const authenticatedUserId = user?.idUsuario ?? user?.id ?? null;

  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [categoriaActiva, setCategoriaActiva] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [cart, setCart] = useState([]);
  const cartRef = useRef([]);
  const onStockLimitRef = useRef(onStockLimit);
  onStockLimitRef.current = onStockLimit;

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);
  const [clienteId, setClienteId] = useState(initialClienteId);
  const [observacionOrden, setObservacionOrden] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const lastCatalogFetchRef = useRef(0);
  const fetchCatalogPOS = useCallback(async ({ silent = false, forceRefresh = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      lastCatalogFetchRef.current = Date.now();
      const [resCategorias, resProductos] = await Promise.all([
        posService.getCategorias(),
        posService.getProductos(forceRefresh ? { refresh: "true" } : undefined)
      ]);

      const rawCats = Array.isArray(resCategorias)
        ? resCategorias
        : (Array.isArray(resCategorias?.data) ? resCategorias.data : (resCategorias?.data?.data || resCategorias?.data?.categorias || []));

      const activeCategorias = rawCats.filter((c) =>
        (c.estado === "Activo" || c.estado === 1) &&
        c.id !== 0 &&
        c.idCategoriaProducto !== 0 &&
        !c.nombre?.startsWith("__SISTEMA")
      );
      setCategorias(activeCategorias);

      const rawProds = Array.isArray(resProductos)
        ? resProductos
        : (Array.isArray(resProductos?.data) ? resProductos.data : (resProductos?.data?.data || resProductos?.data?.productos || []));

      const activeProductos = rawProds
        .filter((p) =>
          p.id !== 0 &&
          p.idProducto !== 0 &&
          !p.nombre?.startsWith("__SISTEMA")
        )
        .map((p) => {
          const isInactive = p.estado === "Inactivo" || p.estado === 0;
          const rawStock = Number(p.stock !== undefined ? p.stock : (p.stockActual !== undefined ? p.stockActual : 0));
          const finalStock = isInactive ? 0 : rawStock;
          return {
            ...p,
            nombre: sanitizeBrandProductName(p.nombre || ""),
            stock: finalStock,
            agotado: Boolean(p.agotado || isInactive || finalStock <= 0)
          };
        });
      setProductos(activeProductos);
    } catch (e) {
      console.error("Error al cargar catálogo POS:", e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalogPOS({ silent: false, forceRefresh: false });
    const unsub = subscribeCatalogUpdates(() => {
      fetchCatalogPOS({ silent: true, forceRefresh: true });
    });
    const onFocus = () => {
      if (Date.now() - lastCatalogFetchRef.current > 15000) {
        fetchCatalogPOS({ silent: true, forceRefresh: true });
      }
    };
    window.addEventListener("focus", onFocus);
    return () => {
      unsub();
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchCatalogPOS]);

  // Sincronizar carrito POS si un producto cambia de stock/estado/variante sin pisar nombres de variantes o tamaños reales
  useEffect(() => {
    if (!Array.isArray(productos) || productos.length === 0) return;
    setCart((prev) => {
      if (!Array.isArray(prev) || prev.length === 0) return prev;
      const prodMap = new Map(productos.map((p) => [String(p.id || p.idProducto), p]));
      let changed = false;
      const usedQty = new Map();
      const next = [];

      for (const it of prev) {
        const pid = String(it.productoId || "");
        const liveProd = prodMap.get(pid);
        if (!liveProd) {
          changed = true;
          continue;
        }
        const liveStock = Number(liveProd.stock ?? 0);
        if (liveProd.agotado || liveStock <= 0) {
          changed = true;
          continue;
        }

        let livePrice = Number(it.precio || liveProd.precio || 0);
        let liveVarName = it.varianteNombre;
        let effectiveLiveStock = liveStock;
        if (!it.esVarianteBase && it.varianteId && String(it.varianteId) !== pid) {
          const liveVar = (liveProd.variantes || []).find(
            (v) => String(v.idVariante || v.id) === String(it.varianteId) && isVariantActive(v)
          );
          if (!liveVar || liveVar.agotado || (liveVar.stock !== undefined && liveVar.stock !== null && Number(liveVar.stock) <= 0)) {
            changed = true;
            continue;
          }
          if (liveVar.stock !== undefined && liveVar.stock !== null) {
            effectiveLiveStock = Number(liveVar.stock);
          }
          if (Number(liveVar.precio) > 0) livePrice = Number(liveVar.precio);
          if (liveVar.nombre) liveVarName = liveVar.nombre;
        } else if (it.esVarianteBase && Number(liveProd.precio) > 0 && !it.precioOriginal) {
          livePrice = Number(liveProd.precio);
        }

        const used = usedQty.get(pid) || 0;
        const avail = Math.max(0, effectiveLiveStock - used);
        const isPromoLine = Boolean(it.is2x1Promo);
        const maxOrdenable = isPromoLine ? Math.floor(avail / 2) : avail;
        if (maxOrdenable <= 0) {
          changed = true;
          continue;
        }
        const nextQty = Math.min(Number(it.cantidad || 1), maxOrdenable);
        const nextCocina = isPromoLine ? nextQty * 2 : nextQty;
        usedQty.set(pid, used + nextCocina);

        const nextNombre = sanitizeBrandProductName(it.nombre || liveProd.nombre);
        if (
          nextNombre !== it.nombre ||
          Number(livePrice) !== Number(it.precio) ||
          effectiveLiveStock !== Number(it.stock) ||
          nextQty !== Number(it.cantidad) ||
          liveVarName !== it.varianteNombre
        ) {
          changed = true;
          next.push({
            ...it,
            nombre: nextNombre,
            precio: livePrice,
            stock: effectiveLiveStock,
            cantidad: nextQty,
            cantidadCocina: nextCocina,
            varianteNombre: liveVarName
          });
        } else {
          next.push(it);
        }
      }
      return changed ? next : prev;
    });
  }, [productos]);

  const subtotal = useMemo(() => {
    return cart.reduce((acc, it) => {
      const base = (Number(it.precio) || 0) * (Number(it.cantidad) || 1);
      const adds =
        (it.adiciones || []).reduce(
          (a, b) => a + (Number(b.precio) || 0) * (Number(b.cantidad) || 1),
          0
        ) * (Number(it.cantidad) || 1);
      return acc + base + adds;
    }, 0);
  }, [cart]);

  const descuento = 0;
  const total = subtotal - descuento;

  const getProductQuantityInCart = useCallback(
    (productId) => {
      const targetId = Number(productId);
      if (!targetId) return 0;
      return (cartRef.current || cart)
        .filter((it) => Number(it.productoId || it.idProducto || it.id) === targetId)
        .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);
    },
    [cart]
  );

  function addProduct(rawInput) {
    const currentCart = cartRef.current || cart;
    const productoId = Number(rawInput.productoId ?? rawInput.idProducto ?? rawInput.id);
    const prodMeta = (productos || []).find((p) => Number(p.id || p.idProducto) === productoId);
    const normalized = normalizePosCartItem(rawInput, prodMeta);

    const matchedLiveVar =
      !normalized.esVarianteBase && normalized.varianteId && prodMeta && Array.isArray(prodMeta.variantes)
        ? prodMeta.variantes.find((v) => String(v.idVariante || v.id) === String(normalized.varianteId))
        : null;

    const isProdOrVarSoldOut = Boolean(
      rawInput.agotado === true ||
      prodMeta?.agotado === true ||
      matchedLiveVar?.agotado === true ||
      (matchedLiveVar && matchedLiveVar.stock !== undefined && matchedLiveVar.stock !== null && Number(matchedLiveVar.stock) <= 0)
    );
    if (isProdOrVarSoldOut) {
      onStockLimitRef.current?.({
        nombre: normalized.nombre || prodMeta?.nombre || "este producto",
        stock: 0,
        maxAllowed: 0,
        attempted: normalized.cantidad,
        is2x1Promo: Boolean(normalized.is2x1Promo)
      });
      return {
        success: false,
        maxAllowed: 0,
        message: `"${normalized.nombre || prodMeta?.nombre || "Este producto"}" está agotado por falta de stock vigente.`
      };
    }

    // Bloquear si alguna adición/topping adjunta está agotada o sin stock vigente
    const agotadoAd = (rawInput.adiciones || []).find(
      (a) => a && (a.agotado === true || (a.controlarStock !== false && a.stock !== undefined && Number(a.stock) <= 0))
    );
    if (agotadoAd) {
      return {
        success: false,
        maxAllowed: 0,
        message: `La adición "${agotadoAd.nombre || "seleccionada"}" está agotada en este momento.`
      };
    }

    const prodStock = Number(
      matchedLiveVar && matchedLiveVar.stock !== undefined && matchedLiveVar.stock !== null
        ? matchedLiveVar.stock
        : rawInput.stock !== undefined && rawInput.stock !== null
          ? rawInput.stock
          : (prodMeta?.stock !== undefined ? prodMeta.stock : prodMeta?.stockActual ?? 0)
    );
    const totalUnitsInCart = currentCart
      .filter((it) => Number(it.productoId) === productoId)
      .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);

    const qtyToAdd = normalized.cantidad;
    const kitchenUnitsToAdd = normalized.is2x1Promo ? qtyToAdd * 2 : qtyToAdd;

    if (totalUnitsInCart + kitchenUnitsToAdd > prodStock) {
      const maxAllowed = getOrderableStockLimit({
        rawStock: prodStock,
        reservedKitchenUnits: totalUnitsInCart,
        is2x1Promo: normalized.is2x1Promo
      });
      onStockLimitRef.current?.({
        nombre: normalized.nombre || prodMeta?.nombre || "este producto",
        stock: prodStock,
        maxAllowed,
        attempted: qtyToAdd,
        is2x1Promo: Boolean(normalized.is2x1Promo)
      });
      return {
        success: false,
        maxAllowed,
        message: `No es posible pedir esa cantidad porque solo hay ${maxAllowed} disponible(s).`
      };
    }

    let resultUiLineId = normalized.uiLineId;
    setCart((prev) => {
      const totalInCart = prev
        .filter((it) => Number(it.productoId) === productoId)
        .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);

      if (totalInCart + kitchenUnitsToAdd > prodStock) {
        return prev;
      }

      const adicionIds = (normalized.adiciones || []).map((a) => `${a.id || a.idAdicion}x${a.cantidad || 1}`);
      const idx = findCartItemIndex(
        prev,
        productoId,
        normalized.varianteId,
        adicionIds,
        normalized.observacion,
        normalized.ingredientesRemovidos,
        normalized.esVarianteBase,
        normalized.splitUnitId
      );
      let next;
      if (idx >= 0) {
        const newCart = [...prev];
        const newQty = (newCart[idx].cantidad || 0) + qtyToAdd;
        const isPromo = Boolean(newCart[idx].is2x1Promo || normalized.is2x1Promo);
        resultUiLineId = newCart[idx].uiLineId;
        newCart[idx] = {
          ...newCart[idx],
          cantidad: newQty,
          cantidadCocina: isPromo ? newQty * 2 : newQty,
          is2x1Promo: isPromo
        };
        next = newCart;
      } else {
        next = [...prev, { ...normalized, stock: prodStock }];
      }
      cartRef.current = next;
      return next;
    });
    return { success: true, uiLineId: resultUiLineId };
  }

  function increment(keyOrIndex) {
    const currentCart = cartRef.current || cart;
    const idx = resolveLineIndex(currentCart, keyOrIndex);
    const preTarget = idx >= 0 ? currentCart[idx] : null;
    if (!preTarget) return { success: false };

    const preProdMeta = (productos || []).find((p) => Number(p.id || p.idProducto) === Number(preTarget.productoId));
    const preStock = Number(preTarget.stock !== undefined ? preTarget.stock : (preProdMeta?.stock !== undefined ? preProdMeta.stock : 0));
    const preUnits = currentCart
      .filter((it) => Number(it.productoId) === Number(preTarget.productoId))
      .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);
    const preDeltaUnits = preTarget.is2x1Promo ? 2 : 1;

    if (preUnits + preDeltaUnits > preStock) {
      const maxAllowed = preTarget.cantidad || 1;
      onStockLimitRef.current?.({
        nombre: preTarget.nombre,
        stock: preStock,
        maxAllowed,
        attempted: maxAllowed + 1,
        is2x1Promo: Boolean(preTarget.is2x1Promo)
      });
      return { success: false };
    }

    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0 || !prev[i]) return prev;
      const target = prev[i];
      const prodMeta = (productos || []).find((p) => Number(p.id || p.idProducto) === Number(target.productoId));
      const prodStock = Number(target.stock !== undefined ? target.stock : (prodMeta?.stock !== undefined ? prodMeta.stock : 0));

      const totalInCart = prev
        .filter((it) => Number(it.productoId) === Number(target.productoId))
        .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);
      const deltaUnits = target.is2x1Promo ? 2 : 1;

      if (totalInCart + deltaUnits > prodStock) {
        return prev;
      }

      const next = [...prev];
      const newQty = (next[i].cantidad || 0) + 1;
      const isPromo = Boolean(next[i].is2x1Promo);
      next[i] = {
        ...next[i],
        cantidad: newQty,
        cantidadCocina: isPromo ? newQty * 2 : newQty
      };
      cartRef.current = next;
      return next;
    });
    return { success: true };
  }

  function removeItem(keyOrIndex) {
    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0) return prev;
      const next = [...prev];
      next.splice(i, 1);
      cartRef.current = next;
      return next;
    });
  }

  function clearCart() {
    cartRef.current = [];
    setCart([]);
  }

  function decrement(keyOrIndex) {
    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0 || !prev[i]) return prev;
      const next = [...prev];
      const newQty = (next[i].cantidad || 1) - 1;
      if (newQty <= 0) {
        next.splice(i, 1);
      } else {
        const isPromo = Boolean(next[i].is2x1Promo);
        next[i] = {
          ...next[i],
          cantidad: newQty,
          cantidadCocina: isPromo ? newQty * 2 : newQty
        };
      }
      cartRef.current = next;
      return next;
    });
  }

  function updateQuantity(keyOrIndex, nextQty) {
    const qtyNum = Math.floor(Number(nextQty) || 0);
    if (qtyNum <= 0) {
      removeItem(keyOrIndex);
      return { success: true };
    }
    const currentCart = cartRef.current || cart;
    const idx = resolveLineIndex(currentCart, keyOrIndex);
    if (idx < 0 || !currentCart[idx]) return { success: false };
    const target = currentCart[idx];
    const prodMeta = (productos || []).find((p) => Number(p.id || p.idProducto) === Number(target.productoId));
    const prodStock = Number(target.stock !== undefined ? target.stock : prodMeta?.stock ?? 0);
    const otherUnits = currentCart
      .filter((it, i) => i !== idx && Number(it.productoId) === Number(target.productoId))
      .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);
    const desiredKitchenUnits = target.is2x1Promo ? qtyNum * 2 : qtyNum;

    if (otherUnits + desiredKitchenUnits > prodStock) {
      const maxAllowed = getOrderableStockLimit({
        rawStock: prodStock,
        reservedKitchenUnits: otherUnits,
        is2x1Promo: target.is2x1Promo
      });
      onStockLimitRef.current?.({
        nombre: target.nombre,
        stock: prodStock,
        maxAllowed,
        attempted: qtyNum,
        is2x1Promo: Boolean(target.is2x1Promo)
      });
      return { success: false, maxAllowed };
    }

    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0 || !prev[i]) return prev;
      const next = [...prev];
      const isPromo = Boolean(next[i].is2x1Promo);
      next[i] = {
        ...next[i],
        cantidad: qtyNum,
        cantidadCocina: isPromo ? qtyNum * 2 : qtyNum
      };
      cartRef.current = next;
      return next;
    });
    return { success: true };
  }

  function updateItemAdiciones(keyOrIndex, nextAdiciones = []) {
    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0 || !prev[i]) return prev;
      const next = [...prev];
      const cleanAdds = (Array.isArray(nextAdiciones) ? nextAdiciones : []).map((a) => ({
        ...a,
        idAdicion: Number(a.idAdicion || a.id || a.idInsumo),
        id: Number(a.idAdicion || a.id || a.idInsumo),
        nombre: sanitizeBrandProductName(a.nombre || a.nombreAdicion || "Adición"),
        precio: Number(a.precio || 0),
        cantidad: Math.max(1, Number(a.cantidad || 1))
      }));
      next[i] = { ...next[i], adiciones: cleanAdds };
      cartRef.current = next;
      return next;
    });
  }

  function setItemObservacion(keyOrIndex, text) {
    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0 || !prev[i]) return prev;
      const next = [...prev];
      next[i] = { ...next[i], observacion: text, observaciones: text };
      cartRef.current = next;
      return next;
    });
  }

  function toggleAdicion(keyOrIndex, adicion) {
    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0 || !prev[i]) return prev;
      const next = [...prev];
      const item = next[i];
      const targetId = Number(adicion.idAdicion || adicion.id);
      const exists = (item.adiciones || []).some((a) => Number(a.idAdicion || a.id) === targetId);
      const nextAdds = exists
        ? (item.adiciones || []).filter((a) => Number(a.idAdicion || a.id) !== targetId)
        : [
            ...(item.adiciones || []),
            {
              idAdicion: targetId,
              id: targetId,
              nombre: sanitizeBrandProductName(adicion.nombre),
              precio: Number(adicion.precio || 0),
              cantidad: Number(adicion.cantidad || 1)
            }
          ];
      next[i] = { ...item, adiciones: nextAdds };
      cartRef.current = next;
      return next;
    });
  }

  function updateCartItem(keyOrIndex, updatedItem) {
    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0 || !prev[i]) return prev;
      const next = [...prev];
      const existing = next[i];
      const prodId = Number(updatedItem.productoId ?? updatedItem.idProducto ?? existing.productoId);
      const prodMeta = (productos || []).find((p) => Number(p.id || p.idProducto) === prodId);
      next[i] = normalizePosCartItem({ ...existing, ...updatedItem }, prodMeta, existing.uiLineId);
      cartRef.current = next;
      return next;
    });
  }

  /**
   * Reemplaza un ítem inline o separa 1 unidad en una línea independiente (`splitFromOriginal: true`),
   * exactamente igual que el CartDrawer de la Landing.
   */
  function replaceCartItem(keyOrIndex, nextPayload, { splitFromOriginal = false } = {}) {
    const currentCart = cartRef.current || cart;
    const idx = resolveLineIndex(currentCart, keyOrIndex);
    if (idx < 0 || !currentCart[idx]) return { success: false };

    const original = currentCart[idx];
    const targetProdId = Number(nextPayload.productoId ?? nextPayload.idProducto ?? nextPayload.id ?? original.productoId);
    const prodMeta = (productos || []).find((p) => Number(p.id || p.idProducto) === targetProdId);
    const targetStock = Number(
      nextPayload.stock !== undefined && nextPayload.stock !== null
        ? nextPayload.stock
        : (prodMeta?.stock !== undefined ? prodMeta.stock : original.stock ?? 0)
    );

    const isSplitting = Boolean(splitFromOriginal && Number(original.cantidad || 1) > 1);
    const desiredQty = isSplitting ? 1 : Math.max(1, Number(nextPayload.cantidad ?? original.cantidad ?? 1));
    const isPromo = Boolean(nextPayload.is2x1Promo ?? original.is2x1Promo);
    const desiredKitchenUnits = isPromo ? desiredQty * 2 : desiredQty;

    // Validar stock disponible considerando el resto del carrito
    const otherUnits = currentCart.reduce((sum, it, i) => {
      if (Number(it.productoId) !== targetProdId) return sum;
      if (i === idx) {
        if (!isSplitting) return sum;
        const keptQty = Math.max(1, Number(original.cantidad || 1) - 1);
        return sum + (original.is2x1Promo ? keptQty * 2 : keptQty);
      }
      return sum + getLineKitchenUnits(it);
    }, 0);

    if (otherUnits + desiredKitchenUnits > targetStock) {
      const maxAllowed = getOrderableStockLimit({
        rawStock: targetStock,
        reservedKitchenUnits: otherUnits,
        is2x1Promo: isPromo
      });
      onStockLimitRef.current?.({
        nombre: nextPayload.nombre || prodMeta?.nombre || original.nombre,
        stock: targetStock,
        maxAllowed,
        attempted: desiredQty,
        is2x1Promo: isPromo
      });
      return { success: false, maxAllowed };
    }

    const newUiLineId = isSplitting ? createPosUiLineId(targetProdId) : original.uiLineId;
    const normalizedNext = normalizePosCartItem(
      {
        ...original,
        ...nextPayload,
        productoId: targetProdId,
        idProducto: targetProdId,
        id: targetProdId,
        cantidad: desiredQty,
        cantidadCocina: desiredKitchenUnits,
        stock: targetStock,
        splitUnitId: isSplitting ? `split-${Date.now()}-${posLineCounter}` : (original.splitUnitId || null)
      },
      prodMeta,
      newUiLineId
    );

    setCart((prev) => {
      const i = resolveLineIndex(prev, keyOrIndex);
      if (i < 0 || !prev[i]) return prev;
      const next = [...prev];
      if (isSplitting && Number(next[i].cantidad || 1) > 1) {
        const remainingQty = Number(next[i].cantidad) - 1;
        const origPromo = Boolean(next[i].is2x1Promo);
        next[i] = {
          ...next[i],
          cantidad: remainingQty,
          cantidadCocina: origPromo ? remainingQty * 2 : remainingQty
        };
        next.splice(i + 1, 0, normalizedNext);
      } else {
        next[i] = normalizedNext;
      }
      cartRef.current = next;
      return next;
    });

    return { success: true, uiLineId: newUiLineId };
  }

  async function submitOrder(checkoutData = {}) {
    setLoading(true);
    setError(null);
    try {
      const {
        idUsuario = authenticatedUserId,
        tipoEntrega = "En Mesa",
        direccion = "Consumo en Mesa",
        clienteNombre = "",
        metodoPago = "Efectivo",
        datosPago = {},
        observacion = "",
        extraRemovedByLine = null
      } = checkoutData;

      const codigoPedidoGenerado =
        checkoutData.codigoPedido ||
        checkoutData.numeroVenta ||
        `VEN-${String(Date.now()).slice(-4)}`;

      const mergeLineRemoved = (it, idx) => {
        const base = Array.isArray(it.ingredientesRemovidos) ? it.ingredientesRemovidos : [];
        const lineKey = it.uiLineId || it.cartItemId || `${it.productoId}-${idx}`;
        const extra = extraRemovedByLine?.get?.(lineKey) || [];
        if (extra.length === 0) return base;
        const seen = new Set(base.map((r) => String(r).toLowerCase().trim()));
        const out = [...base];
        for (const name of extra) {
          const k = String(name || "").toLowerCase().trim();
          if (k && !seen.has(k)) {
            seen.add(k);
            out.push(name);
          }
        }
        return out;
      };

      const payload = {
        idUsuario: idUsuario ?? authenticatedUserId,
        idCliente: checkoutData.idCliente || clienteId,
        clienteNombre,
        codigoPedido: codigoPedidoGenerado,
        numeroVenta: codigoPedidoGenerado,
        tipoVenta: "PUNTO_DE_VENTA",
        tipoEntrega,
        direccion,
        metodoPago,
        origen: "PUNTO_FISICO",
        tiempoEstimadoEntrega:
          checkoutData.tiempoEstimadoEntrega || (tipoEntrega === "Domicilio" ? "35-45 min" : "15-20 min"),
        empaqueParaLlevar: Boolean(checkoutData.empaqueParaLlevar),
        subtotal,
        descuentoAplicado: checkoutData.descuento || descuento,
        total: checkoutData.total !== undefined ? checkoutData.total : total,
        observacion: observacion || observacionOrden,
        observaciones: {
          codigoPedido: codigoPedidoGenerado,
          numeroVenta: codigoPedidoGenerado,
          tipoEntrega,
          direccion,
          metodoPago,
          clienteNombre,
          origen: "PUNTO_FISICO",
          tiempoEstimadoEntrega:
            checkoutData.tiempoEstimadoEntrega || (tipoEntrega === "Domicilio" ? "35-45 min" : "15-20 min"),
          empaqueParaLlevar: Boolean(checkoutData.empaqueParaLlevar),
          efectivoConCuanto: datosPago.efectivoConCuanto || null,
          vueltoEfectivo: datosPago.vueltoEfectivo || null,
          tarjetaNumero: datosPago.tarjetaUltimos4
            ? `**** ${String(datosPago.tarjetaUltimos4).replace(/\D/g, "").slice(-4)}`
            : (datosPago.tarjetaNumero ? `**** ${String(datosPago.tarjetaNumero).replace(/\D/g, "").slice(-4)}` : null),
          tarjetaVoucher: datosPago.tarjetaVoucher || null,
          transferBanco: datosPago.transferBanco || null,
          transferenciaReferencia: datosPago.transferenciaReferencia || null,
          especificaciones: observacion || observacionOrden || "",
          productos: cart.map((it, idx) => {
            const itAdds = (it.adiciones || []).reduce(
              (s, a) => s + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
              0
            );
            const lineTotal = ((Number(it.precio) || 0) + itAdds) * (it.cantidad || 1);
            const is2x1 = Boolean(
              it.is2x1Promo ||
                it.nombre?.toLowerCase().includes("2x1") ||
                it.observacion?.toLowerCase().includes("2x1")
            );
            const kQty = it.cantidadCocina || (is2x1 ? (it.cantidad || 1) * 2 : (it.cantidad || 1));
            const mergedRemoved = mergeLineRemoved(it, idx);
            return {
              idProducto: it.productoId,
              idVariante: it.esVarianteBase ? null : it.varianteId,
              esVarianteBase: Boolean(it.esVarianteBase),
              varianteNombre: it.esVarianteBase ? null : (it.varianteNombre || null),
              varianteDescripcion: it.esVarianteBase ? null : (it.varianteDescripcion || null),
              varianteEspecificaciones: it.esVarianteBase ? null : (it.varianteEspecificaciones || null),
              varianteCambios: !it.esVarianteBase && Array.isArray(it.varianteCambios) ? it.varianteCambios : [],
              esVarianteDeEvento: Boolean(!it.esVarianteBase && it.esVarianteDeEvento),
              nombre: sanitizeBrandProductName(it.nombre),
              cantidad: it.cantidad,
              cantidadCocina: kQty,
              is2x1Promo: is2x1,
              precioUnitario: Number(it.precio) || 0,
              total: lineTotal,
              observaciones: it.observacion || "",
              ingredientesRemovidos: mergedRemoved,
              personalizaciones: it.personalizaciones || {},
              adiciones: it.adiciones || []
            };
          })
        },
        estado: "PENDIENTE",
        estadoEntrega: "PENDIENTE",
        items: cart.map((it, idx) => {
          const itAdds = (it.adiciones || []).reduce(
            (s, a) => s + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
            0
          );
          const lineTotal = ((Number(it.precio) || 0) + itAdds) * (it.cantidad || 1);
          const is2x1 = Boolean(
            it.is2x1Promo ||
              it.nombre?.toLowerCase().includes("2x1") ||
              it.observacion?.toLowerCase().includes("2x1")
          );
          const kQty = it.cantidadCocina || (is2x1 ? (it.cantidad || 1) * 2 : (it.cantidad || 1));
          const mergedRemoved = mergeLineRemoved(it, idx);
          return {
            idProducto: it.productoId,
            idVariante: it.esVarianteBase ? null : it.varianteId,
            esVarianteBase: Boolean(it.esVarianteBase),
            varianteNombre: it.esVarianteBase ? null : (it.varianteNombre || null),
            varianteDescripcion: it.esVarianteBase ? null : (it.varianteDescripcion || null),
            varianteEspecificaciones: it.esVarianteBase ? null : (it.varianteEspecificaciones || null),
            varianteCambios: !it.esVarianteBase && Array.isArray(it.varianteCambios) ? it.varianteCambios : [],
            esVarianteDeEvento: Boolean(!it.esVarianteBase && it.esVarianteDeEvento),
            cantidad: it.cantidad,
            cantidadCocina: kQty,
            is2x1Promo: is2x1,
            precioUnitario: Number(it.precio) || 0,
            subtotal: lineTotal,
            adiciones: (it.adiciones || []).map((a) => ({
              idAdicion: a.idAdicion || a.id || a.idInsumo,
              id: a.idAdicion || a.id || a.idInsumo,
              nombre: a.nombre,
              precio: Number(a.precio || 0),
              cantidad: Math.max(1, Math.floor(Number(a.cantidad || 1)))
            })),
            observacion: it.observacion || "",
            ingredientesRemovidos: mergedRemoved,
            personalizaciones: it.personalizaciones || {},
            nombre: sanitizeBrandProductName(it.nombre)
          };
        })
      };

      const res = await posService.createVenta(payload);
      const enrichedRes =
        res && typeof res === "object"
          ? {
              ...res,
              codigoPedido: res.codigoPedido || res.numeroVenta || res.codigo || codigoPedidoGenerado,
              numeroVenta: res.numeroVenta || res.codigoPedido || res.codigo || codigoPedidoGenerado
            }
          : { codigoPedido: codigoPedidoGenerado, numeroVenta: codigoPedidoGenerado };
      cartRef.current = [];
      setCart([]);
      // Refrescar inmediatamente el catálogo POS y notificar a otras pestañas para reflejar productos/adiciones agotados
      notifyCatalogUpdated();
      fetchCatalogPOS({ silent: true, forceRefresh: true }).catch(() => {});
      return enrichedRes;
    } catch (e) {
      console.error(e);
      setError(e);
      throw e;
    } finally {
      setLoading(false);
    }
  }

  return {
    categorias,
    productos,
    categoriaActiva,
    setCategoriaActiva,
    searchTerm,
    setSearchTerm,
    cart,
    addProduct,
    updateCartItem,
    replaceCartItem,
    updateQuantity,
    updateItemAdiciones,
    getProductQuantityInCart,
    increment,
    decrement,
    removeItem,
    clearCart,
    toggleAdicion,
    setItemObservacion,
    subtotal,
    descuento,
    total,
    clienteId,
    setClienteId,
    observacionOrden,
    setObservacionOrden,
    submitOrder,
    refreshCatalog: fetchCatalogPOS,
    loading,
    error
  };
}

export default usePOS;

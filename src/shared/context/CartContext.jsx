import { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { loadStoredCart, saveStoredCart, clearStoredCart } from "@/shared/utils/secureStorage";
import { isEventActiveInColombia } from "@/shared/utils/dateUtils";
import { isVariantActive } from "@/shared/utils/productVariantUtils";
import { sanitizeDishAdicionesList } from "@/shared/utils/adicionUtils";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { detectDrinkProfile, detectDrinkSizeIdFromItem, getDrinkBottleImageForProfile } from "@/shared/utils/drinkVariantUtils";
import {
  getLineKitchenUnits,
  getOrderableStockLimit,
  buildStockLimitMessage
} from "@/shared/utils/stockLimitUtils";
import {
  getItemStockBucketKey,
  getBucketReservedUnitsInCart,
  resolveComboDrinkConfig,
  trimComboDrinksList,
  formatComboDrinksObservation
} from "@/shared/utils/comboDrinkUtils";
import {
  buildCatalogInventoryIndex,
  computeLiveAvailableStock,
  reconcileCartToSharedInventory
} from "@/shared/utils/sharedInventoryUtils";

export const IVA_RATE = 0.19;
const CartContext = createContext(undefined);

let uiLineCounter = 0;
export function ensureCartUiLineId(existingUiLineId = null) {
  if (typeof existingUiLineId === "string" && existingUiLineId.trim()) {
    return existingUiLineId;
  }
  uiLineCounter += 1;
  return `cf_uiline_${Date.now()}_${uiLineCounter}`;
}

function findBestLiveEventMatch(prodEvents = [], liveBasePrice, prodId, liveCatalogProdBase) {
  let bestMatch = null;
  let bestPrice = Infinity;
  for (const evt of prodEvents) {
    const candidatePrice = resolveLiveEventPrice(
      liveBasePrice,
      evt,
      prodId,
      liveCatalogProdBase
    );
    if (candidatePrice !== null && candidatePrice < bestPrice) {
      bestPrice = candidatePrice;
      bestMatch = { evt, price: candidatePrice };
    }
  }
  return bestMatch;
}

function resolveLiveEventPrice(basePrice, evt, prodId, prodBasePrice = null, allow2x1 = false) {
  if (!evt || !(Number(basePrice) > 0)) return null;
  const base = Number(basePrice);
  const catalogBase = Number(prodBasePrice || 0);
  const isCustomPricedVariant = catalogBase > 0 && Math.abs(base - catalogBase) > 0.01;

  const rawEvtText = `${evt.tipoEvento || ""} ${evt.tipo || ""} ${evt.nombreEvento || evt.nombre || ""}`
    .toLowerCase();
  const is2x1Event = rawEvtText.includes("2x1") || rawEvtText.includes("paga 1");
  // Los eventos 2x1 solo aplican cuando el ítem del carrito fue agregado desde la promoción 2x1
  if (is2x1Event && !allow2x1) return null;

  let asociacion = null;
  if (evt.productosAsociados) {
    try {
      const list = typeof evt.productosAsociados === "string"
        ? JSON.parse(evt.productosAsociados)
        : evt.productosAsociados;
      if (Array.isArray(list)) {
        asociacion = list.find((a) => String(a?.idProducto || a?.id) === String(prodId)) || null;
      }
    } catch (_) {}
  }

  const hasExplicitTarget =
    (evt.idProducto !== undefined && evt.idProducto !== null) || Boolean(evt.productosAsociados);
  const isPrimaryProduct = String(evt.idProducto) === String(prodId);
  if (hasExplicitTarget && !asociacion && !isPrimaryProduct) return null;

  const descuento = Number(asociacion?.descuento ?? evt.descuento ?? 0);
  const nuevoPrecio = asociacion
    ? Number(asociacion.precioPromocional || asociacion.nuevoPrecio || 0)
    : Number(evt.nuevoPrecio || 0);

  if (isCustomPricedVariant) {
    if (Number.isFinite(nuevoPrecio) && nuevoPrecio > 0 && catalogBase > 0 && nuevoPrecio < catalogBase) {
      return Math.max(0, Math.round(base - (catalogBase - nuevoPrecio)));
    }
    if (!is2x1Event && Number.isFinite(descuento) && descuento > 0 && descuento < 100) {
      return Math.max(0, Math.round(base * (1 - descuento / 100)));
    }
    return null;
  }

  if (Number.isFinite(nuevoPrecio) && nuevoPrecio > 0) return Math.round(nuevoPrecio);
  if (!is2x1Event && Number.isFinite(descuento) && descuento > 0 && descuento < 100) {
    return Math.max(0, Math.round(base * (1 - descuento / 100)));
  }
  return null;
}

/**
 * Generates a unique, deterministic ID for an item in the cart based on:
 * - Product ID / Variant ID / Sabor
 * - Selected additions (id and quantity)
 * - Any special instructions
 */
export function generateCartItemId(item) {
  const prodId = item.id || item.idProducto;
  const varKey = item.esVarianteBase
    ? '_var[BASE]'
    : (item.idVariante && (String(item.idVariante) !== String(prodId) || item.varianteNombre || item.esVarianteDeEvento) ? `_var[${item.idVariante}]` : '');
  const saborKey = item.sabor ? `_sabor[${String(item.sabor).toLowerCase().trim()}]` : '';
  const evtKey = item.eventoInfo?.idEvento || (item.isEvento ? 'evt' : '');
  const adicionesKey = (item.adiciones || [])
    .map((a) => `${a.idAdicion || a.id}:${a.cantidad || 1}`)
    .sort()
    .join(",");
  const removedKey = Array.isArray(item.ingredientesRemovidos) && item.ingredientesRemovidos.length > 0
    ? `__sin[${[...item.ingredientesRemovidos].sort().join(",").toLowerCase()}]`
    : '';
  const comboDrinksKey = Array.isArray(item.bebidasDelCombo) && item.bebidasDelCombo.length > 0
    ? `__cdrk[${item.bebidasDelCombo.map((d) => `${d.idProducto || d.id}:${d.cantidad || 1}`).sort().join(",")}]`
    : '';
  const obsKey = (item.observaciones || item.instrucciones || item.observacion || "").trim().toLowerCase();
  const splitKey = item.splitUnitId ? `__sep[${item.splitUnitId}]` : '';
  return `${prodId}${varKey}${saborKey}__evt[${evtKey}]__ads[${adicionesKey}]${removedKey}${comboDrinksKey}__obs[${obsKey}]${splitKey}`;
}

export function CartProvider({ children }) {
  const [cart, setCart] = useState(() => {
    try {
      const parsed = loadStoredCart();
      if (Array.isArray(parsed)) {
        return parsed.map((it) => {
          const cleanAds = Array.isArray(it?.adiciones)
            ? sanitizeDishAdicionesList(it.adiciones, it)
            : [];
          const nextIt = {
            ...it,
            nombre: sanitizeBrandProductName(it?.nombre),
            adiciones: cleanAds,
            uiLineId: ensureCartUiLineId(it?.uiLineId)
          };
          return {
            ...nextIt,
            cartItemId: generateCartItemId(nextIt)
          };
        });
      }
      return [];
    } catch (e) {
      console.warn("Error rehidratando carrito de compras:", e);
      return [];
    }
  });

  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  const catalogProductsRef = useRef([]);
  const catalogIndexRef = useRef({ productById: new Map(), insumoMap: new Map() });
  const [catalogInventoryVersion, setCatalogInventoryVersion] = useState(0);

  const registerCatalogInventory = useCallback((productosCatalogo = []) => {
    if (!Array.isArray(productosCatalogo) || productosCatalogo.length === 0) return;
    catalogProductsRef.current = productosCatalogo;
    catalogIndexRef.current = buildCatalogInventoryIndex(productosCatalogo);
    setCatalogInventoryVersion((v) => v + 1);
  }, []);

  const getLiveAvailableStock = useCallback(
    (productOrItem, options = {}) => {
      const idx =
        options?.catalogProducts && Array.isArray(options.catalogProducts) && options.catalogProducts.length > 0
          ? options.catalogProducts
          : catalogIndexRef.current;
      return computeLiveAvailableStock(productOrItem, cartRef.current || cart, idx, options);
    },
    [cart, catalogInventoryVersion]
  );

  const autoFitCartToStock = useCallback((productosCatalogo = null) => {
    const sourceCatalog =
      Array.isArray(productosCatalogo) && productosCatalogo.length > 0
        ? productosCatalogo
        : catalogProductsRef.current;
    if (Array.isArray(productosCatalogo) && productosCatalogo.length > 0) {
      catalogProductsRef.current = productosCatalogo;
      catalogIndexRef.current = buildCatalogInventoryIndex(productosCatalogo);
      setCatalogInventoryVersion((v) => v + 1);
    }
    if (!Array.isArray(sourceCatalog) || sourceCatalog.length === 0) {
      return { changed: false, adjustedCount: 0, removedCount: 0, changes: [] };
    }
    const result = reconcileCartToSharedInventory(
      cartRef.current || [],
      sourceCatalog,
      generateCartItemId
    );
    const changed = result.adjustedCount > 0 || result.removedCount > 0;
    if (changed) {
      cartRef.current = result.nextCart;
      setCart(result.nextCart);
    }
    return { ...result, changed };
  }, []);

  // Persist cart on changes (codificado y organizado bajo `cf_cart`)
  useEffect(() => {
    saveStoredCart(cart);
  }, [cart]);

  /**
   * Returns the total kitchen units reserved in the cart for a given product or drink-size bucket.
   * Las bebidas 1.5L y 2.5L manejan su bucket de stock aparte del tamaño base 400ml.
   */
  const getProductQuantityInCart = (productIdOrItem, hint = null) => {
    return getBucketReservedUnitsInCart(cartRef.current || cart, productIdOrItem, {
      hint,
      getUnits: getLineKitchenUnits
    });
  };

  /**
   * Checks if an addition of `qty` units is allowed according to product/variant stock
   * Returns { allowed: boolean, maxAvailable: number, currentInCart: number }
   */
  const checkStockAvailability = (item, qtyToAdd = 1) => {
    const stock = Number(item.stock !== undefined ? item.stock : (item.stockActual !== undefined ? item.stockActual : 0));
    const inCart = getProductQuantityInCart(item);
    const is2x1 = Boolean(item?.is2x1Promo);
    const reqUnits = is2x1 ? qtyToAdd * 2 : qtyToAdd;
    const maxAvailable = getOrderableStockLimit({
      rawStock: stock,
      reservedKitchenUnits: inCart,
      is2x1Promo: is2x1
    });
    return {
      allowed: inCart + reqUnits <= stock,
      stock,
      currentInCart: inCart,
      maxAvailable
    };
  };

  /**
   * Adds one item or an array of items to the cart atomically without race conditions or state overwriting.
   */
  const addToCart = (itemOrItems) => {
    const items = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
    if (items.length === 0) return { success: true, addedCount: 0 };

    let currentCart = [...(cartRef.current || cart)];
    let lastError = null;
    let addedCount = 0;

    for (const rawItem of items) {
      if (!rawItem) continue;
      const sanitizedNameItem = {
        ...rawItem,
        nombre: sanitizeBrandProductName(rawItem.nombre)
      };
      const item = Array.isArray(sanitizedNameItem.adiciones)
        ? {
            ...sanitizedNameItem,
            adiciones: sanitizeDishAdicionesList(sanitizedNameItem.adiciones, sanitizedNameItem)
          }
        : sanitizedNameItem;
      const cartItemId = generateCartItemId(item);
      const stock = Number(item.stock !== undefined ? item.stock : (item.stockActual !== undefined ? item.stockActual : 0));
      const qtyToAdd = Number(item.cantidad || 1);
      const is2x1 = Boolean(item.is2x1Promo);

      // Calculate current total kitchen units for this exact stock bucket (400ml vs 1.5L vs 2.5L separados)
      const otherLinesUnits = getBucketReservedUnitsInCart(currentCart, item, {
        excludeLineId: cartItemId,
        getUnits: getLineKitchenUnits
      });

      const existingIndex = currentCart.findIndex((it) => it.cartItemId === cartItemId);
      const currentLineQty = existingIndex >= 0 ? Number(currentCart[existingIndex].cantidad || 0) : 0;
      const newLineQty = currentLineQty + qtyToAdd;
      const existingLineIs2x1 = existingIndex >= 0 ? Boolean(currentCart[existingIndex].is2x1Promo || is2x1) : is2x1;
      const newLineUnits = existingLineIs2x1 ? newLineQty * 2 : newLineQty;
      const currentLineUnits = existingIndex >= 0 ? getLineKitchenUnits(currentCart[existingIndex]) : 0;

      if (otherLinesUnits + newLineUnits > stock) {
        const allowedForThisLine = getOrderableStockLimit({
          rawStock: stock,
          reservedKitchenUnits: otherLinesUnits + currentLineUnits,
          is2x1Promo: existingLineIs2x1
        });
        lastError = {
          success: false,
          message: buildStockLimitMessage({
            productName: item.nombre,
            attemptedQty: qtyToAdd,
            maxOrderableQty: allowedForThisLine,
            is2x1Promo: existingLineIs2x1
          }),
          allowedForThisLine
        };
        continue;
      }

      // Validación MRP en tiempo real de insumos compartidos en todo el carrito
      if (catalogIndexRef.current.insumoMap.size > 0) {
        const mrpCheck = computeLiveAvailableStock(item, currentCart, catalogIndexRef.current, {
          is2x1Promo: existingLineIs2x1
        });
        if (qtyToAdd > mrpCheck.maxOrderable) {
          const limName = mrpCheck.limitingInsumo?.nombre;
          lastError = {
            success: false,
            message: limName
              ? (mrpCheck.maxOrderable <= 0
                  ? `No puedes agregar "${item.nombre}" porque ya reservaste todo el stock disponible de ${limName} en otros productos de tu carrito.`
                  : `Solo puedes agregar ${mrpCheck.maxOrderable} unidad(es) más de "${item.nombre}" debido al stock compartido de ${limName} con otros productos de tu carrito.`)
              : buildStockLimitMessage({
                  productName: item.nombre,
                  attemptedQty: qtyToAdd,
                  maxOrderableQty: mrpCheck.maxOrderable,
                  is2x1Promo: existingLineIs2x1
                }),
            allowedForThisLine: mrpCheck.maxOrderable,
            limitingInsumo: mrpCheck.limitingInsumo || null
          };
          continue;
        }
      }

      if (existingIndex >= 0) {
        currentCart[existingIndex] = {
          ...currentCart[existingIndex],
          ...item,
          uiLineId: ensureCartUiLineId(currentCart[existingIndex].uiLineId),
          cartItemId,
          cantidad: newLineQty,
          is2x1Promo: existingLineIs2x1,
          cantidadCocina: existingLineIs2x1 ? newLineQty * 2 : newLineQty,
          stock: stock
        };
      } else {
        currentCart.push({
          ...item,
          uiLineId: ensureCartUiLineId(item.uiLineId),
          cartItemId,
          cantidad: qtyToAdd,
          is2x1Promo: is2x1,
          cantidadCocina: is2x1 ? qtyToAdd * 2 : qtyToAdd,
          stock: stock
        });
      }
      addedCount++;
    }

    if (addedCount > 0) {
      cartRef.current = currentCart;
      setCart(currentCart);
    }

    if (lastError && addedCount === 0) {
      return lastError;
    }

    return { success: true, addedCount };
  };

  const removeFromCart = (cartItemIdOrId) => {
    setCart((prev) => {
      const next = prev.filter(
        (item) =>
          item.cartItemId !== cartItemIdOrId &&
          item.uiLineId !== cartItemIdOrId &&
          String(item.id || item.idProducto) !== String(cartItemIdOrId)
      );
      cartRef.current = next;
      return next;
    });
  };

  const updateQuantity = (cartItemIdOrId, delta) => {
    const currentList = cartRef.current || cart;
    const preTarget = currentList.find(
      (it) =>
        it.cartItemId === cartItemIdOrId ||
        it.uiLineId === cartItemIdOrId ||
        String(it.id || it.idProducto) === String(cartItemIdOrId)
    );
    if (!preTarget) return { success: false, message: "Producto no encontrado en el carrito." };

    const preStock = Number(preTarget.stock !== undefined ? preTarget.stock : (preTarget.stockActual !== undefined ? preTarget.stockActual : 0));
    if (delta > 0) {
      const otherUnits = getBucketReservedUnitsInCart(currentList, preTarget, {
        excludeLineId: preTarget.cartItemId,
        getUnits: getLineKitchenUnits
      });
      const nextTargetQty = Number(preTarget.cantidad || 1) + delta;
      const nextTargetUnits = preTarget.is2x1Promo ? nextTargetQty * 2 : nextTargetQty;
      if (otherUnits + nextTargetUnits > preStock) {
        return {
          success: false,
          message: `No es posible pedir esa cantidad porque solo hay ${Math.max(0, preStock)} unidades disponibles en stock de ${preTarget.nombre}.`
        };
      }
      if (catalogIndexRef.current.insumoMap.size > 0) {
        const mrpDelta = computeLiveAvailableStock(preTarget, currentList, catalogIndexRef.current, {
          is2x1Promo: Boolean(preTarget.is2x1Promo)
        });
        if (delta > mrpDelta.maxOrderable) {
          const limName = mrpDelta.limitingInsumo?.nombre;
          return {
            success: false,
            message: limName
              ? `No puedes sumar más "${preTarget.nombre}": el ingrediente compartido ${limName} ya está reservado al máximo en tu carrito.`
              : `No es posible pedir esa cantidad porque solo puedes sumar ${Math.max(0, mrpDelta.maxOrderable)} unidad(es) más de ${preTarget.nombre}.`
          };
        }
      }
    }

    setCart((prev) => {
      const target = prev.find(
        (it) =>
          it.cartItemId === cartItemIdOrId ||
          it.uiLineId === cartItemIdOrId ||
          String(it.id || it.idProducto) === String(cartItemIdOrId)
      );
      if (!target) return prev;

      const stock = Number(target.stock !== undefined ? target.stock : (target.stockActual !== undefined ? target.stockActual : 0));

      if (delta > 0) {
        const otherLinesUnits = getBucketReservedUnitsInCart(prev, target, {
          excludeLineId: target.cartItemId,
          getUnits: getLineKitchenUnits
        });
        const nextQtyCheck = target.cantidad + delta;
        const nextUnitsCheck = target.is2x1Promo ? nextQtyCheck * 2 : nextQtyCheck;

        if (otherLinesUnits + nextUnitsCheck > stock) {
          // Exceeds stock limit
          return prev;
        }
      }

      const next = prev
        .map((item) => {
          if (item.cartItemId === target.cartItemId && item.uiLineId === target.uiLineId) {
            const newQuantity = item.cantidad + delta;
            if (newQuantity <= 0) {
              return { ...item, cantidad: 0 };
            }
            let nextComboDrinks = item.bebidasDelCombo;
            let nextObs = item.observaciones || item.observacion || "";
            if (delta < 0 && Array.isArray(item.bebidasDelCombo) && item.bebidasDelCombo.length > 0) {
              const comboCfg = resolveComboDrinkConfig(item);
              const perUnit = comboCfg.requiredDrinksPerUnit || 1;
              const targetDrinksTotal = newQuantity * perUnit;
              const currentDrinksTotal = item.bebidasDelCombo.reduce((s, d) => s + Number(d.cantidad || 0), 0);
              if (currentDrinksTotal > targetDrinksTotal) {
                nextComboDrinks = trimComboDrinksList(item.bebidasDelCombo, currentDrinksTotal - targetDrinksTotal);
                nextObs = formatComboDrinksObservation(nextObs, nextComboDrinks);
              }
            }
            const updatedLine = {
              ...item,
              cantidad: newQuantity,
              cantidadCocina: item.is2x1Promo ? newQuantity * 2 : newQuantity,
              ...(nextComboDrinks !== undefined ? { bebidasDelCombo: nextComboDrinks } : {}),
              ...(nextObs !== (item.observaciones || item.observacion || "")
                ? { observacion: nextObs, observaciones: nextObs }
                : {})
            };
            updatedLine.cartItemId = generateCartItemId(updatedLine);
            return updatedLine;
          }
          return item;
        })
        .filter((item) => item.cantidad > 0);

      cartRef.current = next;
      return next;
    });
    return { success: true };
  };

  const clearCart = () => {
    cartRef.current = [];
    setCart([]);
    clearStoredCart();
  };

  /**
   * Permite editar las adiciones/toppings de un ítem ya presente en el carrito sin tener que eliminarlo.
   * Conserva `uiLineId` estable para no desmontar la tarjeta de React mientras el usuario interactúa.
   */
  const updateItemAdiciones = (cartItemIdOrLineId, newAdiciones = []) => {
    const prev = cartRef.current || cart;
    const idx = prev.findIndex(
      (it) => it.cartItemId === cartItemIdOrLineId || it.uiLineId === cartItemIdOrLineId
    );
    if (idx === -1) return cartItemIdOrLineId;

    const target = prev[idx];
    const stableUiLineId = ensureCartUiLineId(target.uiLineId);
    const sanitizedInput = sanitizeDishAdicionesList(newAdiciones, target);
    const normalized = sanitizedInput
      .filter((a) => a && Number(a.cantidad || 1) > 0)
      .map((a) => ({
        idAdicion: a.idAdicion || a.id,
        nombre: a.nombre,
        precio: Number(a.precio || 0),
        cantidad: Math.max(1, Number(a.cantidad || 1)),
        unidadMedida: a.unidadMedida || undefined,
        porcionMinimaCantidad: a.porcionMinimaCantidad ?? undefined,
        porcionMinimaUnidad: a.porcionMinimaUnidad || undefined,
        imagen: a.imagen || ""
      }));

    const updatedItem = {
      ...target,
      uiLineId: stableUiLineId,
      adiciones: normalized
    };
    const nextCartItemId = generateCartItemId(updatedItem);
    updatedItem.cartItemId = nextCartItemId;

    const duplicateIdx = prev.findIndex((it, i) => i !== idx && it.cartItemId === nextCartItemId);
    let next;
    if (duplicateIdx !== -1) {
      next = prev
        .map((it, i) =>
          i === duplicateIdx
            ? { ...it, cantidad: Number(it.cantidad || 1) + Number(target.cantidad || 1) }
            : it
        )
        .filter((_, i) => i !== idx);
    } else {
      next = prev.map((it, i) => (i === idx ? updatedItem : it));
    }

    cartRef.current = next;
    setCart(next);
    return nextCartItemId;
  };

  /**
   * Reemplaza (o separa una unidad de) un ítem existente del carrito al editar su variante,
   * ingredientes, notas, tamaño o al cambiarlo por otro plato/bebida directamente desde el carrito.
   * Conserva `uiLineId` estable en ediciones in-situ y crea un nuevo `uiLineId` solo al separar unidades.
   */
  const replaceCartItem = (oldCartItemIdOrLineId, newItem, { splitFromOriginal = false } = {}) => {
    if (!newItem) return { success: false, message: "Ítem inválido." };
    const prev = [...(cartRef.current || cart)];
    const oldIdx = prev.findIndex(
      (it) =>
        it.cartItemId === oldCartItemIdOrLineId || it.uiLineId === oldCartItemIdOrLineId
    );
    if (oldIdx === -1) {
      return addToCart(newItem);
    }

    const oldItem = prev[oldIdx];
    const oldUiLineId = ensureCartUiLineId(oldItem.uiLineId);
    const newProdId = newItem.id || newItem.idProducto;
    const stock = Number(
      newItem.stock !== undefined
        ? newItem.stock
        : newItem.stockActual !== undefined
          ? newItem.stockActual
          : 0
    );
    const newQty = Math.max(1, Number(newItem.cantidad || 1));
    const oldQty = Math.max(1, Number(oldItem.cantidad || 1));
    const shouldSplit = Boolean(splitFromOriginal && oldQty > newQty);
    const remainingOldQty = shouldSplit ? oldQty - newQty : 0;

    // Validar stock disponible descontando las otras líneas del mismo bucket de stock (1.5L y 2.5L separados de 400ml)
    if (stock > 0) {
      const newBucketKey = getItemStockBucketKey(newItem);
      const oldBucketKey = getItemStockBucketKey(oldItem);
      const otherLinesUnits = getBucketReservedUnitsInCart(prev, newItem, {
        excludeLineId: oldItem.cartItemId,
        getUnits: getLineKitchenUnits
      });

      const sameBucketAsOld = oldBucketKey === newBucketKey;
      const keptOldUnitsForSameProd =
        sameBucketAsOld && shouldSplit
          ? (oldItem.is2x1Promo ? remainingOldQty * 2 : remainingOldQty)
          : 0;
      const newLineUnits = newItem.is2x1Promo ? newQty * 2 : newQty;

      if (otherLinesUnits + keptOldUnitsForSameProd + newLineUnits > stock) {
        return {
          success: false,
          message: `No es posible pedir esa cantidad porque solo hay ${stock} unidades disponibles en stock de ${newItem.nombre}.`
        };
      }
    }

    const assignedUiLineId = shouldSplit ? ensureCartUiLineId(null) : oldUiLineId;
    const assignedSplitUnitId = shouldSplit
      ? newItem.splitUnitId || `sep_${Date.now()}_${++uiLineCounter}`
      : oldItem.splitUnitId || newItem.splitUnitId || undefined;
    const normalizedNew = {
      ...newItem,
      uiLineId: assignedUiLineId,
      ...(assignedSplitUnitId ? { splitUnitId: assignedSplitUnitId } : {}),
      adiciones: Array.isArray(newItem.adiciones)
        ? sanitizeDishAdicionesList(newItem.adiciones, newItem)
        : [],
      cantidad: newQty,
      stock
    };
    const nextCartItemId = generateCartItemId(normalizedNew);
    normalizedNew.cartItemId = nextCartItemId;

    let next = [];
    if (shouldSplit) {
      prev.forEach((it, idx) => {
        if (idx === oldIdx) {
          next.push({ ...it, uiLineId: oldUiLineId, cantidad: remainingOldQty });
          next.push(normalizedNew);
        } else {
          next.push(it);
        }
      });
    } else {
      next = prev.map((it, idx) => (idx === oldIdx ? normalizedNew : it));
    }

    // Consolidar si tras editar coincide exactamente con otra línea existente del carrito
    const consolidated = [];
    let survivingUiLineId = assignedUiLineId;
    for (const line of next) {
      const dupIdx = consolidated.findIndex((c) => c.cartItemId === line.cartItemId);
      if (dupIdx >= 0) {
        const mergedQty = Number(consolidated[dupIdx].cantidad || 1) + Number(line.cantidad || 1);
        const mergedIs2x1 = Boolean(consolidated[dupIdx].is2x1Promo || line.is2x1Promo);
        consolidated[dupIdx] = {
          ...consolidated[dupIdx],
          cantidad: mergedQty,
          is2x1Promo: mergedIs2x1,
          cantidadCocina: mergedIs2x1 ? mergedQty * 2 : mergedQty
        };
        if (line.uiLineId === assignedUiLineId) {
          survivingUiLineId = consolidated[dupIdx].uiLineId;
        }
      } else {
        consolidated.push({
          ...line,
          uiLineId: ensureCartUiLineId(line.uiLineId)
        });
      }
    }

    cartRef.current = consolidated;
    setCart(consolidated);
    return {
      success: true,
      cartItemId: nextCartItemId,
      uiLineId: survivingUiLineId,
      splitCreated: shouldSplit
    };
  };

  /**
   * Reconcilia los ítems persistidos en localStorage contra el catálogo vivo del backend
   * para que cambios en nombre, precio, imagen, stock, variantes, eventos o adiciones
   * se reflejen de inmediato en el carrito y ventas.
   */
  const syncCartWithCatalog = useCallback((productosCatalogo = [], eventosActivos = [], adicionesCatalogo = []) => {
    if (!Array.isArray(productosCatalogo) || productosCatalogo.length === 0) {
      return { changed: false, removedCount: 0, updatedCount: 0 };
    }

    // Registrar siempre el índice MRP del catálogo aunque el carrito esté vacío
    catalogProductsRef.current = productosCatalogo;
    catalogIndexRef.current = buildCatalogInventoryIndex(productosCatalogo);
    setCatalogInventoryVersion((v) => v + 1);

    const current = cartRef.current || [];
    if (current.length === 0) {
      return { changed: false, removedCount: 0, updatedCount: 0 };
    }

    const prodMap = new Map();
    productosCatalogo.forEach((p) => {
      const pid = p?.id ?? p?.idProducto;
      if (pid !== undefined && pid !== null) prodMap.set(String(pid), p);
    });

    const adicMap = new Map();
    (Array.isArray(adicionesCatalogo) ? adicionesCatalogo : []).forEach((a) => {
      const aid = a?.idAdicion ?? a?.id;
      if (aid !== undefined && aid !== null) adicMap.set(String(aid), a);
    });

    const nowMs = Date.now();
    const activeGlobalEvents = (Array.isArray(eventosActivos) ? eventosActivos : []).filter((e) =>
      isEventActiveInColombia(e, nowMs)
    );

    const usedQtyByProd = new Map();
    const nextCart = [];
    let removedCount = 0;
    let updatedCount = 0;

    for (const item of current) {
      const prodId = String(item.idProducto || item.id || "");
      const liveProd = prodMap.get(prodId);

      // Si el producto fue eliminado, desactivado o quedó sin stock, retirar del carrito
      if (!liveProd) {
        removedCount++;
        continue;
      }
      const isInactive = liveProd.estado === "Inactivo" || liveProd.estado === 0 || liveProd.estado === false;
      const liveProdStock = isInactive
        ? 0
        : Number(liveProd.stock !== undefined ? liveProd.stock : (liveProd.stockActual !== undefined ? liveProd.stockActual : 0));

      if (isInactive || liveProdStock <= 0) {
        removedCount++;
        continue;
      }

      // Auto-reparación silenciosa de ítems antiguos de bebidas con IDs heredados de versiones previas
      const liveVariantes = Array.isArray(liveProd.variantes) ? liveProd.variantes : [];
      let effectiveIsBase = Boolean(item.esVarianteBase);
      let effectiveVarId = item.idVariante ?? null;
      const rawVarIdNum = Number(effectiveVarId || 0);
      if (!effectiveIsBase && rawVarIdNum > 0) {
        if (prodId === "39" && rawVarIdNum === 83) effectiveVarId = 86;
        else if (prodId === "39" && rawVarIdNum === 84) effectiveVarId = 87;
        else if (prodId === "16" && rawVarIdNum === 58) {
          effectiveIsBase = true;
          effectiveVarId = liveProd.idVarianteBase || null;
        } else if (
          String(rawVarIdNum) === prodId &&
          !liveVariantes.some((v) => Number(v.idVariante || v.id) === rawVarIdNum)
        ) {
          effectiveIsBase = true;
          effectiveVarId = liveProd.idVarianteBase || null;
        }
      }

      // Validar variante si el ítem corresponde a una variante específica no base
      let matchedVariant = null;
      const matchedLiveVarById = (!effectiveIsBase && effectiveVarId)
        ? liveVariantes.find((v) => String(v.idVariante || v.id) === String(effectiveVarId))
        : null;
      const hasCustomVariant = Boolean(
        !effectiveIsBase &&
        effectiveVarId &&
        (
          matchedLiveVarById ||
          (
            String(effectiveVarId) !== String(liveProd.id || liveProd.idProducto) &&
            String(effectiveVarId) !== String(liveProd.idVarianteBase || "")
          )
        )
      );

      if (hasCustomVariant) {
        matchedVariant = matchedLiveVarById && isVariantActive(matchedLiveVarById)
          ? matchedLiveVarById
          : null;
        if (!matchedVariant) {
          removedCount++;
          continue;
        }
      }

      const liveStock = matchedVariant && matchedVariant.stock !== undefined && matchedVariant.stock !== null
        ? Math.max(0, Number(matchedVariant.stock))
        : liveProdStock;
      if (liveStock <= 0) {
        removedCount++;
        continue;
      }

      // Calcular precio base vivo (variante o producto)
      const liveBasePrice = matchedVariant
        ? Number(matchedVariant.precio !== undefined ? matchedVariant.precio : liveProd.precio) || 0
        : Number(liveProd.precio) || 0;

      // Resolver evento activo aplicable (si aplica)
      const prodEvents = [
        ...(Array.isArray(liveProd.eventos) ? liveProd.eventos : []),
        ...activeGlobalEvents.filter((e) => {
          if (String(e.idProducto) === prodId) return true;
          if (!e.productosAsociados) return false;
          try {
            const list = typeof e.productosAsociados === "string" ? JSON.parse(e.productosAsociados) : e.productosAsociados;
            return Array.isArray(list) && list.some((a) => String(a?.idProducto || a?.id) === prodId);
          } catch (_) {
            return false;
          }
        })
      ].filter((e) => isEventActiveInColombia(e, nowMs));

      const liveCatalogProdBase = Number(liveProd.precio) || 0;
      const itemEvtId = item.eventoInfo?.idEvento || item.eventoInfo?.id;
      let matchedEvent = null;
      let eventPromoPrice = null;

      if (itemEvtId) {
        matchedEvent =
          prodEvents.find((e) => String(e.idEvento || e.id) === String(itemEvtId)) || null;
        if (matchedEvent) {
          eventPromoPrice = resolveLiveEventPrice(
            liveBasePrice,
            matchedEvent,
            prodId,
            liveCatalogProdBase,
            Boolean(item.is2x1Promo || item.esPromocionEvento)
          );
        }
      } else {
        const bestEvt = findBestLiveEventMatch(
          prodEvents,
          liveBasePrice,
          prodId,
          liveCatalogProdBase
        );
        if (bestEvt) {
          matchedEvent = bestEvt.evt;
          eventPromoPrice = bestEvt.price;
        }
      }

      const wasAddedFromEventModal = Boolean(
        item.esPromocionEvento ||
        (item.isEvento && Boolean(item.eventoInfo?.nombre))
      );

      const isEvtCreatedVariant = Boolean(
        matchedVariant &&
          (matchedVariant.creadaPorEvento ||
            matchedVariant.idEvento ||
            matchedVariant.eventoOrigen?.idEvento)
      );

      let livePrice = liveBasePrice;
      let nextEventoInfo = wasAddedFromEventModal ? (item.eventoInfo || null) : null;
      let nextIsEvento = wasAddedFromEventModal;
      let nextPrecioOriginal = item.precioOriginal;

      if (isEvtCreatedVariant && Number(matchedVariant?.precio) > 0) {
        livePrice = Number(matchedVariant.precio);
        nextPrecioOriginal =
          liveCatalogProdBase > livePrice ? liveCatalogProdBase : undefined;
      } else if (matchedEvent && eventPromoPrice !== null) {
        livePrice = eventPromoPrice;
        nextPrecioOriginal = liveBasePrice;
        // Solo mantener bandera de evento si el producto fue agregado explícitamente desde un evento
        if (wasAddedFromEventModal) {
          nextIsEvento = true;
          nextEventoInfo = {
            ...(item.eventoInfo || {}),
            idEvento: matchedEvent.idEvento || matchedEvent.id,
            nombre: item.eventoInfo?.nombre || matchedEvent.titulo || matchedEvent.nombre,
            titulo: matchedEvent.titulo || matchedEvent.nombre || item.eventoInfo?.titulo,
            tipoEvento: matchedEvent.tipoEvento || item.eventoInfo?.tipoEvento,
            descuento: matchedEvent.descuento ?? item.eventoInfo?.descuento
          };
        }
      } else if (item.isEvento || item.eventoInfo) {
        // El evento expiró o fue desactivado: volver al precio vigente del producto
        livePrice = liveBasePrice;
        nextEventoInfo = null;
        nextIsEvento = false;
        nextPrecioOriginal = undefined;
      }

      // Sincronizar adiciones vivas (nombre, precio actual y stock vigente/no agotado)
      let nextAdiciones = item.adiciones || [];
      if (Array.isArray(item.adiciones) && item.adiciones.length > 0 && adicMap.size > 0) {
        nextAdiciones = item.adiciones
          .map((ad) => {
            const aid = String(ad.idAdicion || ad.id || "");
            const liveAd = adicMap.get(aid);
            if (!liveAd) return null;
            if (liveAd.estado === 0 || liveAd.estado === "Inactivo" || liveAd.estado === false) return null;
            if (liveAd.agotado === true) return null;
            if (liveAd.controlarStock !== false && liveAd.stock !== undefined && Number(liveAd.stock) <= 0) return null;
            const maxAdQty =
              liveAd.controlarStock !== false && liveAd.stock !== undefined && Number(liveAd.stock) > 0
                ? Math.max(1, Math.floor(Number(liveAd.stock)))
                : Number(ad.cantidad || 1);
            return {
              ...ad,
              cantidad: Math.min(Number(ad.cantidad || 1), maxAdQty),
              nombre: liveAd.nombre || ad.nombre,
              precio: Number(liveAd.precio !== undefined ? liveAd.precio : ad.precio) || 0,
              stock: liveAd.stock !== undefined ? Number(liveAd.stock) : ad.stock,
              agotado: false,
              unidadMedida: liveAd.unidadMedida || ad.unidadMedida,
              porcionMinimaCantidad: liveAd.porcionMinimaCantidad ?? ad.porcionMinimaCantidad,
              porcionMinimaUnidad: liveAd.porcionMinimaUnidad || ad.porcionMinimaUnidad
            };
          })
          .filter(Boolean);
      }

      // Respetar stock disponible acumulado por bucket (400ml vs 1.5L vs 2.5L separados; considerando promos 2x1)
      const syncBucketKey = getItemStockBucketKey({
        ...item,
        idProducto: liveProd.id || liveProd.idProducto,
        idVariante: effectiveVarId,
        esVarianteBase: effectiveIsBase,
        varianteNombre: matchedVariant?.nombre || item.varianteNombre,
        nombre: matchedVariant?.nombre ? `${liveProd.nombre} ${matchedVariant.nombre}` : liveProd.nombre
      });
      const alreadyUsed = usedQtyByProd.get(syncBucketKey) || 0;
      const availableForLine = Math.max(0, liveStock - alreadyUsed);
      const isLine2x1 = Boolean(item.is2x1Promo);
      const maxOrdenable = isLine2x1 ? Math.floor(availableForLine / 2) : availableForLine;
      if (maxOrdenable <= 0) {
        removedCount++;
        continue;
      }
      const nextCantidad = Math.min(Number(item.cantidad || 1), maxOrdenable);
      const nextCocinaUnits = isLine2x1 ? nextCantidad * 2 : nextCantidad;
      usedQtyByProd.set(syncBucketKey, alreadyUsed + nextCocinaUnits);

      const nextVarianteNombre = effectiveIsBase
        ? null
        : (matchedVariant ? (matchedVariant.nombre || item.varianteNombre) : item.varianteNombre);
      const rawLiveProdName = sanitizeBrandProductName(
        String(liveProd.nombre || item.nombre || "")
      );
      const prodCatId = Number(liveProd.idCategoriaProducto ?? liveProd.categoria ?? 0);
      const isDrinkCatProd =
        (prodCatId === 4 || /gaseosa|coca|postob|pepsi|colombiana|sprite|quatro|cuatro|agua\s+cristal/i.test(rawLiveProdName)) &&
        !/hamburguesa|perro|salchipapa|combo/i.test(rawLiveProdName);

      let nextNombre = rawLiveProdName;
      let nextPersonalizaciones = Array.isArray(item.personalizaciones)
        ? item.personalizaciones.filter(
            (p) => !/^sabor:\s*(mega\s*)?botella\b/i.test(String(p || "").trim())
          )
        : item.personalizaciones;

      let drinkSyncProfile = null;
      let drinkSyncSizeId = null;

      if (isDrinkCatProd) {
        drinkSyncProfile = detectDrinkProfile(
          { ...liveProd, idVariante: effectiveVarId, varianteNombre: nextVarianteNombre },
          matchedVariant
        );
        drinkSyncSizeId = detectDrinkSizeIdFromItem({
          ...item,
          idProducto: liveProd.id || liveProd.idProducto,
          idVariante: effectiveVarId,
          esVarianteBase: effectiveIsBase,
          nombre: matchedVariant?.nombre ? `${liveProd.nombre} ${matchedVariant.nombre}` : liveProd.nombre,
          varianteNombre: nextVarianteNombre,
          personalizaciones: nextPersonalizaciones
        });
        const sizeLabel =
          drinkSyncSizeId === "2.5L"
            ? "2.5 Litros"
            : drinkSyncSizeId === "1.5L"
              ? "1.5 Litros"
              : drinkSyncSizeId === "600ml"
                ? "600 ml"
                : drinkSyncSizeId === "500ml"
                  ? "500 ml"
                  : "400 ml";
        nextNombre = `${drinkSyncProfile.baseTitle} (${sizeLabel})`;
      } else if (
        !effectiveIsBase &&
        nextVarianteNombre &&
        String(nextVarianteNombre).trim() &&
        !rawLiveProdName.toLowerCase().includes(String(nextVarianteNombre).trim().toLowerCase())
      ) {
        nextNombre = `${rawLiveProdName} (${String(nextVarianteNombre).trim()})`;
      }

      if (item.is2x1Promo && !nextNombre.toLowerCase().includes("2x1") && !nextNombre.toLowerCase().includes("lleva 2")) {
        nextNombre = `${nextNombre} (Promo 2x1 - Paga 1 Lleva 2)`;
      }

      const nextImagen = (!effectiveIsBase && matchedVariant?.imagen && String(matchedVariant.imagen).trim())
        ? String(matchedVariant.imagen).trim()
        : (isDrinkCatProd && drinkSyncProfile
            ? (effectiveIsBase && liveProd.imagen
                ? liveProd.imagen
                : getDrinkBottleImageForProfile(drinkSyncSizeId, drinkSyncProfile, liveProd.imagen || item.imagen))
            : (liveProd.imagen || item.imagen));
      const nextDescripcion = liveProd.descripcion !== undefined ? liveProd.descripcion : item.descripcion;

      const updatedItem = {
        ...item,
        id: liveProd.id || liveProd.idProducto,
        idProducto: liveProd.id || liveProd.idProducto,
        idVariante: effectiveVarId,
        esVarianteBase: effectiveIsBase,
        uiLineId: ensureCartUiLineId(item.uiLineId),
        nombre: nextNombre,
        precio: livePrice,
        precioOriginal: nextPrecioOriginal,
        imagen: nextImagen,
        descripcion: nextDescripcion,
        stock: liveStock,
        stockActual: liveStock,
        cantidad: nextCantidad,
        cantidadCocina: isLine2x1 ? nextCantidad * 2 : nextCantidad,
        varianteNombre: nextVarianteNombre,
        personalizaciones: nextPersonalizaciones,
        adiciones: nextAdiciones,
        isEvento: nextIsEvento,
        esPromocionEvento: nextIsEvento ? Boolean(item.esPromocionEvento || wasAddedFromEventModal) : false,
        eventoInfo: nextEventoInfo
      };
      updatedItem.cartItemId = generateCartItemId(updatedItem);

      const itemChanged =
        String(updatedItem.id) !== String(item.id) ||
        String(updatedItem.idVariante ?? "") !== String(item.idVariante ?? "") ||
        Boolean(updatedItem.esVarianteBase) !== Boolean(item.esVarianteBase) ||
        updatedItem.nombre !== item.nombre ||
        Number(updatedItem.precio) !== Number(item.precio) ||
        updatedItem.imagen !== item.imagen ||
        Number(updatedItem.stock) !== Number(item.stock) ||
        Number(updatedItem.cantidad) !== Number(item.cantidad) ||
        updatedItem.varianteNombre !== item.varianteNombre ||
        Boolean(updatedItem.isEvento) !== Boolean(item.isEvento) ||
        Boolean(updatedItem.eventoInfo) !== Boolean(item.eventoInfo) ||
        JSON.stringify(updatedItem.adiciones || []) !== JSON.stringify(item.adiciones || []);

      if (itemChanged) updatedCount++;
      nextCart.push(updatedItem);
    }

    const changed = removedCount > 0 || updatedCount > 0 || nextCart.length !== current.length;
    if (changed) {
      cartRef.current = nextCart;
      setCart(nextCart);
    }
    return { changed, removedCount, updatedCount };
  }, []);

  const getTotalItems = () => {
    return cart.reduce((total, item) => total + Number(item.cantidad || 0), 0);
  };

  const getSubtotal = () => {
    return cart.reduce((total, item) => {
      const adicionesTotal = (item.adiciones || []).reduce(
        (sum, adicion) => sum + (Number(adicion.precio) || 0) * (Number(adicion.cantidad) || 1),
        0
      );
      return total + ((Number(item.precio) || 0) + adicionesTotal) * (Number(item.cantidad) || 1);
    }, 0);
  };

  const getIVA = () => Math.round(getSubtotal() * IVA_RATE);
  const getTotal = () => getSubtotal() + getIVA();

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        addMultipleToCart: addToCart,
        removeFromCart,
        updateQuantity,
        updateItemAdiciones,
        replaceCartItem,
        clearCart,
        syncCartWithCatalog,
        registerCatalogInventory,
        getLiveAvailableStock,
        autoFitCartToStock,
        getTotalItems,
        getSubtotal,
        getIVA,
        getTotal,
        getProductQuantityInCart,
        checkStockAvailability,
        generateCartItemId
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}

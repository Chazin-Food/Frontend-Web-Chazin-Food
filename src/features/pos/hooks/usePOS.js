import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { posService } from "../servicios/posService";
import { subscribeCatalogUpdates } from "@/shared/utils/secureStorage";
import { isVariantActive } from "@/shared/utils/productVariantUtils";
import { getLineKitchenUnits, getOrderableStockLimit } from "@/shared/utils/stockLimitUtils";

function findCartItemIndex(cart, productoId, varianteId, adicionIds, observacion = "", ingredientesRemovidos = [], esVarianteBase = false) {
  const normObs = String(observacion || "").trim().toLowerCase();
  const normRemoved = Array.isArray(ingredientesRemovidos)
    ? ingredientesRemovidos.map((r) => String(r).trim().toLowerCase()).sort().join(",")
    : "";
  return cart.findIndex((it) => {
    if (it.productoId !== productoId) return false;
    if (Boolean(it.esVarianteBase) !== Boolean(esVarianteBase)) return false;
    if (it.varianteId !== varianteId) return false;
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

      const activeCategorias = rawCats.filter(c =>
        (c.estado === 'Activo' || c.estado === 1) &&
        c.id !== 0 &&
        c.idCategoriaProducto !== 0 &&
        !c.nombre?.startsWith('__SISTEMA')
      );
      setCategorias(activeCategorias);

      const rawProds = Array.isArray(resProductos)
        ? resProductos
        : (Array.isArray(resProductos?.data) ? resProductos.data : (resProductos?.data?.data || resProductos?.data?.productos || []));

      const activeProductos = rawProds
        .filter(p =>
          p.id !== 0 &&
          p.idProducto !== 0 &&
          !p.nombre?.startsWith('__SISTEMA')
        )
        .map(p => {
          const isInactive = p.estado === 'Inactivo' || p.estado === 0;
          const rawStock = Number(p.stock !== undefined ? p.stock : (p.stockActual !== undefined ? p.stockActual : 0));
          const finalStock = isInactive ? 0 : rawStock;
          return {
            ...p,
            stock: finalStock,
            agotado: Boolean(p.agotado || isInactive || finalStock <= 0)
          };
        });
      setProductos(activeProductos);
    } catch (e) {
      console.error('Error al cargar catálogo POS:', e);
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

  // Sincronizar carrito POS si un producto cambia de precio, nombre, estado, variante o stock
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

        let livePrice = Number(liveProd.precio) || 0;
        let liveVarName = it.varianteNombre;
        if (!it.esVarianteBase && it.varianteId && String(it.varianteId) !== pid) {
          const liveVar = (liveProd.variantes || []).find(
            (v) => String(v.idVariante || v.id) === String(it.varianteId) && isVariantActive(v)
          );
          if (!liveVar) {
            changed = true;
            continue;
          }
          if (liveVar.precio !== undefined) livePrice = Number(liveVar.precio) || livePrice;
          if (liveVar.nombre) liveVarName = liveVar.nombre;
        }

        const used = usedQty.get(pid) || 0;
        const avail = Math.max(0, liveStock - used);
        const isPromoLine = Boolean(it.is2x1Promo);
        const maxOrdenable = isPromoLine ? Math.floor(avail / 2) : avail;
        if (maxOrdenable <= 0) {
          changed = true;
          continue;
        }
        const nextQty = Math.min(Number(it.cantidad || 1), maxOrdenable);
        const nextCocina = isPromoLine ? nextQty * 2 : nextQty;
        usedQty.set(pid, used + nextCocina);

        const nextNombre = liveProd.nombre || it.nombre;
        if (
          nextNombre !== it.nombre ||
          Number(livePrice) !== Number(it.precio) ||
          liveStock !== Number(it.stock) ||
          nextQty !== Number(it.cantidad) ||
          liveVarName !== it.varianteNombre
        ) {
          changed = true;
          next.push({
            ...it,
            nombre: nextNombre,
            precio: livePrice,
            stock: liveStock,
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
      const base = (it.precio || 0) * (it.cantidad || 1);
      const adds = (it.adiciones || []).reduce((a, b) => a + (Number(b.precio) || 0) * (Number(b.cantidad) || 1), 0) * (it.cantidad || 1);
      return acc + base + adds;
    }, 0);
  }, [cart]);

  const descuento = 0; // placeholder for business rules

  const total = subtotal - descuento;

  function addProduct({
    productoId,
    varianteId,
    esVarianteBase = false,
    varianteNombre = null,
    varianteDescripcion = null,
    varianteEspecificaciones = null,
    varianteCambios = [],
    esVarianteDeEvento = false,
    nombre,
    precio,
    adiciones = [],
    observacion = "",
    ingredientesRemovidos = [],
    personalizaciones = {},
    cantidad = 1,
    stock = null,
    is2x1Promo = false,
    cantidadCocina = null
  }) {
    const currentCart = cartRef.current || cart;
    const prodMeta = (productos || []).find((p) => (p.id || p.idProducto) === productoId);
    const prodStock = Number(stock !== null ? stock : (prodMeta?.stock !== undefined ? prodMeta.stock : (prodMeta?.stockActual !== undefined ? prodMeta.stockActual : 0)));
    const totalUnitsInCart = currentCart
      .filter((it) => it.productoId === productoId)
      .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);

    const qtyToAdd = Number(cantidad) > 0 ? Number(cantidad) : 1;
    const kitchenUnitsToAdd = is2x1Promo ? qtyToAdd * 2 : qtyToAdd;

    if (totalUnitsInCart + kitchenUnitsToAdd > prodStock) {
      const maxAllowed = getOrderableStockLimit({
        rawStock: prodStock,
        reservedKitchenUnits: totalUnitsInCart,
        is2x1Promo
      });
      onStockLimitRef.current?.({
        nombre: nombre || prodMeta?.nombre || "este producto",
        stock: prodStock,
        maxAllowed,
        attempted: qtyToAdd,
        is2x1Promo: Boolean(is2x1Promo)
      });
      return {
        success: false,
        maxAllowed,
        message: `No es posible pedir esa cantidad porque solo hay ${maxAllowed} disponible(s).`
      };
    }

    setCart((prev) => {
      const totalInCart = prev
        .filter((it) => it.productoId === productoId)
        .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);

      if (totalInCart + kitchenUnitsToAdd > prodStock) {
        return prev;
      }

      const adicionIds = (adiciones || []).map((a) => (typeof a === "object" ? `${a.id || a.idAdicion}x${a.cantidad || 1}` : a)).slice();
      const idx = findCartItemIndex(prev, productoId, varianteId, adicionIds, observacion, ingredientesRemovidos, esVarianteBase);
      let next;
      if (idx >= 0) {
        const newCart = [...prev];
        const newQty = (newCart[idx].cantidad || 0) + qtyToAdd;
        const isPromo = Boolean(newCart[idx].is2x1Promo || is2x1Promo);
        newCart[idx] = {
          ...newCart[idx],
          cantidad: newQty,
          cantidadCocina: isPromo ? newQty * 2 : newQty,
          is2x1Promo: isPromo
        };
        next = newCart;
      } else {
        next = [
          ...prev,
          {
            productoId,
            varianteId,
            esVarianteBase: Boolean(esVarianteBase),
            varianteNombre: esVarianteBase ? null : (varianteNombre || null),
            varianteDescripcion: esVarianteBase ? null : (varianteDescripcion || null),
            varianteEspecificaciones: esVarianteBase ? null : (varianteEspecificaciones || null),
            varianteCambios: (!esVarianteBase && Array.isArray(varianteCambios)) ? varianteCambios : [],
            esVarianteDeEvento: Boolean(!esVarianteBase && esVarianteDeEvento),
            nombre,
            precio,
            adiciones,
            cantidad: qtyToAdd,
            cantidadCocina: cantidadCocina || (is2x1Promo ? qtyToAdd * 2 : qtyToAdd),
            is2x1Promo: Boolean(is2x1Promo),
            observacion,
            ingredientesRemovidos: Array.isArray(ingredientesRemovidos) ? ingredientesRemovidos : [],
            personalizaciones: personalizaciones || {},
            stock: prodStock
          }
        ];
      }
      cartRef.current = next;
      return next;
    });
    return { success: true };
  }

  function increment(index) {
    const currentCart = cartRef.current || cart;
    const preTarget = currentCart[index];
    if (!preTarget) return { success: false };

    const preProdMeta = (productos || []).find((p) => (p.id || p.idProducto) === preTarget.productoId);
    const preStock = Number(preTarget.stock !== undefined ? preTarget.stock : (preProdMeta?.stock !== undefined ? preProdMeta.stock : 0));
    const preUnits = currentCart
      .filter((it) => it.productoId === preTarget.productoId)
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
      if (!prev[index]) return prev;
      const target = prev[index];
      const prodMeta = (productos || []).find((p) => (p.id || p.idProducto) === target.productoId);
      const prodStock = Number(target.stock !== undefined ? target.stock : (prodMeta?.stock !== undefined ? prodMeta.stock : 0));

      const totalInCart = prev
        .filter((it) => it.productoId === target.productoId)
        .reduce((sum, it) => sum + getLineKitchenUnits(it), 0);
      const deltaUnits = target.is2x1Promo ? 2 : 1;

      if (totalInCart + deltaUnits > prodStock) {
        return prev;
      }

      const next = [...prev];
      const newQty = (next[index].cantidad || 0) + 1;
      const isPromo = Boolean(next[index].is2x1Promo);
      next[index] = {
        ...next[index],
        cantidad: newQty,
        cantidadCocina: isPromo ? newQty * 2 : newQty
      };
      cartRef.current = next;
      return next;
    });
    return { success: true };
  }

  function removeItem(index) {
    setCart((prev) => {
      const next = [...prev];
      next.splice(index, 1);
      return next;
    });
  }

  function clearCart() {
    setCart([]);
  }

  function decrement(index) {
    setCart((prev) => {
      const next = [...prev];
      const newQty = (next[index].cantidad || 1) - 1;
      if (newQty <= 0) {
        next.splice(index, 1);
      } else {
        const isPromo = Boolean(next[index].is2x1Promo);
        next[index] = {
          ...next[index],
          cantidad: newQty,
          cantidadCocina: isPromo ? newQty * 2 : newQty
        };
      }
      return next;
    });
  }

  function setItemObservacion(index, text) {
    setCart((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], observacion: text };
      return next;
    });
  }

  function toggleAdicion(index, adicion) {
    setCart((prev) => {
      const next = [...prev];
      const item = next[index];
      if (!item) return prev;
      const targetId = Number(adicion.idAdicion || adicion.id);
      const exists = (item.adiciones || []).some((a) => Number(a.idAdicion || a.id) === targetId);
      if (exists) {
        item.adiciones = (item.adiciones || []).filter((a) => Number(a.idAdicion || a.id) !== targetId);
      } else {
        item.adiciones = [
          ...(item.adiciones || []),
          {
            idAdicion: targetId,
            id: targetId,
            nombre: adicion.nombre,
            precio: Number(adicion.precio || 0),
            cantidad: Number(adicion.cantidad || 1)
          }
        ];
      }
      next[index] = { ...item };
      return next;
    });
  }

  function updateCartItem(index, updatedItem) {
    setCart((prev) => {
      if (!prev[index]) return prev;
      const next = [...prev];
      const merged = { ...next[index], ...updatedItem };
      const qty = Number(merged.cantidad) > 0 ? Number(merged.cantidad) : 1;
      const isPromo = Boolean(merged.is2x1Promo);
      merged.cantidad = qty;
      merged.cantidadCocina = merged.cantidadCocina || (isPromo ? qty * 2 : qty);
      next[index] = merged;
      return next;
    });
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
        observacion = ""
      } = checkoutData;

      const codigoPedidoGenerado =
        checkoutData.codigoPedido ||
        checkoutData.numeroVenta ||
        `VEN-${String(Date.now()).slice(-4)}`;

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
        tiempoEstimadoEntrega: checkoutData.tiempoEstimadoEntrega || (tipoEntrega === "Domicilio" ? "35-45 min" : "15-20 min"),
        empaqueParaLlevar: Boolean(checkoutData.empaqueParaLlevar),
        subtotal: subtotal,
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
          tiempoEstimadoEntrega: checkoutData.tiempoEstimadoEntrega || (tipoEntrega === "Domicilio" ? "35-45 min" : "15-20 min"),
          empaqueParaLlevar: Boolean(checkoutData.empaqueParaLlevar),
          metodoPago,
          clienteNombre,
          efectivoConCuanto: datosPago.efectivoConCuanto || null,
          vueltoEfectivo: datosPago.vueltoEfectivo || null,
          tarjetaNumero: datosPago.tarjetaUltimos4
            ? `**** ${String(datosPago.tarjetaUltimos4).replace(/\D/g, "").slice(-4)}`
            : (datosPago.tarjetaNumero ? `**** ${String(datosPago.tarjetaNumero).replace(/\D/g, "").slice(-4)}` : null),
          tarjetaVoucher: datosPago.tarjetaVoucher || null,
          transferBanco: datosPago.transferBanco || null,
          transferenciaReferencia: datosPago.transferReferencia || null,
          especificaciones: observacion || observacionOrden || "",
          productos: cart.map((it) => {
            const itAdds = (it.adiciones || []).reduce((s, a) => s + (Number(a.precio) || 0), 0);
            const lineTotal = ((Number(it.precio) || 0) + itAdds) * (it.cantidad || 1);
            const is2x1 = Boolean(it.is2x1Promo || it.nombre?.toLowerCase().includes("2x1") || it.observacion?.toLowerCase().includes("2x1"));
            const kQty = it.cantidadCocina || (is2x1 ? (it.cantidad || 1) * 2 : (it.cantidad || 1));
            return {
              idProducto: it.productoId,
              idVariante: it.esVarianteBase ? null : it.varianteId,
              esVarianteBase: Boolean(it.esVarianteBase),
              varianteNombre: it.esVarianteBase ? null : (it.varianteNombre || null),
              varianteDescripcion: it.esVarianteBase ? null : (it.varianteDescripcion || null),
              varianteEspecificaciones: it.esVarianteBase ? null : (it.varianteEspecificaciones || null),
              varianteCambios: (!it.esVarianteBase && Array.isArray(it.varianteCambios)) ? it.varianteCambios : [],
              esVarianteDeEvento: Boolean(!it.esVarianteBase && it.esVarianteDeEvento),
              nombre: it.nombre,
              cantidad: it.cantidad,
              cantidadCocina: kQty,
              is2x1Promo: is2x1,
              precioUnitario: Number(it.precio) || 0,
              total: lineTotal,
              observaciones: it.observacion || "",
              ingredientesRemovidos: Array.isArray(it.ingredientesRemovidos) ? it.ingredientesRemovidos : [],
              personalizaciones: it.personalizaciones || {},
              adiciones: it.adiciones || []
            };
          })
        },
        estado: "PENDIENTE",
        estadoEntrega: "PENDIENTE",
        items: cart.map((it) => {
          const itAdds = (it.adiciones || []).reduce((s, a) => s + (Number(a.precio) || 0), 0);
          const lineTotal = ((Number(it.precio) || 0) + itAdds) * (it.cantidad || 1);
          const is2x1 = Boolean(it.is2x1Promo || it.nombre?.toLowerCase().includes("2x1") || it.observacion?.toLowerCase().includes("2x1"));
          const kQty = it.cantidadCocina || (is2x1 ? (it.cantidad || 1) * 2 : (it.cantidad || 1));
          return {
            idProducto: it.productoId,
            idVariante: it.esVarianteBase ? null : it.varianteId,
            esVarianteBase: Boolean(it.esVarianteBase),
            varianteNombre: it.esVarianteBase ? null : (it.varianteNombre || null),
            varianteDescripcion: it.esVarianteBase ? null : (it.varianteDescripcion || null),
            varianteEspecificaciones: it.esVarianteBase ? null : (it.varianteEspecificaciones || null),
            varianteCambios: (!it.esVarianteBase && Array.isArray(it.varianteCambios)) ? it.varianteCambios : [],
            esVarianteDeEvento: Boolean(!it.esVarianteBase && it.esVarianteDeEvento),
            cantidad: it.cantidad,
            cantidadCocina: kQty,
            is2x1Promo: is2x1,
            precioUnitario: Number(it.precio) || 0,
            subtotal: lineTotal,
            idAdiciones: (it.adiciones || []).map((a) => a.idAdicion || a.id),
            adiciones: it.adiciones || [],
            observacion: it.observacion || "",
            ingredientesRemovidos: Array.isArray(it.ingredientesRemovidos) ? it.ingredientesRemovidos : [],
            personalizaciones: it.personalizaciones || {},
            nombre: it.nombre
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
      setCart([]);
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
    loading,
    error
  };
}

export default usePOS;

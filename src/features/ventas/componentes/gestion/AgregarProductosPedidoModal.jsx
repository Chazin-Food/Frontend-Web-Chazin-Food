import { useState, useEffect, useMemo } from "react";
import {
  X,
  Plus,
  Minus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  UtensilsCrossed,
  CreditCard,
  SlidersHorizontal,
  FileText,
  Receipt,
  Clock,
  ChevronLeft,
  Check
} from "lucide-react";
import { productosService } from "../../servicios/productosService";
import { adicionesService } from "@/features/compras/servicios/adicionesService";
import { ventasService } from "../../servicios/ventasService";
import { wompiService } from "../../servicios/wompiService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { FoodIconBadge } from "@/shared/components/ui/FoodIcon";
import { SearchableSelect } from "@/shared/components/ui/SearchableSelect";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import { getDisplayProductVariants } from "@/shared/utils/productVariantUtils";

const QUICK_KITCHEN_NOTES = ["Sin cebolla", "Salsas aparte", "Bien cocida", "Sin salsas"];

function formatToppingLabel(name = "") {
  const clean = String(name || "").trim();
  if (!clean) return "Adición";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function normalizeText(str = "") {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function resolveProductCategoryLabel(prod) {
  const explicit = String(
    prod?.categoria || prod?.categoriaNombre || prod?.categoriaProducto?.nombre || ""
  ).trim();
  if (explicit) return explicit;
  const low = normalizeText(prod?.nombre);
  if (low.includes("combo")) return "Combos";
  if (low.includes("hamburguesa") || low.includes("burger")) return "Hamburguesas";
  if (low.includes("perro") || low.includes("hot dog")) return "Perros Calientes";
  if (low.includes("salchipapa")) return "Salchipapas";
  if (low.includes("papa") || low.includes("casco")) return "Papas";
  if (
    low.includes("gaseosa") ||
    low.includes("agua") ||
    low.includes("coca") ||
    low.includes("pepsi") ||
    low.includes("postobon") ||
    low.includes("jugo") ||
    low.includes("bebida") ||
    low.includes("manzana") ||
    low.includes("colombiana") ||
    low.includes("quatro")
  ) {
    return "Bebidas";
  }
  return "Otros";
}

export function isPedidoEditablePreCocina(venta) {
  if (!venta) return false;
  let obsMeta = {};
  if (venta.observaciones) {
    if (typeof venta.observaciones === "object") {
      obsMeta = venta.observaciones;
    } else if (typeof venta.observaciones === "string" && venta.observaciones.trim().startsWith("{")) {
      try {
        obsMeta = JSON.parse(venta.observaciones);
      } catch (_) {
        obsMeta = {};
      }
    }
  }
  if (venta.esDevolucion || obsMeta.esDevolucion) return false;

  const estEntrega = String(venta.estadoEntrega || "").toUpperCase().trim();
  const est = String(venta.estado || "").toUpperCase().trim();
  const estCocina = String(venta.estadoCocina || obsMeta.estadoCocina || "").toUpperCase().trim();
  const estAprob = String(venta.estadoAprobacion || obsMeta.estadoAprobacion || "").toUpperCase().trim();

  if (estAprob === "RECHAZADO") return false;
  if (estEntrega === "CANCELADO" || est.includes("ANUL") || est.includes("CANCEL")) return false;

  // Solo permitido mientras NO haya pasado a producción (En Preparación / Listo / Despachado / Entregado)
  const blockedEntrega = ["PREPARANDO", "EN_PREPARACION", "LISTO", "DESPACHADO", "EN_CAMINO", "ENTREGADO", "COMPLETADA"];
  if (estEntrega && blockedEntrega.includes(estEntrega)) return false;
  if (estCocina && !["EN_COLA", "PENDIENTE"].includes(estCocina)) return false;
  if (
    est.includes("PREPAR") ||
    est.includes("LISTO") ||
    est.includes("DESPACH") ||
    est.includes("CAMINO") ||
    est.includes("ENTREG") ||
    est.includes("COMPLET")
  ) {
    return false;
  }

  return true;
}

export function AgregarProductosPedidoModal({
  isOpen,
  onClose,
  venta,
  onProductosAgregados,
  allowWompiPay = false,
  asPageView = false,
  backLabel = "Volver",
  embeddedInContainer = false
}) {
  const notify = useNotifications();
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [productosCatalogo, setProductosCatalogo] = useState([]);
  const [adicionesCatalogo, setAdicionesCatalogo] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todas");
  const [toppingSearch, setToppingSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState([]);
  const [expandedItemKey, setExpandedItemKey] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedItems([]);
    setSearchTerm("");
    setSelectedCategory("Todas");
    setToppingSearch("");
    setExpandedItemKey(null);

    let cancelled = false;
    setLoadingCatalog(true);
    Promise.all([
      productosService.getProductos().catch(() => []),
      adicionesService.getAdiciones().catch(() => [])
    ])
      .then(([prodsRes, addsRes]) => {
        if (cancelled) return;
        const rawProds = Array.isArray(prodsRes) ? prodsRes : (Array.isArray(prodsRes?.data) ? prodsRes.data : []);
        const activeProds = rawProds
          .filter((p) => {
            const isAct = p.estado === "Activo" || p.estado === 1 || p.estado === "1" || p.estado === true;
            return isAct && !p.eliminado && Number(p.precio || 0) > 0;
          })
          .sort((a, b) => {
            const aSoldOut = Boolean(a.agotado || Number(a.stockDisponible ?? a.stock ?? 0) <= 0);
            const bSoldOut = Boolean(b.agotado || Number(b.stockDisponible ?? b.stock ?? 0) <= 0);
            return Number(aSoldOut) - Number(bSoldOut);
          });
        const rawAdds = Array.isArray(addsRes) ? addsRes : (Array.isArray(addsRes?.data) ? addsRes.data : []);
        const activeAdds = rawAdds
          .filter((a) => {
            const isAct = a.estado === "Activo" || a.estado === 1 || a.estado === "1" || a.estado === undefined;
            return isAct && Number(a.precio || 0) > 0;
          })
          .sort((a, b) => {
            const aSoldOut = Boolean(a.agotado || (a.controlarStock !== false && a.stock !== undefined && Number(a.stock) <= 0));
            const bSoldOut = Boolean(b.agotado || (b.controlarStock !== false && b.stock !== undefined && Number(b.stock) <= 0));
            return Number(aSoldOut) - Number(bSoldOut);
          });
        setProductosCatalogo(activeProds);
        setAdicionesCatalogo(activeAdds);
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (asPageView) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    const onKey = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, asPageView, submitting, onClose]);

  const categoryTabs = useMemo(() => {
    const counts = new Map();
    productosCatalogo.forEach((p) => {
      const cat = resolveProductCategoryLabel(p);
      counts.set(cat, (counts.get(cat) || 0) + 1);
    });
    return [
      { name: "Todas", count: productosCatalogo.length },
      ...Array.from(counts.entries())
        .sort((a, b) => a[0].localeCompare(b[0], "es"))
        .map(([name, count]) => ({ name, count }))
    ];
  }, [productosCatalogo]);

  const usedQtyByProduct = useMemo(() => {
    const map = new Map();
    selectedItems.forEach((it) => {
      const id = Number(it.idProducto);
      map.set(id, (map.get(id) || 0) + Number(it.cantidad || 0));
    });
    return map;
  }, [selectedItems]);

  const filteredCatalogo = useMemo(() => {
    const q = normalizeText(searchTerm);
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return productosCatalogo.filter((p) => {
      const cat = resolveProductCategoryLabel(p);
      if (selectedCategory !== "Todas" && cat !== selectedCategory) return false;
      if (tokens.length === 0) return true;
      const hay = normalizeText(`${p.nombre || ""} ${cat}`);
      return tokens.every((t) => hay.includes(t));
    });
  }, [productosCatalogo, searchTerm, selectedCategory]);

  const handleAddProduct = (prod) => {
    const prodId = Number(prod.idProducto || prod.id);
    const maxStock = Number(prod.stockDisponible ?? prod.stock ?? 0);
    if (prod.agotado || maxStock <= 0) {
      notify.warning(
        "Producto agotado",
        `"${prod.nombre}" no está disponible porque uno o más insumos están agotados o vencidos.`
      );
      return;
    }
    const variantesDisponibles = getDisplayProductVariants(prod);
    const basePrice = Number(prod.precio || 0);
    setSelectedItems((prev) => {
      const totalUsedForProd = prev
        .filter((it) => Number(it.idProducto) === prodId)
        .reduce((sum, it) => sum + Number(it.cantidad || 0), 0);
      if (totalUsedForProd >= maxStock) {
        notify.warning(
          "Cantidad no disponible",
          `No es posible pedir más unidades porque solo hay ${maxStock} disponible(s) de ${prod.nombre}.`
        );
        return prev;
      }
      const existingIdx = prev.findIndex(
        (it) => it.idProducto === prodId && !it.idVariante && it.adiciones.length === 0 && !it.observaciones
      );
      if (existingIdx !== -1) {
        return prev.map((it, i) => (i === existingIdx ? { ...it, cantidad: it.cantidad + 1 } : it));
      }
      const key = `${prodId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return [
        ...prev,
        {
          key,
          idProducto: prodId,
          idVariante: null,
          varianteNombre: null,
          variantesDisponibles,
          precioBaseUnitario: basePrice,
          nombre: prod.nombre,
          precioUnitario: basePrice,
          stock: maxStock,
          imagen: prod.imagen || "",
          cantidad: 1,
          adiciones: [],
          observaciones: ""
        }
      ];
    });
  };

  const handleChangeVariante = (itemKey, varianteIdRaw) => {
    setSelectedItems((prev) =>
      prev.map((it) => {
        if (it.key !== itemKey) return it;
        if (!varianteIdRaw) {
          return {
            ...it,
            idVariante: null,
            varianteNombre: null,
            precioUnitario: it.precioBaseUnitario
          };
        }
        const found = (it.variantesDisponibles || []).find(
          (v) => String(v.idVariante || v.id) === String(varianteIdRaw)
        );
        if (!found) return it;
        const varSoldOut = Boolean(
          found.agotado ||
          found.estado === 0 ||
          (found.stock !== undefined && found.stock !== null && Number(found.stock) <= 0)
        );
        if (varSoldOut) {
          notify.warning("Variante agotada", `La variante "${found.nombre}" está agotada en este momento.`);
          return it;
        }
        const nextStock =
          found.stock !== undefined && found.stock !== null
            ? Math.max(0, Number(found.stock))
            : it.stock;
        return {
          ...it,
          idVariante: Number(found.idVariante || found.id),
          varianteNombre: found.nombre,
          precioUnitario: Number(found.precio || it.precioBaseUnitario),
          stock: nextStock,
          cantidad: Math.min(Number(it.cantidad || 1), Math.max(1, nextStock))
        };
      })
    );
  };

  const handleUpdateQty = (key, delta) => {
    setSelectedItems((prev) => {
      const target = prev.find((it) => it.key === key);
      if (!target) return prev;
      const nextQty = Number(target.cantidad || 1) + delta;
      if (delta > 0) {
        const otherProdQty = prev
          .filter((it) => it.key !== key && Number(it.idProducto) === Number(target.idProducto))
          .reduce((sum, it) => sum + Number(it.cantidad || 0), 0);
        if (otherProdQty + nextQty > target.stock) {
          notify.warning(
            "Cantidad no disponible",
            `No es posible pedir más unidades porque solo hay ${target.stock} disponible(s) de ${target.nombre}.`
          );
          return prev;
        }
      }
      return prev
        .map((it) => (it.key === key ? { ...it, cantidad: nextQty } : it))
        .filter((it) => it.cantidad > 0);
    });
  };

  const handleRemoveItem = (key) => {
    setSelectedItems((prev) => prev.filter((it) => it.key !== key));
  };

  const handleToggleAdicion = (itemKey, adicion) => {
    const adId = Number(adicion.idAdicion || adicion.id || adicion.idInsumo);
    const isAdSoldOut = Boolean(
      adicion.agotado ||
      (adicion.controlarStock !== false && adicion.stock !== undefined && Number(adicion.stock) <= 0)
    );
    setSelectedItems((prev) =>
      prev.map((it) => {
        if (it.key !== itemKey) return it;
        const exists = it.adiciones.some((a) => Number(a.idAdicion) === adId);
        if (!exists && isAdSoldOut) {
          notify.warning("Adición agotada", `"${adicion.nombre}" está agotada por falta de stock vigente.`);
          return it;
        }
        const adStockMax =
          adicion.controlarStock === false
            ? Number(adicion.maxPorPlato || 4)
            : Math.max(0, Math.min(Number(adicion.maxPorPlato || 4), Math.floor(Number(adicion.stock || 0))));
        return {
          ...it,
          adiciones: exists
            ? it.adiciones.filter((a) => Number(a.idAdicion) !== adId)
            : [
                ...it.adiciones,
                {
                  idAdicion: adId,
                  nombre: adicion.nombre,
                  precio: Number(adicion.precio || 0),
                  maxPorPlato: Math.max(1, adStockMax),
                  cantidad: 1
                }
              ]
        };
      })
    );
  };

  const handleChangeAdicionQty = (itemKey, adicion, delta) => {
    const adId = Number(adicion.idAdicion || adicion.id || adicion.idInsumo);
    const isAdSoldOut = Boolean(
      adicion.agotado ||
      (adicion.controlarStock !== false && adicion.stock !== undefined && Number(adicion.stock) <= 0)
    );
    if (delta > 0 && isAdSoldOut) {
      notify.warning("Adición agotada", `"${adicion.nombre}" está agotada.`);
      return;
    }
    const maxCap =
      adicion.controlarStock === false
        ? Number(adicion.maxPorPlato || 4)
        : Math.max(0, Math.min(Number(adicion.maxPorPlato || 4), Math.floor(Number(adicion.stock || 0))));
    if (delta > 0 && maxCap <= 0) return;
    setSelectedItems((prev) =>
      prev.map((it) => {
        if (it.key !== itemKey) return it;
        const current = it.adiciones.find((a) => Number(a.idAdicion) === adId);
        if (!current) {
          if (delta <= 0) return it;
          return {
            ...it,
            adiciones: [
              ...it.adiciones,
              {
                idAdicion: adId,
                nombre: adicion.nombre,
                precio: Number(adicion.precio || 0),
                maxPorPlato: maxCap,
                cantidad: 1
              }
            ]
          };
        }
        const nextQty = Number(current.cantidad || 1) + delta;
        if (nextQty <= 0) {
          return { ...it, adiciones: it.adiciones.filter((a) => Number(a.idAdicion) !== adId) };
        }
        const boundedQty = Math.min(maxCap, nextQty);
        return {
          ...it,
          adiciones: it.adiciones.map((a) =>
            Number(a.idAdicion) === adId ? { ...a, cantidad: boundedQty } : a
          )
        };
      })
    );
  };

  const handleChangeObs = (itemKey, value) => {
    setSelectedItems((prev) =>
      prev.map((it) => (it.key === itemKey ? { ...it, observaciones: value.slice(0, 140) } : it))
    );
  };

  const handleClearAdiciones = (itemKey) => {
    setSelectedItems((prev) =>
      prev.map((it) => (it.key === itemKey ? { ...it, adiciones: [] } : it))
    );
  };

  const handleToggleQuickNote = (itemKey, tag) => {
    setSelectedItems((prev) =>
      prev.map((it) => {
        if (it.key !== itemKey) return it;
        const parts = String(it.observaciones || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const tagNorm = normalizeText(tag);
        const existsIdx = parts.findIndex((p) => normalizeText(p) === tagNorm);
        const nextParts = existsIdx >= 0
          ? parts.filter((_, idx) => idx !== existsIdx)
          : [...parts, tag];
        return { ...it, observaciones: nextParts.join(", ").slice(0, 140) };
      })
    );
  };

  const addedSubtotal = useMemo(() => {
    return selectedItems.reduce((sum, it) => {
      const addsSum = (it.adiciones || []).reduce(
        (aSum, a) => aSum + Number(a.precio || 0) * Number(a.cantidad || 1),
        0
      );
      return sum + (Number(it.precioUnitario || 0) + addsSum) * Number(it.cantidad || 1);
    }, 0);
  }, [selectedItems]);

  const currentTotal = Number(venta?.total || 0);
  const descuentoPct = Number(venta?.descuentoPorcentaje || 0);
  const addedDescuento = descuentoPct > 0 ? Math.round(addedSubtotal * (descuentoPct / 100)) : 0;
  const addedNetTotal = Math.max(0, addedSubtotal - addedDescuento);
  const estimatedNewTotal = currentTotal + addedNetTotal;
  const isAlreadyPaid =
    String(venta?.estadoPago || "").toLowerCase() === "pagado" ||
    String(venta?.estadoAprobacion || "").toUpperCase() === "APROBADO" ||
    String(venta?.origen || "").toUpperCase() === "ONLINE";

  const filteredToppings = useMemo(() => {
    const q = normalizeText(toppingSearch);
    if (!q) return adicionesCatalogo;
    return adicionesCatalogo.filter((a) => normalizeText(a.nombre).includes(q));
  }, [adicionesCatalogo, toppingSearch]);

  const handleConfirm = async (payWithWompi = false) => {
    if (selectedItems.length === 0) {
      notify.warning("Sin productos", "Agrega al menos un producto para continuar.");
      return;
    }
    const ventaId = venta?.idVenta || venta?.id;
    if (!ventaId) return;

    setSubmitting(true);
    try {
      const payload = {
        productos: selectedItems.map((it) => ({
          idProducto: it.idProducto,
          idVariante: it.idVariante || null,
          varianteId: it.idVariante || null,
          esVarianteBase: !it.idVariante,
          varianteNombre: it.varianteNombre || null,
          nombre: it.varianteNombre ? `${it.nombre} (${it.varianteNombre})` : it.nombre,
          cantidad: it.cantidad,
          observaciones: it.observaciones || "",
          adiciones: (it.adiciones || []).map((a) => ({
            idAdicion: a.idAdicion,
            nombre: a.nombre,
            cantidad: a.cantidad || 1
          }))
        }))
      };
      const res = await ventasService.agregarProductosVenta(ventaId, payload);
      let updatedVenta = res?.venta || res;

      if (payWithWompi && allowWompiPay && addedNetTotal > 0) {
        try {
          const intencion = await wompiService.crearIntencionAdicional(ventaId);
          const txResult = await wompiService.abrirWidget({
            referencia: intencion.referencia,
            montoEnCentavos: intencion.montoEnCentavos,
            moneda: intencion.moneda || "COP",
            firma: intencion.firma,
            publicKey: intencion.publicKey
          });
          if (txResult && txResult.id) {
            const verif = await wompiService.verificarTransaccion(txResult.id);
            if (verif?.aprobado) {
              notify.success(
                "¡Adición agregada y pagada!",
                `Se añadieron los productos y se aprobó el pago adicional de $${addedNetTotal.toLocaleString("es-CO")} COP.`
              );
              onProductosAgregados?.(updatedVenta);
              onClose();
              return;
            }
            if (verif?.estado === "PENDING") {
              notify.warning(
                "Productos agregados · Pago en proceso",
                "Tu banco está validando el pago adicional. Puedes verificar el estado en Mis Pedidos."
              );
              onProductosAgregados?.(updatedVenta);
              onClose();
              return;
            }
          }
          notify.warning(
            "Productos agregados · Saldo pendiente",
            `Tus productos fueron añadidos. Puedes pagar el adicional ($${addedNetTotal.toLocaleString("es-CO")} COP) luego desde Mis Pedidos.`
          );
        } catch (wompiErr) {
          notify.warning(
            "Productos agregados · Pago adicional pendiente",
            wompiErr?.message || "Puedes completar el pago adicional desde tu perfil en Mis Pedidos."
          );
        }
      } else {
        notify.success(
          "Productos agregados al pedido",
          `Se añadieron ${selectedItems.reduce((s, i) => s + i.cantidad, 0)} unidad(es) al pedido ${venta.numeroVenta || venta.codigoPedido || `#${ventaId}`}.`
        );
      }

      onProductosAgregados?.(updatedVenta);
      onClose();
    } catch (err) {
      notify.error(
        "No se pudieron agregar productos",
        err?.message || "El pedido pudo haber pasado a producción o no hay stock suficiente."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !venta) return null;

  const codigo =
    venta.numeroVenta ||
    venta.codigoPedido ||
    `VEN-${String(venta.idVenta || venta.id || "").padStart(4, "0")}`;

  const totalUnitsToAdd = selectedItems.reduce((s, i) => s + Number(i.cantidad || 0), 0);

  // Ítems existentes del pedido actual para dar contexto útil en la columna derecha cuando está vacía
  const existingOrderItems = (() => {
    const raw = Array.isArray(venta.detalles) && venta.detalles.length > 0
      ? venta.detalles
      : Array.isArray(venta.productos) && venta.productos.length > 0
        ? venta.productos
        : Array.isArray(venta.items)
          ? venta.items
          : [];
    return raw.map((d, idx) => ({
      key: d.idDetalleVenta || d.idVariante || d.id || idx,
      nombre: d.variante?.producto?.nombre || d.nombreProducto || d.nombre || d.name || "Producto",
      cantidad: Number(d.cantidad || d.quantity || 1),
      subtotal: Number(d.subtotal || Number(d.precioUnitario || d.precio || 0) * Number(d.cantidad || d.quantity || 1))
    }));
  })();

  const availableCount = productosCatalogo.filter((p) => {
    const st = Number(p.stockDisponible ?? p.stock ?? 0);
    return !p.agotado && st > 0;
  }).length;

  const contentInner = (
    <>
      {/* Header Panorámico Chazin Food */}
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#feeff0] dark:bg-rose-950/50 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center shrink-0 shadow-2xs">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-xl font-extrabold text-gray-900 dark:text-gray-100 leading-tight tracking-tight">
                Agregar productos al pedido {codigo}
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60">
                <Clock className="w-3 h-3" /> Pre-cocina activo
              </span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Disponible mientras el pedido no haya iniciado preparación en cocina · {availableCount} productos disponibles ahora
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700 text-xs">
            <span className="text-gray-500 dark:text-gray-400 font-medium">Actual:</span>
            <strong className="text-gray-900 dark:text-white font-extrabold tabular-nums">
              ${currentTotal.toLocaleString("es-CO")}
            </strong>
          </div>
          {descuentoPct > 0 && (
            <span className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
              -{descuentoPct}% dto. aplicado
            </span>
          )}
          <span
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
              isAlreadyPaid
                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/60"
                : "bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border-slate-200 dark:border-gray-700"
            }`}
          >
            {isAlreadyPaid ? "Pedido pagado" : "Pago pendiente"}
          </span>
          {!asPageView && (
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label="Cerrar modal"
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Body Split-Screen Panorámico (8 cols Catálogo amplio | 4 cols Panel de Adición y Resumen) */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Columna izquierda: Catálogo buscable + pestañas de categoría */}
        <div className="lg:col-span-8 flex flex-col gap-3 lg:min-h-0 lg:h-full">
          {/* Buscador + contador */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar producto o categoría (ej. Hamburguesa, Perro, Salchipapa, Coca-Cola)..."
                aria-label="Buscar producto del catálogo"
                className="w-full pl-10 pr-9 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/20 transition"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-gray-400 hover:text-[#d2414c] hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <span className="hidden sm:inline-flex items-center px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-xs font-bold text-gray-600 dark:text-gray-300 whitespace-nowrap tabular-nums shrink-0">
              {filteredCatalogo.length} de {productosCatalogo.length}
            </span>
          </div>

          {/* Pills de Categoría */}
          {categoryTabs.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar shrink-0">
              {categoryTabs.map((cat) => {
                const active = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 border flex items-center gap-1.5 ${
                      active
                        ? "bg-[#d2414c] text-white border-[#d2414c] shadow-2xs"
                        : "bg-gray-50 dark:bg-gray-800/80 text-gray-600 dark:text-gray-300 border-gray-200/80 dark:border-gray-700 hover:border-[#fbdce0] hover:text-[#bf3742] dark:hover:text-rose-200"
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full tabular-nums ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-gray-200/70 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Grid responsivo de productos (hasta 3-4 columnas en pantallas anchas) */}
          {loadingCatalog ? (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center gap-2 text-gray-400 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-[#d2414c]" />
              <span>Cargando catálogo disponible...</span>
            </div>
          ) : filteredCatalogo.length === 0 ? (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 text-xs text-gray-500 p-6 space-y-2">
              <UtensilsCrossed className="w-7 h-7 text-gray-300 dark:text-gray-600" />
              <p className="font-semibold">No hay productos disponibles con ese criterio.</p>
              {(searchTerm || selectedCategory !== "Todas") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setSelectedCategory("Todas");
                  }}
                  className="text-xs font-bold text-[#d2414c] hover:underline cursor-pointer"
                >
                  Mostrar todo el catálogo ({productosCatalogo.length})
                </button>
              )}
            </div>
          ) : (
            <div className="lg:flex-1 lg:min-h-0 overflow-y-auto custom-modal-scrollbar pr-1.5">
              <div className={`grid grid-cols-1 sm:grid-cols-2 ${asPageView ? "xl:grid-cols-3 2xl:grid-cols-4" : "xl:grid-cols-3"} gap-3 pb-2`}>
                {filteredCatalogo.map((prod) => {
                  const prodId = Number(prod.idProducto || prod.id);
                  const stock = Number(prod.stockDisponible ?? prod.stock ?? 0);
                  const isAgotadoProd = Boolean(prod.agotado || stock <= 0);
                  const usedQty = usedQtyByProduct.get(prodId) || 0;
                  const remaining = isAgotadoProd ? 0 : Math.max(0, stock - usedQty);
                  const isMaxed = isAgotadoProd || remaining <= 0;
                  const variantsCount = getDisplayProductVariants(prod).length;

                  return (
                    <button
                      key={prodId}
                      type="button"
                      disabled={isMaxed}
                      onClick={() => handleAddProduct(prod)}
                      title={prod.nombre}
                      className={`relative flex items-center gap-3 p-3 rounded-2xl border text-left transition group ${
                        isMaxed
                          ? "border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/30 opacity-60 cursor-not-allowed"
                          : usedQty > 0
                          ? "border-[#fbdce0] dark:border-rose-800/70 bg-[#fff7f7]/80 dark:bg-rose-950/25 hover:border-[#d2414c] cursor-pointer shadow-xs"
                          : "border-gray-200/85 dark:border-gray-800 bg-white dark:bg-gray-800/50 hover:border-[#d2414c]/60 dark:hover:border-rose-700 hover:bg-[#fff7f7]/40 dark:hover:bg-rose-950/15 cursor-pointer hover:shadow-xs"
                      }`}
                    >
                      {prod.imagen ? (
                        <img
                          src={prod.imagen}
                          alt={prod.nombre}
                          width="56"
                          height="56"
                          loading="lazy"
                          decoding="async"
                          className="w-14 h-14 rounded-xl object-cover shrink-0 border border-gray-100 dark:border-gray-700 bg-gray-50"
                        />
                      ) : (
                        <FoodIconBadge name={prod.nombre} size="sm" />
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-bold text-xs sm:text-[13px] text-gray-900 dark:text-gray-100 leading-snug line-clamp-2">
                          {prod.nombre}
                        </p>
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                          <span className="text-xs sm:text-[13px] font-extrabold text-[#d2414c] dark:text-rose-400 tabular-nums">
                            ${Number(prod.precio || 0).toLocaleString("es-CO")}
                          </span>
                          {isAgotadoProd ? (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                              Agotado
                            </span>
                          ) : (
                            <span
                              className={`text-[10.5px] font-semibold tabular-nums ${
                                remaining <= 5
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-gray-400 dark:text-gray-500"
                              }`}
                            >
                              {isMaxed ? "Máx. stock" : `Stock: ${remaining}`}
                            </span>
                          )}
                          {variantsCount > 0 && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-md bg-gray-100 dark:bg-gray-700/70 text-gray-600 dark:text-gray-300">
                              {variantsCount} {variantsCount === 1 ? "variante" : "variantes"}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {usedQty > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-black tabular-nums leading-none">
                            {usedQty}
                          </span>
                        )}
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                            isMaxed
                              ? "bg-gray-200 dark:bg-gray-700 text-gray-400"
                              : "bg-[#feeff0] dark:bg-rose-950/60 text-[#d2414c] dark:text-rose-300 group-hover:bg-[#d2414c] group-hover:text-white"
                          }`}
                        >
                          <Plus className="w-4 h-4" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Columna derecha: Productos seleccionados para añadir + Personalización + Resumen */}
        <div className="lg:col-span-4 flex flex-col gap-3 bg-[#faf8f8] dark:bg-gray-800/40 rounded-2xl p-4 border border-gray-200/80 dark:border-gray-800 lg:min-h-0 lg:h-full">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-200/70 dark:border-gray-700/70 shrink-0">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200">
                Productos por agregar
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 tabular-nums">
                {totalUnitsToAdd} {totalUnitsToAdd === 1 ? "und." : "unds."}
              </span>
            </div>
            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedItems([])}
                className="text-[11px] font-bold text-gray-500 hover:text-[#d2414c] transition cursor-pointer"
              >
                Limpiar lista
              </button>
            )}
          </div>

          {selectedItems.length === 0 ? (
            <div className="flex-1 min-h-[200px] flex flex-col justify-between gap-4 py-2 overflow-y-auto custom-modal-scrollbar">
              <div className="flex flex-col items-center justify-center text-center text-xs text-gray-400 px-3 py-5 rounded-2xl bg-white/80 dark:bg-gray-900/50 border border-dashed border-gray-200 dark:border-gray-700 space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#fff7f7] dark:bg-rose-950/40 border border-[#fbdce0] dark:border-rose-900/60 flex items-center justify-center text-[#d2414c] dark:text-rose-300">
                  <Plus className="w-5 h-5" />
                </div>
                <p className="font-bold text-gray-700 dark:text-gray-200 text-xs sm:text-sm">
                  Aún no has seleccionado productos
                </p>
                <p className="text-[11.5px] text-gray-500 dark:text-gray-400 leading-relaxed max-w-xs">
                  Haz clic en cualquier producto del catálogo para sumarlo a tu orden. Luego podrás elegir variante, toppings y nota para cocina.
                </p>
              </div>

              {existingOrderItems.length > 0 && (
                <div className="rounded-2xl bg-white dark:bg-gray-900/70 border border-gray-200/80 dark:border-gray-700/70 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-gray-700 dark:text-gray-200">
                    <span className="inline-flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-[#d2414c]" />
                      Ya incluido en {codigo}
                    </span>
                    <span className="text-gray-400 font-semibold tabular-nums">
                      {existingOrderItems.length} {existingOrderItems.length === 1 ? "ítem" : "ítems"}
                    </span>
                  </div>
                  <ul className="divide-y divide-gray-100 dark:divide-gray-800 max-h-36 overflow-y-auto custom-modal-scrollbar pr-1">
                    {existingOrderItems.map((ex) => (
                      <li key={ex.key} className="py-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="text-gray-700 dark:text-gray-300 truncate">
                          <strong className="text-gray-900 dark:text-white">{ex.cantidad}x</strong> {ex.nombre}
                        </span>
                        {ex.subtotal > 0 && (
                          <span className="text-gray-500 dark:text-gray-400 font-semibold tabular-nums shrink-0">
                            ${ex.subtotal.toLocaleString("es-CO")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
              <div className="lg:flex-1 lg:min-h-0 overflow-y-auto custom-modal-scrollbar pr-1 space-y-2.5">
                {selectedItems.map((it) => {
                  const addsSum = (it.adiciones || []).reduce(
                    (s, a) => s + Number(a.precio || 0) * Number(a.cantidad || 1),
                    0
                  );
                  const lineTotal = (it.precioUnitario + addsSum) * it.cantidad;
                  const isExpanded = expandedItemKey === it.key;
                  const variantOptions = Array.isArray(it.variantesDisponibles)
                    ? it.variantesDisponibles.map((v) => {
                        const vSoldOut = Boolean(
                          v.agotado ||
                          v.estado === 0 ||
                          (v.stock !== undefined && v.stock !== null && Number(v.stock) <= 0)
                        );
                        return {
                          value: String(v.idVariante || v.id),
                          label: vSoldOut ? `${v.nombre} (Agotado)` : v.nombre,
                          badge: vSoldOut
                            ? "Agotado"
                            : `$${Number(v.precio || it.precioBaseUnitario).toLocaleString("es-CO")}`,
                          disabled: vSoldOut
                        };
                      })
                    : [];

                  return (
                    <div
                      key={it.key}
                      className="p-3.5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/85 dark:border-gray-700/80 space-y-2.5 shadow-2xs"
                    >
                      {/* Fila superior: Nombre legible + Stepper + Eliminar */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <p
                            className="font-bold text-xs sm:text-[13px] text-gray-900 dark:text-gray-100 leading-snug line-clamp-2"
                            title={`${it.nombre}${it.varianteNombre ? ` (${it.varianteNombre})` : ""}`}
                          >
                            {it.nombre}
                            {it.varianteNombre && (
                              <span className="text-[#bf3742] dark:text-rose-300 font-semibold">
                                {" "}· {it.varianteNombre}
                              </span>
                            )}
                          </p>
                          <p className="text-xs font-extrabold text-[#d2414c] dark:text-rose-400 mt-0.5 tabular-nums">
                            ${lineTotal.toLocaleString("es-CO")} COP
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(it.key, -1)}
                            aria-label="Disminuir cantidad"
                            className="w-7 h-7 rounded-lg border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer transition"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-black min-w-[22px] text-center tabular-nums">
                            {it.cantidad}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(it.key, 1)}
                            aria-label="Aumentar cantidad"
                            className="w-7 h-7 rounded-lg border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(it.key)}
                            aria-label="Quitar producto"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-[#d2414c] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer ml-0.5 transition"
                            title="Quitar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Selector de Variantes (Combobox portal Chazin — cero <select> azul del SO) */}
                      {variantOptions.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                            Presentación / Variante
                          </span>
                          <SearchableSelect
                            value={it.idVariante ? String(it.idVariante) : ""}
                            onChange={(val) => handleChangeVariante(it.key, val)}
                            options={variantOptions}
                            allOptionValue=""
                            allOptionLabel="Presentación estándar"
                            allOptionBadge={`$${it.precioBaseUnitario.toLocaleString("es-CO")}`}
                            showGroupHeaders={false}
                            minSearchItems={4}
                            searchPlaceholder="Buscar variante..."
                            emptyMessage="Ninguna variante coincide"
                            ariaLabel={`Variante para ${it.nombre}`}
                            triggerClassName="py-1.5"
                          />
                        </div>
                      )}

                      {/* Resumen compacto de toppings y nota cuando está colapsado */}
                      {it.adiciones.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {it.adiciones.map((a) => (
                            <span
                              key={a.idAdicion}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-[#fff7f7] dark:bg-rose-950/40 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-900/50"
                            >
                              <span>
                                + {Number(a.cantidad || 1) > 1 ? `${a.cantidad}x ` : ""}
                                {a.nombre} (${(Number(a.precio || 0) * Number(a.cantidad || 1)).toLocaleString("es-CO")})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                      {!isExpanded && it.observaciones && (
                        <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
                          <FileText className="w-3 h-3 shrink-0 text-amber-600" />
                          <span className="truncate italic">{it.observaciones}</span>
                        </div>
                      )}

                      {/* Botón expandir / colapsar toppings y nota */}
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedItemKey(isExpanded ? null : it.key);
                          setToppingSearch("");
                        }}
                        className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                          isExpanded
                            ? "bg-[#fff7f7] dark:bg-rose-950/40 text-[#bf3742] dark:text-rose-200 border-[#fbdce0] dark:border-rose-800/60"
                            : "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200/80 dark:border-gray-700 hover:border-[#fbdce0] hover:text-[#bf3742]"
                        }`}
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>
                          {isExpanded
                            ? "Ocultar toppings y nota"
                            : `Toppings y nota${
                                it.adiciones.length > 0 || it.observaciones
                                  ? ` (${it.adiciones.length}${it.observaciones ? " + nota" : ""})`
                                  : ""
                              }`}
                        </span>
                      </button>

                      {/* Panel expandido de Toppings y Nota (Diseño UX/UI estructurado) */}
                      {isExpanded && (
                        <div className="pt-3 border-t border-gray-100 dark:border-gray-800 space-y-3 animate-in fade-in duration-150">
                          {adicionesCatalogo.length > 0 && (
                            <div className="rounded-2xl bg-gray-50/80 dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-700/80 p-3 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5 text-[#d2414c]" />
                                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-800 dark:text-gray-200">
                                    Adiciones / Toppings
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  {it.adiciones.length > 0 && (
                                    <>
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 tabular-nums">
                                        {it.adiciones.length} · +${addsSum.toLocaleString("es-CO")}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleClearAdiciones(it.key)}
                                        className="text-[10.5px] font-bold text-gray-400 hover:text-[#d2414c] transition cursor-pointer"
                                      >
                                        Quitar
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {adicionesCatalogo.length > 5 && (
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={toppingSearch}
                                    onChange={(e) => setToppingSearch(e.target.value)}
                                    placeholder="Buscar topping o adición..."
                                    className="w-full pl-8 pr-8 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/15 transition"
                                  />
                                  {toppingSearch && (
                                    <button
                                      type="button"
                                      onClick={() => setToppingSearch("")}
                                      aria-label="Limpiar búsqueda de toppings"
                                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#d2414c] cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}

                              <div className="space-y-1.5 max-h-56 overflow-y-auto custom-modal-scrollbar pr-1">
                                {filteredToppings.length === 0 ? (
                                  <p className="text-xs text-gray-400 text-center py-4 bg-white/70 dark:bg-gray-900/50 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                                    Sin toppings que coincidan con &ldquo;{toppingSearch}&rdquo;.
                                  </p>
                                ) : (
                                  filteredToppings.map((ad) => {
                                    const adId = Number(ad.idAdicion || ad.id || ad.idInsumo);
                                    const selObj = it.adiciones.find((x) => Number(x.idAdicion) === adId);
                                    const active = Boolean(selObj);
                                    const adQty = Number(selObj?.cantidad || 0);
                                    const isAdSoldOut = Boolean(
                                      ad.agotado ||
                                      (ad.controlarStock !== false && ad.stock !== undefined && Number(ad.stock) <= 0)
                                    );
                                    const unitPrice = Number(ad.precio || 0);
                                    const displayName = formatToppingLabel(ad.nombre);

                                    return (
                                      <div
                                        key={adId}
                                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border transition ${
                                          isAdSoldOut && !active
                                            ? "bg-gray-100/70 dark:bg-gray-800/40 border-gray-200/80 dark:border-gray-700/70 opacity-60"
                                            : active
                                              ? "bg-[#fff7f7] dark:bg-rose-950/30 border-[#d2414c]/70 dark:border-rose-700 shadow-2xs"
                                              : "bg-white dark:bg-gray-900/80 border-gray-200/80 dark:border-gray-700/80 hover:border-[#fbdce0] dark:hover:border-rose-800/70"
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          disabled={isAdSoldOut && !active}
                                          onClick={() => handleToggleAdicion(it.key, ad)}
                                          className={`flex items-center gap-2.5 min-w-0 flex-1 text-left ${
                                            isAdSoldOut && !active ? "cursor-not-allowed" : "cursor-pointer"
                                          }`}
                                        >
                                          <span
                                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition ${
                                              active
                                                ? "bg-[#d2414c] border-[#d2414c] text-white"
                                                : isAdSoldOut
                                                  ? "bg-gray-200 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-400"
                                                  : "bg-gray-50 dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-400"
                                            }`}
                                          >
                                            {active ? <Check className="w-3 h-3 stroke-[3]" /> : <Plus className="w-3 h-3" />}
                                          </span>
                                          <div className="min-w-0 flex-1">
                                            <span
                                              className={`block text-xs font-bold leading-snug truncate ${
                                                isAdSoldOut && !active
                                                  ? "text-gray-500 dark:text-gray-400 line-through"
                                                  : active
                                                    ? "text-[#9f1d28] dark:text-rose-200"
                                                    : "text-gray-800 dark:text-gray-100"
                                              }`}
                                              title={displayName}
                                            >
                                              {displayName}
                                            </span>
                                          </div>
                                        </button>

                                        <div className="flex items-center gap-2 shrink-0">
                                          <span
                                            className={`text-xs font-extrabold tabular-nums ${
                                              isAdSoldOut && !active
                                                ? "text-gray-400"
                                                : active
                                                  ? "text-[#d2414c] dark:text-rose-300"
                                                  : "text-gray-700 dark:text-gray-300"
                                            }`}
                                          >
                                            +${(active ? unitPrice * adQty : unitPrice).toLocaleString("es-CO")}
                                          </span>

                                          {isAdSoldOut && !active ? (
                                            <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[9.5px] font-black uppercase">
                                              Agotado
                                            </span>
                                          ) : active ? (
                                            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-white dark:bg-gray-900 border border-[#fbdce0] dark:border-rose-800/70">
                                              <button
                                                type="button"
                                                onClick={() => handleChangeAdicionQty(it.key, ad, -1)}
                                                aria-label={`Quitar una porción de ${displayName}`}
                                                className="w-5 h-5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[#bf3742] dark:text-rose-300 flex items-center justify-center cursor-pointer transition"
                                              >
                                                <Minus className="w-3 h-3" />
                                              </button>
                                              <span className="min-w-[18px] text-center text-[11px] font-black text-gray-900 dark:text-white tabular-nums">
                                                {adQty}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => handleChangeAdicionQty(it.key, ad, 1)}
                                                aria-label={`Agregar otra porción de ${displayName}`}
                                                className="w-5 h-5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[#bf3742] dark:text-rose-300 flex items-center justify-center cursor-pointer transition"
                                              >
                                                <Plus className="w-3 h-3" />
                                              </button>
                                            </div>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => handleToggleAdicion(it.key, ad)}
                                              className="px-2 py-1 rounded-lg bg-[#feeff0] hover:bg-[#d2414c] text-[#bf3742] hover:text-white dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-[#d2414c] text-[10.5px] font-bold transition cursor-pointer"
                                            >
                                              Añadir
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          )}

                          {/* Nota para cocina con etiquetas rápidas */}
                          <div className="rounded-2xl bg-gray-50/80 dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-700/80 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-gray-700 dark:text-gray-200">
                                <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                Nota para cocina
                              </span>
                              <span className="text-[10.5px] text-gray-400 tabular-nums font-semibold">
                                {(it.observaciones || "").length}/140
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {QUICK_KITCHEN_NOTES.map((tag) => {
                                const hasTag = String(it.observaciones || "")
                                  .split(",")
                                  .some((p) => normalizeText(p) === normalizeText(tag));
                                return (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() => handleToggleQuickNote(it.key, tag)}
                                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border transition cursor-pointer ${
                                      hasTag
                                        ? "bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                                        : "bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-amber-300"
                                    }`}
                                  >
                                    {hasTag ? `✓ ${tag}` : `+ ${tag}`}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="relative">
                              <input
                                type="text"
                                value={it.observaciones}
                                onChange={(e) => handleChangeObs(it.key, e.target.value)}
                                placeholder="Escribe una indicación opcional (ej. sin tomate, término medio)..."
                                className="w-full px-3 py-2 pr-8 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/15 transition"
                              />
                              {it.observaciones && (
                                <button
                                  type="button"
                                  onClick={() => handleChangeObs(it.key, "")}
                                  aria-label="Borrar nota"
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#d2414c] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Resumen financiero siempre fijo en la base de la columna derecha */}
            <div className="mt-auto pt-3 border-t border-gray-200/80 dark:border-gray-700 space-y-1.5 text-xs shrink-0">
              <div className="flex justify-between text-gray-500 dark:text-gray-400">
                <span>Total actual del pedido</span>
                <span className="font-bold text-gray-800 dark:text-gray-200 tabular-nums">
                  ${currentTotal.toLocaleString("es-CO")} COP
                </span>
              </div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-bold">
                <span>Adición actual {descuentoPct > 0 ? `(-${descuentoPct}% dto.)` : ""}</span>
                <span className="tabular-nums">+${addedNetTotal.toLocaleString("es-CO")} COP</span>
              </div>
              <div className="flex justify-between text-sm font-black text-gray-900 dark:text-gray-100 pt-1.5 border-t border-gray-200 dark:border-gray-700">
                <span>Nuevo total estimado</span>
                <span className="text-[#d2414c] dark:text-rose-400 tabular-nums">
                  ${estimatedNewTotal.toLocaleString("es-CO")} COP
                </span>
              </div>

              {isAlreadyPaid && addedNetTotal > 0 && (
                <div className="mt-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    {allowWompiPay ? (
                      <>
                        Al confirmar se abrirá la pasarela de pago segura por el valor adicional de{" "}
                        <strong>${addedNetTotal.toLocaleString("es-CO")} COP</strong>.
                      </>
                    ) : (
                      <>
                        El valor adicional (<strong>${addedNetTotal.toLocaleString("es-CO")} COP</strong>) quedará registrado como saldo adicional por cancelar.
                      </>
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer limpio con resumen a la izquierda y acciones a la derecha */}
        <div className="px-5 py-3.5 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            {selectedItems.length > 0 ? (
              <span>
                <strong className="text-gray-900 dark:text-gray-100">{totalUnitsToAdd}</strong>{" "}
                {totalUnitsToAdd === 1 ? "unidad" : "unidades"} por añadir ·{" "}
                <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                  +${addedNetTotal.toLocaleString("es-CO")} COP
                </strong>
              </span>
            ) : (
              <span>Selecciona productos del catálogo para sumarlos a {codigo}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              Cancelar
            </button>
            {allowWompiPay && isAlreadyPaid && addedNetTotal > 0 ? (
              <button
                type="button"
                disabled={submitting || selectedItems.length === 0}
                onClick={() => handleConfirm(true)}
                className="px-5 py-2.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm transition cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CreditCard className="w-4 h-4" />
                )}
                <span>
                  {submitting
                    ? "Procesando..."
                    : `Agregar y Pagar ($${addedNetTotal.toLocaleString("es-CO")})`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || selectedItems.length === 0}
                onClick={() => handleConfirm(false)}
                className="px-5 py-2.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-xs transition cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{submitting ? "Procesando..." : "Agregar al pedido"}</span>
              </button>
            )}
          </div>
        </div>
    </>
  );

  if (asPageView && embeddedInContainer) {
    return (
      <div className="w-full space-y-3.5 animate-in fade-in duration-150">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#bf3742] dark:hover:text-rose-300 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
            <span>{backLabel}</span>
          </button>
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Edición rápida pre-cocina · {codigo}
          </span>
        </div>
        <div className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full lg:h-[calc(100dvh-165px)] lg:min-h-[600px] flex flex-col overflow-hidden">
          {contentInner}
        </div>
      </div>
    );
  }

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={() => !submitting && onClose()}
      backLabel={backLabel}
      pageMaxWidthClass="max-w-none"
      pageCardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full lg:h-[calc(100dvh-140px)] lg:min-h-[620px] flex flex-col overflow-hidden"
      backdropClassName="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-black/65 backdrop-blur-xs"
      backdropOnClick={() => !submitting && onClose()}
      cardClassName="relative bg-white dark:bg-gray-900 rounded-3xl w-full max-w-6xl h-[92dvh] lg:h-[88dvh] shadow-2xl border border-gray-200/80 dark:border-gray-800 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      cardOnClick={(e) => e.stopPropagation()}
    >
      {contentInner}
    </ModalOrPageView>
  );
}

export default AgregarProductosPedidoModal;

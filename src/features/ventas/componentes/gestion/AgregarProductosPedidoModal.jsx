import { useState, useEffect, useMemo, useRef } from "react";
import {
  X,
  Plus,
  Minus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Loader2,
  CheckCircle2,
  UtensilsCrossed,
  CreditCard,
  SlidersHorizontal,
  FileText,
  Receipt,
  Ban,
  Banknote,
  Smartphone,
  Building2,
  ChevronLeft,
  Check
} from "lucide-react";
import { productosService } from "../../servicios/productosService";
import { adicionesService } from "@/features/compras/servicios/adicionesService";
import { ventasService } from "../../servicios/ventasService";
import { wompiService } from "../../servicios/wompiService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { FoodIconBadge } from "@/shared/components/ui/FoodIcon";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import { getDisplayProductVariants } from "@/shared/utils/productVariantUtils";

const QUICK_KITCHEN_NOTES = ["Sin cebolla", "Salsas aparte", "Bien cocida", "Sin salsas"];

function formatToppingLabel(name = "") {
  const clean = String(name || "").trim();
  if (!clean) return "Adición";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

const METODOS_PAGO_INMEDIATO = [
  { id: "Efectivo", label: "Efectivo", icon: Banknote },
  { id: "Transferencia", label: "Transferencia", icon: Building2 },
  { id: "Nequi / Daviplata", label: "Nequi / Daviplata", icon: Smartphone },
  { id: "Tarjeta", label: "Tarjeta", icon: CreditCard }
];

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

function isProductExpired(prod) {
  return Boolean(
    prod?.vencido ||
      prod?.tieneInsumoVencido ||
      prod?.motivoAgotado === "INSUMO_VENCIDO"
  );
}

function isProductUnavailable(prod) {
  const stock = Number(prod?.stockDisponible ?? prod?.stock ?? 0);
  return Boolean(
    isProductExpired(prod) ||
      prod?.agotado ||
      stock <= 0 ||
      prod?.estado === "Inactivo" ||
      prod?.estado === 0
  );
}

function isAdicionExpired(ad) {
  return Boolean(ad?.vencido || ad?.motivoNoDisponible === "VENCIDO");
}

function isAdicionNoStockControl(ad) {
  return (
    !isAdicionExpired(ad) &&
    (ad?.controlarStock === false || String(ad?.descripcion || "").includes("[SIN_CONTROL_STOCK]"))
  );
}

function getAdicionRealStock(ad) {
  if (!ad || isAdicionExpired(ad)) return 0;
  if (ad.estado === "Inactivo" || ad.estado === 0 || ad.motivoNoDisponible === "INACTIVO") return 0;
  if (isAdicionNoStockControl(ad)) return 999;
  const raw = ad.porcionesDisponibles ?? ad.stock ?? ad.stockDisponible ?? 0;
  return Math.max(0, Math.floor(Number(raw) || 0));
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
  if (venta.esAdicionPedido || obsMeta.esAdicionPedido) return false;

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
  backLabel = "Volver a Mis Pedidos"
}) {
  const notify = useNotifications();
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [productosCatalogo, setProductosCatalogo] = useState([]);
  const [adicionesCatalogo, setAdicionesCatalogo] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todas");
  const [toppingSearch, setToppingSearch] = useState("");
  const [selectedSearch, setSelectedSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState([]);
  const [expandedItemKey, setExpandedItemKey] = useState(null);
  const [metodoPagoInmediato, setMetodoPagoInmediato] = useState("Efectivo");
  const leftPaneRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedItems([]);
    setSearchTerm("");
    setSelectedCategory("Todas");
    setToppingSearch("");
    setSelectedSearch("");
    setExpandedItemKey(null);
    setMetodoPagoInmediato("Efectivo");

    let cancelled = false;
    setLoadingCatalog(true);
    Promise.all([
      productosService.getProductos().catch(() => []),
      adicionesService.getAdiciones().catch(() => [])
    ])
      .then(([prodsRes, addsRes]) => {
        if (cancelled) return;
        const rawProds = Array.isArray(prodsRes) ? prodsRes : (Array.isArray(prodsRes?.data) ? prodsRes.data : []);
        const catalogProds = rawProds
          .filter((p) => {
            const isAct = p.estado === "Activo" || p.estado === 1 || p.estado === "1" || p.estado === true;
            return isAct && !p.eliminado && Number(p.precio || 0) > 0;
          })
          .sort((a, b) => {
            const aUnavail = isProductUnavailable(a) ? 1 : 0;
            const bUnavail = isProductUnavailable(b) ? 1 : 0;
            if (aUnavail !== bUnavail) return aUnavail - bUnavail;
            return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
          });

        const rawAdds = Array.isArray(addsRes) ? addsRes : (Array.isArray(addsRes?.data) ? addsRes.data : []);
        const catalogAdds = rawAdds
          .filter((a) => {
            const isAct = a.estado === "Activo" || a.estado === 1 || a.estado === "1" || a.estado === undefined;
            return isAct && Number(a.precio || 0) > 0;
          })
          .sort((a, b) => {
            const aUnavail = getAdicionRealStock(a) <= 0 ? 1 : 0;
            const bUnavail = getAdicionRealStock(b) <= 0 ? 1 : 0;
            if (aUnavail !== bUnavail) return aUnavail - bUnavail;
            return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
          });

        setProductosCatalogo(catalogProds);
        setAdicionesCatalogo(catalogAdds);
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || asPageView) return;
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

  const usedPortionsByAdicion = useMemo(() => {
    const map = new Map();
    selectedItems.forEach((it) => {
      const itemQty = Math.max(1, Number(it.cantidad || 1));
      (it.adiciones || []).forEach((a) => {
        const adId = Number(a.idAdicion);
        map.set(adId, (map.get(adId) || 0) + Math.max(1, Number(a.cantidad || 1)) * itemQty);
      });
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
    if (isProductExpired(prod)) {
      notify.warning(
        "Insumo vencido — no disponible",
        `"${prod.nombre}" depende de un insumo vencido y no puede agregarse a la venta.`
      );
      return;
    }
    const maxStock = Number(prod.stockDisponible ?? prod.stock ?? 0);
    if (prod.agotado || maxStock <= 0) {
      notify.warning(
        "Producto agotado",
        `"${prod.nombre}" no tiene existencias vigentes disponibles en este momento.`
      );
      return;
    }

    const prodId = Number(prod.idProducto || prod.id);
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
          notify.warning("Variante agotada", `La variante "${found.nombre}" no tiene existencias vigentes.`);
          return it;
        }
        return {
          ...it,
          idVariante: Number(found.idVariante || found.id),
          varianteNombre: found.nombre,
          precioUnitario: Number(found.precio || it.precioBaseUnitario)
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
        // Verificar que las adiciones de esta línea no superen el stock real disponible
        for (const adSel of target.adiciones || []) {
          const catAd = adicionesCatalogo.find(
            (a) => Number(a.idAdicion || a.id || a.idInsumo) === Number(adSel.idAdicion)
          );
          if (!catAd || isAdicionNoStockControl(catAd)) continue;
          const realStock = getAdicionRealStock(catAd);
          const usedElsewhere = prev
            .filter((it) => it.key !== key)
            .reduce((sum, it) => {
              const found = (it.adiciones || []).find((x) => Number(x.idAdicion) === Number(adSel.idAdicion));
              return sum + (found ? Number(found.cantidad || 1) * Number(it.cantidad || 1) : 0);
            }, 0);
          if (usedElsewhere + Number(adSel.cantidad || 1) * nextQty > realStock) {
            notify.warning(
              "Stock insuficiente de adición",
              `No alcanzan las porciones de "${adSel.nombre}" (stock vigente: ${realStock}) para ${nextQty} unidad(es).`
            );
            return prev;
          }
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
    const isExpired = isAdicionExpired(adicion);
    const realStock = getAdicionRealStock(adicion);
    const noCtrl = isAdicionNoStockControl(adicion);

    setSelectedItems((prev) =>
      prev.map((it) => {
        if (it.key !== itemKey) return it;
        const exists = it.adiciones.some((a) => Number(a.idAdicion) === adId);
        if (exists) {
          return {
            ...it,
            adiciones: it.adiciones.filter((a) => Number(a.idAdicion) !== adId)
          };
        }

        if (isExpired) {
          notify.warning(
            "Insumo vencido",
            `"${adicion.nombre}" tiene su fecha de vencimiento superada y no puede agregarse.`
          );
          return it;
        }
        const itemQty = Math.max(1, Number(it.cantidad || 1));
        const usedElsewhere = prev
          .filter((x) => x.key !== itemKey)
          .reduce((sum, x) => {
            const f = (x.adiciones || []).find((a) => Number(a.idAdicion) === adId);
            return sum + (f ? Number(f.cantidad || 1) * Number(x.cantidad || 1) : 0);
          }, 0);
        const remainingForThisItem = noCtrl ? 999 : Math.max(0, realStock - usedElsewhere);
        if (!noCtrl && remainingForThisItem < itemQty) {
          notify.warning(
            "Adición agotada",
            `No quedan suficientes porciones disponibles de "${adicion.nombre}" en inventario.`
          );
          return it;
        }

        return {
          ...it,
          adiciones: [
            ...it.adiciones,
            {
              idAdicion: adId,
              nombre: adicion.nombre,
              precio: Number(adicion.precio || 0),
              cantidad: 1
            }
          ]
        };
      })
    );
  };

  const handleChangeAdicionQty = (itemKey, adicion, delta) => {
    const adId = Number(adicion.idAdicion || adicion.id || adicion.idInsumo);
    const isExpired = isAdicionExpired(adicion);
    const realStock = getAdicionRealStock(adicion);
    const noCtrl = isAdicionNoStockControl(adicion);

    if (delta > 0 && isExpired) {
      notify.warning(
        "Insumo vencido",
        `"${adicion.nombre}" está vencido y no puede agregarse.`
      );
      return;
    }

    setSelectedItems((prev) =>
      prev.map((it) => {
        if (it.key !== itemKey) return it;
        const itemQty = Math.max(1, Number(it.cantidad || 1));
        const usedElsewhere = prev
          .filter((x) => x.key !== itemKey)
          .reduce((sum, x) => {
            const f = (x.adiciones || []).find((a) => Number(a.idAdicion) === adId);
            return sum + (f ? Number(f.cantidad || 1) * Number(x.cantidad || 1) : 0);
          }, 0);
        // Sin límite artificial por plato: el único tope es el stock real vigente disponible
        const maxPerDishByStock = noCtrl
          ? 999
          : Math.floor(Math.max(0, realStock - usedElsewhere) / itemQty);

        const current = it.adiciones.find((a) => Number(a.idAdicion) === adId);
        if (!current) {
          if (delta <= 0) return it;
          if (maxPerDishByStock < 1) {
            notify.warning(
              "Stock insuficiente",
              `No quedan porciones disponibles de "${adicion.nombre}" en inventario.`
            );
            return it;
          }
          return {
            ...it,
            adiciones: [
              ...it.adiciones,
              {
                idAdicion: adId,
                nombre: adicion.nombre,
                precio: Number(adicion.precio || 0),
                cantidad: 1
              }
            ]
          };
        }
        const nextQty = Number(current.cantidad || 1) + delta;
        if (nextQty <= 0) {
          return { ...it, adiciones: it.adiciones.filter((a) => Number(a.idAdicion) !== adId) };
        }
        if (nextQty > maxPerDishByStock) {
          notify.warning(
            "Límite de stock disponible",
            `Solo hay ${maxPerDishByStock} porción(es) disponibles por unidad de "${adicion.nombre}" en inventario.`
          );
          return it;
        }
        return {
          ...it,
          adiciones: it.adiciones.map((a) =>
            Number(a.idAdicion) === adId ? { ...a, cantidad: nextQty } : a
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

  const filteredToppings = useMemo(() => {
    const q = normalizeText(toppingSearch);
    if (!q) return adicionesCatalogo;
    return adicionesCatalogo.filter((a) => normalizeText(a.nombre).includes(q));
  }, [adicionesCatalogo, toppingSearch]);

  const activeCustomizeItem = useMemo(
    () => selectedItems.find((it) => it.key === expandedItemKey) || null,
    [selectedItems, expandedItemKey]
  );

  const filteredSelectedItems = useMemo(() => {
    const q = normalizeText(selectedSearch);
    if (!q) return selectedItems;
    return selectedItems.filter((it) => {
      const hay = normalizeText(
        `${it.nombre || ""} ${it.varianteNombre || ""} ${it.observaciones || ""} ${(it.adiciones || []).map((a) => a.nombre).join(" ")}`
      );
      return hay.includes(q);
    });
  }, [selectedItems, selectedSearch]);

  const handleOpenCustomize = (itemKey) => {
    const isSame = expandedItemKey === itemKey;
    setExpandedItemKey(isSame ? null : itemKey);
    setToppingSearch("");
    if (!isSame && leftPaneRef.current) {
      leftPaneRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleConfirmImmediatePayment = async () => {
    if (selectedItems.length === 0) {
      notify.warning("Sin productos", "Selecciona al menos un producto para continuar.");
      return;
    }
    const ventaId = venta?.idVenta || venta?.id;
    if (!ventaId) return;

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

    setSubmitting(true);
    try {
      if (allowWompiPay) {
        // Flujo cliente: pago inmediato obligatorio con Wompi (crea factura independiente por el monto exacto)
        const intencion = await wompiService.crearIntencionAdicional(ventaId, payload);
        if (!intencion || !intencion.referencia) {
          throw new Error("No se pudo iniciar la pasarela de pago para la adición.");
        }

        const txResult = await wompiService.abrirWidget({
          referencia: intencion.referencia,
          montoEnCentavos: intencion.montoEnCentavos,
          moneda: intencion.moneda || "COP",
          firma: intencion.firma,
          publicKey: intencion.publicKey
        });

        if (!txResult || !txResult.id) {
          notify.warning(
            "Pago cancelado",
            "No se completó el pago en Wompi. No se agregó ningún producto ni se generó factura."
          );
          return;
        }

        const verif = await wompiService.verificarTransaccion(txResult.id);
        if (verif?.aprobado) {
          const codigoNuevaFactura =
            intencion.codigoFacturaAdicional ||
            verif?.codigoPedido ||
            `VEN-${String(intencion.idFacturaAdicional || "").padStart(4, "0")}`;
          notify.success(
            "¡Pago aprobado y factura generada!",
            `Se generó la factura independiente ${codigoNuevaFactura} por $${addedNetTotal.toLocaleString("es-CO")} COP.`
          );
          onProductosAgregados?.(verif?.venta || venta, {
            idVenta: intencion.idFacturaAdicional,
            codigoPedido: codigoNuevaFactura,
            total: addedNetTotal
          });
          onClose();
          return;
        }

        if (verif?.estado === "PENDING") {
          notify.warning(
            "Pago en verificación bancaria",
            "Tu banco está validando la transacción. Al aprobarse se emitirá automáticamente tu factura adicional."
          );
          onProductosAgregados?.(venta);
          onClose();
          return;
        }

        notify.error(
          "Pago no aprobado",
          verif?.mensaje || "La transacción fue rechazada por la entidad financiera. No se agregaron productos."
        );
        return;
      }

      // Flujo Caja / Administrador / POS: cobro inmediato con factura independiente
      const res = await ventasService.agregarProductosVenta(ventaId, {
        ...payload,
        metodoPago: metodoPagoInmediato
      });
      const updatedVenta = res?.venta || res;
      const facturaAdicional = res?.facturaAdicional || null;
      const codigoFactura =
        facturaAdicional?.codigoPedido ||
        facturaAdicional?.numeroVenta ||
        (facturaAdicional?.idVenta ? `VEN-${String(facturaAdicional.idVenta).padStart(4, "0")}` : "adicional");

      notify.success(
        "Factura adicional generada",
        `Cobro registrado en ${metodoPagoInmediato} · Factura ${codigoFactura} por $${Number(facturaAdicional?.total ?? addedNetTotal).toLocaleString("es-CO")} COP.`
      );
      onProductosAgregados?.(updatedVenta, facturaAdicional);
      onClose();
    } catch (err) {
      notify.error(
        "No se pudo procesar la adición",
        err?.message || "El pedido pudo haber pasado a cocina o no hay stock vigente suficiente."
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

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={() => !submitting && onClose()}
      backLabel={backLabel}
      pageMaxWidthClass="max-w-none"
      pageCardClassName="bg-white dark:bg-gray-900 rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-sm w-full flex flex-col overflow-hidden"
      backdropClassName="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-black/65 backdrop-blur-xs"
      backdropOnClick={() => !submitting && onClose()}
      cardClassName="relative bg-white dark:bg-gray-900 rounded-3xl w-full max-w-6xl h-[92dvh] lg:h-[88dvh] shadow-2xl border border-gray-200/80 dark:border-gray-800 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      cardOnClick={(e) => e.stopPropagation()}
    >
      {/* Header Panorámico con KPIs claros */}
      <div className="px-5 sm:px-7 lg:px-8 py-5 border-b border-gray-100 dark:border-gray-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900 shrink-0">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#feeff0] dark:bg-rose-950/50 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center shrink-0 shadow-2xs">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100 leading-tight tracking-tight">
                Agregar productos al pedido {codigo}
              </h2>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50">
                <Receipt className="w-3.5 h-3.5" />
                Factura adicional independiente
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
              Selecciona los nuevos productos y paga de una vez. Tu factura original ({codigo}) se mantiene intacta y esta adición genera su propia factura.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          {asPageView && (
            <>
              <div className="px-4 py-2 rounded-2xl bg-slate-50 dark:bg-gray-800/80 border border-slate-200/80 dark:border-gray-700 text-right">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-gray-500">
                  Pedido original (intacto)
                </span>
                <span className="text-sm font-black text-slate-800 dark:text-gray-100 tabular-nums">
                  {codigo} · ${currentTotal.toLocaleString("es-CO")}
                </span>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-[#fff7f7] dark:bg-rose-950/35 border border-[#fbdce0] dark:border-rose-900/60 text-right">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#bf3742]/80 dark:text-rose-300/80">
                  Nueva factura · {totalUnitsToAdd} {totalUnitsToAdd === 1 ? "und." : "unds."}
                </span>
                <span className="text-base sm:text-lg font-black text-[#d2414c] dark:text-rose-300 tabular-nums leading-tight">
                  ${addedNetTotal.toLocaleString("es-CO")} COP
                </span>
              </div>
            </>
          )}

          {!asPageView && (
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label="Cerrar"
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Cuerpo panorámico en 2 columnas:
          Izquierda (8 cols): Catálogo amplio O Workspace Completo de Personalización (Variantes, Toppings en grid y Nota)
          Derecha (4 cols): Lista compacta escalable para muchos productos + Pago Inmediato de Nueva Factura */}
      <div
        className={`flex-1 min-h-0 p-4 sm:p-5 lg:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5 lg:gap-6 ${
          asPageView ? "items-start" : "overflow-y-auto xl:overflow-hidden"
        }`}
      >
        {/* Columna izquierda: Catálogo amplio O Personalizador Dedicado del producto elegido */}
        <div
          ref={leftPaneRef}
          className={`${asPageView ? "xl:col-span-8" : "xl:col-span-7"} flex flex-col gap-4 ${
            asPageView ? "" : "xl:min-h-0 xl:h-full"
          }`}
        >
          {activeCustomizeItem ? (() => {
            const cItem = activeCustomizeItem;
            const cAddsSum = (cItem.adiciones || []).reduce(
              (s, a) => s + Number(a.precio || 0) * Number(a.cantidad || 1),
              0
            );
            const cPortions = (cItem.adiciones || []).reduce((s, a) => s + Number(a.cantidad || 1), 0);
            const cLineTotal = (cItem.precioUnitario + cAddsSum) * cItem.cantidad;
            const cVariants = Array.isArray(cItem.variantesDisponibles) ? cItem.variantesDisponibles : [];

            return (
              <div className={`flex flex-col gap-4 animate-in fade-in duration-150 ${asPageView ? "" : "xl:min-h-0 xl:h-full"}`}>
                {/* Cabecera del Personalizador Amplio */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#261a1c] dark:via-gray-900 dark:to-gray-900 border border-[#fbdce0] dark:border-rose-900/50 shrink-0 shadow-2xs">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setExpandedItemKey(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 transition cursor-pointer shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Volver al catálogo</span>
                    </button>

                    {cItem.imagen ? (
                      <img
                        src={cItem.imagen}
                        alt={cItem.nombre}
                        width="48"
                        height="48"
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-xl object-cover border border-gray-200 dark:border-gray-700 bg-gray-50 shrink-0 hidden sm:block"
                      />
                    ) : (
                      <div className="hidden sm:block shrink-0">
                        <FoodIconBadge name={cItem.nombre} size="sm" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#bf3742] dark:text-rose-300 block">
                        Personalizando producto
                      </span>
                      <h3 className="text-sm sm:text-base font-black text-gray-900 dark:text-white leading-tight truncate">
                        {cItem.nombre}
                        {cItem.varianteNombre && (
                          <span className="text-[#bf3742] dark:text-rose-300 font-bold"> · {cItem.varianteNombre}</span>
                        )}
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="flex items-center gap-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(cItem.key, -1)}
                        aria-label="Disminuir cantidad"
                        className="w-7 h-7 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="min-w-[24px] text-center text-xs font-black text-gray-900 dark:text-white tabular-nums">
                        {cItem.cantidad}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(cItem.key, 1)}
                        aria-label="Aumentar cantidad"
                        className="w-7 h-7 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-sm sm:text-base font-black text-[#d2414c] dark:text-rose-400 tabular-nums">
                      ${cLineTotal.toLocaleString("es-CO")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedItemKey(null)}
                      className="px-4 py-2 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Listo</span>
                    </button>
                  </div>
                </div>

                {/* Cuerpo amplio sin scroll anidado */}
                <div className={`space-y-4 ${asPageView ? "" : "xl:flex-1 xl:min-h-0 overflow-y-auto custom-modal-scrollbar pr-1"}`}>
                  {/* Bloque 1: Variantes / Presentaciones como tarjetas amplias */}
                  {cVariants.length > 0 && (
                    <div className="rounded-2xl bg-gray-50/75 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-700/80 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-gray-800 dark:text-gray-200">
                          Presentación / Variante
                        </span>
                        <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                          Elige una opción
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleChangeVariante(cItem.key, "")}
                          className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition cursor-pointer ${
                            !cItem.idVariante
                              ? "bg-[#fff7f7] dark:bg-rose-950/30 border-[#d2414c] ring-2 ring-[#d2414c]/15 shadow-2xs"
                              : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:border-[#fbdce0]"
                          }`}
                        >
                          <div className="min-w-0">
                            <span className={`block text-xs font-bold ${!cItem.idVariante ? "text-[#9f1d28] dark:text-rose-200" : "text-gray-800 dark:text-gray-100"}`}>
                              Presentación estándar
                            </span>
                            <span className="text-xs font-extrabold text-[#d2414c] dark:text-rose-400 tabular-nums">
                              ${Number(cItem.precioBaseUnitario || 0).toLocaleString("es-CO")}
                            </span>
                          </div>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              !cItem.idVariante ? "border-[#d2414c] bg-[#d2414c]" : "border-gray-300 dark:border-gray-600"
                            }`}
                          >
                            {!cItem.idVariante && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </button>

                        {cVariants.map((v) => {
                          const vid = String(v.idVariante || v.id);
                          const isSel = String(cItem.idVariante || "") === vid;
                          const vSoldOut = Boolean(
                            v.agotado ||
                            v.estado === 0 ||
                            (v.stock !== undefined && v.stock !== null && Number(v.stock) <= 0)
                          );
                          return (
                            <button
                              key={vid}
                              type="button"
                              disabled={vSoldOut}
                              onClick={() => handleChangeVariante(cItem.key, vid)}
                              className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition ${
                                vSoldOut
                                  ? "bg-gray-100/70 dark:bg-gray-800/40 border-gray-200 dark:border-gray-700 opacity-60 cursor-not-allowed"
                                  : isSel
                                    ? "bg-[#fff7f7] dark:bg-rose-950/30 border-[#d2414c] ring-2 ring-[#d2414c]/15 shadow-2xs cursor-pointer"
                                    : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:border-[#fbdce0] cursor-pointer"
                              }`}
                            >
                              <div className="min-w-0">
                                <span
                                  className={`block text-xs font-bold leading-snug ${
                                    vSoldOut
                                      ? "text-gray-500 line-through"
                                      : isSel
                                        ? "text-[#9f1d28] dark:text-rose-200"
                                        : "text-gray-800 dark:text-gray-100"
                                  }`}
                                >
                                  {v.nombre}
                                </span>
                                {vSoldOut ? (
                                  <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[9.5px] font-black uppercase">
                                    Agotado
                                  </span>
                                ) : (
                                  <span className="text-xs font-extrabold text-[#d2414c] dark:text-rose-400 tabular-nums">
                                    ${Number(v.precio || cItem.precioBaseUnitario).toLocaleString("es-CO")}
                                  </span>
                                )}
                              </div>
                              {!vSoldOut && (
                                <span
                                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                    isSel ? "border-[#d2414c] bg-[#d2414c]" : "border-gray-300 dark:border-gray-600"
                                  }`}
                                >
                                  {isSel && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Bloque 2: Adiciones / Toppings en Grid Panorámico de 2 a 3 Columnas (según stock vigente real, sin tope artificial) */}
                  {adicionesCatalogo.length > 0 && (
                    <div className="rounded-2xl bg-gray-50/75 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-700/80 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Sparkles className="w-4 h-4 text-[#d2414c]" />
                          <span className="text-xs font-extrabold uppercase tracking-wider text-gray-800 dark:text-gray-200">
                            Adiciones / Toppings (según stock vigente)
                          </span>
                          {cItem.adiciones.length > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 tabular-nums">
                              {cPortions} {cPortions === 1 ? "porción" : "porciones"} · +${cAddsSum.toLocaleString("es-CO")}
                            </span>
                          )}
                          {cItem.adiciones.length > 0 && (
                            <button
                              type="button"
                              onClick={() => handleClearAdiciones(cItem.key)}
                              className="text-[11px] font-bold text-gray-500 hover:text-[#d2414c] transition cursor-pointer"
                            >
                              Quitar todas
                            </button>
                          )}
                        </div>

                        {adicionesCatalogo.length > 5 && (
                          <div className="relative w-full sm:w-64">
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
                      </div>

                      {filteredToppings.length === 0 ? (
                        <p className="text-xs text-gray-400 text-center py-6 bg-white/70 dark:bg-gray-900/50 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                          Sin toppings que coincidan con &ldquo;{toppingSearch}&rdquo;.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-2.5">
                          {filteredToppings.map((ad) => {
                            const adId = Number(ad.idAdicion || ad.id || ad.idInsumo);
                            const selObj = cItem.adiciones.find((x) => Number(x.idAdicion) === adId);
                            const active = Boolean(selObj);
                            const adQty = Number(selObj?.cantidad || 0);
                            const expired = isAdicionExpired(ad);
                            const noCtrl = isAdicionNoStockControl(ad);
                            const realStock = getAdicionRealStock(ad);
                            const usedAll = usedPortionsByAdicion.get(adId) || 0;
                            const remainingGlobal = noCtrl ? 999 : Math.max(0, realStock - usedAll);
                            const isAdSoldOut = (expired || (!noCtrl && realStock <= 0)) && !active;
                            const isUnavailable = isAdSoldOut;
                            const unitPrice = Number(ad.precio || 0);
                            const displayName = formatToppingLabel(ad.nombre);

                            return (
                              <div
                                key={adId}
                                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition ${
                                  isUnavailable
                                    ? "bg-gray-100/70 dark:bg-gray-800/40 border-gray-200/80 dark:border-gray-700/70 opacity-60"
                                    : active
                                      ? "bg-[#fff7f7] dark:bg-rose-950/30 border-[#d2414c]/80 dark:border-rose-700 shadow-2xs"
                                      : "bg-white dark:bg-gray-900/80 border-gray-200/80 dark:border-gray-700/80 hover:border-[#fbdce0] dark:hover:border-rose-800/70"
                                }`}
                              >
                                <button
                                  type="button"
                                  disabled={isUnavailable}
                                  onClick={() => !isUnavailable && handleToggleAdicion(cItem.key, ad)}
                                  className={`flex items-center gap-2.5 min-w-0 flex-1 text-left ${
                                    isUnavailable ? "cursor-not-allowed" : "cursor-pointer"
                                  }`}
                                >
                                  <span
                                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition ${
                                      active
                                        ? "bg-[#d2414c] border-[#d2414c] text-white"
                                        : isUnavailable
                                          ? "bg-gray-200 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-400"
                                          : "bg-gray-50 dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-400"
                                    }`}
                                  >
                                    {active ? <Check className="w-3 h-3 stroke-[3]" /> : isUnavailable ? <Ban className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <span
                                      className={`block text-xs font-bold leading-snug line-clamp-2 ${
                                        isUnavailable
                                          ? "text-gray-500 dark:text-gray-400 line-through"
                                          : active
                                            ? "text-[#9f1d28] dark:text-rose-200"
                                            : "text-gray-800 dark:text-gray-100"
                                      }`}
                                      title={displayName}
                                    >
                                      {displayName}
                                    </span>
                                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                      <span
                                        className={`text-[11px] font-extrabold tabular-nums ${
                                          isUnavailable
                                            ? "text-gray-400"
                                            : active
                                              ? "text-[#d2414c] dark:text-rose-300"
                                              : "text-gray-600 dark:text-gray-300"
                                        }`}
                                      >
                                        +${(active ? unitPrice * adQty : unitPrice).toLocaleString("es-CO")}
                                      </span>
                                      {!isUnavailable && !noCtrl && (
                                        <span className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold tabular-nums">
                                          · {remainingGlobal} disp.
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </button>

                                <div className="shrink-0">
                                  {isUnavailable ? (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[9.5px] font-black uppercase">
                                      {expired ? "Vencido" : "Agotado"}
                                    </span>
                                  ) : active ? (
                                    <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-white dark:bg-gray-900 border border-[#fbdce0] dark:border-rose-800/70">
                                      <button
                                        type="button"
                                        onClick={() => handleChangeAdicionQty(cItem.key, ad, -1)}
                                        aria-label={`Quitar una porción de ${displayName}`}
                                        className="w-6 h-6 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[#bf3742] dark:text-rose-300 flex items-center justify-center cursor-pointer transition"
                                      >
                                        <Minus className="w-3 h-3" />
                                      </button>
                                      <span className="min-w-[20px] text-center text-xs font-black text-gray-900 dark:text-white tabular-nums">
                                        {adQty}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleChangeAdicionQty(cItem.key, ad, 1)}
                                        aria-label={`Agregar otra porción de ${displayName}`}
                                        className="w-6 h-6 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[#bf3742] dark:text-rose-300 flex items-center justify-center cursor-pointer transition"
                                      >
                                        <Plus className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleAdicion(cItem.key, ad)}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#feeff0] hover:bg-[#d2414c] text-[#bf3742] hover:text-white dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-[#d2414c] text-[11px] font-bold transition cursor-pointer"
                                    >
                                      Añadir
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Bloque 3: Nota para cocina amplia con etiquetas rápidas */}
                  <div className="rounded-2xl bg-gray-50/75 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-700/80 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-gray-800 dark:text-gray-200">
                        <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        Nota para cocina
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {QUICK_KITCHEN_NOTES.map((tag) => {
                          const hasTag = String(cItem.observaciones || "")
                            .split(",")
                            .some((p) => normalizeText(p) === normalizeText(tag));
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => handleToggleQuickNote(cItem.key, tag)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                hasTag
                                  ? "bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                                  : "bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-amber-300"
                              }`}
                            >
                              {hasTag ? `✓ ${tag}` : `+ ${tag}`}
                            </button>
                          );
                        })}
                        <span className="text-[11px] text-gray-400 tabular-nums font-semibold ml-1">
                          {(cItem.observaciones || "").length}/140
                        </span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={cItem.observaciones}
                        onChange={(e) => handleChangeObs(cItem.key, e.target.value)}
                        placeholder="Escribe una indicación opcional para cocina (ej. sin tomate, término medio, salsas aparte)..."
                        className="w-full px-3.5 py-2.5 pr-9 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/15 transition"
                      />
                      {cItem.observaciones && (
                        <button
                          type="button"
                          onClick={() => handleChangeObs(cItem.key, "")}
                          aria-label="Borrar nota"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#d2414c] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })() : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar producto o categoría (ej. Hamburguesa, Perro, Salchipapa, Bebida)..."
                    aria-label="Buscar producto del catálogo"
                    className="w-full pl-10 pr-9 py-2.5 sm:py-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/20 transition"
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
                <span className="inline-flex items-center self-start sm:self-auto px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700 text-xs font-extrabold text-gray-700 dark:text-gray-200 whitespace-nowrap tabular-nums shrink-0">
                  {filteredCatalogo.length} de {productosCatalogo.length} productos
                </span>
              </div>

              {/* Pills de Categoría completas y visibles (sin recortes horizontales en vista completa) */}
              {categoryTabs.length > 2 && (
                <div
                  className={`flex items-center gap-2 shrink-0 ${
                    asPageView ? "flex-wrap" : "overflow-x-auto pb-1 no-scrollbar"
                  }`}
                >
                  {categoryTabs.map((cat) => {
                    const active = selectedCategory === cat.name;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => setSelectedCategory(cat.name)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border flex items-center gap-1.5 ${
                          active
                            ? "bg-[#d2414c] text-white border-[#d2414c] shadow-xs"
                            : "bg-gray-50 dark:bg-gray-800/80 text-gray-600 dark:text-gray-300 border-gray-200/80 dark:border-gray-700 hover:border-[#fbdce0] hover:bg-[#fff7f7]/60 hover:text-[#bf3742] dark:hover:text-rose-200"
                        }`}
                      >
                        <span>{cat.name}</span>
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-full tabular-nums ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-gray-200/80 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                          }`}
                        >
                          {cat.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Grid de productos */}
              {loadingCatalog ? (
                <div className="min-h-[300px] flex flex-col items-center justify-center gap-2 text-gray-400 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-[#d2414c]" />
                  <span>Cargando catálogo disponible...</span>
                </div>
              ) : filteredCatalogo.length === 0 ? (
                <div className="min-h-[300px] flex flex-col items-center justify-center text-center bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 text-xs text-gray-500 p-6 space-y-2">
                  <UtensilsCrossed className="w-7 h-7 text-gray-300 dark:text-gray-600" />
                  <p className="font-semibold">No hay productos con ese criterio.</p>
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
                <div className={asPageView ? "" : "xl:flex-1 xl:min-h-0 overflow-y-auto custom-modal-scrollbar pr-1.5"}>
                  <div
                    className={
                      asPageView
                        ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 pb-2"
                        : "grid grid-cols-1 sm:grid-cols-2 gap-3.5 pb-1"
                    }
                  >
                    {filteredCatalogo.map((prod) => {
                      const prodId = Number(prod.idProducto || prod.id);
                      const expired = isProductExpired(prod);
                      const stock = expired ? 0 : Number(prod.stockDisponible ?? prod.stock ?? 0);
                      const usedQty = usedQtyByProduct.get(prodId) || 0;
                      const remaining = Math.max(0, stock - usedQty);
                      const isAgotadoProd = expired || Boolean(prod.agotado) || remaining <= 0;
                      const isDisabled = isAgotadoProd;
                      const variantsCount = getDisplayProductVariants(prod).length;
                      const catLabel = resolveProductCategoryLabel(prod);
                      const isDrinkCard = catLabel === "Bebidas";

                      if (asPageView) {
                        return (
                          <div
                            key={prodId}
                            role="button"
                            tabIndex={isDisabled ? -1 : 0}
                            aria-disabled={isDisabled}
                            onClick={() => !isDisabled && handleAddProduct(prod)}
                            onKeyDown={(e) => {
                              if (!isDisabled && (e.key === "Enter" || e.key === " ")) {
                                e.preventDefault();
                                handleAddProduct(prod);
                              }
                            }}
                            title={expired ? "Producto con insumo vencido" : prod.nombre}
                            className={`group relative flex flex-col justify-between rounded-2xl border overflow-hidden text-left transition-all select-none ${
                              isDisabled
                                ? "border-gray-200 dark:border-gray-800 bg-gray-50/90 dark:bg-gray-800/30 opacity-65 cursor-not-allowed"
                                : usedQty > 0
                                ? "border-[#e5636b] dark:border-rose-600/80 bg-[#fffafa] dark:bg-rose-950/20 ring-1 ring-[#feeff0] dark:ring-rose-500/20 hover:shadow-md hover:-translate-y-0.5 cursor-pointer"
                                : "border-gray-200/85 dark:border-gray-800 bg-white dark:bg-gray-800/60 hover:border-[#d2414c]/60 dark:hover:border-rose-700 hover:shadow-md hover:-translate-y-0.5 cursor-pointer"
                            }`}
                          >
                            {/* Media visual amplia */}
                            <div
                              className={`relative w-full aspect-[16/10] overflow-hidden flex items-center justify-center border-b border-gray-100 dark:border-gray-800 ${
                                isDrinkCard
                                  ? "bg-gradient-to-b from-[#faf8f8] to-white dark:from-gray-800/90 dark:to-gray-900"
                                  : "bg-[#faf8f8] dark:bg-gray-800/80"
                              }`}
                            >
                              {prod.imagen ? (
                                <img
                                  src={prod.imagen}
                                  alt={prod.nombre}
                                  width="320"
                                  height="200"
                                  loading="lazy"
                                  decoding="async"
                                  className={`w-full h-full transition-transform duration-300 ${
                                    !isDisabled ? "group-hover:scale-105" : "grayscale"
                                  } ${isDrinkCard ? "object-contain p-3" : "object-cover"}`}
                                />
                              ) : (
                                <FoodIconBadge name={prod.nombre} size="lg" />
                              )}

                              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-white/90 dark:bg-gray-900/90 text-[10px] font-bold text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 backdrop-blur-xs">
                                {catLabel}
                              </span>

                              {usedQty > 0 && !isDisabled && (
                                <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10.5px] font-black tabular-nums shadow-xs">
                                  {usedQty} en adición
                                </span>
                              )}

                              {isDisabled && (
                                <div className="absolute inset-0 bg-black/50 backdrop-blur-[1.5px] flex items-center justify-center p-2">
                                  <span className="px-3 py-1 rounded-full bg-white/95 text-[#bf3742] font-extrabold text-[11px] uppercase tracking-wider inline-flex items-center gap-1 shadow-md">
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>{expired ? "Insumo vencido" : "Agotado"}</span>
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Cuerpo de la tarjeta */}
                            <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                              <div className="space-y-1.5">
                                <p className="font-extrabold text-sm text-gray-900 dark:text-gray-100 leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-[#bf3742] dark:group-hover:text-rose-300 transition-colors">
                                  {prod.nombre}
                                </p>
                                <div className="flex items-center flex-wrap gap-1.5 text-[11px]">
                                  {!isDisabled && (
                                    <span
                                      className={`font-semibold tabular-nums ${
                                        remaining <= 5
                                          ? "text-amber-600 dark:text-amber-400"
                                          : "text-gray-500 dark:text-gray-400"
                                      }`}
                                    >
                                      Stock: {remaining}
                                    </span>
                                  )}
                                  {variantsCount > 0 && !isDisabled && (
                                    <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-700/70 text-gray-600 dark:text-gray-300 text-[10px] font-bold">
                                      {variantsCount} {variantsCount === 1 ? "variante" : "variantes"}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="pt-2.5 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
                                <span className="text-base font-black text-gray-900 dark:text-white tabular-nums">
                                  ${Number(prod.precio || 0).toLocaleString("es-CO")}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                                    isDisabled
                                      ? "bg-gray-200 dark:bg-gray-700 text-gray-400"
                                      : "bg-[#d2414c] group-hover:bg-[#bf3742] text-white shadow-2xs"
                                  }`}
                                >
                                  {isDisabled ? (
                                    <>
                                      <Ban className="w-3.5 h-3.5" />
                                      <span>{expired ? "Vencido" : "Agotado"}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                      <span>Agregar</span>
                                    </>
                                  )}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={prodId}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleAddProduct(prod)}
                          title={expired ? "Producto con insumo vencido" : prod.nombre}
                          className={`relative flex items-center gap-3.5 p-3.5 rounded-2xl border text-left transition group ${
                            isDisabled
                              ? "border-gray-200 dark:border-gray-800 bg-gray-50/90 dark:bg-gray-800/30 opacity-60 cursor-not-allowed"
                              : usedQty > 0
                              ? "border-[#fbdce0] dark:border-rose-800/70 bg-[#fff7f7]/70 dark:bg-rose-950/20 hover:border-[#d2414c] cursor-pointer shadow-2xs"
                              : "border-gray-200/85 dark:border-gray-800 bg-white dark:bg-gray-800/50 hover:border-[#d2414c]/60 dark:hover:border-rose-700 hover:bg-[#fff7f7]/40 dark:hover:bg-rose-950/15 cursor-pointer"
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
                              className={`w-14 h-14 rounded-xl object-cover shrink-0 border border-gray-100 dark:border-gray-700 bg-gray-50 ${
                                isDisabled ? "grayscale" : ""
                              }`}
                            />
                          ) : (
                            <FoodIconBadge name={prod.nombre} size="sm" />
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-bold text-xs sm:text-sm text-gray-900 dark:text-gray-100 leading-snug line-clamp-2">
                              {prod.nombre}
                            </p>
                            <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                              <span className="text-xs sm:text-sm font-extrabold text-[#d2414c] dark:text-rose-400 tabular-nums">
                                ${Number(prod.precio || 0).toLocaleString("es-CO")}
                              </span>
                              {expired ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                                  <Ban className="w-2.5 h-2.5" />
                                  Insumo vencido
                                </span>
                              ) : Boolean(prod.agotado) || stock <= 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                                  <Ban className="w-2.5 h-2.5" />
                                  Agotado
                                </span>
                              ) : (
                                <span
                                  className={`text-[11px] font-semibold tabular-nums ${
                                    remaining <= 5
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-gray-400 dark:text-gray-500"
                                  }`}
                                >
                                  {remaining <= 0 ? "Máx. stock" : `Stock: ${remaining}`}
                                </span>
                              )}
                              {variantsCount > 0 && !isDisabled && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-gray-700/70 text-gray-600 dark:text-gray-300">
                                  {variantsCount} {variantsCount === 1 ? "variante" : "variantes"}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            {usedQty > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-black tabular-nums leading-none">
                                {usedQty}
                              </span>
                            )}
                            <span
                              className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                                isDisabled
                                  ? "bg-gray-200 dark:bg-gray-700 text-gray-400"
                                  : "bg-[#feeff0] dark:bg-rose-950/60 text-[#d2414c] dark:text-rose-300 group-hover:bg-[#d2414c] group-hover:text-white"
                              }`}
                            >
                              {isDisabled ? <Ban className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Columna derecha: Lista compacta escalable para muchos productos + Pago inmediato de la nueva factura */}
        <div
          className={`${asPageView ? "xl:col-span-4 xl:sticky xl:top-20" : "xl:col-span-5 xl:min-h-0 xl:h-full"} flex flex-col gap-3 bg-[#faf8f8] dark:bg-gray-800/45 rounded-2xl p-4 border border-gray-200/80 dark:border-gray-800 shadow-2xs`}
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-200/80 dark:border-gray-700/70 shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200">
                Detalle de la nueva adición
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 tabular-nums">
                {selectedItems.length > 0
                  ? `${selectedItems.length} ${selectedItems.length === 1 ? "ítem" : "ítems"} · ${totalUnitsToAdd} ${totalUnitsToAdd === 1 ? "und." : "unds."}`
                  : "0 unds."}
              </span>
            </div>
            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedItems([]);
                  setExpandedItemKey(null);
                  setSelectedSearch("");
                }}
                className="text-xs font-bold text-gray-500 hover:text-[#d2414c] transition cursor-pointer shrink-0"
              >
                Limpiar
              </button>
            )}
          </div>

          {/* Buscador rápido cuando el usuario agrega muchos productos (>4) */}
          {selectedItems.length > 4 && (
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={selectedSearch}
                onChange={(e) => setSelectedSearch(e.target.value)}
                placeholder={`Filtrar en tus ${selectedItems.length} productos agregados...`}
                className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-100 outline-none focus:border-[#d2414c]"
              />
              {selectedSearch && (
                <button
                  type="button"
                  onClick={() => setSelectedSearch("")}
                  aria-label="Limpiar filtro de seleccionados"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#d2414c] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {selectedItems.length === 0 ? (
            <div className="min-h-[190px] flex-1 flex flex-col items-center justify-center text-center text-xs text-gray-400 px-5 space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 flex items-center justify-center text-gray-300 dark:text-gray-600">
                <Plus className="w-5 h-5" />
              </div>
              <p className="font-bold text-gray-600 dark:text-gray-300 text-sm">
                Aún no has seleccionado productos
              </p>
              <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                Elige uno o más productos del catálogo y luego pulsa <strong>Personalizar</strong> para abrir variantes, toppings según stock real y notas a pantalla amplia.
              </p>
            </div>
          ) : (
            <div
              className={`space-y-2 pr-1 ${
                asPageView ? "max-h-[54vh] overflow-y-auto custom-modal-scrollbar" : "xl:flex-1 xl:min-h-0 overflow-y-auto custom-modal-scrollbar"
              }`}
            >
              {filteredSelectedItems.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-6">
                  Sin productos agregados que coincidan con &ldquo;{selectedSearch}&rdquo;.
                </p>
              ) : (
                filteredSelectedItems.map((it) => {
                  const addsSum = (it.adiciones || []).reduce(
                    (s, a) => s + Number(a.precio || 0) * Number(a.cantidad || 1),
                    0
                  );
                  const portionsCount = (it.adiciones || []).reduce((s, a) => s + Number(a.cantidad || 1), 0);
                  const lineTotal = (it.precioUnitario + addsSum) * it.cantidad;
                  const isEditing = expandedItemKey === it.key;
                  const hasVariants = Array.isArray(it.variantesDisponibles) && it.variantesDisponibles.length > 0;
                  const hasCustomizations = Boolean(it.varianteNombre || it.adiciones.length > 0 || it.observaciones);

                  return (
                    <div
                      key={it.key}
                      className={`p-3 rounded-2xl border transition space-y-2 ${
                        isEditing
                          ? "bg-[#fff7f7] dark:bg-rose-950/30 border-[#d2414c] ring-2 ring-[#d2414c]/15 shadow-xs"
                          : "bg-white dark:bg-gray-900 border-gray-200/85 dark:border-gray-700/80 hover:border-gray-300 dark:hover:border-gray-600 shadow-2xs"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          {it.imagen ? (
                            <img
                              src={it.imagen}
                              alt={it.nombre}
                              width="40"
                              height="40"
                              loading="lazy"
                              decoding="async"
                              className="w-10 h-10 rounded-xl object-cover shrink-0 border border-gray-100 dark:border-gray-700 bg-gray-50"
                            />
                          ) : (
                            <FoodIconBadge name={it.nombre} size="sm" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className="font-bold text-xs text-gray-900 dark:text-gray-100 leading-snug line-clamp-2"
                              title={`${it.nombre}${it.varianteNombre ? ` (${it.varianteNombre})` : ""}`}
                            >
                              {it.nombre}
                              {it.varianteNombre && (
                                <span className="text-[#bf3742] dark:text-rose-300 font-semibold">
                                  {" "}· {it.varianteNombre}
                                </span>
                              )}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className="text-[10.5px] text-gray-500 dark:text-gray-400 tabular-nums">
                                Unit: ${(it.precioUnitario + addsSum).toLocaleString("es-CO")}
                              </span>
                              <span className="text-gray-300 dark:text-gray-600">·</span>
                              <span className="text-xs font-extrabold text-[#d2414c] dark:text-rose-400 tabular-nums">
                                ${lineTotal.toLocaleString("es-CO")} COP
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(it.key, -1)}
                            aria-label="Disminuir cantidad"
                            className="w-6 h-6 rounded-lg border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer transition"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-black min-w-[20px] text-center tabular-nums">
                            {it.cantidad}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(it.key, 1)}
                            aria-label="Aumentar cantidad"
                            className="w-6 h-6 rounded-lg border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer transition"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(it.key)}
                            aria-label="Quitar producto"
                            className="p-1 rounded-lg text-gray-400 hover:text-[#d2414c] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer ml-0.5 transition"
                            title="Quitar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Fila compacta: resumen de toppings/nota + botón Personalizar en espacio amplio */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-gray-100 dark:border-gray-800">
                        <div className="flex flex-wrap items-center gap-1 min-w-0 flex-1">
                          {it.adiciones.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#feeff0] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 tabular-nums">
                              +{portionsCount} {portionsCount === 1 ? "topping" : "toppings"} (${addsSum.toLocaleString("es-CO")})
                            </span>
                          )}
                          {it.observaciones && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50 max-w-[155px] truncate"
                              title={it.observaciones}
                            >
                              <FileText className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{it.observaciones}</span>
                            </span>
                          )}
                          {!hasCustomizations && (
                            <span className="text-[10.5px] text-gray-400 dark:text-gray-500">
                              {hasVariants ? "Estándar · Sin toppings" : "Sin toppings ni nota"}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenCustomize(it.key)}
                          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition cursor-pointer shrink-0 ${
                            isEditing
                              ? "bg-[#d2414c] text-white border-[#d2414c] shadow-2xs"
                              : "bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-[#d2414c] hover:text-[#bf3742]"
                          }`}
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>{isEditing ? "Editando" : "Personalizar"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Selector de método de pago inmediato para Caja / Admin */}
          {!allowWompiPay && selectedItems.length > 0 && (
            <div className="pt-3 border-t border-gray-200/80 dark:border-gray-700 space-y-2 shrink-0">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-600 dark:text-gray-300 block">
                Método de pago inmediato (esta factura)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {METODOS_PAGO_INMEDIATO.map((m) => {
                  const Icon = m.icon;
                  const active = metodoPagoInmediato === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMetodoPagoInmediato(m.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                        active
                          ? "bg-[#d2414c] text-white border-[#d2414c] shadow-xs"
                          : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-[#fbdce0]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Resumen financiero: muestra ÚNICAMENTE el monto de esta nueva factura independiente */}
          <div className="mt-auto pt-3.5 border-t border-gray-200/80 dark:border-gray-700 space-y-2 text-xs shrink-0">
            <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
              <span>Pedido vinculado (factura original intacta)</span>
              <span className="font-bold text-gray-700 dark:text-gray-300 tabular-nums">
                {codigo} · ${currentTotal.toLocaleString("es-CO")}
              </span>
            </div>
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Subtotal nueva adición</span>
              <span className="font-bold tabular-nums">
                ${addedSubtotal.toLocaleString("es-CO")} COP
              </span>
            </div>
            {addedDescuento > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                <span>Descuento aplicado (-{descuentoPct}%)</span>
                <span className="tabular-nums">-${addedDescuento.toLocaleString("es-CO")} COP</span>
              </div>
            )}
            <div className="flex justify-between items-baseline text-sm font-black text-gray-900 dark:text-gray-100 pt-2 border-t border-gray-200 dark:border-gray-700">
              <span>Total a pagar (nueva factura)</span>
              <span className="text-lg text-[#d2414c] dark:text-rose-400 tabular-nums">
                ${addedNetTotal.toLocaleString("es-CO")} COP
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
              <Receipt className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                El pago se realiza <strong>de una vez</strong> y genera su <strong>propia factura independiente</strong> únicamente por <strong>${addedNetTotal.toLocaleString("es-CO")} COP</strong>, sin sumarse al comprobante anterior.
              </span>
            </div>

            <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-gray-100 dark:bg-gray-900 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting || selectedItems.length === 0 || addedNetTotal <= 0}
                onClick={handleConfirmImmediatePayment}
                className="flex-1 px-5 py-2.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : allowWompiPay ? (
                  <CreditCard className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {submitting
                    ? "Procesando pago..."
                    : allowWompiPay
                    ? `Pagar ahora · $${addedNetTotal.toLocaleString("es-CO")}`
                    : `Cobrar y facturar · $${addedNetTotal.toLocaleString("es-CO")}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalOrPageView>
  );
}

export default AgregarProductosPedidoModal;

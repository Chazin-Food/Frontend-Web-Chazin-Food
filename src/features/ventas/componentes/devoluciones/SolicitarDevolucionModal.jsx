import { useState, useEffect, useRef } from "react";
import {
  X,
  RotateCcw,
  CheckCircle,
  AlertTriangle,
  AlertCircle,
  Plus,
  Minus,
  CheckSquare,
  Square,
  ChevronLeft,
  ArrowLeftRight,
  Banknote,
  Layers,
  Receipt,
  Clock,
  ShieldCheck,
  Send
} from "lucide-react";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { devolucionesService } from "../../servicios/devolucionesService";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import { FoodIconBadge } from "@/shared/components/ui/FoodIcon";
import {
  DatosReembolsoFields,
  INITIAL_DATOS_REEMBOLSO,
  requiresDatosReembolso,
  isCambioProductoResolucion,
  isSoloReembolsoResolucion,
  validateDatosReembolso
} from "./DatosReembolsoFields";
import { ReemplazoProductoSelector } from "./ReemplazoProductoSelector";

const MOTIVOS_CLIENTE = [
  "Comida en mal estado",
  "Pedido incorrecto",
  "Producto faltante o incompleto",
  "Calidad o temperatura inadecuada"
];

const RESOLUCIONES_CLIENTE = [
  {
    value: "Cambio de producto",
    title: "Cambio de producto",
    desc: "Elige cualquier producto del menú como reposición sin costo adicional.",
    icon: ArrowLeftRight
  },
  {
    value: "Devolución de dinero",
    title: "Solo reembolso de dinero",
    desc: "Devolución exacta del valor pagado de los ítems seleccionados.",
    icon: Banknote
  },
  {
    value: "Cambio de producto y devolución de dinero",
    title: "Ambos (cambio y reembolso)",
    desc: "Eliges un reemplazo de menor valor y te reembolsamos la diferencia.",
    icon: Layers
  }
];

export function SolicitarDevolucionModal({
  isOpen,
  onClose,
  pedido,
  onSubmit,
  asPageView = false,
  backLabel = "Volver a Mis Pedidos",
  embeddedInContainer = false
}) {
  const notify = useNotifications();

  const [elegibilidadInfo, setElegibilidadInfo] = useState(null);
  const [loadingElegibilidad, setLoadingElegibilidad] = useState(false);
  const [selectedItems, setSelectedItems] = useState({});
  const [motivo, setMotivo] = useState("Comida en mal estado");
  const [tipoResolucion, setTipoResolucion] = useState("Cambio de producto");
  const [descripcion, setDescripcion] = useState("");
  const [descripcionError, setDescripcionError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState("");
  const [exchangeSpecs, setExchangeSpecs] = useState({});
  const [productosReemplazo, setProductosReemplazo] = useState([]);
  const [datosReembolso, setDatosReembolso] = useState(INITIAL_DATOS_REEMBOLSO);
  const [reembolsoErrors, setReembolsoErrors] = useState({});

  const getRowKey = (it, idx) => String(it?.idDetalleVenta || `${it?.idVariante || it?.idProducto || "item"}-${idx}`);
  const getMaxDisponible = (it) => {
    if (it?.cantidadDisponibleDevolver !== undefined && it?.cantidadDisponibleDevolver !== null) {
      return Math.max(0, Number(it.cantidadDisponibleDevolver));
    }
    return Math.max(0, Number(it?.cantidadOriginal ?? it?.cantidad ?? 0));
  };

  // Calcular diferencia en días / horas desde la entrega del pedido (respaldo local mientras carga elegibilidad)
  const fechaPedido =
    pedido?.fechaEntrega ||
    pedido?.tiemposEstados?.entregado?.fecha ||
    pedido?.fechaCambioEstado ||
    pedido?.fechaVenta ||
    pedido?.fechaCreacion ||
    pedido?.createdAt ||
    pedido?.fecha;
  let diffHours = null;
  if (fechaPedido) {
    const parsed = new Date(fechaPedido);
    if (!isNaN(parsed.getTime())) {
      diffHours = Math.max(0, (Date.now() - parsed.getTime()) / (1000 * 60 * 60));
    }
  }
  const hasValidDate = diffHours !== null && !Number.isNaN(diffHours);
  const diffDays = elegibilidadInfo?.politicaInfo?.diasTranscurridos ?? (hasValidDate ? Math.round((diffHours / 24) * 10) / 10 : 0);
  const cumplePlazo = elegibilidadInfo
    ? Boolean(elegibilidadInfo.elegible)
    : hasValidDate
      ? diffHours <= 48
      : false;

  // Extraer items locales del pedido como fallback mientras llega /elegibilidad
  let localItemsList = [];
  if (Array.isArray(pedido?.detalles) && pedido.detalles.length > 0) {
    localItemsList = pedido.detalles.map((d) => ({
      idDetalleVenta: d.idDetalleVenta,
      idVariante: d.idVariante || d.variante?.idVariante,
      idProducto: d.idProducto || d.variante?.idProducto || null,
      nombre: d.variante?.producto?.nombre || d.nombreProducto || d.nombre || "Producto",
      cantidadOriginal: Number(d.cantidad || 1),
      cantidadDisponibleDevolver: Number(d.cantidad || 1),
      cantidadYaDevuelta: 0,
      cantidad: Number(d.cantidad || 1),
      precioUnitario: Number(d.precioUnitario || 0),
      precioUnitarioConAdiciones: Number(d.precioUnitario || 0),
      subtotal: Number(d.subtotal || 0),
      adiciones: d.adiciones || null,
      exclusiones: d.exclusiones || null,
      especificaciones: d.especificaciones || null
    }));
  } else if (Array.isArray(pedido?.items)) {
    localItemsList = pedido.items.map((it) => ({
      idDetalleVenta: it.idDetalleVenta || it.idVariante || it.id,
      idVariante: it.idVariante || it.id || 1,
      nombre: it.nombre || it.name || "Producto",
      cantidadOriginal: Number(it.cantidad || it.quantity || 1),
      cantidadDisponibleDevolver: Number(it.cantidad || it.quantity || 1),
      cantidadYaDevuelta: 0,
      cantidad: Number(it.cantidad || it.quantity || 1),
      precioUnitario: Number(it.precioUnitario || it.precio || 0),
      precioUnitarioConAdiciones: Number(it.precioUnitario || it.precio || 0),
      subtotal: Number((it.cantidad || 1) * (it.precioUnitario || it.precio || 0))
    }));
  } else if (typeof pedido?.items === "string") {
    try {
      const parsed = JSON.parse(pedido.items);
      if (Array.isArray(parsed)) {
        localItemsList = parsed.map((it) => ({
          idDetalleVenta: it.idDetalleVenta || it.idVariante || it.id,
          idVariante: it.idVariante || it.id || 1,
          nombre: it.nombre || it.name || "Producto",
          cantidadOriginal: Number(it.cantidad || it.quantity || 1),
          cantidadDisponibleDevolver: Number(it.cantidad || it.quantity || 1),
          cantidadYaDevuelta: 0,
          cantidad: Number(it.cantidad || it.quantity || 1),
          precioUnitario: Number(it.precioUnitario || it.precio || 0),
          precioUnitarioConAdiciones: Number(it.precioUnitario || it.precio || 0),
          subtotal: Number((it.cantidad || 1) * (it.precioUnitario || it.precio || 0))
        }));
      }
    } catch (_) {}
  }

  const itemsList =
    Array.isArray(elegibilidadInfo?.productos) && elegibilidadInfo.productos.length > 0
      ? elegibilidadInfo.productos
      : localItemsList;

  useEffect(() => {
    let active = true;
    if (isOpen && pedido) {
      if (asPageView) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      submittingRef.current = false;
      setSubmitting(false);
      setElegibilidadInfo(null);
      setProductosReemplazo([]);
      const initial = {};
      const initialSpecs = {};
      localItemsList.forEach((it, idx) => {
        const rk = getRowKey(it, idx);
        initial[rk] = 0;
        initialSpecs[rk] = {
          productoEntregado: "",
          especificacionesReemplazo: it.especificaciones || ""
        };
      });
      setSelectedItems(initial);
      setExchangeSpecs(initialSpecs);
      setMotivo("Comida en mal estado");
      setTipoResolucion("Cambio de producto");
      setDescripcion("");
      setDescripcionError("");
      setError("");
      const cliNombre = pedido?.cliente?.nombre || pedido?.clienteNombre || "";
      setDatosReembolso({
        ...INITIAL_DATOS_REEMBOLSO,
        titularNombre: cliNombre && !/cliente general|mostrador/i.test(cliNombre) ? cliNombre : "",
        titularDocumento: pedido?.cliente?.documento || ""
      });
      setReembolsoErrors({});

      const targetIdVenta = pedido.idVenta || pedido.id;
      if (targetIdVenta) {
        setLoadingElegibilidad(true);
        devolucionesService
          .checkVentaElegibilidad(targetIdVenta)
          .then((res) => {
            if (!active || !res || !res.existe) return;
            setElegibilidadInfo(res);
            const nextInit = {};
            const nextSpecs = {};
            (res.productos || []).forEach((it, idx) => {
              const rk = getRowKey(it, idx);
              nextInit[rk] = 0;
              nextSpecs[rk] = {
                productoEntregado: "",
                especificacionesReemplazo: it.especificaciones || ""
              };
            });
            setSelectedItems(nextInit);
            setExchangeSpecs(nextSpecs);
          })
          .catch(() => {})
          .finally(() => {
            if (active) setLoadingElegibilidad(false);
          });
      }
    }
    return () => {
      active = false;
    };
  }, [isOpen, pedido, asPageView]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, submitting, onClose]);

  if (!isOpen || !pedido) return null;

  const esCambio = isCambioProductoResolucion(tipoResolucion);
  const esResolucionConDinero = requiresDatosReembolso(tipoResolucion);
  const esSoloReembolso = isSoloReembolsoResolucion(tipoResolucion);
  const esCambioYDinero = esCambio && esResolucionConDinero;

  const handleUpdateQty = (key, delta, max) => {
    setSelectedItems((prev) => {
      const current = Number(prev[key] || 0);
      const next = Math.max(0, Math.min(max, current + delta));
      return { ...prev, [key]: next };
    });
  };

  const handleToggleItemCheck = (key, max) => {
    if (max <= 0) return;
    setSelectedItems((prev) => {
      const current = Number(prev[key] || 0);
      return { ...prev, [key]: current > 0 ? 0 : 1 };
    });
  };

  const itemsDisponibles = itemsList.filter((it) => getMaxDisponible(it) > 0);
  const todosSeleccionados =
    itemsDisponibles.length > 0 &&
    itemsList.every((it, idx) => {
      const maxDisp = getMaxDisponible(it);
      if (maxDisp <= 0) return true;
      return Number(selectedItems[getRowKey(it, idx)] || 0) === maxDisp;
    });

  const handleToggleSelectAll = () => {
    const next = {};
    itemsList.forEach((it, idx) => {
      const rk = getRowKey(it, idx);
      next[rk] = todosSeleccionados ? 0 : getMaxDisponible(it);
    });
    setSelectedItems(next);
  };

  const handleDescripcionChange = (val) => {
    setDescripcion(val);
    if (!val.trim()) {
      setDescripcionError("Por favor describa el inconveniente con el pedido.");
    } else if (val.trim().length < 5) {
      setDescripcionError("La descripción debe tener al menos 5 caracteres.");
    } else {
      setDescripcionError("");
    }
  };

  const handleUpdateExchangeSpec = (rowKey, field, val) => {
    setExchangeSpecs((prev) => ({
      ...prev,
      [rowKey]: {
        ...(prev[rowKey] || {}),
        [field]: val
      }
    }));
  };

  const prodsDevueltos = itemsList
    .map((it, idx) => ({ it, rk: getRowKey(it, idx) }))
    .filter(({ rk }) => Number(selectedItems[rk] || 0) > 0)
    .map(({ it, rk }) => {
      const cant = Number(selectedItems[rk] || 0);
      const spec = exchangeSpecs[rk] || {};
      const unitConAdic = Number(it.precioUnitarioConAdiciones ?? it.precioUnitario ?? 0);
      return {
        idDetalleVenta: it.idDetalleVenta,
        idVariante: it.idVariante,
        idProducto: it.idProducto || null,
        nombre: it.nombre,
        productoPedido: it.nombre,
        ...(esCambio
          ? {
              productoEntregado: (spec.productoEntregado || "").trim() || null,
              especificacionesReemplazo: (spec.especificacionesReemplazo || "").trim() || null
            }
          : {}),
        cantidad: cant,
        precioUnitario: unitConAdic,
        subtotal: Math.round(cant * unitConAdic),
        ...(Array.isArray(it.adiciones) && it.adiciones.length > 0 ? { adiciones: it.adiciones } : {}),
        ...(it.exclusiones ? { exclusiones: it.exclusiones } : {}),
        ...(it.especificaciones ? { especificaciones: it.especificaciones } : {}),
        _montoExactoPagado:
          it.montoExactoPagadoUnidad !== undefined && it.montoExactoPagadoUnidad !== null
            ? Math.round(cant * Number(it.montoExactoPagadoUnidad))
            : null
      };
    });

  const totalCalculado = prodsDevueltos.reduce((acc, p) => acc + p.subtotal, 0);
  const grossItemsTotal = itemsList.reduce((acc, it) => {
    const unit = Number(it.precioUnitarioConAdiciones ?? it.precioUnitario ?? 0);
    const qty = Number(it.cantidadOriginal ?? it.cantidad ?? 0);
    return acc + (Number(it.subtotal || 0) > 0 ? Number(it.subtotal) : unit * qty);
  }, 0);
  const grossBasePedido = Math.max(grossItemsTotal, Number(elegibilidadInfo?.subtotalVenta ?? pedido?.subtotal ?? 0));
  const totalPagadoPedido = Math.max(0, Number(elegibilidadInfo?.totalVenta ?? pedido?.total ?? 0));
  const tieneDescuentoPedido = grossBasePedido > 0 && totalPagadoPedido > 0 && totalPagadoPedido < grossBasePedido;

  const montoPagadoDevueltos = (() => {
    const allHaveExact = prodsDevueltos.length > 0 && prodsDevueltos.every((p) => p._montoExactoPagado !== null);
    if (allHaveExact) {
      return Math.min(totalPagadoPedido || totalCalculado, prodsDevueltos.reduce((acc, p) => acc + p._montoExactoPagado, 0));
    }
    return Math.min(
      totalPagadoPedido || totalCalculado,
      Math.round(tieneDescuentoPedido ? totalCalculado * (totalPagadoPedido / grossBasePedido) : totalCalculado)
    );
  })();

  const valorReemplazoTotal = esCambio
    ? productosReemplazo.reduce((acc, it) => acc + Number(it.subtotal || Number(it.precioUnitario || 0) * Number(it.cantidad || 1)), 0)
    : 0;

  const montoReembolsoEstimado = esResolucionConDinero
    ? esCambioYDinero && productosReemplazo.length > 0
      ? Math.max(0, montoPagadoDevueltos - valorReemplazoTotal)
      : montoPagadoDevueltos
    : 0;

  const formatCurrency = (val) => {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0
    }).format(Number(val || 0));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || submitting) return;
    if (pedido?.aceptaPoliticaDevoluciones === false || pedido?.aceptaPoliticaDevoluciones === "false") {
      const msg = "No aceptaste las políticas de devolución al confirmar este pedido, por lo que no puedes solicitar una devolución para esta orden.";
      setError(msg);
      notify.warning("Devolución No Habilitada", msg);
      return;
    }
    if (!cumplePlazo) {
      const msg = elegibilidadInfo?.politicaInfo?.razon || "La compra superó el plazo máximo de 2 días (48 horas) estipulado en la política de la empresa.";
      setError(msg);
      notify.warning("No Elegible", msg);
      return;
    }

    if (prodsDevueltos.length === 0) {
      const msg = "Por favor indique al menos un producto a devolver con cantidad mayor a 0.";
      setError(msg);
      notify.warning("Selección Vacía", msg);
      return;
    }

    if (esCambioYDinero && productosReemplazo.length > 0 && valorReemplazoTotal >= montoPagadoDevueltos) {
      const msg = "En cambio + reembolso, el valor de los productos de reemplazo debe ser menor al monto pagado de los ítems devueltos.";
      setError(msg);
      notify.warning("Ajuste de Valor Inválido", msg);
      return;
    }

    if (!descripcion.trim() || descripcion.trim().length < 5) {
      const msg = "Por favor detalle brevemente el inconveniente con el producto o pedido (mínimo 5 caracteres).";
      setDescripcionError(msg);
      notify.warning("Descripción Requerida", msg);
      return;
    }

    let payloadReembolso;
    if (esResolucionConDinero) {
      const checkReembolso = validateDatosReembolso(datosReembolso, { allowCash: false });
      if (!checkReembolso.valid) {
        setReembolsoErrors(checkReembolso.errors);
        const msg = Object.values(checkReembolso.errors)[0] || "Completa los datos bancarios o billetera para el reembolso.";
        setError(msg);
        notify.warning("Datos de Reembolso Requeridos", msg);
        return;
      }
      payloadReembolso = checkReembolso.normalized;
      setReembolsoErrors({});
    }

    const cleanProdsDevueltos = prodsDevueltos.map(({ _montoExactoPagado, ...rest }) => rest);
    const cleanProductosReemplazo = esCambio
      ? productosReemplazo.map(({ _key, ...rest }) => rest)
      : [];

    submittingRef.current = true;
    try {
      setSubmitting(true);
      await onSubmit({
        idVenta: pedido.idVenta || pedido.id,
        idCliente: pedido.idCliente || null,
        motivo,
        tipoResolucion,
        productosDevueltos: cleanProdsDevueltos,
        ...(esCambio && cleanProductosReemplazo.length > 0
          ? { productosReemplazo: cleanProductosReemplazo }
          : {}),
        valorDevuelto: montoReembolsoEstimado,
        descripcion: descripcion.trim(),
        ...(payloadReembolso ? { datosReembolso: payloadReembolso } : {})
      });
      onClose();
    } catch (err) {
      const msg = err.message || "Error al enviar la solicitud de devolución";
      setError(msg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const codigoPedido = pedido.codigoPedido || pedido.numeroVenta || (pedido.idVenta ? `VEN-${pedido.idVenta}` : `#${pedido.id}`);
  const totalUnidadesDevueltas = prodsDevueltos.reduce((s, p) => s + Number(p.cantidad || 0), 0);
  const totalUnidadesReemplazo = productosReemplazo.reduce((s, r) => s + Number(r.cantidad || 0), 0);
  const isSubmitDisabled =
    submitting ||
    !cumplePlazo ||
    prodsDevueltos.length === 0 ||
    (esCambioYDinero && productosReemplazo.length > 0 && valorReemplazoTotal >= montoPagadoDevueltos);

  const handleSelectResolucion = (nextVal) => {
    setTipoResolucion(nextVal);
    if (!isCambioProductoResolucion(nextVal)) {
      setProductosReemplazo([]);
    }
    if (error) setError("");
  };

  const formContent = (
    <>
      {/* Cabecera Panorámica */}
      <div className="px-4 sm:px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-red-100 dark:bg-red-950/60 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center shadow-2xs shrink-0">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-xl font-extrabold text-gray-900 dark:text-white leading-tight tracking-tight">
                Solicitar Devolución · {codigoPedido}
              </h2>
              {totalPagadoPedido > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 tabular-nums">
                  Total pedido: {formatCurrency(totalPagadoPedido)}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
              Elige uno o varios productos específicos para devolver o cambiar sin afectar el resto de tu orden
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
              cumplePlazo
                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 border-emerald-200/80 dark:border-emerald-800/60"
                : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200 border-rose-200/80 dark:border-rose-800/60"
            }`}
          >
            {cumplePlazo ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <div className="leading-tight">
              <span className="block">{cumplePlazo ? "Pedido elegible (48h)" : "No elegible"}</span>
              {hasValidDate && !loadingElegibilidad && (
                <span className="text-[10.5px] font-medium opacity-80">
                  {diffDays} días ({Math.round(diffHours)} h) desde entrega
                </span>
              )}
            </div>
          </div>

          {!asPageView && (
            <button
              onClick={onClose}
              type="button"
              aria-label="Cerrar modal"
              className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Cuerpo Principal: Layout 2 Columnas en Vista Completa (8 cols Flujo Guiado | 4 cols Resumen & Envío Sticky) */}
      <form
        onSubmit={handleSubmit}
        className={`flex-1 min-h-0 ${asPageView ? "p-4 sm:p-6" : "p-4 sm:p-5 overflow-y-auto"}`}
      >
        {/* Banner de alerta si no es elegible o si aún está verificando */}
        {(!cumplePlazo || loadingElegibilidad || elegibilidadInfo?.politicaInfo?.razon) && (
          <div
            className={`mb-5 px-4 py-3 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-2 border ${
              cumplePlazo
                ? "bg-emerald-50/80 text-emerald-900 dark:bg-emerald-950/25 dark:text-emerald-200 border-emerald-200/70 dark:border-emerald-800/50"
                : "bg-rose-50 text-rose-900 dark:bg-rose-950/30 dark:text-rose-200 border-rose-200/80 dark:border-rose-800/60"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {cumplePlazo ? (
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <div>
                <strong className="text-xs">
                  {elegibilidadInfo?.politicaInfo?.razon ||
                    (cumplePlazo ? "Dentro del plazo estipulado desde la entrega (hasta 48 horas / 2 días)" : "Plazo de garantía expirado")}
                </strong>
                <span className="text-[11.5px] opacity-80 ml-2">
                  {loadingElegibilidad
                    ? "Verificando productos disponibles para devolución..."
                    : hasValidDate
                      ? `Transcurrido: ${diffDays} días (${Math.round(diffHours)} horas).`
                      : "Validado según el historial del pedido."}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold">
              <Clock className="w-3.5 h-3.5" /> Garantía Chazin
            </span>
          </div>
        )}

        <div className={`grid grid-cols-1 ${asPageView ? "lg:grid-cols-12 gap-6 items-start" : "gap-4"}`}>
          {/* ─── COLUMNA IZQUIERDA (8 COLS): CONFIGURACIÓN, PRODUCTOS A DEVOLVER Y REEMPLAZO / REEMBOLSO ─── */}
          <div className={asPageView ? "lg:col-span-8 space-y-5" : "space-y-4"}>

            {/* PASO 1: COMPENSACIÓN DESEADA + MOTIVO */}
            <section className="rounded-2xl border border-gray-200/85 dark:border-gray-800 bg-white dark:bg-gray-900/80 p-4 sm:p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#d2414c] text-white text-xs font-black flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-gray-900 dark:text-white leading-tight">
                      Tipo de compensación y motivo
                    </h3>
                    <p className="text-[11.5px] text-gray-500 dark:text-gray-400">
                      El formulario se adaptará automáticamente según la opción que elijas
                    </p>
                  </div>
                </div>
              </div>

              {/* 3 Tarjetas interactivas de Compensación */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block">
                  Compensación deseada <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {RESOLUCIONES_CLIENTE.map((opt) => {
                    const IconComp = opt.icon;
                    const active = tipoResolucion === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSelectResolucion(opt.value)}
                        className={`text-left p-3 rounded-2xl border transition cursor-pointer flex flex-col gap-1.5 ${
                          active
                            ? "border-[#d2414c] bg-[#fff7f7] dark:bg-rose-950/30 ring-2 ring-[#d2414c]/20 shadow-2xs"
                            : "border-gray-200 dark:border-gray-700/80 bg-gray-50/60 dark:bg-gray-800/40 hover:border-[#fbdce0] dark:hover:border-rose-800/70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                              active
                                ? "bg-[#d2414c] text-white"
                                : "bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                            }`}
                          >
                            <IconComp className="w-4 h-4" />
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              active
                                ? "border-[#d2414c] bg-[#d2414c]"
                                : "border-gray-300 dark:border-gray-600"
                            }`}
                          >
                            {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>
                        <span className={`text-xs font-extrabold leading-snug ${active ? "text-[#bf3742] dark:text-rose-200" : "text-gray-900 dark:text-white"}`}>
                          {opt.title}
                        </span>
                        <span className="text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Motivo en píldoras seleccionables */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block">
                  Motivo de la solicitud <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {MOTIVOS_CLIENTE.map((m) => {
                    const active = motivo === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={submitting}
                        onClick={() => setMotivo(m)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          active
                            ? "bg-gray-900 dark:bg-white text-white dark:text-gray-900 border-gray-900 dark:border-white shadow-2xs"
                            : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-gray-400"
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* PASO 2: SELECCIÓN INDIVIDUAL DE PRODUCTOS A DEVOLVER */}
            <section className="rounded-2xl border border-gray-200/85 dark:border-gray-800 bg-white dark:bg-gray-900/80 p-4 sm:p-5 space-y-3.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#d2414c] text-white text-xs font-black flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-gray-900 dark:text-white leading-tight">
                      Selecciona uno o varios productos a devolver <span className="text-red-500">*</span>
                    </h3>
                    <p className="text-[11.5px] text-gray-500 dark:text-gray-400">
                      Puedes devolver solo los productos con novedad y conservar intacto el resto de tu pedido
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 tabular-nums">
                    {prodsDevueltos.length} de {itemsList.length} {itemsList.length === 1 ? "ítem" : "ítems"}
                  </span>
                  {itemsDisponibles.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleSelectAll}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-[#d2414c] hover:text-[#bf3742] transition cursor-pointer"
                    >
                      {todosSeleccionados ? (
                        <CheckSquare className="w-3.5 h-3.5 text-[#d2414c]" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-gray-400" />
                      )}
                      <span>{todosSeleccionados ? "Limpiar selección" : "Todo el pedido"}</span>
                    </button>
                  )}
                </div>
              </div>

              <div
                className={`space-y-2.5 ${
                  asPageView ? "" : "max-h-72 overflow-y-auto custom-modal-scrollbar pr-0.5"
                }`}
              >
                {itemsList.map((it, idx) => {
                  const key = getRowKey(it, idx);
                  const maxDisp = getMaxDisponible(it);
                  const yaDevueltas = Number(it.cantidadYaDevuelta || 0);
                  const cant = Number(selectedItems[key] || 0);
                  const spec = exchangeSpecs[key] || {};
                  const unitConAdic = Number(it.precioUnitarioConAdiciones ?? it.precioUnitario ?? 0);
                  const bloqueado = maxDisp <= 0;
                  // Solo mostrar campos de cambio si el tipo de resolución incluye cambio (NUNCA en solo reembolso de dinero)
                  const mostrarCamposCambio = cant > 0 && esCambio;

                  return (
                    <div
                      key={key}
                      className={`p-3.5 rounded-2xl border transition space-y-3 ${
                        bloqueado
                          ? "opacity-60 border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/30"
                          : cant > 0
                            ? "border-[#fbdce0] dark:border-rose-800/70 bg-[#fff7f7]/60 dark:bg-rose-950/20 shadow-2xs"
                            : "border-gray-200/80 dark:border-gray-800 bg-gray-50/40 dark:bg-gray-800/40 hover:border-gray-300 dark:hover:border-gray-700"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={bloqueado}
                            onClick={() => handleToggleItemCheck(key, maxDisp)}
                            className="mt-1 text-[#d2414c] disabled:text-gray-300 cursor-pointer disabled:cursor-not-allowed shrink-0"
                            aria-label={`Seleccionar ${it.nombre}`}
                          >
                            {cant > 0 ? (
                              <CheckSquare className="w-5 h-5" />
                            ) : (
                              <Square className="w-5 h-5 text-gray-400" />
                            )}
                          </button>

                          {it.imagen ? (
                            <img
                              src={it.imagen}
                              alt={it.nombre}
                              width="48"
                              height="48"
                              loading="lazy"
                              decoding="async"
                              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-gray-100 dark:border-gray-700 bg-white hidden sm:block"
                            />
                          ) : (
                            <div className="hidden sm:block shrink-0">
                              <FoodIconBadge name={it.nombre} size="sm" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-sm text-gray-900 dark:text-white leading-snug">
                                {it.nombre}
                              </span>
                              {bloqueado && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                                  Ya devuelto
                                </span>
                              )}
                              {!bloqueado && yaDevueltas > 0 && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                  Ya devueltas: {yaDevueltas} · Disp: {maxDisp}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-gray-600 dark:text-gray-300 block mt-0.5 tabular-nums">
                              Pedido: <strong>{it.cantidadOriginal ?? it.cantidad} und.</strong> · {formatCurrency(unitConAdic)} c/u
                              {it.montoExactoPagadoUnidad !== undefined &&
                                it.montoExactoPagadoUnidad !== null &&
                                Number(it.montoExactoPagadoUnidad) < unitConAdic && (
                                  <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                                    {" "}(pagado: {formatCurrency(it.montoExactoPagadoUnidad)} c/u)
                                  </span>
                                )}
                            </span>
                            {Array.isArray(it.adiciones) && it.adiciones.length > 0 && (
                              <span className="block text-[11.5px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                                Adiciones: {it.adiciones.map((a) => `${a.cantidad > 1 ? `${a.cantidad}x ` : ""}${a.nombre}`).join(", ")}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(key, -1, maxDisp)}
                            disabled={cant <= 0 || bloqueado}
                            aria-label={`Disminuir cantidad a devolver de ${it.nombre}`}
                            className="w-8 h-8 rounded-xl bg-white dark:bg-gray-800 hover:bg-gray-100 text-gray-700 dark:text-gray-200 flex items-center justify-center disabled:opacity-30 border border-gray-200 dark:border-gray-600 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center font-black text-sm text-gray-900 dark:text-white tabular-nums">
                            {cant}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(key, 1, maxDisp)}
                            disabled={cant >= maxDisp || bloqueado}
                            aria-label={`Aumentar cantidad a devolver de ${it.nombre}`}
                            className="w-8 h-8 rounded-xl bg-[#feeff0] dark:bg-rose-950/60 hover:bg-red-200 text-[#bf3742] dark:text-rose-200 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {mostrarCamposCambio && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#fbdce0]/70 dark:border-rose-900/40">
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                              ¿Qué producto o preparación recibiste en su lugar? (opcional)
                            </label>
                            <input
                              type="text"
                              value={spec.productoEntregado || ""}
                              onChange={(e) => handleUpdateExchangeSpec(key, "productoEntregado", e.target.value)}
                              placeholder="Ej: Me entregaron perro sencillo o llegó con cebolla"
                              className="w-full text-xs sm:text-sm px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none focus:border-[#d2414c]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                              Observaciones para tu reposición (opcional)
                            </label>
                            <input
                              type="text"
                              value={spec.especificacionesReemplazo || ""}
                              onChange={(e) => handleUpdateExchangeSpec(key, "especificacionesReemplazo", e.target.value)}
                              placeholder="Ej: Enviar sin cebolla y salsa aparte..."
                              className="w-full text-xs sm:text-sm px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none focus:border-[#d2414c]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* PASO 3A: SELECTOR LIBRE DE PRODUCTO DE REEMPLAZO (EXCLUSIVO DE CAMBIO O AMBOS) */}
            {esCambio && prodsDevueltos.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center gap-2 px-1">
                  <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                    3
                  </span>
                  <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">
                    Elige tu producto de reemplazo (opcional)
                  </h3>
                </div>
                <ReemplazoProductoSelector
                  value={productosReemplazo}
                  onChange={setProductosReemplazo}
                  valorDevueltoBase={montoPagadoDevueltos}
                  tipoResolucion={tipoResolucion}
                  disabled={submitting}
                  wideLayout={asPageView}
                />
              </section>
            )}

            {/* PASO 3B: DATOS DE REEMBOLSO (SOLO CUANDO APLICA DEVOLUCIÓN DE DINERO) */}
            {esResolucionConDinero && (
              <section className="space-y-2">
                <div className="flex items-center gap-2 px-1">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                    {esCambio ? "4" : "3"}
                  </span>
                  <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">
                    Datos para procesar el reembolso de dinero
                  </h3>
                </div>
                <DatosReembolsoFields
                  value={datosReembolso}
                  onChange={(next) => {
                    setDatosReembolso(next);
                    setReembolsoErrors({});
                    if (error) setError("");
                  }}
                  errors={reembolsoErrors}
                  allowCash={false}
                  disabled={submitting}
                />
              </section>
            )}
          </div>

          {/* ─── COLUMNA DERECHA (4 COLS): PANEL STICKY DE RESUMEN, DESCRIPCIÓN Y ENVÍO ─── */}
          <aside className={asPageView ? "lg:col-span-4 lg:sticky lg:top-24 space-y-4" : "space-y-4"}>
            <div className="rounded-2xl border border-gray-200/90 dark:border-gray-800 bg-[#faf8f8] dark:bg-gray-800/50 p-4 sm:p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-200/80 dark:border-gray-700">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#d2414c]" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-100">
                    Resumen de tu solicitud
                  </h3>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200">
                  {codigoPedido}
                </span>
              </div>

              {/* Resumen de configuración */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200/70 dark:border-gray-700/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                    Compensación
                  </span>
                  <strong className="text-gray-900 dark:text-white leading-snug block mt-0.5">
                    {esSoloReembolso ? "Solo reembolso" : esCambioYDinero ? "Cambio + Reembolso" : "Cambio de producto"}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200/70 dark:border-gray-700/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                    Motivo
                  </span>
                  <strong className="text-gray-900 dark:text-white leading-snug block mt-0.5 truncate" title={motivo}>
                    {motivo}
                  </strong>
                </div>
              </div>

              {/* Detalle de ítems devueltos */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-gray-600 dark:text-gray-300">
                  <span>Productos a devolver</span>
                  <span className="tabular-nums">{totalUnidadesDevueltas} {totalUnidadesDevueltas === 1 ? "und." : "unds."}</span>
                </div>
                {prodsDevueltos.length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-gray-400 bg-white/80 dark:bg-gray-900/60 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl p-3 text-center">
                    Marca al menos un producto en el paso 2 para calcular tu solicitud.
                  </p>
                ) : (
                  <ul className="divide-y divide-gray-100 dark:divide-gray-800 rounded-xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-700/80 overflow-hidden">
                    {prodsDevueltos.map((p, idx) => (
                      <li key={p.idDetalleVenta || idx} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-gray-800 dark:text-gray-200 font-medium truncate">
                          <strong className="text-[#d2414c]">{p.cantidad}x</strong> {p.nombre}
                        </span>
                        <span className="font-bold text-gray-900 dark:text-white tabular-nums shrink-0">
                          {formatCurrency(p._montoExactoPagado ?? p.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Resumen de reemplazos elegidos si aplica */}
              {esCambio && productosReemplazo.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-sky-700 dark:text-sky-300">
                    <span>Reemplazo elegido</span>
                    <span className="tabular-nums">{totalUnidadesReemplazo} {totalUnidadesReemplazo === 1 ? "und." : "unds."}</span>
                  </div>
                  <ul className="divide-y divide-sky-100 dark:divide-sky-900/40 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-800/60 overflow-hidden">
                    {productosReemplazo.map((r, idx) => (
                      <li key={r._key || idx} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-sky-950 dark:text-sky-100 font-medium truncate">
                          <strong>{r.cantidad}x</strong> {r.nombre}
                        </span>
                        <span className="font-bold text-sky-800 dark:text-sky-200 tabular-nums shrink-0">
                          {formatCurrency(r.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Tarjeta destacada de valor final */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-900 border border-[#fbdce0] dark:border-rose-900/50 space-y-1.5">
                {prodsDevueltos.length > 0 && (
                  <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400">
                    <span>Valor pagado devuelto:</span>
                    <span className="font-bold text-gray-900 dark:text-white tabular-nums">
                      {formatCurrency(montoPagadoDevueltos)}
                    </span>
                  </div>
                )}
                {esCambio && productosReemplazo.length > 0 && (
                  <div className="flex items-center justify-between text-xs text-sky-700 dark:text-sky-300">
                    <span>Valor de reemplazo:</span>
                    <span className="font-bold tabular-nums">{formatCurrency(valorReemplazoTotal)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-gray-100 dark:border-gray-800">
                  <span className="text-xs font-bold text-gray-800 dark:text-gray-200 leading-tight">
                    {esSoloReembolso
                      ? tieneDescuentoPedido
                        ? "Reembolso exacto (c/dto.):"
                        : "Monto exacto a reembolsar:"
                      : esCambioYDinero
                        ? "Saldo estimado a reembolsar:"
                        : "Reposición sin costo adicional:"}
                  </span>
                  <strong className="text-base font-black text-[#d2414c] dark:text-rose-400 tabular-nums shrink-0">
                    {esResolucionConDinero ? formatCurrency(montoReembolsoEstimado) : "$0 COP"}
                  </strong>
                </div>
              </div>

              {/* Descripción del Inconveniente siempre visible para completar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                    Descripción del Inconveniente <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10.5px] text-gray-400 tabular-nums">
                    {descripcion.trim().length} car. (mín. 5)
                  </span>
                </div>
                <textarea
                  value={descripcion}
                  onChange={(e) => handleDescripcionChange(e.target.value)}
                  placeholder="Cuéntanos brevemente qué ocurrió con el producto o pedido para gestionarlo rápido..."
                  rows={asPageView ? 4 : 2}
                  className={`w-full text-xs sm:text-[13px] p-3 rounded-xl border outline-none transition-all bg-white dark:bg-gray-900 dark:text-white resize-none ${
                    descripcionError
                      ? "border-red-500 bg-red-50/20 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                      : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/20"
                  }`}
                />
                {descripcionError && (
                  <p className="text-[11px] text-red-500 font-medium flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{descripcionError}</span>
                  </p>
                )}
              </div>

              {error && (
                <p className="text-xs text-red-600 dark:text-red-400 font-semibold flex items-start gap-1.5 bg-red-50 dark:bg-red-950/30 p-2.5 rounded-xl border border-red-200 dark:border-red-900/50">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </p>
              )}

              {/* Acciones */}
              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitDisabled}
                  className="w-full py-3 px-5 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#d2414c] hover:bg-[#bf3742] disabled:opacity-50 transition-all shadow-md shadow-red-600/20 active:scale-[0.99] inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? "Enviando solicitud..." : "Enviar Solicitud de Devolución"}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 transition-colors cursor-pointer"
                >
                  Cancelar y volver
                </button>
              </div>
            </div>
          </aside>
        </div>
      </form>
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
            Gestión de devolución · {codigoPedido}
          </span>
        </div>
        <div className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full flex flex-col overflow-hidden">
          {formContent}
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
      pageCardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full flex flex-col overflow-hidden"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200"
      backdropOnClick={() => !submitting && onClose()}
      cardClassName="bg-white dark:bg-gray-900 rounded-3xl w-full max-w-4xl shadow-2xl border border-gray-100 dark:border-gray-800 overflow-hidden my-4 max-h-[92dvh] flex flex-col"
      cardOnClick={(e) => e.stopPropagation()}
    >
      {formContent}
    </ModalOrPageView>
  );
}

export default SolicitarDevolucionModal;

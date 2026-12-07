import { useState, useEffect, useRef, useMemo } from "react";
import {
  X,
  AlertTriangle,
  Package,
  Calendar,
  Clock,
  DollarSign,
  ArrowRightLeft,
  CheckCircle2,
  Truck,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  FileText,
  BadgeAlert,
  Wallet,
  Sparkles,
  Lock,
  Info
} from "lucide-react";
import { insumosService } from "../../servicios/insumosService";
import { COLOMBIA_OFFSET, getColombiaDateISO, getColombiaDateParts } from "@/shared/utils/dateUtils";
import { isResaleInventoryItem, getUnitShortLabel } from "@/shared/utils/unitUtils";

const TIPOS_OPERACION = [
  {
    id: "CAMBIO_PRODUCTO",
    label: "Cambio de Producto",
    subtext: "Devuelvo unos insumos y me entregan otros a cambio",
    icon: ArrowRightLeft,
    bgActive: "bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-700 dark:text-blue-300"
  },
  {
    id: "PRODUCTO_VENCIDO",
    label: "Producto Vencido / Averiado",
    subtext: "Devolución o baja por caducidad o mal estado",
    icon: BadgeAlert,
    bgActive: "bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-800 dark:text-amber-300"
  },
  {
    id: "REEMBOLSO_DINERO",
    label: "Reembolso de Dinero",
    subtext: "Devolución con restitución monetaria o saldo a favor",
    icon: Wallet,
    bgActive: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-300"
  },
  {
    id: "ANULACION_ADMINISTRATIVA",
    label: "Anulación Administrativa",
    subtext: "Orden duplicada, error en factura o digitación",
    icon: FileText,
    bgActive: "bg-red-50 dark:bg-red-950/40 border-red-500 text-red-800 dark:text-red-300"
  }
];

const MOTIVOS_INSUMO_OPCIONES = [
  "Cambio por otra referencia",
  "Producto vencido o próximo a caducar",
  "Empaque roto / averiado",
  "Cantidad o peso no conforme",
  "Mala calidad / no cumple estándar",
  "No solicitado / sobrante",
  "Otro motivo específico"
];

const ACCIONES_INSUMO = [
  { id: "REEMBOLSO", label: "Devolución con reembolso $" },
  { id: "CAMBIO", label: "Cambio por otro producto" },
  { id: "BAJA", label: "Baja / Merma (desecho)" },
  { id: "DEVOLUCION_SIMPLE", label: "Devolución física al proveedor" }
];

function isCatalogoInsumoActivo(ins) {
  if (!ins) return false;
  if (Number(ins.eliminado || 0) === 1) return false;
  const est = ins.estado;
  return est === 1 || est === "1" || est === true || String(est || "").trim().toLowerCase() === "activo";
}

function getReplacementStockInfo(ins, salidaMismoInsumo = 0) {
  if (!ins) return null;
  const descStr = String(ins.descripcion || "");
  const controlarStock = ins.controlarStock !== false && !descStr.includes("[SIN_CONTROL_STOCK]") && !descStr.includes("[NO_STOCK_CONTROL]");
  const stockActual = parseFloat(ins.stock) || 0;
  const stockBase = Math.max(0, stockActual - (parseFloat(salidaMismoInsumo) || 0));
  const stockMax = controlarStock && ins.stockMaximo !== undefined && ins.stockMaximo !== null
    ? (parseFloat(ins.stockMaximo) || 0)
    : 0;
  const tieneTope = controlarStock && stockMax > 0;
  const espacioDisponible = tieneTope
    ? Math.max(0, Math.round((stockMax - stockBase) * 100) / 100)
    : null;
  const stockLleno = tieneTope && espacioDisponible <= 0;
  return {
    controlarStock,
    stockActual,
    stockBase,
    stockMax,
    tieneTope,
    espacioDisponible,
    stockLleno
  };
}

function getItemIvaProporcional(d, cantCanc) {
  const cantOrig = parseFloat(d?.cantidad) || 0;
  if (cantCanc <= 0 || cantOrig <= 0) return 0;
  const ivaOrig = parseFloat(d?.iva || 0) ||
    (d?.incluyeIva ? Math.round((parseFloat(d?.subtotal || 0) * ((parseFloat(d?.porcentajeIva) || 0) / 100))) : 0);
  return Math.round(ivaOrig * (cantCanc / cantOrig));
}

export function CancelarCompraModal({ isOpen, onClose, compra, onConfirm }) {
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [catalogoInsumos, setCatalogoInsumos] = useState([]);

  const [tipoOperacion, setTipoOperacion] = useState("PRODUCTO_VENCIDO");
  const [fechaDevolucion, setFechaDevolucion] = useState("");
  const [horaDevolucion, setHoraDevolucion] = useState("");
  const [estadoMercancia, setEstadoMercancia] = useState("RECIBIDO");
  const [estadoDinero, setEstadoDinero] = useState("REEMBOLSADO");
  const [montoReembolso, setMontoReembolso] = useState("");
  const [montoEditadoManual, setMontoEditadoManual] = useState(false);
  const [metodoReembolso, setMetodoReembolso] = useState("Efectivo");
  const [motivoGeneral, setMotivoGeneral] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [itemsConfig, setItemsConfig] = useState({});
  const [expandedItems, setExpandedItems] = useState({});

  const hoyStr = getColombiaDateISO();

  useEffect(() => {
    if (isOpen) {
      insumosService.getInsumos({ noCache: true, tipoItem: "TODOS" })
        .then((res) => {
          const list = Array.isArray(res) ? res : (res?.data || res?.insumos || []);
          setCatalogoInsumos(list.filter(isCatalogoInsumoActivo));
        })
        .catch((err) => {
          console.warn("[CancelarCompraModal] No se pudo cargar catálogo de ítems:", err?.message);
        });
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !compra) return;

    submittingRef.current = false;
    setLoading(false);
    setErrorMsg("");
    setExpandedItems({});
    setMontoEditadoManual(false);

    const nowParts = getColombiaDateParts(new Date());
    const fechaActualCol = getColombiaDateISO();
    const horaActualCol = nowParts
      ? `${String(nowParts.hour).padStart(2, "0")}:${String(nowParts.minute).padStart(2, "0")}`
      : "12:00";

    const detallesOriginales = compra.detalles || [];
    let sumaConIva = 0;
    const initialItems = {};

    detallesOriginales.forEach((d, idx) => {
      const cantOrig = parseFloat(d.cantidad) || 0;
      const precioUnit = parseFloat(d.precioUnitario) || 0;
      const subItem = Math.round(cantOrig * precioUnit);
      const ivaItem = getItemIvaProporcional(d, cantOrig);
      sumaConIva += subItem + ivaItem;

      initialItems[idx] = {
        cantidad: String(cantOrig),
        motivo: "Producto vencido o próximo a caducar",
        accion: "REEMBOLSO",
        cambioInsumoId: "",
        cambioInsumoNombre: "",
        cambioCantidad: String(cantOrig),
        cambioUnidad: d.insumo?.unidadMedida || "",
        numeroLoteReemplazo: "",
        observacion: ""
      };
    });

    setTipoOperacion("PRODUCTO_VENCIDO");
    setFechaDevolucion(fechaActualCol);
    setHoraDevolucion(horaActualCol);
    setEstadoMercancia("RECIBIDO");
    setEstadoDinero("REEMBOLSADO");
    setMetodoReembolso("Efectivo");
    setMotivoGeneral("Devolución por producto vencido o en mal estado");
    setObservaciones("");
    setMontoReembolso(String(sumaConIva));
    setItemsConfig(initialItems);
  }, [isOpen, compra]);

  const detalles = useMemo(() => compra?.detalles || [], [compra]);

  const { subtotalBaseCalculado, ivaRevertirCalculado, totalRevertirConIva, totalReembolsableConIva } = useMemo(() => {
    let base = 0;
    let iva = 0;
    let reembolsable = 0;
    detalles.forEach((d, idx) => {
      const cfg = itemsConfig[idx];
      const cant = parseFloat(cfg?.cantidad) || 0;
      const precio = parseFloat(d.precioUnitario) || 0;
      const itemBase = Math.round(cant * precio);
      const itemIva = getItemIvaProporcional(d, cant);
      base += itemBase;
      iva += itemIva;
      if (cant > 0 && cfg?.accion !== "CAMBIO" && cfg?.accion !== "BAJA") {
        reembolsable += itemBase + itemIva;
      }
    });
    const totalConIva = base + iva;
    return {
      subtotalBaseCalculado: base,
      ivaRevertirCalculado: iva,
      totalRevertirConIva: totalConIva,
      totalReembolsableConIva: reembolsable > 0 ? reembolsable : totalConIva
    };
  }, [detalles, itemsConfig]);

  useEffect(() => {
    if (!montoEditadoManual && estadoDinero !== "NO_APLICA") {
      setMontoReembolso(String(totalReembolsableConIva));
    }
  }, [totalReembolsableConIva, montoEditadoManual, estadoDinero]);

  if (!isOpen || !compra) return null;

  const totalOriginalCompra = parseFloat(compra.total || 0);
  const totalItemsAfectados = detalles.filter((_, idx) => (parseFloat(itemsConfig[idx]?.cantidad) || 0) > 0).length;

  const handleUpdateItem = (idx, field, value) => {
    setItemsConfig((prev) => ({
      ...prev,
      [idx]: {
        ...prev[idx],
        [field]: value
      }
    }));
  };

  const handleSelectTipoOperacion = (opId) => {
    setTipoOperacion(opId);
    setErrorMsg("");
    setMontoEditadoManual(false);

    if (opId === "CAMBIO_PRODUCTO") {
      setEstadoDinero("NO_APLICA");
      setMotivoGeneral("Cambio de producto por otra referencia con el proveedor");
      setItemsConfig((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          next[k] = {
            ...next[k],
            accion: "CAMBIO",
            motivo: "Cambio por otra referencia",
            cambioCantidad: next[k].cambioCantidad || next[k].cantidad || "1"
          };
        });
        return next;
      });
    } else if (opId === "PRODUCTO_VENCIDO") {
      setEstadoDinero("REEMBOLSADO");
      setMotivoGeneral("Devolución por producto vencido o en mal estado");
      setItemsConfig((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          next[k] = {
            ...next[k],
            accion: "REEMBOLSO",
            motivo: "Producto vencido o próximo a caducar"
          };
        });
        return next;
      });
    } else if (opId === "REEMBOLSO_DINERO") {
      setEstadoDinero("REEMBOLSADO");
      setMotivoGeneral("Devolución con reembolso de dinero pactado");
      setItemsConfig((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          next[k] = { ...next[k], accion: "REEMBOLSO" };
        });
        return next;
      });
    } else if (opId === "ANULACION_ADMINISTRATIVA") {
      setEstadoDinero("REEMBOLSADO");
      setMotivoGeneral("Compra duplicada o error de digitación");
      setItemsConfig((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          next[k] = { ...next[k], accion: "REEMBOLSO" };
        });
        return next;
      });
    }
  };

  const handleConfirm = async () => {
    if (submittingRef.current || loading) return;

    if (!motivoGeneral.trim() || motivoGeneral.trim().length < 5) {
      setErrorMsg("Ingresa un motivo general descriptivo (mínimo 5 caracteres).");
      return;
    }

    const fechaHoyCol = getColombiaDateISO();
    if (fechaDevolucion !== fechaHoyCol) {
      setErrorMsg(`La fecha del movimiento debe ser exactamente hoy (${fechaHoyCol}).`);
      return;
    }

    if (totalItemsAfectados === 0) {
      setErrorMsg("Debes indicar al menos un insumo con cantidad mayor a 0 para devolver.");
      return;
    }

    // Validar que los ítems con acción CAMBIO tengan insumo, cantidad y cupo de stock máximo disponibles
    const entradasPorReemplazo = new Map();
    const salidasPorInsumo = new Map();
    for (let idx = 0; idx < detalles.length; idx++) {
      const d = detalles[idx];
      const cfg = itemsConfig[idx] || {};
      const cantCanc = parseFloat(cfg.cantidad) || 0;
      if (cantCanc <= 0) continue;

      const idOrig = String(d.idInsumo || "");
      if (idOrig) {
        salidasPorInsumo.set(idOrig, (salidasPorInsumo.get(idOrig) || 0) + cantCanc);
      }

      if (cfg.accion === "CAMBIO") {
        if (!cfg.cambioInsumoId) {
          setErrorMsg(`Selecciona el insumo de reemplazo que entra al inventario para "${d.insumo?.nombre || `Insumo #${d.idInsumo}`}".`);
          return;
        }
        const cantReemp = parseFloat(cfg.cambioCantidad) || 0;
        if (cantReemp <= 0) {
          setErrorMsg(`La cantidad de reemplazo debe ser mayor a 0 para "${cfg.cambioInsumoNombre || "el insumo elegido"}".`);
          return;
        }
        const repIdStr = String(cfg.cambioInsumoId);
        entradasPorReemplazo.set(repIdStr, (entradasPorReemplazo.get(repIdStr) || 0) + cantReemp);
      }
    }

    for (const [repIdStr, cantTotalReemp] of entradasPorReemplazo.entries()) {
      const insReemp = catalogoInsumos.find((ins) => String(ins.id || ins.idInsumo) === repIdStr);
      if (!insReemp) continue;
      const salidaMisma = salidasPorInsumo.get(repIdStr) || 0;
      const infoReemp = getReplacementStockInfo(insReemp, salidaMisma);
      const unidadReemp = insReemp.unidadMedida || "und";
      if (infoReemp?.stockLleno) {
        setErrorMsg(
          `El insumo "${insReemp.nombre}" no tiene stock disponible (stock lleno: ${infoReemp.stockActual} / ${infoReemp.stockMax} ${unidadReemp}). Edita el stock máximo de ese insumo o cambia de insumo.`
        );
        return;
      }
      if (infoReemp?.tieneTope && cantTotalReemp > infoReemp.espacioDisponible) {
        setErrorMsg(
          `El insumo "${insReemp.nombre}" solo tiene ${infoReemp.espacioDisponible} ${unidadReemp} de espacio disponible (actual: ${infoReemp.stockActual} / máx: ${infoReemp.stockMax}). Reduce la cantidad, edita el stock máximo o cambia de insumo.`
        );
        return;
      }
    }

    if (estadoDinero !== "NO_APLICA") {
      const montoNum = parseFloat(montoReembolso);
      if (!Number.isFinite(montoNum) || montoNum <= 0) {
        setErrorMsg("Ingresa un monto de reembolso mayor a $0 o selecciona 'No aplica' en Estado del Dinero.");
        return;
      }
      if (totalOriginalCompra > 0 && montoNum > totalOriginalCompra + 0.01) {
        setErrorMsg(
          `El monto a reembolsar ($${montoNum.toLocaleString("es-CO")}) no puede superar el total de la compra ($${totalOriginalCompra.toLocaleString("es-CO")}).`
        );
        return;
      }
    }

    setErrorMsg("");
    submittingRef.current = true;
    setLoading(true);

    try {
      const itemsSnapshot = detalles.map((d, idx) => {
        const cfg = itemsConfig[idx] || {};
        const cantCanc = parseFloat(cfg.cantidad) || 0;
        const cantOrig = parseFloat(d.cantidad) || 0;
        const precioUnit = parseFloat(d.precioUnitario) || 0;
        const subBase = Math.round(cantCanc * precioUnit);
        const ivaCanc = getItemIvaProporcional(d, cantCanc);
        const esCambio = cfg.accion === "CAMBIO";

        return {
          idInsumo: d.idInsumo,
          nombre: d.insumo?.nombre || `Insumo #${d.idInsumo}`,
          unidadMedida: d.insumo?.unidadMedida || "",
          cantidadOriginal: cantOrig,
          cantidadCancelada: cantCanc,
          precioUnitario: precioUnit,
          subtotal: subBase,
          ivaCancelado: ivaCanc,
          subtotalConIva: subBase + ivaCanc,
          motivoIndividual: cfg.motivo || motivoGeneral.trim(),
          motivo: cfg.motivo || motivoGeneral.trim(),
          tipoAccion: cfg.accion || "REEMBOLSO",
          tipoCompensacion: esCambio ? "CAMBIO_PRODUCTO" : "DEVOLUCION_DINERO",
          insumoReemplazoId: esCambio ? Number(cfg.cambioInsumoId) : null,
          idInsumoReemplazo: esCambio ? Number(cfg.cambioInsumoId) : null,
          insumoReemplazoNombre: esCambio ? (cfg.cambioInsumoNombre || "") : "",
          cantidadReemplazo: esCambio ? (parseFloat(cfg.cambioCantidad) || 0) : null,
          unidadReemplazo: esCambio ? (cfg.cambioUnidad || "") : "",
          numeroLoteReemplazo: esCambio && cfg.numeroLoteReemplazo ? cfg.numeroLoteReemplazo.trim() : null,
          observacionIndividual: cfg.observacion || "",
          lotes: d.lotes || []
        };
      });

      const gestionCompleta = {
        tipoOperacion,
        fecha: fechaHoyCol,
        hora: horaDevolucion,
        motivoGeneral: motivoGeneral.trim(),
        estadoMercancia,
        estadoDinero,
        montoReembolsado: estadoDinero === "NO_APLICA" ? 0 : (parseFloat(montoReembolso) || 0),
        metodoReembolso: estadoDinero !== "NO_APLICA" ? metodoReembolso : "No aplica",
        observaciones: observaciones.trim(),
        subtotalRevertido: subtotalBaseCalculado,
        ivaRevertido: ivaRevertirCalculado,
        totalRevertidoConIva: totalRevertirConIva,
        items: itemsSnapshot,
        actualizadoEn: new Date().toISOString()
      };

      const horaPart = horaDevolucion || "12:00";
      const combined = new Date(`${fechaHoyCol}T${horaPart}:00${COLOMBIA_OFFSET}`);
      const fechaIso = !isNaN(combined.getTime()) ? combined.toISOString() : new Date().toISOString();

      const hasAnyCambio = itemsSnapshot.some((it) => it.cantidadCancelada > 0 && it.tipoAccion === "CAMBIO");
      const payload = {
        motivo: motivoGeneral.trim(),
        tipoCompensacion: hasAnyCambio ? "CAMBIO_PRODUCTO" : "DEVOLUCION_DINERO",
        detallesCancelacion: gestionCompleta,
        fechaCancelacion: fechaIso,
        cantidadesAjuste: itemsSnapshot.map((d) => ({
          idInsumo: d.idInsumo,
          cantidadCancelada: d.cantidadCancelada
        }))
      };

      const ok = await onConfirm(compra.id || compra.idCompra, payload, false);
      if (ok) {
        onClose();
      }
    } catch (err) {
      console.error("[CancelarCompraModal] Error:", err);
      setErrorMsg(err.message || "Ocurrió un error al procesar la devolución / anulación.");
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden border border-gray-200 dark:border-gray-800">
        {/* ── HEADER ── */}
        <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0 bg-gradient-to-r from-red-50/80 via-white to-orange-50/60 dark:from-gray-900 dark:via-gray-900 dark:to-gray-850">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#d2414c] to-red-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-red-500/20">
              <RotateCcw className="w-6 h-6 stroke-[2.3]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                  Gestión de Cancelación, Devolución y Reembolso
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/50">
                  {compra.numeroFactura || `OC-${compra.id}`}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Proveedor: <strong className="text-gray-700 dark:text-gray-200">{compra.proveedorNombre || "Sin proveedor"}</strong> • Total compra: <strong className="text-gray-700 dark:text-gray-200">${totalOriginalCompra.toLocaleString("es-CO")}</strong>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={loading}
            className="p-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
            title="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── CUERPO CON SCROLL ── */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 flex items-start gap-3 text-xs sm:text-sm text-blue-900 dark:text-blue-200">
            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Control de Devoluciones y Cambios:</strong> Elige el tipo de gestión, define si los productos y el dinero ya se recibieron o quedan en espera de confirmación, y especifica exactamente qué insumo sale o entra a cambio.
            </div>
          </div>

          {/* 1. TIPO DE GESTIÓN (4 tarjetas en 2x2 sin devolución parcial) */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-2.5 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              1. Tipo de Gestión / Cancelación <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {TIPOS_OPERACION.map((op) => {
                const IconOp = op.icon;
                const isSelected = tipoOperacion === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => handleSelectTipoOperacion(op.id)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                      isSelected
                        ? `${op.bgActive} border-2 shadow-sm`
                        : "border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 bg-white dark:bg-gray-850"
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected ? "bg-white dark:bg-gray-800 shadow-xs" : "bg-gray-100 dark:bg-gray-800 text-gray-500"
                    }`}>
                      <IconOp className={`w-4 h-4 ${isSelected ? "text-[#d2414c]" : "text-gray-500"}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-tight">{op.label}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {op.subtext}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. TIEMPOS Y ESTADOS OPERATIVOS */}
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-850 border border-gray-100 dark:border-gray-800 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-500" />
                2. Tiempos y Estados Operativos
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Fecha de hoy y hora del movimiento inmutables
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Fecha inmutable */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  Fecha (Hoy)
                </label>
                <input
                  type="date"
                  value={fechaDevolucion}
                  min={hoyStr}
                  max={hoyStr}
                  readOnly
                  disabled
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800/80 text-gray-600 dark:text-gray-300 cursor-not-allowed font-semibold"
                />
              </div>

              {/* Hora inmutable */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-gray-400" />
                  Hora del Movimiento
                </label>
                <input
                  type="time"
                  value={horaDevolucion}
                  readOnly
                  disabled
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800/80 text-gray-600 dark:text-gray-300 cursor-not-allowed font-semibold"
                />
              </div>

              {/* Estado de los Productos */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5 text-blue-500" />
                  Estado de Productos
                </label>
                <select
                  value={estadoMercancia}
                  onChange={(e) => setEstadoMercancia(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c] font-medium cursor-pointer"
                >
                  <option value="RECIBIDO">✅ Ya se recibieron (actualiza stock)</option>
                  <option value="EN_PROCESO">⏳ En espera de confirmación</option>
                </select>
              </div>

              {/* Estado del Dinero */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                  Estado del Dinero
                </label>
                <select
                  value={estadoDinero}
                  onChange={(e) => setEstadoDinero(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c] font-medium cursor-pointer"
                >
                  <option value="REEMBOLSADO">💵 Dinero ya recibido</option>
                  <option value="EN_PROCESO">⏳ Pendiente por recibir</option>
                  <option value="SALDO_A_FAVOR">🎟️ Saldo a favor</option>
                  <option value="NO_APLICA">⛔ No aplica (solo cambio)</option>
                </select>
              </div>
            </div>

            {estadoMercancia === "EN_PROCESO" && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 font-medium">
                La compra quedará marcada como <strong>En espera de confirmación</strong>. El stock se actualizará y notificará cuando confirmes que los productos ya se recibieron.
              </div>
            )}

            {estadoDinero !== "NO_APLICA" && (
              <div className="pt-3 border-t border-gray-200 dark:border-gray-800 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1">
                      <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
                      Monto a Reembolsar (incluye IVA)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMontoEditadoManual(false);
                        setMontoReembolso(String(totalReembolsableConIva));
                      }}
                      className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-bold cursor-pointer"
                    >
                      Autocalcular (${totalReembolsableConIva.toLocaleString("es-CO")})
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={montoReembolso}
                    onChange={(e) => {
                      setMontoEditadoManual(true);
                      setMontoReembolso(e.target.value);
                    }}
                    placeholder="Ej: 50000"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-emerald-500 font-bold text-emerald-700 dark:text-emerald-300"
                  />
                  {ivaRevertirCalculado > 0 && (
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-1 font-medium">
                      Base: ${subtotalBaseCalculado.toLocaleString("es-CO")} + IVA: ${ivaRevertirCalculado.toLocaleString("es-CO")} = ${totalRevertirConIva.toLocaleString("es-CO")}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Método de Reembolso
                  </label>
                  <select
                    value={metodoReembolso}
                    onChange={(e) => setMetodoReembolso(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c] font-medium cursor-pointer"
                  >
                    <option value="Efectivo">Efectivo en caja</option>
                    <option value="Transferencia Bancaria">Transferencia Bancaria</option>
                    <option value="Nequi / Daviplata">Nequi / Daviplata</option>
                    <option value="Nota de Crédito">Nota de Crédito con Proveedor</option>
                    <option value="Saldo a Favor">Saldo a Favor para próxima compra</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 3. ESPECIFICACIONES POR INSUMO (CLARO Y SIN SATURAR) */}
          <div>
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2.5">
              <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#d2414c]" />
                3. Insumos a Devolver o Cambiar ({detalles.length})
              </label>
              <div className="text-xs text-gray-600 dark:text-gray-300">
                Afectando <strong className="text-red-600">{totalItemsAfectados}</strong> insumo(s) • Total c/IVA: <strong className="text-red-600">${totalRevertirConIva.toLocaleString("es-CO")}</strong>
              </div>
            </div>

            <div className="border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden divide-y divide-gray-100 dark:divide-gray-800 bg-white dark:bg-gray-900 shadow-xs">
              {detalles.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-400">
                  No hay insumos registrados en esta compra.
                </div>
              ) : (
                detalles.map((d, idx) => {
                  const cfg = itemsConfig[idx] || {};
                  const insumoNombre = d.insumo?.nombre || `Insumo #${d.idInsumo}`;
                  const unidadMedida = d.insumo?.unidadMedida || "";
                  const cantOriginal = parseFloat(d.cantidad) || 0;
                  const cantCanc = parseFloat(cfg.cantidad) || 0;
                  const precioUnit = parseFloat(d.precioUnitario) || 0;
                  const subtotalCanc = Math.round(cantCanc * precioUnit);
                  const ivaCanc = getItemIvaProporcional(d, cantCanc);
                  const totalItemConIva = subtotalCanc + ivaCanc;
                  const isExpanded = !!expandedItems[idx];
                  const selectedReplacement = cfg.cambioInsumoId
                    ? catalogoInsumos.find((ins) => String(ins.id || ins.idInsumo) === String(cfg.cambioInsumoId))
                    : null;
                  const salidaMismoReemp = selectedReplacement && String(selectedReplacement.id || selectedReplacement.idInsumo) === String(d.idInsumo)
                    ? cantCanc
                    : 0;
                  const replacementStockInfo = getReplacementStockInfo(selectedReplacement, salidaMismoReemp);
                  const cantReempActual = parseFloat(cfg.cambioCantidad) || 0;
                  const excedeCupoReemp = Boolean(
                    replacementStockInfo?.tieneTope &&
                    !replacementStockInfo.stockLleno &&
                    cantReempActual > replacementStockInfo.espacioDisponible
                  );
                  const bloqueadoPorStock = Boolean(replacementStockInfo?.stockLleno || excedeCupoReemp);

                  return (
                    <div key={idx} className="p-4 space-y-3">
                      {/* Fila principal clara */}
                      <div className="flex items-start justify-between gap-4 flex-wrap sm:flex-nowrap">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-gray-900 dark:text-gray-100">
                              {insumoNombre}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-medium text-xs">
                              Comprado: {cantOriginal} {unidadMedida} · ${precioUnit.toLocaleString("es-CO")}/u
                            </span>
                            {Number(d.porcentajeIva) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-semibold text-xs">
                                IVA {Number(d.porcentajeIva)}%
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                            {/* Cantidad */}
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                                Sale de compra:
                              </span>
                              <input
                                type="number"
                                min="0"
                                max={cantOriginal}
                                step="0.01"
                                value={cfg.cantidad ?? cantOriginal}
                                onChange={(e) => {
                                  const val = Math.min(Math.max(0, parseFloat(e.target.value) || 0), cantOriginal);
                                  handleUpdateItem(idx, "cantidad", String(val));
                                }}
                                className="w-20 px-2.5 py-1.5 text-sm border border-red-300 dark:border-red-800 bg-white dark:bg-gray-800 rounded-xl text-center font-bold text-red-700 dark:text-red-300"
                              />
                              <span className="text-xs text-gray-500">{unidadMedida}</span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateItem(idx, "cantidad", "0")}
                                  className="px-2 py-1 rounded-lg text-xs bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 text-gray-700 dark:text-gray-300 font-medium cursor-pointer"
                                >
                                  0
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateItem(idx, "cantidad", String(cantOriginal / 2))}
                                  className="px-2 py-1 rounded-lg text-xs bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 text-gray-700 dark:text-gray-300 font-medium cursor-pointer"
                                >
                                  Mitad
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateItem(idx, "cantidad", String(cantOriginal))}
                                  className="px-2 py-1 rounded-lg text-xs bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 font-bold cursor-pointer"
                                >
                                  Todo
                                </button>
                              </div>
                            </div>

                            {/* Acción directa sin duplicidad */}
                            <div className="flex items-center gap-2">
                              <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 shrink-0">
                                Solución:
                              </label>
                              <select
                                value={cfg.accion || "REEMBOLSO"}
                                onChange={(e) => {
                                  const nextAcc = e.target.value;
                                  setErrorMsg("");
                                  const updated = {
                                    ...itemsConfig,
                                    [idx]: {
                                      ...itemsConfig[idx],
                                      accion: nextAcc,
                                      ...(nextAcc === "CAMBIO" && !itemsConfig[idx]?.cambioCantidad
                                        ? { cambioCantidad: String(itemsConfig[idx]?.cantidad || cantOriginal) }
                                        : {})
                                    }
                                  };
                                  setItemsConfig(updated);
                                  const affectedAcciones = detalles
                                    .map((_, i) => updated[i])
                                    .filter((it) => (parseFloat(it?.cantidad) || 0) > 0)
                                    .map((it) => it?.accion || "REEMBOLSO");
                                  const hasMoneyAction = affectedAcciones.some((a) => a === "REEMBOLSO");
                                  const allNonMoney = affectedAcciones.length > 0 && affectedAcciones.every((a) => a === "CAMBIO" || a === "BAJA");
                                  if (nextAcc === "REEMBOLSO" && estadoDinero === "NO_APLICA") {
                                    setEstadoDinero("REEMBOLSADO");
                                    setMontoEditadoManual(false);
                                  } else if (allNonMoney && !hasMoneyAction && estadoDinero === "REEMBOLSADO") {
                                    setEstadoDinero("NO_APLICA");
                                  }
                                }}
                                className="flex-1 px-3 py-1.5 text-xs sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-medium cursor-pointer"
                              >
                                {ACCIONES_INSUMO.map((ac) => (
                                  <option key={ac.id} value={ac.id}>{ac.label}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-black text-red-600 dark:text-red-400">
                            -${totalItemConIva.toLocaleString("es-CO")}
                          </div>
                          <div className="text-xs text-gray-500">
                            {ivaCanc > 0 ? `Incluye IVA $${ivaCanc.toLocaleString("es-CO")}` : "Impacto en compra"}
                          </div>
                        </div>
                      </div>

                      {/* Bloque directo y claro cuando hay Cambio de Producto */}
                      {cantCanc > 0 && cfg.accion === "CAMBIO" && (
                        <div className={`p-3.5 rounded-2xl border space-y-2.5 ${
                          bloqueadoPorStock
                            ? "bg-red-50/90 dark:bg-red-950/30 border-red-300 dark:border-red-800/70"
                            : "bg-blue-50/90 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/60"
                        }`}>
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 ${
                              bloqueadoPorStock ? "text-red-900 dark:text-red-200" : "text-blue-900 dark:text-blue-200"
                            }`}>
                              <ArrowRightLeft className={`w-4 h-4 ${bloqueadoPorStock ? "text-red-600 dark:text-red-400" : "text-blue-600 dark:text-blue-400"}`} />
                              Insumo nuevo que entra al inventario a cambio:
                            </span>
                            {selectedReplacement && replacementStockInfo && (
                              <span className={`text-xs font-semibold ${
                                bloqueadoPorStock ? "text-red-700 dark:text-red-300" : "text-blue-700 dark:text-blue-300"
                              }`}>
                                Stock actual: {replacementStockInfo.stockActual} {selectedReplacement.unidadMedida || "und"}
                                {replacementStockInfo.tieneTope && ` / Máx: ${replacementStockInfo.stockMax} · Disp: ${replacementStockInfo.espacioDisponible}`}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-semibold text-blue-900 dark:text-blue-300 mb-1">
                                Producto que recibes <span className="text-red-500">*</span>
                              </label>
                              <select
                                value={cfg.cambioInsumoId || ""}
                                onChange={(e) => {
                                  const selectedId = e.target.value;
                                  const found = catalogoInsumos.find((ins) => String(ins.id || ins.idInsumo) === selectedId);
                                  const salidaMisma = found && String(found.id || found.idInsumo) === String(d.idInsumo) ? cantCanc : 0;
                                  const infoFound = getReplacementStockInfo(found, salidaMisma);
                                  if (found && infoFound?.stockLleno) {
                                    setErrorMsg(
                                      `El insumo "${found.nombre}" no tiene stock disponible (stock lleno: ${infoFound.stockActual} / ${infoFound.stockMax} ${found.unidadMedida || "und"}). Edita su stock máximo o cambia de insumo.`
                                    );
                                  } else {
                                    setErrorMsg("");
                                  }
                                  setItemsConfig((prev) => ({
                                    ...prev,
                                    [idx]: {
                                      ...prev[idx],
                                      cambioInsumoId: selectedId,
                                      cambioInsumoNombre: found ? found.nombre : "",
                                      cambioUnidad: found ? (found.unidadMedida || unidadMedida) : unidadMedida,
                                      cambioCantidad: prev[idx]?.cambioCantidad || String(cantCanc || cantOriginal)
                                    }
                                  }));
                                }}
                                className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border bg-white dark:bg-gray-800 dark:text-gray-100 font-medium cursor-pointer ${
                                  bloqueadoPorStock
                                    ? "border-red-400 dark:border-red-700"
                                    : "border-blue-200 dark:border-blue-700"
                                }`}
                              >
                                <option value="">-- Selecciona el ítem que ingresa --</option>
                                {[...catalogoInsumos]
                                  .sort((a, b) => {
                                    const origIsResale = isResaleInventoryItem(d.insumo);
                                    const aSame = isResaleInventoryItem(a) === origIsResale ? 0 : 1;
                                    const bSame = isResaleInventoryItem(b) === origIsResale ? 0 : 1;
                                    return aSame - bSame;
                                  })
                                  .map((ins) => {
                                    const salidaMisma = String(ins.id || ins.idInsumo) === String(d.idInsumo) ? cantCanc : 0;
                                    const insInfo = getReplacementStockInfo(ins, salidaMisma);
                                    const tipoTag = isResaleInventoryItem(ins) ? "[Reventa]" : "[Insumo]";
                                    const statusLabel = insInfo?.stockLleno
                                      ? `Stock lleno: ${insInfo.stockActual}/${insInfo.stockMax}`
                                      : insInfo?.tieneTope
                                      ? `Stock: ${insInfo.stockActual}/${insInfo.stockMax} · Disp: ${insInfo.espacioDisponible}`
                                      : `Stock: ${insInfo?.stockActual ?? 0}`;
                                    return (
                                      <option key={ins.id || ins.idInsumo} value={ins.id || ins.idInsumo}>
                                        {tipoTag} {ins.nombre} ({getUnitShortLabel(ins.unidadMedida)} · {statusLabel})
                                      </option>
                                    );
                                  })}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-blue-900 dark:text-blue-300 mb-1">
                                Cantidad que entra ({cfg.cambioUnidad || unidadMedida || "und"}) <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={cfg.cambioCantidad ?? cantCanc}
                                onChange={(e) => {
                                  handleUpdateItem(idx, "cambioCantidad", e.target.value);
                                  setErrorMsg("");
                                }}
                                className={`w-full px-3 py-2 text-sm rounded-xl border bg-white dark:bg-gray-800 text-center font-bold ${
                                  bloqueadoPorStock
                                    ? "border-red-400 dark:border-red-700 text-red-700 dark:text-red-300"
                                    : "border-blue-200 dark:border-blue-700 text-blue-900 dark:text-blue-200"
                                }`}
                              />
                            </div>
                          </div>

                          {replacementStockInfo?.stockLleno && (
                            <div className="p-2.5 rounded-xl bg-red-100/80 dark:bg-red-900/40 border border-red-300 dark:border-red-800 text-xs text-red-800 dark:text-red-200 font-semibold flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                              <span>
                                Este insumo no tiene stock disponible porque ya alcanzó su tope máximo ({replacementStockInfo.stockActual} / {replacementStockInfo.stockMax} {selectedReplacement?.unidadMedida || "und"}). Edita el stock máximo de este insumo o cambia de insumo.
                              </span>
                            </div>
                          )}

                          {excedeCupoReemp && (
                            <div className="p-2.5 rounded-xl bg-red-100/80 dark:bg-red-900/40 border border-red-300 dark:border-red-800 text-xs text-red-800 dark:text-red-200 font-semibold flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                              <span>
                                La cantidad a ingresar ({cantReempActual} {cfg.cambioUnidad || "und"}) supera el espacio disponible ({replacementStockInfo.espacioDisponible} {selectedReplacement?.unidadMedida || "und"}). Reduce la cantidad, edita el stock máximo o cambia de insumo.
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Nota opcional colapsada por defecto para no saturar */}
                      {cantCanc > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={() => setExpandedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                            className="text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 flex items-center gap-1 font-medium cursor-pointer"
                          >
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            <span>{isExpanded ? "Ocultar nota opcional" : "Agregar motivo o nota opcional para este ítem"}</span>
                          </button>

                          {isExpanded && (
                            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-gray-50 dark:bg-gray-850/60 border border-gray-100 dark:border-gray-800">
                              <select
                                value={cfg.motivo || MOTIVOS_INSUMO_OPCIONES[0]}
                                onChange={(e) => handleUpdateItem(idx, "motivo", e.target.value)}
                                className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100"
                              >
                                {MOTIVOS_INSUMO_OPCIONES.map((m, mIdx) => (
                                  <option key={mIdx} value={m}>{m}</option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={cfg.observacion || ""}
                                onChange={(e) => handleUpdateItem(idx, "observacion", e.target.value)}
                                placeholder="Nota adicional (ej: lote averiado)..."
                                className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 4. MOTIVO GENERAL Y OBSERVACIONES */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                4. Motivo General de la Devolución / Cancelación <span className="text-red-500">*</span>
              </label>

              <div className="flex items-center gap-1.5 flex-wrap mb-2">
                {[
                  "Cambio de producto acordado",
                  "Mercancía defectuosa / dañada",
                  "Producto vencido en recepción",
                  "Error en cantidades o precios",
                  "Reembolso de dinero acordado"
                ].map((chip, cIdx) => (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => {
                      setMotivoGeneral(chip);
                      setErrorMsg("");
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      motivoGeneral === chip
                        ? "bg-[#d2414c] text-white shadow-xs"
                        : "bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                value={motivoGeneral}
                onChange={(e) => {
                  setMotivoGeneral(e.target.value);
                  if (e.target.value.trim()) setErrorMsg("");
                }}
                placeholder="Escribe el motivo general de la devolución..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c] outline-none resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
                Observaciones Adicionales (Opcional)
              </label>
              <textarea
                rows={2}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Acuerdos con el proveedor, número de soporte o persona responsable..."
                className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c] outline-none resize-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs sm:text-sm text-red-600 dark:text-red-400 font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* ── FOOTER ── */}
        <div className="p-4 px-6 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 bg-gray-50/70 dark:bg-gray-900">
          <div className="flex items-center gap-4 text-xs flex-wrap">
            <div>
              <span className="text-gray-500 block text-[11px] uppercase font-bold">Total a Revertir (c/IVA):</span>
              <strong className="text-red-600 dark:text-red-400 text-sm">
                -${totalRevertirConIva.toLocaleString("es-CO")}
              </strong>
            </div>
            {estadoDinero !== "NO_APLICA" && (
              <div className="border-l border-gray-200 dark:border-gray-800 pl-4">
                <span className="text-gray-500 block text-[11px] uppercase font-bold">Reembolso pactado:</span>
                <strong className="text-emerald-600 dark:text-emerald-400 text-sm">
                  ${(parseFloat(montoReembolso) || 0).toLocaleString("es-CO")}
                </strong>
              </div>
            )}
            <div className="border-l border-gray-200 dark:border-gray-800 pl-4 hidden sm:block">
              <span className="text-[11px] uppercase font-bold block text-gray-500">Productos:</span>
              <span className="font-semibold text-gray-800 dark:text-gray-200">
                {estadoMercancia === "RECIBIDO" ? "✅ Ya recibidos" : "⏳ En espera de confirmación"}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 sm:gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={loading}
              className="px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#d2414c] to-red-600 hover:from-[#bf3742] hover:to-red-700 shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loading ? "Procesando..." : "Confirmar Gestión"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

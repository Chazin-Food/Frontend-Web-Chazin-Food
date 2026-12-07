import React, { useState, useEffect, useMemo, lazy, Suspense } from "react";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import {
  X,
  CheckCircle2,
  MapPin,
  FileText,
  CreditCard,
  Banknote,
  Smartphone,
  Store,
  Clock,
  Calendar,
  Sparkles,
  ShoppingBag,
  UserCheck,
  User,
  ShieldCheck,
  Globe,
  Timer,
  Check,
  AlertCircle,
  AlertTriangle,
  Printer,
  Plus,
  Search,
  RotateCcw,
  ArrowLeftRight
} from "lucide-react";
import { FidelidadBadge } from "@/shared/components/ui/FidelidadBadge";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";
import { formatTime12h } from "@/shared/utils/dateUtils";
import { escapeHtml } from "@/shared/utils/htmlSanitizer";
import { buildBrandTicketLogoHtml } from "@/shared/utils/reportBranding";
import { ventasService, isVentaFisicaOPos } from "../../servicios/ventasService";
import { resolveHybridDeliveryEstimate, recordLocalDeliveryTimeMode } from "@/features/produccion/utils/tiempoProduccionUtils";
import { isPedidoEditablePreCocina } from "./AgregarProductosPedidoModal";

const AgregarProductosPedidoModal = lazy(() =>
  import("./AgregarProductosPedidoModal").then((m) => ({ default: m.AgregarProductosPedidoModal }))
);

/**
 * Validador en tiempo real de tiempo estimado (Control Exacto)
 * Valida estrictamente formatos como: '15-20 min', '45 min', '1 hora', '1 h 15 min', 'Aprox. 30 min', 'Listo para entrega'.
 * Rechaza emojis, símbolos no válidos y caracteres arbitrarios.
 */
export function validateTiempoEstimado(text = "") {
  const raw = String(text || "").trim();
  if (!raw) {
    return {
      isValid: false,
      error: "Ingresa el tiempo estimado (ej: 45 min, 1 hora, aprox. 30 min).",
      tags: []
    };
  }

  // Rechazar terminantemente emojis o caracteres especiales no permitidos
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(raw) || /[^a-zA-Z0-9\s.,\-áéíóúñÁÉÍÓÚÑ]/i.test(raw)) {
    return {
      isValid: false,
      error: "No se permiten caracteres especiales ni emojis. Ej: 30 min, 1 hora.",
      tags: []
    };
  }

  // Rechazar repetición anómala de signos de puntuación (ej: "...", "--")
  if (/\.{2,}|-{2,}/.test(raw)) {
    return {
      isValid: false,
      error: 'Formato no válido (evita caracteres repetidos como "..." o "--").',
      tags: []
    };
  }

  const clean = raw.toLowerCase().replace(/\s+/g, " ");

  // Frases de estado y despacho directo
  const statusPhrases = [
    "listo",
    "listo para entrega",
    "listo para despacho",
    "listo para servir",
    "en camino",
    "despachado",
    "entregado",
    "inmediato"
  ];
  if (statusPhrases.includes(clean)) {
    return {
      isValid: true,
      error: null,
      tags: [clean.startsWith("listo") ? "Listo para entrega" : "Despacho directo"]
    };
  }

  // Expresión regular estricta de tiempo estimado (minutos, horas o compuestos)
  const unitMin = "(?:min\\.?|mins\\.?|minuto|minutos|m\\b)";
  const unitHour = "(?:h\\b|hr\\.?|hrs\\.?|hora|horas)";

  const pattern = new RegExp(
    "^(?:(?:aprox\\.?|aproximadamente)\\s+)?(?:" +
      `(?:(\\d{1,3})\\s*(?:-|a|al)\\s*(\\d{1,3})\\s*${unitMin})|` +
      `(?:(\\d{1,3})\\s*${unitMin})|` +
      `(?:(\\d{1,2})\\s*(?:-|a|al)\\s*(\\d{1,2})\\s*${unitHour})|` +
      `(?:(\\d{1,2})\\s*${unitHour}(?:\\s+(?:y\\s+media|y\\s+cuarto|(\\d{1,2})\\s*${unitMin}?))?)` +
    ")$",
    "i"
  );

  if (!pattern.test(clean)) {
    return {
      isValid: false,
      error: "Formato no válido. Usa ejemplos como: 15-20 min, 45 min, 1 hora, 1 h 15 min.",
      tags: []
    };
  }

  const tags = [];
  if (/(aprox|aproximad)/.test(clean)) tags.push("Aproximado");
  if (new RegExp(unitHour, "i").test(clean)) tags.push("Horas");
  if (new RegExp(unitMin, "i").test(clean)) tags.push("Minutos");

  return {
    isValid: true,
    error: null,
    tags: tags.length ? tags : ["Válido"]
  };
}

export function VentaDetalleModal({ isOpen, onClose, venta, onUpdateTiempoEntrega, onVentaUpdated, canEdit = true, asPageView = false }) {
  let obsMeta = {};
  if (venta?.observaciones) {
    try {
      obsMeta =
        typeof venta.observaciones === "string" && venta.observaciones.startsWith("{")
          ? JSON.parse(venta.observaciones)
          : { nota: venta.observaciones };
    } catch (e) {
      obsMeta = { nota: venta.observaciones };
    }
  }

  const hybridInfo = useMemo(() => resolveHybridDeliveryEstimate(venta || {}), [venta]);

  const [tiempoEstimado, setTiempoEstimado] = useState(hybridInfo.effectiveEstimate);
  const [modoTiempo, setModoTiempo] = useState(hybridInfo.mode || "AUTO");
  const [isUpdatingTiempo, setIsUpdatingTiempo] = useState(false);
  const [tiempoActualizadoMsg, setTiempoActualizadoMsg] = useState(false);
  const [tiempoValidationTouched, setTiempoValidationTouched] = useState(false);
  const [agregarProductosOpen, setAgregarProductosOpen] = useState(false);
  const [prodSearch, setProdSearch] = useState("");

  const editablePreCocina = useMemo(() => isPedidoEditablePreCocina(venta), [venta]);

  const tiempoValidation = useMemo(() => validateTiempoEstimado(tiempoEstimado), [tiempoEstimado]);

  useEffect(() => {
    if (venta) {
      const resolved = resolveHybridDeliveryEstimate(venta);
      const safeEstimate =
        resolved.effectiveEstimate && !/^(auto|automatico|automático)$/i.test(String(resolved.effectiveEstimate).trim())
          ? resolved.effectiveEstimate
          : resolved.estimate;
      setTiempoEstimado(safeEstimate);
      setModoTiempo(resolved.mode || "AUTO");
      setProdSearch("");
    }
  }, [venta]);

  if (!isOpen || !venta) return null;

  const handleSaveTiempo = async (nuevoTiempo, nextModo = "MANUAL") => {
    const isAutoSwitch = nextModo === "AUTO" || String(nuevoTiempo || "").toUpperCase() === "AUTO";
    const cleanNuevo = String(nuevoTiempo || "").trim();
    const valorMostrar = isAutoSwitch
      ? hybridInfo.estimate
      : cleanNuevo && !/^(auto|automatico|automático)$/i.test(cleanNuevo)
      ? cleanNuevo
      : tiempoEstimado && !/^(auto|automatico|automático)$/i.test(tiempoEstimado)
      ? tiempoEstimado
      : hybridInfo.estimate;

    if (!isAutoSwitch) {
      const validation = validateTiempoEstimado(valorMostrar);
      if (!validation.isValid) {
        setTiempoValidationTouched(true);
        return;
      }
    }

    const ventaId = venta.id || venta.idVenta;
    if (!valorMostrar || !ventaId) return;
    setIsUpdatingTiempo(true);
    try {
      const modoFinal = isAutoSwitch ? "AUTO" : "MANUAL";
      recordLocalDeliveryTimeMode(ventaId, modoFinal, valorMostrar);
      if (onUpdateTiempoEntrega) {
        await onUpdateTiempoEntrega(ventaId, valorMostrar, modoFinal);
      } else {
        await ventasService.updateTiempoEntrega(ventaId, valorMostrar, modoFinal);
      }
      setTiempoEstimado(valorMostrar);
      setModoTiempo(modoFinal);
      setTiempoActualizadoMsg(true);
      setTimeout(() => setTiempoActualizadoMsg(false), 2500);
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdatingTiempo(false);
    }
  };

  const handleToggleAprox = () => {
    setTiempoValidationTouched(true);
    setModoTiempo("MANUAL");
    const current = (tiempoEstimado || "").trim();
    if (/^aprox\.?\s*/i.test(current)) {
      setTiempoEstimado(current.replace(/^aprox\.?\s*/i, "").trim());
    } else {
      setTiempoEstimado(`Aprox. ${current}`.trim());
    }
  };

  const origen = (venta.origen || obsMeta.origen || (String(venta.tipoEntrega || obsMeta.tipoEntrega || "").toLowerCase().includes("domicilio") ? "ONLINE" : "PUNTO_FISICO")).toUpperCase();
  const esOnline = origen.includes("ONLINE");
  const esDevolucion = Boolean(venta.esDevolucion || obsMeta.esDevolucion);

  const direccionEntrega = obsMeta.direccion || venta.direccion || "";
  const codigo =
    venta.numeroVenta ||
    venta.codigoPedido ||
    obsMeta.codigoPedido ||
    `VEN-${String(venta.id || venta.idVenta || "").padStart(4, "0")}`;

  const cliente =
    venta.clienteNombre ||
    obsMeta.clienteNombre ||
    (typeof venta.cliente === "string" ? venta.cliente : "Cliente Mostrador");

  let fecha = "Hoy";
  let horario = "12:30 PM";
  if (venta.fecha || venta.fechaVenta) {
    try {
      const d = new Date(venta.fecha || venta.fechaVenta);
      if (!isNaN(d.getTime())) {
        fecha = d.toLocaleDateString("es-CO", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });
        horario = d.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: true });
      }
    } catch (e) {
      fecha = String(venta.fecha || venta.fechaVenta).slice(0, 10);
    }
  }
  if (venta.horario) {
    horario = formatTime12h(venta.horario, horario);
  } else {
    horario = formatTime12h(horario);
  }

  const isOnlineSale = Boolean(
    (venta.origen === "ONLINE" ||
      venta.tipoVenta === "DOMICILIO" ||
      venta.origenNombre === "Venta Online") &&
      !venta.esDevolucion
  );
  const rawMetodo = obsMeta.metodoPago || venta.metodoPago || "Efectivo";
  const metodoPago =
    isOnlineSale && (!rawMetodo || rawMetodo.toLowerCase().trim() === "efectivo")
      ? "Wompi (Pago en Línea)"
      : rawMetodo;
  const tipoEntrega = obsMeta.tipoEntrega || venta.tipoEntrega || "En Mesa";
  const total = Number(venta.total || 0);
  const descPct = Number(venta.descuentoPorcentaje || obsMeta.descuentoPorcentaje || 0);
  const subtotal = Number(
    venta.subtotal ||
      venta.precioOriginal ||
      (descPct > 0 && total
        ? Math.round(total / (1 - descPct / 100))
        : venta.subtotal > total
        ? venta.subtotal
        : total)
  );
  const descuentoMonto = Math.max(0, subtotal - total);
  const descuentoPorcentaje =
    descPct || (subtotal > total ? Math.round(((subtotal - total) / subtotal) * 100) : 0);
  const iva = Number(venta.iva || Math.round(total * 0.19));

  const productos =
    Array.isArray(venta.productos) && venta.productos.length > 0
      ? venta.productos
      : Array.isArray(obsMeta.productos) && obsMeta.productos.length > 0
      ? obsMeta.productos
      : [];

  const getEntregaBadge = (tipo) => {
    const t = (tipo || "").toLowerCase();
    if (t.includes("domicilio") || t.includes("delivery")) {
      return { slug: "delivery", label: "Domicilio" };
    }
    if (t.includes("recoger") || t.includes("tienda") || t.includes("llevar")) {
      return { slug: "package", label: "Recoger en tienda" };
    }
    return { slug: "table", label: "En Mesa" };
  };

  const entregaInfo = getEntregaBadge(tipoEntrega);
  const clienteFidelidad = venta.clienteFidelidad || {
    tipo: obsMeta.tipoFidelidad || (descuentoPorcentaje > 0 ? (descuentoPorcentaje >= 15 ? "VIP" : descuentoPorcentaje >= 10 ? "Frecuente" : "Regular") : "Nuevo"),
    descuentoPorcentaje: descuentoPorcentaje
  };

  const esAdicionPedido = Boolean(venta.esAdicionPedido || obsMeta.esAdicionPedido);
  const codigoVentaOriginal = venta.codigoVentaOriginal || obsMeta.codigoVentaOriginal || null;
  const facturasAdicionales = Array.isArray(venta.facturasAdicionales)
    ? venta.facturasAdicionales
    : Array.isArray(obsMeta.facturasAdicionales)
    ? obsMeta.facturasAdicionales
    : [];

  const handlePrintComprobante = (facturaIndependiente = null) => {
    const printWin = window.open("", "_blank", "width=420,height=650");
    if (!printWin) return;

    const isExtraInvoice = Boolean(facturaIndependiente);
    const invCodigo = isExtraInvoice
      ? (facturaIndependiente.codigoPedido || `VEN-${String(facturaIndependiente.idVenta || "").padStart(4, "0")}`)
      : codigo;
    const invFecha = isExtraInvoice
      ? (facturaIndependiente.fecha ? new Date(facturaIndependiente.fecha).toLocaleDateString("es-CO") : fecha)
      : fecha;
    const invHora = isExtraInvoice
      ? (facturaIndependiente.fecha ? formatTime12h(facturaIndependiente.fecha) : horario)
      : horario;
    const invMetodoPago = isExtraInvoice ? (facturaIndependiente.metodoPago || metodoPago) : metodoPago;
    const invProductos = isExtraInvoice
      ? (Array.isArray(facturaIndependiente.productos) ? facturaIndependiente.productos : [])
      : productos;
    const invTotal = isExtraInvoice ? Number(facturaIndependiente.total || 0) : total;
    const invSubtotal = isExtraInvoice ? Number(facturaIndependiente.subtotal ?? invTotal) : subtotal;
    const invDescuento = isExtraInvoice ? Number(facturaIndependiente.descuentoAplicado || 0) : descuentoMonto;
    const invIva = isExtraInvoice ? Math.round(invTotal - invTotal / 1.19) : iva;
    const invRefPedidoBase = isExtraInvoice ? codigo : (esAdicionPedido ? codigoVentaOriginal : null);

    const productosHtml = invProductos.map((p) => {
      const pNombre = p.nombre || p.observaciones || "Platillo";
      const pCant = Number(p.cantidad) || 1;
      const pPrecioUnit = Number(p.precioUnitario || p.precio || 0);
      const itemAdiciones = Array.isArray(p.adiciones) ? p.adiciones : [];
      const addsSumUnit = itemAdiciones.reduce(
        (sum, adc) => sum + (typeof adc === "object" ? Number(adc.precio || 0) * Number(adc.cantidad || 1) : 0),
        0
      );
      const pTotal = Number(p.total) > 0 ? Number(p.total) : (pPrecioUnit + addsSumUnit) * pCant;
      const adicionesHtml = itemAdiciones.map(adc => {
        const aName = typeof adc === "object" ? adc.nombre : String(adc);
        const aQty = typeof adc === "object" && Number(adc.cantidad || 1) > 1 ? `${adc.cantidad}x ` : "";
        const aPrice = typeof adc === "object" && Number(adc.precio) > 0 ? ` (+$${(Number(adc.precio) * Number(adc.cantidad || 1)).toLocaleString("es-CO")})` : "";
        return `<div style="font-size: 10px; color: #444; padding-left: 8px;">+ ${escapeHtml(aQty)}${escapeHtml(aName)}${escapeHtml(aPrice)}</div>`;
      }).join("");

      return `
        <div style="margin-bottom: 6px;">
          <div style="display: flex; justify-content: space-between; font-size: 11px;">
            <span>${escapeHtml(pCant)}x ${escapeHtml(pNombre)}</span>
            <span style="font-weight: bold;">$${escapeHtml(pTotal.toLocaleString("es-CO"))}</span>
          </div>
          ${adicionesHtml}
        </div>
      `;
    }).join("");

    const ticketHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <title>Comprobante ${escapeHtml(invCodigo)} - Chazin Food</title>
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            body {
              font-family: 'Courier New', Courier, monospace;
              width: 72mm;
              margin: 0 auto;
              padding: 6px;
              color: #000;
              font-size: 11px;
              line-height: 1.3;
            }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .bold { font-weight: bold; }
            .divider { border-top: 1px dashed #000; margin: 6px 0; }
            .double-divider { border-top: 2px solid #000; margin: 8px 0; }
            .row { display: flex; justify-content: space-between; margin: 2px 0; }
            h1 { font-size: 15px; margin: 0; text-transform: uppercase; }
            h2 { font-size: 11px; margin: 2px 0; font-weight: normal; }
          </style>
        </head>
        <body>
          <div class="text-center">
            ${buildBrandTicketLogoHtml(48)}
            <h1>CHAZIN FOOD</h1>
            <h2>NIT: 901.458.789-2</h2>
            <div style="font-size: 9px;">Cl. 21 #80-21, Belén, Medellín</div>
            <div style="font-size: 9px;">Tel: +57 319 202 8562</div>
            <div class="divider"></div>
            <div class="bold" style="font-size: 12px;">${invRefPedidoBase ? "FACTURA ADICIONAL INDEPENDIENTE" : "FACTURA / COMPROBANTE POS"}</div>
            <div class="bold" style="font-size: 13px;">${escapeHtml(invCodigo)}</div>
            ${invRefPedidoBase ? `<div style="font-size: 10px;">Vinculada a pedido: ${escapeHtml(invRefPedidoBase)}</div>` : ""}
            <div style="font-size: 10px;">${escapeHtml(invFecha)} - ${escapeHtml(invHora)}</div>
          </div>

          <div class="divider"></div>
          <div class="row"><span>Cliente:</span><span class="bold">${escapeHtml(cliente)}</span></div>
          <div class="row"><span>Tipo:</span><span>${escapeHtml(tipoEntrega)}</span></div>
          <div class="row"><span>Pago:</span><span>${escapeHtml(invMetodoPago)}</span></div>
          <div class="row"><span>Origen:</span><span>${escapeHtml(origen)}</span></div>

          <div class="divider"></div>
          <div class="bold" style="font-size: 10px; margin-bottom: 4px;">DESCRIPCIÓN / CANT / TOTAL</div>
          ${productosHtml}

          <div class="divider"></div>
          <div class="row"><span>Subtotal:</span><span>$${escapeHtml(invSubtotal.toLocaleString("es-CO"))}</span></div>
          ${invDescuento > 0 ? `<div class="row"><span>Descuento:</span><span>-$${escapeHtml(invDescuento.toLocaleString("es-CO"))}</span></div>` : ""}
          <div class="row"><span>IVA (19% inc.):</span><span>$${escapeHtml(invIva.toLocaleString("es-CO"))}</span></div>
          ${!invRefPedidoBase && String(tipoEntrega || "").toLowerCase().includes("domicilio") ? `<div class="row"><span>Domicilio:</span><span>Se paga por aparte</span></div>` : ""}
          
          <div class="double-divider"></div>
          <div class="row" style="font-size: 13px;">
            <span class="bold">TOTAL ESTA FACTURA:</span>
            <span class="bold">$${escapeHtml(invTotal.toLocaleString("es-CO"))} COP</span>
          </div>
          <div class="double-divider"></div>

          <div class="text-center" style="font-size: 9px; margin-top: 8px;">
            <div>¡Gracias por preferir Chazin Food!</div>
            <div>Conserva este ticket para cualquier reclamo.</div>
            <div>www.chazinfood.com</div>
          </div>

          <script>
            window.onload = function() {
              window.focus();
              window.print();
            };
          </script>
        </body>
      </html>
    `;

    printWin.opener = null;
    printWin.document.write(ticketHtml);
    printWin.document.close();
  };

  const totalUnidades = productos.reduce((sum, p) => sum + (Number(p?.cantidad) || 1), 0);
  const estadoLabel = venta.estado || "Completada";
  const estadoLower = String(estadoLabel).toLowerCase();
  const entregaLower = String(venta.estadoEntrega || "").toLowerCase();
  const isTerminalSale =
    estadoLower.includes("complet") ||
    estadoLower.includes("entreg") ||
    estadoLower.includes("anul") ||
    estadoLower.includes("cancel") ||
    entregaLower.includes("entreg") ||
    entregaLower.includes("cancel");

  const statusPillCls =
    estadoLower.includes("anul") || estadoLower.includes("cancel")
      ? "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60"
      : estadoLower.includes("pend")
      ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
      : estadoLower.includes("prepar")
      ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60"
      : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60";

  const statusDotCls =
    estadoLower.includes("anul") || estadoLower.includes("cancel")
      ? "bg-rose-500"
      : estadoLower.includes("pend")
      ? "bg-amber-500"
      : estadoLower.includes("prepar")
      ? "bg-blue-500"
      : "bg-emerald-500";

  if (asPageView && agregarProductosOpen) {
    return (
      <Suspense fallback={null}>
        <AgregarProductosPedidoModal
          isOpen={agregarProductosOpen}
          asPageView={true}
          backLabel={`Volver al detalle de ${codigo}`}
          onClose={() => setAgregarProductosOpen(false)}
          venta={venta}
          onProductosAgregados={(updated) => {
            if (updated && onVentaUpdated) {
              onVentaUpdated(updated);
            }
          }}
        />
      </Suspense>
    );
  }

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Ventas"
      pageMaxWidthClass="max-w-7xl"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
      cardClassName="relative bg-white dark:bg-gray-900 rounded-[28px] max-w-5xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92dvh] border border-gray-100 dark:border-gray-800 animate-in fade-in zoom-in-95 duration-200"
      afterCard={
        !asPageView && agregarProductosOpen ? (
          <Suspense fallback={null}>
            <AgregarProductosPedidoModal
              isOpen={agregarProductosOpen}
              onClose={() => setAgregarProductosOpen(false)}
              venta={venta}
              onProductosAgregados={(updated) => {
                if (updated && onVentaUpdated) {
                  onVentaUpdated(updated);
                }
              }}
            />
          </Suspense>
        ) : null
      }
    >
      {/* Cabecera Panorámica con Identidad, Estado y Acciones Principales */}
      <div className="bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900 px-5 sm:px-6 py-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Izquierda: Badges + Código + Cliente */}
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-900/50 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Detalle de la Venta
              </span>
              <span className="bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200/80 dark:border-gray-700 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider inline-flex items-center gap-1.5">
                {esOnline ? (
                  <Globe className="w-3 h-3 text-[#d2414c] dark:text-rose-300" />
                ) : (
                  <Store className="w-3 h-3 text-[#d2414c] dark:text-rose-300" />
                )}
                <span>{esOnline ? "Online (Web)" : "Punto Físico"}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${statusPillCls}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusDotCls}`} />
                <span>{estadoLabel}</span>
              </span>
              {esAdicionPedido && (
                <span className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 text-[10.5px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Factura Adicional{codigoVentaOriginal ? ` · Pedido ${codigoVentaOriginal}` : ""}
                </span>
              )}
              {esDevolucion && (
                <span className="bg-[#fff7f7] dark:bg-rose-950/50 border border-[#fbdce0] dark:border-rose-800/60 text-[#bf3742] dark:text-rose-200 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Reposición Devolución
                  {venta.codigoDevolucionAsociada || obsMeta.codigoDevolucionAsociada
                    ? ` · ${venta.codigoDevolucionAsociada || obsMeta.codigoDevolucionAsociada}`
                    : ""}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">
                {codigo}
              </h2>
              <div className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 font-medium flex items-center gap-2 flex-wrap">
                <span>{cliente}</span>
                {!String(cliente).toLowerCase().includes("mostrador") &&
                  venta?.idCliente !== 26 &&
                  clienteFidelidad?.tieneCuenta &&
                  clienteFidelidad?.tipo &&
                  ["Regular", "Frecuente", "VIP"].includes(clienteFidelidad.tipo) && (
                    <FidelidadBadge
                      tipo={clienteFidelidad.tipo}
                      descuento={clienteFidelidad.descuentoPorcentaje || descuentoPorcentaje}
                      enGracia={clienteFidelidad.enGracia}
                      size="sm"
                    />
                  )}
              </div>
            </div>
          </div>

          {/* Derecha: KPI Total + Acciones rápidas */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-2xl bg-[#fff7f7] dark:bg-rose-950/30 border border-[#fbdce0] dark:border-rose-900/50 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#bf3742]/80 dark:text-rose-300/80">
                Total Venta · {totalUnidades} {totalUnidades === 1 ? "und." : "unds."}
              </p>
              <p className="text-lg sm:text-xl font-black text-[#d2414c] dark:text-rose-300 tabular-nums leading-tight">
                ${total.toLocaleString("es-CO")}
              </p>
            </div>

            {canEdit && editablePreCocina && (
              <button
                type="button"
                onClick={() => setAgregarProductosOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#fff7f7] hover:bg-[#feeff0] dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/70 text-xs font-bold transition cursor-pointer"
                title="Este pedido aún no ha pasado a cocina: puedes añadir más productos"
              >
                <Plus className="w-4 h-4" />
                <span>Agregar productos</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handlePrintComprobante()}
              className="px-4 py-2.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] active:scale-95 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 shadow-xs transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Comprobante</span>
            </button>

            {!asPageView && (
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Cuerpo Panorámico de 2 Columnas (aprovecha el 100% del ancho de escritorio sin túnel vertical) */}
      <div
        className={`p-4 sm:p-6 flex-1 text-gray-900 dark:text-gray-100 ${
          asPageView ? "" : "overflow-y-auto custom-modal-scrollbar"
        }`}
      >
        {/* Banner de Trazabilidad cuando es Orden de Reposición / Cambio por Devolución */}
        {esDevolucion && (
          <div className="mb-4 p-4 rounded-2xl bg-sky-50/90 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sky-950 dark:text-sky-100">
                <ArrowLeftRight className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>
                  Orden de Cambio / Reposición originada por Devolución{" "}
                  {venta.codigoDevolucionAsociada || obsMeta.codigoDevolucionAsociada || ""}
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-sky-100 dark:bg-sky-900/60 text-sky-900 dark:text-sky-100 border border-sky-300 dark:border-sky-700">
                Venta original {venta.codigoVentaOriginal || obsMeta.codigoVentaOriginal || ""} intacta
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {Array.isArray(venta.productosDevueltosResumen || obsMeta.productosDevueltosResumen) &&
                (venta.productosDevueltosResumen || obsMeta.productosDevueltosResumen).length > 0 && (
                  <div className="p-2.5 rounded-xl bg-white/85 dark:bg-gray-900/70 border border-sky-100 dark:border-sky-900/40">
                    <span className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                      Producto(s) Devuelto(s)
                    </span>
                    <ul className="space-y-0.5 text-gray-800 dark:text-gray-200">
                      {(venta.productosDevueltosResumen || obsMeta.productosDevueltosResumen).map((d, idx) => (
                        <li key={idx}>
                          • <strong>{d.cantidad}x</strong> {d.nombre}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              {Array.isArray(venta.productosReemplazoResumen || obsMeta.productosReemplazoResumen) &&
                (venta.productosReemplazoResumen || obsMeta.productosReemplazoResumen).length > 0 && (
                  <div className="p-2.5 rounded-xl bg-white/85 dark:bg-gray-900/70 border border-sky-100 dark:border-sky-900/40">
                    <span className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300 block mb-1">
                      Producto(s) de Reemplazo Entregado(s)
                    </span>
                    <ul className="space-y-1 text-gray-800 dark:text-gray-200">
                      {(venta.productosReemplazoResumen || obsMeta.productosReemplazoResumen).map((r, idx) => (
                        <li key={idx}>
                          • <strong>{r.cantidad}x</strong> {r.nombre}
                          {Array.isArray(r.adiciones) && r.adiciones.length > 0 && (
                            <span className="text-emerald-700 dark:text-emerald-300">
                              {" "}(+ {r.adiciones.map((a) => a.nombre).join(", ")})
                            </span>
                          )}
                          {Array.isArray(r.ingredientesRemovidos) && r.ingredientesRemovidos.length > 0 && (
                            <span className="text-rose-600 dark:text-rose-400">
                              {" "}(Sin {r.ingredientesRemovidos.join(", ")})
                            </span>
                          )}
                          {r.notas && <span className="text-sky-700 dark:text-sky-300"> · {r.notas}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
            {(venta.ajusteValorDevolucion || obsMeta.ajusteValorDevolucion)?.resumen && (
              <p className="text-[11px] font-semibold text-sky-900 dark:text-sky-200 bg-white/70 dark:bg-gray-900/60 px-3 py-1.5 rounded-xl border border-sky-100 dark:border-sky-900/40">
                Ajuste de valor: {(venta.ajusteValorDevolucion || obsMeta.ajusteValorDevolucion).resumen}
              </p>
            )}
          </div>
        )}

        {/* Banner de Trazabilidad en Venta Original cuando tiene devoluciones/cambios vinculados (sin alterar el registro original) */}
        {!esDevolucion && Array.isArray(venta.devolucionesAsociadas) && venta.devolucionesAsociadas.length > 0 && (
          <div className="mb-4 p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-amber-950 dark:text-amber-100">
                <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Devoluciones / Cambios Vinculados ({venta.devolucionesAsociadas.length})
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-700">
                Registro de venta original preservado sin alteraciones
              </span>
            </div>
            <div className="space-y-2">
              {venta.devolucionesAsociadas.map((dev) => (
                <div
                  key={dev.idDevolucion || dev.codigoDevolucion}
                  className="p-2.5 rounded-xl bg-white/90 dark:bg-gray-900/70 border border-amber-200/70 dark:border-amber-900/50 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-gray-900 dark:text-white">
                      {dev.codigoDevolucion} · {dev.tipoResolucion}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200">
                        {dev.estado}
                      </span>
                      {dev.codigoVentaReemplazo && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200">
                          Orden cambio: {dev.codigoVentaReemplazo}
                        </span>
                      )}
                    </div>
                  </div>
                  {Array.isArray(dev.productosDevueltos) && dev.productosDevueltos.length > 0 && (
                    <div className="text-[11px] text-gray-700 dark:text-gray-300">
                      <strong>Devuelto:</strong>{" "}
                      {dev.productosDevueltos.map((p) => `${p.cantidad}x ${p.nombre || p.productoPedido}`).join(", ")}
                    </div>
                  )}
                  {Array.isArray(dev.productosReemplazo) && dev.productosReemplazo.length > 0 && (
                    <div className="text-[11px] text-sky-800 dark:text-sky-300">
                      <strong>Reemplazo:</strong>{" "}
                      {dev.productosReemplazo.map((r) => `${r.cantidad}x ${r.nombre}`).join(", ")}
                    </div>
                  )}
                  {dev.ajusteValor?.resumen && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                      {dev.ajusteValor.resumen}
                    </div>
                  )}
                  {Number(dev.valorDevuelto || 0) > 0 && (
                    <div className="text-[11px] text-gray-600 dark:text-gray-300">
                      <strong>Monto reembolso:</strong> ${Number(dev.valorDevuelto).toLocaleString("es-CO")} COP
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* COLUMNA IZQUIERDA (5 cols): Resumen Financiero + Ficha Operativa + Tiempo + Checklist */}
          <div className="lg:col-span-5 space-y-4">
            {/* 1. Resumen Financiero (siempre visible sin hacer scroll eterno) */}
            <div className="bg-[#f8fafc] dark:bg-gray-800/70 border border-gray-200/90 dark:border-gray-700 rounded-2xl p-4 space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between pb-1.5 border-b border-gray-200/70 dark:border-gray-700/70">
                <span className="text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Resumen Financiero
                </span>
                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                  {productos.length} {productos.length === 1 ? "producto" : "productos"} · {totalUnidades} und.
                </span>
              </div>

              <div className="flex items-center justify-between text-gray-600 dark:text-gray-400 pt-0.5">
                <span>Subtotal</span>
                <span className="font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                  ${subtotal.toLocaleString("es-CO")}
                </span>
              </div>

              {descuentoMonto > 0 && (
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Descuento (-{descuentoPorcentaje}%)</span>
                  <span className="tabular-nums">-${descuentoMonto.toLocaleString("es-CO")}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
                <span>IVA (19% incluido)</span>
                <span className="font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                  ${iva.toLocaleString("es-CO")}
                </span>
              </div>

              <div className="pt-2.5 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <span className="text-sm sm:text-base font-black text-gray-900 dark:text-gray-100">
                  Total Pagado
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#d2414c] dark:text-rose-400 tabular-nums">
                  ${total.toLocaleString("es-CO")}
                </span>
              </div>

              {String(tipoEntrega || "").toLowerCase().includes("domicilio") && (
                <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 rounded-xl px-3 py-1.5">
                  Domicilio: el costo de envío se cancela aparte al domiciliario al entregar el pedido.
                </div>
              )}

              {facturasAdicionales.length > 0 && (
                <div className="pt-3 mt-1 border-t border-emerald-200/80 dark:border-emerald-800/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      Facturas adicionales independientes ({facturasAdicionales.length})
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
                    Cada adición fue pagada y facturada por separado sin alterar el total de esta factura original.
                  </p>
                  <div className="space-y-2">
                    {facturasAdicionales.map((fa, fIdx) => (
                      <div
                        key={fa.idVenta || fa.codigoPedido || fIdx}
                        className="p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-emerald-200/80 dark:border-emerald-800/50 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-extrabold text-gray-900 dark:text-gray-100">
                              {fa.codigoPedido || `VEN-${String(fa.idVenta || "").padStart(4, "0")}`}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                              {fa.metodoPago || "Pagado"}
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-[#d2414c] dark:text-rose-400 tabular-nums mt-0.5">
                            ${Number(fa.total || 0).toLocaleString("es-CO")} COP
                            {Array.isArray(fa.productos) && fa.productos.length > 0 && (
                              <span className="font-normal text-gray-500 dark:text-gray-400">
                                {" "}· {fa.productos.reduce((s, p) => s + Number(p.cantidad || 1), 0)} und.
                              </span>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePrintComprobante(fa)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer"
                          title="Imprimir factura independiente de esta adición"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Factura</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Ficha de Información Operativa Unificada */}
            <div className="bg-[#faf8f8] dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-700/75 rounded-2xl p-4 space-y-3">
              {/* Responsable */}
              <div className="flex items-center gap-3 pb-3 border-b border-gray-200/70 dark:border-gray-700/70">
                <div className="w-9 h-9 rounded-xl bg-[#fff7f7] dark:bg-rose-950/50 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2 flex-wrap">
                    <span className="truncate">Responsable: {venta.responsable?.nombre || "Vendedor / POS"}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                      {venta.responsable?.rol || "Vendedor"}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">
                      {venta.responsable?.tieneCuenta
                        ? "Cuenta de usuario registrada y activa"
                        : "Venta generada vía catálogo en línea"}
                    </span>
                  </p>
                </div>
              </div>

              {/* Grid 2x2 compacto: Fecha, Horario, Método de pago, Entrega */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-white dark:bg-gray-900/70 border border-gray-200/70 dark:border-gray-700/70 rounded-xl p-2.5">
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>Fecha</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 mt-0.5 tabular-nums">
                    {fecha}
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-900/70 border border-gray-200/70 dark:border-gray-700/70 rounded-xl p-2.5">
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Horario</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 mt-0.5 tabular-nums">
                    {horario}
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-900/70 border border-gray-200/70 dark:border-gray-700/70 rounded-xl p-2.5">
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1">
                    <CreditCard className="w-3 h-3" />
                    <span>Método de pago</span>
                  </div>
                  <div className="text-xs font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 mt-0.5">
                    {metodoPago.toLowerCase().includes("wompi") ||
                    metodoPago.toLowerCase().includes("pasarela") ||
                    metodoPago.toLowerCase().includes("pse") ? (
                      <>
                        <FoodIcon name="card" size={14} className="text-gray-500 dark:text-gray-400 shrink-0" />
                        <span className="truncate">Wompi (Online)</span>
                      </>
                    ) : metodoPago.toLowerCase().includes("tarjeta") ? (
                      <>
                        <FoodIcon name="card" size={14} className="text-gray-500 dark:text-gray-400 shrink-0" />
                        <span className="truncate">Tarjeta</span>
                      </>
                    ) : metodoPago.toLowerCase().includes("trans") ||
                      metodoPago.toLowerCase().includes("nequi") ||
                      metodoPago.toLowerCase().includes("davi") ? (
                      <>
                        <FoodIcon name="mobile" size={14} className="text-gray-500 dark:text-gray-400 shrink-0" />
                        <span className="truncate">Transferencia</span>
                      </>
                    ) : (
                      <>
                        <FoodIcon name="cash" size={14} className="text-gray-500 dark:text-gray-400 shrink-0" />
                        <span className="truncate">Efectivo (POS)</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-900/70 border border-gray-200/70 dark:border-gray-700/70 rounded-xl p-2.5">
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1">
                    <Store className="w-3 h-3" />
                    <span>Entrega</span>
                  </div>
                  <div className="text-xs font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 mt-0.5">
                    <FoodIcon name={entregaInfo.slug} size={14} className="text-gray-500 dark:text-gray-400 shrink-0" />
                    <span className="truncate">{entregaInfo.label}</span>
                  </div>
                </div>
              </div>

              {/* Dirección de Entrega */}
              {direccionEntrega && (
                <div className="bg-white dark:bg-gray-900/70 border border-gray-200/70 dark:border-gray-700/70 rounded-xl p-2.5 space-y-0.5">
                  <div className="text-[10px] text-gray-400 font-bold uppercase tracking-wider flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#d2414c]" />
                    <span>Dirección / Punto de Entrega</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 break-words">
                    {direccionEntrega}
                  </div>
                </div>
              )}

              {/* Detalles adicionales de Pago si existen */}
              {(obsMeta.efectivoConCuanto ||
                obsMeta.transferenciaReferencia ||
                obsMeta.transferBanco ||
                obsMeta.tarjetaNumero) && (
                <div className="bg-white dark:bg-gray-900/70 border border-gray-200/70 dark:border-gray-700/70 rounded-xl p-2.5 text-xs space-y-1 text-gray-700 dark:text-gray-200">
                  <div className="font-bold flex items-center gap-1.5 text-gray-900 dark:text-white text-[11px]">
                    <Sparkles className="w-3.5 h-3.5 text-[#d2414c]" />
                    <span>Detalles de Transacción</span>
                  </div>
                  {obsMeta.efectivoConCuanto && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Pagó con efectivo:</span>
                      <span className="font-black tabular-nums">
                        ${Number(obsMeta.efectivoConCuanto).toLocaleString("es-CO")}
                      </span>
                    </div>
                  )}
                  {obsMeta.transferBanco && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Banco / Billetera:</span>
                      <span className="font-bold">{obsMeta.transferBanco}</span>
                    </div>
                  )}
                  {obsMeta.transferenciaReferencia && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Referencia:</span>
                      <span className="font-mono font-bold">{obsMeta.transferenciaReferencia}</span>
                    </div>
                  )}
                  {obsMeta.tarjetaNumero && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Tarjeta:</span>
                      <span className="font-mono font-bold">{obsMeta.tarjetaNumero}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Tiempo Estimado de Entrega / Despacho (Compacto en historial; interactivo en ventas activas) */}
            {isTerminalSale || !canEdit ? (
              <div className="bg-[#faf8f8] dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-700/75 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Timer className="w-4 h-4 text-[#d2414c] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-900 dark:text-gray-100">
                      Tiempo de Entrega ({modoTiempo === "AUTO" ? "Automático" : "Manual"})
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                      Ficha técnica: {hybridInfo.prepFormatted} · Cocina: {hybridInfo.estadoCocina}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/60 inline-flex items-center gap-1 shrink-0">
                  <Clock className="w-3 h-3" />
                  <span>{modoTiempo === "AUTO" ? hybridInfo.estimate : tiempoEstimado || hybridInfo.estimate}</span>
                </span>
              </div>
            ) : (
              <div className="bg-[#faf8f8] dark:bg-gray-800/50 border border-gray-200/85 dark:border-gray-700/75 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 flex-wrap">
                      <Timer className="w-4 h-4 text-[#d2414c] dark:text-rose-300 shrink-0" />
                      <span>Tiempo Estimado</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                        {modoTiempo === "AUTO" ? "Automático" : "Manual"}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
                      {hybridInfo.detalleCalculo}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-colors shrink-0 inline-flex items-center gap-1 ${
                      !tiempoValidation.isValid && modoTiempo !== "AUTO"
                        ? "bg-[#d2414c] text-white border-[#d2414c]"
                        : "bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border-[#fbdce0] dark:border-rose-800/60"
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>{modoTiempo === "AUTO" ? hybridInfo.estimate : tiempoEstimado || hybridInfo.estimate}</span>
                  </span>
                </div>

                {/* Switch Compacto: Automático vs Manual */}
                <div className="bg-white dark:bg-gray-900 p-1 rounded-xl border border-gray-200/80 dark:border-gray-700 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    disabled={isUpdatingTiempo}
                    onClick={() => {
                      setTiempoValidationTouched(false);
                      setModoTiempo("AUTO");
                      setTiempoEstimado(hybridInfo.estimate);
                      handleSaveTiempo(hybridInfo.estimate, "AUTO");
                    }}
                    className={`py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      modoTiempo === "AUTO"
                        ? "bg-[#d2414c] text-white shadow-2xs"
                        : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                    }`}
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span className="truncate">Auto ({hybridInfo.estimate})</span>
                  </button>
                  <button
                    type="button"
                    disabled={isUpdatingTiempo}
                    onClick={() => {
                      setModoTiempo("MANUAL");
                      const cleanCurrent =
                        tiempoEstimado && !/^(auto|automatico|automático)$/i.test(String(tiempoEstimado).trim())
                          ? tiempoEstimado
                          : hybridInfo.savedManualValue || hybridInfo.estimate;
                      setTiempoEstimado(cleanCurrent);
                    }}
                    className={`py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      modoTiempo === "MANUAL"
                        ? "bg-[#d2414c] text-white shadow-2xs"
                        : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                    }`}
                  >
                    <Clock className="w-3 h-3 shrink-0" />
                    <span className="truncate">Manual</span>
                  </button>
                </div>

                {modoTiempo === "AUTO" ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-medium">
                    <span className="px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700">
                      Ficha: {hybridInfo.prepFormatted}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700">
                      {hybridInfo.esDomicilio ? "Domicilio (+15-25 min)" : hybridInfo.prepMin <= 2 ? "Rápido (+1-4 min)" : "En Mesa (+3-8 min)"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700">
                      Cocina: {hybridInfo.estadoCocina}
                    </span>
                    {isUpdatingTiempo && (
                      <span className="text-[10px] font-semibold text-[#bf3742] dark:text-rose-300 animate-pulse">
                        Sincronizando...
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 animate-in fade-in duration-150">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={handleToggleAprox}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer border ${
                          tiempoValidation.tags.includes("Aproximado")
                            ? "bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border-[#e5636b]"
                            : "bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-[#e5636b]"
                        }`}
                      >
                        + Aprox.
                      </button>
                      {["15-20 min", "25-35 min", "45 min", "1 hora", "Listo para entrega"].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setTiempoValidationTouched(true);
                            setTiempoEstimado(preset);
                            handleSaveTiempo(preset, "MANUAL");
                          }}
                          disabled={isUpdatingTiempo}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer border ${
                            tiempoEstimado === preset
                              ? "bg-[#d2414c] text-white border-[#d2414c]"
                              : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-[#e5636b]"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={tiempoEstimado}
                        onChange={(e) => {
                          setTiempoValidationTouched(true);
                          setModoTiempo("MANUAL");
                          setTiempoEstimado(e.target.value);
                        }}
                        onBlur={() => setTiempoValidationTouched(true)}
                        placeholder="Ej: Aprox. 35 min, 1 hora..."
                        className={`flex-1 px-3 py-1.5 text-xs border rounded-xl focus:outline-none transition-colors ${
                          !tiempoValidation.isValid
                            ? "border-red-500 bg-red-50/40 text-red-900 dark:bg-red-950/20 dark:text-red-100"
                            : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 focus:border-[#d2414c]"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveTiempo(tiempoEstimado, "MANUAL")}
                        disabled={isUpdatingTiempo || !tiempoValidation.isValid}
                        className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition cursor-pointer flex items-center gap-1 shrink-0 ${
                          !tiempoValidation.isValid || isUpdatingTiempo
                            ? "bg-gray-200 dark:bg-gray-700 text-gray-400 cursor-not-allowed"
                            : "bg-[#d2414c] hover:bg-[#bf3742] text-white"
                        }`}
                      >
                        {isUpdatingTiempo ? (
                          <span>...</span>
                        ) : tiempoActualizadoMsg ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Guardado</span>
                          </>
                        ) : (
                          <span>Guardar</span>
                        )}
                      </button>
                    </div>

                    {!tiempoValidation.isValid && (
                      <div className="flex items-start gap-1.5 text-[11px] text-[#bf3742] dark:text-rose-200 bg-[#fff7f7] dark:bg-rose-950/40 px-2.5 py-1.5 rounded-xl border border-[#fbdce0] dark:border-rose-800/60">
                        <AlertCircle className="w-3.5 h-3.5 text-[#d2414c] shrink-0 mt-0.5" />
                        <span>{tiempoValidation.error}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4. Checklist de Verificación de Cocina (si existe) */}
            {(() => {
              const chkList = Array.isArray(venta.checklistPreparacion)
                ? venta.checklistPreparacion
                : Array.isArray(obsMeta.checklistPreparacion)
                ? obsMeta.checklistPreparacion
                : null;
              if (!chkList || chkList.length === 0) return null;
              const isFull =
                venta.pedidoCompleto !== undefined
                  ? Boolean(venta.pedidoCompleto)
                  : obsMeta.pedidoCompleto !== undefined
                  ? Boolean(obsMeta.pedidoCompleto)
                  : chkList.every((c) => Boolean(c.completado));
              const obsCocina = venta.observacionCocina || obsMeta.observacionCocina || "";

              return (
                <div
                  className={`rounded-2xl border p-3.5 space-y-2 ${
                    isFull
                      ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                      : "bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-black uppercase tracking-wider text-gray-900 dark:text-gray-100">
                      Checklist de Cocina
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isFull
                          ? "bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200"
                          : "bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200"
                      }`}
                    >
                      {isFull ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                      <span>{isFull ? "Pedido Completo" : "Pedido Incompleto"}</span>
                    </span>
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto custom-modal-scrollbar pr-0.5">
                    {chkList.map((chk, cIdx) => {
                      const ok =
                        Boolean(chk.completado) &&
                        Number(chk.cantidadPreparada ?? chk.cantidad) >= Number(chk.cantidad || 1);
                      return (
                        <div
                          key={cIdx}
                          className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-gray-900/70 px-2.5 py-1.5 rounded-xl border border-gray-200/70 dark:border-gray-700/70"
                        >
                          <span className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 min-w-0">
                            {ok ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            )}
                            <span className="truncate">
                              {chk.cantidad}x {chk.nombre}
                              {!ok && Number(chk.cantidadPreparada) > 0
                                ? ` (${chk.cantidadPreparada}/${chk.cantidad})`
                                : ""}
                            </span>
                          </span>
                          {!ok && chk.motivo && (
                            <span className="text-[10.5px] text-rose-600 dark:text-rose-400 italic font-semibold shrink-0">
                              {chk.motivo}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {obsCocina && (
                    <p className="text-[11px] text-gray-600 dark:text-gray-300 italic">
                      Nota cocina: &ldquo;{obsCocina}&rdquo;
                    </p>
                  )}
                </div>
              );
            })()}
          </div>

          {/* COLUMNA DERECHA (7 cols): Productos de la Venta — SIEMPRE EN PRIMER PLANO */}
          <div className="lg:col-span-7 flex flex-col bg-[#faf8f8]/70 dark:bg-gray-800/30 border border-gray-200/80 dark:border-gray-800 rounded-2xl p-4 space-y-3 min-h-0">
            {/* Encabezado de Productos + Buscador rápido */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-200/70 dark:border-gray-700/70">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-xs font-black text-gray-800 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-[#d2414c]" />
                  <span>Productos de la Venta</span>
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#feeff0] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-900/50">
                  {productos.length} {productos.length === 1 ? "ítem" : "ítems"} · {totalUnidades} und.
                </span>
              </div>

              {productos.length > 4 && (
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="Buscar producto, adición o nota..."
                    aria-label="Filtrar productos de esta venta"
                    className="w-full sm:w-56 pl-8 pr-7 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/20"
                  />
                  {prodSearch && (
                    <button
                      type="button"
                      onClick={() => setProdSearch("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#d2414c] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Lista de productos con scroll contenido y tarjetas limpias */}
            {(() => {
              const norm = (s) =>
                String(s || "")
                  .toLowerCase()
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g, "");
              const q = norm(prodSearch.trim());
              const visibleProductos = q
                ? productos.filter((p) => {
                    const nombre = norm(p.nombre || p.nombreProducto);
                    const obs = norm(p.observaciones || p.observacion || p.especificaciones || p.nota);
                    const adcs = Array.isArray(p.adiciones)
                      ? p.adiciones.map((a) => norm(typeof a === "object" ? a.nombre : a)).join(" ")
                      : "";
                    return nombre.includes(q) || obs.includes(q) || adcs.includes(q);
                  })
                : productos;

              return (
                <div
                  className={`space-y-2.5 ${
                    asPageView
                      ? "max-h-[620px] overflow-y-auto custom-modal-scrollbar pr-1.5"
                      : "max-h-[420px] overflow-y-auto custom-modal-scrollbar pr-1.5"
                  }`}
                >
                  {productos.length === 0 ? (
                    <div className="py-10 text-center text-xs text-gray-400 italic">
                      No hay productos registrados en esta venta.
                    </div>
                  ) : visibleProductos.length === 0 ? (
                    <div className="py-8 text-center text-xs text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/70 dark:border-gray-700/70 space-y-1.5">
                      <p>No se encontraron productos que coincidan con &ldquo;{prodSearch}&rdquo;.</p>
                      <button
                        type="button"
                        onClick={() => setProdSearch("")}
                        className="text-xs font-bold text-[#d2414c] hover:underline cursor-pointer"
                      >
                        Mostrar todos ({productos.length})
                      </button>
                    </div>
                  ) : (
                    visibleProductos.map((p, idx) => {
                      const itemAdiciones = Array.isArray(p.adiciones) ? p.adiciones : [];
                      const itemObs = p.observaciones || p.observacion || p.especificaciones || p.nota || "";
                      const lineTotal = Number(
                        p.total || Number(p.precioUnitario || 0) * Number(p.cantidad || 1)
                      );

                      return (
                        <div
                          key={idx}
                          className="bg-white dark:bg-gray-900 border border-gray-200/85 dark:border-gray-700/80 rounded-2xl p-3.5 space-y-2 shadow-2xs hover:border-[#fbdce0] dark:hover:border-rose-900/60 transition-colors"
                        >
                          {/* Header del producto */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <span className="px-2 py-0.5 rounded-lg bg-[#feeff0] dark:bg-rose-950/60 text-[#d2414c] dark:text-rose-300 font-black text-xs shrink-0 tabular-nums mt-0.5">
                                {p.cantidad || 1}x
                              </span>
                              <div className="min-w-0">
                                <p className="font-bold text-sm text-gray-900 dark:text-gray-100 leading-snug break-words">
                                  {p.nombre || p.nombreProducto || "Producto"}
                                </p>
                                <p className="text-[11px] text-gray-400 dark:text-gray-500 font-medium mt-0.5 tabular-nums">
                                  Precio unitario: ${Number(p.precioUnitario || 0).toLocaleString("es-CO")} c/u
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 text-sm font-black text-gray-900 dark:text-gray-100 tabular-nums">
                              ${lineTotal.toLocaleString("es-CO")}
                            </span>
                          </div>

                          {/* Adiciones con cantidad y precio */}
                          {itemAdiciones.length > 0 && (
                            <div className="space-y-1 pt-1.5 border-t border-gray-100 dark:border-gray-800">
                              <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
                                Adiciones ({itemAdiciones.length}):
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {itemAdiciones.map((adc, aIdx) => {
                                  const adcName = typeof adc === "object" ? adc.nombre : String(adc);
                                  const adcPrice =
                                    typeof adc === "object" && Number(adc.precio) > 0
                                      ? Number(adc.precio) * Number(adc.cantidad || 1)
                                      : 0;
                                  const adcQty =
                                    typeof adc === "object" && Number(adc.cantidad) > 1 ? `x${adc.cantidad} ` : "";

                                  return (
                                    <span
                                      key={aIdx}
                                      className="px-2.5 py-1 bg-[#fff7f7] dark:bg-rose-950/40 border border-[#fbdce0] dark:border-rose-900/50 text-[#bf3742] dark:text-rose-200 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                                    >
                                      <span>+ {adcQty}{adcName}</span>
                                      {adcPrice > 0 && (
                                        <span className="font-extrabold tabular-nums">
                                          (+${adcPrice.toLocaleString("es-CO")})
                                        </span>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Observación / Nota del Producto */}
                          {itemObs && (
                            <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 px-3 py-1.5 rounded-xl font-medium flex items-start gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                              <div>
                                <span className="font-bold">Observación: </span>
                                <span className="italic">{itemObs}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Footer limpio */}
      <div className="px-5 py-3.5 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shrink-0 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
          {codigo} · {productos.length} {productos.length === 1 ? "ítem" : "ítems"} ({totalUnidades} und.) ·{" "}
          <strong className="text-gray-900 dark:text-gray-100 tabular-nums">
            ${total.toLocaleString("es-CO")} COP
          </strong>
        </span>

        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs sm:text-sm transition cursor-pointer"
        >
          {asPageView ? "Volver a Gestión de Ventas" : "Cerrar"}
        </button>
      </div>
    </ModalOrPageView>
  );
}

export default VentaDetalleModal;

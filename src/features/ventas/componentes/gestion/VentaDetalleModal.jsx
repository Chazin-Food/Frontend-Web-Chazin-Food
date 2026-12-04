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
  Search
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
  const [metodoPagoAdic, setMetodoPagoAdic] = useState("Efectivo");
  const [registrandoPagoAdic, setRegistrandoPagoAdic] = useState(false);
  const [prodSearch, setProdSearch] = useState("");

  const editablePreCocina = useMemo(() => isPedidoEditablePreCocina(venta), [venta]);

  const handleRegistrarPagoAdicional = async () => {
    const ventaId = venta?.id || venta?.idVenta;
    if (!ventaId) return;
    setRegistrandoPagoAdic(true);
    try {
      const res = await ventasService.registrarPagoAdicional(ventaId, { metodoPago: metodoPagoAdic });
      const updated = res?.venta || res;
      if (updated && onVentaUpdated) onVentaUpdated(updated);
    } catch (e) {
      console.error("Error registrando pago adicional:", e);
    } finally {
      setRegistrandoPagoAdic(false);
    }
  };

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

  const handlePrintComprobante = () => {
    const printWin = window.open("", "_blank", "width=420,height=650");
    if (!printWin) return;

    const productosHtml = productos.map((p) => {
      const pNombre = p.nombre || p.observaciones || "Platillo";
      const pCant = Number(p.cantidad) || 1;
      const pPrecioUnit = Number(p.precioUnitario || p.precio || 0);
      const pTotal = pPrecioUnit * pCant;
      const itemAdiciones = Array.isArray(p.adiciones) ? p.adiciones : [];
      const adicionesHtml = itemAdiciones.map(adc => {
        const aName = typeof adc === "object" ? adc.nombre : String(adc);
        const aPrice = typeof adc === "object" && Number(adc.precio) > 0 ? ` (+${Number(adc.precio).toLocaleString("es-CO")})` : "";
        return `<div style="font-size: 10px; color: #444; padding-left: 8px;">+ ${escapeHtml(aName)}${escapeHtml(aPrice)}</div>`;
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
          <title>Comprobante ${escapeHtml(codigo)} - Chazin Food</title>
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
            <div class="bold" style="font-size: 12px;">FACTURA / COMPROBANTE POS</div>
            <div class="bold" style="font-size: 13px;">${escapeHtml(codigo)}</div>
            <div style="font-size: 10px;">${escapeHtml(fecha)} - ${escapeHtml(horario)}</div>
          </div>

          <div class="divider"></div>
          <div class="row"><span>Cliente:</span><span class="bold">${escapeHtml(cliente)}</span></div>
          <div class="row"><span>Tipo:</span><span>${escapeHtml(tipoEntrega)}</span></div>
          <div class="row"><span>Pago:</span><span>${escapeHtml(metodoPago)}</span></div>
          <div class="row"><span>Origen:</span><span>${escapeHtml(origen)}</span></div>

          <div class="divider"></div>
          <div class="bold" style="font-size: 10px; margin-bottom: 4px;">DESCRIPCIÓN / CANT / TOTAL</div>
          ${productosHtml}

          <div class="divider"></div>
          <div class="row"><span>Subtotal:</span><span>$${escapeHtml(subtotal.toLocaleString("es-CO"))}</span></div>
          ${descuentoMonto > 0 ? `<div class="row"><span>Descuento (${escapeHtml(descuentoPorcentaje)}%):</span><span>-$${escapeHtml(descuentoMonto.toLocaleString("es-CO"))}</span></div>` : ""}
          <div class="row"><span>IVA (19% inc.):</span><span>$${escapeHtml(iva.toLocaleString("es-CO"))}</span></div>
          ${String(tipoEntrega || "").toLowerCase().includes("domicilio") ? `<div class="row"><span>Domicilio:</span><span>Se paga por aparte</span></div>` : ""}
          
          <div class="double-divider"></div>
          <div class="row" style="font-size: 13px;">
            <span class="bold">TOTAL:</span>
            <span class="bold">$${escapeHtml(total.toLocaleString("es-CO"))} COP</span>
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

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Ventas"
      pageMaxWidthClass="max-w-4xl"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
      cardClassName="relative bg-white dark:bg-gray-900 rounded-[28px] max-w-lg w-full overflow-hidden shadow-2xl flex flex-col max-h-[92dvh] border border-gray-100 dark:border-gray-800 animate-in fade-in zoom-in-95 duration-200"
      afterCard={
        agregarProductosOpen ? (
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
        {/* Cabecera Editorial Limpia (Modo Claro y Oscuro) */}
        <div className="bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900 px-5 sm:px-6 py-5 border-b border-gray-100 dark:border-gray-800 relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 flex-wrap pr-10">
            <span className="bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-900/50 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Detalle de la Venta
            </span>
            <span className="bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200/80 dark:border-gray-700 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1.5">
              {esOnline ? <Globe className="w-3 h-3 text-[#d2414c] dark:text-rose-300" /> : <Store className="w-3 h-3 text-[#d2414c] dark:text-rose-300" />}
              <span>{esOnline ? "Online (Web)" : "Punto Físico"}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <div className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">{codigo}</div>
            {esDevolucion && (
              <span className="bg-[#fff7f7] dark:bg-rose-950/50 border border-[#fbdce0] dark:border-rose-800/60 text-[#bf3742] dark:text-rose-200 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Reposición Devolución{(venta.codigoDevolucionAsociada || obsMeta.codigoDevolucionAsociada) ? ` · ${venta.codigoDevolucionAsociada || obsMeta.codigoDevolucionAsociada}` : ""}
              </span>
            )}
          </div>
          <div className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 font-medium flex items-center gap-2 mt-1 flex-wrap">
            <span>{cliente}</span>
            {(!String(cliente).toLowerCase().includes("mostrador") && venta?.idCliente !== 26 && clienteFidelidad?.tieneCuenta && clienteFidelidad?.tipo && ["Regular", "Frecuente", "VIP"].includes(clienteFidelidad.tipo)) && (
              <FidelidadBadge
                tipo={clienteFidelidad.tipo}
                descuento={clienteFidelidad.descuentoPorcentaje || descuentoPorcentaje}
                enGracia={clienteFidelidad.enGracia}
                size="sm"
              />
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 text-gray-900 dark:text-gray-100">
          {/* 2x2 Grid Info Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Responsable de la Venta */}
            <div className="bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/70 rounded-2xl p-3.5 flex items-center justify-between text-xs sm:col-span-2">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#fff7f7] dark:bg-rose-950/50 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2 flex-wrap">
                    <span>Responsable: {venta.responsable?.nombre || "Vendedor / POS"}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                      {venta.responsable?.rol || "Vendedor"}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{venta.responsable?.tieneCuenta ? "Cuenta de usuario registrada y activa" : "Venta generada vía catálogo en línea"}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Fecha */}
            <div className="bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/70 rounded-2xl p-3.5 space-y-0.5">
              <div className="text-[10.5px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-gray-400" />
                <span>Fecha</span>
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-gray-100">{fecha}</div>
            </div>

            {/* Horario */}
            <div className="bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/70 rounded-2xl p-3.5 space-y-0.5">
              <div className="text-[10.5px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                <span>Horario</span>
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-gray-100">{horario}</div>
            </div>

            {/* Método de pago */}
            <div className="bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/70 rounded-2xl p-3.5 space-y-0.5">
              <div className="text-[10.5px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-gray-400" />
                <span>Método de pago</span>
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                {metodoPago.toLowerCase().includes("wompi") || metodoPago.toLowerCase().includes("pasarela") || metodoPago.toLowerCase().includes("pse") ? (
                  <>
                    <FoodIcon name="card" size={15} className="text-gray-500 dark:text-gray-400 shrink-0" />
                    <span>Wompi (Pasarela Online)</span>
                  </>
                ) : metodoPago.toLowerCase().includes("tarjeta") ? (
                  <>
                    <FoodIcon name="card" size={15} className="text-gray-500 dark:text-gray-400 shrink-0" />
                    <span>Tarjeta</span>
                  </>
                ) : metodoPago.toLowerCase().includes("trans") ||
                  metodoPago.toLowerCase().includes("nequi") ||
                  metodoPago.toLowerCase().includes("davi") ? (
                  <>
                    <FoodIcon name="mobile" size={15} className="text-gray-500 dark:text-gray-400 shrink-0" />
                    <span>Transferencia</span>
                  </>
                ) : (
                  <>
                    <FoodIcon name="cash" size={15} className="text-gray-500 dark:text-gray-400 shrink-0" />
                    <span>Efectivo (Punto Físico)</span>
                  </>
                )}
              </div>
            </div>

            {/* Tipo de Entrega */}
            <div className="bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/70 rounded-2xl p-3.5 space-y-0.5">
              <div className="text-[10.5px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-gray-400" />
                <span>Entrega</span>
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                <FoodIcon name={entregaInfo.slug} size={15} className="text-gray-500 dark:text-gray-400 shrink-0" />
                <span>{entregaInfo.label}</span>
              </div>
            </div>

            {/* Control y Seguimiento del Tiempo Estimado (Limpio y Unificado sin arcoíris) */}
            <div className="bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/85 dark:border-gray-700/75 rounded-2xl p-4 sm:col-span-2 space-y-3.5">
              <div className="flex items-start sm:items-center justify-between gap-2 flex-wrap">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2 flex-wrap">
                    <Timer className="w-4 h-4 text-[#d2414c] dark:text-rose-300 shrink-0" />
                    <span>Tiempo Estimado de Entrega / Despacho</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                      {modoTiempo === "AUTO" ? "Automático" : "Manual"}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {hybridInfo.detalleCalculo}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors shrink-0 inline-flex items-center gap-1.5 ${
                    !tiempoValidation.isValid && modoTiempo !== "AUTO"
                      ? "bg-[#d2414c] text-white border-[#d2414c]"
                      : "bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border-[#fbdce0] dark:border-rose-800/60"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{modoTiempo === "AUTO" ? hybridInfo.estimate : tiempoEstimado || hybridInfo.estimate}</span>
                </span>
              </div>

              {/* Switch Principal: Automático vs Manual */}
              <div className="bg-white dark:bg-gray-900 p-1 rounded-xl border border-gray-200/80 dark:border-gray-700 grid grid-cols-1 sm:grid-cols-2 gap-1">
                <button
                  type="button"
                  disabled={isUpdatingTiempo}
                  onClick={() => {
                    setTiempoValidationTouched(false);
                    setModoTiempo("AUTO");
                    setTiempoEstimado(hybridInfo.estimate);
                    handleSaveTiempo(hybridInfo.estimate, "AUTO");
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    modoTiempo === "AUTO"
                      ? "bg-[#d2414c] text-white shadow-2xs"
                      : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Automático ({hybridInfo.estimate})</span>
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
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    modoTiempo === "MANUAL"
                      ? "bg-[#d2414c] text-white shadow-2xs"
                      : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Manual (Control Exacto)</span>
                </button>
              </div>

              {modoTiempo === "AUTO" ? (
                /* Vista de Modo Automático Activo */
                <div className="bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-700 rounded-xl p-3 space-y-2 animate-in fade-in duration-150">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#faf8f8] dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200/80 dark:border-gray-700">
                      Ficha técnica: {hybridInfo.prepFormatted}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#faf8f8] dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200/80 dark:border-gray-700">
                      {hybridInfo.esDomicilio ? "Domicilio (+15-25 min)" : hybridInfo.prepMin <= 2 ? "Servicio rápido (+1-4 min)" : "En Mesa (+3-8 min)"}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#faf8f8] dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200/80 dark:border-gray-700">
                      Estado cocina: {hybridInfo.estadoCocina}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-gray-600 dark:text-gray-300 font-medium">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        Sincronizado automáticamente en <strong className="text-gray-900 dark:text-white">{hybridInfo.estimate}</strong> según ficha técnica y cocina.
                      </span>
                    </div>
                    {isUpdatingTiempo && (
                      <span className="text-[10px] font-semibold text-[#bf3742] dark:text-rose-300 animate-pulse">Sincronizando...</span>
                    )}
                  </div>
                </div>
              ) : (
                /* Vista de Modo Manual (Control Exacto) */
                <div className="space-y-2.5 animate-in fade-in duration-150">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mr-1">
                      Ajuste rápido:
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleAprox}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                        tiempoValidation.tags.includes("Aproximado")
                          ? "bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border-[#e5636b]"
                          : "bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-[#e5636b] hover:text-[#bf3742]"
                      }`}
                      title="Alternar prefijo 'Aprox.'"
                    >
                      + Aprox.
                    </button>
                    {["15-20 min", "25-35 min", "45 min", "1 hora", "1 h 15 min", "Listo para entrega"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setTiempoValidationTouched(true);
                          setTiempoEstimado(preset);
                          handleSaveTiempo(preset, "MANUAL");
                        }}
                        disabled={isUpdatingTiempo}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                          tiempoEstimado === preset
                            ? "bg-[#d2414c] text-white border-[#d2414c] shadow-2xs"
                            : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-[#e5636b] hover:text-[#bf3742]"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {/* Input manual con validación reactiva */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={tiempoEstimado}
                          onChange={(e) => {
                            setTiempoValidationTouched(true);
                            setModoTiempo("MANUAL");
                            setTiempoEstimado(e.target.value);
                          }}
                          onBlur={() => setTiempoValidationTouched(true)}
                          placeholder="Ej: Aprox. 35 min, 1 hora, 1 h 20 min..."
                          className={`w-full px-3 py-2 text-xs border rounded-xl focus:outline-none transition-colors ${
                            !tiempoValidation.isValid
                              ? "border-red-500 bg-red-50/40 text-red-900 dark:bg-red-950/20 dark:text-red-100 focus:ring-2 focus:ring-red-400/40"
                              : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 focus:border-[#d2414c] focus:ring-2 focus:ring-[#e5636b]/25"
                          }`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveTiempo(tiempoEstimado, "MANUAL")}
                        disabled={isUpdatingTiempo || !tiempoValidation.isValid}
                        className={`px-4 py-2 text-xs font-semibold rounded-xl transition cursor-pointer flex items-center gap-1 shrink-0 ${
                          !tiempoValidation.isValid || isUpdatingTiempo
                            ? "bg-gray-200 dark:bg-gray-700 text-gray-400 cursor-not-allowed"
                            : "bg-[#d2414c] hover:bg-[#bf3742] text-white shadow-2xs"
                        }`}
                      >
                        {isUpdatingTiempo ? (
                          <span>Guardando...</span>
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

                    {/* Feedback en vivo limpio */}
                    {tiempoValidation.isValid ? (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-gray-600 dark:text-gray-300 font-medium bg-white dark:bg-gray-900 px-3 py-1.5 rounded-xl border border-gray-200/80 dark:border-gray-700 animate-in fade-in duration-150 flex-wrap">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Formato válido:</span>
                          <div className="flex items-center gap-1 flex-wrap">
                            {tiempoValidation.tags.map((t) => (
                              <span
                                key={t}
                                className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 text-[10px] font-semibold px-1.5 py-0.5 rounded-md"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                        <span className="text-[10.5px] font-medium text-gray-400 dark:text-gray-500">
                          Ajuste manual activo
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-start gap-1.5 text-[11px] text-[#bf3742] dark:text-rose-200 bg-[#fff7f7] dark:bg-rose-950/40 px-3 py-1.5 rounded-xl border border-[#fbdce0] dark:border-rose-800/60 animate-in fade-in duration-150">
                        <AlertCircle className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300 shrink-0 mt-0.5" />
                        <span>{tiempoValidation.error}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Detalles adicionales de Pago si existen */}
            {(obsMeta.efectivoConCuanto ||
              obsMeta.transferenciaReferencia ||
              obsMeta.transferBanco ||
              obsMeta.tarjetaNumero) && (
              <div className="bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/70 rounded-2xl p-3.5 sm:col-span-2 text-xs space-y-1 text-gray-700 dark:text-gray-200">
                <div className="font-bold flex items-center gap-1.5 text-gray-900 dark:text-white">
                  <Sparkles className="w-3.5 h-3.5 text-[#d2414c]" />
                  <span>Detalles de Transacción</span>
                </div>
                {obsMeta.efectivoConCuanto && (
                  <div className="flex justify-between">
                    <span>Pagó con efectivo:</span>
                    <span className="font-black">
                      ${Number(obsMeta.efectivoConCuanto).toLocaleString("es-CO")}
                    </span>
                  </div>
                )}
                {obsMeta.transferBanco && (
                  <div className="flex justify-between">
                    <span>Banco / Billetera:</span>
                    <span className="font-bold">{obsMeta.transferBanco}</span>
                  </div>
                )}
                {obsMeta.transferenciaReferencia && (
                  <div className="flex justify-between">
                    <span>Referencia / Comprobante:</span>
                    <span className="font-mono font-bold">
                      {obsMeta.transferenciaReferencia}
                    </span>
                  </div>
                )}
                {obsMeta.tarjetaNumero && (
                  <div className="flex justify-between">
                    <span>Tarjeta:</span>
                    <span className="font-mono font-bold">{obsMeta.tarjetaNumero}</span>
                  </div>
                )}
              </div>
            )}

            {/* Dirección de Entrega */}
            {direccionEntrega && (
              <div className="bg-[#f8fafc] dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700/60 rounded-2xl p-3 space-y-0.5 sm:col-span-2 shadow-2xs">
                <div className="text-[11px] text-gray-400 font-bold uppercase tracking-wider flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#d2414c]" />
                  <span>Dirección / Punto de Entrega</span>
                </div>
                <div className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                  {direccionEntrega}
                </div>
              </div>
            )}
          </div>

          {/* Green Status Badge */}
          <div className="bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-3 flex items-center justify-between text-emerald-700 dark:text-emerald-300 font-bold text-xs sm:text-sm">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Estado de la Venta</span>
            </div>
            <span className="bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-black px-2.5 py-0.5 rounded-full">
              {venta.estado || "Completada"}
            </span>
          </div>

          {/* Checklist de Verificación de Cocina si fue registrado en Producción */}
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
                  <span className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-gray-100">
                    Checklist de Cocina (Producción)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      isFull
                        ? "bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200"
                        : "bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200"
                    }`}
                  >
                    {isFull ? "✅ Pedido Completo" : "⚠️ Pedido Incompleto"}
                  </span>
                </div>
                <div className="space-y-1">
                  {chkList.map((chk, cIdx) => {
                    const ok = Boolean(chk.completado) && Number(chk.cantidadPreparada ?? chk.cantidad) >= Number(chk.cantidad || 1);
                    return (
                      <div
                        key={cIdx}
                        className="flex items-center justify-between text-xs bg-white dark:bg-gray-900/70 px-3 py-1.5 rounded-xl border border-gray-200/70 dark:border-gray-700/70"
                      >
                        <span className="font-bold text-gray-900 dark:text-gray-100">
                          {chk.cantidad} {chk.nombre} {ok ? "✅" : "❌"}
                          {!ok && Number(chk.cantidadPreparada) > 0 ? ` (${chk.cantidadPreparada}/${chk.cantidad} preparados)` : ""}
                        </span>
                        {!ok && chk.motivo && (
                          <span className="text-[11px] text-red-600 dark:text-red-400 italic font-semibold">
                            {chk.motivo}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                {obsCocina && (
                  <p className="text-[11px] text-gray-600 dark:text-gray-300 italic">
                    Nota cocina: "{obsCocina}"
                  </p>
                )}
              </div>
            );
          })()}

          {/* Productos Section Title + Filtro rápido para pedidos grandes */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#d2414c]" />
              <span>Productos de la Venta ({productos.length})</span>
            </h4>
            <div className="flex items-center gap-2 flex-wrap">
              {productos.length > 5 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="Buscar producto o adición..."
                    aria-label="Filtrar productos de esta venta"
                    className="w-44 sm:w-52 pl-8 pr-7 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/20"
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
              {canEdit && editablePreCocina && (
                <button
                  type="button"
                  onClick={() => setAgregarProductosOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/70 text-xs font-bold transition cursor-pointer"
                  title="Este pedido aún no ha pasado a cocina: puedes añadir más productos"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar productos</span>
                </button>
              )}
            </div>
          </div>

          {/* Products List Cards (contenedor con scroll acotado si supera 5 ítems) */}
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
                  productos.length > 5
                    ? "max-h-[380px] overflow-y-auto custom-modal-scrollbar pr-1.5"
                    : ""
                }`}
              >
                {productos.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No hay productos registrados</p>
                ) : visibleProductos.length === 0 ? (
                  <div className="py-6 text-center text-xs text-gray-500 dark:text-gray-400 bg-gray-50/70 dark:bg-gray-800/40 rounded-2xl border border-gray-200/70 dark:border-gray-700/70 space-y-1.5">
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

                    return (
                      <div
                        key={idx}
                        className="bg-[#fbfcfd] dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700/80 rounded-2xl p-3.5 space-y-2 shadow-2xs"
                      >
                        {/* Header del producto */}
                        <div className="flex items-center justify-between font-bold text-sm text-gray-900 dark:text-gray-100">
                          <span className="truncate">
                            <span className="text-[#d2414c] font-black mr-1">{p.cantidad || 1}x</span>
                            {p.nombre || p.nombreProducto || "Producto"}
                          </span>
                          <span className="shrink-0 font-black text-gray-900 dark:text-gray-100">
                            ${Number(
                              p.total || (Number(p.precioUnitario || 0) * Number(p.cantidad || 1))
                            ).toLocaleString("es-CO")}
                          </span>
                        </div>

                        <div className="text-xs text-gray-400 font-medium">
                          Precio base: ${Number(p.precioUnitario || 0).toLocaleString("es-CO")} c/u
                        </div>

                        {/* Adiciones con cantidad y precio */}
                        {itemAdiciones.length > 0 && (
                          <div className="space-y-1 pt-1 border-t border-gray-100 dark:border-gray-700/60">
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
                                const adcQty = typeof adc === "object" && Number(adc.cantidad) > 1 ? `x${adc.cantidad} ` : "";

                                return (
                                  <span
                                    key={aIdx}
                                    className="px-2.5 py-1 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-[#d2414c] dark:text-red-300 text-xs font-bold rounded-lg flex items-center gap-1 shadow-2xs"
                                  >
                                    <span>+ {adcQty}{adcName}</span>
                                    {adcPrice > 0 && (
                                      <span className="font-extrabold opacity-95">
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
                          <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 px-3 py-1.5 rounded-xl font-medium flex items-start gap-1.5 mt-1.5">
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

          {/* Financial Summary Box */}
          <div className="bg-[#f8fafc] dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 space-y-2 text-xs sm:text-sm">
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
              <span>Subtotal</span>
              <span className="font-bold text-gray-900 dark:text-gray-100">
                ${subtotal.toLocaleString("es-CO")}
              </span>
            </div>

            {descuentoMonto > 0 && (
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                <span>Descuento (-{descuentoPorcentaje}%)</span>
                <span>-${descuentoMonto.toLocaleString("es-CO")}</span>
              </div>
            )}

            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
              <span>IVA (19% incluido)</span>
              <span className="font-bold text-gray-900 dark:text-gray-100">
                ${iva.toLocaleString("es-CO")}
              </span>
            </div>

            <div className="pt-2.5 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <span className="text-base font-black text-gray-900 dark:text-gray-100">
                Total
              </span>
              <span className="text-2xl font-black text-[#d2414c] dark:text-red-400">
                ${total.toLocaleString("es-CO")}
              </span>
            </div>

            {String(tipoEntrega || "").toLowerCase().includes("domicilio") && (
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 rounded-xl px-3 py-1.5">
                Domicilio: El costo de envío se paga por aparte al domiciliario al entregar el pedido.
              </div>
            )}

            {Number(venta.saldoPendienteAdicional || obsMeta.saldoPendienteAdicional || 0) > 0 && (
              <div className="pt-2.5 border-t border-amber-200/80 dark:border-amber-800/60 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-300">
                  <span>Saldo adicional por productos agregados</span>
                  <span>
                    +${Number(venta.saldoPendienteAdicional || obsMeta.saldoPendienteAdicional || 0).toLocaleString("es-CO")} COP
                  </span>
                </div>
                {canEdit && String(venta.estadoEntrega || "").toUpperCase() !== "CANCELADO" && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <select
                      value={metodoPagoAdic}
                      onChange={(e) => setMetodoPagoAdic(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-amber-300 dark:border-amber-700 text-xs font-semibold text-gray-800 dark:text-gray-100 cursor-pointer outline-none"
                    >
                      <option value="Efectivo">Efectivo</option>
                      <option value="Transferencia">Transferencia</option>
                      <option value="Tarjeta">Tarjeta</option>
                      <option value="Nequi">Nequi / Daviplata</option>
                    </select>
                    <button
                      type="button"
                      disabled={registrandoPagoAdic}
                      onClick={handleRegistrarPagoAdicional}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer shadow-2xs"
                    >
                      {registrandoPagoAdic ? "Registrando..." : "Registrar pago adicional"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 sm:p-4 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintComprobante}
              className="px-4 py-2.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] active:scale-95 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 shadow-xs transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Comprobante</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs sm:text-sm transition cursor-pointer"
          >
            {asPageView ? "Volver a Ventas" : "Cerrar"}
          </button>
        </div>
    </ModalOrPageView>
  );
}

export default VentaDetalleModal;

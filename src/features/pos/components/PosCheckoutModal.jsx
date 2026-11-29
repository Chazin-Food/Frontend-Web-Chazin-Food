import React, { useState, useEffect, useMemo } from "react";
import { matchesSmartSearch } from "@/shared/utils/searchUtils";
import {
  X,
  Store,
  Package,
  Banknote,
  CheckCircle2,
  ShoppingBag,
  Info,
  User,
  Search,
  Sparkles,
  UserCheck,
  Check,
  Flame,
  Phone,
  Mail,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  Lock,
  FileText,
  Split,
  Ban,
  ArrowLeft,
  Pencil
} from "lucide-react";
import { clientesService } from "@/features/ventas/servicios/clientesService";
import { FidelidadBadge } from "@/shared/components/ui/FidelidadBadge";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { useNotifications } from "@/shared/hooks/useNotifications";
import NumberInput from "@/shared/components/ui/NumberInput";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { resolveAdicionUnitMeta } from "@/shared/utils/adicionUtils";
import {
  analyzeKitchenObservation,
  extractAllDishInsumosForValidation,
  mergeRemovedIngredientNames,
  doesTermMatchInsumo
} from "@/shared/utils/observationInsumoUtils";

export const isClientInactive = (c) => {
  if (!c) return false;
  return Boolean(
    c.estado === "Inactivo" ||
      c.estado === "INACTIVO" ||
      c.estado === 0 ||
      c.estado === false ||
      c.estadoCuenta === "INACTIVO" ||
      c.cuentaActiva === false ||
      c.usuario?.estado === "Inactivo" ||
      c.usuario?.estado === "INACTIVO" ||
      c.usuario?.estado === 0 ||
      c.usuario?.estado === false
  );
};

const formatCOP = (value) => `$${Math.round(Number(value || 0)).toLocaleString("es-CO")}`;

export function PosCheckoutModal({
  isOpen,
  onClose,
  cart = [],
  subtotal = 0,
  descuento = 0,
  total = 0,
  onConfirm,
  loading = false,
  fichasByProduct = {},
  fichasByVariant = {},
  fichasLoaded = true,
  asPage = false,
  onOpenCartDrawer = null
}) {
  const { user } = useAuth();
  const { warning } = useNotifications();
  const safeCart = Array.isArray(cart) ? cart : [];

  const [clientesList, setClientesList] = useState([]);
  const [selectedCliente, setSelectedCliente] = useState(null);
  const [clienteNombre, setClienteNombre] = useState("");
  const [isSearchingClient, setIsSearchingClient] = useState(false);
  const [tieneCuenta, setTieneCuenta] = useState(false);
  const [clientSearchTerm, setClientSearchTerm] = useState("");

  // Modalidad física y observaciones de cocina con validación dinámica de insumos
  const [empaqueParaLlevar, setEmpaqueParaLlevar] = useState(false);
  const [observacionCocina, setObservacionCocina] = useState("");

  // Pago en Efectivo (único método en Punto de Venta Físico)
  const [efectivoPaga, setEfectivoPaga] = useState("");
  const [clienteTouched, setClienteTouched] = useState(false);
  const [pagoTouched, setPagoTouched] = useState(false);

  const responsableNombre = user
    ? `${user.nombre || ""} ${user.apellidos || ""}`.trim() || user.nombre || "Vendedor"
    : "Vendedor Mostrador";
  const responsableRol =
    (typeof user?.rol === "object" ? user?.rol?.nombre : user?.rol) ||
    user?.rolInfo?.nombre ||
    (user?.idRol === 1 ? "Administrador" : "Vendedor");

  // Cargar clientes al abrir el checkout
  useEffect(() => {
    if (!isOpen) return;
    clientesService
      .getClientes()
      .then((res) => {
        if (Array.isArray(res)) {
          const validClients = res.filter(
            (c) =>
              !c.esMostrador &&
              !c.nombre?.toLowerCase().includes("cliente mostrador") &&
              !c.apellidos?.toLowerCase().includes("mostrador")
          );
          setClientesList(validClients);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  // Construir mapa dinámico de todos los insumos reales de los productos en el pedido
  const { orderInsumosByLine, allOrderInsumos } = useMemo(() => {
    const byLine = new Map();
    const all = [];
    safeCart.forEach((item, idx) => {
      const lineKey = item.uiLineId || item.cartItemId || `${item.productoId || idx}-${idx}`;
      const prodId = item.productoId || item.idProducto || item.id;
      const varId = !item.esVarianteBase ? (item.varianteId || item.idVariante) : null;
      const prodFicha = (prodId && fichasByProduct?.[prodId]) || item.fichaTecnica || null;
      const varFicha = varId ? fichasByVariant?.[varId] || null : null;
      const activeVarOpt = varFicha
        ? { fichaTecnica: varFicha, insumosModificados: item.varianteCambios || [] }
        : Array.isArray(item.varianteCambios) && item.varianteCambios.length > 0
          ? { insumosModificados: item.varianteCambios }
          : null;

      const dishInsumos = extractAllDishInsumosForValidation(
        item,
        prodFicha,
        activeVarOpt,
        fichasByProduct
      );
      byLine.set(lineKey, dishInsumos);
      all.push(...dishInsumos);
    });
    return { orderInsumosByLine: byLine, allOrderInsumos: all };
  }, [safeCart, fichasByProduct, fichasByVariant]);

  const obsValidation = useMemo(
    () =>
      analyzeKitchenObservation(observacionCocina, allOrderInsumos, {
        scope: "order",
        insumosLoaded: Boolean(fichasLoaded)
      }),
    [observacionCocina, allOrderInsumos, fichasLoaded]
  );

  // Cerrar con Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !loading) onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  // Regla oficial Ficha SENA 3209616: 15% OFF en la compra siguiente tras cada 3 compras
  const beneficioActivo = Boolean(
    selectedCliente &&
      (selectedCliente.fidelidad?.descuentoDisponible ??
        selectedCliente.descuentoDisponible ??
        Number(selectedCliente.descuentoPorcentaje || 0) >= 15)
  );
  const discountPercent = beneficioActivo
    ? Math.min(
        15,
        Math.max(
          0,
          Number(
            selectedCliente?.fidelidad?.descuentoPorcentaje ??
              selectedCliente?.descuentoPorcentaje ??
              15
          )
        )
      )
    : 0;
  const calculatedDescuento =
    discountPercent > 0
      ? Math.round(Number(subtotal || 0) * (discountPercent / 100))
      : Number(descuento || 0);
  const finalTotal = Math.max(0, Number(subtotal || 0) - calculatedDescuento);

  const montoPagaNum = Number(efectivoPaga) || 0;
  const vueltoEfectivo = montoPagaNum >= finalTotal ? montoPagaNum - finalTotal : 0;

  const isEfectivoValid = montoPagaNum >= finalTotal && vueltoEfectivo <= 100000;
  const isClientValid = Boolean(clienteNombre && clienteNombre.trim().length >= 2);
  const isFormValid = isClientValid && isEfectivoValid && obsValidation.isValid;

  const totalUnitsCount = safeCart.reduce((a, b) => a + (Number(b.cantidad) || 1), 0);

  // Botones rápidos de billetes válidos para cobro veloz en mostrador
  const quickCashOptions = (() => {
    const bills = [10000, 20000, 50000, 100000];
    const nextRound10k = Math.ceil(finalTotal / 10000) * 10000;
    const set = new Set([finalTotal]);
    if (nextRound10k > finalTotal && nextRound10k - finalTotal <= 100000) {
      set.add(nextRound10k);
    }
    for (const b of bills) {
      if (b >= finalTotal && b - finalTotal <= 100000) set.add(b);
    }
    return Array.from(set).sort((a, b) => a - b).slice(0, 4);
  })();

  const filteredClientes = clientSearchTerm.trim()
    ? clientesList.filter((c) =>
        matchesSmartSearch(
          [
            c.nombre,
            c.apellidos,
            `${c.nombre || ""} ${c.apellidos || ""}`.trim(),
            c.telefono,
            c.email,
            c.documento,
            c.cedula,
            c.identificacion,
            c.id,
            c.idCliente,
            `#${c.id || c.idCliente}`
          ],
          clientSearchTerm
        )
      )
    : [];

  const handleSelectClient = (c) => {
    if (!c) return;
    if (isClientInactive(c)) {
      warning(
        "Cliente Inactivo",
        `El cliente "${`${c.nombre || ""} ${c.apellidos || ""}`.trim()}" se encuentra inactivo y no tiene permitido realizar compras ni asociarse a pedidos.`
      );
      return;
    }
    setSelectedCliente(c);
    setTieneCuenta(true);
    setClienteNombre(`${c.nombre} ${c.apellidos || ""}`.trim());
    setIsSearchingClient(false);
  };

  const handleClearSelectedClient = () => {
    setSelectedCliente(null);
    setTieneCuenta(false);
    setClienteNombre("");
  };

  const handleConfirm = (e) => {
    e.preventDefault();

    if (!obsValidation.isValid) {
      warning(
        "Observación no válida",
        obsValidation.errorMessage || "Revisa la nota para cocina antes de confirmar la venta."
      );
      document.getElementById("pos-checkout-observaciones")?.focus();
      return;
    }

    if (!clienteNombre.trim()) {
      setClienteTouched(true);
      warning(
        "Nombre de cliente obligatorio",
        "Por favor ingresa el nombre del cliente para registrar la orden."
      );
      return;
    }

    if (selectedCliente && isClientInactive(selectedCliente)) {
      warning(
        "Cliente Inactivo",
        `El cliente asociado "${selectedCliente.nombre || "seleccionado"}" se encuentra inactivo y no tiene permitido realizar compras.`
      );
      return;
    }

    if (!efectivoPaga || Number(efectivoPaga) <= 0) {
      setPagoTouched(true);
      warning(
        "Pago en efectivo obligatorio",
        `Debes ingresar el monto recibido por el cliente (mínimo ${formatCOP(finalTotal)}).`
      );
      return;
    }
    if (Number(efectivoPaga) < finalTotal) {
      setPagoTouched(true);
      warning(
        "Monto insuficiente",
        `El cliente debe pagar mínimo el total de la orden (${formatCOP(finalTotal)}).`
      );
      return;
    }
    const vuelto = Number(efectivoPaga) - finalTotal;
    const MAX_CAMBIO_PERMITIDO = 100000;
    if (vuelto > MAX_CAMBIO_PERMITIDO) {
      setPagoTouched(true);
      warning(
        "Límite de cambio de caja",
        `Por políticas de arqueo y seguridad de caja, el cambio máximo permitido es de ${formatCOP(MAX_CAMBIO_PERMITIDO)}. Solicita un monto más cercano al total.`
      );
      return;
    }

    // Asociar insumos removidos detectados en observaciones globales a cada línea compatible
    const extraRemovedByLine = new Map();
    if (obsValidation.matchedRemovable.length > 0) {
      safeCart.forEach((item, idx) => {
        const lineKey = item.uiLineId || item.cartItemId || `${item.productoId || idx}-${idx}`;
        const lineInsumos = orderInsumosByLine.get(lineKey) || [];
        const matchedNames = obsValidation.matchedRemovable
          .filter((m) =>
            lineInsumos.some(
              (li) =>
                !li.esencial &&
                ((m.idInsumo && li.idInsumo && Number(m.idInsumo) === Number(li.idInsumo)) ||
                  doesTermMatchInsumo(m.nombre, li.nombre))
            )
          )
          .map((m) => m.nombre);
        if (matchedNames.length > 0) {
          extraRemovedByLine.set(lineKey, matchedNames);
        }
      });
    }

    const combinedSpecs = [
      empaqueParaLlevar ? "EMPAQUE ESPECIAL PARA LLEVAR SOLICITADO" : "",
      observacionCocina.trim()
    ]
      .filter(Boolean)
      .join(" | ");

    const payload = {
      idUsuario: user?.idUsuario || user?.id || null,
      idCliente: selectedCliente ? selectedCliente.id || selectedCliente.idCliente : null,
      tipoEntrega: empaqueParaLlevar ? "Para Llevar" : "En Mesa",
      direccion: empaqueParaLlevar ? "Para Llevar - Mostrador" : "Consumo en Mesa",
      empaqueParaLlevar,
      observacion: combinedSpecs,
      extraRemovedByLine,
      clienteNombre: clienteNombre.trim(),
      responsable: responsableNombre,
      subtotal: Number(subtotal || 0),
      descuento: calculatedDescuento,
      descuentoAplicado: calculatedDescuento,
      descuentoPorcentaje: discountPercent,
      total: finalTotal,
      origen: "PUNTO_FISICO",
      tiempoEstimadoEntrega: "15-20 min",
      metodoPago: "Efectivo",
      datosPago: {
        efectivoConCuanto: efectivoPaga ? Number(efectivoPaga) : null,
        vueltoEfectivo: vueltoEfectivo > 0 ? vueltoEfectivo : null
      }
    };

    onConfirm(payload);
  };

  const content = (
    <div
      className={
        asPage
          ? "relative w-full min-h-full bg-[#F8FAFC] dark:bg-gray-950 flex flex-col"
          : "relative z-10 w-full max-w-5xl bg-[#F8FAFC] dark:bg-gray-950 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] border border-slate-200 dark:border-gray-800 animate-in fade-in zoom-in-95 duration-150"
      }
    >
      {/* Loading Overlay */}
      {loading && (
        <div className="fixed lg:absolute inset-0 z-50 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-200">
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-4 border-[#D9383A]/25 animate-ping" />
            <div className="relative bg-white dark:bg-gray-800 p-4 rounded-full shadow-xl border border-slate-200 dark:border-gray-700">
              <Flame className="w-10 h-10 text-[#D9383A] animate-bounce" />
            </div>
          </div>
          <h3 className="mt-5 text-lg font-black text-slate-900 dark:text-white">
            Registrando venta y enviando comanda...
          </h3>
          <p className="text-xs text-slate-500 dark:text-gray-400 mt-1">
            Descontando inventario FEFO y notificando a cocina
          </p>
        </div>
      )}

      {/* Header limpio y sobrio (sticky cuando es vista completa) */}
      <header
        className={`${
          asPage ? "sticky top-0 z-20 px-3 sm:px-5 lg:px-6 py-2.5" : "px-4 sm:px-6 lg:px-8 py-3"
        } bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-b border-slate-200/85 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {asPage && (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800 border border-slate-200/80 dark:border-gray-700/80 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Volver al menú</span>
                <span className="sm:hidden">Menú</span>
              </button>
              <span className="h-4 w-px bg-slate-200 dark:bg-gray-800 shrink-0" />
            </>
          )}
          <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 flex items-center justify-center text-[#D9383A] dark:text-red-400 shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight truncate">
              Finalizar venta en mostrador
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
              Caja física · Responsable:{" "}
              <strong className="text-slate-700 dark:text-gray-200">{responsableNombre}</strong> (
              {responsableRol})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {asPage && onOpenCartDrawer && (
            <button
              type="button"
              onClick={onOpenCartDrawer}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 transition cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Editar pedido</span>
              <span className="sm:hidden">Editar</span>
            </button>
          )}
          {!asPage && (
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-600 dark:text-gray-300 flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Cerrar ventana de cobro"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          )}
        </div>
      </header>

      {/* Cuerpo 2 Columnas */}
      <form
        onSubmit={handleConfirm}
        className={asPage ? "flex-1 w-full" : "flex-1 min-h-0 overflow-y-auto"}
      >
        <div
          className={
            asPage
              ? "w-full max-w-[1960px] mx-auto px-3 sm:px-5 lg:px-6 py-3 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
              : "p-3.5 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
          }
        >
            {/* ══════════════════════════════════════════════════
                COLUMNA IZQUIERDA (7 cols): MODALIDAD, CLIENTE Y CAJA
               ══════════════════════════════════════════════════ */}
            <div className="lg:col-span-7 space-y-3.5">
              {/* 1. Modalidad y Especificaciones de Cocina */}
              <section className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-3.5 sm:p-4 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Modalidad y especificaciones de cocina
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-400 font-medium">Opcional</span>
                </div>

                {/* Selector En Mesa vs Para Llevar */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEmpaqueParaLlevar(false)}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                      !empaqueParaLlevar
                        ? "border-slate-900 dark:border-slate-200 bg-slate-50 dark:bg-gray-800/80"
                        : "border-slate-200 dark:border-gray-700 hover:border-slate-300 bg-white dark:bg-gray-900"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        !empaqueParaLlevar
                          ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                          : "bg-slate-100 dark:bg-gray-800 text-slate-500"
                      }`}
                    >
                      <Store className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        Consumo en Mesa
                      </span>
                      <span className="block text-[10.5px] text-slate-500 dark:text-gray-400 truncate">
                        Servicio en salón
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEmpaqueParaLlevar(true)}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                      empaqueParaLlevar
                        ? "border-slate-900 dark:border-slate-200 bg-slate-50 dark:bg-gray-800/80"
                        : "border-slate-200 dark:border-gray-700 hover:border-slate-300 bg-white dark:bg-gray-900"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        empaqueParaLlevar
                          ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                          : "bg-slate-100 dark:bg-gray-800 text-slate-500"
                      }`}
                    >
                      <Package className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        Para Llevar
                      </span>
                      <span className="block text-[10.5px] text-slate-500 dark:text-gray-400 truncate">
                        Empaque térmico
                      </span>
                    </div>
                  </button>
                </div>

                {/* Observaciones para cocina con validación dinámica de insumos */}
                <div>
                  <label
                    htmlFor="pos-checkout-observaciones"
                    className="sr-only"
                  >
                    Observaciones para cocina
                  </label>
                  <div className="relative">
                    <FileText className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                    <textarea
                      id="pos-checkout-observaciones"
                      rows={2}
                      maxLength={240}
                      value={observacionCocina}
                      onChange={(e) => setObservacionCocina(e.target.value)}
                      placeholder="Notas para cocina (Ej: Sin cebolla, salsas aparte, término 3/4, partir a la mitad...)"
                      className={`w-full pl-8 pr-3 py-2 bg-white dark:bg-gray-900 border rounded-xl text-xs sm:text-[13px] text-slate-900 dark:text-gray-100 placeholder:text-slate-400 outline-none transition resize-none leading-snug ${
                        !obsValidation.isValid
                          ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-500/15"
                          : obsValidation.matchedRemovable.length > 0
                            ? "border-emerald-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
                            : "border-slate-200 dark:border-gray-700 focus:border-slate-900 dark:focus:border-slate-400"
                      }`}
                    />
                  </div>

                  {!obsValidation.isValid && obsValidation.errorMessage && (
                    <p
                      role="alert"
                      className="mt-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400 flex items-start gap-1.5 leading-snug"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{obsValidation.errorMessage}</span>
                    </p>
                  )}

                  {obsValidation.isValid && obsValidation.matchedRemovable.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {obsValidation.matchedRemovable.map((m) => (
                        <span
                          key={m.idInsumo || m.nombre}
                          className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-2 py-0.5 rounded-full"
                        >
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>Sin {m.nombre}</span>
                        </span>
                      ))}
                      <span className="text-[10.5px] text-slate-500 dark:text-gray-400">
                        Se avisará en comanda y no se descontará de inventario
                      </span>
                    </div>
                  )}
                </div>
              </section>

              {/* 2. Identificación del Cliente y Fidelidad */}
              <section className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-3.5 sm:p-4 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Identificación del cliente
                    </h3>
                  </div>
                  {selectedCliente && (
                    <FidelidadBadge
                      tipo={selectedCliente.tipo || "Nuevo"}
                      descuento={selectedCliente.descuentoPorcentaje}
                      size="sm"
                    />
                  )}
                </div>

                {/* Toggle Con Cuenta / Ocasional */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTieneCuenta(true);
                      setIsSearchingClient(true);
                    }}
                    className={`py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      tieneCuenta || selectedCliente
                        ? "border-slate-900 dark:border-slate-200 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                        : "border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 hover:border-slate-300"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Con cuenta registrada</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTieneCuenta(false);
                      setIsSearchingClient(false);
                      handleClearSelectedClient();
                    }}
                    className={`py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      !tieneCuenta && !selectedCliente
                        ? "border-slate-900 dark:border-slate-200 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                        : "border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 hover:border-slate-300"
                    }`}
                  >
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span>Ocasional (Sin cuenta)</span>
                  </button>
                </div>

                {isSearchingClient ? (
                  <div className="bg-slate-50/80 dark:bg-gray-800/60 rounded-xl p-3 border border-slate-200 dark:border-gray-700 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                        <Search className="w-3.5 h-3.5 text-[#D9383A]" />
                        <span>{selectedCliente ? "Cambiar cliente asociado" : "Buscar cliente por cédula o nombre"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsSearchingClient(false);
                          setClientSearchTerm("");
                        }}
                        className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-gray-200 font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={clientSearchTerm}
                        onChange={(e) => setClientSearchTerm(e.target.value)}
                        placeholder="Escribe cédula, teléfono o nombre..."
                        className="w-full pl-8 pr-8 py-2 bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-xl text-xs font-medium text-slate-900 dark:text-gray-100 outline-none focus:border-slate-900 dark:focus:border-slate-400"
                        autoFocus
                      />
                      {clientSearchTerm && (
                        <button
                          type="button"
                          onClick={() => setClientSearchTerm("")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                      {!clientSearchTerm.trim() ? (
                        <p className="text-[11px] text-slate-500 dark:text-gray-400 text-center py-3">
                          Busca al cliente para verificar su cuenta y aplicar su descuento de fidelidad.
                        </p>
                      ) : filteredClientes.length === 0 ? (
                        <p className="text-xs text-slate-500 text-center py-3 font-medium">
                          No se encontraron clientes con "{clientSearchTerm}".
                        </p>
                      ) : (
                        filteredClientes.map((c) => {
                          const cId = c.id || c.idCliente;
                          const cNombre = `${c.nombre || ""} ${c.apellidos || ""}`.trim() || "Cliente";
                          const isInactive = isClientInactive(c);
                          const docVal = c.documento || c.cedula || c.numeroDocumento || c.identificacion;
                          const docTipo = c.tipoDocumento || "C.C.";
                          const cDesc = c.descuentoPorcentaje ? `${c.descuentoPorcentaje}% OFF` : "";

                          return (
                            <div
                              key={cId}
                              onClick={() => handleSelectClient(c)}
                              className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                                isInactive
                                  ? "bg-slate-100 dark:bg-gray-800/60 border-slate-200 dark:border-gray-700 opacity-70 cursor-not-allowed"
                                  : "bg-white dark:bg-gray-900 border-slate-200 dark:border-gray-700 hover:border-slate-900 dark:hover:border-red-500 cursor-pointer"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-extrabold text-slate-900 dark:text-gray-100 truncate">
                                    {cNombre}
                                  </span>
                                  {docVal && (
                                    <span className="text-[10px] font-bold bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 px-1.5 py-0.5 rounded-md">
                                      {docTipo} {docVal}
                                    </span>
                                  )}
                                  {isInactive && (
                                    <span className="text-[10px] font-bold bg-red-100 text-red-700 px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5">
                                      <Lock className="w-2.5 h-2.5" /> Inactivo
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-gray-400 flex items-center gap-2 mt-0.5 truncate">
                                  {c.telefono && (
                                    <span className="inline-flex items-center gap-0.5">
                                      <Phone className="w-2.5 h-2.5" /> {c.telefono}
                                    </span>
                                  )}
                                  {c.email && (
                                    <span className="inline-flex items-center gap-0.5 truncate">
                                      <Mail className="w-2.5 h-2.5" /> {c.email}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {cDesc && !isInactive && (
                                  <span className="text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                                    {cDesc}
                                  </span>
                                )}
                                {!isInactive && (
                                  <span className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-[#D9383A] text-white text-[11px] font-bold">
                                    Asociar
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : selectedCliente ? (
                  <div className="bg-slate-50 dark:bg-gray-800/60 rounded-xl p-3 border border-slate-200 dark:border-gray-700 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {selectedCliente.nombre} {selectedCliente.apellidos || ""}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-gray-400">
                          {selectedCliente.documento || selectedCliente.cedula
                            ? `${selectedCliente.tipoDocumento || "C.C."} ${selectedCliente.documento || selectedCliente.cedula}`
                            : "Cliente registrado"}
                          {selectedCliente.telefono ? ` · ${selectedCliente.telefono}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsSearchingClient(true);
                            setClientSearchTerm("");
                          }}
                          className="text-[11px] font-bold text-slate-600 dark:text-gray-300 hover:text-slate-900 underline cursor-pointer"
                        >
                          Cambiar
                        </button>
                        <button
                          type="button"
                          onClick={handleClearSelectedClient}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-500 cursor-pointer"
                          title="Quitar cliente asociado"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {discountPercent > 0 && (
                      <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Beneficio fidelidad aplicado: {discountPercent}% OFF</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-gray-300 mb-1">
                        Nombre en comanda / recibo <span className="text-[#D9383A]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={clienteNombre}
                        onChange={(e) => {
                          setClienteTouched(true);
                          setClienteNombre(e.target.value.slice(0, 80));
                        }}
                        onBlur={() => setClienteTouched(true)}
                        placeholder="Nombre del cliente..."
                        className={`w-full px-3 py-2 bg-white dark:bg-gray-900 border rounded-xl text-xs font-semibold text-slate-900 dark:text-gray-100 outline-none ${
                          clienteTouched && !clienteNombre.trim()
                            ? "border-red-500"
                            : "border-slate-200 dark:border-gray-700 focus:border-slate-900"
                        }`}
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-gray-300">
                        Nombre del cliente (comanda / mesa) <span className="text-[#D9383A]">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsSearchingClient(true)}
                        className="text-[11px] font-bold text-[#D9383A] dark:text-red-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Search className="w-3 h-3" />
                        <span>Buscar cuenta</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={clienteNombre}
                      onChange={(e) => {
                        setClienteTouched(true);
                        setClienteNombre(e.target.value.slice(0, 80));
                      }}
                      onBlur={() => setClienteTouched(true)}
                      placeholder="Ej: Laura Gómez o Mesa 4"
                      className={`w-full px-3.5 py-2.5 bg-white dark:bg-gray-900 border rounded-xl text-xs sm:text-sm font-medium text-slate-900 dark:text-gray-100 outline-none transition ${
                        clienteTouched && !clienteNombre.trim()
                          ? "border-red-500"
                          : clienteNombre.trim().length >= 2
                            ? "border-emerald-500"
                            : "border-slate-200 dark:border-gray-700 focus:border-slate-900 dark:focus:border-slate-400"
                      }`}
                    />
                    {clienteTouched && !clienteNombre.trim() && (
                      <p className="text-[11px] text-red-600 font-semibold mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Ingresa el nombre para la comanda y el recibo.</span>
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* 3. Pago en Efectivo en Caja */}
              <section className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-3.5 sm:p-4 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Cobro en efectivo en caja
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-200/70 dark:border-emerald-800/60">
                    Efectivo
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1">
                    Monto recibido del cliente <span className="text-[#D9383A]">*</span>
                  </label>
                  <div
                    className={`flex items-center bg-white dark:bg-gray-900 border rounded-xl px-3.5 py-2 transition ${
                      pagoTouched && (!efectivoPaga || montoPagaNum < finalTotal || vueltoEfectivo > 100000)
                        ? "border-red-500"
                        : isEfectivoValid
                          ? "border-emerald-500"
                          : "border-slate-200 dark:border-gray-700 focus-within:border-slate-900"
                    }`}
                  >
                    <Banknote className="w-4 h-4 text-emerald-600 mr-2 shrink-0" />
                    <NumberInput
                      formatThousands={true}
                      showStepper={false}
                      min={0}
                      value={efectivoPaga}
                      onChange={(e) => {
                        setPagoTouched(true);
                        const raw = e?.target ? e.target.value : e;
                        setEfectivoPaga(raw);
                      }}
                      onBlur={() => setPagoTouched(true)}
                      placeholder={`Mínimo: ${formatCOP(finalTotal)}`}
                      className="w-full bg-transparent text-sm font-extrabold text-slate-900 dark:text-gray-100 outline-none tabular-nums"
                    />
                  </div>

                  {/* Accesos rápidos de billetes para agilidad en caja */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {quickCashOptions.map((amount) => {
                      const isSelected = Number(efectivoPaga) === amount;
                      return (
                        <button
                          key={amount}
                          type="button"
                          onClick={() => {
                            setPagoTouched(true);
                            setEfectivoPaga(String(amount));
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer tabular-nums ${
                            isSelected
                              ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100"
                              : "bg-slate-50 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border-slate-200 dark:border-gray-700 hover:border-slate-400"
                          }`}
                        >
                          {amount === finalTotal ? `Exacto (${formatCOP(amount)})` : formatCOP(amount)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Estado en vivo del vuelto */}
                {!efectivoPaga ? (
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>Ingresa el efectivo recibido (mínimo {formatCOP(finalTotal)}).</span>
                  </p>
                ) : montoPagaNum < finalTotal ? (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 p-2 rounded-xl border border-red-200 dark:border-red-900/50">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Faltan {formatCOP(finalTotal - montoPagaNum)} para cubrir el total.</span>
                  </div>
                ) : vueltoEfectivo > 100000 ? (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 p-2 rounded-xl border border-red-200 dark:border-red-900/50">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      El cambio ({formatCOP(vueltoEfectivo)}) excede el límite de caja ($100.000 COP).
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60">
                    <span className="flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span>Cambio a devolver:</span>
                    </span>
                    <span className="text-base font-black tabular-nums">
                      {formatCOP(vueltoEfectivo)}
                    </span>
                  </div>
                )}
              </section>
            </div>

            {/* ══════════════════════════════════════════════════
                COLUMNA DERECHA (5 cols): RESUMEN STICKY Y COBRO
               ══════════════════════════════════════════════════ */}
            <aside className="lg:col-span-5 lg:sticky lg:top-4 bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 shadow-xs overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-gray-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-slate-600 dark:text-gray-300" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Resumen del pedido
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 text-[11px] font-bold tabular-nums">
                    {totalUnitsCount}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                  {empaqueParaLlevar ? "Para llevar" : "En mesa"}
                </span>
              </div>

              {/* Lista compacta de productos */}
              <div className="divide-y divide-slate-100 dark:divide-gray-800 max-h-[300px] overflow-y-auto px-4">
                {safeCart.map((item, idx) => {
                  const lineKey = item.uiLineId || item.cartItemId || `${item.productoId || idx}-${idx}`;
                  const lineInsumos = orderInsumosByLine.get(lineKey) || [];
                  const matchedFromOrderObs = obsValidation.matchedRemovable
                    .filter((m) =>
                      lineInsumos.some(
                        (li) =>
                          !li.esencial &&
                          ((m.idInsumo && li.idInsumo && Number(m.idInsumo) === Number(li.idInsumo)) ||
                            doesTermMatchInsumo(m.nombre, li.nombre))
                      )
                    )
                    .map((m) => m.nombre);
                  const allRemovedForLine = mergeRemovedIngredientNames(
                    Array.isArray(item.ingredientesRemovidos) ? item.ingredientesRemovidos : [],
                    matchedFromOrderObs
                  );

                  const itemAdds = Array.isArray(item.adiciones) ? item.adiciones : [];
                  const itemAddsTotal = itemAdds.reduce(
                    (s, a) => s + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
                    0
                  );
                  const unitPrice = (Number(item.precio) || 0) + itemAddsTotal;
                  const itemLineTotal = unitPrice * (Number(item.cantidad) || 1);

                  return (
                    <div key={lineKey} className="py-2.5 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-gray-100 leading-snug">
                            <span className="text-[#D9383A] dark:text-red-400 mr-1 tabular-nums">
                              {item.cantidad || 1}x
                            </span>
                            {sanitizeBrandProductName(item.nombre || "Producto")}
                          </p>
                          {item.splitUnitId && (
                            <span className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 text-[10px] font-bold">
                              <Split className="w-2.5 h-2.5" />
                              Unidad separada
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                          {formatCOP(itemLineTotal)}
                        </span>
                      </div>

                      {itemAdds.length > 0 && (
                        <div className="space-y-0.5 pl-4">
                          {itemAdds.map((adc, aIdx) => {
                            const meta = resolveAdicionUnitMeta(adc);
                            const adcQty = Number(adc.cantidad || 1);
                            const adcPrice = Number(adc.precio || 0) * adcQty;
                            return (
                              <p
                                key={aIdx}
                                className="text-[11px] text-slate-600 dark:text-gray-400 leading-snug"
                              >
                                + {adcQty} {meta.shortLabel || "porción"} · {adc.nombre}{" "}
                                {adcPrice > 0 ? `(${formatCOP(adcPrice)})` : ""}
                              </p>
                            );
                          })}
                        </div>
                      )}

                      {allRemovedForLine.length > 0 && (
                        <div className="flex flex-wrap gap-1 pl-4 pt-0.5">
                          {allRemovedForLine.map((rem, rIdx) => (
                            <span
                              key={rIdx}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200/80 dark:border-red-900/60 text-[10px] font-bold"
                            >
                              <Ban className="w-2.5 h-2.5 shrink-0" />
                              <span>Sin {rem}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {item.observacion && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 pl-4 italic leading-snug">
                          Nota: {item.observacion}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Totales y botón de confirmación */}
              <div className="p-4 bg-slate-50/70 dark:bg-gray-900/80 border-t border-slate-200/80 dark:border-gray-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-gray-400">
                  <span>Subtotal ({totalUnitsCount} productos)</span>
                  <span className="font-bold text-slate-900 dark:text-gray-100 tabular-nums">
                    {formatCOP(subtotal)}
                  </span>
                </div>

                {calculatedDescuento > 0 && (
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Descuento Fidelidad ({discountPercent}%)</span>
                    </span>
                    <span className="tabular-nums">-{formatCOP(calculatedDescuento)}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-gray-800 flex items-baseline justify-between">
                  <div>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white block">
                      Total a pagar
                    </span>
                    <span className="text-[10.5px] text-slate-500 dark:text-gray-400">
                      Sin IVA · Cobro en caja
                    </span>
                  </div>
                  <span className="text-2xl font-black text-[#D9383A] dark:text-red-400 tabular-nums">
                    {formatCOP(finalTotal)}
                  </span>
                </div>

                <div className="pt-1 space-y-2">
                  <button
                    type="submit"
                    disabled={loading || !isFormValid}
                    className={`w-full py-3.5 px-4 rounded-xl text-white text-xs sm:text-sm font-extrabold transition flex items-center justify-center gap-2 ${
                      !isFormValid || loading
                        ? "bg-slate-300 dark:bg-gray-700 text-slate-500 dark:text-gray-400 cursor-not-allowed"
                        : "bg-[#D9383A] hover:bg-[#B91C1C] shadow-md shadow-[#D9383A]/20 cursor-pointer active:scale-[0.99]"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {loading
                        ? "Procesando venta..."
                        : !obsValidation.isValid
                          ? "Corrige las observaciones de cocina"
                          : !isClientValid
                            ? "Ingresa el nombre del cliente"
                            : !isEfectivoValid
                              ? "Completa el efectivo recibido"
                              : `Confirmar venta (${formatCOP(finalTotal)})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    disabled={loading}
                    className="w-full py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-gray-400 hover:bg-slate-200/70 dark:hover:bg-gray-800 transition cursor-pointer"
                  >
                    Volver al pedido
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </form>
      </div>
  );

  if (asPage) {
    return content;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
        onClick={() => !loading && onClose?.()}
      />
      {content}
    </div>
  );
}

export default PosCheckoutModal;

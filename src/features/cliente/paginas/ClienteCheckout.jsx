import { useState, useEffect, useRef, useMemo, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Truck,
  Package,
  FileText,
  Phone,
  ShieldCheck,
  Lock,
  Info,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  CreditCard,
  MapPin,
  Clock,
  Sun,
  Moon,
  Sparkles,
  ShoppingBag,
  UserCheck,
  Split,
  RotateCcw
} from "lucide-react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { useCart } from "@/shared/context/CartContext";
import { useDarkMode } from "@/shared/hooks/useDarkMode";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { apiClient } from "@/shared/api/apiClient";
import { ventasService } from "@/features/ventas/servicios/ventasService";
import { wompiService } from "@/features/ventas/servicios/wompiService";
import { devolucionesService } from "@/features/ventas/servicios/devolucionesService";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import {
  analyzeKitchenObservation,
  extractAllDishInsumosForValidation,
  mergeRemovedIngredientNames,
  doesTermMatchInsumo
} from "@/shared/utils/observationInsumoUtils";
import {
  loadSessionUser,
  getClientMeta,
  setClientMeta
} from "@/shared/utils/secureStorage";
import {
  validateNombre,
  validateDocumento,
  sanitizeDocumento,
  validateTelefono,
  sanitizeTelefono,
  validateDireccionMedellin,
  verifyDireccionMedellinRealtime,
  getDocConfig
} from "@/shared/utils/validationUtils";
import {
  MedellinAddressStatus,
  useMedellinAddressValidation
} from "@/shared/components/ui/MedellinAddressStatus";
import { AceptacionLegalCheckbox } from "@/shared/components/ui/PoliticaDatosModal";
import { FoodIconBadge } from "@/shared/components/ui/FoodIcon";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import { sanitizeBrandProductName } from "@/shared/utils/brandUtils";
import { resolveAdicionUnitMeta } from "@/shared/utils/adicionUtils";
import { userHasStaffRole } from "@/shared/utils/userRoleUtils";
import logoImg from "@/shared/assets/logo_optimized.webp";

const ClienteAuthModal = lazy(() =>
  import("../componentes/ClienteAuthModal").then((m) => ({ default: m.ClienteAuthModal }))
);

const formatCOP = (value) => `$${Math.round(Number(value || 0)).toLocaleString("es-CO")}`;

function parseStoredAddress(rawDir) {
  if (!rawDir) return "";
  if (typeof rawDir === "string" && rawDir.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(rawDir);
      return parsed.direccion || "";
    } catch (_) {
      return rawDir;
    }
  }
  return String(rawDir);
}

export function ClienteCheckout() {
  const navigate = useNavigate();
  const { user, isAuthenticated, refreshUser, updateProfile } = useAuth();
  const { cart, clearCart, getTotalItems, getSubtotal, autoFitCartToStock } = useCart();
  const [darkMode, toggleDarkMode] = useDarkMode();
  const { success, error } = useNotifications();

  const isStaffUser = useMemo(() => {
    if (!isAuthenticated || !user) return false;
    return userHasStaffRole(user);
  }, [isAuthenticated, user]);

  const homePath = isStaffUser ? "/menu" : "/";
  const isCompletingOrderRef = useRef(false);
  const cartLengthRef = useRef(cart.length);
  cartLengthRef.current = cart.length;

  // Redirigir automáticamente al catálogo si el carrito está vacío al entrar o tras vaciarlo
  useEffect(() => {
    if (cart.length === 0 && !isCompletingOrderRef.current) {
      navigate(homePath, { replace: true });
    }
  }, [cart.length, homePath, navigate]);

  // Subir al inicio al entrar a la vista independiente de Checkout
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  // Estado del formulario de Checkout
  const [checkoutEmpaqueParaLlevar, setCheckoutEmpaqueParaLlevar] = useState(false);
  const [checkoutEspecificaciones, setCheckoutEspecificaciones] = useState("");
  const [checkoutNombre, setCheckoutNombre] = useState("");
  const [checkoutTipoDoc, setCheckoutTipoDoc] = useState("C.C.");
  const [checkoutDocumento, setCheckoutDocumento] = useState("");
  const [checkoutTelefono, setCheckoutTelefono] = useState("");
  const [checkoutDireccion, setCheckoutDireccion] = useState("");
  const [checkoutAceptaTerminos, setCheckoutAceptaTerminos] = useState(false);
  const [checkoutAceptaPoliticaDevolucion, setCheckoutAceptaPoliticaDevolucion] = useState(false);
  const [politicasDevolucion, setPoliticasDevolucion] = useState({
    MAX_DIAS: 2,
    MAX_HORAS: 48,
    MOTIVOS: ["Comida en mal estado", "Pedido incorrecto"],
    RESOLUCIONES: ["Cambio de producto", "Devolución de dinero", "Cambio de producto y devolución de dinero"]
  });
  const [checkoutErrors, setCheckoutErrors] = useState({});
  const [checkoutDocCheck, setCheckoutDocCheck] = useState({ status: "idle", message: "" });
  const [isProcessingWompi, setIsProcessingWompi] = useState(false);
  const [stockConflictAlert, setStockConflictAlert] = useState(null);
  const [isAdjustingStock, setIsAdjustingStock] = useState(false);
  const stockConflictRef = useRef(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  useEffect(() => {
    if (stockConflictAlert && stockConflictRef.current) {
      stockConflictRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [stockConflictAlert]);
  const [fallbackOrdersCount, setFallbackOrdersCount] = useState(null);
  const [fichasLookup, setFichasLookup] = useState({
    byProduct: {},
    byVariant: {},
    loaded: false
  });

  // Cargar fichas técnicas vigentes en una sola petición cacheada para validar observaciones contra TODOS los insumos reales (actuales y nuevos)
  useEffect(() => {
    let active = true;
    fichasTecnicasService
      .getFichas()
      .then((list) => {
        if (!active) return;
        const byProduct = {};
        const byVariant = {};
        if (Array.isArray(list)) {
          for (const f of list) {
            if (f?.idVariante) byVariant[f.idVariante] = f;
            else if (f?.idProducto) byProduct[f.idProducto] = f;
          }
        }
        setFichasLookup({ byProduct, byVariant, loaded: true });
      })
      .catch(() => {
        if (active) setFichasLookup((prev) => ({ ...prev, loaded: true }));
      });
    devolucionesService
      .getPoliticas()
      .then((pol) => {
        if (active && pol && typeof pol === "object") {
          setPoliticasDevolucion((prev) => ({ ...prev, ...pol }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Construir mapa dinámico de insumos reales por ítem del carrito y consolidado del pedido
  const { checkoutInsumosByLine, checkoutOrderInsumos } = useMemo(() => {
    const byLine = new Map();
    const allOrder = [];

    cart.forEach((item, idx) => {
      const lineKey = item.uiLineId || item.cartItemId || `${item.id}-${idx}`;
      const prodId = item.idProducto || item.id;
      const varId = !item.esVarianteBase ? item.idVariante : null;
      const prodFicha = (prodId && fichasLookup.byProduct[prodId]) || item.fichaTecnica || null;
      const varFicha = varId ? fichasLookup.byVariant[varId] || null : null;
      const activeVarOpt = varFicha
        ? { fichaTecnica: varFicha, insumosModificados: item.varianteCambios || [] }
        : Array.isArray(item.varianteCambios) && item.varianteCambios.length > 0
          ? { insumosModificados: item.varianteCambios }
          : null;

      const dishInsumos = extractAllDishInsumosForValidation(
        item,
        prodFicha,
        activeVarOpt,
        fichasLookup.byProduct
      );
      byLine.set(lineKey, dishInsumos);
      allOrder.push(...dishInsumos);
    });

    return {
      checkoutInsumosByLine: byLine,
      checkoutOrderInsumos: allOrder
    };
  }, [cart, fichasLookup]);

  const checkoutObsValidation = useMemo(
    () =>
      analyzeKitchenObservation(checkoutEspecificaciones, checkoutOrderInsumos, {
        scope: "order",
        insumosLoaded: fichasLookup.loaded
      }),
    [checkoutEspecificaciones, checkoutOrderInsumos, fichasLookup.loaded]
  );

  const ownUserDocClean = useMemo(() => {
    const raw = user?.numeroDocumento || user?.documento || "";
    const trimmed = String(raw || "").trim();
    return trimmed.length >= 6 ? trimmed : "";
  }, [user?.numeroDocumento, user?.documento]);

  const isCheckoutDocLocked = Boolean(isAuthenticated && ownUserDocClean);

  // Abrir modal de autenticación si entra sin sesión con productos en el carrito
  useEffect(() => {
    if (!isAuthenticated && cart.length > 0) {
      setShowAuthModal(true);
    } else if (isAuthenticated) {
      setShowAuthModal(false);
    }
  }, [isAuthenticated, cart.length]);

  // Refrescar datos del usuario si falta documento o fidelidad
  useEffect(() => {
    if (!isAuthenticated) return;
    if ((!ownUserDocClean || user?.fidelidad?.descuentoPorcentaje === undefined) && typeof refreshUser === "function") {
      refreshUser().catch(() => {});
    }
  }, [isAuthenticated, ownUserDocClean, user?.fidelidad?.descuentoPorcentaje, refreshUser]);

  // Respaldo para calcular nivel de fidelidad si aún no viene embebido en user.fidelidad
  useEffect(() => {
    if (!isAuthenticated || user?.fidelidad?.descuentoPorcentaje !== undefined) return;
    let cancelled = false;
    ventasService
      .getMyOrders(user)
      .then((orders) => {
        if (cancelled || !Array.isArray(orders)) return;
        const validCount = orders.filter((p) => {
          const st = String(p.estado || "").toUpperCase();
          const ap = String(p.estadoAprobacion || "").toUpperCase();
          const pago = String(p.estadoPago || "").toUpperCase();
          if (st.includes("ANULAD") || st.includes("CANCEL") || st.includes("RECHAZ")) return false;
          if (ap === "PENDIENTE" || ap === "RECHAZADO") return false;
          if (st.includes("POR APROBAR") || pago === "PENDIENTE") return false;
          return true;
        }).length;
        setFallbackOrdersCount(validCount);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.fidelidad?.descuentoPorcentaje, user?.idUsuario, user?.id, user?.idCliente, user?.email]);

  // Precargar automáticamente datos verificados de la cuenta del usuario
  useEffect(() => {
    let fallbackStored = null;
    try {
      fallbackStored = loadSessionUser();
    } catch (_) {}
    const sourceUser = user || fallbackStored;
    if (!isAuthenticated || !sourceUser) return;

    if (ownUserDocClean) {
      setCheckoutTipoDoc(sourceUser?.tipoDocumento || "C.C.");
      setCheckoutDocumento(ownUserDocClean);
    }
    setCheckoutNombre((prev) => {
      if (prev && prev.trim()) return prev;
      return sourceUser?.nombre
        ? `${sourceUser.nombre} ${sourceUser.apellidos || ""}`.trim()
        : "";
    });
    setCheckoutTelefono((prev) => {
      if (prev && prev.trim()) return prev;
      return sanitizeTelefono(sourceUser?.telefono || "");
    });
    setCheckoutDireccion((prev) => {
      if (prev && prev.trim()) return prev;
      return parseStoredAddress(sourceUser?.direccion || "");
    });
  }, [isAuthenticated, user, ownUserDocClean]);

  // Validación en vivo de dirección en Medellín
  const checkoutAddressValidation = useMedellinAddressValidation(
    checkoutDireccion,
    { required: true }
  );

  // Validación en vivo contra backend para documento duplicado
  useEffect(() => {
    if (!isAuthenticated) {
      setCheckoutDocCheck({ status: "idle", message: "" });
      return;
    }

    const cleanDoc = sanitizeDocumento(checkoutDocumento, checkoutTipoDoc);
    const valRes = validateDocumento(cleanDoc, checkoutTipoDoc);
    if (!cleanDoc || !valRes.isValid) {
      setCheckoutDocCheck({ status: "idle", message: "" });
      return;
    }

    if (ownUserDocClean && cleanDoc === ownUserDocClean) {
      setCheckoutDocCheck({ status: "own", message: "Documento verificado de tu cuenta" });
      setCheckoutErrors((prev) => {
        if (!prev.documento) return prev;
        const next = { ...prev };
        delete next.documento;
        return next;
      });
      return;
    }

    let cancelled = false;
    setCheckoutDocCheck({ status: "checking", message: "Verificando documento..." });

    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get("/usuarios/verificar-documento", {
          params: { numeroDocumento: cleanDoc },
          noCache: true
        });
        if (cancelled) return;
        if (res?.conflict) {
          const msg =
            res.message ||
            `El número de documento "${cleanDoc}" ya pertenece a otro usuario registrado.`;
          setCheckoutDocCheck({ status: "conflict", message: msg });
          setCheckoutErrors((prev) => ({ ...prev, documento: msg }));
        } else if (res?.isOwnDocument) {
          setCheckoutDocCheck({ status: "own", message: "Documento verificado de tu cuenta" });
          setCheckoutErrors((prev) => {
            if (!prev.documento) return prev;
            const next = { ...prev };
            delete next.documento;
            return next;
          });
        } else {
          setCheckoutDocCheck({ status: "available", message: "Documento válido" });
          setCheckoutErrors((prev) => {
            if (!prev.documento) return prev;
            const next = { ...prev };
            delete next.documento;
            return next;
          });
        }
      } catch (_) {
        if (!cancelled) {
          setCheckoutDocCheck({ status: "idle", message: "" });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAuthenticated, checkoutDocumento, checkoutTipoDoc, ownUserDocClean]);

  // Cálculos financieros coherentes con el carrito y fidelidad
  const totalUnits = getTotalItems();
  const clientSubtotal = getSubtotal();

  const promoSavingsTotal = useMemo(() => {
    return cart.reduce((acc, it) => {
      const orig = Number(it.precioOriginal || 0);
      const curr = Number(it.precio || 0);
      if (orig > curr && curr > 0) {
        return acc + (orig - curr) * Number(it.cantidad || 1);
      }
      return acc;
    }, 0);
  }, [cart]);

  const fidelidadCliente = user?.fidelidad || {};
  const pedidosCount = fallbackOrdersCount ?? 0;
  const tipoFidelidad =
    fidelidadCliente.tipo ||
    (pedidosCount >= 9
      ? "VIP"
      : pedidosCount >= 6
        ? "Frecuente"
        : pedidosCount >= 3
          ? "Regular"
          : user?.tipo || "Nuevo");
  const defaultTierDiscount =
    tipoFidelidad === "VIP"
      ? 15
      : tipoFidelidad === "Frecuente"
        ? 10
        : tipoFidelidad === "Regular"
          ? 5
          : 0;
  const discountPercent =
    fidelidadCliente.descuentoPorcentaje !== undefined
      ? Math.min(15, Math.max(0, Number(fidelidadCliente.descuentoPorcentaje || 0)))
      : defaultTierDiscount;

  const clientDiscountMonto =
    discountPercent > 0 ? Math.round(clientSubtotal * (discountPercent / 100)) : 0;
  const totalCheckout = Math.max(0, clientSubtotal - clientDiscountMonto);

  // Evaluación reactiva para habilitar/deshabilitar el botón de pago con Wompi
  const formReadiness = useMemo(() => {
    const missing = [];
    if (!isAuthenticated) missing.push("iniciar sesión");

    const nameRes = validateNombre(checkoutNombre, "nombre del destinatario");
    if (!nameRes.isValid) missing.push("nombre completo");

    const docRes = validateDocumento(checkoutDocumento, checkoutTipoDoc);
    if (!docRes.isValid || checkoutDocCheck.status === "conflict") {
      missing.push("documento de identidad");
    } else if (checkoutDocCheck.status === "checking") {
      missing.push("verificación de documento");
    }

    const telRes = validateTelefono(checkoutTelefono);
    if (!telRes.isValid) missing.push("teléfono de contacto");

    const dirRes = validateDireccionMedellin(checkoutDireccion, { required: true });
    if (!dirRes.isValid || checkoutAddressValidation.status === "invalid") {
      missing.push("dirección de entrega en Medellín");
    } else if (checkoutAddressValidation.status === "checking") {
      missing.push("verificación de dirección");
    }

    if (!checkoutObsValidation.isValid) {
      missing.push("observaciones válidas para cocina");
    }

    if (!checkoutAceptaTerminos) {
      missing.push("términos y política de datos");
    }

    if (!checkoutAceptaPoliticaDevolucion) {
      missing.push("políticas de devolución");
    }

    const isReady =
      cart.length > 0 && totalCheckout > 0 && missing.length === 0;

    return { isReady, missing };
  }, [
    isAuthenticated,
    checkoutNombre,
    checkoutDocumento,
    checkoutTipoDoc,
    checkoutDocCheck.status,
    checkoutTelefono,
    checkoutDireccion,
    checkoutAddressValidation.status,
    checkoutObsValidation.isValid,
    checkoutAceptaTerminos,
    checkoutAceptaPoliticaDevolucion,
    cart.length,
    totalCheckout
  ]);

  const handleConfirmarPedido = async (e) => {
    if (e) e.preventDefault();
    if (stockConflictAlert) {
      stockConflictRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
      return;
    }
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }

    if (
      user &&
      (user.estado === "INACTIVO" ||
        user.estado === 0 ||
        user.estado === "0" ||
        user.clienteEstado === "Inactivo" ||
        user.estadoCuenta === "INACTIVO")
    ) {
      error(
        "Cuenta Inactiva",
        "Tu cuenta se encuentra inactiva y no tienes permitido realizar pedidos. Por favor comunícate con la administración de Chazin Food para reactivarla."
      );
      return;
    }

    const valNom = validateNombre(checkoutNombre, "nombre del destinatario");
    if (!valNom.isValid) {
      setCheckoutErrors((prev) => ({ ...prev, nombre: valNom.error }));
      error("Nombre inválido", valNom.error);
      return;
    }

    const valDoc = validateDocumento(checkoutDocumento, checkoutTipoDoc);
    if (!valDoc.isValid) {
      setCheckoutErrors((prev) => ({ ...prev, documento: valDoc.error }));
      const msg = !checkoutDocumento?.trim()
        ? "Tu cuenta aún no tiene un número de documento registrado. Por favor ingresa tu documento para emitir tu comprobante y procesar tu pedido."
        : `El número de documento no es válido: ${valDoc.error}`;
      error("Documento requerido", msg);
      document.getElementById("checkout-documento-input")?.focus();
      return;
    }

    const cleanSubmittedDoc = sanitizeDocumento(checkoutDocumento, checkoutTipoDoc);
    if (checkoutDocCheck.status === "conflict") {
      const conflictMsg =
        checkoutDocCheck.message ||
        `El número de documento "${cleanSubmittedDoc}" ya pertenece a otro usuario registrado.`;
      setCheckoutErrors((prev) => ({ ...prev, documento: conflictMsg }));
      error("Documento ya registrado", conflictMsg);
      document.getElementById("checkout-documento-input")?.focus();
      return;
    }

    if (!ownUserDocClean || cleanSubmittedDoc !== ownUserDocClean) {
      try {
        const liveCheck = await apiClient.get("/usuarios/verificar-documento", {
          params: { numeroDocumento: cleanSubmittedDoc },
          noCache: true
        });
        if (liveCheck?.conflict) {
          const conflictMsg =
            liveCheck.message ||
            `El número de documento "${cleanSubmittedDoc}" ya pertenece a otro usuario registrado.`;
          setCheckoutDocCheck({ status: "conflict", message: conflictMsg });
          setCheckoutErrors((prev) => ({ ...prev, documento: conflictMsg }));
          error("Documento ya registrado", conflictMsg);
          document.getElementById("checkout-documento-input")?.focus();
          return;
        }
      } catch (_) {
        // El backend validará nuevamente en /wompi/crear-intencion
      }
    }

    const valTel = validateTelefono(checkoutTelefono);
    const cleanSubmittedTel = sanitizeTelefono(checkoutTelefono);
    if (!valTel.isValid) {
      setCheckoutErrors((prev) => ({ ...prev, telefono: valTel.error }));
      error("Teléfono requerido", valTel.error);
      document.getElementById("checkout-telefono-input")?.focus();
      return;
    }

    const syncDir = validateDireccionMedellin(checkoutDireccion, { required: true });
    if (!syncDir.isValid) {
      setCheckoutErrors((prev) => ({ ...prev, direccion: syncDir.error }));
      error("Dirección inválida", syncDir.error);
      document.getElementById("checkout-direccion-input")?.focus();
      return;
    }
    const rtDir = await verifyDireccionMedellinRealtime(checkoutDireccion);
    if (!rtDir.isValid) {
      setCheckoutErrors((prev) => ({ ...prev, direccion: rtDir.error }));
      error("Dirección no verificada", rtDir.error);
      document.getElementById("checkout-direccion-input")?.focus();
      return;
    }
    const finalAddressToSend = checkoutDireccion.trim();

    if (!checkoutObsValidation.isValid) {
      const obsErr =
        checkoutObsValidation.errorMessage ||
        "Revisa las observaciones de cocina: contiene un insumo inexistente o texto no válido.";
      setCheckoutErrors((prev) => ({ ...prev, especificaciones: obsErr }));
      error("Observación no válida", obsErr);
      document.getElementById("checkout-especificaciones-input")?.focus();
      return;
    }

    if (!checkoutAceptaTerminos) {
      const legalMsg =
        "Debes aceptar los Términos y Condiciones y la Política de Tratamiento de Datos (Ley 1581 de 2012) para continuar con el pago.";
      setCheckoutErrors((prev) => ({ ...prev, terminos: legalMsg }));
      error("Aceptación legal requerida", legalMsg);
      document.getElementById("checkout-aceptacion-legal")?.focus();
      return;
    }

    if (!checkoutAceptaPoliticaDevolucion) {
      const devMsg =
        "Debes revisar los motivos válidos y confirmar que aceptas las Políticas de Devolución para habilitar el pago.";
      setCheckoutErrors((prev) => ({ ...prev, politicaDevolucion: devMsg }));
      error("Política de devoluciones requerida", devMsg);
      document.getElementById("checkout-aceptacion-devoluciones")?.focus();
      return;
    }

    // Sincronizar documento/teléfono faltantes al perfil en segundo plano
    if (user && typeof updateProfile === "function") {
      const profileUpdates = {};
      if (!ownUserDocClean && cleanSubmittedDoc) {
        profileUpdates.tipoDocumento = checkoutTipoDoc;
        profileUpdates.numeroDocumento = cleanSubmittedDoc;
      }
      if (!sanitizeTelefono(user?.telefono || "") && cleanSubmittedTel) {
        profileUpdates.telefono = cleanSubmittedTel;
      }
      if (Object.keys(profileUpdates).length > 0) {
        updateProfile(profileUpdates).catch((err) =>
          console.warn("Sincronización en segundo plano de datos del cliente falló:", err)
        );
      }
    }

    if (cart.length === 0 || !(totalCheckout > 0)) {
      navigate(homePath, { replace: true });
      return;
    }

    const tiempoEstimadoCalculado = "35-45 min";
    const tipoEntregaLabel = "Domicilio";
    const tipoVentaValue = "DOMICILIO";
    const combinedSpecs = [
      checkoutEmpaqueParaLlevar ? "EMPAQUE ESPECIAL PARA LLEVAR SOLICITADO" : "",
      checkoutEspecificaciones.trim()
    ]
      .filter(Boolean)
      .join(" | ");

    setStockConflictAlert(null);
    setIsProcessingWompi(true);
    let intencion = null;
    let redirectedToCheckoutWeb = false;
    let hasTransactionId = false;

    try {
      const ventaPayload = {
        idCliente: user?.idCliente || null,
        idUsuario: user?.idUsuario || user?.id || user?._id,
        subtotal: clientSubtotal,
        descuentoAplicado: clientDiscountMonto,
        total: totalCheckout,
        tipoVenta: tipoVentaValue,
        tipoEntrega: tipoEntregaLabel,
        empaqueParaLlevar: checkoutEmpaqueParaLlevar,
        metodoPago: "Wompi",
        origen: "ONLINE",
        origenNombre: "Venta Online (Web)",
        tiempoEstimadoEntrega: tiempoEstimadoCalculado,
        direccion: finalAddressToSend,
        telefono: cleanSubmittedTel,
        clienteTelefono: cleanSubmittedTel,
        clienteDocumento: cleanSubmittedDoc,
        documento: cleanSubmittedDoc,
        tipoDocumento: checkoutTipoDoc,
        estadoEntrega: "PENDIENTE",
        observaciones: JSON.stringify({
          tipoEntrega: tipoEntregaLabel,
          metodoPago: "Wompi",
          origen: "ONLINE",
          domicilioPagadoAparte: true,
          empaqueParaLlevar: checkoutEmpaqueParaLlevar,
          aceptaPoliticaDevoluciones: true,
          fechaAceptacionPoliticaDevoluciones: new Date().toISOString(),
          tiempoEstimadoEntrega: tiempoEstimadoCalculado,
          horaEstado: new Date().toLocaleTimeString("es-CO", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
          }),
          direccion: finalAddressToSend,
          telefono: cleanSubmittedTel,
          clienteTelefono: cleanSubmittedTel,
          clienteDocumento: cleanSubmittedDoc,
          tipoDocumento: checkoutTipoDoc,
          especificaciones: combinedSpecs || "",
          clienteNombre:
            checkoutNombre ||
            (user?.nombre ? `${user.nombre} ${user.apellidos || ""}`.trim() : "Cliente"),
          productos: cart.map((item, idx) => {
            const lineKey = item.uiLineId || item.cartItemId || `${item.id}-${idx}`;
            const lineInsumos = checkoutInsumosByLine.get(lineKey) || [];
            const matchedFromOrderSpec = checkoutObsValidation.matchedRemovable
              .filter((m) =>
                lineInsumos.some(
                  (li) =>
                    !li.esencial &&
                    ((m.idInsumo && li.idInsumo && Number(m.idInsumo) === Number(li.idInsumo)) ||
                      doesTermMatchInsumo(m.nombre, li.nombre))
                )
              )
              .map((m) => m.nombre);
            const mergedRemovedForItem = mergeRemovedIngredientNames(
              Array.isArray(item.ingredientesRemovidos) ? item.ingredientesRemovidos : [],
              matchedFromOrderSpec
            );
            const cleanItemName = sanitizeBrandProductName(item.nombre);
            const itemAdds = (item.adiciones || []).reduce(
              (s, a) => s + (Number(a.precio) || 0) * Number(a.cantidad || 1),
              0
            );
            const lineTotal = ((Number(item.precio) || 0) + itemAdds) * (item.cantidad || 1);
            return {
              id: item.id,
              idProducto: item.idProducto || item.id,
              idVariante: item.esVarianteBase ? null : item.idVariante || item.id,
              esVarianteBase: Boolean(item.esVarianteBase),
              varianteNombre: item.esVarianteBase ? null : item.varianteNombre || null,
              varianteDescripcion: item.esVarianteBase ? null : item.varianteDescripcion || null,
              varianteEspecificaciones: item.esVarianteBase
                ? null
                : item.varianteEspecificaciones || null,
              varianteCambios:
                !item.esVarianteBase && Array.isArray(item.varianteCambios)
                  ? item.varianteCambios
                  : [],
              esVarianteDeEvento: Boolean(!item.esVarianteBase && item.esVarianteDeEvento),
              nombre: cleanItemName,
              cantidad: item.cantidad,
              cantidadCocina: item.cantidadCocina || undefined,
              is2x1Promo: Boolean(item.is2x1Promo),
              precioUnitario: Number(item.precio) || 0,
              total: lineTotal,
              observaciones: item.observacion || item.observaciones || item.especificaciones || "",
              ingredientesRemovidos: mergedRemovedForItem,
              personalizaciones: item.personalizaciones || {},
              adiciones: (item.adiciones || []).map((a) => ({
                idAdicion: a.idAdicion || a.id,
                nombre: a.nombre,
                precio: Number(a.precio) || 0,
                cantidad: Number(a.cantidad || 1)
              }))
            };
          })
        }),
        detalles: cart.map((item, idx) => {
          const lineKey = item.uiLineId || item.cartItemId || `${item.id}-${idx}`;
          const lineInsumos = checkoutInsumosByLine.get(lineKey) || [];
          const matchedFromOrderSpec = checkoutObsValidation.matchedRemovable
            .filter((m) =>
              lineInsumos.some(
                (li) =>
                  !li.esencial &&
                  ((m.idInsumo && li.idInsumo && Number(m.idInsumo) === Number(li.idInsumo)) ||
                    doesTermMatchInsumo(m.nombre, li.nombre))
              )
            )
            .map((m) => m.nombre);
          const mergedRemovedForItem = mergeRemovedIngredientNames(
            Array.isArray(item.ingredientesRemovidos) ? item.ingredientesRemovidos : [],
            matchedFromOrderSpec
          );
          const cleanItemName = sanitizeBrandProductName(item.nombre);
          const itemAdds = (item.adiciones || []).reduce(
            (s, a) => s + (Number(a.precio) || 0) * Number(a.cantidad || 1),
            0
          );
          const lineTotal = ((Number(item.precio) || 0) + itemAdds) * (item.cantidad || 1);
          const customNote = (item.observacion || item.observaciones || "").trim();
          return {
            idProducto: item.idProducto || item.id,
            idVariante: item.esVarianteBase ? null : item.idVariante || item.id || 1,
            esVarianteBase: Boolean(item.esVarianteBase),
            varianteNombre: item.esVarianteBase ? null : item.varianteNombre || null,
            varianteDescripcion: item.esVarianteBase ? null : item.varianteDescripcion || null,
            varianteEspecificaciones: item.esVarianteBase
              ? null
              : item.varianteEspecificaciones || null,
            varianteCambios:
              !item.esVarianteBase && Array.isArray(item.varianteCambios)
                ? item.varianteCambios
                : [],
            esVarianteDeEvento: Boolean(!item.esVarianteBase && item.esVarianteDeEvento),
            nombre: cleanItemName,
            cantidad: item.cantidad,
            precioUnitario: Number(item.precio) || 0,
            subtotal: lineTotal,
            idAdiciones: (item.adiciones || []).map((a) => a.idAdicion || a.id),
            adiciones: item.adiciones || [],
            bebidasDelCombo: Array.isArray(item.bebidasDelCombo) ? item.bebidasDelCombo : [],
            ingredientesRemovidos: mergedRemovedForItem,
            personalizaciones: item.personalizaciones || {},
            observacion: customNote,
            observaciones:
              customNote ||
              cleanItemName +
                (item.adiciones && item.adiciones.length > 0
                  ? ` (+${item.adiciones.map((a) => a.nombre).join(", ")})`
                  : "")
          };
        })
      };

      // 1. Crear intención y firma de integridad SHA-256 en el backend
      intencion = await wompiService.crearIntencion(ventaPayload);

      // 2. Abrir Widget oficial de Wompi (con fallback a Checkout Web directo)
      let transaction = null;
      try {
        transaction = await wompiService.abrirWidget({
          referencia: intencion.referencia,
          montoEnCentavos: intencion.montoEnCentavos,
          moneda: intencion.moneda,
          firma: intencion.firma,
          publicKey: intencion.publicKey,
          customerData: {
            email: user?.email || "",
            nombre:
              checkoutNombre ||
              `${user?.nombre || ""} ${user?.apellidos || ""}`.trim() ||
              "Cliente",
            telefono: cleanSubmittedTel || user?.telefono || "",
            documento: cleanSubmittedDoc || ""
          }
        });
      } catch (widgetErr) {
        console.warn(
          "Widget embebido no disponible o bloqueado por navegador, activando Checkout Web:",
          widgetErr
        );
        const directUrl = wompiService.generarUrlDirecta({
          referencia: intencion.referencia,
          montoEnCentavos: intencion.montoEnCentavos,
          moneda: intencion.moneda,
          firma: intencion.firma,
          publicKey: intencion.publicKey,
          redirectUrl: `${window.location.origin}/perfil?tab=pedidos`
        });

        let win = null;
        try {
          win = window.open(directUrl, "_blank", "noopener,noreferrer");
        } catch (_) {
          win = null;
        }

        if (win && !win.closed) {
          redirectedToCheckoutWeb = true;
          isCompletingOrderRef.current = true;
          success(
            "Pasarela Wompi Abierta",
            "Se abrió la pasarela oficial de Wompi en una nueva pestaña para completar tu pago de forma segura."
          );
          clearCart();
          navigate("/perfil?tab=pedidos", { state: { tab: "pedidos" }, replace: true });
          return;
        }

        redirectedToCheckoutWeb = true;
        isCompletingOrderRef.current = true;
        clearCart();
        window.location.href = directUrl;
        return;
      }

      // 3. Evaluar transacción devuelta por Wompi
      if (transaction && transaction.id) {
        hasTransactionId = true;
        const verificacion = await wompiService.verificarTransaccion(transaction.id);

        if (verificacion.aprobado) {
          const orderId = verificacion.ventaId || intencion.ventaId || Date.now();
          const orderCode =
            verificacion.numeroVenta ||
            intencion.numeroVenta ||
            `VEN-${String(orderId).padStart(4, "0")}`;

          try {
            const userId = user?.idUsuario || user?.id || user?._id;
            const metaOrderKey = String(userId || "guest");
            const prevHistory = getClientMeta("orders", metaOrderKey, []);
            const localHistory = Array.isArray(prevHistory) ? [...prevHistory] : [];
            localHistory.unshift({
              id: orderId,
              numeroVenta: orderCode,
              fecha: new Date().toLocaleString("es-CO"),
              tipoEntrega: tipoEntregaLabel,
              items: cart.map((it) => ({
                nombre:
                  sanitizeBrandProductName(it.nombre) +
                  (it.adiciones && it.adiciones.length > 0
                    ? ` (+${it.adiciones.map((a) => a.nombre).join(", ")})`
                    : ""),
                cantidad: it.cantidad,
                precio: it.precio
              })),
              total: totalCheckout,
              estado: "En Preparación"
            });
            setClientMeta("orders", metaOrderKey, localHistory.slice(0, 50));
          } catch (storageErr) {
            console.warn("No se pudo guardar pedido en historial local:", storageErr);
          }

          isCompletingOrderRef.current = true;
          success(
            "¡Pago Aprobado con Wompi!",
            `Tu pedido ${orderCode} fue aprobado y enviado a cocina. Puedes ver su estado en Mi Perfil.`
          );
          clearCart();
          if (refreshUser) await refreshUser().catch(() => {});
          navigate("/perfil?tab=pedidos", { state: { tab: "pedidos" }, replace: true });
        } else if (verificacion.estado === "PENDING") {
          isCompletingOrderRef.current = true;
          success(
            "Pago en Proceso",
            "Tu pago está siendo verificado por tu banco. Puedes seguir su estado en Mi Perfil."
          );
          clearCart();
          if (refreshUser) await refreshUser().catch(() => {});
          navigate("/perfil?tab=pedidos", { state: { tab: "pedidos" }, replace: true });
        } else {
          if (intencion?.ventaId) {
            ventasService.cancelarVenta(intencion.ventaId).catch(() => {});
          }
          if (refreshUser) refreshUser().catch(() => {});
          error(
            "Pago Rechazado",
            `La transacción fue ${verificacion.estado || "rechazada"}. Puedes intentar con otro medio de pago.`
          );
        }
      } else if (transaction && transaction.status === "REDIRECTED") {
        return;
      } else if (!transaction || transaction.status === "CLOSED_WITHOUT_RESULT") {
        if (intencion?.ventaId) {
          await ventasService.cancelarVenta(intencion.ventaId).catch(() => {});
        }
        if (refreshUser) await refreshUser().catch(() => {});
        error("Pago cancelado", "Cerraste la pasarela antes de completar el pago.");
      }
    } catch (wompiErr) {
      if (intencion?.ventaId && !redirectedToCheckoutWeb && !hasTransactionId) {
        await ventasService.cancelarVenta(intencion.ventaId).catch(() => {});
        if (refreshUser) await refreshUser().catch(() => {});
      }
      console.error("Error en flujo de Wompi:", wompiErr);
      const isStockConflict =
        wompiErr?.status === 409 ||
        wompiErr?.data?.code === "INSUFFICIENT_STOCK" ||
        Array.isArray(wompiErr?.data?.productosAgotados);

      if (isStockConflict) {
        const rawConflicts = Array.isArray(wompiErr?.data?.productosAgotados)
          ? wompiErr.data.productosAgotados
          : [];
        const normalizedConflicts = rawConflicts.map((c) => ({
          idInsumo: c?.idInsumo || null,
          insumoNombre: c?.insumoNombre || c?.nombre || "Ingrediente",
          stockVigente:
            c?.stockVigente !== undefined && c?.stockVigente !== null
              ? Number(c.stockVigente)
              : null,
          requerido:
            c?.requerido !== undefined && c?.requerido !== null
              ? Number(c.requerido)
              : null,
          unidad: c?.unidad || "und",
          motivo: c?.motivo || "STOCK_INSUFICIENTE",
          productos: Array.isArray(c?.productos)
            ? c.productos.map((pName) => sanitizeBrandProductName(pName))
            : c?.nombre
              ? [sanitizeBrandProductName(c.nombre)]
              : []
        }));
        const cleanMsg = sanitizeBrandProductName(
          wompiErr?.message ||
            "Algunos productos de tu carrito comparten ingredientes cuyo stock disponible se superó."
        );
        setStockConflictAlert({
          message: cleanMsg,
          conflicts: normalizedConflicts
        });
        error(
          "Stock compartido insuficiente",
          normalizedConflicts.length > 1
            ? `Varios productos de tu carrito comparten ingredientes cuyo stock se superó (${normalizedConflicts.length} insumos). Puedes ajustarlos automáticamente desde el resumen.`
            : cleanMsg
        );
      } else {
        const detail = sanitizeBrandProductName(
          wompiErr?.message || "No se pudo conectar con Wompi o el servidor"
        );
        error("Error en Wompi", detail);
      }
    } finally {
      setIsProcessingWompi(false);
    }
  };

  const handleAutoAdjustCartStock = async () => {
    if (isAdjustingStock || typeof autoFitCartToStock !== "function") return;
    setIsAdjustingStock(true);
    try {
      const freshResp = await apiClient.get("/productos", { noCache: true });
      const freshList = Array.isArray(freshResp)
        ? freshResp
        : Array.isArray(freshResp?.productos)
          ? freshResp.productos
          : Array.isArray(freshResp?.data)
            ? freshResp.data
            : [];
      const res = autoFitCartToStock(freshList);
      setStockConflictAlert(null);
      if (res.changed) {
        success(
          "Carrito ajustado al stock real",
          `Se ajustaron ${res.adjustedCount} producto(s) y se retiraron ${res.removedCount} sin stock compartido disponible. Ya puedes continuar con tu pago.`
        );
      } else {
        error(
          "Sin cambios automáticos",
          "Revisa manualmente las cantidades en tu carrito e intenta de nuevo."
        );
      }
    } catch (adjErr) {
      console.warn("No se pudo ajustar el carrito automáticamente:", adjErr);
      error(
        "No se pudo sincronizar inventario",
        "Vuelve al carrito para ajustar las cantidades manualmente."
      );
    } finally {
      setIsAdjustingStock(false);
    }
  };

  if (cart.length === 0) {
    return null;
  }

  const docConfig = getDocConfig(checkoutTipoDoc);

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-gray-950 text-slate-900 dark:text-gray-100 transition-colors flex flex-col">
      {/* ═══ BARRA SUPERIOR COMPACTA CON TÍTULO INTEGRADO ═══ */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-gray-800">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-13 sm:h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate(`${homePath}?openCart=1`)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800 border border-slate-200/80 dark:border-gray-700/80 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Volver al carrito</span>
              <span className="inline sm:hidden">Carrito</span>
            </button>

            <span className="h-4 w-px bg-slate-200 dark:bg-gray-800 shrink-0" />

            <button
              type="button"
              onClick={() => navigate(homePath)}
              className="flex items-center gap-2 shrink-0 group cursor-pointer"
              title="Volver al catálogo de Chazin Food"
            >
              <div className="w-7 h-7 rounded-full overflow-hidden bg-white ring-1 ring-slate-200 dark:ring-gray-700 shrink-0">
                <img
                  src={logoImg}
                  alt="Chazin Food"
                  width="28"
                  height="28"
                  loading="eager"
                  className="w-full h-full object-cover"
                  style={{ objectPosition: "50% 56%" }}
                />
              </div>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight hidden md:inline">
                Chazin <span className="text-[#d2414c] dark:text-red-400">Food</span>
              </span>
            </button>

            <span className="h-4 w-px bg-slate-200 dark:bg-gray-800 hidden md:block shrink-0" />

            <div className="min-w-0 flex items-baseline gap-2">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                Finalizar pedido
              </h1>
              <span className="hidden xl:inline text-xs text-slate-500 dark:text-gray-400 truncate">
                · Completa entrega, contacto y confirma tu pago en línea
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate(homePath)}
              className="hidden lg:inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-gray-400 dark:hover:text-white dark:hover:bg-gray-800 transition cursor-pointer"
            >
              Catálogo
            </button>

            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-600 dark:text-gray-300 bg-slate-100/90 dark:bg-gray-800/80 border border-slate-200/70 dark:border-gray-700/70 px-2.5 py-1 rounded-full">
              <Lock className="w-3 h-3 text-slate-500 dark:text-gray-400" />
              <span>Checkout seguro</span>
            </span>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? "Activar modo claro" : "Activar modo oscuro"}
              className="w-8 h-8 rounded-xl border border-slate-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 text-slate-600 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-gray-700 flex items-center justify-center transition cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* ═══ CONTENIDO PRINCIPAL AMPLIO (ANCHO COMPLETO SIN DESPERDICIO LATERAL) ═══ */}
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-3 sm:py-4">
        {/* Aviso si el usuario aún no inicia sesión */}
        {!isAuthenticated && (
          <div className="mb-3 p-3.5 sm:px-4 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  Inicia sesión para completar tu compra
                </h2>
                <p className="text-xs text-slate-600 dark:text-gray-400">
                  Vinculamos tu pedido, comprobante y beneficios de fidelidad.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 text-white text-xs font-bold transition cursor-pointer shrink-0"
            >
              Iniciar sesión o registrarme
            </button>
          </div>
        )}

        <form
          onSubmit={handleConfirmarPedido}
          noValidate
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-start"
        >
          {/* ══════════════════════════════════════════════════════════════════
              COLUMNA IZQUIERDA (LG: 7 COLS): FORMULARIOS COMPACTOS EN HORIZONTAL
             ══════════════════════════════════════════════════════════════════ */}
          <div className="lg:col-span-7 space-y-3">
            {/* ── SECCIÓN 1: ESPECIFICACIONES DE COCINA Y EMPAQUE (2 COLS EN MD+) ── */}
            <section className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-3.5 sm:p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Especificaciones de cocina y empaque
                  </h2>
                </div>
                <span className="text-[11.5px] font-medium text-slate-500 dark:text-gray-400">
                  Opcional
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                <label
                  className={`md:col-span-6 flex items-start gap-2.5 p-3 rounded-xl border transition-colors cursor-pointer select-none ${
                    checkoutEmpaqueParaLlevar
                      ? "bg-slate-50 dark:bg-gray-800/80 border-slate-900/40 dark:border-slate-500"
                      : "bg-slate-50/60 dark:bg-gray-800/40 border-slate-200/90 dark:border-gray-700/80 hover:border-slate-300 dark:hover:border-gray-600"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checkoutEmpaqueParaLlevar}
                    onChange={(e) => setCheckoutEmpaqueParaLlevar(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded text-slate-900 focus:ring-slate-900 accent-[#d2414c] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-gray-100 flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-slate-600 dark:text-gray-300 shrink-0" />
                      <span>Empaque especial térmico para llevar / regalo</span>
                    </span>
                    <span className="text-[11.5px] text-slate-600 dark:text-gray-400 block mt-0.5 leading-snug">
                      Envase sellado hermético que conserva temperatura y frescura en el trayecto.
                    </span>
                  </div>
                </label>

                <div className="md:col-span-6 flex flex-col">
                  <label
                    htmlFor="checkout-especificaciones-input"
                    className="sr-only"
                  >
                    Notas para cocina o portería
                  </label>
                  <div className="relative flex-1 flex">
                    <FileText className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                    <textarea
                      id="checkout-especificaciones-input"
                      rows={2}
                      maxLength={280}
                      value={checkoutEspecificaciones}
                      onChange={(e) => {
                        setCheckoutEspecificaciones(e.target.value);
                        if (checkoutErrors.especificaciones) {
                          setCheckoutErrors((prev) => {
                            const next = { ...prev };
                            delete next.especificaciones;
                            return next;
                          });
                        }
                      }}
                      placeholder="Notas para cocina o portería (Ej: Sin cebolla, salsas aparte, dejar en portería, timbre 201...)"
                      className={`w-full h-full min-h-[68px] pl-8 pr-3 py-2 bg-white dark:bg-gray-900 border rounded-xl text-xs sm:text-[13px] text-slate-900 dark:text-gray-100 placeholder:text-slate-400 outline-none transition resize-none leading-snug ${
                        !checkoutObsValidation.isValid || checkoutErrors.especificaciones
                          ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-500/15"
                          : checkoutObsValidation.matchedRemovable.length > 0
                            ? "border-emerald-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
                            : "border-slate-200 dark:border-gray-700 focus:border-slate-900 dark:focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5"
                      }`}
                    />
                  </div>
                  {!checkoutObsValidation.isValid && checkoutObsValidation.errorMessage && (
                    <p
                      role="alert"
                      className="mt-1.5 text-[11.5px] font-semibold text-red-600 dark:text-red-400 flex items-start gap-1.5 leading-snug"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{checkoutObsValidation.errorMessage}</span>
                    </p>
                  )}
                  {checkoutObsValidation.isValid && checkoutObsValidation.matchedRemovable.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {checkoutObsValidation.matchedRemovable.map((m) => (
                        <span
                          key={m.idInsumo || m.nombre}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-2 py-0.5 rounded-full"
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
              </div>
            </section>

            {/* ── SECCIÓN 2: MODALIDAD Y DATOS DE ENTREGA ── */}
            <section className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-3.5 sm:p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Modalidad y datos de entrega
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-gray-300 bg-slate-100 dark:bg-gray-800 border border-slate-200/80 dark:border-gray-700 px-2.5 py-1 rounded-full">
                  <Truck className="w-3.5 h-3.5 text-slate-600 dark:text-gray-300" />
                  <span>Entrega a Domicilio</span>
                  <span className="text-slate-400">·</span>
                  <Clock className="w-3 h-3 text-slate-500" />
                  <span>35 - 45 min</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                {/* Dirección de entrega Medellín */}
                <div className="md:col-span-7">
                  <label
                    htmlFor="checkout-direccion-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1"
                  >
                    Dirección de entrega (Medellín){" "}
                    <span className="text-[#d2414c]">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="checkout-direccion-input"
                      type="text"
                      value={checkoutDireccion}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCheckoutDireccion(val);
                        const valDir = validateDireccionMedellin(val, { required: true });
                        if (!valDir.isValid) {
                          setCheckoutErrors((prev) => ({ ...prev, direccion: valDir.error }));
                        } else {
                          setCheckoutErrors((prev) => {
                            const n = { ...prev };
                            delete n.direccion;
                            return n;
                          });
                        }
                      }}
                      className={`w-full pl-9 pr-3.5 py-2.5 bg-white dark:bg-gray-900 border rounded-xl text-sm font-medium text-slate-900 dark:text-gray-100 placeholder:text-slate-400 outline-none transition ${
                        checkoutErrors.direccion ||
                        (checkoutDireccion.trim() && checkoutAddressValidation.status === "invalid")
                          ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-500/10"
                          : checkoutAddressValidation.status === "verified"
                            ? "border-emerald-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/10"
                            : "border-slate-200 dark:border-gray-700 focus:border-slate-900 dark:focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5"
                      }`}
                      placeholder="Ej: Calle 45 # 12-30, Apto 201, El Poblado"
                    />
                  </div>
                  <MedellinAddressStatus
                    status={checkoutAddressValidation.status}
                    error={
                      checkoutErrors.direccion ||
                      (checkoutDireccion.trim() ? checkoutAddressValidation.error : "")
                    }
                    verifiedInfo={checkoutAddressValidation.verifiedInfo}
                    showError={Boolean(
                      checkoutErrors.direccion ||
                        (checkoutDireccion.trim() && checkoutAddressValidation.error)
                    )}
                  />
                </div>

                {/* Aviso sobrio de domicilio por aparte al lado derecho */}
                <div className="md:col-span-5 md:mt-5 p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-gray-800/70 border border-slate-200/90 dark:border-gray-700/80 flex items-start gap-2 text-[11.5px] text-slate-700 dark:text-gray-300">
                  <Info className="w-4 h-4 text-slate-500 dark:text-gray-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">
                    <strong className="font-bold text-slate-900 dark:text-white">
                      Importante sobre el envío:
                    </strong>{" "}
                    El valor del{" "}
                    <strong className="font-bold text-slate-900 dark:text-white">
                      domicilio se paga por aparte
                    </strong>{" "}
                    al domiciliario al recibir tu pedido.
                  </span>
                </div>
              </div>
            </section>

            {/* ── SECCIÓN 3: DATOS DE IDENTIFICACIÓN Y CONTACTO (FILA HORIZONTAL EN XL) ── */}
            <section className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-3.5 sm:p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Datos de identificación y contacto
                  </h2>
                </div>
                {isCheckoutDocLocked && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-[10.5px] font-semibold">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Documento verificado de tu cuenta</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-3 items-start">
                {/* Tipo Documento */}
                <div className="xl:col-span-2">
                  <label
                    htmlFor="checkout-tipodoc-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1"
                  >
                    Tipo Doc. <span className="text-[#d2414c]">*</span>
                  </label>
                  <select
                    id="checkout-tipodoc-select"
                    value={checkoutTipoDoc}
                    disabled={isCheckoutDocLocked}
                    onChange={(e) => {
                      if (isCheckoutDocLocked) return;
                      const newT = e.target.value;
                      setCheckoutTipoDoc(newT);
                      setCheckoutDocumento((prev) => sanitizeDocumento(prev, newT));
                    }}
                    className={`w-full px-2.5 py-2.5 border rounded-xl text-sm font-semibold outline-none transition ${
                      isCheckoutDocLocked
                        ? "bg-slate-100 dark:bg-gray-800/80 border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 cursor-not-allowed"
                        : "bg-white dark:bg-gray-900 border-slate-200 dark:border-gray-700 text-slate-900 dark:text-gray-100 focus:border-slate-900 dark:focus:border-slate-400 cursor-pointer"
                    }`}
                  >
                    <option value="C.C.">C.C.</option>
                    <option value="C.E.">C.E.</option>
                    <option value="T.I.">T.I.</option>
                    <option value="Pasaporte">Pasaporte</option>
                    <option value="PPT">PPT</option>
                    <option value="NIT">NIT</option>
                  </select>
                </div>

                {/* Número de Documento */}
                <div className="xl:col-span-3">
                  <label
                    htmlFor="checkout-documento-input"
                    className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1"
                  >
                    <span className="truncate">
                      N.° Documento <span className="text-[#d2414c]">*</span>
                    </span>
                    {!isCheckoutDocLocked && checkoutDocCheck.status === "checking" && (
                      <Loader2 className="w-3 h-3 animate-spin text-slate-400 shrink-0" />
                    )}
                  </label>
                  <div className="relative">
                    <input
                      id="checkout-documento-input"
                      type="text"
                      inputMode={docConfig.numericOnly ? "numeric" : "text"}
                      value={checkoutDocumento}
                      readOnly={isCheckoutDocLocked}
                      disabled={isCheckoutDocLocked}
                      onChange={(e) => {
                        if (isCheckoutDocLocked) return;
                        const val = sanitizeDocumento(e.target.value, checkoutTipoDoc);
                        setCheckoutDocumento(val);
                        const valRes = validateDocumento(val, checkoutTipoDoc);
                        if (!valRes.isValid) {
                          setCheckoutErrors((prev) => ({ ...prev, documento: valRes.error }));
                        } else {
                          setCheckoutErrors((prev) => {
                            const n = { ...prev };
                            delete n.documento;
                            return n;
                          });
                        }
                      }}
                      className={`w-full px-3 py-2.5 border rounded-xl text-sm font-medium outline-none transition ${
                        isCheckoutDocLocked
                          ? "pr-9 bg-slate-100 dark:bg-gray-800/80 border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 cursor-not-allowed"
                          : checkoutErrors.documento || checkoutDocCheck.status === "conflict"
                            ? "bg-white dark:bg-gray-900 border-red-500 text-slate-900 dark:text-gray-100 focus:border-red-600 focus:ring-2 focus:ring-red-500/10"
                            : checkoutDocCheck.status === "available"
                              ? "bg-white dark:bg-gray-900 border-emerald-500 text-slate-900 dark:text-gray-100 focus:border-emerald-600"
                              : "bg-white dark:bg-gray-900 border-slate-200 dark:border-gray-700 text-slate-900 dark:text-gray-100 focus:border-slate-900 dark:focus:border-slate-400"
                      }`}
                      placeholder="Ej: 1020304050"
                    />
                    {isCheckoutDocLocked && (
                      <Lock
                        className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  {!isCheckoutDocLocked &&
                    (checkoutErrors.documento || checkoutDocCheck.status === "conflict") && (
                      <p className="text-[11px] text-red-600 dark:text-red-400 font-semibold mt-1 flex items-start gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{checkoutErrors.documento || checkoutDocCheck.message}</span>
                      </p>
                    )}
                  {!isCheckoutDocLocked &&
                    !checkoutErrors.documento &&
                    checkoutDocCheck.status === "available" && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Disponible</span>
                      </p>
                    )}
                </div>

                {/* Nombre completo */}
                <div className="xl:col-span-4">
                  <label
                    htmlFor="checkout-nombre-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1"
                  >
                    Nombre del destinatario <span className="text-[#d2414c]">*</span>
                  </label>
                  <input
                    id="checkout-nombre-input"
                    type="text"
                    value={checkoutNombre}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCheckoutNombre(val);
                      const valRes = validateNombre(val, "nombre del destinatario");
                      if (!valRes.isValid) {
                        setCheckoutErrors((prev) => ({ ...prev, nombre: valRes.error }));
                      } else {
                        setCheckoutErrors((prev) => {
                          const n = { ...prev };
                          delete n.nombre;
                          return n;
                        });
                      }
                    }}
                    className={`w-full px-3 py-2.5 bg-white dark:bg-gray-900 border rounded-xl text-sm font-medium text-slate-900 dark:text-gray-100 placeholder:text-slate-400 outline-none transition ${
                      checkoutErrors.nombre
                        ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-500/10"
                        : "border-slate-200 dark:border-gray-700 focus:border-slate-900 dark:focus:border-slate-400"
                    }`}
                    placeholder="Ej: María García"
                  />
                  {checkoutErrors.nombre && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>{checkoutErrors.nombre}</span>
                    </p>
                  )}
                </div>

                {/* Teléfono obligatorio */}
                <div className="xl:col-span-3">
                  <label
                    htmlFor="checkout-telefono-input"
                    className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1"
                  >
                    <span>
                      Teléfono <span className="text-[#d2414c]">*</span>
                    </span>
                    <span className="text-[10.5px] font-normal text-slate-500 dark:text-gray-400">
                      10 o 7 dígitos
                    </span>
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="checkout-telefono-input"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={checkoutTelefono}
                      onChange={(e) => {
                        const val = sanitizeTelefono(e.target.value);
                        setCheckoutTelefono(val);
                        const valRes = validateTelefono(val);
                        if (!valRes.isValid) {
                          setCheckoutErrors((prev) => ({ ...prev, telefono: valRes.error }));
                        } else {
                          setCheckoutErrors((prev) => {
                            const n = { ...prev };
                            delete n.telefono;
                            return n;
                          });
                        }
                      }}
                      className={`w-full pl-9 pr-8 py-2.5 bg-white dark:bg-gray-900 border rounded-xl text-sm font-medium text-slate-900 dark:text-gray-100 placeholder:text-slate-400 outline-none transition ${
                        checkoutErrors.telefono
                          ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-500/10"
                          : validateTelefono(checkoutTelefono).isValid
                            ? "border-emerald-500 focus:border-emerald-600"
                            : "border-slate-200 dark:border-gray-700 focus:border-slate-900 dark:focus:border-slate-400"
                      }`}
                      placeholder="3001234567"
                    />
                    {validateTelefono(checkoutTelefono).isValid && !checkoutErrors.telefono && (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  {checkoutErrors.telefono && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 font-semibold mt-1 flex items-start gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{checkoutErrors.telefono}</span>
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* ── SECCIÓN 4: LEGAL Y PRIVACIDAD ── */}
            <section className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-3.5 sm:p-4 shadow-2xs space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                  4
                </span>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Legal y privacidad
                </h2>
              </div>

              <AceptacionLegalCheckbox
                id="checkout-aceptacion-legal"
                checked={checkoutAceptaTerminos}
                onChange={(val) => {
                  setCheckoutAceptaTerminos(val);
                  if (val) {
                    setCheckoutErrors((prev) => {
                      const n = { ...prev };
                      delete n.terminos;
                      return n;
                    });
                  }
                }}
                error={checkoutErrors.terminos}
                context="checkout"
              />
            </section>

            {/* ── SECCIÓN 5: POLÍTICAS DE DEVOLUCIÓN ANTES DEL PAGO ── */}
            <section className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-3.5 sm:p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                    5
                  </span>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <RotateCcw className="w-4 h-4 text-[#d2414c]" />
                    <span>Políticas de Devolución (Obligatorio para pagar)</span>
                  </h2>
                </div>
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-0.5 rounded-full border border-amber-200/80 dark:border-amber-800/60">
                  Plazo: {politicasDevolucion.MAX_HORAS || 48}h ({politicasDevolucion.MAX_DIAS || 2} días) desde la entrega
                </span>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/50 space-y-2 text-xs sm:text-sm text-slate-700 dark:text-gray-200">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Motivos válidos para solicitar una devolución o cambio de producto:
                </p>
                <ul className="space-y-1.5 pl-1">
                  {(politicasDevolucion.MOTIVOS || ["Comida en mal estado", "Pedido incorrecto"]).map((motivoItem) => {
                    const desc =
                      String(motivoItem).toLowerCase().includes("mal estado")
                        ? "alimentos en descomposición, dañados o fuera de estándar de calidad."
                        : "producto distinto al solicitado, incompleto o con error en preparación.";
                    return (
                      <li key={motivoItem} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-slate-900 dark:text-white">{motivoItem}:</strong> {desc}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-slate-600 dark:text-gray-300 pt-1 border-t border-amber-200/60 dark:border-amber-800/40">
                  <strong>Compensaciones disponibles:</strong> {(politicasDevolucion.RESOLUCIONES || ["Cambio de producto", "Devolución de dinero"]).join(" · ")}.
                </p>
              </div>

              <label
                htmlFor="checkout-aceptacion-devoluciones"
                className={`flex items-start gap-3 px-3.5 py-3 rounded-xl border transition-colors cursor-pointer select-none ${
                  checkoutErrors.politicaDevolucion
                    ? "bg-[#fff7f7] dark:bg-rose-950/25 border-[#e5636b] dark:border-rose-700"
                    : checkoutAceptaPoliticaDevolucion
                      ? "bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/70"
                      : "bg-[#faf8f8] dark:bg-gray-800/50 border-gray-200/85 dark:border-gray-700"
                }`}
              >
                <input
                  id="checkout-aceptacion-devoluciones"
                  type="checkbox"
                  checked={checkoutAceptaPoliticaDevolucion}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setCheckoutAceptaPoliticaDevolucion(val);
                    if (val) {
                      setCheckoutErrors((prev) => {
                        const n = { ...prev };
                        delete n.politicaDevolucion;
                        return n;
                      });
                    }
                  }}
                  className="w-4 h-4 mt-0.5 rounded text-[#d2414c] focus:ring-[#e5636b] accent-[#d2414c] cursor-pointer shrink-0"
                />
                <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-gray-200 leading-snug">
                  Confirmo que conozco los motivos válidos y <strong className="text-slate-900 dark:text-white">acepto las Políticas de Devolución</strong> de Chazin Food para habilitar el pago de mi pedido. <span className="text-[#d2414c] font-bold">*</span>
                </span>
              </label>

              {checkoutErrors.politicaDevolucion && (
                <p className="text-xs text-red-600 dark:text-red-400 font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{checkoutErrors.politicaDevolucion}</span>
                </p>
              )}
            </section>

            {/* ── ALERTA DE STOCK COMPARTIDO (HTTP 409) DEBAJO DE LEGAL Y PRIVACIDAD ── */}
            {stockConflictAlert && (
              <section
                ref={stockConflictRef}
                role="alert"
                className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/90 dark:border-amber-700/60 p-4 sm:p-5 shadow-2xs space-y-3 text-xs animate-in fade-in duration-200"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-extrabold text-amber-950 dark:text-amber-100 leading-snug">
                      Stock insuficiente por ingredientes compartidos
                    </h3>
                    <p className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-snug">
                      Varios platos de tu pedido usan los mismos ingredientes frescos. Al sumarlos superan el inventario disponible actual:
                    </p>
                  </div>
                </div>

                {Array.isArray(stockConflictAlert.conflicts) && stockConflictAlert.conflicts.length > 0 && (
                  <ul className="space-y-1.5 max-h-60 overflow-y-auto pr-1 scrollbar-thin">
                    {stockConflictAlert.conflicts.map((c, idx) => (
                      <li
                        key={`${c.idInsumo || idx}-${c.insumoNombre}`}
                        className="text-xs px-3 py-2 rounded-xl bg-white/90 dark:bg-gray-900/70 border border-amber-200/80 dark:border-amber-800/50 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 dark:text-gray-100 truncate">
                            {c.insumoNombre}
                          </span>
                          {c.stockVigente !== null && c.requerido !== null ? (
                            <span className="shrink-0 tabular-nums font-semibold text-amber-800 dark:text-amber-300">
                              Disp: {Number(c.stockVigente.toFixed(2))} {c.unidad} · Req: {Number(c.requerido.toFixed(2))} {c.unidad}
                            </span>
                          ) : (
                            <span className="shrink-0 font-semibold text-amber-800 dark:text-amber-300">
                              Agotado
                            </span>
                          )}
                        </div>
                        {Array.isArray(c.productos) && c.productos.length > 0 && (
                          <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-snug">
                            <span className="font-semibold text-amber-900/90 dark:text-amber-300/90">
                              Productos afectados ({c.productos.length}):{" "}
                            </span>
                            {c.productos.join(", ")}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex flex-wrap gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={isAdjustingStock}
                    onClick={handleAutoAdjustCartStock}
                    className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
                  >
                    {isAdjustingStock ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Ajustando...</span>
                      </>
                    ) : (
                      <span>Ajustar carrito al stock real</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`${homePath}?openCart=1&stockConflict=1`)}
                    className="py-2.5 px-4 rounded-xl bg-white dark:bg-gray-800 hover:bg-amber-100/70 dark:hover:bg-gray-700 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-bold text-xs transition cursor-pointer"
                  >
                    Editar carrito
                  </button>
                </div>
              </section>
            )}
          </div>

          {/* ══════════════════════════════════════════════════════════════════
              COLUMNA DERECHA (LG: 5 COLS, AMPLIA HACIA LA DERECHA Y STICKY)
             ══════════════════════════════════════════════════════════════════ */}
          <aside
            aria-label="Resumen financiero y pago"
            className="lg:col-span-5 lg:sticky lg:top-[68px]"
          >
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 shadow-xs overflow-hidden lg:max-h-[calc(100dvh-84px)] lg:flex lg:flex-col">
              {/* Header compacto del resumen */}
              <div className="px-4 py-3 border-b border-slate-100 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <ShoppingBag className="w-4 h-4 text-slate-600 dark:text-gray-400 shrink-0" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    Resumen del pedido
                  </h2>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 tabular-nums shrink-0">
                    {totalUnits}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`${homePath}?openCart=1`)}
                  className="text-xs font-semibold text-slate-600 hover:text-[#d2414c] dark:text-gray-400 dark:hover:text-red-400 transition cursor-pointer shrink-0"
                >
                  Editar
                </button>
              </div>

              {/* Listado compacto scrolleable internamente si hay muchos ítems */}
              <div className="px-4 divide-y divide-slate-100 dark:divide-gray-800 max-h-[260px] lg:max-h-none lg:flex-1 lg:min-h-[110px] overflow-y-auto scrollbar-thin">
                {cart.map((item, idx) => {
                  const lineKey = item.uiLineId || item.cartItemId || `${item.id}-${idx}`;
                  const displayName = sanitizeBrandProductName(item.nombre);
                  const currentAdds = Array.isArray(item.adiciones) ? item.adiciones : [];
                  const addsUnit = currentAdds.reduce(
                    (s, a) => s + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
                    0
                  );
                  const lineSubtotal =
                    ((Number(item.precio) || 0) + addsUnit) * Number(item.cantidad || 1);
                  const hasImg =
                    typeof item.imagen === "string" &&
                    (item.imagen.startsWith("http") ||
                      item.imagen.startsWith("/") ||
                      item.imagen.startsWith("data:"));
                  const optImg = hasImg ? getOptimizedImageUrl(item.imagen, 88) : "";
                  const removedIngs = Array.isArray(item.ingredientesRemovidos)
                    ? item.ingredientesRemovidos
                    : [];

                  const isDrinkImg =
                    Boolean(item.esBebida) ||
                    /gaseosa|coca|pepsi|postob|sprite|quatro|cuatro|agua|cristal/i.test(
                      displayName
                    );

                  return (
                    <div key={lineKey} className="py-2.5 flex items-start gap-2.5">
                      {optImg ? (
                        <div
                          className={`w-10 h-10 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 overflow-hidden shrink-0 flex items-center justify-center ${
                            isDrinkImg ? "p-1" : ""
                          }`}
                        >
                          <img
                            src={optImg}
                            alt={displayName}
                            width="40"
                            height="40"
                            loading="lazy"
                            decoding="async"
                            className={`w-full h-full ${
                              isDrinkImg ? "object-contain" : "object-cover"
                            }`}
                          />
                        </div>
                      ) : (
                        <FoodIconBadge name={displayName} size="sm" className="shrink-0 mt-0.5" />
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 dark:text-gray-100 leading-snug break-words">
                            <span className="text-slate-500 dark:text-gray-400 font-extrabold mr-1 tabular-nums">
                              {item.cantidad}x
                            </span>
                            {displayName}
                          </p>
                          <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                            {formatCOP(lineSubtotal)}
                          </span>
                        </div>

                        {Boolean(item.splitUnitId) && (
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300">
                            <Split className="w-2.5 h-2.5" />
                            <span>Unidad separada</span>
                          </span>
                        )}

                        {currentAdds.length > 0 && (
                          <ul className="mt-0.5 space-y-0.2">
                            {currentAdds.map((ad, aIdx) => {
                              const adQty = Number(ad.cantidad || 1);
                              const uMeta = resolveAdicionUnitMeta(ad, adQty, item);
                              return (
                                <li
                                  key={`${ad.idAdicion || ad.id || aIdx}`}
                                  className="text-[11px] text-slate-600 dark:text-gray-400 leading-snug"
                                >
                                  + {uMeta.formattedQty} · {ad.nombre}{" "}
                                  <span className="tabular-nums text-slate-500">
                                    ({formatCOP(Number(ad.precio || 0) * adQty)})
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        {removedIngs.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-gray-400 leading-snug">
                            Sin {removedIngs.map((i) => String(i).toLowerCase()).join(", ")}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desglose financiero y botón Wompi siempre visibles */}
              <div className="p-4 bg-slate-50/70 dark:bg-gray-900 border-t border-slate-200/80 dark:border-gray-800 space-y-3 shrink-0">
                <div className="space-y-1.5 text-xs sm:text-[13px]">
                  {promoSavingsTotal > 0 ? (
                    <>
                      <div className="flex justify-between items-center text-slate-600 dark:text-gray-400">
                        <span>
                          Precio regular ({totalUnits} {totalUnits === 1 ? "producto" : "productos"})
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-gray-300 tabular-nums">
                          {formatCOP(clientSubtotal + promoSavingsTotal)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-emerald-700 dark:text-emerald-400 font-medium">
                        <span>Descuento por eventos</span>
                        <span className="font-semibold tabular-nums">
                          -{formatCOP(promoSavingsTotal)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-700 dark:text-gray-300 pt-1 border-t border-slate-200/70 dark:border-gray-800/80">
                        <span className="font-semibold">Subtotal</span>
                        <span className="font-bold text-slate-900 dark:text-gray-100 tabular-nums">
                          {formatCOP(clientSubtotal)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between items-center text-slate-600 dark:text-gray-400">
                      <span>
                        Subtotal ({totalUnits} {totalUnits === 1 ? "producto" : "productos"})
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-gray-100 tabular-nums">
                        {formatCOP(clientSubtotal)}
                      </span>
                    </div>
                  )}

                  {discountPercent > 0 && (
                    <div className="flex justify-between items-center text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/35 px-2.5 py-1.5 rounded-xl border border-emerald-200/70 dark:border-emerald-800/50">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Descuento Fidelidad ({discountPercent}%)</span>
                      </span>
                      <span className="font-bold tabular-nums">
                        -{formatCOP(clientDiscountMonto)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center text-slate-600 dark:text-gray-400">
                    <span>Costo de domicilio</span>
                    <span className="font-semibold text-slate-800 dark:text-gray-200">
                      Se paga por aparte
                    </span>
                  </div>

                  <div className="pt-2.5 mt-1 border-t border-slate-200/90 dark:border-gray-800 flex justify-between items-baseline">
                    <div>
                      <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white block">
                        Total a pagar
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-gray-400">
                        Sin IVA · El domicilio se paga por aparte
                      </span>
                    </div>
                    <span className="text-xl sm:text-2xl font-black text-[#d2414c] dark:text-red-400 tabular-nums tracking-tight">
                      {formatCOP(totalCheckout)}
                    </span>
                  </div>
                </div>

                {/* Nota sobria y compacta de pasarela Wompi */}
                <div className="px-3 py-2 rounded-xl bg-white dark:bg-gray-800/70 border border-slate-200/80 dark:border-gray-700/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-bold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                      <span>Wompi (Bancolombia)</span>
                    </span>
                    <span className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      <span>SSL</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {["Nequi", "PSE", "Bancolombia", "Tarjetas C/D"].map((method) => (
                      <span
                        key={method}
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-gray-900 text-slate-600 dark:text-gray-300 border border-slate-200/70 dark:border-gray-700"
                      >
                        {method}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Botón principal de pago con Wompi (o ajuste contextual cuando existe conflicto de stock compartido) */}
                <div className="space-y-1.5">
                  {stockConflictAlert ? (
                    <>
                      <button
                        type="button"
                        disabled={isAdjustingStock}
                        onClick={handleAutoAdjustCartStock}
                        className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {isAdjustingStock ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Ajustando pedido al stock real...</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Ajustar pedido al stock real para pagar</span>
                          </>
                        )}
                      </button>

                      <p
                        role="status"
                        className="text-[11px] text-amber-800 dark:text-amber-300 text-center leading-snug font-medium"
                      >
                        Pago pausado por stock compartido ·{" "}
                        <button
                          type="button"
                          onClick={() => navigate(`${homePath}?openCart=1&stockConflict=1`)}
                          className="font-bold underline hover:text-amber-950 dark:hover:text-amber-100 cursor-pointer"
                        >
                          Editar carrito
                        </button>
                      </p>
                    </>
                  ) : (
                    <>
                      <button
                        type="submit"
                        disabled={!formReadiness.isReady || isProcessingWompi}
                        className="w-full py-3 px-4 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white font-extrabold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] disabled:bg-slate-300 dark:disabled:bg-gray-800 disabled:text-slate-500 dark:disabled:text-gray-500 disabled:shadow-none disabled:cursor-not-allowed"
                      >
                        {isProcessingWompi ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Conectando con Wompi...</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-4 h-4" />
                            <span>
                              Pagar con Wompi en Línea ({formatCOP(totalCheckout)} COP)
                            </span>
                          </>
                        )}
                      </button>

                      {!formReadiness.isReady && formReadiness.missing.length > 0 && (
                        <p
                          role="status"
                          className="text-[11px] text-slate-500 dark:text-gray-400 text-center leading-snug"
                        >
                          Completa:{" "}
                          <span className="font-semibold text-slate-700 dark:text-gray-300">
                            {formReadiness.missing.join(", ")}
                          </span>
                          .
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </aside>
        </form>
      </main>

      {/* Modal de autenticación si el cliente llegó sin sesión */}
      {showAuthModal && !isAuthenticated && (
        <Suspense fallback={null}>
          <ClienteAuthModal
            isOpen={showAuthModal}
            onClose={() => {
              setShowAuthModal(false);
              navigate(`${homePath}?openCart=1`);
            }}
            onSuccess={() => {
              setShowAuthModal(false);
            }}
            totalItems={totalUnits}
            cartTotal={clientSubtotal}
            initialView="choice"
          />
        </Suspense>
      )}
    </div>
  );
}

export default ClienteCheckout;

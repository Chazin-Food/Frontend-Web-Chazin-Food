import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LogOut,
  ChefHat,
  Clock,
  CheckCircle2,
  AlertCircle,
  User,
  Sun,
  Moon,
  BookOpen,
  X,
  Search,
  RefreshCw,
  Flame,
  UtensilsCrossed,
  Bike,
  RotateCcw,
  CheckCheck,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  List,
  LayoutGrid,
  Check,
  PanelRightOpen,
  PanelRightClose,
  WifiOff,
  Undo2,
  HelpCircle,
  ShoppingBag,
  ClipboardList
} from "lucide-react";
import { matchesSmartSearch, extractKitchenSearchTokens } from "@/shared/utils/searchUtils";
import { doesTermMatchInsumo } from "@/shared/utils/observationInsumoUtils";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { userHasClienteRole } from "@/shared/utils/userRoleUtils";
import { useDarkMode } from "@/shared/hooks/useDarkMode";
import { loadPrefs, savePref } from "@/shared/utils/secureStorage";
import { useNotifications } from "@/shared/hooks/useNotifications";
import logoImg from "@/shared/assets/logo_optimized.webp";
import { produccionService } from "@/features/produccion/servicios/produccionService";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { ChazinLoader } from "@/shared/components/ui/LoadingSpinner";
import { HistorialComandasLista } from "../componentes/HistorialComandasLista";
import { TotalizadorCocina } from "../componentes/TotalizadorCocina";
import { KdsOrderCard } from "../componentes/KdsOrderCard";
import { RecetaSlideOver } from "../componentes/RecetaSlideOver";
import {
  sortOrdersFIFO,
  distributeOrdersIntoFifoColumns,
  resolveOrderChannelInfo,
  getKdsBatchKey,
  dedupeSpecifications
} from "../utils/kdsUtils";
import {
  formatColombiaDate,
  resolveOrderTimings,
  recordLocalOrderTransition
} from "@/features/produccion/utils/tiempoProduccionUtils";

const MiPerfilModal = lazy(() =>
  import("@/shared/components/profile/MiPerfilModal").then((m) => ({ default: m.MiPerfilModal }))
);
const VerOrdenModal = lazy(() =>
  import("@/features/produccion/componentes/VerOrdenModal").then((m) => ({ default: m.VerOrdenModal }))
);
const AyudaEnLineaModal = lazy(() =>
  import("@/shared/components/ui/AyudaEnLineaModal").then((m) => ({ default: m.AyudaEnLineaModal }))
);

const CHECKED_STORAGE_KEY = "kds_checked_items_v1";

/**
 * Campana sintetizada Web Audio para alertas de nuevas comandas (sin archivos externos)
 */
function playKitchenDing() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(587.33, ctx.currentTime);
    gain1.gain.setValueAtTime(0.2, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(ctx.currentTime);
    osc1.stop(ctx.currentTime + 0.35);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain2.gain.setValueAtTime(0.25, ctx.currentTime + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(ctx.currentTime + 0.12);
    osc2.stop(ctx.currentTime + 0.65);
  } catch (e) {
    console.warn("Audio chime no pudo reproducirse por política de interacción:", e);
  }
}

/**
 * Determina si una comanda pertenece a un día calendario anterior (America/Bogota)
 */
function isOrderFromPastDays(order) {
  const rawDate = order.fechaVenta || order.fecha;
  if (!rawDate) return false;
  const orderColDate = formatColombiaDate(rawDate);
  const todayColDate = formatColombiaDate(new Date());
  return Boolean(orderColDate && todayColDate && orderColDate < todayColDate);
}

function loadCheckedItemsSession() {
  try {
    const raw = sessionStorage.getItem(CHECKED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function CocineroDashboard() {
  const { user, logout } = useAuth();
  const canShopAsCliente = userHasClienteRole(user);
  const [darkMode, toggleDarkMode] = useDarkMode();
  const { success, error: notifyError, confirmAction, confirmLogout } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [perfilOpen, setPerfilOpen] = useState(false);
  const [ayudaOpen, setAyudaOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("abrirPerfil") === "1") {
      setPerfilOpen(true);
      params.delete("abrirPerfil");
      const nextSearch = params.toString();
      navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ""}`, { replace: true });
    }
  }, [location.search, location.pathname, navigate]);

  // ── Estado principal de datos y sincronización ──
  const [pedidos, setPedidos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // ── Navegación & Filtros operativos KDS ──
  const [vistaPrincipal, setVistaPrincipal] = useState("tablero"); // "tablero" | "historial"
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [filtroCanal, setFiltroCanal] = useState("todos"); // "todos" | "mesa" | "domicilio"
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroProductoBatch, setFiltroProductoBatch] = useState(null); // { key, label } | null
  const [soloCocinaCaliente, setSoloCocinaCaliente] = useState(() => {
    const prefs = loadPrefs();
    return Boolean(prefs.kdsSoloCocina);
  });
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1440
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ── Preferencias ergonómicas de estación KDS ──
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const prefs = loadPrefs();
    return prefs.kdsSound !== undefined ? Boolean(prefs.kdsSound) : true;
  });
  const [autoFadeSegundos, setAutoFadeSegundos] = useState(() => {
    const prefs = loadPrefs();
    return prefs.kdsAutoFadeSec !== undefined ? Number(prefs.kdsAutoFadeSec) : 0;
  });
  const [railCollapsed, setRailCollapsed] = useState(() => {
    const prefs = loadPrefs();
    return Boolean(prefs.kdsRailCollapsed);
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Menú popover de configuración (evita saturar el header)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const handlePointerDown = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setSettingsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setSettingsOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [settingsOpen]);

  // ── Checklist táctil por platillo (persistido en sessionStorage) ──
  const [checkedItemsByOrder, setCheckedItemsByOrder] = useState(loadCheckedItemsSession);

  useEffect(() => {
    try {
      sessionStorage.setItem(CHECKED_STORAGE_KEY, JSON.stringify(checkedItemsByOrder));
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [checkedItemsByOrder]);

  const handleToggleItemCheck = useCallback((orderId, itemIdx) => {
    const key = String(orderId);
    setCheckedItemsByOrder((prev) => {
      const orderMap = { ...(prev[key] || {}) };
      if (orderMap[itemIdx]) {
        delete orderMap[itemIdx];
      } else {
        orderMap[itemIdx] = true;
      }
      return { ...prev, [key]: orderMap };
    });
  }, []);

  const clearOrderChecklist = useCallback((orderId) => {
    const key = String(orderId);
    setCheckedItemsByOrder((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  // ── Temporizadores de auto-archivo en estado Listo ──
  const readyTimestamps = useRef({});
  const pausedAtRef = useRef({});
  const [pausedOrderIds, setPausedOrderIds] = useState({});
  const [fadingOrders, setFadingOrders] = useState({});

  // ── Toast flotante de Deshacer (Undo 6 segundos para acciones 1-toque) ──
  const [undoAction, setUndoAction] = useState(null);
  const undoTimerRef = useRef(null);

  const showUndoToast = useCallback((payload) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoAction(payload);
    undoTimerRef.current = setTimeout(() => {
      setUndoAction(null);
      undoTimerRef.current = null;
    }, 6000);
  }, []);

  const dismissUndoToast = useCallback(() => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = null;
    setUndoAction(null);
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  // ── Modal Panorámico de Recetas y Gramajes + Modal de Detalle ──
  const [recetaDrawerOpen, setRecetaDrawerOpen] = useState(false);
  const [recetaDrawerMode, setRecetaDrawerMode] = useState("recipe"); // "recipe" | "catalog"
  const [pedidoReceta, setPedidoReceta] = useState(null);
  const [productoSeleccionado, setProductoSeleccionado] = useState(null);
  const [modalRecetaData, setModalRecetaData] = useState(null);
  const [loadingReceta, setLoadingReceta] = useState(false);
  const [ordenDetalleId, setOrdenDetalleId] = useState(null);
  const [ordenDetalleFallback, setOrdenDetalleFallback] = useState(null);
  const [ordenDetalleDishIdx, setOrdenDetalleDishIdx] = useState(null);

  // Reloj vivo cada segundo (alimenta cronómetros MM:SS y reloj de cabecera)
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Sincronizar estado de pantalla completa si el usuario presiona Esc
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
    setSettingsOpen(false);
  };

  const handleSoundToggle = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    savePref("kdsSound", next);
    if (next) playKitchenDing();
  };

  const handleAutoFadeConfigChange = (seconds) => {
    setAutoFadeSegundos(seconds);
    savePref("kdsAutoFadeSec", seconds);
  };

  const handleToggleSoloCocina = () => {
    const next = !soloCocinaCaliente;
    setSoloCocinaCaliente(next);
    savePref("kdsSoloCocina", next);
  };

  const handleToggleRailCollapse = () => {
    const next = !railCollapsed;
    setRailCollapsed(next);
    savePref("kdsRailCollapsed", next);
  };

  // ── Polling resiliente (anti-solapamiento, backoff ante errores y pausa en pestaña oculta) ──
  const isFetchingPedidosRef = useRef(false);
  const consecutiveFailuresRef = useRef(0);
  const fetchPedidos = useCallback(
    async (isSilent = false) => {
      if (isSilent && (isFetchingPedidosRef.current || (typeof document !== "undefined" && document.hidden))) {
        return;
      }
      isFetchingPedidosRef.current = true;
      try {
        if (!isSilent) setLoading(true);
        else setRefreshing(true);

        const data = await produccionService.getOrdenes();
        const list = Array.isArray(data) ? data : data?.data || [];
        setPedidos(list);
        consecutiveFailuresRef.current = 0;
        setSyncError(false);
      } catch (err) {
        consecutiveFailuresRef.current = Math.min(consecutiveFailuresRef.current + 1, 3);
        setSyncError(true);
        if (!isSilent) {
          console.error("Error al cargar pedidos en CocineroDashboard:", err);
          notifyError("Error", "No se pudieron sincronizar los pedidos con el servidor");
        } else if (consecutiveFailuresRef.current === 1) {
          console.warn("Sincronización en segundo plano diferida:", err.message);
        }
      } finally {
        isFetchingPedidosRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [notifyError]
  );

  useEffect(() => {
    let active = true;
    let timerId = null;

    const scheduleNext = () => {
      if (!active) return;
      const delayMs = 20000 * Math.min(3, 1 + consecutiveFailuresRef.current);
      timerId = setTimeout(async () => {
        if (!active) return;
        await fetchPedidos(true);
        scheduleNext();
      }, delayMs);
    };

    fetchPedidos().finally(() => {
      scheduleNext();
    });

    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [fetchPedidos]);

  // Alerta sonora cuando llegan nuevas comandas
  const prevOrdersCountRef = useRef(0);
  useEffect(() => {
    if (prevOrdersCountRef.current > 0 && pedidos.length > prevOrdersCountRef.current) {
      if (soundEnabled) {
        playKitchenDing();
      }
    }
    prevOrdersCountRef.current = pedidos.length;
  }, [pedidos.length, soundEnabled]);

  // ── Cambio de estado (1 toque con Undo en flujo activo; confirmación en reapertura desde Historial) ──
  const cambiarEstado = useCallback(
    async (id, nuevoEstado, options = {}) => {
      const pedObj = pedidos.find((p) => String(p.id) === String(id) || String(p.idVenta) === String(id));
      const prevEstado = pedObj?.estado || "En Cola";
      const codigo = pedObj?.codigo || `VEN-${String(id).padStart(4, "0")}`;

      if (!options.oneTap && !options.silentConfirm) {
        const confirmed = await confirmAction(
          "¿Actualizar comanda?",
          `¿Deseas marcar la comanda ${codigo} como "${nuevoEstado}"?`
        );
        if (!confirmed) return;
      }

      // Actualización optimista inmediata para máxima agilidad en cocina
      const prevSnapshot = pedObj ? { ...pedObj } : null;
      const normalizedDeliveryState =
        nuevoEstado === "En Preparación"
          ? "PREPARANDO"
          : nuevoEstado === "Listo"
            ? "LISTO"
            : nuevoEstado === "En Cola" || nuevoEstado === "Pendiente"
              ? "PENDIENTE"
              : nuevoEstado.toUpperCase();

      setPedidos((prev) =>
        prev.map((p) =>
          String(p.id) === String(id) || String(p.idVenta) === String(id)
            ? {
                ...p,
                estado: nuevoEstado,
                estadoEntrega: normalizedDeliveryState,
                ...(nuevoEstado === "En Preparación" && !p.fechaInicioPreparacion
                  ? { fechaInicioPreparacion: new Date().toISOString() }
                  : {})
              }
            : p
        )
      );

      if (nuevoEstado === "Listo") {
        readyTimestamps.current[id] = Date.now();
        clearOrderChecklist(id);
      } else {
        delete readyTimestamps.current[id];
      }

      try {
        recordLocalOrderTransition(id, nuevoEstado, pedObj);
        await produccionService.updateEstadoOrden(id, nuevoEstado);

        if (options.oneTap && !options.isUndo) {
          showUndoToast({
            orderId: id,
            codigo,
            prevEstado,
            nextEstado: nuevoEstado
          });
        } else if (!options.isUndo && !options.silentToast) {
          success("Estado actualizado", `Comanda ${codigo} marcada como "${nuevoEstado}"`);
        }

        fetchPedidos(true);
      } catch (err) {
        // Revertir estado optimista si falló el servidor
        if (prevSnapshot) {
          setPedidos((prev) =>
            prev.map((p) =>
              String(p.id) === String(id) || String(p.idVenta) === String(id) ? prevSnapshot : p
            )
          );
        }
        notifyError("Error", err?.message || "No se pudo actualizar el estado");
      }
    },
    [pedidos, confirmAction, clearOrderChecklist, showUndoToast, success, fetchPedidos, notifyError]
  );

  // Reabrir comanda desde Historial con confirmación rápida y clara
  const handleReabrirComanda = useCallback(
    async (id) => {
      const pedObj = pedidos.find(
        (p) => String(p.id) === String(id) || String(p.idVenta) === String(id)
      );
      const codigo = pedObj?.codigo || `VEN-${String(id).padStart(4, "0")}`;
      const confirmed = await confirmAction(
        "¿Devolver comanda al tablero?",
        `¿Devolver comanda ${codigo} al tablero de cocina?`,
        "Sí, devolver a cocina"
      );
      if (!confirmed) return;
      await cambiarEstado(id, "En Preparación", { silentConfirm: true });
    },
    [pedidos, confirmAction, cambiarEstado]
  );

  // ── Despachar / Entregar Comanda (Ficha SENA 3209616: Domicilio → Despachado, Local → Entregado) ──
  const despacharOrden = useCallback(
    async (orderId, options = {}) => {
      const targetObj = pedidos.find(
        (p) => String(p.id) === String(orderId) || String(p.idVenta) === String(orderId)
      );
      const codigo = targetObj?.codigo || `VEN-${String(orderId).padStart(4, "0")}`;
      const prevEstado = targetObj?.estado || "Listo";

      setFadingOrders((prev) => ({ ...prev, [orderId]: true }));

      setTimeout(async () => {
        try {
          const rawEntrega = `${targetObj?.tipoEntrega || ""} ${targetObj?.tipoVenta || ""} ${targetObj?.mesa || ""}`.toLowerCase();
          const esDomicilio =
            rawEntrega.includes("domicilio") || String(targetObj?.origen || "").toUpperCase() === "ONLINE";
          const targetEstado = esDomicilio ? "Despachado" : "Entregado";

          recordLocalOrderTransition(orderId, targetEstado, targetObj);
          await produccionService.updateEstadoOrden(orderId, targetEstado);

          setPedidos((prev) =>
            prev.map((p) =>
              String(p.id) === String(orderId) || String(p.idVenta) === String(orderId)
                ? {
                    ...p,
                    estado: targetEstado,
                    estadoEntrega: esDomicilio ? "DESPACHADO" : "ENTREGADO",
                    estadoCocina: esDomicilio ? "DESPACHADO" : "ENTREGADO"
                  }
                : p
            )
          );
          delete readyTimestamps.current[orderId];
          clearOrderChecklist(orderId);

          if (!options.silent) {
            showUndoToast({
              orderId,
              codigo,
              prevEstado,
              nextEstado: targetEstado
            });
          }
        } catch (err) {
          notifyError("Error", err?.message || "No se pudo despachar la comanda");
        } finally {
          setFadingOrders((prev) => {
            const next = { ...prev };
            delete next[orderId];
            return next;
          });
        }
      }, 320);
    },
    [pedidos, clearOrderChecklist, showUndoToast, notifyError]
  );

  // Despachar en lote todas las comandas listas
  const despacharTodasLasListas = async () => {
    const listos = pedidos.filter(
      (p) => (p.estado === "Listo" || p.estadoEntrega === "LISTO") && !isOrderFromPastDays(p)
    );
    if (listos.length === 0) return;

    const confirmed = await confirmAction(
      "¿Despachar todas las listas?",
      `¿Deseas archivar ${listos.length} comanda(s) listas y enviarlas al historial?`
    );
    if (!confirmed) return;

    for (const p of listos) {
      const orderId = p.id || p.idVenta;
      await despacharOrden(orderId, { silent: true });
    }
    success("Comandas despachadas", `${listos.length} comanda(s) listas enviadas al historial`);
  };

  // Pausar / reanudar cuenta regresiva de auto-archivo
  const togglePauseCountdown = useCallback(
    (orderId) => {
      const isCurrentlyPaused = Boolean(pausedOrderIds[orderId]);
      if (!isCurrentlyPaused) {
        pausedAtRef.current[orderId] = Date.now();
      } else {
        const pausedAt = pausedAtRef.current[orderId];
        if (pausedAt && readyTimestamps.current[orderId]) {
          readyTimestamps.current[orderId] += Date.now() - pausedAt;
        }
        delete pausedAtRef.current[orderId];
      }
      setPausedOrderIds((prev) => ({
        ...prev,
        [orderId]: !isCurrentlyPaused
      }));
    },
    [pausedOrderIds]
  );

  // Auto-fade para comandas listas si el cocinero configuró temporizador
  useEffect(() => {
    if (autoFadeSegundos <= 0) return;

    for (const p of pedidos) {
      const orderId = p.id || p.idVenta;
      const isListo = p.estado === "Listo" || p.estadoEntrega === "LISTO";
      if (!isListo) continue;
      if (isOrderFromPastDays(p)) continue;
      if (pausedOrderIds[orderId]) continue;
      if (fadingOrders[orderId]) continue;

      if (!readyTimestamps.current[orderId]) {
        readyTimestamps.current[orderId] = nowMs;
        continue;
      }

      const elapsedSec = (nowMs - readyTimestamps.current[orderId]) / 1000;
      if (elapsedSec >= autoFadeSegundos) {
        despacharOrden(orderId, { silent: true });
      }
    }
  }, [nowMs, autoFadeSegundos, pausedOrderIds, fadingOrders, pedidos, despacharOrden]);

  // ── Abrir Modal Panorámico de Receta y Gramajes en 1 toque ──
  const verReceta = useCallback(async (pedido, producto, options = {}) => {
    setPedidoReceta(pedido || null);
    setProductoSeleccionado(producto);
    setRecetaDrawerMode(options.keepCatalog ? "catalog" : "recipe");
    setRecetaDrawerOpen(true);
    setLoadingReceta(true);

    if (producto?.receta && Array.isArray(producto.receta.ingredientes) && producto.receta.ingredientes.length > 0) {
      setModalRecetaData({
        ...producto.receta,
        especificaciones: dedupeSpecifications(
          producto.varianteEspecificaciones,
          producto.receta.especificaciones,
          producto.especificacionesProducto
        )
      });
      setLoadingReceta(false);
      return;
    }

    try {
      let ft = null;
      if (producto?.idVariante && !producto?.esVarianteBase) {
        ft = await fichasTecnicasService.getFichaByVariante(producto.idVariante).catch(() => null);
      }
      const prodId = producto?.idProducto || producto?.idVariante || producto?.id;
      if ((!ft || (!ft.detalles && !ft.procedimiento && !ft.idFichaTecnica)) && prodId) {
        ft = await fichasTecnicasService.getFichaByProducto(prodId);
      }

      if (ft && (ft.detalles || ft.procedimiento || ft.idFichaTecnica)) {
        const rawPasos = ft.procedimiento || ft.descripcion || "";
        const pasos = rawPasos
          ? rawPasos
              .split("\n")
              .map((p) => p.trim())
              .filter(Boolean)
          : producto?.receta?.pasos?.length
            ? producto.receta.pasos
            : ["Preparar los ingredientes según porciones", "Cocinar y servir caliente"];

        const combinedSpecs = dedupeSpecifications(
          producto?.varianteEspecificaciones,
          ft.especificaciones,
          producto?.especificacionesProducto,
          producto?.receta?.especificaciones
        );

        setModalRecetaData({
          idFichaTecnica: ft.idFichaTecnica,
          idProducto: ft.idProducto,
          idVariante: !producto?.esVarianteBase ? producto?.idVariante || null : null,
          tiempoPreparacion: ft.tiempoPreparacion
            ? `${ft.tiempoPreparacion} min`
            : producto?.receta?.tiempoPreparacion || "12 min",
          rendimiento: ft.rendimiento || producto?.receta?.rendimiento || "1 porción",
          especificaciones: combinedSpecs || "",
          ingredientes: (ft.detalles || []).map((d) => {
            const ingNombre = d.insumo?.nombre || d.nombreInsumo || `Insumo #${d.idInsumo}`;
            const removedArr = Array.isArray(producto?.ingredientesRemovidos)
              ? producto.ingredientesRemovidos
              : [];
            const isOmitido = removedArr.some((rem) => doesTermMatchInsumo(rem, ingNombre));
            return {
              idInsumo: d.idInsumo,
              nombre: ingNombre,
              cantidad: `${d.cantidad || 1} ${d.unidadMedida || d.insumo?.unidadMedida || "und"}`,
              omitido: isOmitido,
              tipo: isOmitido ? "REMOVIDO_CLIENTE" : "BASE"
            };
          }),
          pasos
        });
        return;
      }

      setModalRecetaData(
        producto?.receta || {
          tiempoPreparacion: "10-15 min",
          rendimiento: "1 porción",
          especificaciones:
            dedupeSpecifications(producto?.varianteEspecificaciones, producto?.especificacionesProducto) ||
            "Preparación estándar de la casa",
          ingredientes: [{ nombre: "Ingredientes del platillo", cantidad: "1 porción estándar" }],
          pasos: ["Revisar ingredientes y adiciones", "Preparar en cocina según comanda", "Emplatar caliente y servir"]
        }
      );
    } catch (err) {
      console.warn("No se pudo cargar ficha técnica del producto:", err);
      setModalRecetaData(
        producto?.receta || {
          tiempoPreparacion: "10-15 min",
          rendimiento: "1 porción",
          ingredientes: [{ nombre: "Ingredientes estándar", cantidad: "1 porción" }],
          pasos: ["Preparar en cocina según orden de comanda"]
        }
      );
    } finally {
      setLoadingReceta(false);
    }
  }, []);

  const handleOpenRecetarioCatalog = () => {
    setPedidoReceta(null);
    setProductoSeleccionado(null);
    setModalRecetaData(null);
    setRecetaDrawerMode("catalog");
    setRecetaDrawerOpen(true);
  };

  const handleCloseRecetaDrawer = useCallback(() => {
    setRecetaDrawerOpen(false);
  }, []);

  const handleOpenDetalle = useCallback((pedido, initialIdx = null) => {
    setOrdenDetalleId(pedido.id || pedido.idVenta);
    setOrdenDetalleFallback(pedido);
    setOrdenDetalleDishIdx(initialIdx);
  }, []);

  // 1 solo clic desde cualquier comanda (botón ojo o botón receta de un plato):
  // abre el modal todo-en-uno con comanda + gramajes + receta paso a paso del plato seleccionado.
  const handleOpenOrderDishRecipe = useCallback(
    (pedido, producto) => {
      if (pedido) {
        const list = Array.isArray(pedido.productos) ? pedido.productos : [];
        const matchIdx = list.indexOf(producto);
        handleOpenDetalle(pedido, matchIdx >= 0 ? matchIdx : 0);
        return;
      }
      verReceta(null, producto);
    },
    [handleOpenDetalle, verReceta]
  );

  const activeDetalleOrden = useMemo(() => {
    if (!ordenDetalleId) return null;
    return (
      pedidos.find((p) => String(p.id) === String(ordenDetalleId) || String(p.idVenta) === String(ordenDetalleId)) ||
      ordenDetalleFallback
    );
  }, [ordenDetalleId, pedidos, ordenDetalleFallback]);

  const handleLogout = async () => {
    setSettingsOpen(false);
    const confirmed = await confirmLogout();
    if (confirmed) {
      logout();
      success("Sesión cerrada", "Has salido del sistema de cocina");
    }
  };

  // ── Separación: Comandas Activas vs Historial ──
  const { pedidosActivos, pedidosHistorial } = useMemo(() => {
    const activos = [];
    const historial = [];

    for (const p of pedidos) {
      const isApproved = p.estadoAprobacion === "APROBADO";
      const isRejected =
        p.estado === "Rechazado" ||
        p.estadoAprobacion === "RECHAZADO" ||
        p.estado === "Anulada" ||
        p.estadoEntrega === "CANCELADO";

      if (isRejected || !isApproved) continue;

      const isEntregado =
        p.estado === "Entregado" ||
        p.estado === "Despachado" ||
        p.estadoEntrega === "ENTREGADO" ||
        p.estadoEntrega === "DESPACHADO" ||
        p.estado === "Completada";

      const isListo = p.estado === "Listo" || p.estadoEntrega === "LISTO";
      const isPastDate = isOrderFromPastDays(p);

      if (isEntregado || (isListo && isPastDate)) {
        historial.push(p);
      } else {
        activos.push(p);
      }
    }

    return { pedidosActivos: activos, pedidosHistorial: historial };
  }, [pedidos]);

  // Contadores operativos
  const { countPendientes, countPreparando, countListos, countTotalPlatillos, channelCounts } = useMemo(() => {
    let pend = 0;
    let prep = 0;
    let list = 0;
    let units = 0;
    const ch = { mesa: 0, domicilio: 0 };

    for (const p of pedidosActivos) {
      const isListo = p.estado === "Listo" || p.estadoEntrega === "LISTO";
      const isPreparando = p.estado === "En Preparación" || p.estadoEntrega === "PREPARANDO";
      if (isListo) list += 1;
      else if (isPreparando) prep += 1;
      else pend += 1;

      units += (p.productos || []).reduce((s, i) => s + (Number(i.cantidad) || 1), 0);
      const info = resolveOrderChannelInfo(p);
      if (ch[info.channelKey] !== undefined) ch[info.channelKey] += 1;
    }

    return {
      countPendientes: pend,
      countPreparando: prep,
      countListos: list,
      countTotalPlatillos: units,
      channelCounts: ch
    };
  }, [pedidosActivos]);

  // ── Filtrado + Ordenamiento estricto FIFO (Turno #1 siempre arriba-izquierda) ──
  const pedidosOrdenadosFIFO = useMemo(() => {
    const batchKey = filtroProductoBatch?.key || null;
    const hasSearch = Boolean(searchTerm && searchTerm.trim());

    const filtered = pedidosActivos.filter((p) => {
      const isListo = p.estado === "Listo" || p.estadoEntrega === "LISTO";
      const isPreparando = p.estado === "En Preparación" || p.estadoEntrega === "PREPARANDO";
      const isPendiente = !isListo && !isPreparando;

      if (!hasSearch) {
        if (filtroEstado === "Pendiente" && !isPendiente) return false;
        if (filtroEstado === "En Preparación" && !isPreparando) return false;
        if (filtroEstado === "Listo" && !isListo) return false;
      }

      if (filtroCanal !== "todos") {
        const ch = resolveOrderChannelInfo(p);
        if (ch.channelKey !== filtroCanal) return false;
      }

      if (batchKey) {
        const hasProd = (p.productos || []).some((pr) => getKdsBatchKey(pr) === batchKey);
        if (!hasProd) return false;
      }

      if (hasSearch) {
        const tokens = extractKitchenSearchTokens(p);
        return matchesSmartSearch(tokens, searchTerm);
      }

      return true;
    });

    return sortOrdersFIFO(filtered);
  }, [pedidosActivos, filtroEstado, filtroCanal, searchTerm, filtroProductoBatch]);

  // Columnas responsivas FIFO sin huecos verticales (aprovechamiento total del monitor de cocina)
  const boardColumnCount = useMemo(() => {
    if (viewportWidth < 768) return 1;
    if (viewportWidth < 1280) return 2;
    if (viewportWidth < 1536) return railCollapsed ? 3 : 3;
    if (viewportWidth >= 1760) return 4;
    return railCollapsed ? 4 : 3;
  }, [viewportWidth, railCollapsed]);

  const fifoColumns = useMemo(
    () => distributeOrdersIntoFifoColumns(pedidosOrdenadosFIFO, boardColumnCount),
    [pedidosOrdenadosFIFO, boardColumnCount]
  );

  const hasActiveFilters = Boolean(
    searchTerm.trim() || filtroEstado !== "Todos" || filtroCanal !== "todos" || filtroProductoBatch
  );

  const clearAllFilters = () => {
    setSearchTerm("");
    setFiltroEstado("Todos");
    setFiltroCanal("todos");
    setFiltroProductoBatch(null);
  };

  const handleSwitchVista = (nextVista) => {
    setVistaPrincipal(nextVista);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  };

  // Reloj 12h compacto en zona horaria Colombia
  const formattedClockDesktop = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Bogota",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }).format(new Date(nowMs));
  }, [nowMs]);

  const formattedClockCompact = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Bogota",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    }).format(new Date(nowMs));
  }, [nowMs]);

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-[#faf8f8] dark:bg-gray-950 text-slate-900 dark:text-gray-100 flex flex-col font-sans transition-colors">
      {/* ── CABECERA KDS COMPACTA (1 SOLA FILA EN TABLET 1024px+ Y ESCRITORIO) ── */}
      <header className="bg-white dark:bg-gray-900 border-b border-slate-200 dark:border-gray-800 px-3 sm:px-5 py-2 sticky top-0 z-30 shadow-2xs">
        <div className="w-full max-w-[1920px] mx-auto flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3">
          {/* Izquierda: Marca + Reloj en vivo + Indicador de conexión */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
            <Link
              to="/"
              title="Volver al inicio"
              className="w-9 h-9 rounded-xl overflow-hidden bg-red-50 dark:bg-red-950/40 shrink-0 border border-red-100 dark:border-red-900/50 flex items-center justify-center p-1 hover:scale-105 transition-transform"
            >
              <img
                src={logoImg}
                alt="Chazin Food"
                width="36"
                height="36"
                loading="eager"
                decoding="async"
                style={{ aspectRatio: "1 / 1" }}
                className="w-full h-full object-contain"
              />
            </Link>

            <div className="flex items-center gap-1.5 min-w-0">
              <ChefHat className="w-4 h-4 text-[#d2414c] shrink-0 hidden sm:block" />
              <h1 className="font-black text-slate-900 dark:text-white text-sm sm:text-base tracking-tight truncate">
                Cocina
              </h1>
              <span className="px-1.5 py-0.5 rounded-md bg-red-100 dark:bg-red-950/60 text-[#d2414c] dark:text-red-400 font-black text-[10px] tracking-wider uppercase shrink-0">
                KDS
              </span>
            </div>

            {/* Reloj + Pulso de sincronización */}
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-gray-800 border border-slate-200/80 dark:border-gray-700 text-xs font-mono font-bold text-slate-700 dark:text-gray-200 tabular-nums shrink-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  syncError
                    ? "bg-amber-500 animate-pulse"
                    : refreshing
                      ? "bg-[#d2414c] animate-ping"
                      : "bg-emerald-500"
                }`}
                title={syncError ? "Sin conexión estable" : refreshing ? "Sincronizando..." : "Conectado en tiempo real"}
              />
              <span className="xl:hidden">{formattedClockCompact}</span>
              <span className="hidden xl:inline">{formattedClockDesktop}</span>
            </div>

            {syncError && (
              <button
                type="button"
                onClick={() => fetchPedidos(false)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[11px] font-black cursor-pointer hover:bg-amber-200 transition shrink-0"
                title="Reintentar sincronización"
              >
                <WifiOff className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Reconectar</span>
              </button>
            )}
          </div>

          {/* Centro: Switcher Tablero / Historial */}
          <div className="flex items-center bg-slate-100 dark:bg-gray-800 p-0.5 rounded-xl border border-slate-200/80 dark:border-gray-700 shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchVista("tablero")}
              aria-label="Ver tablero de comandas"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer select-none whitespace-nowrap ${
                vistaPrincipal === "tablero"
                  ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs"
                  : "text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#d2414c]" />
              <span>Tablero</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-red-100 dark:bg-red-950/60 text-[#d2414c] dark:text-red-300 tabular-nums">
                {pedidosActivos.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchVista("historial")}
              aria-label="Ver historial de comandas"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer select-none whitespace-nowrap ${
                vistaPrincipal === "historial"
                  ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs"
                  : "text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200"
              }`}
            >
              <List className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
              <span>Historial</span>
              <span className="hidden sm:inline px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200 dark:bg-gray-700 text-slate-700 dark:text-gray-300 tabular-nums">
                {pedidosHistorial.length}
              </span>
            </button>
          </div>

          {/* Derecha: Búsqueda + Recetas + Barra de estación KDS + Cuenta */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {vistaPrincipal === "tablero" && (
              <div className="relative hidden xl:block w-40 2xl:w-52">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  aria-label="Buscar comanda"
                  placeholder="Buscar comanda o plato..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-7 py-1.5 bg-slate-100 dark:bg-gray-800 border border-transparent focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-900 rounded-xl text-xs font-semibold text-slate-800 dark:text-gray-100 placeholder-slate-400 outline-hidden transition"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-gray-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Acceso directo al Modal Panorámico de Recetas y Gramajes */}
            <button
              type="button"
              onClick={handleOpenRecetarioCatalog}
              aria-label="Abrir recetario y gramajes de cocina"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#fff7f7] dark:bg-red-950/50 border border-[#fbdce0] dark:border-red-900/60 text-[#bf3742] dark:text-red-300 rounded-xl text-xs font-black hover:bg-red-100/80 dark:hover:bg-red-900/60 transition cursor-pointer shrink-0"
              title="Recetario y gramajes de cocina"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">Recetas</span>
            </button>

            {/* Acceso directo a la tienda si el cocinero también tiene rol Cliente */}
            {canShopAsCliente && (
              <Link
                to="/menu"
                aria-label="Ir a la tienda para comprar como cliente"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-700 dark:text-gray-200 rounded-xl text-xs font-bold hover:bg-slate-200/80 dark:hover:bg-gray-700 transition cursor-pointer shrink-0"
                title="Ir a la tienda (Comprar como cliente)"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0 text-[#d2414c] dark:text-rose-300" />
                <span className="hidden 2xl:inline">Tienda</span>
              </Link>
            )}

            {/* Grupo Estación KDS: Sincronizar · Reloj Auto-archivo · Panel All-Day · Pantalla completa · Sonido · Tema · Ayuda */}
            <div className="flex items-center gap-0.5 bg-slate-100/90 dark:bg-gray-800/85 border border-slate-200/80 dark:border-gray-700/80 p-0.5 rounded-xl shrink-0">
              {/* Sincronizar comandas ahora */}
              <button
                type="button"
                onClick={() => fetchPedidos(false)}
                aria-label="Sincronizar comandas ahora"
                className="p-1.5 rounded-lg text-slate-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-900 hover:text-[#bf3742] dark:hover:text-rose-300 transition cursor-pointer"
                title="Sincronizar comandas ahora"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-[#d2414c]" : ""}`} />
              </button>

              {/* Temporizador de Auto-archivo de comandas listas (icono Reloj) */}
              <div className="relative" ref={settingsRef}>
                <button
                  type="button"
                  onClick={() => setSettingsOpen((v) => !v)}
                  aria-label="Configurar temporizador de auto-archivo de comandas listas"
                  aria-expanded={settingsOpen}
                  className={`inline-flex items-center gap-1 px-1.5 py-1.5 rounded-lg transition cursor-pointer ${
                    settingsOpen
                      ? "bg-[#d2414c] text-white shadow-2xs"
                      : autoFadeSegundos > 0
                        ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-rose-300 shadow-2xs"
                        : "text-slate-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-900 hover:text-[#bf3742] dark:hover:text-rose-300"
                  }`}
                  title={
                    autoFadeSegundos > 0
                      ? `Auto-archivo activo: ${autoFadeSegundos >= 60 ? `${autoFadeSegundos / 60} min` : `${autoFadeSegundos} s`}`
                      : "Auto-archivo de comandas listas (Manual)"
                  }
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  {autoFadeSegundos > 0 && (
                    <span className="text-[10.5px] font-mono font-black tabular-nums leading-none">
                      {autoFadeSegundos >= 60 ? `${autoFadeSegundos / 60}m` : `${autoFadeSegundos}s`}
                    </span>
                  )}
                </button>

                {settingsOpen && (
                  <div className="absolute right-0 top-full mt-2 w-60 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-slate-200 dark:border-gray-800 p-2 z-50 text-xs space-y-1 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-2.5 pt-1 pb-1.5 border-b border-slate-100 dark:border-gray-800 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#d2414c] shrink-0" />
                      <p className="font-black text-[10.5px] text-slate-600 dark:text-gray-300 uppercase tracking-wider">
                        Auto-archivo de listas
                      </p>
                    </div>
                    {[
                      { label: "Manual (sin temporizador)", val: 0 },
                      { label: "30 segundos (rápido)", val: 30 },
                      { label: "60 segundos (recomendado)", val: 60 },
                      { label: "3 minutos (holgado)", val: 180 }
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => {
                          handleAutoFadeConfigChange(opt.val);
                          setSettingsOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl font-bold transition flex items-center justify-between cursor-pointer ${
                          autoFadeSegundos === opt.val
                            ? "bg-[#fff7f7] dark:bg-red-950/50 text-[#bf3742] dark:text-rose-300"
                            : "hover:bg-slate-100 dark:hover:bg-gray-800 text-slate-700 dark:text-gray-300"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {autoFadeSegundos === opt.val && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Panel All-Day (escritorio xl+) */}
              <button
                type="button"
                onClick={handleToggleRailCollapse}
                aria-label={railCollapsed ? "Mostrar panel All-Day" : "Ocultar panel All-Day"}
                aria-pressed={!railCollapsed}
                className={`hidden xl:inline-flex p-1.5 rounded-lg transition cursor-pointer ${
                  !railCollapsed
                    ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-rose-300 shadow-2xs"
                    : "text-slate-500 dark:text-gray-400 hover:bg-white dark:hover:bg-gray-900 hover:text-slate-800 dark:hover:text-gray-200"
                }`}
                title={railCollapsed ? "Mostrar panel All-Day" : "Ocultar panel All-Day"}
              >
                {railCollapsed ? <PanelRightOpen className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />}
              </button>

              {/* Pantalla completa KDS */}
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa KDS"}
                aria-pressed={isFullscreen}
                className={`hidden sm:inline-flex p-1.5 rounded-lg transition cursor-pointer ${
                  isFullscreen
                    ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-rose-300 shadow-2xs"
                    : "text-slate-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-900 hover:text-slate-900 dark:hover:text-white"
                }`}
                title={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa KDS"}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              {/* Sonido */}
              <button
                type="button"
                onClick={handleSoundToggle}
                aria-label={soundEnabled ? "Silenciar sonido de cocina" : "Activar sonido de cocina"}
                aria-pressed={soundEnabled}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  soundEnabled
                    ? "bg-white dark:bg-gray-900 text-[#d2414c] dark:text-rose-300 shadow-2xs"
                    : "text-slate-400 hover:bg-white dark:hover:bg-gray-900 hover:text-slate-700 dark:hover:text-gray-200"
                }`}
                title={soundEnabled ? "Timbre activado" : "Timbre silenciado"}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              {/* Modo Oscuro / Claro */}
              <button
                type="button"
                onClick={() => toggleDarkMode()}
                aria-label={darkMode ? "Activar modo claro" : "Activar modo oscuro"}
                className="p-1.5 rounded-lg text-slate-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-900 transition cursor-pointer"
                title={darkMode ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Ayuda en línea (KDS) */}
              <button
                type="button"
                onClick={() => setAyudaOpen(true)}
                aria-label="Abrir ayuda en línea KDS"
                className="p-1.5 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-white dark:hover:bg-gray-900 transition cursor-pointer"
                title="Ayuda en línea (KDS)"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>

            {/* Separador visual entre estación y cuenta */}
            <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-gray-700/80" />

            {/* Grupo Cuenta: Mis pedidos (si es cliente) · Mi perfil · Cerrar sesión */}
            <div className="flex items-center gap-1 shrink-0">
              {canShopAsCliente && (
                <Link
                  to="/perfil"
                  aria-label="Mis pedidos y fidelidad"
                  className="hidden md:inline-flex p-2 rounded-xl border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 text-slate-600 dark:text-gray-300 hover:border-[#fbdce0] hover:text-[#bf3742] dark:hover:text-rose-300 transition cursor-pointer"
                  title="Mis pedidos y fidelidad"
                >
                  <ClipboardList className="w-4 h-4" />
                </Link>
              )}

              <button
                type="button"
                onClick={() => setPerfilOpen(true)}
                aria-label="Mi perfil"
                className="p-2 rounded-xl border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 text-slate-600 dark:text-gray-300 hover:border-[#fbdce0] hover:text-[#bf3742] hover:bg-[#fff7f7] dark:hover:bg-gray-700 dark:hover:text-rose-300 transition cursor-pointer"
                title={user?.nombre ? `Mi perfil (${user.nombre})` : "Mi perfil"}
              >
                <User className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Cerrar sesión"
                className="p-2 rounded-xl border border-[#fbdce0] dark:border-rose-900/60 bg-[#fff7f7] dark:bg-rose-950/35 text-[#d2414c] dark:text-rose-300 hover:bg-[#d2414c] hover:text-white hover:border-[#d2414c] transition cursor-pointer"
                title="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Buscador compactado debajo del header en pantallas < xl */}
        {vistaPrincipal === "tablero" && (
          <div className="mt-2 xl:hidden relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              aria-label="Buscar comanda"
              placeholder="Buscar comanda, cliente o platillo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-8 py-1.5 bg-slate-100 dark:bg-gray-800 border border-transparent focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-900 rounded-xl text-xs font-semibold text-slate-800 dark:text-gray-100 placeholder-slate-400 outline-hidden transition"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </header>

      {/* ── CUERPO PRINCIPAL KDS ── */}
      <main className="p-2.5 sm:p-3.5 lg:p-4 w-full max-w-[1920px] mx-auto space-y-3 flex-1 flex flex-col">
        {vistaPrincipal === "historial" ? (
          <HistorialComandasLista
            pedidos={pedidosHistorial}
            onReabrir={handleReabrirComanda}
            onVerReceta={handleOpenOrderDishRecipe}
            onVerDetalle={handleOpenDetalle}
            onVolverAlTablero={() => handleSwitchVista("tablero")}
            isLoading={loading}
          />
        ) : (
          <>
            {/* Totalizador All-Day compacto de 1 sola fila en Tablet / Móvil (< xl) */}
            <div className="xl:hidden">
              <TotalizadorCocina
                variant="strip"
                pedidosActivos={pedidosActivos}
                filtroProductoSeleccionado={filtroProductoBatch}
                onSeleccionarProducto={setFiltroProductoBatch}
              />
            </div>

            {/* ── BARRA OPERATIVA DE FILTROS (Estado + Canal + Estación + Acciones) ── */}
            <div className="bg-white dark:bg-gray-900 px-3 py-2.5 rounded-2xl border border-slate-200/90 dark:border-gray-800 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
              {/* Pestañas de estado */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: "Todos", label: "Todas", count: pedidosActivos.length, badgeTone: "neutral" },
                  { id: "Pendiente", label: "En Cola", count: countPendientes, badgeTone: "amber" },
                  { id: "En Preparación", label: "Preparando", count: countPreparando, badgeTone: "blue" },
                  { id: "Listo", label: "Listas", count: countListos, badgeTone: "emerald" }
                ].map((tab) => {
                  const active = filtroEstado === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFiltroEstado(tab.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all shrink-0 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer select-none ${
                        active
                          ? "bg-[#d2414c] text-white shadow-2xs"
                          : "bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-gray-700"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[11px] font-black min-w-[18px] text-center tabular-nums ${
                          active
                            ? "bg-white/25 text-white"
                            : tab.count > 0 && tab.badgeTone === "amber"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300"
                              : tab.count > 0 && tab.badgeTone === "blue"
                                ? "bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300"
                                : tab.count > 0 && tab.badgeTone === "emerald"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300"
                                  : "bg-slate-200 dark:bg-gray-700 text-slate-700 dark:text-gray-300"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Controles operativos: Canal + Estación + Despachar todas + Métrica */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Filtro rápido por canal (Regla de negocio: solo En Mesa y Domicilio) */}
                <div className="flex items-center bg-slate-100 dark:bg-gray-800 p-0.5 rounded-xl border border-slate-200/70 dark:border-gray-700">
                  {[
                    { id: "todos", label: "Todos", short: "Todos", icon: null, count: pedidosActivos.length },
                    { id: "mesa", label: "En Mesa", short: "Mesa", icon: UtensilsCrossed, count: channelCounts.mesa },
                    { id: "domicilio", label: "Domicilio", short: "Domic.", icon: Bike, count: channelCounts.domicilio }
                  ].map((ch) => {
                    const Icon = ch.icon;
                    const active = filtroCanal === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setFiltroCanal(ch.id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-black transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          active
                            ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs"
                            : "text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200"
                        }`}
                      >
                        {Icon && <Icon className="w-3 h-3 shrink-0" />}
                        <span className="hidden sm:inline">{ch.id === "todos" ? "Todos" : ch.label}</span>
                        <span className="sm:hidden">{ch.short}</span>
                        {ch.id !== "todos" && ch.count > 0 && (
                          <span className="text-[10px] opacity-75 tabular-nums">({ch.count})</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Toggle: Solo cocina caliente (oculta bebidas embotelladas dentro de tarjetas con comida) */}
                <button
                  type="button"
                  onClick={handleToggleSoloCocina}
                  aria-pressed={soloCocinaCaliente}
                  title="Ocultar bebidas embotelladas dentro de las tarjetas con comida (mantiene aviso de empaque)"
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    soloCocinaCaliente
                      ? "bg-[#d2414c] text-white border-[#d2414c] shadow-2xs"
                      : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-[#d2414c]/50"
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>Solo parrilla</span>
                </button>

                {countListos > 0 && (
                  <button
                    type="button"
                    onClick={despacharTodasLasListas}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition cursor-pointer shadow-2xs whitespace-nowrap"
                    title="Despachar todas las comandas marcadas como Listas"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Despachar listas ({countListos})</span>
                  </button>
                )}

                <span className="hidden md:inline-flex items-center gap-1.5 text-[11.5px] font-bold text-slate-500 dark:text-gray-400 tabular-nums px-1">
                  <strong className="text-slate-900 dark:text-white">{pedidosOrdenadosFIFO.length}</strong>
                  {pedidosOrdenadosFIFO.length !== pedidosActivos.length ? `de ${pedidosActivos.length}` : ""} comandas ·{" "}
                  <strong className="text-slate-900 dark:text-white">{countTotalPlatillos}</strong> ítems
                </span>
              </div>
            </div>

            {/* Banner visible si hay un filtro Batch activo */}
            {filtroProductoBatch && (
              <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Flame className="w-4 h-4 text-[#d2414c] shrink-0" />
                  <span className="font-bold text-red-900 dark:text-red-200 truncate">
                    Mostrando solo comandas con: <strong className="font-black">{filtroProductoBatch.label}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFiltroProductoBatch(null)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-900 border border-red-200 dark:border-red-800 text-[#d2414c] dark:text-red-300 font-black hover:bg-red-100 transition cursor-pointer shrink-0 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Quitar</span>
                </button>
              </div>
            )}

            {/* ── ZONA PRINCIPAL: GRID FIFO DE COMANDAS + ALL-DAY RAIL LATERAL (xl+) ── */}
            <div className="flex items-start gap-4 flex-1 min-w-0">
              <section className="flex-1 min-w-0">
                {loading && pedidos.length === 0 ? (
                  <ChazinLoader text="Sincronizando comandas de cocina..." className="py-24" />
                ) : pedidosOrdenadosFIFO.length === 0 ? (
                  <div className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/80 dark:border-gray-800 p-12 text-center shadow-2xs my-2">
                    <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl flex items-center justify-center mx-auto mb-4 text-emerald-500">
                      {hasActiveFilters ? <AlertCircle className="w-8 h-8 text-amber-500" /> : <CheckCircle2 className="w-8 h-8" />}
                    </div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white">
                      {hasActiveFilters
                        ? "No hay comandas que coincidan con los filtros"
                        : "¡Cocina al día! No hay pedidos pendientes"}
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-gray-400 mt-1 max-w-md mx-auto">
                      {hasActiveFilters
                        ? "Limpia los filtros activos para ver todas las comandas en cola."
                        : "Las nuevas comandas aparecerán automáticamente aquí ordenadas por prioridad FIFO con aviso sonoro."}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="mt-4 px-4 py-2 bg-[#d2414c] hover:bg-red-700 text-white rounded-xl text-xs font-black transition cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Limpiar todos los filtros</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    {fifoColumns.map((colOrders, colIdx) => (
                      <div key={colIdx} className="flex-1 min-w-0 flex flex-col gap-3">
                        {colOrders.map((pedido) => {
                          const orderId = pedido.id || pedido.idVenta;
                          const timings = resolveOrderTimings(pedido);

                          return (
                            <KdsOrderCard
                              key={orderId}
                              pedido={pedido}
                              nowMs={nowMs}
                              timings={timings}
                              checkedItemsMap={checkedItemsByOrder[String(orderId)] || {}}
                              onToggleItemCheck={handleToggleItemCheck}
                              onCambiarEstado={cambiarEstado}
                              onDespachar={despacharOrden}
                              onVerDetalle={handleOpenDetalle}
                              onVerReceta={handleOpenOrderDishRecipe}
                              filtroProductoBatchKey={filtroProductoBatch?.key || null}
                              hideDrinksInCard={soloCocinaCaliente}
                              isFading={Boolean(fadingOrders[orderId])}
                              autoFadeSegundos={autoFadeSegundos}
                              readyTimestamp={readyTimestamps.current[orderId] || null}
                              isPaused={Boolean(pausedOrderIds[orderId])}
                              pausedAt={pausedAtRef.current[orderId] || null}
                              onTogglePauseCountdown={togglePauseCountdown}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Panel Lateral All-Day (Escritorio xl+) */}
              <TotalizadorCocina
                variant="rail"
                pedidosActivos={pedidosActivos}
                filtroProductoSeleccionado={filtroProductoBatch}
                onSeleccionarProducto={setFiltroProductoBatch}
                collapsed={railCollapsed}
                onToggleCollapse={handleToggleRailCollapse}
              />
            </div>
          </>
        )}
      </main>

      {/* ── TOAST FLOTANTE DE DESHACER (1-TOQUE SEGURO, 6 SEGUNDOS) ── */}
      {undoAction && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md bg-slate-900 dark:bg-gray-800 text-white rounded-2xl shadow-2xl border border-slate-700/80 px-4 py-3 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <p className="text-xs sm:text-sm font-bold truncate">
              <span className="font-mono font-black">{undoAction.codigo}</span> →{" "}
              <span className="text-emerald-300 font-black">{undoAction.nextEstado}</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const { orderId, prevEstado } = undoAction;
                dismissUndoToast();
                cambiarEstado(orderId, prevEstado, { oneTap: true, isUndo: true });
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition inline-flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Deshacer</span>
            </button>
            <button
              type="button"
              onClick={dismissUndoToast}
              aria-label="Cerrar aviso"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL PANORÁMICO TODO-EN-UNO (COMANDA + GRAMAJES + RECETA PASO A PASO EN 1 CLIC) ── */}
      {activeDetalleOrden && (
        <Suspense fallback={null}>
          <VerOrdenModal
            isOpen={Boolean(activeDetalleOrden)}
            onClose={() => {
              setOrdenDetalleId(null);
              setOrdenDetalleFallback(null);
              setOrdenDetalleDishIdx(null);
            }}
            orden={activeDetalleOrden}
            initialSelectedIdx={ordenDetalleDishIdx}
            checkedItemsMap={
              checkedItemsByOrder[String(activeDetalleOrden.id || activeDetalleOrden.idVenta)] || {}
            }
            onToggleItemCheck={handleToggleItemCheck}
            kitchenMode={true}
            disableEscape={recetaDrawerOpen}
            onCambiarEstado={(id, nuevoEstado) => {
              cambiarEstado(id, nuevoEstado, { oneTap: true });
              setOrdenDetalleId(null);
              setOrdenDetalleFallback(null);
              setOrdenDetalleDishIdx(null);
            }}
            onDespachar={(id) => {
              despacharOrden(id);
              setOrdenDetalleId(null);
              setOrdenDetalleFallback(null);
              setOrdenDetalleDishIdx(null);
            }}
          />
        </Suspense>
      )}

      {/* ── MODAL PANORÁMICO UNIFICADO DE RECETAS Y GRAMAJES (POR ENCIMA DEL MODAL DE DETALLE) ── */}
      <RecetaSlideOver
        isOpen={recetaDrawerOpen}
        mode={recetaDrawerMode}
        pedido={pedidoReceta}
        producto={productoSeleccionado}
        recetaData={modalRecetaData}
        loadingReceta={loadingReceta}
        onSelectCatalogProduct={(prod, opts) => verReceta(null, prod, opts)}
        onBackToCatalog={() => {
          setPedidoReceta(null);
          setRecetaDrawerMode("catalog");
        }}
        onClose={handleCloseRecetaDrawer}
      />

      {/* ── MODAL DE MI PERFIL ── */}
      {perfilOpen && (
        <Suspense fallback={null}>
          <MiPerfilModal isOpen={perfilOpen} onClose={() => setPerfilOpen(false)} />
        </Suspense>
      )}

      {/* ── MODAL DE AYUDA EN LÍNEA KDS ── */}
      {ayudaOpen && (
        <Suspense fallback={null}>
          <AyudaEnLineaModal
            isOpen={ayudaOpen}
            onClose={() => setAyudaOpen(false)}
            currentPath="/produccion/gestion"
            audience="admin"
          />
        </Suspense>
      )}
    </div>
  );
}

import { useState, useEffect } from "react";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";
import {
  X,
  Package,
  Calendar,
  Tag,
  ShieldCheck,
  DollarSign,
  Layers,
  Building2,
  AlignLeft,
  Sparkles,
  FlaskConical,
  Clock,
  Utensils,
  CheckCircle2,
  AlertTriangle,
  Info,
  ChefHat,
  Thermometer,
  HeartPulse,
  Award,
  Edit,
  Trash2
} from "lucide-react";
import { apiClient } from "@/shared/api/apiClient";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { normalizeFichaWithVersions, formatFechaHoraFicha } from "@/features/fichas-tecnicas/utils/fichaVersionUtils";
import { FichaVersionesHistorial } from "@/features/fichas-tecnicas/componentes/FichaVersionesHistorial";
import { diffCalendarDaysColombia, extractDateOnlyISO, formatDateSafe } from "@/shared/utils/dateUtils";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";

export function VerInsumoModal({ isOpen, onClose, insumo, onEdit, initialTab = "general", onDeleteLoteVencido, onDeleteLotesVencidos, onDiscardLoteSinFecha, asPageView = false }) {
  const [activeTab, setActiveTab] = useState(initialTab || "general"); // "general" | "receta" | "lotes"
  const [deletingLoteId, setDeletingLoteId] = useState(null);
  const [deletingAllVencidos, setDeletingAllVencidos] = useState(false);
  const [discardQuantities, setDiscardQuantities] = useState({});
  const [discardConfirm, setDiscardConfirm] = useState(null); // { mode: 'lote'|'sin_lote'|'todo', idLote?, numeroLote?, maxQty, cantidad, label }
  const [discardObservacion, setDiscardObservacion] = useState("");
  const [discardError, setDiscardError] = useState("");
  const [discardingSinFecha, setDiscardingSinFecha] = useState(false);
  const [lotes, setLotes] = useState([]);
  const [fichaTecnica, setFichaTecnica] = useState(null);
  const [loadingExtra, setLoadingExtra] = useState(false);
  const [stockOverride, setStockOverride] = useState(null);

  const esPreparado = insumo?.tipo === "Preparado" || Boolean(insumo?.fichaTecnica) || (insumo?.ingredientes && insumo.ingredientes.length > 0);
  const insumoId = insumo?.idInsumo || insumo?.id;

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab || "general");
    setDiscardQuantities({});
    setDiscardConfirm(null);
    setDiscardObservacion("");
    setDiscardError("");
  }, [isOpen, insumoId, initialTab]);

  useEffect(() => {
    if (!isOpen || !insumo) return;


    setLotes(Array.isArray(insumo.lotes) ? insumo.lotes : []);
    setStockOverride(null);
    const id = insumo.idInsumo || insumo.id;
    setFichaTecnica(
      insumo.fichaTecnica
        ? normalizeFichaWithVersions(insumo.fichaTecnica, "insumo", id)
        : null
    );

    // Cargar datos adicionales si faltan (lotes o ficha técnica actualizada con versiones)
    const cargarExtras = async () => {
      try {
        setLoadingExtra(true);
        if (!id) return;

        // Si es preparado, consultar ficha técnica con su historial de versiones
        if (esPreparado) {
          try {
            const ft = await fichasTecnicasService.getFichaByInsumoPreparado(id);
            if (ft) setFichaTecnica(ft);
          } catch (_) { }
        }

        // Si no tiene lotes cargados en memoria, consultar si el insumo tiene lotes
        if (!insumo.lotes || insumo.lotes.length === 0) {
          try {
            const insumoFull = await apiClient.get(`/insumos/${id}`);
            if (insumoFull && Array.isArray(insumoFull.lotes) && insumoFull.lotes.length > 0) {
              setLotes(insumoFull.lotes);
            }
          } catch (_) { }
        }
      } finally {
        setLoadingExtra(false);
      }
    };

    cargarExtras();
  }, [isOpen, insumo, esPreparado]);

  if (!isOpen || !insumo) return null;

  const getLoteExpiryInfo = (lot) => {
    const fechaVenc = extractDateOnlyISO(lot?.fechaVencimiento) || "";
    const estadoUpper = String(lot?.estado || "").toUpperCase();
    const cantDisp = parseFloat(lot?.cantidadDisponible ?? lot?.cantidad ?? 0);
    if (!fechaVenc) {
      return {
        fechaVenc: "",
        diasPorVencer: null,
        estaVencido: estadoUpper === "VENCIDO",
        cantDisp
      };
    }
    const diasPorVencer = diffCalendarDaysColombia(fechaVenc);
    // Regla de negocio: fechaVencimiento === hoy sigue utilizable hasta 11:59 PM (diasPorVencer === 0)
    const estaVencido = estadoUpper === "VENCIDO" || (diasPorVencer !== null && diasPorVencer < 0);
    return { fechaVenc, diasPorVencer, estaVencido, cantDisp };
  };

  const expiredLotes = lotes.filter((lot) => {
    const est = String(lot?.estado || "").toUpperCase();
    return est !== "AGOTADO" && getLoteExpiryInfo(lot).estaVencido;
  });

  const lotesSinFecha = lotes.filter((lot) => {
    const info = getLoteExpiryInfo(lot);
    const est = String(lot?.estado || "").toUpperCase();
    return !info.fechaVenc && !info.estaVencido && info.cantDisp > 0 && est !== "AGOTADO";
  });

  const totalTrackedInLotes = Number(
    lotes
      .reduce((acc, lot) => {
        const est = String(lot?.estado || "").toUpperCase();
        if (est === "AGOTADO") return acc;
        return acc + Math.max(0, getLoteExpiryInfo(lot).cantDisp);
      }, 0)
      .toFixed(3)
  );
  const stockNum = stockOverride !== null ? stockOverride : parseFloat(insumo.stock ?? 0);
  const stockMin = parseFloat(insumo.stockMinimo ?? 0);
  const stockSinLote =
    !esPreparado && insumo.controlarStock !== false
      ? Math.max(0, Number((stockNum - totalTrackedInLotes).toFixed(3)))
      : 0;
  const totalSinFecha = Number(
    (lotesSinFecha.reduce((acc, l) => acc + getLoteExpiryInfo(l).cantDisp, 0) + stockSinLote).toFixed(3)
  );

  const openDiscardModal = (config) => {
    setDiscardError("");
    setDiscardObservacion("");
    setDiscardConfirm(config);
  };

  const handleConfirmDiscardSinFecha = async () => {
    if (!onDiscardLoteSinFecha || !insumoId || !discardConfirm) return;
    const obsTrim = String(discardObservacion || "").trim();
    if (obsTrim.length < 3) {
      setDiscardError("Ingresa una observación o motivo del descarte (mínimo 3 caracteres).");
      return;
    }
    const qtyNum = Number(discardConfirm.cantidad || 0);
    if (discardConfirm.mode !== "todo" && (!Number.isFinite(qtyNum) || qtyNum <= 0 || qtyNum > discardConfirm.maxQty + 0.0001)) {
      setDiscardError(`La cantidad a descartar debe estar entre 0.01 y ${discardConfirm.maxQty}.`);
      return;
    }
    try {
      setDiscardingSinFecha(true);
      const payload =
        discardConfirm.mode === "todo"
          ? { descartarTodo: true, observacion: obsTrim }
          : discardConfirm.mode === "sin_lote"
            ? { tipoOrigen: "sin_lote", cantidad: qtyNum, observacion: obsTrim }
            : { idLote: discardConfirm.idLote, cantidad: qtyNum, observacion: obsTrim };
      const res = await onDiscardLoteSinFecha(insumoId, payload);
      if (res?.insumo && Array.isArray(res.insumo.lotes)) {
        setLotes(res.insumo.lotes);
      }
      if (res?.insumo?.stock !== undefined) {
        setStockOverride(parseFloat(res.insumo.stock));
      }
      if (res?.insumo?.stock !== undefined) {
        setStockOverride(parseFloat(res.insumo.stock));
      }
      setDiscardConfirm(null);
      setDiscardObservacion("");
      setDiscardQuantities({});
    } finally {
      setDiscardingSinFecha(false);
    }
  };

  const handleDeleteSingleLote = async (lot) => {
    const idLote = lot?.idLote || lot?.id;
    if (!onDeleteLoteVencido || !insumoId || !idLote) return;
    try {
      setDeletingLoteId(idLote);
      const res = await onDeleteLoteVencido(insumoId, idLote, lot?.numeroLote);
      if (res?.insumo && Array.isArray(res.insumo.lotes)) {
        setLotes(res.insumo.lotes);
      }
      if (res?.insumo?.stock !== undefined) {
        setStockOverride(parseFloat(res.insumo.stock));
      }
      if (res?.insumo?.stock !== undefined) {
        setStockOverride(parseFloat(res.insumo.stock));
      } else if (res) {
        setLotes((prev) => prev.filter((item) => (item.idLote || item.id) !== idLote));
      }
    } finally {
      setDeletingLoteId(null);
    }
  };

  const handleDeleteAllExpired = async () => {
    if (!onDeleteLotesVencidos || !insumoId || expiredLotes.length === 0) return;
    try {
      setDeletingAllVencidos(true);
      const res = await onDeleteLotesVencidos(insumoId, insumo?.nombre);
      if (res?.insumo && Array.isArray(res.insumo.lotes)) {
        setLotes(res.insumo.lotes);
      }
      if (res?.insumo?.stock !== undefined) {
        setStockOverride(parseFloat(res.insumo.stock));
      }
      if (res?.insumo?.stock !== undefined) {
        setStockOverride(parseFloat(res.insumo.stock));
      } else if (res) {
        setLotes((prev) => prev.filter((item) => !getLoteExpiryInfo(item).estaVencido));
      }
    } finally {
      setDeletingAllVencidos(false);
    }
  };

  const isAgotado = stockNum <= 0;
  const isBajo = !isAgotado && stockNum <= stockMin;

  const stockLabel = isAgotado ? "Agotado" : isBajo ? "Stock Bajo" : "Stock Normal";
  const stockBadgeClass = isAgotado
    ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300 border-red-200 dark:border-red-800"
    : isBajo
      ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200 dark:border-amber-800"
      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800";

  // Ingredientes del insumo preparado
  const ingredientes = insumo.ingredientes ||
    (fichaTecnica?.detalles || fichaTecnica?.insumos || []).map(d => ({
      id: d.idInsumo,
      nombre: d.insumo?.nombre || d.insumoNombre || `Insumo #${d.idInsumo}`,
      cantidad: parseFloat(d.cantidad || 0),
      unidadMedida: d.unidadMedida || d.insumo?.unidadMedida || "und",
      precioUnitario: parseFloat(d.precioUnitario || d.insumo?.precioUnitario || 0)
    }));

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Insumos"
      pageMaxWidthClass="max-w-5xl"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      cardClassName="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-gray-100 dark:border-gray-800"
    >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40">
          <div className="flex items-center gap-3.5">
            {(() => {
              const rawImg = insumo.imagen || insumo.foto || "";
              const isUrl = Boolean(rawImg && (rawImg.startsWith("http") || rawImg.startsWith("/") || rawImg.startsWith("data:")));
              const esAdic = insumo.esAdicion === 1 || insumo.esAdicion === true || insumo.esAdicion === "1";
              return (
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden border shadow-xs ${esPreparado
                  ? "bg-purple-100 dark:bg-purple-900/40 border-purple-200/60 text-purple-600 dark:text-purple-300"
                  : esAdic
                    ? "bg-purple-50 dark:bg-purple-950/40 border-purple-200/60 text-purple-600 dark:text-purple-300"
                    : "bg-red-50 dark:bg-red-950/40 border-red-200/60 text-[#d2414c]"
                  }`}>
                  {isUrl ? (
                    <img
                      src={rawImg}
                      width="48"
                      height="48"
                      loading="lazy"
                      decoding="async"
                      alt={insumo.nombre}
                      className="w-full h-full object-cover rounded-2xl"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                        const fallback = e.currentTarget.nextElementSibling;
                        if (fallback) fallback.style.display = "flex";
                      }}
                    />
                  ) : null}
                  <div
                    className="w-full h-full flex items-center justify-center"
                    style={{ display: isUrl ? "none" : "flex" }}
                  >
                    {esPreparado ? (
                      <FlaskConical className="w-6 h-6 stroke-[2.2]" />
                    ) : (
                      <FoodIcon
                        name={rawImg || insumo.nombre}
                        category={typeof insumo.categoria === "string" ? insumo.categoria : insumo.categoriaNombre || ""}
                        size={24}
                        className={esAdic ? "text-purple-600 dark:text-purple-300" : "text-[#d2414c]"}
                      />
                    )}
                  </div>
                </div>
              );
            })()}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                  {insumo.nombre}
                </h2>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${esPreparado
                  ? "bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800"
                  : "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                  }`}>
                  {esPreparado ? "🧪 Insumo Preparado" : "📦 Insumo Base"}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${stockBadgeClass}`}>
                  {stockLabel}
                </span>
                {(insumo.esProducto === 1 || insumo.esProducto === true || insumo.esProducto === "1") && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold border bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800">
                    También es producto
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                ID #{insumo.id || insumo.idInsumo || "N/A"} · Unidad: <strong className="text-gray-700 dark:text-gray-300">{insumo.unidadMedida || "und"}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs de Navegación si es Preparado o tiene Lotes */}
        <div className="flex border-b border-gray-100 dark:border-gray-800 px-3 sm:px-6 bg-gray-50/30 dark:bg-gray-800/20 overflow-x-auto no-scrollbar touch-scroll-x shrink-0">
          <button
            onClick={() => setActiveTab("general")}
            className={`py-3 px-3 sm:px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${activeTab === "general"
              ? "border-[#d2414c] text-[#d2414c]"
              : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
          >
            <Info className="w-3.5 h-3.5 shrink-0" />
            Datos Principales
          </button>

          {esPreparado && (
            <button
              onClick={() => setActiveTab("receta")}
              className={`py-3 px-3 sm:px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${activeTab === "receta"
                ? "border-[#d2414c] text-[#d2414c]"
                : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                }`}
            >
              <ChefHat className="w-3.5 h-3.5 shrink-0" />
              Ficha Técnica e Insumos ({ingredientes.length})
            </button>
          )}

          <button
            onClick={() => setActiveTab("lotes")}
            className={`py-3 px-3 sm:px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${activeTab === "lotes"
              ? "border-[#d2414c] text-[#d2414c]"
              : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            Lotes y Vencimientos ({lotes.length})
            {expiredLotes.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300">
                {expiredLotes.length} venc.
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 text-sm custom-modal-scrollbar">
          {/* ═══════════════════════════════════════════════════════════════
              TAB 1: DATOS PRINCIPALES
          ═══════════════════════════════════════════════════════════════ */}
          {activeTab === "general" && (
            <div className="space-y-4">
              {/* Grid de KPIs principales */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    Stock Actual
                  </span>
                  <p className="text-lg font-black text-[#d2414c]">
                    {stockNum.toLocaleString("es-CO")} <span className="text-xs font-medium text-gray-500">{insumo.unidadMedida || "und"}</span>
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    Stock Mínimo
                  </span>
                  <p className="text-lg font-bold text-gray-700 dark:text-gray-300">
                    {stockMin.toLocaleString("es-CO")} <span className="text-xs font-medium text-gray-500">{insumo.unidadMedida || "und"}</span>
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    {esPreparado ? "Costo Producción" : "Precio Compra"}
                  </span>
                  <p className="text-lg font-bold text-gray-900 dark:text-gray-100">
                    ${Number(insumo.precioUnitario || insumo.costo || insumo.precio || 0).toLocaleString("es-CO")}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50">
                  <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block mb-1">
                    Precio Venta
                  </span>
                  <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                    {Number(insumo.precioVenta || 0) > 0
                      ? `$${Number(insumo.precioVenta).toLocaleString("es-CO")}`
                      : "Sin definir"}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    Estado
                  </span>
                  <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-1">
                    {insumo.estado || "Activo"}
                  </p>
                </div>
              </div>

              {/* Grid 3 Columnas: Metadata detallada */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Categoría */}
                <div className="p-3.5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-1">
                    <Tag className="w-3.5 h-3.5" />
                    <span>Categoría</span>
                  </div>
                  <p className="font-semibold text-gray-800 dark:text-gray-200 truncate">
                    {insumo.categoria || insumo.categoriaNombre || "General / Sin categoría"}
                  </p>
                </div>

                {/* Stock Máximo */}
                <div className="p-3.5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-1">
                    <Layers className="w-3.5 h-3.5 text-blue-500" />
                    <span>Stock Máximo Capacidad</span>
                  </div>
                  <p className="font-semibold text-gray-800 dark:text-gray-200">
                    {Number(insumo.stockMaximo !== undefined && insumo.stockMaximo !== null ? insumo.stockMaximo : 0).toLocaleString("es-CO")} <span className="text-xs font-medium text-gray-500">{insumo.unidadMedida || "und"}</span>
                  </p>
                </div>

                {/* Impuesto IVA */}
                <div className="p-3.5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-1">
                    <span className="font-bold text-xs">%</span>
                    <span>Impuesto IVA</span>
                  </div>
                  <p className="font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2">
                    {Boolean(insumo.incluyeIva) && Number(insumo.porcentajeIva) > 0 ? (
                      <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold">
                        Grava IVA ({Number(insumo.porcentajeIva)}%)
                      </span>
                    ) : Boolean(insumo.incluyeIva) && Number(insumo.porcentajeIva) === 0 ? (
                      <span className="text-blue-600 dark:text-blue-400 font-semibold">IVA 0% (Exento)</span>
                    ) : (
                      <span className="text-gray-500 font-medium">Exento de IVA (0%)</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Adición si aplica */}
              {(insumo.esAdicion === 1 || insumo.esAdicion === true || insumo.esAdicion === "1") && (
                <div className="p-3.5 bg-purple-50 dark:bg-purple-950/40 rounded-2xl border border-purple-200 dark:border-purple-800 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/60 text-purple-600 dark:text-purple-300 flex items-center justify-center font-bold">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                        Disponible como Adición en Menú
                      </span>
                      <p className="text-sm font-bold text-gray-900 dark:text-gray-100">
                        Precio de Venta Adición: ${Number(insumo.precioAdicion || 0).toLocaleString("es-CO")}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Descripción */}
              <div className="p-3.5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-1">
                  <AlignLeft className="w-3.5 h-3.5" />
                  <span>Descripción / Observaciones</span>
                </div>
                <p className="text-gray-700 dark:text-gray-300 text-xs leading-relaxed">
                  {insumo.descripcion || "Sin observaciones adicionales registradas para este insumo."}
                </p>
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              TAB 2: FICHA TÉCNICA E INSUMOS QUE UTILIZA (SI ES PREPARADO)
          ═══════════════════════════════════════════════════════════════ */}
          {activeTab === "receta" && esPreparado && (
            <div className="space-y-4">
              {/* Tabla de Insumos / Ingredientes Base Utilizados */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
                  <Utensils className="w-3.5 h-3.5 text-purple-600" />
                  Insumos y Cantidades Requeridas ({ingredientes.length})
                </h4>

                <div className="border border-gray-100 dark:border-gray-800 rounded-2xl overflow-x-auto touch-scroll-x bg-gray-50/40 dark:bg-gray-800/30">
                  {ingredientes.length === 0 ? (
                    <div className="p-6 text-center text-xs text-gray-400">
                      No se han vinculado insumos base a esta receta.
                    </div>
                  ) : (
                    <table className="w-full min-w-[400px] text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-purple-50/50 dark:bg-purple-950/20 border-b border-gray-100 dark:border-gray-800 text-[10px] uppercase font-bold text-purple-900 dark:text-purple-300">
                          <th className="px-3.5 py-2.5">Insumo Base</th>
                          <th className="px-3.5 py-2.5 text-center">Porción Requerida</th>
                          <th className="px-3.5 py-2.5 text-right">Costo Estimado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {ingredientes.map((ing, idx) => (
                          <tr key={idx} className="hover:bg-white dark:hover:bg-gray-800/60 transition-colors">
                            <td className="px-3.5 py-2.5 font-semibold text-gray-900 dark:text-gray-100">
                              {ing.nombre}
                            </td>
                            <td className="px-3.5 py-2.5 text-center">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 font-bold text-xs">
                                {ing.cantidad} {ing.unidadMedida}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-gray-600 dark:text-gray-300">
                              ${((ing.cantidad || 0) * (ing.precioUnitario || 0)).toLocaleString("es-CO")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Datos de Ficha Técnica */}
              {fichaTecnica ? (
                <div className="space-y-4 pt-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-purple-600" />
                      Detalles de Elaboración y Control de Calidad
                    </h4>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-3 h-3" />
                      Versión {fichaTecnica.versionActual || 1} (Vigente)
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200">
                    <span className="font-bold">Vigencia de esta versión:</span> Desde el{" "}
                    <strong>{formatFechaHoraFicha(fichaTecnica.fechaInicioVigencia || fichaTecnica.fechaCreacion)}</strong> —{" "}
                    <span className="text-emerald-700 dark:text-emerald-300 font-bold">En uso actual</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-0.5">
                        Tiempo Preparación
                      </span>
                      <p className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                        {fichaTecnica.tiempoPreparacion || 1} minutos
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-0.5">
                        Rendimiento / Porciones
                      </span>
                      <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        {fichaTecnica.rendimiento || "1 porción"}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-0.5">
                        Vida Útil
                      </span>
                      <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        {fichaTecnica.vidaUtil || "3-5 días en frío"}
                      </p>
                    </div>
                  </div>

                  {fichaTecnica.procedimiento && (
                    <div className="p-3.5 bg-gray-50 dark:bg-gray-800/50 rounded-2xl border border-gray-100 dark:border-gray-800">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-1">
                        Procedimiento Paso a Paso
                      </span>
                      <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                        {fichaTecnica.procedimiento}
                      </p>
                    </div>
                  )}

                  {fichaTecnica.condicionesAlmacenamiento && (
                    <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/20 rounded-2xl border border-blue-100 dark:border-blue-900/40 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-blue-900 dark:text-blue-200 mb-0.5">
                        <Thermometer className="w-3.5 h-3.5 text-blue-600" />
                        Condiciones de Almacenamiento
                      </div>
                      <p className="text-blue-800 dark:text-blue-300">
                        {fichaTecnica.condicionesAlmacenamiento}
                      </p>
                    </div>
                  )}

                  {/* Historial de Versiones Anteriores del Insumo Preparado */}
                  <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
                    <FichaVersionesHistorial
                      versionActual={fichaTecnica.versionActual || 1}
                      fechaInicioVigencia={fichaTecnica.fechaInicioVigencia || fichaTecnica.fechaCreacion}
                      versionesAnteriores={fichaTecnica.versionesAnteriores || []}
                      datosEntidadActual={
                        fichaTecnica.datosEntidad || {
                          nombre: insumo.nombre,
                          unidadMedida: insumo.unidadMedida,
                          precioUnitario: Number(insumo.precioUnitario ?? insumo.precio ?? 0),
                          descripcion: insumo.descripcion
                        }
                      }
                      nombreEntidad={insumo.nombre}
                      esProducto={false}
                      readOnly={true}
                    />
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 text-center text-xs text-gray-400">
                  Este insumo preparado aún no tiene ficha técnica detallada registrada.
                </div>
              )}
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              TAB 3: LOTES ASOCIADOS AL STOCK
          ═══════════════════════════════════════════════════════════════ */}
          {activeTab === "lotes" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    Lotes Asociados a este Insumo
                  </h4>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Control de trazabilidad por lote y fecha de vencimiento
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  {lotes.length} lote{lotes.length !== 1 ? "s" : ""}
                </span>
              </div>

              {expiredLotes.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-red-800 dark:text-red-200">
                    <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {expiredLotes.length} lote{expiredLotes.length !== 1 ? "s" : ""} vencido{expiredLotes.length !== 1 ? "s" : ""} detectado{expiredLotes.length !== 1 ? "s" : ""}
                      </p>
                      <p className="text-[11px] text-red-700/90 dark:text-red-300/90">
                        Al eliminar un lote vencido se descontarán{" "}
                        <strong>
                          {expiredLotes.reduce((acc, l) => acc + getLoteExpiryInfo(l).cantDisp, 0)}{" "}
                          {insumo.unidadMedida || "und"}
                        </strong>{" "}
                        disponibles del stock del insumo.
                      </p>
                    </div>
                  </div>
                  {onDeleteLotesVencidos && (
                    <button
                      type="button"
                      onClick={handleDeleteAllExpired}
                      disabled={deletingAllVencidos}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow-xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {deletingAllVencidos
                          ? "Eliminando..."
                          : `Eliminar vencidos (${expiredLotes.length})`}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Sección: Lotes y Stock Sin Fecha de Caducidad */}
              {!esPreparado && (lotesSinFecha.length > 0 || stockSinLote > 0) && (
                <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                          Stock y Lotes sin fecha de caducidad ({totalSinFecha} {insumo.unidadMedida || "und"})
                        </p>
                        <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                          Selecciona una cantidad específica para descartar o descarta todo el stock sin vencimiento con su observación en trazabilidad.
                        </p>
                      </div>
                    </div>
                    {onDiscardLoteSinFecha && totalSinFecha > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          openDiscardModal({
                            mode: "todo",
                            maxQty: totalSinFecha,
                            cantidad: totalSinFecha,
                            label: `Todo el stock sin fecha de caducidad (${totalSinFecha} ${insumo.unidadMedida || "und"})`
                          })
                        }
                        disabled={discardingSinFecha}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Descartar todo sin fecha ({totalSinFecha} {insumo.unidadMedida || "und"})</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {lotesSinFecha.map((lot) => {
                      const idLote = lot.idLote || lot.id;
                      const disp = getLoteExpiryInfo(lot).cantDisp;
                      const qtyKey = `lote-${idLote}`;
                      const inputQty = discardQuantities[qtyKey] !== undefined ? discardQuantities[qtyKey] : String(disp);

                      return (
                        <div
                          key={qtyKey}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white/90 dark:bg-gray-900/70 border border-amber-200/70 dark:border-amber-800/50"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>{lot.numeroLote || `Lote #${idLote}`}</span>
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                                Sin fecha
                              </span>
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                              Disponible: <strong>{disp} {insumo.unidadMedida || "und"}</strong>
                              {lot.idCompra ? ` · Compra #${lot.idCompra}` : ""}
                            </p>
                          </div>

                          {onDiscardLoteSinFecha && (
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="flex items-center gap-1.5">
                                <label className="text-xs text-gray-500 dark:text-gray-400 font-medium">Cant:</label>
                                <input
                                  type="number"
                                  min="0.01"
                                  max={disp}
                                  step="any"
                                  value={inputQty}
                                  onChange={(e) =>
                                    setDiscardQuantities((prev) => ({ ...prev, [qtyKey]: e.target.value }))
                                  }
                                  className="w-20 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-gray-800 text-xs font-bold text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-amber-500"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const qtyParsed = parseFloat(inputQty);
                                  if (!Number.isFinite(qtyParsed) || qtyParsed <= 0 || qtyParsed > disp + 0.0001) {
                                    setDiscardError(`La cantidad para "${lot.numeroLote || `Lote #${idLote}`}" debe ser mayor a 0 y menor o igual a ${disp}.`);
                                    return;
                                  }
                                  openDiscardModal({
                                    mode: "lote",
                                    idLote,
                                    numeroLote: lot.numeroLote,
                                    maxQty: disp,
                                    cantidad: qtyParsed,
                                    label: `${qtyParsed} ${insumo.unidadMedida || "und"} del ${lot.numeroLote || `Lote #${idLote}`}`
                                  });
                                }}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 transition-colors cursor-pointer"
                              >
                                Descartar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {stockSinLote > 0 && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white/90 dark:bg-gray-900/70 border border-amber-200/70 dark:border-amber-800/50">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>Stock general sin lote ni fecha de caducidad</span>
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            Disponible: <strong>{stockSinLote} {insumo.unidadMedida || "und"}</strong> (inventario base / sin lote asignado)
                          </p>
                        </div>

                        {onDiscardLoteSinFecha && (
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center gap-1.5">
                              <label className="text-xs text-gray-500 dark:text-gray-400 font-medium">Cant:</label>
                              <input
                                type="number"
                                min="0.01"
                                max={stockSinLote}
                                step="any"
                                value={discardQuantities["sin-lote"] !== undefined ? discardQuantities["sin-lote"] : String(stockSinLote)}
                                onChange={(e) =>
                                  setDiscardQuantities((prev) => ({ ...prev, "sin-lote": e.target.value }))
                                }
                                className="w-20 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-gray-800 text-xs font-bold text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-amber-500"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const rawVal = discardQuantities["sin-lote"] !== undefined ? discardQuantities["sin-lote"] : String(stockSinLote);
                                const qtyParsed = parseFloat(rawVal);
                                if (!Number.isFinite(qtyParsed) || qtyParsed <= 0 || qtyParsed > stockSinLote + 0.0001) {
                                  setDiscardError(`La cantidad a descartar debe ser mayor a 0 y menor o igual a ${stockSinLote}.`);
                                  return;
                                }
                                openDiscardModal({
                                  mode: "sin_lote",
                                  maxQty: stockSinLote,
                                  cantidad: qtyParsed,
                                  label: `${qtyParsed} ${insumo.unidadMedida || "und"} de stock sin lote asignado`
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 transition-colors cursor-pointer"
                            >
                              Descartar
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {!discardConfirm && discardError && (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                      {discardError}
                    </p>
                  )}

                  {/* Confirmación con Observación Obligatoria */}
                  {discardConfirm && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-gray-900 border-2 border-red-300 dark:border-red-700 space-y-3 animate-in fade-in duration-150">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        <div className="text-xs space-y-0.5">
                          <p className="font-bold text-red-700 dark:text-red-300">
                            ¿Está seguro de realizar esta acción?
                          </p>
                          <p className="text-gray-600 dark:text-gray-300">
                            Se descartarán <strong>{discardConfirm.label}</strong> de <strong>{insumo.nombre}</strong>. El stock se descontará inmediatamente y quedará registrado en trazabilidad.
                          </p>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                          Observación / Motivo del descarte <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          rows={2}
                          value={discardObservacion}
                          onChange={(e) => {
                            setDiscardObservacion(e.target.value);
                            if (discardError) setDiscardError("");
                          }}
                          placeholder="Ej: Producto en mal estado, merma de manipulación, empaque roto..."
                          className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs sm:text-sm text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-red-400 resize-none"
                        />
                        {discardError && (
                          <p className="text-xs text-red-600 dark:text-red-400 font-medium mt-1">
                            {discardError}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDiscardConfirm(null);
                            setDiscardError("");
                          }}
                          disabled={discardingSinFecha}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmDiscardSinFecha}
                          disabled={discardingSinFecha}
                          className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{discardingSinFecha ? "Descartando..." : "Sí, confirmar descarte"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {lotes.length === 0 ? (
                <div className="p-8 rounded-2xl bg-gray-50 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 text-center space-y-2">
                  <div className="w-10 h-10 rounded-2xl bg-gray-100 dark:bg-gray-700/50 text-gray-400 flex items-center justify-center mx-auto">
                    <Layers className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Sin lotes registrados
                  </p>
                  <p className="text-[11px] text-gray-400 max-w-sm mx-auto">
                    El stock actual ({stockNum} {insumo.unidadMedida}) proviene del inventario base o fue ingresado sin asignación de lote específico. Al realizar compras con asignación de lotes, se listarán aquí automáticamente.
                  </p>
                </div>
              ) : (
                <div className="border border-gray-100 dark:border-gray-800 rounded-2xl overflow-x-auto touch-scroll-x bg-white dark:bg-gray-800/60 shadow-xs">
                  <table className="w-full min-w-[500px] text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-gray-50/80 dark:bg-gray-800/80 border-b border-gray-100 dark:border-gray-800 text-[10px] uppercase font-bold text-gray-500 dark:text-gray-400">
                        <th className="px-3.5 py-3">Número de Lote</th>
                        <th className="px-3.5 py-3 text-center">Disponible</th>
                        <th className="px-3.5 py-3 text-center">Vencimiento</th>
                        <th className="px-3.5 py-3 text-right">Estado</th>
                        {onDeleteLoteVencido && (
                          <th className="px-3.5 py-3 text-right">Acciones</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {lotes.map((lot, idx) => {
                        const { fechaVenc, estaVencido, diasPorVencer, cantDisp } = getLoteExpiryInfo(lot);

                        return (
                          <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/30 transition-colors">
                            <td className="px-3.5 py-3">
                              <span className="font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                                <Layers className="w-3 h-3 text-blue-500" />
                                {lot.numeroLote}
                              </span>
                              {lot.idCompra && (
                                <span className="text-[10px] text-gray-400 block mt-0.5">
                                  Compra #{lot.idCompra}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-3 text-center">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold text-xs">
                                {cantDisp} {insumo.unidadMedida || "und"}
                              </span>
                            </td>
                            <td className="px-3.5 py-3 text-center">
                              {fechaVenc ? (
                                <span className={`inline-flex items-center gap-1 text-xs font-medium ${estaVencido
                                  ? "text-red-600 dark:text-red-400 font-bold"
                                  : diasPorVencer <= 5
                                    ? "text-amber-600 dark:text-amber-400 font-bold"
                                    : "text-gray-700 dark:text-gray-300"
                                  }`}>
                                  <Calendar className="w-3 h-3 text-amber-500" />
                                  {formatDateSafe(fechaVenc, fechaVenc)}
                                  {estaVencido ? (
                                    <span className="text-[10px] text-red-500 font-bold">(Vencido hace {Math.max(1, Math.abs(diasPorVencer ?? 1))}d)</span>
                                  ) : diasPorVencer === 0 ? (
                                    <span className="text-[10px] text-amber-600 font-bold">(¡Vence hoy!)</span>
                                  ) : diasPorVencer !== null && diasPorVencer <= 5 ? (
                                    <span className="text-[10px] text-amber-600 font-bold">(Vence en {diasPorVencer}d)</span>
                                  ) : null}
                                </span>
                              ) : (
                                <span className="text-gray-400 text-xs">Sin fecha</span>
                              )}
                            </td>
                            <td className="px-3.5 py-3 text-right">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${estaVencido
                                ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 border border-red-200 dark:border-red-800/50"
                                : cantDisp > 0
                                  ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                                  : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400"
                                }`}>
                                {estaVencido ? "VENCIDO" : cantDisp > 0 ? (lot.estado || "ACTIVO") : "AGOTADO"}
                              </span>
                            </td>
                            {onDeleteLoteVencido && (
                              <td className="px-3.5 py-3 text-right">
                                {estaVencido && (lot.idLote || lot.id) ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSingleLote(lot)}
                                    disabled={deletingLoteId === (lot.idLote || lot.id) || deletingAllVencidos}
                                    title={`Eliminar lote vencido (${cantDisp} ${insumo.unidadMedida || "und"} se restarán del stock)`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-red-700 dark:text-red-300 bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-800/60 transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>{deletingLoteId === (lot.idLote || lot.id) ? "..." : "Eliminar"}</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-gray-400">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50">
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(insumo)}
              className="px-4 py-2 text-xs font-bold text-white bg-[#d2414c] hover:bg-[#bf3742] rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>{esPreparado ? "Editar Insumo y Ficha Técnica" : "Editar Insumo"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-xl transition-colors cursor-pointer"
          >
            {asPageView ? "Volver a Insumos" : "Cerrar"}
          </button>
        </div>
    </ModalOrPageView>
  );
}

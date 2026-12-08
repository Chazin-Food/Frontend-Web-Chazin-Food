import { useState, useEffect, useCallback, useRef } from "react";
import { matchesSmartSearch } from "@/shared/utils/searchUtils";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import {
  X,
  ShoppingCart,
  Search,
  Check,
  Trash2,
  ChevronDown,
  Package,
  User,
  CalendarDays,
  DollarSign,
  Sparkles,
  Pencil,
  CheckCircle2,
  Plus,
  Layers,
  ArrowLeft,
  ArrowRight,
  Tag,
  AlertCircle,
  Percent,
  FileText,
  Hash,
  RefreshCw,
  Loader2,
  UploadCloud
} from "lucide-react";
import { comprasService } from "../../servicios/comprasService";
import { proveedoresService } from "../../servicios/proveedoresService";
import { ProveedorModal } from "../proveedores/ProveedorModal";
import { apiClient } from "@/shared/api/apiClient";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { InsumoModal, isSalsaItem } from "../insumos/InsumoModal";
import { validateTexto, validateNumeroPositivo, validateRequerido } from "@/shared/utils/validationUtils";
import { NumberInput } from "@/shared/components/ui/NumberInput";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";
import { uploadImageToCloudinary } from "@/shared/servicios/cloudinaryService";
import { getColombiaDateISO } from "@/shared/utils/dateUtils";
import { isResaleInventoryItem, getUnitShortLabel } from "@/shared/utils/unitUtils";

const QUICK_ADICION_ICONS = [
  { slug: "bacon", label: "Tocineta" },
  { slug: "cheese", label: "Queso" },
  { slug: "fries", label: "Papas" },
  { slug: "sauce", label: "Salsa" },
  { slug: "onion", label: "Cebolla" },
  { slug: "pepper", label: "Jalapeño" },
  { slug: "meat", label: "Carne" },
  { slug: "avocado", label: "Guacamole" },
  { slug: "tomato", label: "Tomate" },
  { slug: "egg", label: "Huevo" },
  { slug: "bread", label: "Pan" },
  { slug: "pickle", label: "Pepinillos" }
];

const inputCls =
  "w-full px-3.5 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 rounded-xl focus:ring-2 focus:ring-[#d2414c] focus:border-transparent transition-colors text-base";
const labelCls =
  "block text-sm font-semibold text-gray-600 dark:text-gray-400 mb-1";

function hoy() {
  return getColombiaDateISO();
}

function generarCodigoLote(idx = 0) {
  const fechaStr = getColombiaDateISO().slice(2).replace(/-/g, "");
  const randomStr = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `LOT-${fechaStr}-${String(idx + 1).padStart(2, "0")}-${randomStr}`;
}

function isEntityActivo(item) {
  if (!item) return false;
  if (Number(item.eliminado || 0) === 1) return false;
  const est = item.estado;
  return est === 1 || est === "1" || est === true || String(est || "").trim().toLowerCase() === "activo";
}

const isProveedorActivo = isEntityActivo;
const isInsumoActivo = isEntityActivo;

function getStockCompraInfo(ins) {
  const descStr = String(ins?.descripcion || "");
  const controlarStock = ins?.controlarStock !== false && !descStr.includes("[SIN_CONTROL_STOCK]") && !descStr.includes("[NO_STOCK_CONTROL]");
  const stockActual = Math.max(0, Number(parseFloat(ins?.stock || 0).toFixed(2)));
  const stockMinimo = Math.max(0, Number(parseFloat(ins?.stockMinimo || 0).toFixed(2)));
  const rawMax = ins?.stockMaximo !== undefined && ins?.stockMaximo !== null ? parseFloat(ins.stockMaximo) : 0;
  const stockMaximo = controlarStock ? Math.max(0, Number(rawMax.toFixed(2))) : 0;
  const tieneTope = controlarStock && stockMaximo > 0;
  const puedeComprar = tieneTope
    ? Math.max(0, Number((stockMaximo - stockActual).toFixed(2)))
    : null;
  return { controlarStock, stockActual, stockMinimo, stockMaximo, tieneTope, puedeComprar };
}

/* ─── LoteEditor: sub-componente para gestionar lotes de un ítem (#79, #80, #82) ─── */
function LoteEditor({ lotes, onLotesChange, totalCantidad }) {
  const addLote = (modo = "auto") => {
    const nuevoCodigo = modo === "auto" ? generarCodigoLote(lotes.length) : "";
    const updated = [
      ...lotes,
      {
        numeroLote: nuevoCodigo,
        fechaVencimiento: "",
        cantidad: "",
        modoLote: modo, // 'auto' | 'manual' (#79)
      },
    ];
    onLotesChange(updated);
  };

  const updateLote = (idx, field, value) => {
    const updated = lotes.map((l, i) => (i === idx ? { ...l, [field]: value } : l));
    onLotesChange(updated);
  };

  const toggleModoLote = (idx) => {
    const lote = lotes[idx];
    const nuevoModo = lote.modoLote === "auto" ? "manual" : "auto";
    const nuevoNumero = nuevoModo === "auto" ? generarCodigoLote(idx) : "";
    updateLote(idx, "modoLote", nuevoModo);
    updateLote(idx, "numeroLote", nuevoNumero);
  };

  const removeLote = (idx) => {
    onLotesChange(lotes.filter((_, i) => i !== idx));
  };

  const cantidadUsada = lotes.reduce((sum, l) => sum + (parseFloat(l.cantidad) || 0), 0);
  const cantidadTotal = parseFloat(totalCantidad) || 0;
  const excede = cantidadTotal > 0 && cantidadUsada > cantidadTotal + 0.001;

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1">
          <Layers className="w-3.5 h-3.5" />
          Lotes con Vencimiento ({lotes.length})
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => addLote("auto")}
            className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 flex items-center gap-0.5"
            title="Asignar lote con código generado automáticamente por el sistema"
          >
            <Plus className="w-3 h-3" />
            + Lote Auto
          </button>
          <button
            type="button"
            onClick={() => addLote("manual")}
            className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-lg border border-blue-200 dark:border-blue-800 hover:bg-blue-100 flex items-center gap-0.5"
            title="Asignar lote con código manual"
          >
            <Plus className="w-3 h-3" />
            + Lote Manual
          </button>
        </div>
      </div>

      {lotes.length === 0 ? (
        <p className="text-[10px] text-gray-400 italic">
          Sin lotes (opcional). Agrega lotes si los insumos vienen con fechas de vencimiento o códigos específicos.
        </p>
      ) : (
        /* Contenedor scrollable cuando hay 5 o más lotes (#80) */
        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
          {lotes.map((l, idx) => {
            const esAuto = l.modoLote !== "manual";
            return (
              <div
                key={idx}
                className="flex items-center gap-2 bg-blue-50/70 dark:bg-blue-900/20 rounded-xl p-2.5 border border-blue-100 dark:border-blue-800/60"
              >
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="Nº Lote (ej: L-001)"
                      value={l.numeroLote}
                      onChange={(e) => updateLote(idx, "numeroLote", e.target.value)}
                      className={`w-full px-2.5 py-1.5 text-xs sm:text-sm border rounded-lg focus:ring-1 focus:ring-blue-400 dark:bg-gray-800 font-mono ${esAuto
                        ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 text-emerald-800 dark:text-emerald-200"
                        : "border-gray-200 dark:border-gray-700 bg-white"
                        }`}
                    />
                    <button
                      type="button"
                      onClick={() => toggleModoLote(idx)}
                      className={`px-2 py-1.5 text-xs font-bold rounded-md shrink-0 uppercase tracking-wider transition-colors ${esAuto
                        ? "bg-emerald-600 text-white"
                        : "bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300"
                        }`}
                      title={esAuto ? "Cambiar a ingreso manual" : "Cambiar a código automático"}
                    >
                      {esAuto ? "Auto" : "Manual"}
                    </button>
                  </div>
                  <input
                    type="date"
                    min={hoy()}
                    value={l.fechaVencimiento}
                    onChange={(e) => updateLote(idx, "fechaVencimiento", e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 dark:bg-gray-800 rounded-lg focus:ring-1 focus:ring-blue-400"
                  />
                </div>
                <div className="w-24 shrink-0">
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-0.5">Cantidad</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0"
                    value={l.cantidad}
                    onKeyDown={(e) => {
                      if (["e", "E", "+", "-"].includes(e.key)) e.preventDefault(); // #78
                    }}
                    onChange={(e) => updateLote(idx, "cantidad", e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 dark:bg-gray-800 rounded-lg focus:ring-1 focus:ring-blue-400 font-bold"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeLote(idx)}
                  className="p-1.5 rounded-lg text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors shrink-0"
                  title="Eliminar lote"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {lotes.length > 0 && (
        <div
          className={`text-xs font-medium flex items-center justify-between px-1 ${excede ? "text-red-500" : "text-gray-500 dark:text-gray-400"
            }`}
        >
          <span className="flex items-center gap-1">
            {excede && <AlertCircle className="w-3.5 h-3.5" />}
            Suma de lotes: <strong>{cantidadUsada}</strong>
            {cantidadTotal > 0 && ` / ${cantidadTotal} ítem`}
          </span>
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
            (Calculado en tiempo real)
          </span>
        </div>
      )}
    </div>
  );
}

/* ─── Main Component: NuevaCompraModal ─── */
export function NuevaCompraModal({ isOpen, onClose, onCreated, initialInsumo, asPageView = false }) {
  const notify = useNotifications();

  const [proveedores, setProveedores] = useState([]);
  const [insumos, setInsumos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const savingProvRef = useRef(false);
  const savingInsumoRef = useRef(false);
  const [submitted, setSubmitted] = useState(false);

  // Modal Crear Proveedor
  const [modalProveedorOpen, setModalProveedorOpen] = useState(false);

  // Modal completo para crear nuevo insumo (#77)
  const [modalNuevoInsumoOpen, setModalNuevoInsumoOpen] = useState(false);

  // Campos principales de la factura de compra (#74, #75, #76)
  const [idProveedor, setIdProveedor] = useState("");
  const [numeroFactura, setNumeroFactura] = useState("");
  const [fechaFactura, setFechaFactura] = useState(hoy());

  // Errores de validación y campos tocados
  const [formErrors, setFormErrors] = useState({});
  const [touched, setTouched] = useState({});

  // Validaciones en vivo para campos principales de compra
  const validateHeaderField = (name, value) => {
    switch (name) {
      case "numeroFactura":
        return validateTexto(value, "El número de factura", { min: 2, max: 50 })?.error || null;
      case "fechaFactura": {
        const reqErr = validateRequerido(value, "La fecha de la factura")?.error;
        if (reqErr) return reqErr;
        const fechaHoy = hoy();
        if (String(value) < fechaHoy) {
          return `La fecha de la factura no puede ser anterior a hoy (${fechaHoy}).`;
        }
        if (String(value) > fechaHoy) {
          return `La fecha de la factura no puede ser posterior a hoy (${fechaHoy}).`;
        }
        return null;
      }
      default:
        return null;
    }
  };

  const handleHeaderBlur = (name) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
    let val = "";
    if (name === "numeroFactura") val = numeroFactura;
    if (name === "fechaFactura") val = fechaFactura;
    const err = validateHeaderField(name, val);
    setFormErrors((prev) => ({ ...prev, [name]: err }));
  };

  const handleHeaderChange = (name, value) => {
    if (name === "numeroFactura") setNumeroFactura(value);
    if (name === "fechaFactura") {
      setFechaFactura(value);
      setTouched((prev) => ({ ...prev, fechaFactura: true }));
      const err = validateHeaderField("fechaFactura", value);
      setFormErrors((prev) => ({ ...prev, fechaFactura: err }));
      return;
    }
    if (touched[name] || submitted) {
      const err = validateHeaderField(name, value);
      setFormErrors((prev) => ({ ...prev, [name]: err }));
    }
  };

  // Ítems en la orden (panel derecho)
  const [ordenItems, setOrdenItems] = useState([]);

  // Panel izquierdo: insumo/reventa seleccionado en configuración
  const [search, setSearch] = useState("");
  const [catalogTypeFilter, setCatalogTypeFilter] = useState("TODOS"); // "TODOS" | "INSUMO_COCINA" | "PRODUCTO_REVENTA"
  const [configurando, setConfigurando] = useState(null); // { insumo, cantidad, precioUnitario, lotes }
  const [mobileTab, setMobileTab] = useState("catalogo"); // "catalogo" | "orden"

  const loadCatalogos = useCallback(async () => {
    try {
      setLoading(true);
      const [prov, ins, cats] = await Promise.all([
        apiClient.get("/proveedores"),
        apiClient.get("/insumos", { params: { tipoItem: "TODOS" } }),
        apiClient.get("/categorias-insumo"),
      ]);
      setProveedores(Array.isArray(prov) ? prov : prov?.data || []);
      setInsumos(Array.isArray(ins) ? ins : ins?.data || []);
      setCategorias(Array.isArray(cats) ? cats : cats?.data || []);
    } catch (err) {
      console.error("Error cargando catálogos:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveProveedor = async (data) => {
    if (savingProvRef.current) return;
    savingProvRef.current = true;
    try {
      const res = await proveedoresService.createProveedor(data);
      const created = res?.data || res;
      notify.success("Proveedor Creado", `"${data.nombre}" fue registrado correctamente.`);
      await loadCatalogos();
      const newId = created?.idProveedor || created?.id;
      if (newId && isProveedorActivo(created)) {
        setIdProveedor(String(newId));
        if (formErrors.idProveedor) setFormErrors((err) => ({ ...err, idProveedor: null }));
      }
      setModalProveedorOpen(false);
    } catch (err) {
      notify.error("Error al crear proveedor", err.message || "No se pudo registrar el proveedor");
    } finally {
      savingProvRef.current = false;
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadCatalogos();
      setSubmitted(false);
      setConfigurando(null);
      setSearch("");
      setCatalogTypeFilter("TODOS");
      setMobileTab("catalogo");
      setIdProveedor("");
      setNumeroFactura("");
      setFechaFactura(hoy());
      setOrdenItems([]);
      setFormErrors({});
      setTouched({});
      setModalNuevoInsumoOpen(false);
    }
  }, [isOpen, loadCatalogos]);

  /* ── Apertura y guardado de nuevo insumo usando InsumoModal completo (#77) ── */
  const handleOpenNuevoInsumo = () => {
    setModalNuevoInsumoOpen(true);
  };

  const handleGuardarNuevoInsumo = async (formData) => {
    if (savingInsumoRef.current) return;
    savingInsumoRef.current = true;
    try {
      const isPrep = formData.tipo === "Preparado";
      const payload = isPrep
        ? {
          nombre: formData.nombre,
          descripcion: formData.descripcion || "",
          unidadMedida: formData.unidadMedida || "und",
          precioVenta: Number(formData.precio) || 0,
          costoTotal: Number(formData.precioUnitario || formData.precio) || 0,
          estado: formData.estado || "Activo",
          esAdicion: formData.esAdicion ? 1 : 0,
          precioAdicion: Number(formData.precioAdicion) || 0,
          imagen: formData.imagen || "",
          porcionMinimaCantidad: formData.porcionMinimaCantidad || null,
          porcionMinimaUnidad: formData.porcionMinimaUnidad || null,
          insumos: (formData.ingredientes || []).map(i => ({
            idInsumo: i.id || i.idInsumo,
            cantidad: i.cantidad,
            unidadMedida: i.unidadMedida || "und"
          })),
          fichaTecnica: formData.fichaTecnica || null
        }
        : {
          nombre: String(formData.nombre || "").trim(),
          idCategoriaInsumo: parseInt(formData.idCategoriaInsumo, 10) || (categorias[0]?.id || 1),
          unidadMedida: formData.unidadMedida || "Kg",
          tamanioPaquete: formData.tamanioPaquete || null,
          precioUnitario: parseFloat(formData.precioUnitario) || 0,
          precioVenta: parseFloat(formData.precioVenta) || 0,
          esProducto: formData.esProducto ? 1 : 0,
          idProveedor: formData.idProveedor ? parseInt(formData.idProveedor, 10) : (idProveedor ? parseInt(idProveedor, 10) : null),
          stock: 0,
          stockMinimo: parseFloat(formData.stockMinimo) || 0,
          stockMaximo: parseFloat(formData.stockMaximo) || 100,
          descripcion: (formData.descripcion || "").trim(),
          incluyeIva: formData.incluyeIva ? 1 : 0,
          porcentajeIva: formData.incluyeIva
            ? (formData.porcentajeIva !== undefined && formData.porcentajeIva !== null && formData.porcentajeIva !== "" && !isNaN(parseFloat(formData.porcentajeIva))
              ? parseFloat(formData.porcentajeIva)
              : 19)
            : 0,
          esAdicion: formData.esAdicion ? 1 : 0,
          precioAdicion: parseFloat(formData.precioAdicion) || 0,
          porcionMinimaCantidad: formData.porcionMinimaCantidad || null,
          porcionMinimaUnidad: formData.porcionMinimaUnidad || null,
          imagen: formData.esAdicion ? (formData.imagen || "bacon") : "",
          estado: formData.estado === "Inactivo" ? 0 : 1,
        };

      const endpoint = isPrep ? "/insumos-preparados" : "/insumos";
      const res = await apiClient.post(endpoint, payload);
      const nuevoItem = res?.data || res;

      const insumoCreado = {
        ...nuevoItem,
        idInsumo: nuevoItem.idInsumo || nuevoItem.id,
        id: nuevoItem.idInsumo || nuevoItem.id,
        nombre: nuevoItem.nombre || payload.nombre,
        unidadMedida: nuevoItem.unidadMedida || payload.unidadMedida,
        precioUnitario: nuevoItem.precioUnitario !== undefined ? nuevoItem.precioUnitario : (payload.precioUnitario || 0),
        precioVenta: nuevoItem.precioVenta !== undefined ? nuevoItem.precioVenta : (payload.precioVenta || 0),
        esProducto: nuevoItem.esProducto !== undefined ? nuevoItem.esProducto : (payload.esProducto || 0),
        stock: nuevoItem.stock !== undefined ? nuevoItem.stock : 0,
        stockMinimo: nuevoItem.stockMinimo !== undefined ? nuevoItem.stockMinimo : (payload.stockMinimo ?? 0),
        stockMaximo: nuevoItem.stockMaximo !== undefined ? nuevoItem.stockMaximo : (payload.stockMaximo ?? (isPrep ? 0 : 100)),
        idProveedor: nuevoItem.idProveedor || payload.idProveedor || null,
        incluyeIva: nuevoItem.incluyeIva !== undefined ? nuevoItem.incluyeIva : (payload.incluyeIva || 0),
        porcentajeIva: nuevoItem.porcentajeIva !== undefined ? nuevoItem.porcentajeIva : (payload.porcentajeIva || 0),
      };

      setInsumos((prev) => [insumoCreado, ...prev]);

      if (!idProveedor && insumoCreado.idProveedor) {
        const provEncontrado = proveedores.find(
          (p) => String(p.idProveedor || p.id) === String(insumoCreado.idProveedor)
        );
        if (isProveedorActivo(provEncontrado)) {
          setIdProveedor(String(insumoCreado.idProveedor));
        }
      }

      setConfigurando({
        insumo: insumoCreado,
        cantidad: "1",
        precioUnitario: String(insumoCreado.precioUnitario || 0),
        lotes: [],
      });

      setSearch(insumoCreado.nombre);
      setModalNuevoInsumoOpen(false);

      notify?.success?.(
        "Insumo Creado",
        `"${insumoCreado.nombre}" se guardó en Gestión de Insumos y se seleccionó para esta compra.`
      );
    } catch (err) {
      console.error("Error al crear insumo desde compras:", err);
      notify?.error?.("Error al crear insumo", err.message || "No se pudo registrar el insumo.");
    } finally {
      savingInsumoRef.current = false;
    }
  };

  useEffect(() => {
    if (isOpen && initialInsumo && insumos.length > 0) {
      const targetId = initialInsumo.idInsumo || initialInsumo.id;
      const targetName = String(initialInsumo.nombre || "").trim().toLowerCase();
      const found =
        (targetId ? insumos.find((i) => Number(i.idInsumo || i.id) === Number(targetId)) : null) ||
        (targetName
          ? insumos.find((i) => String(i.nombre || "").trim().toLowerCase() === targetName)
          : null);
      if (found) {
        if (!isInsumoActivo(found)) {
          notify?.warning?.(
            "Insumo inactivo",
            `El insumo "${found.nombre}" está inactivo y no está disponible para compras hasta que sea activado nuevamente.`
          );
          return;
        }
        if (found.idProveedor) {
          const provEncontrado = proveedores.find(
            (p) => String(p.idProveedor || p.id) === String(found.idProveedor)
          );
          if (isProveedorActivo(provEncontrado)) {
            setIdProveedor(String(found.idProveedor));
          }
        }
        const cantSugerida = Math.max(
          1,
          Math.ceil(Number(found.stockMinimo || 0) * 2 - Number(found.stock || 0))
        );
        setConfigurando({
          insumo: found,
          cantidad: String(cantSugerida > 0 ? cantSugerida : 10),
          precioUnitario: String(found.precioUnitario || 0),
          lotes: [],
        });
      }
    }
  }, [isOpen, initialInsumo, insumos]);

  if (!isOpen) return null;

  /* ── Filtrado de proveedores activos y de insumos activos según proveedor seleccionado ── */
  const proveedoresActivos = proveedores.filter(isProveedorActivo);
  const insumosActivos = insumos.filter(isInsumoActivo);
  const countInsumosCocina = insumosActivos.filter((i) => !isResaleInventoryItem(i)).length;
  const countProductosReventa = insumosActivos.filter((i) => isResaleInventoryItem(i)).length;
  const insumosPorTipo = insumosActivos.filter((i) => {
    if (catalogTypeFilter === "INSUMO_COCINA") return !isResaleInventoryItem(i);
    if (catalogTypeFilter === "PRODUCTO_REVENTA") return isResaleInventoryItem(i);
    return true;
  });
  const selectedProveedorId = idProveedor ? String(idProveedor) : null;
  const insumosAsociados = selectedProveedorId
    ? insumosPorTipo.filter((i) => String(i.idProveedor) === selectedProveedorId)
    : [];
  const insumosOtros = selectedProveedorId
    ? insumosPorTipo.filter((i) => String(i.idProveedor) !== selectedProveedorId)
    : insumosPorTipo;

  const filteredInsumos = (() => {
    const filterList = (list) =>
      search.trim()
        ? list.filter((i) =>
          matchesSmartSearch(
            [
              i.nombre,
              i.categoria,
              i.categoriaNombre,
              i.descripcion,
              isResaleInventoryItem(i) ? "reventa bebida producto directo" : "insumo cocina ingrediente",
              i.id,
              i.idInsumo,
              `#${i.id || i.idInsumo}`,
              i.stock,
              String(i.stock ?? ""),
              i.unidadMedida,
              i.precioUnitario,
              String(i.precioUnitario ?? "")
            ],
            search
          )
        )
        : list;

    if (insumosAsociados.length > 0 && selectedProveedorId) {
      return [
        ...filterList(insumosAsociados).map((i) => ({ ...i, _highlight: true })),
        ...filterList(insumosOtros),
      ];
    }
    return filterList(insumosPorTipo);
  })();

  const idsEnOrden = new Set(ordenItems.map((it) => String(it.insumo?.idInsumo || it.insumo?.id)));

  /* ── Seleccionar insumo para configurar ── */
  const handleSelectInsumo = (insumo) => {
    const idStr = String(insumo.idInsumo || insumo.id);
    const existing = ordenItems.find((it) => String(it.insumo?.idInsumo || it.insumo?.id) === idStr);
    if (existing) {
      setConfigurando({ ...existing });
    } else {
      setConfigurando({
        insumo,
        cantidad: "",
        precioUnitario: insumo.precioUnitario ? String(insumo.precioUnitario) : "",
        lotes: [],
      });
    }
  };

  /* ── Actualización de lotes con suma en tiempo real (#82) ── */
  const handleLotesChange = (newLotes) => {
    const sumLotes = newLotes.reduce((sum, l) => sum + (parseFloat(l.cantidad) || 0), 0);
    setConfigurando((c) => ({
      ...c,
      lotes: newLotes,
      // Si hay lotes con cantidades, sumarlos automáticamente a la cantidad del ítem (#82)
      ...(sumLotes > 0 ? { cantidad: String(sumLotes) } : {}),
    }));
  };

  /* ── Añadir/actualizar ítem en orden con cálculo de IVA individual ── */
  const handleAddToOrden = () => {
    if (!configurando) return;
    if (!isInsumoActivo(configurando.insumo)) {
      notify?.warning?.(
        "Insumo inactivo",
        `El insumo "${configurando.insumo?.nombre || ""}" está inactivo y no se puede incluir en compras.`
      );
      return;
    }
    const cant = parseFloat(configurando.cantidad);
    const precio = parseFloat(configurando.precioUnitario);
    if (!cant || !precio || cant <= 0 || precio <= 0) return;

    // Validar que la compra no exceda el stockMaximo del insumo
    const { stockActual, stockMaximo: stockMax, tieneTope, puedeComprar: espacio } = getStockCompraInfo(configurando.insumo);
    if (tieneTope && stockActual + cant > stockMax) {
      notify?.warning?.(
        "Capacidad Máxima Excedida",
        `No puedes comprar ${cant} ${configurando.insumo?.unidadMedida || "und"} de "${configurando.insumo?.nombre}". Stock actual: ${stockActual}, Stock máximo: ${stockMax} (espacio disponible: ${espacio}). Descarta stock o lotes primero.`
      );
      return;
    }
    const idStr = String(configurando.insumo?.idInsumo || configurando.insumo?.id);
    const subtotal = cant * precio;

    // Determinar si el insumo lleva IVA y su porcentaje
    const llevaIva = Boolean(
      configurando.insumo?.incluyeIva === 1 ||
      configurando.insumo?.incluyeIva === true ||
      configurando.insumo?.incluyeIva === "1"
    );
    const pctIva = llevaIva
      ? (configurando.insumo?.porcentajeIva !== undefined && configurando.insumo?.porcentajeIva !== null && !isNaN(Number(configurando.insumo?.porcentajeIva))
        ? Number(configurando.insumo?.porcentajeIva)
        : 19)
      : 0;
    const itemIva = llevaIva ? Math.round(subtotal * (pctIva / 100)) : 0;
    const itemTotal = subtotal + itemIva;

    const newItem = {
      insumo: configurando.insumo,
      cantidad: String(cant),
      precioUnitario: String(precio),
      subtotal,
      incluyeIva: llevaIva,
      porcentajeIva: pctIva,
      iva: itemIva,
      total: itemTotal,
      lotes: (configurando.lotes || []).filter((l) => l.numeroLote && String(l.numeroLote).trim()),
    };
    setOrdenItems((prev) => {
      const idx = prev.findIndex((it) => String(it.insumo?.idInsumo || it.insumo?.id) === idStr);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = newItem;
        return updated;
      }
      return [...prev, newItem];
    });
    setConfigurando(null);
    setMobileTab("orden");
  };

  const removeFromOrden = (idStr) => {
    setOrdenItems((prev) => prev.filter((it) => String(it.insumo?.idInsumo || it.insumo?.id) !== idStr));
    if (configurando && String(configurando.insumo?.idInsumo || configurando.insumo?.id) === idStr) {
      setConfigurando(null);
    }
  };

  /* ── Cálculos financieros: acumulación de IVA individual por insumo ── */
  const subtotalGeneral = ordenItems.reduce((acc, it) => acc + (it.subtotal || 0), 0);
  const totalIva = ordenItems.reduce((acc, it) => acc + (it.iva || 0), 0);
  const totalGeneral = subtotalGeneral + totalIva;
  const insumosConIvaCount = ordenItems.filter((it) => it.incluyeIva).length;

  /* ── Validaciones de compra (#74) ── */
  const validateForm = () => {
    const errs = {};
    if (!idProveedor || String(idProveedor).trim() === "") {
      errs.idProveedor = "Debes seleccionar un proveedor obligatorio para registrar la compra.";
    }
    if (!numeroFactura.trim()) {
      errs.numeroFactura = "El número de factura es obligatorio.";
    }
    const fechaErr = validateHeaderField("fechaFactura", fechaFactura);
    if (fechaErr) {
      errs.fechaFactura = fechaErr;
    }
    if (ordenItems.length === 0) {
      errs.ordenItems = "Debes agregar al menos un insumo a la compra.";
    }
    const insumoInactivo = ordenItems.find((it) => !isInsumoActivo(it.insumo));
    if (insumoInactivo) {
      errs.inactivo = `El insumo "${insumoInactivo.insumo?.nombre || ""}" está inactivo y no puede incluirse en la compra.`;
    }
    const fechaHoy = hoy();
    const hasLoteVencido = ordenItems.some((it) =>
      (it.lotes || []).some((l) => l.fechaVencimiento && String(l.fechaVencimiento) < fechaHoy)
    );
    if (hasLoteVencido) {
      errs.lotes = `La fecha de vencimiento de los lotes no puede ser anterior a hoy (${fechaHoy}).`;
    }
    return errs;
  };

  /* ── Submit ── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current || saving) return;
    setSubmitted(true);
    const errs = validateForm();
    setFormErrors(errs);

    if (Object.keys(errs).length > 0) {
      if (errs.idProveedor) {
        notify?.warning?.("Proveedor requerido", errs.idProveedor);
      } else if (errs.numeroFactura) {
        notify?.warning?.("Número de factura requerido", errs.numeroFactura);
      } else if (errs.fechaFactura) {
        notify?.warning?.("Fecha de factura inválida", errs.fechaFactura);
      } else if (errs.lotes) {
        notify?.warning?.("Fecha de vencimiento inválida", errs.lotes);
      } else if (errs.inactivo) {
        notify?.warning?.("Insumo inactivo", errs.inactivo);
      } else if (errs.ordenItems) {
        notify?.warning?.("Orden vacía", errs.ordenItems);
      }
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const payload = {
        idProveedor: idProveedor ? parseInt(idProveedor) : null,
        numeroFactura: numeroFactura.trim(),
        fechaFactura,
        fechaCompra: hoy(),
        estado: "RECIBIDA", // Siempre confirmada (#86)
        incluyeIva: totalIva > 0 ? 1 : 0,
        subtotal: subtotalGeneral,
        iva: totalIva,
        total: totalGeneral,
        detalles: ordenItems.map((it) => {
          const lotesValidos = (it.lotes || [])
            .filter((l) => l.numeroLote && String(l.numeroLote).trim())
            .map((l) => ({
              numeroLote: String(l.numeroLote).trim(),
              cantidad: parseFloat(l.cantidad) || parseFloat(it.cantidad) || 0,
              fechaVencimiento:
                l.fechaVencimiento && String(l.fechaVencimiento).trim()
                  ? String(l.fechaVencimiento).trim()
                  : null,
            }));

          const primerLote = lotesValidos[0];
          const numLote = primerLote ? primerLote.numeroLote : null;
          const fVenc = primerLote ? primerLote.fechaVencimiento : null;

          return {
            idInsumo: parseInt(it.insumo?.idInsumo || it.insumo?.id),
            cantidad: parseFloat(it.cantidad),
            precioUnitario: parseFloat(it.precioUnitario),
            subtotal: it.subtotal,
            incluyeIva: it.incluyeIva ? 1 : 0,
            porcentajeIva: it.porcentajeIva || 0,
            iva: it.iva || 0,
            lotes: lotesValidos,
            ...(numLote ? { numeroLote: numLote } : {}),
            ...(fVenc ? { fechaVencimiento: fVenc } : {}),
          };
        }),
      };

      await comprasService.createCompra(payload);
      onCreated?.();
      onClose();
    } catch (err) {
      console.error("Error al registrar compra:", err);
      notify?.error?.("Error al guardar compra", err.message || "No se pudo registrar la compra.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const configurandoId = configurando ? String(configurando.insumo?.idInsumo || configurando.insumo?.id) : null;
  const configurandoSubtotal =
    (parseFloat(configurando?.cantidad) || 0) * (parseFloat(configurando?.precioUnitario) || 0);

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Compras"
      pageMaxWidthClass="max-w-[1440px]"
      pageCardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full flex flex-col overflow-hidden h-[calc(100dvh-9rem)] sm:h-[calc(100dvh-10rem)] lg:h-[calc(100dvh-11rem)] min-h-[480px]"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 bg-black/60 backdrop-blur-sm"
      cardClassName="relative bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-[96vw] xl:max-w-[1440px] h-[94dvh] max-h-[94dvh] flex flex-col overflow-hidden border border-gray-100 dark:border-gray-800"
      cardStyle={{ animation: "fadeInScale 0.22s ease-out" }}
      afterCard={
        <>
          <style>{`
            @keyframes fadeInScale {
              from { opacity: 0; transform: scale(0.97); }
              to   { opacity: 1; transform: scale(1); }
            }
          `}</style>

          {/* Modal de Proveedor Completo (#74) — se mantiene como modal rápido para conservar borrador de compra */}
          <ProveedorModal
            isOpen={modalProveedorOpen}
            onClose={() => setModalProveedorOpen(false)}
            onSave={handleSaveProveedor}
            proveedores={proveedores}
          />

          {/* Modal de Insumo Completo (#77) — se mantiene como modal rápido para conservar borrador de compra */}
          <InsumoModal
            isOpen={modalNuevoInsumoOpen}
            onClose={() => setModalNuevoInsumoOpen(false)}
            onSave={handleGuardarNuevoInsumo}
            categorias={categorias}
            proveedores={proveedores}
            insumosDisponibles={insumos}
          />
        </>
      }
    >
        {/* ── Header Claro y Directo ── */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-b border-gray-100 dark:border-gray-800 shrink-0 bg-gradient-to-r from-white to-gray-50/80 dark:from-gray-900 dark:to-gray-900">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-[#fff5f5] dark:bg-rose-950/40 border border-[#f5d6d6] dark:border-rose-900/40 flex items-center justify-center shadow-2xs shrink-0">
              <ShoppingCart className="w-5 h-5 text-[#d2414c]" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-gray-100 leading-tight">
                Nueva Compra de Insumos
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                Sigue los 3 pasos: factura, insumos y confirmación — el inventario se actualiza automáticamente
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── Paso 1: Datos de la Factura (Proveedor, Nº Factura, Fecha) ── */}
        <div className="px-5 sm:px-6 py-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-850 shrink-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#d2414c] text-white text-xs font-black inline-flex items-center justify-center shrink-0">
                1
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                Datos de la Factura
              </span>
            </div>
            {idProveedor && insumosAsociados.length > 0 && (
              <div className="hidden md:flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-medium">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{insumosAsociados.length} insumos de este proveedor destacados primero</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
            {/* Proveedor Obligatorio (#74) */}
            <div className="sm:col-span-5">
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                  Proveedor <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setModalProveedorOpen(true)}
                  className="text-xs font-bold text-[#d2414c] hover:text-[#bf3742] flex items-center gap-1 hover:underline cursor-pointer"
                  title="Crear un nuevo proveedor con el formulario completo del módulo"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Nuevo Proveedor</span>
                </button>
              </div>
              <div className="relative">
                <select
                  value={idProveedor}
                  onChange={(e) => {
                    setIdProveedor(e.target.value);
                    if (formErrors.idProveedor) setFormErrors((err) => ({ ...err, idProveedor: null }));
                  }}
                  className={`w-full pl-3.5 pr-9 py-2 border rounded-xl dark:bg-gray-800 dark:text-gray-100 text-sm font-semibold appearance-none transition-colors ${(touched.idProveedor || submitted) && formErrors.idProveedor
                    ? "border-red-500 bg-red-50/40 text-red-900 focus:ring-red-400"
                    : "border-gray-200 dark:border-gray-700 bg-white"
                    }`}
                >
                  <option value="">
                    {proveedoresActivos.length === 0
                      ? "-- No hay proveedores activos disponibles --"
                      : "-- Selecciona un proveedor --"}
                  </option>
                  {proveedoresActivos.map((p) => (
                    <option key={p.idProveedor || p.id} value={p.idProveedor || p.id}>
                      {p.nombre} {p.nit ? `(${p.nit})` : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {(touched.idProveedor || submitted) && formErrors.idProveedor && (
                <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{formErrors.idProveedor}</span>
                </p>
              )}
            </div>

            {/* Número de Factura (#76) */}
            <div className="sm:col-span-4">
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Nº Factura <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Ej. FAC-00124"
                  value={numeroFactura}
                  onBlur={() => handleHeaderBlur("numeroFactura")}
                  onChange={(e) => handleHeaderChange("numeroFactura", e.target.value)}
                  className={`w-full pl-9 pr-3 py-2 border rounded-xl dark:bg-gray-800 dark:text-gray-100 text-sm font-semibold uppercase transition-colors ${(touched.numeroFactura || submitted) && formErrors.numeroFactura
                    ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                    : "border-gray-200 dark:border-gray-700 bg-white"
                    }`}
                />
              </div>
              {(touched.numeroFactura || submitted) && formErrors.numeroFactura && (
                <p className="flex items-center gap-1 text-xs text-red-500 mt-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {formErrors.numeroFactura}
                </p>
              )}
            </div>

            {/* Fecha de la Factura (#75) */}
            <div className="sm:col-span-3">
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Fecha Factura <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <CalendarDays className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  min={hoy()}
                  max={hoy()}
                  value={fechaFactura}
                  onBlur={() => handleHeaderBlur("fechaFactura")}
                  onChange={(e) => handleHeaderChange("fechaFactura", e.target.value)}
                  className={`w-full pl-9 pr-3 py-2 border rounded-xl dark:bg-gray-800 dark:text-gray-100 text-sm font-medium transition-colors ${(touched.fechaFactura || submitted) && formErrors.fechaFactura
                    ? "border-red-500 bg-red-50/50 text-red-900 focus:ring-red-400"
                    : "border-gray-200 dark:border-gray-700 bg-white"
                    }`}
                />
              </div>
              {(touched.fechaFactura || submitted) && formErrors.fechaFactura && (
                <p className="flex items-center gap-1 text-xs text-red-500 mt-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {formErrors.fechaFactura}
                </p>
              )}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-gray-400 text-sm py-16">
            Cargando catálogos...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden min-h-0">
            {/* ── Selector de Pestaña Móvil / Tablet (< 1024px) ── */}
            <div className="flex lg:hidden border-b border-gray-200 dark:border-gray-800 bg-gray-50/90 dark:bg-gray-850 p-1.5 shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => setMobileTab("catalogo")}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${mobileTab === "catalogo"
                  ? "bg-white dark:bg-gray-800 text-[#d2414c] shadow-xs border border-gray-200/60 dark:border-gray-700/60"
                  : "text-gray-500 hover:text-gray-700 dark:text-gray-400"
                  }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>1. Catálogo</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("orden")}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${mobileTab === "orden"
                  ? "bg-white dark:bg-gray-800 text-[#d2414c] shadow-xs border border-gray-200/60 dark:border-gray-700/60"
                  : "text-gray-500 hover:text-gray-700 dark:text-gray-400"
                  }`}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>2. Orden ({ordenItems.length})</span>
                {totalGeneral > 0 && (
                  <span className="text-[10px] font-extrabold text-[#d2414c] ml-1">
                    ${totalGeneral.toLocaleString("es-CO")}
                  </span>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden min-h-0">
              {/* ─────────────────────────────────────────────────
                  PASO 2 (IZQUIERDA, 7 cols) — Catálogo o Configuración Enfocada (Cero doble scroll)
              ───────────────────────────────────────────────── */}
              <div
                className={`${mobileTab === "catalogo" ? "flex" : "hidden"
                  } lg:flex lg:col-span-7 border-r border-gray-100 dark:border-gray-800 flex-col overflow-hidden min-h-0`}
              >
                {!configurando ? (
                  <>
                    <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800 shrink-0 space-y-2.5 bg-white dark:bg-gray-900">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-[#d2414c] text-white text-xs font-black inline-flex items-center justify-center shrink-0">
                            2
                          </span>
                          <p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">
                            Selecciona Insumos o Productos de Reventa
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-xs font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                            {filteredInsumos.length}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenNuevoInsumo()}
                          className="px-3 py-1.5 text-xs font-bold text-white bg-[#d2414c] hover:bg-[#bf3742] rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer shrink-0"
                          title="Crear un nuevo insumo de cocina y agregarlo a esta compra (#77)"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>Nuevo Insumo</span>
                        </button>
                      </div>

                      {/* Tabs tipados: Todos | Insumos de Cocina | Productos de Reventa */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[
                          { id: "TODOS", label: `Todos (${insumosActivos.length})` },
                          { id: "INSUMO_COCINA", label: `Insumos Cocina (${countInsumosCocina})` },
                          { id: "PRODUCTO_REVENTA", label: `Productos Reventa (${countProductosReventa})` }
                        ].map((tab) => {
                          const active = catalogTypeFilter === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setCatalogTypeFilter(tab.id)}
                              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                active
                                  ? tab.id === "PRODUCTO_REVENTA"
                                    ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                                    : "bg-[#d2414c] text-white border-[#d2414c] shadow-2xs"
                                  : "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700"
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="relative">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Buscar insumo o producto de reventa por nombre..."
                          className="w-full pl-10 pr-9 py-2.5 border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 dark:text-gray-100 rounded-xl text-sm focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-[#d2414c]/30 focus:border-[#d2414c] outline-none transition-colors"
                        />
                        {search && (
                          <button
                            type="button"
                            onClick={() => setSearch("")}
                            aria-label="Limpiar búsqueda de insumos"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Lista de insumos limpia, legible y con scroll interno propio */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-2 custom-modal-scrollbar">
                      {filteredInsumos.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center py-8 text-center px-4 space-y-3">
                          <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-gray-800 text-gray-400 flex items-center justify-center">
                            <Package className="w-6 h-6" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                              {search ? `No encontramos "${search}"` : "No hay insumos disponibles"}
                            </p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              Puedes crearlo ahora mismo sin perder los datos de la compra.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenNuevoInsumo(search)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#d2414c] hover:bg-[#bf3742] text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                            <span>Crear {search ? `"${search}"` : "Nuevo Insumo"}</span>
                          </button>
                        </div>
                      ) : (
                        filteredInsumos.map((ins) => {
                          const idStr = String(ins.idInsumo || ins.id);
                          const enOrden = idsEnOrden.has(idStr);
                          const { stockActual, stockMaximo, tieneTope, puedeComprar } = getStockCompraInfo(ins);
                          const unidad = ins.unidadMedida || "und";

                          return (
                            <button
                              key={idStr}
                              type="button"
                              onClick={() => handleSelectInsumo(ins)}
                              className={`w-full text-left px-4 py-3 rounded-2xl border transition-all flex items-center justify-between gap-3 group cursor-pointer ${
                                enOrden
                                  ? "bg-emerald-50/80 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800 hover:border-emerald-300"
                                  : ins._highlight
                                    ? "bg-blue-50/50 dark:bg-blue-900/10 border-blue-200/70 dark:border-blue-900/40 hover:border-[#d2414c]/40 hover:bg-blue-50/80"
                                    : "bg-white dark:bg-gray-800/50 border-gray-200/80 dark:border-gray-700/60 hover:border-[#d2414c]/45 hover:bg-gray-50/70 dark:hover:bg-gray-800"
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  {ins._highlight && (
                                    <Tag className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                  )}
                                  <span className="font-bold text-sm sm:text-[15px] text-gray-900 dark:text-gray-100 truncate">
                                    {ins.nombre}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-700 text-[11px] font-semibold text-gray-600 dark:text-gray-300 shrink-0">
                                    {getUnitShortLabel(unidad)}
                                  </span>
                                  {isResaleInventoryItem(ins) ? (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold shrink-0">
                                      Reventa
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold shrink-0">
                                      Insumo
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="text-gray-500 dark:text-gray-400">
                                    Stock: <strong className="text-gray-800 dark:text-gray-200">{stockActual.toLocaleString("es-CO")}</strong>
                                    {tieneTope ? ` / Máx. ${stockMaximo.toLocaleString("es-CO")}` : ""}
                                  </span>

                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                      !tieneTope
                                        ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300"
                                        : puedeComprar > 0
                                          ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                                          : "bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400"
                                    }`}
                                  >
                                    {tieneTope
                                      ? puedeComprar > 0
                                        ? `Disponible: ${puedeComprar.toLocaleString("es-CO")} ${unidad}`
                                        : "En tope máximo"
                                      : "Sin tope"}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <div className="text-right">
                                  <span className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100 block tabular-nums">
                                    Compra: ${Number(ins.precioUnitario || 0).toLocaleString("es-CO")}
                                  </span>
                                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block tabular-nums">
                                    {Number(ins.precioVenta || 0) > 0
                                      ? `Venta: $${Number(ins.precioVenta).toLocaleString("es-CO")} / ${unidad}`
                                      : `Venta: — / ${unidad}`}
                                  </span>
                                </div>

                                {enOrden ? (
                                  <span className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-2xs">
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                    <span>En orden</span>
                                  </span>
                                ) : (
                                  <span className="px-3 py-1.5 rounded-xl bg-[#fff5f5] dark:bg-rose-950/40 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 group-hover:bg-[#d2414c] group-hover:text-white group-hover:border-[#d2414c] text-xs font-bold inline-flex items-center gap-1 transition-colors">
                                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                    <span>Elegir</span>
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </>
                ) : (() => {
                  const stockInfo = getStockCompraInfo(configurando.insumo);
                  const unidadCfg = configurando.insumo?.unidadMedida || "und";
                  const cantCfg = parseFloat(configurando.cantidad) || 0;
                  const excedeCapacidad = stockInfo.tieneTope && cantCfg > 0 && stockInfo.stockActual + cantCfg > stockInfo.stockMaximo;
                  const stockProyectado = Number((stockInfo.stockActual + cantCfg).toFixed(2));

                  return (
                    <div className="flex flex-col flex-1 min-h-0 bg-white dark:bg-gray-900">
                      {/* Barra superior de retorno al catálogo */}
                      <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800 bg-[#fff9f9] dark:bg-rose-950/20 flex items-center justify-between gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfigurando(null)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-[#d2414c] hover:text-[#d2414c] transition-colors cursor-pointer shrink-0"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Volver al catálogo</span>
                        </button>
                        <div className="min-w-0 text-right">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#d2414c] block">
                            Configurando insumo
                          </span>
                          <span className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-white truncate block">
                            {configurando.insumo?.nombre}
                          </span>
                        </div>
                      </div>

                      {/* Cuerpo limpio de configuración sin competir con la lista */}
                      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-modal-scrollbar">
                        {/* Indicadores de Stock */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700">
                            <span className="block text-[11px] font-semibold text-gray-400 uppercase">Stock Actual</span>
                            <span className="text-sm font-extrabold text-gray-900 dark:text-gray-100">
                              {stockInfo.stockActual.toLocaleString("es-CO")} {unidadCfg}
                            </span>
                          </div>
                          <div className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700">
                            <span className="block text-[11px] font-semibold text-gray-400 uppercase">Stock Mínimo</span>
                            <span className="text-sm font-extrabold text-amber-600 dark:text-amber-400">
                              {stockInfo.stockMinimo.toLocaleString("es-CO")} {unidadCfg}
                            </span>
                          </div>
                          <div className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700">
                            <span className="block text-[11px] font-semibold text-gray-400 uppercase">Stock Máximo</span>
                            <span className="text-sm font-extrabold text-blue-600 dark:text-blue-400">
                              {stockInfo.tieneTope ? `${stockInfo.stockMaximo.toLocaleString("es-CO")} ${unidadCfg}` : "Sin tope"}
                            </span>
                          </div>
                          <div
                            className={`px-3 py-2 rounded-xl border ${!stockInfo.tieneTope
                                ? "bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800"
                                : stockInfo.puedeComprar > 0
                                  ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                                  : "bg-red-50/90 dark:bg-red-950/30 border-red-200 dark:border-red-800"
                              }`}
                          >
                            <span className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase">Puedes Comprar</span>
                            <span
                              className={`text-sm font-black ${!stockInfo.tieneTope
                                  ? "text-indigo-700 dark:text-indigo-300"
                                  : stockInfo.puedeComprar > 0
                                    ? "text-emerald-700 dark:text-emerald-300"
                                    : "text-red-600 dark:text-red-400"
                                }`}
                            >
                              {stockInfo.tieneTope ? `${stockInfo.puedeComprar.toLocaleString("es-CO")} ${unidadCfg}` : "Sin límite"}
                            </span>
                          </div>
                        </div>

                        {/* Cantidad y Precio Unitario */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200">
                                Cantidad ({unidadCfg}) <span className="text-red-500">*</span>
                              </label>
                              {stockInfo.tieneTope && stockInfo.puedeComprar > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setConfigurando((c) => ({ ...c, cantidad: String(stockInfo.puedeComprar) }))}
                                  className="text-xs font-bold px-2 py-0.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer"
                                  title="Completar con la cantidad máxima disponible para comprar"
                                >
                                  Usar máx: {stockInfo.puedeComprar.toLocaleString("es-CO")}
                                </button>
                              )}
                            </div>
                            <NumberInput
                              min="0.01"
                              step="1"
                              formatThousands={true}
                              allowDecimals={true}
                              placeholder="0"
                              value={configurando.cantidad}
                              onChange={(e) =>
                                setConfigurando((c) => ({ ...c, cantidad: e.target.value }))
                              }
                              className={inputCls + " text-base font-semibold"}
                              autoFocus
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200">
                                <DollarSign className="inline w-4 h-4 -mt-0.5" /> Precio de Compra <span className="text-red-500">*</span>
                              </label>
                              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
                                Venta: {Number(configurando.insumo?.precioVenta || 0) > 0
                                  ? `$${Number(configurando.insumo.precioVenta).toLocaleString("es-CO")}`
                                  : "Sin definir"}
                              </span>
                            </div>
                            <NumberInput
                              min="0"
                              step="1000"
                              formatThousands={true}
                              placeholder="0"
                              value={configurando.precioUnitario}
                              onChange={(e) =>
                                setConfigurando((c) => ({ ...c, precioUnitario: e.target.value }))
                              }
                              className={inputCls + " text-base font-semibold"}
                            />
                          </div>
                        </div>

                        {cantCfg > 0 && (
                          <div
                            className={`px-3.5 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${excedeCapacidad
                                ? "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold"
                                : "bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300"
                              }`}
                          >
                            <span>
                              Stock tras compra:{" "}
                              <strong className="text-gray-900 dark:text-white">
                                {stockProyectado.toLocaleString("es-CO")} {unidadCfg}
                              </strong>
                              {stockInfo.tieneTope && ` / Máx: ${stockInfo.stockMaximo.toLocaleString("es-CO")} ${unidadCfg}`}
                            </span>
                            {excedeCapacidad && (
                              <span className="font-bold">
                                Excede el máximo (máx. {stockInfo.puedeComprar.toLocaleString("es-CO")} {unidadCfg})
                              </span>
                            )}
                          </div>
                        )}

                        {configurandoSubtotal > 0 && (
                          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="text-gray-600 dark:text-gray-300">
                              Subtotal: <strong className="text-gray-900 dark:text-gray-100">${configurandoSubtotal.toLocaleString("es-CO")}</strong>
                            </span>
                            {Boolean(configurando.insumo?.incluyeIva) ? (
                              <span className="text-blue-600 dark:text-blue-400 font-semibold bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-lg border border-blue-200 dark:border-blue-800 text-xs">
                                + IVA ({Number(configurando.insumo?.porcentajeIva) || 0}%): ${Math.round(configurandoSubtotal * ((Number(configurando.insumo?.porcentajeIva) || 0) / 100)).toLocaleString("es-CO")}
                              </span>
                            ) : (
                              <span className="text-gray-500 font-medium bg-gray-200/70 dark:bg-gray-700 px-2.5 py-0.5 rounded-lg text-xs">
                                Exento de IVA
                              </span>
                            )}
                            <span className="font-black text-[#d2414c]">
                              Total ítem: ${Math.round(configurandoSubtotal * (1 + (configurando.insumo?.incluyeIva ? ((Number(configurando.insumo?.porcentajeIva) || 0) / 100) : 0))).toLocaleString("es-CO")}
                            </span>
                          </div>
                        )}

                        {/* Lotes */}
                        <LoteEditor
                          lotes={configurando.lotes || []}
                          onLotesChange={handleLotesChange}
                          totalCantidad={configurando.cantidad}
                        />
                      </div>

                      {/* Pie fijo del editor de insumo */}
                      <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900 flex gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfigurando(null)}
                          className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleAddToOrden}
                          disabled={
                            !configurando.cantidad ||
                            !configurando.precioUnitario ||
                            parseFloat(configurando.cantidad) <= 0 ||
                            parseFloat(configurando.precioUnitario) <= 0
                          }
                          className="flex-[2] py-2.5 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {idsEnOrden.has(configurandoId || "")
                            ? "Actualizar en Orden →"
                            : "Añadir a la Orden →"}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* ─────────────────────────────────────────────────
                  PASO 3 (DERECHA, 5 cols) — Orden de Compra
              ───────────────────────────────────────────────── */}
              <div
                className={`${mobileTab === "orden" ? "flex" : "hidden"
                  } lg:flex lg:col-span-5 flex-col overflow-hidden min-h-0 bg-gray-50/50 dark:bg-gray-900`}
              >
                <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800 shrink-0 bg-white dark:bg-gray-900">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#d2414c] text-white text-xs font-black inline-flex items-center justify-center shrink-0">
                        3
                      </span>
                      <p className="text-sm font-bold text-gray-800 dark:text-gray-100">
                        Detalle de Compra
                      </p>
                    </div>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#d2414c]/10 text-[#d2414c] font-bold">
                      {ordenItems.length} insumo{ordenItems.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                </div>

                {/* Lista de ítems de la orden (cero scrollbar cuando está vacía; scroll interno cuando hay varios ítems) */}
                {ordenItems.length === 0 ? (
                  <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 py-4 text-center gap-2.5 text-gray-400">
                    <div className="w-12 h-12 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 flex items-center justify-center shadow-2xs">
                      <ShoppingCart className="w-6 h-6 text-gray-300 dark:text-gray-600" />
                    </div>
                    <div className="max-w-xs space-y-1">
                      <p className="text-sm font-bold text-gray-600 dark:text-gray-300">
                        Tu orden está vacía
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                        Haz clic en <strong className="text-[#d2414c]">+ Elegir</strong> en cualquier insumo de la izquierda para ingresar cantidad, precio y agregarlo aquí.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5 custom-modal-scrollbar">
                    {ordenItems.map((it) => {
                      const idStr = String(it.insumo?.idInsumo || it.insumo?.id);
                      const cantNum = parseFloat(it.cantidad) || 0;
                      const precioNum = parseFloat(it.precioUnitario) || 0;
                      const subtotalNum = it.subtotal !== undefined ? it.subtotal : (cantNum * precioNum);
                      const ivaNum = it.iva !== undefined ? it.iva : 0;
                      const totalNum = subtotalNum + ivaNum;
                      const pctIva = it.incluyeIva ? (Number(it.porcentajeIva) || 0) : 0;

                      return (
                        <div
                          key={idStr}
                          className="bg-white dark:bg-gray-800/80 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 p-3.5 shadow-2xs space-y-2.5 transition-all hover:border-gray-300 dark:hover:border-gray-600"
                        >
                          {/* Cabecera del ítem */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                                  {it.insumo?.nombre}
                                </p>
                                {isResaleInventoryItem(it.insumo) ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold">
                                    Reventa
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold">
                                    Insumo
                                  </span>
                                )}
                                {it.incluyeIva ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-bold">
                                    <Percent className="w-2.5 h-2.5" />
                                    IVA {pctIva}%
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-700 text-[11px] font-medium">
                                    Exento IVA
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectInsumo(it.insumo);
                                  setMobileTab("catalogo");
                                }}
                                className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors cursor-pointer"
                                title="Editar cantidad o costo"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeFromOrden(idStr)}
                                className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
                                title="Quitar ítem"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Desglose claro y compacto */}
                          <div className="bg-gray-50 dark:bg-gray-900/60 rounded-xl px-3 py-2 border border-gray-100 dark:border-gray-800 space-y-1 text-xs">
                            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
                              <span className="font-semibold text-gray-800 dark:text-gray-200">
                                {it.cantidad} {it.insumo?.unidadMedida || "und"} × Compra ${precioNum.toLocaleString("es-CO")}
                              </span>
                              <span className="font-semibold text-gray-700 dark:text-gray-300 tabular-nums">
                                ${subtotalNum.toLocaleString("es-CO")}
                              </span>
                            </div>
                            {Number(it.insumo?.precioVenta || 0) > 0 && (
                              <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                                <span>Precio de venta insumo:</span>
                                <span className="font-bold tabular-nums">
                                  ${Number(it.insumo.precioVenta).toLocaleString("es-CO")} / {it.insumo?.unidadMedida || "und"}
                                </span>
                              </div>
                            )}

                            {it.incluyeIva && (
                              <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 font-medium">
                                <span>IVA ({pctIva}%):</span>
                                <span className="font-bold tabular-nums">+${ivaNum.toLocaleString("es-CO")}</span>
                              </div>
                            )}

                            <div className="pt-1 border-t border-gray-200/70 dark:border-gray-800 flex items-center justify-between font-bold">
                              <span className="text-gray-700 dark:text-gray-200">Total ítem:</span>
                              <span className="text-sm font-black text-[#d2414c] tabular-nums">
                                ${totalNum.toLocaleString("es-CO")}
                              </span>
                            </div>
                          </div>

                          {/* Lotes */}
                          {it.lotes && it.lotes.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {it.lotes.map((l, li) => (
                                <span
                                  key={li}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800 text-[11px] text-blue-700 dark:text-blue-300 font-medium"
                                >
                                  <Layers className="w-3 h-3" />
                                  {l.numeroLote}
                                  {l.cantidad && <span>({l.cantidad})</span>}
                                  {l.fechaVencimiento && (
                                    <span className="text-amber-600 dark:text-amber-400">
                                      · Vence: {l.fechaVencimiento}
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Resumen financiero compacto y claro */}
                <div className="px-5 py-3 border-t border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 shrink-0 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm text-gray-600 dark:text-gray-300">
                    <span>Subtotal base:</span>
                    <span className="font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                      ${subtotalGeneral.toLocaleString("es-CO")}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm text-blue-600 dark:text-blue-400">
                    <span className="flex items-center gap-1 font-medium">
                      <Percent className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>IVA ({insumosConIvaCount} de {ordenItems.length} gravan):</span>
                    </span>
                    <span className="font-bold tabular-nums">
                      +${totalIva.toLocaleString("es-CO")}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
                    <span className="font-black text-sm sm:text-base text-gray-900 dark:text-gray-100">
                      Total de la Compra
                    </span>
                    <span className="text-xl sm:text-2xl font-black text-[#d2414c] tabular-nums">
                      ${totalGeneral.toLocaleString("es-CO")}
                    </span>
                  </div>
                </div>

                {/* Footer de acción */}
                <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/50 flex gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 py-2.5 text-sm font-semibold rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving || ordenItems.length === 0}
                    className="flex-[2] flex items-center justify-center gap-2 py-2.5 bg-[#d2414c] hover:bg-[#bf3742] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {saving ? "Confirmando..." : "Confirmar Compra"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

    </ModalOrPageView>
  );
}

export default NuevaCompraModal;

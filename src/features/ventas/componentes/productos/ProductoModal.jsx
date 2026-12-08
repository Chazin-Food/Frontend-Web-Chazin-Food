import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { 
  X, Utensils, UploadCloud, Loader2, Plus, Trash2, Layers, Camera, 
  Sparkles, Lightbulb, AlertCircle, Calculator, Lock, FileText, 
  Search, Check, ChevronDown, ChevronRight, CheckCircle2, PackageCheck, 
  Info, Eye, ArrowRight, ArrowLeft, ArrowUp, ArrowDown, Copy, History, RotateCcw, ChefHat, ArrowRightLeft, SlidersHorizontal,
  Ban, AlertTriangle, DollarSign
} from "lucide-react";
import { NumberInput } from "@/shared/components/ui/NumberInput";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import {
  FichaTecnicaProducto,
  checkInsumoInvalido,
  FASES_DEFAULT,
  desglosarProcedimiento,
  serializarPasos
} from "@/features/fichas-tecnicas/componentes/FichaTecnicaProducto";
import { adicionesService } from "@/features/compras/servicios/adicionesService";
import { productosService } from "@/features/ventas/servicios/productosService";
import { insumosService } from "@/features/compras/servicios/insumosService";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { REVENTA_UNIT_OPTIONS, normalizeUnit, isResaleInventoryItem } from "@/shared/utils/unitUtils";
import { getAdditionEmoji, isDummyOrBaseVariant } from "@/shared/utils/foodEmojiUtils";
import { isVariantActive, isVariantFromEvent } from "@/shared/utils/productVariantUtils";
import { FoodIcon, FoodIconBadge } from "@/shared/components/ui/FoodIcon";
import { uploadImageToCloudinary } from "@/shared/servicios/cloudinaryService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { validateTexto, validateNumeroPositivo } from "@/shared/utils/validationUtils";
import { 
  calculateInsumoCost,
  calculateRecipeTotals,
  calculateSuggestedSalePriceFromCost,
  resolveRecetaUnidadYCantidad, 
  getUnidadesCompatibles, 
  normalizeUnidadMedida, 
  convertirUnidadYCantidad,
  getMaxCantidadByUnidad,
  checkStockSuficiente
} from "@/features/fichas-tecnicas/utils/costoUtils";
import { matchesSmartSearch } from "@/shared/utils/searchUtils";
import {
  isSizeVariantName,
  detectVariantSizeInfo,
  scaleQuantityByFactor,
  buildVariantDetallesFromBase,
  reconstructVariantDetallesFromDeltas,
  computeInsumosModificadosDeltas,
  resolveDrinkInsumoId,
  buildDefaultDrinkVariantDetalles,
  classifyVariantCategory,
  classifyVariantIngredientStatus,
  summarizeVariantExtras
} from "../../utils/variantFichaUtils";

export {
  isSizeVariantName,
  detectVariantSizeInfo,
  scaleQuantityByFactor,
  buildVariantDetallesFromBase,
  reconstructVariantDetallesFromDeltas,
  computeInsumosModificadosDeltas,
  resolveDrinkInsumoId,
  buildDefaultDrinkVariantDetalles,
  classifyVariantCategory,
  classifyVariantIngredientStatus,
  summarizeVariantExtras
};

export const getDefaultDrinkImageForSize = (sizeName = "", prodName = "") => {
  const sn = String(sizeName || "").toLowerCase();
  const pn = String(prodName || "").toLowerCase();
  if (sn.includes("1.5") || sn.includes("1,5")) {
    if (pn.includes("coca")) return "/images/drinks/coca_cola_1.5-LITROS-removebg-preview.png";
    if (pn.includes("pepsi")) return "/images/drinks/pepsi_1.5-removebg-preview.png";
    if (pn.includes("manzana")) return "/images/drinks/manzana_1.5_L-removebg-preview.png";
    if (pn.includes("naranja")) return "/images/drinks/naranga_1.5-removebg-preview.png";
    if (pn.includes("uva")) return "/images/drinks/bebida-uva-1500ml_00-600x600-removebg-preview.png";
    if (pn.includes("cuatro") || pn.includes("quatro")) return "/images/drinks/gaseosa-quatro-15-lt-removebg-preview.png";
    if (pn.includes("colombiana")) return "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png";
    return "/images/drinks/pepsi_1.5-removebg-preview.png";
  }
  if (sn.includes("2.5") || sn.includes("2,5") || sn.includes("mega")) {
    if (pn.includes("coca")) return "/images/drinks/mega_coca_cola-removebg-preview.png";
    if (pn.includes("pepsi")) return "/images/drinks/mega_pepsi-removebg-preview.png";
    if (pn.includes("manzana")) return "/images/drinks/Manzana-Super-Gigante-25-Litros-223182_a-removebg-preview.png";
    if (pn.includes("naranja")) return "/images/drinks/postob_n_naranja_2.5l_1_-removebg-preview.png";
    if (pn.includes("uva")) return "/images/drinks/Uva_mega-removebg-preview.png";
    if (pn.includes("cuatro") || pn.includes("quatro")) return "/images/drinks/quatro_mega-removebg-preview.png";
    if (pn.includes("colombiana")) return "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png";
    return "/images/drinks/mega_pepsi-removebg-preview.png";
  }
  return "";
};

export const getDefaultDrinkImageForFlavor = (flavorName = "", prodName = "") => {
  const fn = String(flavorName || "").toLowerCase();
  const pn = String(prodName || "").toLowerCase();
  if (fn.includes("sin azúcar") || fn.includes("sin azucar") || fn.includes("light") || fn.includes("zero") || fn.includes("black")) {
    if (pn.includes("coca")) return "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136235/wrexzfrkodlfb3n4cp7w.png";
    if (pn.includes("pepsi")) return "https://res.cloudinary.com/dckwtknmq/image/upload/v1789872832/akjyapmemvunluyjl0vo.png";
    return "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136235/wrexzfrkodlfb3n4cp7w.png";
  }
  if (fn.includes("uva")) return "/images/drinks/uva_postobon-removebg-preview.png";
  if (fn.includes("naranja")) return "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png";
  if (fn.includes("manzana")) return "https://res.cloudinary.com/dckwtknmq/image/upload/v1788966650/qgto4wgmnjpfrns3zl8c.jpg";
  if (fn.includes("colombiana")) return "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png";
  return "";
};

const inputCls = "w-full px-4 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 rounded-xl focus:ring-2 focus:ring-[#d2414c] focus:border-transparent transition-colors text-xs sm:text-sm";
const labelCls = "block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5";

export function ProductoModal({ isOpen, onClose, onSave, producto = null, categorias = [], isDuplicate = false, onVariantToggled = null, asPageView = false }) {
  const notify = useNotifications();
  const [togglingVarKey, setTogglingVarKey] = useState(null);
  const isCloning = Boolean(isDuplicate || producto?.isDuplicate);
  const isEditing = Boolean(producto && !isCloning);
  const tieneVentasProtegido = Boolean(isEditing && (producto?.tieneVentas || Number(producto?.ventas || 0) > 0));

  // Requerimiento 1: Orden de Pasos Oficial:
  // Paso 1: Datos & Tipo -> Paso 2: Ficha Técnica (o Combo) -> Paso 3: Variantes -> Paso 4: Adiciones
  const [activeStep, setActiveStep] = useState(1);

  // Requerimiento 2: Diferenciar entre producto preparado vs producto base
  const [tipoElaboracion, setTipoElaboracion] = useState("preparado");

  // Requerimiento 5: Sincronización en vivo del precio sugerido de Ficha Técnica / Insumo Producto
  const [precioSugeridoLive, setPrecioSugeridoLive] = useState(0);
  const [insumoProductoDirectoId, setInsumoProductoDirectoId] = useState("");
  const [precioEditadoManualmente, setPrecioEditadoManualmente] = useState(false);
  const lastAutoPrecioRef = useRef(null);

  // Control de inventario directo para Productos de Reventa (gestionado aquí dentro de Producción)
  const [reventaInventory, setReventaInventory] = useState({
    precioCompra: "",
    unidadMedida: "und",
    stockMinimo: "5",
    stockMaximo: "100",
    controlarStock: true,
    idProveedor: ""
  });

  // Reglas de asociación e inactivación para productos de Reventa (homólogo a InsumoModal)
  const tieneStockActivoBase = Boolean(
    isEditing &&
    ((producto?.controlarStock !== false && Number(producto?.stockVigente ?? producto?.stock ?? 0) > 0) ||
      Boolean(producto?.tieneStockActivo))
  );
  const tieneLotesActivosBase = Boolean(
    isEditing &&
    (producto?.tieneLotesActivos ||
      (Array.isArray(producto?.lotes) &&
        producto.lotes.some((l) => String(l?.estado || "").toUpperCase() !== "AGOTADO" && Number(l?.cantidadDisponible ?? l?.cantidad ?? 0) > 0)))
  );
  const tieneComprasBase = Boolean(isEditing && (producto?.tieneCompras || Number(producto?.totalCompras || 0) > 0));
  const estaEnComboBase = Boolean(isEditing && producto?.estaEnCombo);
  const isReventaMode = tipoElaboracion === "base";
  const estaAsociadoReventa = Boolean(
    isEditing &&
    isReventaMode &&
    (tieneVentasProtegido || tieneComprasBase || tieneStockActivoBase || tieneLotesActivosBase || estaEnComboBase || producto?.estaAsociado)
  );
  const bloquearIdentidadProducto = Boolean(tieneVentasProtegido || estaAsociadoReventa);
  const bloquearUnidadBase = Boolean(
    isEditing &&
    isReventaMode &&
    (tieneLotesActivosBase || tieneStockActivoBase || tieneComprasBase || tieneVentasProtegido || estaEnComboBase)
  );
  const stockActivoActualBase = Number(producto?.stockVigente ?? producto?.stock ?? 0);
  const bloquearInactivarBase = Boolean(
    isEditing &&
    isReventaMode &&
    reventaInventory.controlarStock !== false &&
    (stockActivoActualBase > 0 || tieneLotesActivosBase)
  );

  // Requerimiento 7: Modal de Confirmación antes de guardar nueva versión
  const [showConfirmVersionModal, setShowConfirmVersionModal] = useState(false);

  // Requerimiento 9: Filtro de versionamiento superior
  const [selectedVersionFilter, setSelectedVersionFilter] = useState("actual");

  const [form, setForm] = useState({
    nombre: "",
    idCategoriaProducto: null,
    categoria: "",
    precio: "",
    descripcion: "",
    imagen: "",
    estado: "Activo",
    adiciones: []
  });

  const [variantes, setVariantes] = useState([]);
  const [todosInsumosCatalogo, setTodosInsumosCatalogo] = useState([]);
  const [expandedVariantKey, setExpandedVariantKey] = useState(null);
  const [variantSubTab, setVariantSubTab] = useState("receta");
  const [showQuickTemplates, setShowQuickTemplates] = useState(false);
  const quickTemplatesRef = useRef(null);
  const [newRuleTipo, setNewRuleTipo] = useState('AGREGAR');
  const [newRuleInsumoId, setNewRuleInsumoId] = useState('');
  const [newRuleReemplazadoId, setNewRuleReemplazadoId] = useState('');
  const [newRuleCantidad, setNewRuleCantidad] = useState('');
  const [newRuleUnidad, setNewRuleUnidad] = useState('');
  const [newRuleObservacion, setNewRuleObservacion] = useState('');
  const [searchInsumoVariante, setSearchInsumoVariante] = useState('');
  const [showInsumoDropdown, setShowInsumoDropdown] = useState(false);
  const [replacingDetail, setReplacingDetail] = useState(null);
  const [replaceInsumoId, setReplaceInsumoId] = useState('');
  const [replaceCantidad, setReplaceCantidad] = useState('');
  const [replaceUnidad, setReplaceUnidad] = useState('');
  const [replaceSearch, setReplaceSearch] = useState('');
  const insumoDropdownRef = useRef(null);
  const [showBaseDropdown, setShowBaseDropdown] = useState(false);
  const baseDropdownRef = useRef(null);
  const [todasAdiciones, setTodasAdiciones] = useState([]);
  const [todasBebidas, setTodasBebidas] = useState([]);
  const [todosProductosCatalogo, setTodosProductosCatalogo] = useState([]);
  const [configCombo, setConfigCombo] = useState({
    esCombo: false,
    cantidadBebidas: 1,
    bebidasPermitidas: [],
    productosAsociados: []
  });

  const [fichaTecnica, setFichaTecnica] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [fileToUpload, setFileToUpload] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [modoVariantesManual, setModoVariantesManual] = useState(null);
  const [esBebidaPreparada, setEsBebidaPreparada] = useState(false);
  const fileInputRef = useRef(null);

  // Estados del Armador de Combo
  const [busquedaComboProd, setBusquedaComboProd] = useState("");
  const [filtroCatCombo, setFiltroCatCombo] = useState("todas");
  const [comboDropdownOpen, setComboDropdownOpen] = useState(false);
  const comboPickerRef = useRef(null);

  // Filtro de búsqueda rápida en Adiciones
  const [busquedaAdicion, setBusquedaAdicion] = useState("");

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (comboPickerRef.current && !comboPickerRef.current.contains(e.target)) {
        setComboDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);

  const validateField = (name, value) => {
    switch (name) {
      case "nombre": {
        const res = validateTexto(value, "El nombre del producto", 2, 100);
        return res.isValid ? null : res.error;
      }
      case "precio": {
        const res = validateNumeroPositivo(value, "El precio de venta", true);
        return res.isValid ? null : res.error;
      }
      case "descripcion": {
        if (value && value.length > 500) {
          return "La descripción no puede exceder los 500 caracteres.";
        }
        return null;
      }
      default:
        return null;
    }
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, form[field]);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  const handleChange = (field, val) => {
    const updated = { ...form, [field]: val };
    setForm(updated);
    if (field === "nombre") {
      const lower = String(val || "").toLowerCase();
      if (/batido|smoothie|malteada|jugo natural|frapp|limonada|shake|artesanal|preparad|coctel|cóctel|capuchino|café|cafe/i.test(lower)) {
        setEsBebidaPreparada(true);
      } else if (/gaseosa|agua\b|pepsi|coca|sprite|quatro|colombiana|postob|hit\b|cerveza/i.test(lower)) {
        setEsBebidaPreparada(false);
      }
    }
    setFichaTecnica((prev) =>
      prev?._isRestoredVersionCommit ? { ...prev, _isRestoredVersionCommit: false } : prev
    );
    if (touched[field] || submitted) {
      const err = validateField(field, val);
      setErrors((prev) => ({ ...prev, [field]: err }));
    }
  };

  const handleCancelOrClose = () => {
    setFileToUpload(null);
    setPreviewUrl("");
    setErrors({});
    setTouched({});
    setSubmitted(false);
    setActiveStep(1);
    setShowConfirmVersionModal(false);
    setSelectedVersionFilter("actual");
    onClose();
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        handleCancelOrClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    setActiveStep(1);
    setFileToUpload(null);
    setPreviewUrl(producto?.imagen || "");
    setModoVariantesManual(null);
    setBusquedaAdicion("");
    setShowConfirmVersionModal(false);
    setSelectedVersionFilter("actual");
    setPrecioSugeridoLive(0);
    setInsumoProductoDirectoId("");
    setPrecioEditadoManualmente(false);
    lastAutoPrecioRef.current = null;

    // Cargar adiciones, catálogo completo de ítems (insumos + SKUs reventa) y proveedores
    adicionesService.getAdiciones()
      .then((data) => {
        if (!cancelled) setTodasAdiciones(data);
      })
      .catch(console.error);
    insumosService.getInsumos({ tipoItem: "TODOS" })
      .then((data) => {
        if (!cancelled) setTodosInsumosCatalogo(Array.isArray(data) ? data : (data?.data || []));
      })
      .catch(console.error);

    // Cargar productos del catálogo para poder asociarlos a combos
    productosService.getProductos()
      .then((prods) => {
        if (cancelled) return;
        const all = prods || [];
        const currentId = producto?.id || producto?.idProducto;

        const regularProducts = all.filter(p => {
          const cat = String(p.categoria || p.categoriaNombre || "").toLowerCase();
          const nom = String(p.nombre || "").toLowerCase();
          const pId = p.id || p.idProducto;
          return !cat.includes("combo") && !nom.includes("combo") && (currentId ? pId !== currentId : true);
        });
        setTodosProductosCatalogo(regularProducts);

        const bebidas = all.filter((p) => {
          const cat = String(p.categoria || p.categoriaNombre || "").toLowerCase();
          const nom = String(p.nombre || "").toLowerCase();
          return (
            cat.includes("bebida") ||
            cat.includes("gaseos") ||
            cat.includes("refresco") ||
            nom.includes("gaseosa") ||
            nom.includes("agua")
          );
        });
        setTodasBebidas(bebidas);
      })
      .catch(console.error);

    if (producto) {
      const selectedCat = (categorias || []).find(c => c.nombre === producto.categoria || (c.id && c.id === producto.idCategoriaProducto) || (c.idCategoriaProducto && c.idCategoriaProducto === producto.idCategoriaProducto));
      setForm({
        nombre: producto.nombre || "",
        idCategoriaProducto: producto.idCategoriaProducto || producto.categoriaId || selectedCat?.id || selectedCat?.idCategoriaProducto || null,
        categoria: producto.categoria || (selectedCat?.nombre || (categorias[0]?.nombre || "")),
        precio: producto.precio !== undefined ? producto.precio : "",
        descripcion: producto.descripcion || "",
        imagen: producto.imagen || "",
        estado: producto.estado || "Activo",
        adiciones: producto.adiciones || []
      });
      setFichaTecnica(producto.fichaTecnica || null);

      const prodIdLoad = producto.idProducto || producto.id;
      const hasLoadedBaseDetalles = Boolean(
        producto.fichaTecnica &&
        ((Array.isArray(producto.fichaTecnica.detalles) && producto.fichaTecnica.detalles.length > 0) ||
          (Array.isArray(producto.fichaTecnica.insumos) && producto.fichaTecnica.insumos.length > 0))
      );
      if (prodIdLoad && !hasLoadedBaseDetalles) {
        fichasTecnicasService
          .getFichaByProducto(prodIdLoad)
          .then((bf) => {
            if (cancelled) return;
            if (bf && ((Array.isArray(bf.detalles) && bf.detalles.length > 0) || (Array.isArray(bf.insumos) && bf.insumos.length > 0))) {
              setFichaTecnica((prev) => {
                if (!prev) return bf;
                const prevHas = (prev.detalles?.length || prev.insumos?.length || 0) > 0;
                return prevHas || prev._isRestoredVersionCommit || prev._fromHistoricalRestore ? prev : bf;
              });
            }
          })
          .catch(() => {});
      }

      const isSpecialName = /batido|smoothie|malteada|jugo natural|frapp|limonada|shake|artesanal|preparad|coctel|cóctel|capuchino|café|cafe/i.test(producto.nombre || "") ||
                            /batido|smoothie|malteada|preparad/i.test(producto.descripcion || "");
      const hasFicha = Boolean(producto.fichaTecnica && (producto.fichaTecnica.detalles?.length > 0 || producto.fichaTecnica.insumos?.length > 0));
      setEsBebidaPreparada(isSpecialName || hasFicha);

      // Requerimiento 2: Inicializar tipoElaboracion e insumo directo vinculado (si aplica)
      const catLower = String(producto.categoria || selectedCat?.nombre || "").toLowerCase();
      const isDrinkCategory = catLower.includes("bebida") || catLower.includes("gaseos") || catLower.includes("refresco");
      const firstFichaDet = (producto.fichaTecnica?.detalles || producto.fichaTecnica?.insumos || [])[0] || null;
      const isSingleDirectInsumoFicha =
        (producto.fichaTecnica?.detalles?.length === 1 || producto.fichaTecnica?.insumos?.length === 1) &&
        Boolean(firstFichaDet?.insumo?.esProducto || firstFichaDet?.esProducto);
      const isExplicitBase =
        String(producto.tipoProducto || "").toUpperCase() === "REVENTA" ||
        producto.esReventa === true ||
        producto.tipoElaboracion === "base" ||
        isSingleDirectInsumoFicha ||
        (isDrinkCategory && !hasFicha && !isSpecialName);
      setTipoElaboracion(isExplicitBase ? "base" : "preparado");
      if (isExplicitBase && (producto.idInsumoInventario || firstFichaDet?.idInsumo)) {
        setInsumoProductoDirectoId(String(producto.idInsumoInventario || firstFichaDet.idInsumo));
      }
      setReventaInventory({
        precioCompra: producto.precioCompra !== undefined && Number(producto.precioCompra) > 0 ? String(producto.precioCompra) : "",
        unidadMedida: normalizeUnit(producto.unidadMedida, "und"),
        stockMinimo: producto.stockMinimo !== undefined && producto.stockMinimo !== null ? String(producto.stockMinimo) : "5",
        stockMaximo: producto.stockMaximo !== undefined && producto.stockMaximo !== null && Number(producto.stockMaximo) > 0 ? String(producto.stockMaximo) : "100",
        controlarStock: producto.controlarStock !== false,
        idProveedor: producto.idProveedor ? String(producto.idProveedor) : ""
      });

      const pLower = String(producto.nombre || "").toLowerCase();
      const cLower = String(producto.categoria || selectedCat?.nombre || "").toLowerCase();
      const dLower = String(producto.descripcion || "").toLowerCase();
      const isAutoCombo =
        cLower.includes("combo") ||
        pLower.includes("combo") ||
        pLower.includes("+ bebida") ||
        pLower.includes("+bebida") ||
        pLower.includes("con bebida") ||
        pLower.includes("+ gaseosa") ||
        pLower.includes("+gaseosa") ||
        pLower.includes("con gaseosa") ||
        dLower.includes("+ gaseosa") ||
        dLower.includes("+ bebida");

      let defaultCant = 1;
      if (pLower.includes("familiar") || pLower.includes("4 personas")) defaultCant = 4;
      else if (pLower.includes("pareja") || pLower.includes("amigos") || pLower.includes("2 personas") || pLower.includes("duo")) defaultCant = 2;

      let parsedConfig = producto.configuracionCombo;
      if (typeof parsedConfig === "string") {
        try { parsedConfig = JSON.parse(parsedConfig); } catch (e) { parsedConfig = null; }
      }

      let itemsDeCombo = [];
      if (Array.isArray(producto.itemsCombo) && producto.itemsCombo.length > 0) {
        itemsDeCombo = producto.itemsCombo.map(it => ({
          idProducto: it.idProducto || it.producto?.idProducto || it.producto?.id,
          id: it.idProducto || it.producto?.idProducto || it.producto?.id,
          nombre: it.producto?.nombre || it.nombre || "Plato",
          precio: Number(it.producto?.precio || it.precio || 0),
          imagen: it.producto?.imagen || it.imagen || "",
          cantidad: Number(it.cantidad || 1)
        }));
      }

      const rawAsociados = (Array.isArray(parsedConfig?.productosAsociados) && parsedConfig.productosAsociados.length > 0)
        ? parsedConfig.productosAsociados
        : (Array.isArray(parsedConfig?.itemsCombo) && parsedConfig.itemsCombo.length > 0)
        ? parsedConfig.itemsCombo
        : itemsDeCombo;

      setConfigCombo({
        esCombo: parsedConfig?.esCombo !== undefined ? parsedConfig.esCombo : isAutoCombo,
        cantidadBebidas: parsedConfig?.cantidadBebidas !== undefined ? parsedConfig.cantidadBebidas : defaultCant,
        bebidasPermitidas: parsedConfig?.bebidasPermitidas || [],
        productosAsociados: rawAsociados
      });

      const rawVars = Array.isArray(producto.variantes) && producto.variantes.length > 0
        ? producto.variantes
        : [];
      
      const isProductCombo = Boolean(parsedConfig?.esCombo || isAutoCombo || (producto.categoria && producto.categoria.toLowerCase().includes("combo")));
      const filteredVars = (isProductCombo || (rawVars.length === 1 && isDummyOrBaseVariant(rawVars[0]?.nombre, producto.nombre)))
        ? []
        : rawVars.filter((v) => !isDummyOrBaseVariant(v.nombre, producto.nombre));
      
      const initialBaseRaw = producto.fichaTecnica?.detalles || producto.fichaTecnica?.insumos || [];
      const baseQtyMap = new Map(
        initialBaseRaw.map((b) => [Number(b.idInsumo || b.insumo?.idInsumo || b.id), Number(b.cantidad || 0)])
      );
      const baseMeta = producto.fichaTecnica || {};

      setVariantes(filteredVars.map((v, i) => {
        const sizeInfo = detectVariantSizeInfo(v.nombre);
        const existingVarFicha = v.fichaTecnica && Array.isArray(v.fichaTecnica.detalles) && v.fichaTecnica.detalles.length > 0
          ? v.fichaTecnica
          : null;
        const deltas = Array.isArray(v.insumosModificados) ? v.insumosModificados : [];

        const esBebidaProducto =
          isDrinkCategory ||
          /coca|pepsi|sprite|quatro|cuatro|postob[oó]n|agua|gaseosa|refresco|bebida/i.test(producto.nombre || "");

        let initDetalles = [];
        if (existingVarFicha) {
          initDetalles = existingVarFicha.detalles.map((d) => {
            const idIns = Number(d.idInsumo || d.insumo?.idInsumo || d.id);
            const isInBase = baseQtyMap.has(idIns);
            const baseQty = isInBase ? baseQtyMap.get(idIns) : null;
            const repDelta = deltas.find(
              (dl) =>
                String(dl.tipoAccion || "").toUpperCase() === "REEMPLAZAR" &&
                Number(dl.idInsumo) === idIns &&
                dl.idInsumoReemplazado
            );
            const repMatch = repDelta
              ? initialBaseRaw.find(
                  (b) => Number(b.idInsumo || b.insumo?.idInsumo || b.id) === Number(repDelta.idInsumoReemplazado)
                )
              : null;
            return {
              idInsumo: idIns,
              nombre: d.insumo?.nombre || d.nombreInsumo || d.nombre || `Insumo #${idIns}`,
              cantidad: Number(d.cantidad || 0),
              baseCantidad: baseQty,
              unidadMedida: normalizeUnidadMedida(d.unidadMedida || d.insumo?.unidadMedida || "und"),
              precioUnitario: Number(d.precioUnitario || d.insumo?.precioUnitario || 0),
              insumo: d.insumo || null,
              esBase: isInBase,
              esNuevo: !isInBase,
              reemplazaA: repDelta
                ? {
                    idInsumo: Number(repDelta.idInsumoReemplazado),
                    nombre:
                      repDelta.insumoReemplazado?.nombre ||
                      repMatch?.insumo?.nombre ||
                      repMatch?.nombreInsumo ||
                      repMatch?.nombre ||
                      `Insumo #${repDelta.idInsumoReemplazado}`
                  }
                : null,
              _manualEdit: true
            };
          });
        } else if (deltas.length > 0) {
          initDetalles = reconstructVariantDetallesFromDeltas(initialBaseRaw, deltas, todosInsumosCatalogo);
        } else if (esBebidaProducto) {
          initDetalles = buildDefaultDrinkVariantDetalles(
            v.nombre,
            producto.nombre,
            producto.idProducto || producto.id,
            todosInsumosCatalogo
          );
        } else {
          initDetalles = buildVariantDetallesFromBase(initialBaseRaw, 1, []);
        }

        // Inferir factor si coincide con escalado de base o proviene de un tamaño guardado
        let inferredFactor = 1;
        if (sizeInfo.isSize && sizeInfo.factor > 1 && initDetalles.length > 0 && initialBaseRaw.length > 0) {
          const sampleBase = initialBaseRaw.find((b) => Number(b.cantidad) > 0);
          const sampleDet = sampleBase && initDetalles.find((d) => Number(d.idInsumo) === Number(sampleBase.idInsumo || sampleBase.insumo?.idInsumo));
          if (sampleBase && sampleDet && Number(sampleDet.cantidad) > Number(sampleBase.cantidad)) {
            const ratio = Number((Number(sampleDet.cantidad) / Number(sampleBase.cantidad)).toFixed(2));
            if (ratio > 1) inferredFactor = ratio;
          }
        }

        const baseProdPrecio = Number(producto.precio || 0);
        const rawVarPrecio = v.precio !== undefined && v.precio !== null ? Number(v.precio) : 0;
        const customVarPrecio = rawVarPrecio > 0 && rawVarPrecio !== baseProdPrecio ? String(rawVarPrecio) : "";

        const rawVarProc = existingVarFicha?.procedimiento || baseMeta?.procedimiento || "";
        const initPasosVar = desglosarProcedimiento(rawVarProc);

        return {
          _key: v.idVariante ? `id-${v.idVariante}` : `var-${i}-${Date.now()}`,
          idVariante: v.idVariante || v.id || null,
          nombre: v.nombre || "",
          descripcion: v.descripcion || existingVarFicha?.descripcion || "",
          precio: customVarPrecio,
          imagen: v.imagen || "",
          estado: v.estado !== undefined && v.estado !== null ? (Number(v.estado) === 0 ? 0 : 1) : 1,
          creadaPorEvento: isVariantFromEvent(v),
          idEvento: isCloning ? null : (v.idEvento || v.eventoOrigen?.idEvento || null),
          eventoOrigen: isCloning ? null : (v.eventoOrigen || null),
          tipo: sizeInfo.isSize ? "tamano" : "sabor",
          esTamano: sizeInfo.isSize,
          factorTamano: existingVarFicha || deltas.length > 0 ? inferredFactor : 1,
          hasCustomSizeFactor: Boolean(existingVarFicha || deltas.length > 0),
          fileToUpload: null,
          previewUrl: v.imagen || "",
          fichaTecnica: {
            idFichaTecnica: existingVarFicha?.idFichaTecnica || null,
            descripcion: existingVarFicha?.descripcion || v.descripcion || baseMeta?.descripcion || "",
            especificaciones: existingVarFicha?.especificaciones || baseMeta?.especificaciones || "",
            procedimiento: rawVarProc.trim() || serializarPasos(initPasosVar),
            _pasosProceso: initPasosVar,
            tiempoPreparacion: existingVarFicha?.tiempoPreparacion ?? baseMeta?.tiempoPreparacion ?? 0,
            rendimiento: existingVarFicha?.rendimiento || baseMeta?.rendimiento || "1 porción",
            condicionesAlmacenamiento: existingVarFicha?.condicionesAlmacenamiento || baseMeta?.condicionesAlmacenamiento || "",
            vidaUtil: existingVarFicha?.vidaUtil || baseMeta?.vidaUtil || "",
            observaciones: existingVarFicha?.observaciones || "",
            detalles: initDetalles
          },
          insumosModificados: deltas
        };
      }));
    } else {
      const firstCat = categorias[0]?.nombre || "";
      const isFirstCombo = firstCat.toLowerCase().includes("combo");
      setForm({
        nombre: "",
        idCategoriaProducto: categorias[0]?.id || categorias[0]?.idCategoriaProducto || null,
        categoria: firstCat,
        precio: "",
        descripcion: "",
        imagen: "",
        estado: "Activo",
        adiciones: []
      });
      setFichaTecnica(null);
      setEsBebidaPreparada(false);
      setTipoElaboracion(firstCat.toLowerCase().includes("bebida") ? "base" : "preparado");
      setReventaInventory({
        precioCompra: "",
        unidadMedida: "und",
        stockMinimo: "5",
        stockMaximo: "100",
        controlarStock: true,
        idProveedor: ""
      });
      setConfigCombo({
        esCombo: isFirstCombo,
        cantidadBebidas: 1,
        bebidasPermitidas: [],
        productosAsociados: []
      });
      setVariantes([]);
    }

    return () => {
      cancelled = true;
    };
  }, [producto, isOpen, categorias]);

  const autoIsDrink = useMemo(() => {
    const catName = String(form.categoria || "").toLowerCase();
    const catId = Number(form.idCategoriaProducto || 0);
    const prodName = String(form.nombre || "").toLowerCase();
    const desc = String(form.descripcion || "").toLowerCase();
    return (
      catId === 4 ||
      catName.includes("bebida") ||
      catName.includes("gaseos") ||
      catName.includes("refresco") ||
      catName.includes("jugo") ||
      catName.includes("cerveza") ||
      prodName.includes("gaseosa") ||
      prodName.includes("bebida") ||
      prodName.includes("coca-cola") ||
      prodName.includes("pepsi") ||
      prodName.includes("postobón") ||
      prodName.includes("postobon") ||
      prodName.includes("colombiana") ||
      prodName.includes("agua") ||
      desc.includes("refrescante") ||
      variantes.some((v) => isSizeVariantName(v.nombre))
    );
  }, [form.categoria, form.idCategoriaProducto, form.nombre, form.descripcion, variantes]);

  const isDrink = configCombo.esCombo
    ? false
    : (modoVariantesManual !== null ? modoVariantesManual === "bebida" : autoIsDrink);

  const isCommercialDrink = isDrink && !esBebidaPreparada;

  // Requerimiento 3: Si se elige producto base, las adiciones deben limpiarse
  useEffect(() => {
    if (tipoElaboracion === "base" && form.adiciones?.length > 0) {
      setForm(prev => ({ ...prev, adiciones: [] }));
    }
  }, [tipoElaboracion]);

  // Si cambia a Bebida Comercial o Combo, asegurar que activeStep no quede en un paso oculto
  useEffect(() => {
    if (isCommercialDrink) {
      if (activeStep === 2) setActiveStep(1);
      if (activeStep === 4) setActiveStep(3);
    } else if (configCombo.esCombo && activeStep > 2) {
      setActiveStep(2);
    }
  }, [isCommercialDrink, configCombo.esCombo, activeStep]);

  // Requerimiento 9: Lista de versiones anteriores para el filtro superior
  const listaVersionesAnteriores = useMemo(() => {
    const raw = fichaTecnica?.versionesAnteriores || producto?.fichaTecnica?.versionesAnteriores || [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        return [];
      }
    }
    return [];
  }, [fichaTecnica?.versionesAnteriores, producto?.fichaTecnica?.versionesAnteriores]);

  const versionActualNum = Number(fichaTecnica?.versionActual || producto?.fichaTecnica?.versionActual || 1);

  const selectedHistoricalVersionObj = useMemo(() => {
    if (selectedVersionFilter === "actual") return null;
    return listaVersionesAnteriores.find(
      (v, idx) => String(v.version || idx + 1) === String(selectedVersionFilter)
    ) || null;
  }, [selectedVersionFilter, listaVersionesAnteriores]);

  const handleRestoreHistoricalVersion = () => {
    if (!selectedHistoricalVersionObj) return;
    if (selectedHistoricalVersionObj.datosEntidad) {
      handleRestoreEntityData(selectedHistoricalVersionObj.datosEntidad);
    }
    const detallesSnap = selectedHistoricalVersionObj.detalles || selectedHistoricalVersionObj.insumos || [];
    setFichaTecnica(prev => ({
      ...prev,
      rendimiento: selectedHistoricalVersionObj.rendimiento || prev?.rendimiento || "1 porción",
      detalles: detallesSnap,
      insumos: detallesSnap,
      procedimiento: selectedHistoricalVersionObj.procedimiento || "",
      tiempoPreparacion: selectedHistoricalVersionObj.tiempoPreparacion || "",
      especificaciones: selectedHistoricalVersionObj.especificaciones || "",
      caracteristicas: selectedHistoricalVersionObj.caracteristicas || "",
      informacionNutricional: selectedHistoricalVersionObj.informacionNutricional || "",
      condicionesAlmacenamiento: selectedHistoricalVersionObj.condicionesAlmacenamiento || "",
      vidaUtil: selectedHistoricalVersionObj.vidaUtil || "",
      observaciones: selectedHistoricalVersionObj.observaciones || "",
      _isRestoredVersionCommit: true,
      _fromHistoricalRestore: true
    }));
    setSelectedVersionFilter("actual");
    notify.success(
      "Versión Restaurada",
      `Se cargaron en el borrador los datos de la versión histórica ${Number(selectedHistoricalVersionObj.version || 1).toFixed(1)}.`
    );
  };

  // Insumos marcados como "También es producto" (venta directa sin preparación)
  const insumosProductoDirecto = useMemo(() => {
    return (todosInsumosCatalogo || []).filter((ins) => {
      if (!ins) return false;
      const activo = ins.estado === 1 || ins.estado === "1" || ins.estado === "Activo" || ins.estado === true;
      const marcadoProducto =
        ins.esProducto === 1 ||
        ins.esProducto === true ||
        ins.esProducto === "1" ||
        isResaleInventoryItem(ins);
      return activo && marcadoProducto;
    });
  }, [todosInsumosCatalogo]);

  const insumoDirectoSeleccionado = useMemo(() => {
    if (!insumoProductoDirectoId) return null;
    return (
      insumosProductoDirecto.find((i) => String(i.idInsumo || i.id) === String(insumoProductoDirectoId)) ||
      (todosInsumosCatalogo || []).find((i) => String(i.idInsumo || i.id) === String(insumoProductoDirectoId)) ||
      null
    );
  }, [insumoProductoDirectoId, insumosProductoDirecto, todosInsumosCatalogo]);

  // Cálculo de Precio de Referencia gastronómico o desde precio_venta de insumos asociados / producto directo
  const totalsFicha = useMemo(() => {
    const rawList = fichaTecnica?.detalles || fichaTecnica?.insumos || [];
    const enrichedList = rawList.map((d) => {
      const id = d.idInsumo || d.id;
      const dbMatch = (todosInsumosCatalogo || []).find((i) => String(i.idInsumo || i.id) === String(id));
      if (!dbMatch) return d;
      return {
        ...d,
        precioVenta: d.precioVenta ?? d.insumo?.precioVenta ?? dbMatch.precioVenta ?? 0,
        insumo: { ...(d.insumo || {}), ...dbMatch }
      };
    });
    return calculateRecipeTotals(enrichedList, fichaTecnica?.rendimiento || 1);
  }, [fichaTecnica, todosInsumosCatalogo]);

  const validateReventaInventoryErrors = useCallback((inv = reventaInventory) => {
    const out = {};
    if (inv.precioCompra !== "" && inv.precioCompra !== null && inv.precioCompra !== undefined) {
      const pc = Number(inv.precioCompra);
      if (!Number.isFinite(pc) || pc < 0) {
        out.precioCompra = "El costo de compra no puede ser negativo.";
      }
    }
    if (inv.controlarStock !== false) {
      const minVal = inv.stockMinimo === "" ? NaN : Number(inv.stockMinimo);
      const maxVal = inv.stockMaximo === "" ? NaN : Number(inv.stockMaximo);
      if (inv.stockMinimo !== "" && (!Number.isFinite(minVal) || minVal < 0)) {
        out.stockMinimo = "El stock mínimo no puede ser negativo.";
      }
      if (!Number.isFinite(maxVal) || maxVal <= 0) {
        out.stockMaximo = "El stock máximo debe ser mayor a cero.";
      } else if (Number.isFinite(minVal) && maxVal <= minVal) {
        out.stockMaximo = "Debe ser mayor al stock mínimo.";
      } else if (isEditing && stockActivoActualBase > 0 && maxVal < stockActivoActualBase) {
        out.stockMaximo = `No puede ser menor al stock actual (${stockActivoActualBase}).`;
      }
    }
    return out;
  }, [reventaInventory, isEditing, stockActivoActualBase]);

  const reventaFieldErrors = useMemo(
    () => (tipoElaboracion === "base" && !configCombo.esCombo ? validateReventaInventoryErrors(reventaInventory) : {}),
    [tipoElaboracion, configCombo.esCombo, validateReventaInventoryErrors, reventaInventory]
  );

  const costoCompraBaseRef =
    tipoElaboracion === "base"
      ? Math.max(0, Number(reventaInventory.precioCompra || 0) || Number(insumoDirectoSeleccionado?.precioUnitario || 0))
      : 0;

  const costoTotalInsumos =
    tipoElaboracion === "base"
      ? costoCompraBaseRef
      : totalsFicha.costoPorPorcion;

  const precioSugeridoCostoCompraBase =
    tipoElaboracion === "base" && costoCompraBaseRef > 0
      ? calculateSuggestedSalePriceFromCost(costoCompraBaseRef)
      : 0;

  const precioVentaDirectoSugerido =
    tipoElaboracion === "base" && !(Number(reventaInventory.precioCompra || 0) > 0) && Number(insumoDirectoSeleccionado?.precioVenta || 0) > 0
      ? Number(insumoDirectoSeleccionado.precioVenta)
      : 0;

  // Priorizar costo de compra ingresado en producto base, luego precio_venta del SKU vinculado o Ficha Técnica
  const precioReferenciaSugerido =
    precioSugeridoCostoCompraBase > 0
      ? precioSugeridoCostoCompraBase
      : precioVentaDirectoSugerido > 0
        ? precioVentaDirectoSugerido
        : precioSugeridoLive > 0
          ? precioSugeridoLive
          : totalsFicha.precioSugerido;

  const origenPrecioRecomendado =
    precioSugeridoCostoCompraBase > 0
      ? "Sugerido según costo de compra"
      : precioVentaDirectoSugerido > 0
        ? `Precio de venta del insumo "${insumoDirectoSeleccionado?.nombre}"`
        : totalsFicha.tienePrecioVentaInsumos
          ? "Basado en el precio de venta de los insumos asociados"
          : "Sugerido según costo de insumos en Ficha Técnica";

  // Precargar automáticamente la recomendación editable al crear producto cuando el usuario aún no digitó un precio manual
  useEffect(() => {
    if (isEditing || configCombo.esCombo) return;
    if (!(precioReferenciaSugerido > 0)) return;
    const currentNum = Number(form.precio || 0);
    const shouldAutoFill =
      !precioEditadoManualmente &&
      (form.precio === "" || currentNum <= 0 || currentNum === lastAutoPrecioRef.current);
    if (shouldAutoFill && currentNum !== precioReferenciaSugerido) {
      lastAutoPrecioRef.current = precioReferenciaSugerido;
      setForm((f) => ({ ...f, precio: String(precioReferenciaSugerido) }));
    }
  }, [precioReferenciaSugerido, isEditing, configCombo.esCombo, precioEditadoManualmente]);

  const sizeVariantes = useMemo(() => {
    return variantes.filter((v) => {
      if (v.tipo === "tamano") return true;
      if (v.tipo === "sabor") return false;
      return isDrink && isSizeVariantName(v.nombre);
    });
  }, [variantes, isDrink]);

  const flavorVariantes = useMemo(() => {
    return variantes.filter((v) => {
      if (v.tipo === "sabor") return true;
      if (v.tipo === "tamano") return false;
      return isDrink && !isSizeVariantName(v.nombre);
    });
  }, [variantes, isDrink]);

  const toggleAdicion = (adicion) => {
    // Requerimiento 3: Producto base no admite adiciones
    if (tipoElaboracion === "base") {
      notify.info("Producto Base", "Los productos base (gaseosas, salsas comerciales) no admiten adiciones.");
      return;
    }
    const adId = adicion.idAdicion || adicion.id;
    const isSelected = form.adiciones.some((a) => (a.idAdicion || a.id || a) === adId);
    let nuevasAdiciones;
    if (isSelected) {
      nuevasAdiciones = form.adiciones.filter((a) => (a.idAdicion || a.id || a) !== adId);
    } else {
      nuevasAdiciones = [
        ...form.adiciones,
        {
          idAdicion: adId,
          nombre: adicion.nombre,
          precio: Number(adicion.precio || 0),
          imagen: adicion.imagen || ''
        }
      ];
    }
    setForm({ ...form, adiciones: nuevasAdiciones });
  };

  const adicionesFiltradas = useMemo(() => {
    if (!busquedaAdicion.trim()) return todasAdiciones;
    const q = busquedaAdicion.toLowerCase().trim();
    return todasAdiciones.filter(a => (a.nombre || "").toLowerCase().includes(q));
  }, [todasAdiciones, busquedaAdicion]);

  const categoriasProductosCatalogo = useMemo(() => {
    const cats = new Set();
    (todosProductosCatalogo || []).forEach(p => {
      const c = p.categoria || p.categoriaNombre;
      if (c) cats.add(c);
    });
    return ["todas", ...Array.from(cats)];
  }, [todosProductosCatalogo]);

  const productosComboFiltrados = useMemo(() => {
    let list = todosProductosCatalogo || [];
    const hasSearch = Boolean(busquedaComboProd && busquedaComboProd.trim());

    if (!hasSearch && filtroCatCombo && filtroCatCombo !== "todas") {
      list = list.filter(p => (p.categoria || p.categoriaNombre) === filtroCatCombo);
    }
    if (hasSearch) {
      list = list.filter(p => 
        matchesSmartSearch(
          [
            p.nombre,
            p.codigo,
            p.categoria,
            p.categoriaNombre,
            p.id,
            p.idProducto,
            `#${p.id || p.idProducto}`,
            p.precio,
            String(p.precio ?? "")
          ],
          busquedaComboProd
        )
      );
    }
    return list;
  }, [todosProductosCatalogo, filtroCatCombo, busquedaComboProd]);

  const subtotalProductosCombo = useMemo(() => {
    const items = Array.isArray(configCombo.productosAsociados) ? configCombo.productosAsociados : [];
    return items.reduce((acc, it) => acc + (Number(it.precio || 0) * Number(it.cantidad || 1)), 0);
  }, [configCombo.productosAsociados]);

  const totalUnidadesCombo = useMemo(() => {
    const items = Array.isArray(configCombo.productosAsociados) ? configCombo.productosAsociados : [];
    return items.reduce((acc, it) => acc + Number(it.cantidad || 1), 0);
  }, [configCombo.productosAsociados]);

  const agregarProductoACombo = (prod) => {
    if (!prod) return;
    const prodId = prod.id || prod.idProducto;
    const actuales = Array.isArray(configCombo.productosAsociados) ? configCombo.productosAsociados : [];
    const yaExiste = actuales.find(a => String(a.idProducto || a.id) === String(prodId));

    if (yaExiste) {
      setConfigCombo(prev => ({
        ...prev,
        productosAsociados: actuales.map(a => 
          String(a.idProducto || a.id) === String(prodId) 
            ? { ...a, cantidad: (a.cantidad || 1) + 1 } 
            : a
        )
      }));
    } else {
      setConfigCombo(prev => ({
        ...prev,
        productosAsociados: [
          ...actuales,
          {
            idProducto: prodId,
            nombre: prod.nombre,
            precio: Number(prod.precio || 0),
            cantidad: 1,
            imagen: prod.imagen || ""
          }
        ]
      }));
    }
  };

  const createInitializedVariant = (suggestedName = "", explicitTipo = "general", suggestedImg = "") => {
    const key = `${explicitTipo}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const sizeInfo = detectVariantSizeInfo(suggestedName, explicitTipo);
    const factor = sizeInfo.factor > 1 ? sizeInfo.factor : 1;
    const baseMeta = fichaTecnica || producto?.fichaTecnica || {};
    let initDetalles = buildVariantDetallesFromBase(baseIngredients, factor, todosInsumosCatalogo);
    if (initDetalles.length === 0 && isDrink) {
      initDetalles = buildDefaultDrinkVariantDetalles(
        suggestedName,
        form.nombre || producto?.nombre,
        producto?.idProducto || producto?.id,
        todosInsumosCatalogo
      );
    }
    const defaultRend = factor > 1
      ? `${factor} porciones (${suggestedName || "Tamaño"})`
      : (baseMeta?.rendimiento || "1 porción");

    const rawNewProc = baseMeta?.procedimiento || "";
    const initPasosNew = desglosarProcedimiento(rawNewProc);

    return {
      _key: key,
      idVariante: null,
      nombre: suggestedName || "",
      descripcion: "",
      precio: "",
      imagen: suggestedImg || "",
      estado: 1,
      creadaPorEvento: false,
      idEvento: null,
      eventoOrigen: null,
      tipo: explicitTipo === "tamano" || sizeInfo.isSize ? "tamano" : explicitTipo,
      esTamano: sizeInfo.isSize,
      factorTamano: factor,
      hasCustomSizeFactor: false,
      fileToUpload: null,
      previewUrl: suggestedImg || "",
      fichaTecnica: {
        idFichaTecnica: null,
        descripcion: "",
        especificaciones: baseMeta?.especificaciones || "",
        procedimiento: rawNewProc.trim() || serializarPasos(initPasosNew),
        _pasosProceso: initPasosNew,
        tiempoPreparacion: baseMeta?.tiempoPreparacion ?? 0,
        rendimiento: defaultRend,
        condicionesAlmacenamiento: baseMeta?.condicionesAlmacenamiento || "",
        vidaUtil: baseMeta?.vidaUtil || "",
        observaciones: "",
        detalles: initDetalles
      },
      insumosModificados: computeInsumosModificadosDeltas(initDetalles, baseIngredients)
    };
  };

  const handleToggleVariantEstadoByKey = async (v) => {
    if (!v) return;
    const currentlyActive = isVariantActive(v);
    const nextEstado = currentlyActive ? 0 : 1;
    setVariantes((prev) =>
      prev.map((item) => (item._key === v._key ? { ...item, estado: nextEstado, activo: nextEstado === 1 } : item))
    );
    const prodId = producto?.id || producto?.idProducto;
    if (isEditing && prodId && v.idVariante) {
      try {
        setTogglingVarKey(v._key);
        await productosService.toggleVarianteEstado(prodId, v.idVariante, nextEstado);
        notify.success?.(
          nextEstado === 1 ? "Variante activada" : "Variante inactivada",
          nextEstado === 1
            ? `"${v.nombre || "La variante"}" se mostrará nuevamente en clientes.`
            : `"${v.nombre || "La variante"}" quedó oculta del módulo de clientes.`
        );
        if (typeof onVariantToggled === "function") onVariantToggled();
      } catch (err) {
        setVariantes((prev) =>
          prev.map((item) => (item._key === v._key ? { ...item, estado: currentlyActive ? 1 : 0, activo: currentlyActive } : item))
        );
        notify.error?.("No se pudo actualizar estado", err?.message || "Inténtalo nuevamente.");
      } finally {
        setTogglingVarKey(null);
      }
    }
  };

  const selectAndResetVariantWorkspace = (key) => {
    setExpandedVariantKey(key);
    setVariantSubTab("receta");
    setNewRuleInsumoId("");
    setSearchInsumoVariante("");
    setShowInsumoDropdown(false);
    resetReplaceForm();
  };

  const handleAddTamano = (suggestedName = "", suggestedImg = "") => {
    let defaultImg = suggestedImg;
    if (!defaultImg && suggestedName) {
      defaultImg = getDefaultDrinkImageForSize(suggestedName, form.nombre);
    }
    const newVar = createInitializedVariant(suggestedName, "tamano", defaultImg);
    setVariantes((prev) => [...prev, newVar]);
    selectAndResetVariantWorkspace(newVar._key);
  };

  const handleAddSabor = (suggestedName = "", suggestedImg = "") => {
    let defaultImg = suggestedImg;
    if (!defaultImg && suggestedName) {
      defaultImg = getDefaultDrinkImageForFlavor(suggestedName, form.nombre);
    }
    const newVar = createInitializedVariant(suggestedName, "sabor", defaultImg);
    setVariantes((prev) => [...prev, newVar]);
    selectAndResetVariantWorkspace(newVar._key);
  };

  const handleAddVariante = (suggestedName = "") => {
    const newVar = createInitializedVariant(suggestedName, "general", "");
    setVariantes((prev) => [...prev, newVar]);
    selectAndResetVariantWorkspace(newVar._key);
  };

  const handleUpdateVarianteByKey = (key, field, value) => {
    setVariantes((prev) =>
      prev.map((v) => {
        if (v._key !== key) return v;
        if (field !== "nombre") {
          return { ...v, [field]: value };
        }

        const nextSize = detectVariantSizeInfo(value, v.tipo === "sabor" ? "sabor" : "");
        const prevFactor = Number(v.factorTamano || 1);
        const currentDetalles = Array.isArray(v.fichaTecnica?.detalles) && v.fichaTecnica.detalles.length > 0
          ? v.fichaTecnica.detalles
          : buildVariantDetallesFromBase(baseIngredients, 1, todosInsumosCatalogo);

        if (!v.hasCustomSizeFactor && (nextSize.factor !== prevFactor || nextSize.isSize !== Boolean(v.esTamano))) {
          const nextFactor = nextSize.factor;
          const rescaledDetalles = currentDetalles.map((det) => {
            if (!det.esBase || det._manualEdit || det.baseCantidad === null || det.baseCantidad === undefined) {
              return det;
            }
            return {
              ...det,
              cantidad: scaleQuantityByFactor(det.baseCantidad, nextFactor)
            };
          });
          return {
            ...v,
            nombre: value,
            esTamano: nextSize.isSize,
            factorTamano: nextFactor,
            tipo: nextSize.isSize ? "tamano" : (v.tipo === "tamano" ? "general" : v.tipo),
            fichaTecnica: {
              ...(v.fichaTecnica || {}),
              detalles: rescaledDetalles
            }
          };
        }

        return { ...v, nombre: value };
      })
    );
  };

  const handleRemoveVarianteByKey = (key) => {
    setVariantes((prev) => prev.filter((v) => v._key !== key));
  };

  const handleVariantImageSelectedByKey = (key, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify.warning("Formato Inválido", "El archivo seleccionado debe ser una imagen (JPG, PNG, WEBP).");
      return;
    }

    const maxSizeInBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeInBytes) {
      notify.warning("Tamaño Excedido", "La imagen de la variante no debe superar los 5 MB.");
      return;
    }

    const localBlobUrl = URL.createObjectURL(file);
    setVariantes((prev) =>
      prev.map((v) =>
        v._key === key
          ? { ...v, fileToUpload: file, previewUrl: localBlobUrl }
          : v
      )
    );

    e.target.value = "";
  };

  const handleRemoveVariantImageByKey = (key) => {
    setVariantes((prev) =>
      prev.map((v) =>
        v._key === key
          ? { ...v, imagen: "", fileToUpload: null, previewUrl: "" }
          : v
      )
    );
  };

  const baseIngredients = useMemo(() => {
    const list = fichaTecnica?.detalles || fichaTecnica?.insumos || producto?.fichaTecnica?.detalles || producto?.fichaTecnica?.insumos || [];
    return list.map((det) => {
      const idIns = Number(det.idInsumo || det.insumo?.idInsumo || det.id);
      const cat = todosInsumosCatalogo.find((c) => Number(c.idInsumo || c.id) === idIns);
      return {
        idInsumo: idIns,
        nombre: det.insumo?.nombre || det.nombreInsumo || det.nombre || cat?.nombre || `Insumo #${idIns}`,
        cantidad: Number(det.cantidad || 0),
        unidadMedida: normalizeUnidadMedida(det.unidadMedida || det.insumo?.unidadMedida || cat?.unidadMedida || "und"),
        precioUnitario: Number(det.precioUnitario || det.insumo?.precioUnitario || cat?.precioUnitario || 0),
        insumo: det.insumo || cat || null
      };
    });
  }, [fichaTecnica, producto, todosInsumosCatalogo]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (insumoDropdownRef.current && !insumoDropdownRef.current.contains(event.target)) {
        setShowInsumoDropdown(false);
      }
      if (baseDropdownRef.current && !baseDropdownRef.current.contains(event.target)) {
        setShowBaseDropdown(false);
      }
      if (quickTemplatesRef.current && !quickTemplatesRef.current.contains(event.target)) {
        setShowQuickTemplates(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filterInsumosCatalog = useCallback(
    (query) => {
      const activos = todosInsumosCatalogo.filter((i) => {
        if (Number(i?.eliminado || 0) === 1) return false;
        if (!isDrink && isResaleInventoryItem(i)) return false;
        const est = String(i?.estado ?? "Activo").trim().toLowerCase();
        return i?.estado !== 0 && i?.estado !== false && est !== "0" && est !== "inactivo";
      });
      if (!query || !query.trim()) {
        return activos.slice(0, 15);
      }
      return activos
        .filter((i) =>
          matchesSmartSearch(
            [
              i.nombre,
              i.categoria,
              i.categoriaNombre,
              i.unidadMedida,
              String(i.idInsumo || i.id),
              `#${i.idInsumo || i.id}`
            ],
            query
          )
        )
        .slice(0, 25);
    },
    [todosInsumosCatalogo, isDrink]
  );

  const filteredInsumosCatalogo = useMemo(
    () => filterInsumosCatalog(searchInsumoVariante),
    [filterInsumosCatalog, searchInsumoVariante]
  );

  const filteredReplaceInsumosCatalogo = useMemo(
    () => filterInsumosCatalog(replaceSearch),
    [filterInsumosCatalog, replaceSearch]
  );

  const resolveDefaultInsumoPortion = (ins) => {
    const resolved = resolveRecetaUnidadYCantidad(ins);
    return {
      cantidad:
        Number(ins?.porcionMinimaCantidad) > 0
          ? Number(ins.porcionMinimaCantidad)
          : resolved.cantidad || 1,
      unidadMedida: normalizeUnidadMedida(
        ins?.porcionMinimaUnidad || resolved.unidadMedida || ins?.unidadMedida || "und"
      )
    };
  };

  const resetReplaceForm = () => {
    setReplacingDetail(null);
    setReplaceInsumoId("");
    setReplaceCantidad("");
    setReplaceUnidad("");
    setReplaceSearch("");
  };

  // Si se agregaron insumos base en el Paso 2 o cargó el catálogo para bebidas después de montar variantes vacías, cargarlos automáticamente
  useEffect(() => {
    const hasBase = Boolean(baseIngredients && baseIngredients.length > 0);
    if (!hasBase && (!isDrink || !todosInsumosCatalogo || todosInsumosCatalogo.length === 0)) return;
    setVariantes((prev) => {
      let changed = false;
      const next = prev.map((v) => {
        const curDetalles = v.fichaTecnica?.detalles || [];
        if (hasBase) {
          if (v._userCleared || curDetalles.length > 0) return v;
          changed = true;
          const factor = Number(v.factorTamano || 1);
          const initDetalles = buildVariantDetallesFromBase(baseIngredients, factor, todosInsumosCatalogo);
          return {
            ...v,
            fichaTecnica: {
              ...(v.fichaTecnica || {}),
              detalles: initDetalles
            },
            insumosModificados: computeInsumosModificadosDeltas(initDetalles, baseIngredients)
          };
        }

        if (isDrink && todosInsumosCatalogo.length > 0) {
          if (curDetalles.length === 0 && !v._userCleared) {
            const drinkDetalles = buildDefaultDrinkVariantDetalles(
              v.nombre,
              form.nombre || producto?.nombre,
              producto?.idProducto || producto?.id,
              todosInsumosCatalogo
            );
            if (drinkDetalles.length > 0) {
              changed = true;
              return {
                ...v,
                fichaTecnica: {
                  ...(v.fichaTecnica || {}),
                  detalles: drinkDetalles
                },
                insumosModificados: computeInsumosModificadosDeltas(drinkDetalles, [])
              };
            }
          } else if (curDetalles.length > 0 && curDetalles.some((d) => !d.insumo || /^Insumo #\d+$/.test(d.nombre || ""))) {
            changed = true;
            const enrichedDetalles = curDetalles.map((d) => {
              const cat = todosInsumosCatalogo.find((c) => Number(c.idInsumo || c.id) === Number(d.idInsumo));
              if (!cat) return d;
              return {
                ...d,
                nombre: cat.nombre || d.nombre,
                precioUnitario: Number(cat.precioUnitario || d.precioUnitario || 0),
                insumo: {
                  idInsumo: cat.idInsumo || cat.id,
                  nombre: cat.nombre,
                  unidadMedida: cat.unidadMedida || d.unidadMedida || "und",
                  precioUnitario: Number(cat.precioUnitario || 0),
                  stock: cat.stock,
                  fechaVencimiento: cat.fechaVencimiento
                }
              };
            });
            return {
              ...v,
              fichaTecnica: {
                ...(v.fichaTecnica || {}),
                detalles: enrichedDetalles
              }
            };
          }
        }
        return v;
      });
      return changed ? next : prev;
    });
  }, [baseIngredients, todosInsumosCatalogo, isDrink, form.nombre, producto]);

  const handleUpdateVariantFichaMeta = (variantKey, field, value) => {
    setVariantes((prev) =>
      prev.map((v) =>
        v._key === variantKey
          ? {
              ...v,
              fichaTecnica: {
                ...(v.fichaTecnica || {}),
                [field]: value
              }
            }
          : v
      )
    );
  };

  const handleUpdateVariantPasos = (variantKey, updaterFn) => {
    setVariantes((prev) =>
      prev.map((v) => {
        if (v._key !== variantKey) return v;
        const currentPasos =
          Array.isArray(v.fichaTecnica?._pasosProceso) && v.fichaTecnica._pasosProceso.length > 0
            ? v.fichaTecnica._pasosProceso
            : desglosarProcedimiento(v.fichaTecnica?.procedimiento || "");
        const nextPasos = updaterFn(currentPasos);
        return {
          ...v,
          fichaTecnica: {
            ...(v.fichaTecnica || {}),
            _pasosProceso: nextPasos,
            procedimiento: serializarPasos(nextPasos)
          }
        };
      })
    );
  };

  const handleSyncVariantFromBase = (variantKey) => {
    if (baseIngredients.length === 0) {
      notify.warning("Receta Base Vacía", "Primero agrega insumos en el Paso 2 (Ficha Técnica) del producto original.");
      return;
    }
    setVariantes((prev) =>
      prev.map((v) => {
        if (v._key !== variantKey) return v;
        const factor = Number(v.factorTamano || 1);
        const existingExtras = (v.fichaTecnica?.detalles || []).filter((d) => !d.esBase);
        const freshBase = buildVariantDetallesFromBase(baseIngredients, factor, todosInsumosCatalogo);
        const baseIds = new Set(freshBase.map((b) => Number(b.idInsumo)));
        const merged = [
          ...freshBase,
          ...existingExtras.filter((e) => !baseIds.has(Number(e.idInsumo)))
        ];
        return {
          ...v,
          _userCleared: false,
          fichaTecnica: {
            ...(v.fichaTecnica || {}),
            detalles: merged
          },
          insumosModificados: computeInsumosModificadosDeltas(merged, baseIngredients)
        };
      })
    );
    notify.success("Insumos Sincronizados", "Se cargaron los insumos base del producto original.");
  };

  const handleUpdateVariantDetail = (variantKey, detailIdx, updates) => {
    setVariantes((prev) =>
      prev.map((v) => {
        if (v._key !== variantKey) return v;
        const cur = Array.isArray(v.fichaTecnica?.detalles) ? [...v.fichaTecnica.detalles] : [];
        if (!cur[detailIdx]) return v;
        cur[detailIdx] = {
          ...cur[detailIdx],
          ...updates,
          _manualEdit: true
        };
        return {
          ...v,
          fichaTecnica: {
            ...(v.fichaTecnica || {}),
            detalles: cur
          },
          insumosModificados: computeInsumosModificadosDeltas(cur, baseIngredients)
        };
      })
    );
  };

  const buildVariantInsumoEntry = (insObj, fallbackId, qty, unit, overrides = {}) => ({
    idInsumo: Number(insObj?.idInsumo || insObj?.id || fallbackId),
    nombre: insObj?.nombre || `Insumo #${fallbackId}`,
    cantidad: Number(qty),
    baseCantidad: overrides.baseCantidad ?? null,
    unidadMedida: normalizeUnidadMedida(unit || insObj?.unidadMedida || "und"),
    precioUnitario: Number(insObj?.precioUnitario || 0),
    insumo: insObj
      ? {
          idInsumo: insObj.idInsumo || insObj.id,
          nombre: insObj.nombre,
          unidadMedida: insObj.unidadMedida,
          tamanioPaquete: insObj.tamanioPaquete || null,
          precioUnitario: Number(insObj.precioUnitario || 0),
          stock: insObj.stock,
          stockVigente: insObj.stockVigente,
          controlarStock: insObj.controlarStock !== false,
          fechaVencimiento: insObj.fechaVencimiento
        }
      : null,
    esBase: Boolean(overrides.esBase),
    esNuevo: overrides.esNuevo !== undefined ? overrides.esNuevo : !overrides.esBase,
    reemplazaA: overrides.reemplazaA || null,
    _manualEdit: true
  });

  const handleRemoveVariantDetail = (variantKey, detailIdx) => {
    if (replacingDetail?.variantKey === variantKey) {
      resetReplaceForm();
    }
    setVariantes((prev) =>
      prev.map((v) => {
        if (v._key !== variantKey) return v;
        const cur = (v.fichaTecnica?.detalles || []).filter((_, idx) => idx !== detailIdx);
        return {
          ...v,
          _userCleared: cur.length === 0,
          fichaTecnica: {
            ...(v.fichaTecnica || {}),
            detalles: cur
          },
          insumosModificados: computeInsumosModificadosDeltas(cur, baseIngredients)
        };
      })
    );
  };

  const handleReplaceVariantDetail = (variantKey, detailIdx) => {
    if (!replaceInsumoId) {
      notify.warning("Insumo Requerido", "Busca y selecciona el insumo de reemplazo.");
      return;
    }
    if (!replaceCantidad || Number(replaceCantidad) <= 0) {
      notify.warning("Cantidad Inválida", "Por favor ingresa una cantidad mayor a cero para el reemplazo.");
      return;
    }

    const selectedInsumo = todosInsumosCatalogo.find(
      (i) => Number(i.idInsumo || i.id) === Number(replaceInsumoId)
    );
    if (selectedInsumo) {
      const { vencido } = checkInsumoInvalido(selectedInsumo);
      if (vencido) {
        notify.error(
          "Insumo Vencido",
          `No se puede usar "${selectedInsumo.nombre}" porque se encuentra VENCIDO (${selectedInsumo.fechaVencimiento ? String(selectedInsumo.fechaVencimiento).substring(0, 10) : "Caducado"}).`
        );
        return;
      }
    }

    const targetVar = variantes.find((v) => v._key === variantKey);
    const curList = Array.isArray(targetVar?.fichaTecnica?.detalles) ? targetVar.fichaTecnica.detalles : [];
    const oldItem = curList[detailIdx];
    if (!oldItem) return;

    const duplicateIdx = curList.findIndex(
      (d, idx) => idx !== detailIdx && Number(d.idInsumo) === Number(replaceInsumoId)
    );
    if (duplicateIdx >= 0) {
      notify.warning(
        "Insumo ya incluido",
        `"${selectedInsumo?.nombre || `Insumo #${replaceInsumoId}`}" ya está en la receta de esta variante. Edita su cantidad directamente o quita el insumo anterior.`
      );
      return;
    }

    const newIdNum = Number(replaceInsumoId);
    const oldIdNum = Number(oldItem.idInsumo);
    const resolvedUnit = normalizeUnidadMedida(replaceUnidad || selectedInsumo?.unidadMedida || "und");
    let newQty = Number(replaceCantidad);
    const maxLimReplace = getMaxCantidadByUnidad(resolvedUnit);
    if (maxLimReplace && newQty > maxLimReplace) {
      newQty = maxLimReplace;
      notify.warning("Límite excedido", `La cantidad máxima permitida para ${resolvedUnit} es ${maxLimReplace}.`);
    }
    if (selectedInsumo) {
      const stockCheckReplace = checkStockSuficiente(selectedInsumo, newQty, resolvedUnit);
      if (!stockCheckReplace.suficiente) {
        notify.warning(
          "Stock insuficiente",
          `"${selectedInsumo.nombre}" requiere ${stockCheckReplace.requeridoEnBase} ${stockCheckReplace.unidadBase} y solo tiene ${stockCheckReplace.stockDisponible} ${stockCheckReplace.unidadBase} disponibles.`
        );
      }
    }

    const oldInBase = baseIngredients.find((b) => Number(b.idInsumo || b.id) === oldIdNum);
    const trackedReemplazaA = oldItem.reemplazaA?.idInsumo
      ? oldItem.reemplazaA
      : oldInBase
        ? { idInsumo: oldIdNum, nombre: oldItem.nombre || oldInBase.nombre || `Insumo #${oldIdNum}` }
        : null;

    const newInBase = baseIngredients.find((b) => Number(b.idInsumo || b.id) === newIdNum);
    const finalReemplazaA = newInBase || Number(trackedReemplazaA?.idInsumo) === newIdNum ? null : trackedReemplazaA;

    const replacementEntry = buildVariantInsumoEntry(selectedInsumo, newIdNum, newQty, resolvedUnit, {
      esBase: Boolean(newInBase),
      esNuevo: !newInBase,
      baseCantidad: newInBase ? Number(newInBase.cantidad || 0) : null,
      reemplazaA: finalReemplazaA
    });

    setVariantes((prev) =>
      prev.map((v) => {
        if (v._key !== variantKey) return v;
        const nextDetalles = [...(v.fichaTecnica?.detalles || [])];
        nextDetalles[detailIdx] = replacementEntry;
        return {
          ...v,
          _userCleared: false,
          fichaTecnica: {
            ...(v.fichaTecnica || {}),
            detalles: nextDetalles
          },
          insumosModificados: computeInsumosModificadosDeltas(nextDetalles, baseIngredients)
        };
      })
    );

    resetReplaceForm();
    notify.success(
      "Insumo Reemplazado",
      `Se sustituyó "${oldItem.nombre || `Insumo #${oldIdNum}`}" por "${replacementEntry.nombre}".`
    );
  };

  const handleAddInsumoToVariant = (variantKey) => {
    if (!newRuleInsumoId) {
      notify.warning("Insumo Requerido", "Por favor busca y selecciona el insumo que deseas añadir a esta variante.");
      return;
    }
    if (!newRuleCantidad || Number(newRuleCantidad) <= 0) {
      notify.warning("Cantidad Inválida", "Por favor ingresa una cantidad mayor a cero.");
      return;
    }

    const selectedInsumo = todosInsumosCatalogo.find((i) => Number(i.idInsumo || i.id) === Number(newRuleInsumoId));
    if (selectedInsumo) {
      const { vencido } = checkInsumoInvalido(selectedInsumo);
      if (vencido) {
        notify.error(
          "Insumo Vencido",
          `No se puede registrar este insumo: "${selectedInsumo.nombre}" se encuentra VENCIDO (${selectedInsumo.fechaVencimiento ? String(selectedInsumo.fechaVencimiento).substring(0, 10) : "Caducado"}). Por normas de inocuidad alimentaria, no se permite su uso.`
        );
        return;
      }
    }

    const resolvedUnit = normalizeUnidadMedida(newRuleUnidad || selectedInsumo?.unidadMedida || "und");
    let addQty = Number(newRuleCantidad);
    const maxLimAdd = getMaxCantidadByUnidad(resolvedUnit);
    if (maxLimAdd && addQty > maxLimAdd) {
      addQty = maxLimAdd;
      notify.warning("Límite excedido", `La cantidad máxima permitida para ${resolvedUnit} es ${maxLimAdd}.`);
    }
    if (selectedInsumo) {
      const stockCheckAdd = checkStockSuficiente(selectedInsumo, addQty, resolvedUnit);
      if (!stockCheckAdd.suficiente) {
        notify.warning(
          "Stock insuficiente",
          `"${selectedInsumo.nombre}" requiere ${stockCheckAdd.requeridoEnBase} ${stockCheckAdd.unidadBase} y solo tiene ${stockCheckAdd.stockDisponible} ${stockCheckAdd.unidadBase} disponibles.`
        );
      }
    }

    setVariantes((prev) =>
      prev.map((v) => {
        if (v._key !== variantKey) return v;
        const cur = Array.isArray(v.fichaTecnica?.detalles) ? [...v.fichaTecnica.detalles] : [];
        const existingIdx = cur.findIndex((d) => Number(d.idInsumo) === Number(newRuleInsumoId));

        if (existingIdx >= 0) {
          const existing = cur[existingIdx];
          const existingUnit = normalizeUnidadMedida(existing.unidadMedida || resolvedUnit);
          const convertedAdd = existingUnit === resolvedUnit
            ? addQty
            : convertirUnidadYCantidad(addQty, resolvedUnit, existingUnit);
          cur[existingIdx] = {
            ...existing,
            cantidad: Number((Number(existing.cantidad || 0) + Number(convertedAdd || 0)).toFixed(2)),
            _manualEdit: true
          };
        } else {
          cur.push(buildVariantInsumoEntry(selectedInsumo, newRuleInsumoId, addQty, resolvedUnit));
        }

        return {
          ...v,
          _userCleared: false,
          fichaTecnica: {
            ...(v.fichaTecnica || {}),
            detalles: cur
          },
          insumosModificados: computeInsumosModificadosDeltas(cur, baseIngredients)
        };
      })
    );

    setNewRuleInsumoId("");
    setNewRuleReemplazadoId("");
    setNewRuleCantidad("");
    setNewRuleUnidad("");
    setNewRuleObservacion("");
    setSearchInsumoVariante("");
    setShowInsumoDropdown(false);
    setShowBaseDropdown(false);
    notify.success("Insumo Añadido", "El insumo se agregó correctamente a la ficha técnica de la variante.");
  };

  const handleMainPriceChange = (newPrice, { fromSuggestion = false } = {}) => {
    setPrecioEditadoManualmente(!fromSuggestion && String(newPrice ?? "").trim() !== "");
    setForm((f) => ({ ...f, precio: newPrice }));
    setFichaTecnica((prev) =>
      prev?._isRestoredVersionCommit ? { ...prev, _isRestoredVersionCommit: false } : prev
    );
    if (touched.precio || submitted) {
      const err = validateField("precio", newPrice);
      setErrors((prev) => ({ ...prev, precio: err }));
    }
  };

  // Workspace lateral limpio para la variante seleccionada (Diseño Master-Detail)
  const renderVariantStudio = (v, idx) => {
    if (!v) return null;
    const type = v.tipo === "sabor" ? "sabor" : (v.tipo === "tamano" || v.esTamano ? "tamano" : "general");
    const isTamano = type === "tamano" || Boolean(v.esTamano) || Number(v.factorTamano || 1) > 1;
    const isSabor = !isTamano && type === "sabor";
    const varNombreDisplay = v.nombre?.trim() || `Presentación #${idx + 1}`;
    const varDetalles = Array.isArray(v.fichaTecnica?.detalles) ? v.fichaTecnica.detalles : [];
    const detCount = varDetalles.length;
    const factorActual = Number(v.factorTamano || 1);
    const varCostTotals = detCount > 0 ? calculateRecipeTotals(varDetalles, 1) : { costoPorPorcion: 0 };
    const varCostNum = Math.round(varCostTotals.costoPorPorcion || 0);
    const effectivePriceNum = Number(v.precio !== undefined && v.precio !== "" ? v.precio : (form.precio || 0));
    const marginPct = effectivePriceNum > 0 && varCostNum > 0
      ? Math.round(((effectivePriceNum - varCostNum) / effectivePriceNum) * 100)
      : null;
    const variantExtrasSummary = summarizeVariantExtras(
      varDetalles,
      baseIngredients,
      v.insumosModificados,
      isDrink,
      v.nombre
    );
    const vCategory =
      variantExtrasSummary.variantCategory || classifyVariantCategory(v, baseIngredients, isDrink);

    return (
      <div
        key={v._key}
        className="rounded-2xl border border-gray-200/90 dark:border-gray-700/80 bg-white dark:bg-gray-850 shadow-xs flex flex-col overflow-visible animate-in fade-in duration-150"
      >
        {/* Cabecera limpia de la variante: Foto, Título editable, Precio y Eliminar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="relative shrink-0 group">
              <label
                htmlFor={`variant-img-${v._key}`}
                className={`w-11 h-11 rounded-xl border flex items-center justify-center overflow-hidden cursor-pointer relative transition-all ${
                  v.previewUrl || v.imagen
                    ? "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                    : "border-dashed border-gray-300 dark:border-gray-600 hover:border-[#d2414c] bg-gray-50 dark:bg-gray-800"
                }`}
                title={v.previewUrl || v.imagen ? "Cambiar foto" : "Subir foto"}
              >
                {v.previewUrl || v.imagen ? (
                  <>
                    <img
                      src={v.previewUrl || v.imagen}
                      alt={v.nombre || "Variante"}
                      width="44"
                      height="44"
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                      <Camera className="w-3.5 h-3.5" />
                    </div>
                  </>
                ) : (
                  <Camera className="w-4 h-4 text-gray-400 group-hover:text-[#d2414c] transition-colors" />
                )}
                <input
                  id={`variant-img-${v._key}`}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleVariantImageSelectedByKey(v._key, e)}
                  className="hidden"
                />
              </label>

              {(v.previewUrl || v.imagen) && (
                <button
                  type="button"
                  onClick={() => handleRemoveVariantImageByKey(v._key)}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-gray-800 text-white hover:bg-red-600 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 flex items-center justify-center transition shadow-xs cursor-pointer"
                  title="Quitar foto"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={v.nombre}
                  onChange={(e) => handleUpdateVarianteByKey(v._key, "nombre", e.target.value)}
                  placeholder={isTamano ? "Ej. Grande / 1.5 Litros" : isSabor ? "Ej. Sin Azúcar / Zero" : "Nombre de la presentación (ej. BBQ Ahumada)"}
                  className="w-full text-sm sm:text-[15px] font-bold text-gray-900 dark:text-gray-100 bg-transparent border border-transparent hover:border-gray-200 dark:hover:border-gray-700 focus:border-gray-300 focus:bg-gray-50/70 dark:focus:bg-gray-800 rounded-lg px-2 py-1 -ml-2 outline-none transition"
                />
              </div>
              <div className="flex items-center gap-2 text-[11px] text-gray-400 mt-0.5 flex-wrap">
                {isVariantFromEvent(v) && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800"
                    title={v.eventoOrigen?.nombre ? `Creada por evento: ${v.eventoOrigen.nombre}` : "Variante generada desde evento"}
                  >
                    <Sparkles className="w-3 h-3" />
                    Hecha por evento
                  </span>
                )}
                {!isVariantActive(v) && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800">
                    Inactiva (oculta en clientes)
                  </span>
                )}
                {vCategory && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      vCategory.id === "base_proteina"
                        ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800"
                        : vCategory.id === "sabor_salsa"
                          ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800"
                          : "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800"
                    }`}
                  >
                    {vCategory.label}
                  </span>
                )}
                {isTamano && (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    Tamaño{factorActual > 1 ? ` ×${factorActual}` : ""}
                  </span>
                )}
                {isSabor && (
                  <span className="text-purple-600 dark:text-purple-400 font-medium">
                    Sabor
                  </span>
                )}
                <span>·</span>
                <span>
                  {v.precio !== undefined && v.precio !== "" ? "Precio personalizado" : "Usa precio base"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 cursor-pointer select-none" title={isVariantActive(v) ? "Visible en el módulo de clientes" : "Oculta del módulo de clientes"}>
              <span className={`text-[10px] font-black uppercase ${isVariantActive(v) ? "text-emerald-700 dark:text-emerald-400" : "text-gray-400"}`}>
                {isVariantActive(v) ? "Activa" : "Inactiva"}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={isVariantActive(v)}
                disabled={togglingVarKey === v._key}
                onClick={() => handleToggleVariantEstadoByKey(v)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                  isVariantActive(v) ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    isVariantActive(v) ? "translate-x-4.5" : "translate-x-1"
                  }`}
                />
              </button>
            </label>
            <div className="flex items-center gap-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 transition">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mr-0.5">Precio</span>
              <span className="text-xs font-bold text-emerald-600">$</span>
              <input
                type="number"
                min="1"
                step="any"
                value={v.precio ?? ""}
                onChange={(e) => handleUpdateVarianteByKey(v._key, "precio", e.target.value)}
                placeholder={form.precio ? Number(form.precio).toLocaleString("es-CO") : "Base"}
                className="w-20 bg-transparent text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 outline-none tabular-nums text-right"
                aria-label={`Precio de ${varNombreDisplay}`}
              />
              {v.precio !== undefined && v.precio !== "" && (
                <button
                  type="button"
                  onClick={() => handleUpdateVarianteByKey(v._key, "precio", "")}
                  className="text-[10px] font-semibold text-gray-400 hover:text-[#d2414c] pl-1.5 ml-0.5 border-l border-gray-200 dark:border-gray-700 cursor-pointer"
                  title="Volver al precio base"
                >
                  Base
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                handleRemoveVarianteByKey(v._key);
                setNewRuleInsumoId("");
                setSearchInsumoVariante("");
                setShowInsumoDropdown(false);
                resetReplaceForm();
              }}
              className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition cursor-pointer"
              title="Eliminar esta presentación"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-barra limpia: Pestañas + Costo/Margen + Escala en Popover + Sincronizar */}
        <div className="px-4 sm:px-5 py-2 bg-gray-50/60 dark:bg-gray-900/40 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-gray-200/60 dark:bg-gray-800">
            <button
              type="button"
              onClick={() => setVariantSubTab("receta")}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                variantSubTab === "receta"
                  ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-2xs"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
              }`}
            >
              <span>Insumos</span>
              <span className="text-[10.5px] opacity-65 tabular-nums">{detCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setVariantSubTab("detalles")}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                variantSubTab === "detalles"
                  ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-2xs"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
              }`}
            >
              Detalles
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {detCount > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 tabular-nums">
                <span className="text-gray-400">Costo</span>
                <span className="font-bold text-gray-800 dark:text-gray-200">${varCostNum.toLocaleString("es-CO")}</span>
                {marginPct !== null && (
                  <span className={`font-semibold ${marginPct >= 30 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                    · {marginPct}% margen
                  </span>
                )}
              </div>
            )}

            {baseIngredients.length > 0 && (
              <button
                type="button"
                onClick={() => handleSyncVariantFromBase(v._key)}
                className="px-2.5 py-1 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                title="Cargar o restablecer los insumos base del producto"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">Restaurar base</span>
              </button>
            )}
          </div>
        </div>

        {/* Contenido Principal de la Pestaña Seleccionada */}
        <div className="p-4 sm:p-5">
          {variantSubTab === "detalles" ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-gray-500 mb-1.5">
                  Descripción en menú (opcional)
                </label>
                <input
                  type="text"
                  value={v.descripcion || ""}
                  onChange={(e) => {
                    handleUpdateVarianteByKey(v._key, "descripcion", e.target.value);
                    handleUpdateVariantFichaMeta(v._key, "descripcion", e.target.value);
                  }}
                  placeholder={`Ej. ${varNombreDisplay} preparada con salsa especial`}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 dark:text-gray-100 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-[#d2414c]/20 focus:border-[#d2414c] outline-none transition"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-gray-500 mb-1.5">
                  Rendimiento
                </label>
                <input
                  type="text"
                  value={v.fichaTecnica?.rendimiento || ""}
                  onChange={(e) => handleUpdateVariantFichaMeta(v._key, "rendimiento", e.target.value)}
                  placeholder="Ej. 1 porción"
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 dark:text-gray-100 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-[#d2414c]/20 focus:border-[#d2414c] outline-none transition"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-gray-500 mb-1.5">
                  Prep (min)
                </label>
                <input
                  type="number"
                  min="0"
                  value={v.fichaTecnica?.tiempoPreparacion ?? 0}
                  onChange={(e) => handleUpdateVariantFichaMeta(v._key, "tiempoPreparacion", e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 dark:text-gray-100 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-[#d2414c]/20 focus:border-[#d2414c] outline-none transition"
                />
              </div>

              <div className="sm:col-span-12">
                <label className="block text-[11px] font-semibold text-gray-500 mb-1.5">
                  Especificaciones técnicas y de cocina para esta variante
                </label>
                <input
                  type="text"
                  value={v.fichaTecnica?.especificaciones || ""}
                  onChange={(e) => handleUpdateVariantFichaMeta(v._key, "especificaciones", e.target.value)}
                  placeholder="Ej. Dorado extra, servir salsas aparte, cocción 3/4..."
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 dark:text-gray-100 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-[#d2414c]/20 focus:border-[#d2414c] outline-none transition"
                />
              </div>

              <div className="sm:col-span-12 space-y-2.5 pt-1">
                {(() => {
                  const varPasos =
                    Array.isArray(v.fichaTecnica?._pasosProceso) && v.fichaTecnica._pasosProceso.length > 0
                      ? v.fichaTecnica._pasosProceso
                      : desglosarProcedimiento(v.fichaTecnica?.procedimiento || "");
                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-gray-100 dark:border-gray-800">
                        <div>
                          <label className="block text-[11px] font-black uppercase tracking-wider text-gray-800 dark:text-gray-200">
                            Fases Secuenciales de Preparación ({varPasos.length})
                          </label>
                          <p className="text-[10.5px] text-gray-400">
                            Orden paso a paso en cocina para esta presentación.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const baseProc = fichaTecnica?.procedimiento || producto?.fichaTecnica?.procedimiento || "";
                              const plantilla = baseProc.trim()
                                ? desglosarProcedimiento(baseProc)
                                : FASES_DEFAULT.map((f, idx) => ({ ...f, id: `vfase-${Date.now()}-${idx}` }));
                              handleUpdateVariantPasos(v._key, () => plantilla);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200/80 dark:border-amber-900/40 transition cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{fichaTecnica?.procedimiento ? "Copiar de base" : "Fases estándar"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateVariantPasos(v._key, (prevPasos) => [
                                ...prevPasos,
                                {
                                  id: `vfase-${Date.now()}-${prevPasos.length}`,
                                  fase: `Fase ${prevPasos.length + 1}`,
                                  descripcion: ""
                                }
                              ])
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-[#d2414c] hover:bg-[#bf3742] transition shadow-2xs cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Agregar fase secuencial</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                        {varPasos.map((paso, pIdx) => (
                          <div
                            key={paso.id || pIdx}
                            className="p-2.5 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-700/80 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="w-5 h-5 rounded-md bg-rose-100 text-[#d2414c] dark:bg-rose-950/60 dark:text-rose-300 text-[11px] font-black flex items-center justify-center shrink-0">
                                  {pIdx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={paso.fase}
                                  onChange={(e) =>
                                    handleUpdateVariantPasos(v._key, (prevPasos) =>
                                      prevPasos.map((item, idx) =>
                                        idx === pIdx ? { ...item, fase: e.target.value } : item
                                      )
                                    )
                                  }
                                  placeholder="Nombre de la fase (ej. Cocción, Ensamblaje)"
                                  className="w-full sm:max-w-xs px-2.5 py-1 text-xs font-bold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-1 focus:ring-[#d2414c]"
                                />
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={pIdx === 0}
                                  onClick={() =>
                                    handleUpdateVariantPasos(v._key, (prevPasos) => {
                                      if (pIdx === 0) return prevPasos;
                                      const copy = [...prevPasos];
                                      [copy[pIdx - 1], copy[pIdx]] = [copy[pIdx], copy[pIdx - 1]];
                                      return copy;
                                    })
                                  }
                                  className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30 rounded cursor-pointer"
                                  title="Subir fase"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={pIdx === varPasos.length - 1}
                                  onClick={() =>
                                    handleUpdateVariantPasos(v._key, (prevPasos) => {
                                      if (pIdx >= prevPasos.length - 1) return prevPasos;
                                      const copy = [...prevPasos];
                                      [copy[pIdx], copy[pIdx + 1]] = [copy[pIdx + 1], copy[pIdx]];
                                      return copy;
                                    })
                                  }
                                  className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30 rounded cursor-pointer"
                                  title="Bajar fase"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                {varPasos.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateVariantPasos(v._key, (prevPasos) =>
                                        prevPasos.filter((_, idx) => idx !== pIdx)
                                      )
                                    }
                                    className="p-1 text-gray-400 hover:text-red-500 rounded cursor-pointer"
                                    title="Eliminar fase"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <textarea
                              rows={2}
                              value={paso.descripcion}
                              onChange={(e) =>
                                handleUpdateVariantPasos(v._key, (prevPasos) =>
                                  prevPasos.map((item, idx) =>
                                    idx === pIdx ? { ...item, descripcion: e.target.value } : item
                                  )
                                )
                              }
                              placeholder={`Describe las instrucciones para "${paso.fase || "esta fase"}"...`}
                              className="w-full px-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-2 focus:ring-[#d2414c]/20 focus:border-[#d2414c] resize-none transition"
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {variantExtrasSummary.extrasCount > 0 && (
                <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-gray-800/60 border border-slate-200/80 dark:border-gray-700/70 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mr-1">
                    Cambios de Variante — {vCategory?.label} ({variantExtrasSummary.extrasCount}):
                  </span>
                  {variantExtrasSummary.extraItems.map((ext) => (
                    <span
                      key={`ext-pill-${ext.idInsumo}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                        ext.kind === "reemplazo"
                          ? "bg-purple-100/90 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800"
                          : ext.kind === "extra_nuevo"
                            ? "bg-rose-100/90 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800"
                            : "bg-amber-100/90 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800"
                      }`}
                    >
                      <span>{ext.nombre}</span>
                      <span className="opacity-85">({ext.shortBadge})</span>
                    </span>
                  ))}
                </div>
              )}
              {/* Lista de Ingredientes limpia */}
              {detCount === 0 ? (
                <div className="py-6 px-4 rounded-xl border border-dashed border-gray-200 dark:border-gray-700 text-center space-y-2">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Esta presentación aún no tiene ingredientes asignados.
                  </p>
                  {baseIngredients.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSyncVariantFromBase(v._key)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#d2414c] bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Cargar ingredientes base ({baseIngredients.length})</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-800 space-y-1">
                  {varDetalles.map((det, detIdx) => {
                    const catalogItem = todosInsumosCatalogo.find(
                      (c) => Number(c.idInsumo || c.id) === Number(det.idInsumo)
                    );
                    const { vencido, agotado } = catalogItem ? checkInsumoInvalido(catalogItem) : { vencido: false, agotado: false };
                    const detName = catalogItem?.nombre || det.nombre || det.insumo?.nombre || `Insumo #${det.idInsumo}`;
                    const baseUnitForCompat = catalogItem?.unidadMedida || det.insumo?.unidadMedida || det.unidadMedida || "und";
                    const unitsList = getUnidadesCompatibles(baseUnitForCompat);
                    const currentUnitNorm = normalizeUnidadMedida(det.unidadMedida || baseUnitForCompat);
                    const stockCheck = checkStockSuficiente(catalogItem || det.insumo, det.cantidad, currentUnitNorm);
                    const rowCost = Math.round(
                      calculateInsumoCost(
                        det.cantidad,
                        currentUnitNorm,
                        Number(catalogItem?.precioUnitario || det.precioUnitario || det.insumo?.precioUnitario || 0),
                        baseUnitForCompat,
                        catalogItem?.tamanioPaquete || det.insumo?.tamanioPaquete || null
                      ) || 0
                    );
                    const ingStatus = classifyVariantIngredientStatus(det, baseIngredients, v.insumosModificados, isDrink);
                    const isReplacingThisRow =
                      replacingDetail?.variantKey === v._key && replacingDetail?.detailIdx === detIdx;

                    return (
                      <div
                        key={`${det.idInsumo}-${detIdx}`}
                        className={`py-2.5 first:pt-1.5 last:pb-1.5 transition-colors ${
                          vencido
                            ? "bg-red-50/70 dark:bg-red-950/20 px-2.5 rounded-xl border-l-4 border-l-red-500"
                            : isReplacingThisRow
                              ? "bg-indigo-50/40 dark:bg-indigo-950/20 px-2.5 rounded-xl border-l-4 border-l-indigo-500"
                              : ingStatus.kind === "reemplazo"
                                ? "bg-purple-50/55 dark:bg-purple-950/20 px-2.5 rounded-xl border-l-4 border-l-purple-500"
                                : ingStatus.isExtra
                                  ? "bg-emerald-50/55 dark:bg-emerald-950/20 px-2.5 rounded-xl border-l-4 border-l-emerald-500"
                                  : ""
                        }`}
                      >
                        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 text-xs">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <span className={`font-semibold text-[13px] truncate ${vencido ? "text-red-700 dark:text-red-400" : "text-gray-900 dark:text-gray-100"}`}>
                                {detName}
                              </span>
                              {vencido ? (
                                <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300 shrink-0">
                                  ⛔ VENCIDO
                                </span>
                              ) : ingStatus.kind === "reemplazo" ? (
                                <span
                                  className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-200 border border-purple-200/80 dark:border-purple-800 shrink-0 truncate max-w-[240px]"
                                  title={ingStatus.badgeText}
                                >
                                  {ingStatus.badgeText}
                                </span>
                              ) : ingStatus.kind === "extra_nuevo" ? (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200 border border-emerald-200/80 dark:border-emerald-800 shrink-0">
                                  {ingStatus.badgeText}
                                </span>
                              ) : ingStatus.kind === "extra_cantidad" ? (
                                <span
                                  className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200 border border-emerald-200/80 dark:border-emerald-800 shrink-0"
                                  title={ingStatus.badgeText}
                                >
                                  {ingStatus.badgeText}
                                </span>
                              ) : ingStatus.kind === "reducido" ? (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800 shrink-0">
                                  {ingStatus.badgeText}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400 shrink-0">
                                  Base
                                </span>
                              )}
                              {!vencido && !agotado && !stockCheck.suficiente && (
                                <span className="px-2.5 py-1 rounded-lg text-xs sm:text-sm font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200 border border-rose-300 dark:border-rose-700 shrink-0 shadow-2xs">
                                  ⚠️ Supera el stock (Req: {stockCheck.requeridoEnBase} · Disp: {stockCheck.stockDisponible} {stockCheck.unidadBase})
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="inline-flex items-center rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 overflow-hidden focus-within:ring-1 focus-within:ring-[#d2414c] focus-within:border-[#d2414c]">
                              <input
                                type="number"
                                step="any"
                                min="0.01"
                                value={det.cantidad}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === "") {
                                    handleUpdateVariantDetail(v._key, detIdx, { cantidad: "" });
                                    return;
                                  }
                                  let num = Number(val);
                                  const maxLim = getMaxCantidadByUnidad(currentUnitNorm);
                                  if (maxLim && num > maxLim) {
                                    num = maxLim;
                                    notify.warning("Límite excedido", `La cantidad máxima permitida para ${currentUnitNorm} es ${maxLim}.`);
                                  }
                                  handleUpdateVariantDetail(v._key, detIdx, {
                                    cantidad: num
                                  });
                                }}
                                onBlur={() => {
                                  const sc = checkStockSuficiente(catalogItem || det.insumo, det.cantidad, currentUnitNorm);
                                  if (!sc.suficiente) {
                                    notify.warning("Stock insuficiente", `"${detName}" requiere ${sc.requeridoEnBase} ${sc.unidadBase} y solo tiene ${sc.stockDisponible} ${sc.unidadBase} disponibles.`);
                                  }
                                }}
                                className="w-16 px-2 py-1 bg-transparent dark:text-gray-100 text-xs font-bold text-right outline-none tabular-nums"
                                aria-label={`Cantidad de ${detName}`}
                              />
                              <select
                                value={currentUnitNorm}
                                onChange={(e) => {
                                  const nextU = e.target.value;
                                  const conv = convertirUnidadYCantidad(det.cantidad || 0, currentUnitNorm, nextU);
                                  let nextCant = Number((conv || 0).toFixed(2));
                                  const maxLimNext = getMaxCantidadByUnidad(nextU);
                                  if (maxLimNext && nextCant > maxLimNext) {
                                    nextCant = maxLimNext;
                                  }
                                  handleUpdateVariantDetail(v._key, detIdx, {
                                    cantidad: nextCant,
                                    unidadMedida: nextU
                                  });
                                }}
                                className="px-1.5 py-1 bg-transparent border-l border-gray-200 dark:border-gray-700 dark:text-gray-200 text-xs font-medium cursor-pointer outline-none"
                                aria-label={`Unidad de ${detName}`}
                              >
                                {unitsList.map((u) => (
                                  <option key={u.value} value={u.value}>
                                    {u.label || u.value}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <span className="w-14 text-right text-[11px] font-medium text-gray-400 tabular-nums hidden sm:inline">
                              ${rowCost.toLocaleString("es-CO")}
                            </span>

                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isReplacingThisRow) {
                                    resetReplaceForm();
                                  } else {
                                    setReplacingDetail({
                                      variantKey: v._key,
                                      detailIdx: detIdx,
                                      oldInsumoId: det.idInsumo,
                                      oldNombre: detName
                                    });
                                    setReplaceInsumoId("");
                                    setReplaceCantidad("");
                                    setReplaceUnidad("");
                                    setReplaceSearch("");
                                  }
                                }}
                                className={`p-1.5 rounded-lg transition cursor-pointer ${
                                  isReplacingThisRow
                                    ? "bg-indigo-600 text-white"
                                    : "text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                                }`}
                                title="Reemplazar este insumo por otro"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRemoveVariantDetail(v._key, detIdx)}
                                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition cursor-pointer"
                                title="Quitar insumo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {isReplacingThisRow && (() => {
                          const replaceSelectedInsumo = todosInsumosCatalogo.find(
                            (i) => Number(i.idInsumo || i.id) === Number(replaceInsumoId)
                          );
                          const replaceUnitsList = getUnidadesCompatibles(
                            replaceSelectedInsumo?.unidadMedida || replaceUnidad || "und"
                          );

                          return (
                            <div className="mt-2.5 p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2 animate-in fade-in duration-100">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                                  <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />
                                  Reemplazar "{detName}" por:
                                </span>
                                <button
                                  type="button"
                                  onClick={resetReplaceForm}
                                  className="text-[10.5px] font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 flex items-center gap-0.5 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" /> Cancelar
                                </button>
                              </div>

                              {!replaceInsumoId ? (
                                <div className="space-y-1.5">
                                  <div className="relative">
                                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                                    <input
                                      type="text"
                                      value={replaceSearch}
                                      onChange={(e) => setReplaceSearch(e.target.value)}
                                      placeholder="Buscar insumo sustituto..."
                                      className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-gray-850 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                      autoFocus
                                    />
                                  </div>
                                  <div className="bg-white dark:bg-gray-850 border border-indigo-100 dark:border-indigo-900 rounded-lg max-h-40 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
                                    {filteredReplaceInsumosCatalogo.length === 0 ? (
                                      <p className="p-2.5 text-[11px] text-center text-gray-400">
                                        Sin resultados para "{replaceSearch}"
                                      </p>
                                    ) : (
                                      filteredReplaceInsumosCatalogo.map((ins) => {
                                        const insId = Number(ins.idInsumo || ins.id);
                                        const { vencido: insVencido } = checkInsumoInvalido(ins);
                                        const isSame = insId === Number(det.idInsumo);
                                        return (
                                          <button
                                            key={insId}
                                            type="button"
                                            disabled={insVencido || isSame}
                                            onClick={() => {
                                              if (insVencido) return;
                                              const portion = resolveDefaultInsumoPortion(ins);
                                              setReplaceInsumoId(insId);
                                              setReplaceCantidad(portion.cantidad);
                                              setReplaceUnidad(portion.unidadMedida);
                                            }}
                                            className={`w-full text-left px-3 py-2 flex items-center justify-between text-xs transition ${
                                              insVencido || isSame
                                                ? "opacity-50 bg-gray-50 dark:bg-gray-900/40 cursor-not-allowed"
                                                : "hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                                            }`}
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <span className={`font-semibold truncate ${insVencido ? "line-through text-red-600" : "text-gray-800 dark:text-gray-200"}`}>
                                                {ins.nombre}
                                              </span>
                                              {insVencido && (
                                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300 shrink-0">
                                                  VENCIDO
                                                </span>
                                              )}
                                              {isSame && (
                                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-200 text-gray-600 shrink-0">
                                                  Actual
                                                </span>
                                              )}
                                            </div>
                                            <span className="text-[10.5px] text-gray-500 shrink-0 ml-2">
                                              {ins.stock} {ins.unidadMedida}
                                            </span>
                                          </button>
                                        );
                                      })
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                  <div className="sm:col-span-5">
                                    <div className="flex items-center justify-between px-2.5 py-1.5 bg-white dark:bg-gray-850 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs">
                                      <span className="font-bold text-gray-900 dark:text-gray-100 truncate">
                                        {replaceSelectedInsumo?.nombre || `Insumo #${replaceInsumoId}`}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setReplaceInsumoId("")}
                                        className="text-[10.5px] font-bold text-indigo-600 hover:underline ml-2 shrink-0 cursor-pointer"
                                      >
                                        Cambiar
                                      </button>
                                    </div>
                                  </div>

                                  <div className="sm:col-span-3">
                                    <input
                                      type="number"
                                      step="any"
                                      min="0.01"
                                      value={replaceCantidad}
                                      onChange={(e) => setReplaceCantidad(e.target.value)}
                                      placeholder="Cantidad"
                                      className="w-full px-2.5 py-1.5 bg-white dark:bg-gray-850 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                  </div>

                                  <div className="sm:col-span-2">
                                    <select
                                      value={replaceUnidad}
                                      onChange={(e) => setReplaceUnidad(e.target.value)}
                                      className="w-full px-2 py-1.5 bg-white dark:bg-gray-850 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    >
                                      {replaceUnitsList.map((u) => (
                                        <option key={u.value} value={u.value}>
                                          {u.label || u.value}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="sm:col-span-2">
                                    <button
                                      type="button"
                                      onClick={() => handleReplaceVariantDetail(v._key, detIdx)}
                                      className="w-full py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer shadow-xs"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Aplicar</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Buscador minimalista progresivo: solo muestra Cant/Unidad tras elegir insumo */}
              <div className="pt-3 border-t border-gray-100 dark:border-gray-800">
                {(() => {
                  const selectedInsumo = todosInsumosCatalogo.find(
                    (i) => Number(i.idInsumo || i.id) === Number(newRuleInsumoId)
                  );
                  const compatibleUnits = selectedInsumo
                    ? getUnidadesCompatibles(selectedInsumo.unidadMedida || newRuleUnidad || "und")
                    : getUnidadesCompatibles("und");

                  let suggestedPortion = null;
                  if (selectedInsumo) {
                    const resolved = resolveRecetaUnidadYCantidad(selectedInsumo);
                    const minCant =
                      Number(selectedInsumo.porcionMinimaCantidad) > 0
                        ? Number(selectedInsumo.porcionMinimaCantidad)
                        : resolved.cantidad || 1;
                    const minUnit = normalizeUnidadMedida(
                      selectedInsumo.porcionMinimaUnidad || resolved.unidadMedida || selectedInsumo.unidadMedida || "und"
                    );
                    suggestedPortion = { cant: minCant, unit: minUnit };
                  }

                  if (!newRuleInsumoId) {
                    return (
                      <div className="relative" ref={insumoDropdownRef}>
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder={`Añadir ingrediente a "${varNombreDisplay}"...`}
                          value={searchInsumoVariante}
                          onFocus={() => setShowInsumoDropdown(true)}
                          onChange={(e) => {
                            setSearchInsumoVariante(e.target.value);
                            setShowInsumoDropdown(true);
                          }}
                          className="w-full pl-9 pr-3 py-2 bg-gray-50/70 dark:bg-gray-900/40 hover:bg-gray-100/70 focus:bg-white dark:focus:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d2414c]/20 focus:border-[#d2414c] transition"
                        />

                        {showInsumoDropdown && (
                          <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700/60 animate-in fade-in duration-100">
                            {filteredInsumosCatalogo.length === 0 ? (
                              <div className="p-3 text-center text-xs text-gray-400">
                                No se encontraron insumos con "{searchInsumoVariante}"
                              </div>
                            ) : (
                              filteredInsumosCatalogo.map((ins) => {
                                const insId = ins.idInsumo || ins.id;
                                const { vencido } = checkInsumoInvalido(ins);
                                return (
                                  <button
                                    key={insId}
                                    type="button"
                                    disabled={vencido}
                                    onClick={() => {
                                      if (vencido) {
                                        notify.error(
                                          "Insumo Vencido",
                                          `El insumo "${ins.nombre}" se encuentra VENCIDO (${ins.fechaVencimiento ? String(ins.fechaVencimiento).substring(0, 10) : "Caducado"}). No puede ser utilizado.`
                                        );
                                        return;
                                      }
                                      setNewRuleInsumoId(insId);
                                      const resolved = resolveRecetaUnidadYCantidad(ins);
                                      const minCant =
                                        Number(ins.porcionMinimaCantidad) > 0
                                          ? Number(ins.porcionMinimaCantidad)
                                          : resolved.cantidad || 1;
                                      const minUnit = normalizeUnidadMedida(
                                        ins.porcionMinimaUnidad || resolved.unidadMedida || ins.unidadMedida || "und"
                                      );
                                      setNewRuleCantidad(minCant);
                                      setNewRuleUnidad(minUnit);
                                      setSearchInsumoVariante("");
                                      setShowInsumoDropdown(false);
                                    }}
                                    className={`w-full text-left px-3.5 py-2 flex items-center justify-between transition group ${
                                      vencido
                                        ? "opacity-60 bg-red-50/50 dark:bg-red-950/20 cursor-not-allowed"
                                        : "hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className={`text-xs font-semibold truncate ${vencido ? "text-red-700 dark:text-red-400 line-through" : "text-gray-800 dark:text-gray-200 group-hover:text-[#d2414c]"}`}>
                                        {ins.nombre}
                                      </span>
                                      {vencido ? (
                                        <span className="text-[9px] px-1.5 py-0.5 rounded font-black bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300 shrink-0">
                                          ⛔ VENCIDO
                                        </span>
                                      ) : ins.categoriaNombre ? (
                                        <span className="text-[9.5px] text-gray-400 shrink-0">
                                          · {ins.categoriaNombre}
                                        </span>
                                      ) : null}
                                    </div>
                                    <span className="text-[10.5px] text-gray-400 font-mono shrink-0 ml-2">
                                      {ins.stock} {ins.unidadMedida}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
                      <div className="sm:col-span-5 flex items-center justify-between px-2.5 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs">
                        <span className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                          {selectedInsumo?.nombre || `Insumo #${newRuleInsumoId}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setNewRuleInsumoId("");
                            setSearchInsumoVariante("");
                            setShowInsumoDropdown(true);
                          }}
                          className="ml-2 text-[10.5px] text-[#d2414c] font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          Cambiar
                        </button>
                      </div>

                      <div className="sm:col-span-5 flex items-center gap-1.5">
                        <div className="flex-1 relative">
                          <input
                            type="number"
                            step="any"
                            min="0.001"
                            placeholder={suggestedPortion ? `Mín ${suggestedPortion.cant}` : "Cant."}
                            value={newRuleCantidad}
                            onChange={(e) => setNewRuleCantidad(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 dark:text-gray-100 rounded-lg text-xs font-bold focus:outline-none focus:ring-1 focus:ring-[#d2414c]"
                          />
                        </div>
                        <select
                          value={normalizeUnidadMedida(newRuleUnidad)}
                          onChange={(e) => {
                            const nextU = e.target.value;
                            const conv = convertirUnidadYCantidad(newRuleCantidad, newRuleUnidad, nextU);
                            setNewRuleCantidad(conv);
                            setNewRuleUnidad(nextU);
                          }}
                          className="w-24 px-2 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 dark:text-gray-100 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#d2414c] cursor-pointer"
                        >
                          {compatibleUnits.map((u) => (
                            <option key={u.value} value={u.value}>
                              {u.label || u.value}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          onClick={() => handleAddInsumoToVariant(v._key)}
                          className="w-full py-1.5 px-3 bg-[#d2414c] hover:bg-[#bf3742] text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer shadow-2xs active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>Añadir</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const entityDataActual = useMemo(() => ({
    nombre: form.nombre || "",
    categoria: form.categoria || "",
    idCategoriaProducto: form.idCategoriaProducto || null,
    precio: Number(form.precio) || 0,
    tipoElaboracion,
    descripcion: form.descripcion || "",
    imagen: form.imagen || "",
    estado: form.estado || "Activo",
    adiciones: tipoElaboracion === "base" ? [] : (Array.isArray(form.adiciones) ? form.adiciones : [])
  }), [
    form.nombre,
    form.categoria,
    form.idCategoriaProducto,
    form.precio,
    tipoElaboracion,
    form.descripcion,
    form.imagen,
    form.estado,
    form.adiciones
  ]);

  const prevEntityDataInicial = useMemo(() => (
    producto
      ? {
          nombre: producto.nombre || "",
          categoria: producto.categoria || "",
          idCategoriaProducto: producto.idCategoriaProducto || null,
          precio: Number(producto.precio) || 0,
          descripcion: producto.descripcion || "",
          imagen: producto.imagen || "",
          estado: producto.estado || "Activo",
          adiciones: Array.isArray(producto.adiciones) ? producto.adiciones : []
        }
      : null
  ), [producto]);

  const handleRestoreEntityData = useCallback((restoredEnt) => {
    if (!restoredEnt || typeof restoredEnt !== "object") return;
    setForm((prev) => ({
      ...prev,
      nombre: tieneVentasProtegido ? prev.nombre : (restoredEnt.nombre ?? prev.nombre),
      categoria: tieneVentasProtegido ? prev.categoria : (restoredEnt.categoria ?? prev.categoria),
      idCategoriaProducto: tieneVentasProtegido
        ? prev.idCategoriaProducto
        : (restoredEnt.idCategoriaProducto ?? prev.idCategoriaProducto),
      precio: restoredEnt.precio !== undefined ? String(restoredEnt.precio) : prev.precio,
      descripcion: restoredEnt.descripcion !== undefined ? restoredEnt.descripcion : prev.descripcion,
      estado: restoredEnt.estado || prev.estado
    }));
  }, [tieneVentasProtegido]);

  const handlePrecioSugeridoChange = useCallback((sug) => {
    setPrecioSugeridoLive((prev) => (prev === sug ? prev : sug));
  }, []);

  const handleFichaChange = useCallback((data) => {
    setFichaTecnica(data);
    if (data?.precioSugerido !== undefined) {
      setPrecioSugeridoLive((prev) => (prev === data.precioSugerido ? prev : data.precioSugerido));
    }
  }, []);

  const handleFichaSave = useCallback((data) => {
    setFichaTecnica(data);
    notify.success("Ficha Técnica Actualizada", "Los datos de la receta fueron sincronizados con el producto.");
  }, [notify]);

  if (!isOpen) return null;

  const isStep1Valid = Boolean(form.nombre?.trim() && Number(form.precio) > 0 && !errors.nombre && !errors.precio);

  // Requerimiento 7: Guardado efectivo tras confirmación o creación directa
  const executeActualSave = async () => {
    try {
      setUploading(true);
      let finalImageUrl = form.imagen;

      if (fileToUpload) {
        finalImageUrl = await uploadImageToCloudinary(fileToUpload);
      }

      const resolvedCat = (categorias || []).find(c => c.nombre === form.categoria);
      const basePrice = Number(form.precio) || 0;

      const processedVariants = await Promise.all(
        variantes.map(async (v) => {
          let varImg = typeof v.imagen === "string" ? v.imagen.trim() : "";
          if (v.fileToUpload) {
            try {
              const uploadedUrl = await uploadImageToCloudinary(v.fileToUpload);
              if (uploadedUrl && typeof uploadedUrl === "string") {
                varImg = uploadedUrl.trim();
              } else {
                throw new Error("No se recibió una URL válida desde Cloudinary.");
              }
            } catch (err) {
              console.error(`Error al subir imagen de variante "${v.nombre}":`, err);
              throw new Error(
                `No se pudo subir la imagen de la variante "${v.nombre || "Sin nombre"}": ${err?.message || "Inténtalo nuevamente."}`
              );
            }
          }
          const varName = v.nombre.trim();
          const rawDetalles = Array.isArray(v.fichaTecnica?.detalles) ? v.fichaTecnica.detalles : [];
          const cleanDetalles = rawDetalles
            .filter((d) => d && d.idInsumo && Number(d.cantidad) > 0)
            .map((d) => ({
              idInsumo: Number(d.idInsumo),
              cantidad: Number(d.cantidad),
              unidadMedida: normalizeUnidadMedida(d.unidadMedida || "und")
            }));

          const computedDeltas =
            (tipoElaboracion === "preparado" || cleanDetalles.length > 0) && cleanDetalles.length > 0
              ? computeInsumosModificadosDeltas(cleanDetalles, baseIngredients)
              : (Array.isArray(v.insumosModificados) ? v.insumosModificados : []);

          const varFicha =
            tipoElaboracion === "preparado" || cleanDetalles.length > 0
              ? {
                  idFichaTecnica: isCloning ? null : (v.fichaTecnica?.idFichaTecnica || null),
                  idVariante: isCloning ? null : (v.idVariante || null),
                  tipo: "VARIANTE",
                  varianteNombre: varName,
                  descripcion:
                    (v.fichaTecnica?.descripcion || v.descripcion || "").trim() ||
                    `${form.nombre.trim() || "Producto"} — ${varName}`,
                  especificaciones: (v.fichaTecnica?.especificaciones || "").trim(),
                  rendimiento:
                    (v.fichaTecnica?.rendimiento || "").trim() ||
                    (v.esTamano ? `1 porción (${varName})` : "1 porción"),
                  tiempoPreparacion: Math.max(0, Number(v.fichaTecnica?.tiempoPreparacion) || 0),
                  procedimiento: (
                    v.fichaTecnica?.procedimiento ||
                    (Array.isArray(v.fichaTecnica?._pasosProceso) ? serializarPasos(v.fichaTecnica._pasosProceso) : "")
                  ).trim(),
                  detalles: cleanDetalles,
                  insumos: cleanDetalles
                }
              : null;

          const resolvedVarPrecio =
            v.precio !== undefined && v.precio !== null && String(v.precio).trim() !== "" && Number(v.precio) > 0
              ? Number(v.precio)
              : basePrice;

          return {
            idVariante: isCloning ? null : (v.idVariante || null),
            nombre: varName,
            descripcion: (v.descripcion || v.fichaTecnica?.descripcion || "").trim() || null,
            precio: resolvedVarPrecio,
            imagen: varImg || null,
            estado: v.estado !== undefined ? Number(v.estado) : 1,
            idEvento: isCloning ? null : (v.idEvento || null),
            creadaPorEvento: isCloning ? false : Boolean(v.creadaPorEvento || v.idEvento),
            esTamano: Boolean(v.esTamano),
            factorTamano: Number(v.factorTamano) || 1,
            insumosModificados: computedDeltas,
            fichaTecnica: varFicha
          };
        })
      );

      // Requerimiento 2: Construir payload tipado (ELABORADO | REVENTA | COMBO) sin crear fichas falsas para Reventa
      const resolvedTipoProductoSave = configCombo.esCombo
        ? "COMBO"
        : tipoElaboracion === "base"
          ? "REVENTA"
          : "ELABORADO";

      await onSave({
        ...form,
        imagen: finalImageUrl,
        idCategoriaProducto: form.idCategoriaProducto || resolvedCat?.id || resolvedCat?.idCategoriaProducto || null,
        precio: basePrice,
        tipoElaboracion,
        tipoProducto: resolvedTipoProductoSave,
        esReventa: resolvedTipoProductoSave === "REVENTA",
        ...(resolvedTipoProductoSave === "REVENTA"
          ? {
              idInsumoInventario: insumoProductoDirectoId
                ? Number(insumoProductoDirectoId)
                : (!isCloning && producto?.idInsumoInventario ? Number(producto.idInsumoInventario) : null),
              precioCompra: reventaInventory.precioCompra !== "" ? Math.max(0, Number(reventaInventory.precioCompra) || 0) : (Number(insumoDirectoSeleccionado?.precioUnitario || 0) || 0),
              unidadMedida: normalizeUnit(reventaInventory.unidadMedida, "und"),
              stockMinimo: reventaInventory.controlarStock ? Math.max(0, Number(reventaInventory.stockMinimo) || 0) : 0,
              stockMaximo: reventaInventory.controlarStock ? Math.max(1, Number(reventaInventory.stockMaximo) || 100) : 0,
              controlarStock: reventaInventory.controlarStock !== false,
              idProveedor: reventaInventory.idProveedor ? Number(reventaInventory.idProveedor) : null
            }
          : {}),
        variantes: processedVariants,
        adiciones: tipoElaboracion === "base" ? [] : form.adiciones,
        itemsCombo: configCombo.esCombo ? (configCombo.productosAsociados || []) : [],
        configuracionCombo: configCombo.esCombo
          ? {
              esCombo: true,
              cantidadBebidas: Math.max(0, Number(configCombo.cantidadBebidas) || 0),
              bebidasPermitidas: configCombo.bebidasPermitidas || [],
              productosAsociados: configCombo.productosAsociados || [],
              itemsCombo: configCombo.productosAsociados || []
            }
          : { esCombo: false, cantidadBebidas: 0, bebidasPermitidas: [], productosAsociados: [] },
        fichaTecnica: (configCombo.esCombo || resolvedTipoProductoSave === "REVENTA")
          ? null
          : fichaTecnica
          ? {
              ...fichaTecnica,
              tipoElaboracion: "preparado",
              idFichaTecnica: isCloning ? null : fichaTecnica.idFichaTecnica,
              idProducto: isCloning ? null : fichaTecnica.idProducto,
              datosEntidad: {
                ...entityDataActual,
                tipoElaboracion: "preparado",
                imagen: finalImageUrl,
                precio: basePrice
              },
              _prevDatosEntidad: isCloning ? null : prevEntityDataInicial
            }
          : null
      });

      setFileToUpload(null);
      setPreviewUrl("");
      setShowConfirmVersionModal(false);
    } catch (err) {
      console.error("Error al guardar producto:", err);
      notify.error("Error", err.message || "Error al subir imagen o guardar el producto");
    } finally {
      setUploading(false);
    }
  };

  // Interceptor de guardado: Valida y en modo edición abre modal de confirmación
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setSubmitted(true);
    if (uploading) return;

    const errNombre = validateField("nombre", form.nombre);
    const errPrecio = validateField("precio", form.precio);
    const errDesc = validateField("descripcion", form.descripcion);
    const errs = {};
    if (errNombre) errs.nombre = errNombre;
    if (errPrecio) errs.precio = errPrecio;
    if (errDesc) errs.descripcion = errDesc;
    if (tipoElaboracion === "base" && !configCombo.esCombo) {
      if (bloquearInactivarBase && form.estado === "Inactivo") {
        errs.estado = "No puedes inactivar un producto con stock disponible o lotes activos.";
      }
      const revErrs = validateReventaInventoryErrors(reventaInventory);
      Object.assign(errs, revErrs);
    }
    setErrors(errs);
    setTouched({ nombre: true, precio: true, descripcion: true, precioCompra: true, stockMinimo: true, stockMaximo: true, estado: true });

    if (Object.keys(errs).length > 0) {
      setActiveStep(1);
      notify.warning("Campo Requerido", Object.values(errs)[0]);
      return;
    }

    if (configCombo.esCombo) {
      if (!Array.isArray(configCombo.productosAsociados) || configCombo.productosAsociados.length === 0) {
        setActiveStep(2); // Paso 2 es Armador de Combo en el nuevo orden
        notify.warning("Combo Vacío", "Por favor agrega al menos un plato o bebida al combo en el Paso 2 (Armador de Combo).");
        return;
      }
    } else {
      // Requerimiento 10: Validar Ficha Técnica obligatoria e insumos vencidos/agotados para Producto Preparado
      if (tipoElaboracion === "preparado") {
        const ft = fichaTecnica || producto?.fichaTecnica || {};
        const ingredientes = ft.detalles || ft.insumos || ft.ingredientes || [];
        if (!ingredientes || ingredientes.length === 0) {
          setActiveStep(2); // Paso 2 es Ficha Técnica
          notify.warning(
            "Ficha Técnica Obligatoria",
            "Sin la ficha técnica no puede existir un producto preparado. Por favor agrega al menos un insumo en el Paso 2 (Ficha Técnica)."
          );
          return;
        }

        // Requerimiento 10: Rechazar insumos vencidos o agotados
        for (const item of ingredientes) {
          const { vencido, agotado } = checkInsumoInvalido(item);
          if (vencido) {
            setActiveStep(2);
            notify.error(
              "Insumo Vencido",
              `No se puede guardar: El insumo "${item.nombreInsumo || item.nombre}" se encuentra VENCIDO. Debes retirarlo o reemplazarlo en el Paso 2 (Ficha Técnica).`
            );
            return;
          }
          if (agotado) {
            setActiveStep(2);
            notify.error(
              "Insumo Agotado",
              `No se puede guardar: El insumo "${item.nombreInsumo || item.nombre}" está AGOTADO en inventario. Debes abastecer el stock o retirarlo en el Paso 2 (Ficha Técnica).`
            );
            return;
          }
        }
      }

      // Validar variantes si existen
      if (variantes.length > 0) {
        for (let i = 0; i < variantes.length; i++) {
          const v = variantes[i];
          if (!v.nombre || !v.nombre.trim()) {
            setActiveStep(3); // Paso 3 es Variantes
            const typeLabel = isDrink 
              ? (v.tipo === "tamano" ? "de tamaño / presentación" : "de sabor / variante")
              : "de variante";
            notify.warning("Campo Requerido", `Por favor escribe el nombre ${typeLabel} #${i + 1}`);
            return;
          }
          if (v.nombre.trim().toLowerCase() === form.nombre.trim().toLowerCase()) {
            setActiveStep(3);
            notify.warning(
              "Variante Inválida",
              `La variante #${i + 1} ("${v.nombre}") tiene el mismo nombre que el producto principal. Las variantes deben representar sabores o presentaciones distintas (ej. Sabor BBQ, Picante, Familiar, 1.5 Litros).`
            );
            return;
          }

          if (
            v.precio !== undefined &&
            v.precio !== null &&
            String(v.precio).trim() !== "" &&
            (Number.isNaN(Number(v.precio)) || Number(v.precio) <= 0)
          ) {
            setActiveStep(3);
            setExpandedVariantKey(v._key);
            notify.warning(
              "Precio Inválido en Variante",
              `El precio personalizado de "${v.nombre}" debe ser mayor a $0 (o déjalo vacío para usar el precio base).`
            );
            return;
          }

          if (tipoElaboracion === "preparado") {
            const varDetalles = Array.isArray(v.fichaTecnica?.detalles) ? v.fichaTecnica.detalles : [];
            if (varDetalles.length === 0) {
              setActiveStep(3);
              setExpandedVariantKey(v._key);
              notify.error(
                "Ficha Técnica Incompleta",
                `La variante "${v.nombre}" debe tener al menos un insumo asignado en su ficha técnica.`
              );
              return;
            }
            for (const det of varDetalles) {
              if (!det.idInsumo || Number(det.cantidad) <= 0) {
                setActiveStep(3);
                setExpandedVariantKey(v._key);
                notify.error(
                  "Cantidad Inválida en Variante",
                  `Todos los insumos de la variante "${v.nombre}" deben tener una cantidad mayor a 0.`
                );
                return;
              }
              const insMatch = todosInsumosCatalogo.find(
                (c) => Number(c.idInsumo || c.id) === Number(det.idInsumo)
              );
              if (insMatch) {
                const { vencido } = checkInsumoInvalido(insMatch);
                if (vencido) {
                  setActiveStep(3);
                  setExpandedVariantKey(v._key);
                  notify.error(
                    "Insumo Vencido en Variante",
                    `No se puede guardar: La variante "${v.nombre}" tiene asignado el insumo "${insMatch.nombre}" que se encuentra VENCIDO (${insMatch.fechaVencimiento ? String(insMatch.fechaVencimiento).substring(0, 10) : "Caducado"}). Debes retirarlo o reemplazarlo en el Paso 3.`
                  );
                  return;
                }
              }
            }
          }

          // REQUERIMIENTO 3: Bloquear guardado si alguna regla de variante usa insumos vencidos
          if (Array.isArray(v.insumosModificados)) {
            for (const rule of v.insumosModificados) {
              if (rule.tipoAccion !== "QUITAR" && rule.idInsumo) {
                const insMatch = todosInsumosCatalogo.find((c) => Number(c.idInsumo || c.id) === Number(rule.idInsumo));
                if (insMatch) {
                  const { vencido } = checkInsumoInvalido(insMatch);
                  if (vencido) {
                    setActiveStep(3);
                    setExpandedVariantKey(v._key);
                    notify.error(
                      "Insumo Vencido en Variante",
                      `No se puede guardar: La variante "${v.nombre}" tiene asignado el insumo "${insMatch.nombre}" que se encuentra VENCIDO (${insMatch.fechaVencimiento ? String(insMatch.fechaVencimiento).substring(0, 10) : "Caducado"}). Debes retirarlo o reemplazarlo en el Paso 3.`
                    );
                    return;
                  }
                }
              }
            }
          }
        }
      }
    }

    // Requerimiento 7: Si estamos editando un producto existente, pedir confirmación antes de archivar/crear nueva versión
    if (isEditing && !isCloning) {
      setShowConfirmVersionModal(true);
      return;
    }

    // Si es creación nueva o duplicación directa
    await executeActualSave();
  };

  const handleImageSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify.warning("Formato Inválido", "El archivo seleccionado debe ser una imagen (JPG, PNG, WEBP).");
      return;
    }

    const maxSizeInBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeInBytes) {
      notify.warning("Tamaño Excedido", "La imagen no debe superar los 5 MB de tamaño.");
      return;
    }

    setFileToUpload(file);
    const localBlobUrl = URL.createObjectURL(file);
    setPreviewUrl(localBlobUrl);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = () => {
    setFileToUpload(null);
    setPreviewUrl("");
    setForm((prev) => ({ ...prev, imagen: "" }));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Productos"
      pageMaxWidthClass="max-w-6xl"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm overflow-hidden"
      cardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-5xl h-[94dvh] sm:h-[92dvh] max-h-[94dvh] flex flex-col overflow-hidden border border-gray-100 dark:border-gray-800 animate-in fade-in zoom-in-95 duration-150"
    >
        {/* Header Principal con Título y Estado */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 dark:border-gray-800 shrink-0 bg-white dark:bg-gray-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#fff5f5] dark:bg-rose-950/50 text-[#d2414c] flex items-center justify-center shrink-0 shadow-2xs border border-[#f5d6d6] dark:border-rose-900/40">
              <FoodIcon name={configCombo.esCombo ? "combo" : isDrink ? "drink" : "burger"} size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-lg font-black text-gray-900 dark:text-gray-100 tracking-tight flex items-center gap-2">
                  <span>{isCloning ? "Duplicar Producto" : isEditing ? "Editar Producto" : "Nuevo Producto"}</span>
                  {isCloning && (
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                      Copia Nueva
                    </span>
                  )}
                </h2>
                <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full border bg-[#fff7f7] text-[#bf3742] border-[#fbdce0] dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60">
                  {configCombo.esCombo ? "Combo Especial" : isDrink ? "Bebida" : "Comida / Plato"}
                </span>
                {!configCombo.esCombo && (
                  <span className="text-[10.5px] font-medium px-2.5 py-0.5 rounded-full border bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700">
                    {isDrink
                      ? (isCommercialDrink ? "Reventa Comercial" : "Bebida Preparada")
                      : (tipoElaboracion === "base" ? "Producto Base" : "Producto Preparado")}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {configCombo.esCombo
                  ? `Paso ${activeStep === 2 ? "2 de 2" : "1 de 2"} • ${activeStep === 1 ? "Información Principal & Precio" : "Armador de Combo Gastronómico"}`
                  : isCommercialDrink
                  ? `Paso ${activeStep === 3 ? "2 de 2" : "1 de 2"} • ${activeStep === 1 ? "Información & Categoría" : "Presentaciones & Sabores"}`
                  : `Paso ${activeStep} de 4 • ${
                      activeStep === 1
                        ? "Información Principal & Tipo"
                        : activeStep === 2
                        ? (tipoElaboracion === "base" ? "Ficha Técnica (Producto Base)" : "Ficha Técnica & Receta")
                        : activeStep === 3
                        ? (isDrink ? "Presentaciones & Sabores" : "Presentaciones & Variantes")
                        : "Adiciones Permitidas"
                    }`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCancelOrClose}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Requerimiento 9: FILTRO SUPERIOR DE VERSIONAMIENTO (Arriba del menú de pasos) */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-gray-850/90 border-b border-gray-150 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-[#d2414c] flex items-center justify-center shrink-0 border border-rose-100 dark:border-rose-900/30 shadow-2xs">
              <History className="w-3.5 h-3.5" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black text-gray-800 dark:text-gray-200">
                Versión del Producto:
              </span>
              {listaVersionesAnteriores.length > 0 ? (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedVersionFilter}
                    onChange={(e) => setSelectedVersionFilter(e.target.value)}
                    className="text-xs font-bold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-1 text-gray-800 dark:text-gray-100 focus:ring-1 focus:ring-[#d2414c] cursor-pointer shadow-2xs"
                  >
                    <option value="actual">
                      🟢 Versión Actual v{versionActualNum.toFixed(1)} (Vigente / En Edición)
                    </option>
                    {listaVersionesAnteriores.map((ver, idx) => (
                      <option key={idx} value={String(ver.version || idx + 1)}>
                        🕒 Versión v{Number(ver.version || idx + 1).toFixed(1)} — {ver.fechaFinVigencia ? new Date(ver.fechaFinVigencia).toLocaleDateString("es-CO") : "Archivada"} ({ver.detalles?.length || ver.insumos?.length || 0} insumos)
                      </option>
                    ))}
                  </select>

                  {selectedVersionFilter !== "actual" && (
                    <button
                      type="button"
                      onClick={handleRestoreHistoricalVersion}
                      className="px-2.5 py-1 text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white rounded-lg shadow-2xs transition flex items-center gap-1 cursor-pointer"
                      title="Restaurar datos de esta versión en el borrador"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restaurar esta versión</span>
                    </button>
                  )}
                </div>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  v{versionActualNum.toFixed(1)} (Vigente)
                </span>
              )}
            </div>
          </div>

          <div className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
            {selectedVersionFilter !== "actual" ? (
              <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" />
                Visualizando versión histórica v{selectedVersionFilter}
              </span>
            ) : isEditing ? (
              <span className="text-gray-400">Las modificaciones confirmadas archivarán una nueva versión</span>
            ) : (
              <span className="text-gray-400">El producto se registrará con la versión inicial 1.0</span>
            )}
          </div>
        </div>

        {/* Alerta de Modo Consulta Histórica en Filtro Superior */}
        {selectedVersionFilter !== "actual" && selectedHistoricalVersionObj && (
          <div className="p-3 bg-amber-50/90 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800/60 px-6 flex items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                Estás visualizando el snapshot de la <strong>Versión v{Number(selectedHistoricalVersionObj.version || 1).toFixed(1)}</strong> ({selectedHistoricalVersionObj.fechaFinVigencia ? `Archivada el ${new Date(selectedHistoricalVersionObj.fechaFinVigencia).toLocaleDateString("es-CO")}` : "Versión anterior"}).
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRestoreHistoricalVersion}
                className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-xs transition cursor-pointer shadow-2xs flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restaurar Esta Versión</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedVersionFilter("actual")}
                className="px-2.5 py-1 text-gray-600 hover:text-gray-900 font-semibold text-xs cursor-pointer"
              >
                Volver a Versión Actual
              </button>
            </div>
          </div>
        )}

        {/* Requerimiento 1: STEPPER NAVEGADOR DE PASOS REORGANIZADO
            1. Datos & Tipo -> 2. Ficha Técnica / Combo -> 3. Variantes -> 4. Adiciones */}
        <div className={`grid ${
          configCombo.esCombo || isCommercialDrink ? "grid-cols-2" : "grid-cols-2 md:grid-cols-4"
        } border-b border-gray-100 dark:border-gray-800 bg-gray-50/80 dark:bg-gray-850 shrink-0`}>
          
          {/* Paso 1: Datos & Tipo */}
          <button
            type="button"
            onClick={() => setActiveStep(1)}
            className={`p-3.5 flex items-center gap-2.5 transition text-left cursor-pointer border-r border-b md:border-b-0 border-gray-100 dark:border-gray-800 relative ${
              activeStep === 1
                ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-2xs"
                : "text-gray-500 hover:bg-gray-100/60 dark:hover:bg-gray-800/60"
            }`}
          >
            <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
              activeStep === 1
                ? "bg-[#d2414c] text-white shadow-2xs"
                : isStep1Valid
                ? "bg-[#fff7f7] text-[#bf3742] border border-[#fbdce0] dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60"
                : "bg-gray-200/80 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
            }`}>
              {isStep1Valid ? <Check className="w-3.5 h-3.5 stroke-[2.75]" /> : "1"}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black truncate leading-tight">1. Datos & Tipo</p>
              <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate hidden sm:block">
                {isCommercialDrink ? "Bebida comercial de reventa" : "Nombre, precio y elaboración"}
              </p>
            </div>
            {activeStep === 1 && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#d2414c]" />
            )}
          </button>

          {/* Paso 2: Ficha Técnica (o Armador de Combo) - NO SE MUESTRA PARA BEBIDAS COMERCIALES DE REVENTA */}
          {!isCommercialDrink && (
            <button
              type="button"
              onClick={() => setActiveStep(2)}
              className={`p-3.5 flex items-center gap-2.5 transition text-left cursor-pointer border-r border-b md:border-b-0 border-gray-100 dark:border-gray-800 relative ${
                activeStep === 2
                  ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-2xs"
                  : "text-gray-500 hover:bg-gray-100/60 dark:hover:bg-gray-800/60"
              }`}
            >
              <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                activeStep === 2
                  ? "bg-[#d2414c] text-white shadow-2xs"
                  : (configCombo.esCombo ? configCombo.productosAsociados?.length > 0 : (tipoElaboracion === "base" || (fichaTecnica?.detalles?.length || fichaTecnica?.insumos?.length) > 0))
                  ? "bg-[#fff7f7] text-[#bf3742] border border-[#fbdce0] dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60"
                  : "bg-gray-200/80 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
              }`}>
                {configCombo.esCombo 
                  ? (configCombo.productosAsociados?.length || "2") 
                  : tipoElaboracion === "base"
                  ? "✓"
                  : ((fichaTecnica?.detalles?.length || fichaTecnica?.insumos?.length) > 0 ? <Check className="w-3.5 h-3.5 stroke-[2.75]" /> : "2")}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black truncate leading-tight">
                  {configCombo.esCombo ? "2. Armador de Combo" : "2. Ficha Técnica"}
                </p>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate hidden sm:block">
                  {configCombo.esCombo 
                    ? "Platos incluidos" 
                    : tipoElaboracion === "base" 
                    ? "Producto Base Terminado" 
                    : "Receta, insumos y proceso"}
                </p>
              </div>
              {activeStep === 2 && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#d2414c]" />
              )}
            </button>
          )}

          {/* Paso 3: Variantes / Presentaciones */}
          {!configCombo.esCombo && (
            <button
              type="button"
              onClick={() => setActiveStep(3)}
              className={`p-3.5 flex items-center gap-2.5 transition text-left cursor-pointer border-r border-gray-100 dark:border-gray-800 relative ${
                activeStep === 3
                  ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-2xs"
                  : "text-gray-500 hover:bg-gray-100/60 dark:hover:bg-gray-800/60"
              }`}
            >
              <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                activeStep === 3
                  ? "bg-[#d2414c] text-white shadow-2xs"
                  : variantes.length > 0
                  ? "bg-[#fff7f7] text-[#bf3742] border border-[#fbdce0] dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60"
                  : "bg-gray-200/80 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
              }`}>
                {variantes.length > 0 ? variantes.length : (isCommercialDrink ? "2" : "3")}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black truncate leading-tight">
                  {isCommercialDrink ? "2. Presentaciones & Sabores" : isDrink ? "3. Presentaciones" : "3. Variantes"}
                </p>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate hidden sm:block">
                  {isDrink ? "Tamaños y sabores (Opcional)" : "Opciones o tamaños"}
                </p>
              </div>
              {activeStep === 3 && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#d2414c]" />
              )}
            </button>
          )}

          {/* Paso 4: Adiciones (NO SE MUESTRA PARA BEBIDA COMERCIAL DE REVENTA NI COMBOS) */}
          {!configCombo.esCombo && !isCommercialDrink && (
            <button
              type="button"
              onClick={() => {
                if (tipoElaboracion === "base") {
                  notify.info("Adiciones Desactivadas", "Los productos base (gaseosas, salsas comerciales) no admiten adiciones.");
                }
                setActiveStep(4);
              }}
              className={`p-3.5 flex items-center gap-2.5 transition text-left cursor-pointer relative ${
                tipoElaboracion === "base"
                  ? "opacity-60 bg-gray-50/50 dark:bg-gray-900/30 text-gray-400"
                  : activeStep === 4
                  ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-2xs"
                  : "text-gray-500 hover:bg-gray-100/60 dark:hover:bg-gray-800/60"
              }`}
            >
              <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                tipoElaboracion === "base"
                  ? "bg-gray-200 dark:bg-gray-700 text-gray-400"
                  : activeStep === 4
                  ? "bg-[#d2414c] text-white shadow-2xs"
                  : form.adiciones?.length > 0
                  ? "bg-[#fff7f7] text-[#bf3742] border border-[#fbdce0] dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60"
                  : "bg-gray-200/80 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
              }`}>
                {tipoElaboracion === "base" ? <Lock className="w-3.5 h-3.5" /> : (form.adiciones?.length || "4")}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black truncate leading-tight">
                  {tipoElaboracion === "base" ? "4. Adiciones (N/A)" : "4. Adiciones"}
                </p>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate hidden sm:block">
                  {tipoElaboracion === "base" ? "Bloqueado para Producto Base" : "Extras permitidos"}
                </p>
              </div>
              {activeStep === 4 && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#d2414c]" />
              )}
            </button>
          )}
        </div>

        {/* Form Body - Paneles por Paso con altura fija compartida */}
        <form onSubmit={handleSubmit} noValidate className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          
          {/* PASO 1: INFORMACIÓN PRINCIPAL & TIPO DE PRODUCTO (Layout 2 Columnas Optimizado) */}
          {activeStep === 1 && (
            <div className="space-y-5 animate-in fade-in duration-150">
              
              {/* Alerta de Modo Duplicación (Ítem 125) */}
              {isCloning && (
                <div className="p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800/70 flex items-start gap-3 text-xs">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Copy className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-black text-amber-900 dark:text-amber-200 uppercase tracking-wider text-[11px]">
                      Modo Duplicación de Producto
                    </p>
                    <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                      Estás creando un nuevo producto a partir de <strong>"{producto?.originalNombre || producto?.nombre}"</strong>. Todos los campos, ficha técnica, ingredientes y variantes han sido precargados. Puedes editarlos como desees antes de guardar.
                    </p>
                  </div>
                </div>
              )}

              {/* Candado de ventas si aplica */}
              {tieneVentasProtegido && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/85 dark:border-gray-700 border-l-4 border-l-[#e5636b] flex items-center gap-3 text-xs">
                  <div className="w-7 h-7 rounded-lg bg-[#fff7f7] dark:bg-rose-950/40 text-[#d2414c] dark:text-rose-300 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
                    <strong className="font-semibold text-gray-900 dark:text-gray-100">Identidad protegida por ventas:</strong> el Nombre y la Categoría son de solo lectura. Puedes editar libremente Precio, Descripción, Foto y Adiciones.
                  </p>
                </div>
              )}

              {/* Selector de Tipo de Producto Visual */}
              <div className="space-y-1.5">
                <label className={labelCls}>
                  ¿Qué tipo de producto deseas crear? <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-1.5 bg-gray-100 dark:bg-gray-800/80 rounded-2xl border border-gray-200/80 dark:border-gray-700">
                  <button
                    type="button"
                    onClick={() => {
                      setModoVariantesManual("comida");
                      setConfigCombo(prev => ({ ...prev, esCombo: false }));
                      setTipoElaboracion("preparado");
                      setEsBebidaPreparada(false);
                      const currentCatLower = String(form.categoria || "").toLowerCase();
                      if (currentCatLower.includes("combo") || currentCatLower.includes("bebida")) {
                        const comidaCat = (categorias || []).find(c => !c.nombre.toLowerCase().includes("combo") && !c.nombre.toLowerCase().includes("bebida"));
                        if (comidaCat) {
                          setForm(prev => ({
                            ...prev,
                            categoria: comidaCat.nombre,
                            idCategoriaProducto: comidaCat.id || comidaCat.idCategoriaProducto
                          }));
                        }
                      }
                    }}
                    className={`flex items-center gap-3 p-3 rounded-xl transition text-left cursor-pointer ${
                      !isDrink && !configCombo.esCombo
                        ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm border border-red-200 dark:border-red-900/50"
                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 hover:bg-white/50"
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      !isDrink && !configCombo.esCombo ? "bg-red-50 text-[#d2414c] dark:bg-red-950/50" : "bg-gray-200 dark:bg-gray-700"
                    }`}>
                      <FoodIcon name="burger" size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-black">Comida / Platillo</p>
                      <p className="text-[10px] text-gray-400">Hamburguesas, perros, papas...</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModoVariantesManual("bebida");
                      setConfigCombo(prev => ({ ...prev, esCombo: false }));
                      setEsBebidaPreparada(false);
                      setTipoElaboracion("base");
                      setForm(prev => {
                        const drinkCat = (categorias || []).find(c => {
                          const n = String(c.nombre || "").toLowerCase();
                          return n.includes("bebida") || n.includes("gaseos") || n.includes("refresco");
                        });
                        return {
                          ...prev,
                          adiciones: [],
                          categoria: drinkCat ? drinkCat.nombre : prev.categoria,
                          idCategoriaProducto: drinkCat ? (drinkCat.id || drinkCat.idCategoriaProducto) : prev.idCategoriaProducto
                        };
                      });
                    }}
                    className={`flex items-center gap-3 p-3 rounded-xl transition text-left cursor-pointer ${
                      isDrink && !configCombo.esCombo
                        ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm border border-[#fbdce0] dark:border-rose-900/50"
                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 hover:bg-white/50"
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isDrink && !configCombo.esCombo ? "bg-[#fff7f7] text-[#d2414c] dark:bg-rose-950/50" : "bg-gray-200 dark:bg-gray-700"
                    }`}>
                      <FoodIcon name="drink" size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-bold">Bebida / Refresco</p>
                      <p className="text-[10px] text-gray-400">Gaseosas, jugos, agua...</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setConfigCombo(prev => ({ ...prev, esCombo: true }));
                      const comboCat = categorias.find(c => c.nombre.toLowerCase().includes("combo"));
                      if (comboCat) {
                        setForm(prev => ({
                          ...prev,
                          categoria: comboCat.nombre,
                          idCategoriaProducto: comboCat.id || comboCat.idCategoriaProducto
                        }));
                      }
                    }}
                    className={`flex items-center gap-3 p-3 rounded-xl transition text-left cursor-pointer ${
                      configCombo.esCombo
                        ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm border border-[#fbdce0] dark:border-rose-900/50"
                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 hover:bg-white/50"
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      configCombo.esCombo ? "bg-[#fff7f7] text-[#d2414c] dark:bg-rose-950/50" : "bg-gray-200 dark:bg-gray-700"
                    }`}>
                      <FoodIcon name="combo" size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-bold">Combo Especial</p>
                      <p className="text-[10px] text-gray-400">Paquete de platos + bebidas</p>
                    </div>
                  </button>
                </div>

                {/* REQUERIMIENTO 2: Selector de Modalidad de Elaboración (Preparado vs Base) - Solo para comida/platillos */}
                {!configCombo.esCombo && !isDrink && (
                  <div className="pt-2">
                    <div className="p-3.5 bg-[#faf8f8] dark:bg-gray-800/50 rounded-2xl border border-gray-200/80 dark:border-gray-700 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                          <Utensils className="w-3.5 h-3.5 text-[#d2414c]" />
                          Modalidad de Elaboración
                        </span>
                        <span className="text-[10.5px] px-2.5 py-0.5 rounded-full font-semibold bg-[#fff7f7] text-[#bf3742] border border-[#fbdce0] dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60">
                          {tipoElaboracion === "preparado" ? "Cocina con Receta" : "Producto Terminado"}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setTipoElaboracion("preparado")}
                          className={`p-3 rounded-xl text-left transition border cursor-pointer ${
                            tipoElaboracion === "preparado"
                              ? "bg-white dark:bg-gray-900 border-[#e5636b] shadow-2xs ring-1 ring-[#fbdce0]"
                              : "bg-white/70 dark:bg-gray-850/60 border-gray-200 dark:border-gray-700 hover:bg-white"
                          }`}
                        >
                          <p className="text-xs font-bold text-gray-900 dark:text-gray-100">
                            Producto Preparado
                          </p>
                          <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                            Se cocina con insumos del inventario (hamburguesas, perros, batidos, papas). Requiere Ficha Técnica.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTipoElaboracion("base");
                            setForm(prev => ({ ...prev, adiciones: [] }));
                          }}
                          className={`p-3 rounded-xl text-left transition border cursor-pointer ${
                            tipoElaboracion === "base"
                              ? "bg-white dark:bg-gray-900 border-[#e5636b] shadow-2xs ring-1 ring-[#fbdce0]"
                              : "bg-white/70 dark:bg-gray-850/60 border-gray-200 dark:border-gray-700 hover:bg-white"
                          }`}
                        >
                          <p className="text-xs font-bold text-gray-900 dark:text-gray-100">
                            Producto Base (Terminado)
                          </p>
                          <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                            Elaborado por proveedor (gaseosas, salsas industriales, snacks). <strong>Sin adiciones</strong>.
                          </p>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Subtipo de Bebida: Comercial vs Especial/Preparada */}
                {isDrink && !configCombo.esCombo && (
                  <div className="p-3.5 bg-[#faf8f8] dark:bg-gray-800/50 rounded-2xl border border-gray-200/80 dark:border-gray-700 space-y-2.5 mt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#d2414c]" />
                        Modalidad de la Bebida
                      </span>
                      <span className="text-[10.5px] px-2.5 py-0.5 rounded-full font-semibold bg-[#fff7f7] text-[#bf3742] border border-[#fbdce0] dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60">
                        {esBebidaPreparada ? "Ficha Técnica Activada (Receta)" : "Reventa Directa (Sin Ficha)"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEsBebidaPreparada(false);
                          setTipoElaboracion("base");
                          setForm(prev => ({ ...prev, adiciones: [] }));
                        }}
                        className={`p-3 rounded-xl text-left transition border cursor-pointer ${
                          !esBebidaPreparada
                            ? "bg-white dark:bg-gray-900 border-[#e5636b] shadow-2xs ring-1 ring-[#fbdce0]"
                            : "bg-white/70 dark:bg-gray-900/40 border-gray-200 dark:border-gray-700 hover:bg-white"
                        }`}
                      >
                        <p className="text-xs font-bold text-gray-900 dark:text-gray-100">Bebida Comercial / Reventa</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">Agua, gaseosas, botellas, latas. No requiere ficha técnica culinaria.</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEsBebidaPreparada(true);
                          setTipoElaboracion("preparado");
                        }}
                        className={`p-3 rounded-xl text-left transition border cursor-pointer ${
                          esBebidaPreparada
                            ? "bg-white dark:bg-gray-900 border-[#e5636b] shadow-2xs ring-1 ring-[#fbdce0]"
                            : "bg-white/70 dark:bg-gray-900/40 border-gray-200 dark:border-gray-700 hover:bg-white"
                        }`}
                      >
                        <p className="text-xs font-bold text-gray-900 dark:text-gray-100">
                          Bebida Especial / Preparada
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">Batidos, malteadas, smoothies, jugos naturales. Sí lleva ficha técnica.</p>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Grid Principal Paso 1: Izquierda (Imagen & Preview) + Derecha (Campos de entrada) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                
                {/* Columna Izquierda: Foto y Vista Previa en Vivo (4 columnas) */}
                <div className="lg:col-span-5 space-y-3">
                  <label className={labelCls}>Fotografía y Vista en Menú</label>
                  
                  <div className="bg-gray-50/80 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                    <div 
                      onClick={() => !uploading && fileInputRef.current?.click()}
                      className="relative aspect-video rounded-2xl bg-white dark:bg-gray-900 overflow-hidden border-2 border-dashed border-gray-200 hover:border-[#d2414c]/60 dark:border-gray-700 dark:hover:border-[#d2414c]/60 flex items-center justify-center group shadow-2xs cursor-pointer transition-all"
                      title="Haz clic para seleccionar o cambiar imagen"
                    >
                      {previewUrl ? (
                        <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-gray-400 p-4 text-center">
                          <FoodIcon name={configCombo.esCombo ? "combo" : isDrink ? "drink" : "burger"} size={42} />
                          <span className="text-xs font-bold mt-2 text-gray-700 dark:text-gray-200">Sin fotografía</span>
                          <span className="text-[11px] text-[#d2414c] font-medium mt-0.5">Haz clic aquí para cargar imagen</span>
                        </div>
                      )}

                      {/* Botón flotante para cambiar foto al pasar cursor */}
                      <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploading}
                          className="px-3.5 py-1.5 bg-white text-gray-900 rounded-xl text-xs font-bold shadow-md hover:bg-gray-100 transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#d2414c]" />
                          <span>{previewUrl ? "Cambiar Foto" : "Subir Foto"}</span>
                        </button>
                        {previewUrl && (
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="p-1.5 bg-red-600 text-white rounded-xl text-xs hover:bg-red-700 transition cursor-pointer"
                            title="Quitar foto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                      >
                        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#d2414c]" /> : <UploadCloud className="w-3.5 h-3.5 text-[#d2414c]" />}
                        <span>{uploading ? "Subiendo..." : previewUrl ? "Cambiar Imagen" : "Cargar Imagen"}</span>
                      </button>
                      <span className="text-[10px] text-gray-400">JPG, PNG o WEBP (Máx. 5MB)</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        ref={fileInputRef}
                        onChange={handleImageSelected}
                      />
                    </div>

                    {/* Simulación en vivo de cómo lo ve el cliente */}
                    <div className="p-3 bg-white dark:bg-gray-900 rounded-xl border border-gray-150 dark:border-gray-750 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                          {form.categoria || "Categoría"}
                        </span>
                        <span className="text-xs font-mono font-black text-[#d2414c]">
                          {Number(form.precio) > 0 ? `$${Number(form.precio).toLocaleString("es-CO")} COP` : "$0 COP"}
                        </span>
                      </div>
                      <p className="font-extrabold text-sm text-gray-900 dark:text-gray-100 truncate">
                        {form.nombre || "Nombre de tu producto..."}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-2">
                        {form.descripcion || "Tu descripción apetitosa aparecerá aquí para los comensales."}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Columna Derecha: Campos de Formulario (7 columnas) */}
                <div className="lg:col-span-7 space-y-4">
                  
                  {/* Nombre del Producto */}
                  <div>
                    <label className={`${labelCls} flex items-center justify-between`}>
                      <span>
                        Nombre del Producto <span className="text-red-500">*</span>
                      </span>
                      {bloquearIdentidadProducto && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2 py-0.5 rounded-full">
                          <Lock className="w-2.5 h-2.5 text-gray-400" /> {tieneVentasProtegido ? "Protegido por ventas" : "Asociado a inventario / compras"}
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      required
                      disabled={bloquearIdentidadProducto}
                      value={form.nombre}
                      onBlur={() => handleBlur("nombre")}
                      onChange={(e) => handleChange("nombre", e.target.value)}
                      className={`${inputCls} ${
                        bloquearIdentidadProducto
                          ? "bg-gray-100 dark:bg-gray-800/70 text-gray-500 cursor-not-allowed border-gray-200"
                          : (touched.nombre || submitted) && errors.nombre
                          ? "border-red-500 bg-red-50/50 text-red-900 focus:ring-red-400"
                          : ""
                      }`}
                      placeholder={configCombo.esCombo ? "Ej. Combo Pareja Salvaje" : isDrink ? "Ej. Gaseosa Coca-Cola 400ml" : "Ej. Hamburguesa Doble Queso"}
                    />
                    {(touched.nombre || submitted) && errors.nombre && (
                      <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {errors.nombre}
                      </p>
                    )}
                  </div>

                  {/* Categoría y Estado en 2 columnas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>
                        Categoría <span className="text-red-500">*</span>
                      </label>
                      <select
                        disabled={bloquearIdentidadProducto}
                        value={form.categoria}
                        onChange={(e) => {
                          const selectedName = e.target.value;
                          const catObj = (categorias || []).find(c => c.nombre === selectedName);
                          const isComboCat = selectedName.toLowerCase().includes("combo");
                          const isDrinkCat = selectedName.toLowerCase().includes("bebida") ||
                            selectedName.toLowerCase().includes("gaseos") ||
                            selectedName.toLowerCase().includes("refresco") ||
                            selectedName.toLowerCase().includes("jugo") ||
                            selectedName.toLowerCase().includes("cerveza") ||
                            catObj?.id === 4 || catObj?.idCategoriaProducto === 4;

                          setForm({
                            ...form,
                            categoria: selectedName,
                            idCategoriaProducto: catObj?.id || catObj?.idCategoriaProducto || null
                          });
                          if (isComboCat) {
                            setConfigCombo(prev => ({ ...prev, esCombo: true }));
                            setModoVariantesManual(null);
                          } else if (isDrinkCat) {
                            setModoVariantesManual("bebida");
                            setConfigCombo(prev => ({ ...prev, esCombo: false }));
                          } else {
                            setModoVariantesManual("comida");
                            setConfigCombo(prev => ({ ...prev, esCombo: false }));
                          }
                        }}
                        className={`${inputCls} ${
                          bloquearIdentidadProducto ? "bg-gray-100 text-gray-500 cursor-not-allowed" : ""
                        }`}
                      >
                        {categorias.map((c) => (
                          <option key={c.id || c.idCategoriaProducto || c.nombre} value={c.nombre}>
                            {c.nombre}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelCls}>Estado de Venta</label>
                      <select
                        value={form.estado}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setForm({ ...form, estado: nextVal });
                          if (errors.estado && nextVal !== "Inactivo") {
                            setErrors((prev) => ({ ...prev, estado: null }));
                          }
                        }}
                        className={`${inputCls} ${
                          (touched.estado || submitted) && errors.estado ? "border-red-500 bg-red-50/50 text-red-900" : ""
                        }`}
                      >
                        <option value="Activo">🟢 Activo (Visible en Menú)</option>
                        <option value="Inactivo" disabled={bloquearInactivarBase}>
                          🔴 Inactivo (Pausado){bloquearInactivarBase ? " — Con stock/lotes activos" : ""}
                        </option>
                      </select>
                      {bloquearInactivarBase && (
                        <p className="flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300 mt-1 font-medium">
                          <Lock className="w-3 h-3 shrink-0" /> No puedes inactivar mientras tenga stock o lotes activos.
                        </p>
                      )}
                      {(touched.estado || submitted) && errors.estado && (
                        <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.estado}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Precio de Venta Base */}
                  <div>
                    <label className={labelCls}>
                      Precio de Venta Base ($ COP) <span className="text-red-500">*</span>
                    </label>
                    <NumberInput
                      required
                      min="0"
                      step={1000}
                      formatThousands={true}
                      value={form.precio}
                      onBlur={() => handleBlur("precio")}
                      onChange={(e) => handleMainPriceChange(e.target.value)}
                      className={`${inputCls} font-mono font-bold text-base ${
                        (touched.precio || submitted) && errors.precio
                          ? "border-red-500 bg-red-50/50 text-red-900 focus:ring-red-400"
                          : ""
                      }`}
                      placeholder="Ej. 18.000"
                    />
                    {(touched.precio || submitted) && errors.precio && (
                      <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {errors.precio}
                      </p>
                    )}

                    {/* Panel de Control de Inventario para Producto de Reventa (gestionado directamente en Producción) */}
                    {tipoElaboracion === "base" && !configCombo.esCombo && (
                      <div className="mb-3 p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 uppercase tracking-wide">
                              Control de Inventario · Producto de Reventa
                            </p>
                            <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                              Se reabastece directamente desde Gestión de Compras sin receta culinaria ni crearlo en Insumos.
                            </p>
                          </div>
                          {isEditing && producto?.stockVigente !== undefined && (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white dark:bg-gray-900 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              Stock vigente: {Number(producto.stockVigente || 0)} {normalizeUnit(reventaInventory.unidadMedida, "und")}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900 dark:text-emerald-200 mb-1">
                              Costo Compra Ref. ($)
                            </label>
                            <NumberInput
                              min="0"
                              step="100"
                              formatThousands={true}
                              value={reventaInventory.precioCompra}
                              onBlur={() => setTouched((prev) => ({ ...prev, precioCompra: true }))}
                              onChange={(e) => setReventaInventory((prev) => ({ ...prev, precioCompra: e.target.value }))}
                              className={`w-full text-xs px-3 py-2 rounded-xl border bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 font-semibold outline-none focus:ring-2 ${
                                (touched.precioCompra || submitted) && reventaFieldErrors.precioCompra
                                  ? "border-red-500 focus:ring-red-400"
                                  : "border-emerald-300 dark:border-emerald-700 focus:ring-emerald-400"
                              }`}
                              placeholder="Ej. 2.200"
                            />
                            {(touched.precioCompra || submitted) && reventaFieldErrors.precioCompra && (
                              <p className="text-[10px] text-red-600 dark:text-red-400 mt-1 font-medium">
                                {reventaFieldErrors.precioCompra}
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="flex items-center justify-between text-[11px] font-bold text-emerald-900 dark:text-emerald-200 mb-1">
                              <span>Unidad de Medida</span>
                              {bloquearUnidadBase && <Lock className="w-3 h-3 text-amber-600" />}
                            </label>
                            <select
                              disabled={bloquearUnidadBase}
                              value={normalizeUnit(reventaInventory.unidadMedida, "und")}
                              onChange={(e) => setReventaInventory((prev) => ({ ...prev, unidadMedida: e.target.value }))}
                              className={`w-full text-xs px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 font-semibold outline-none focus:ring-2 focus:ring-emerald-400 ${
                                bloquearUnidadBase
                                  ? "bg-gray-100 dark:bg-gray-800/70 text-gray-500 cursor-not-allowed"
                                  : "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 cursor-pointer"
                              }`}
                            >
                              {REVENTA_UNIT_OPTIONS.map((u) => (
                                <option key={u.value} value={u.value}>
                                  {u.label}
                                </option>
                              ))}
                            </select>
                            {bloquearUnidadBase && (
                              <p className="text-[10px] text-amber-700 dark:text-amber-300 mt-1 font-medium">
                                Bloqueada por stock, lotes, compras o ventas.
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900 dark:text-emerald-200 mb-1">
                              Stock Mín. Alerta
                            </label>
                            <NumberInput
                              min="0"
                              step="1"
                              disabled={!reventaInventory.controlarStock}
                              value={reventaInventory.stockMinimo}
                              onBlur={() => setTouched((prev) => ({ ...prev, stockMinimo: true }))}
                              onChange={(e) => setReventaInventory((prev) => ({ ...prev, stockMinimo: e.target.value }))}
                              className={`w-full text-xs px-3 py-2 rounded-xl border bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 font-semibold outline-none focus:ring-2 disabled:opacity-50 ${
                                (touched.stockMinimo || submitted) && reventaFieldErrors.stockMinimo
                                  ? "border-red-500 focus:ring-red-400"
                                  : "border-emerald-300 dark:border-emerald-700 focus:ring-emerald-400"
                              }`}
                              placeholder="5"
                            />
                            {(touched.stockMinimo || submitted) && reventaFieldErrors.stockMinimo && (
                              <p className="text-[10px] text-red-600 dark:text-red-400 mt-1 font-medium">
                                {reventaFieldErrors.stockMinimo}
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900 dark:text-emerald-200 mb-1">
                              Stock Máx. Capacidad
                            </label>
                            <NumberInput
                              min="1"
                              step="1"
                              disabled={!reventaInventory.controlarStock}
                              value={reventaInventory.stockMaximo}
                              onBlur={() => setTouched((prev) => ({ ...prev, stockMaximo: true }))}
                              onChange={(e) => setReventaInventory((prev) => ({ ...prev, stockMaximo: e.target.value }))}
                              className={`w-full text-xs px-3 py-2 rounded-xl border bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 font-semibold outline-none focus:ring-2 disabled:opacity-50 ${
                                (touched.stockMaximo || submitted) && reventaFieldErrors.stockMaximo
                                  ? "border-red-500 focus:ring-red-400"
                                  : "border-emerald-300 dark:border-emerald-700 focus:ring-emerald-400"
                              }`}
                              placeholder="100"
                            />
                            {(touched.stockMaximo || submitted) && reventaFieldErrors.stockMaximo && (
                              <p className="text-[10px] text-red-600 dark:text-red-400 mt-1 font-medium">
                                {reventaFieldErrors.stockMaximo}
                              </p>
                            )}
                          </div>
                        </div>

                        <label className="flex items-center gap-2 pt-1 cursor-pointer text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                          <input
                            type="checkbox"
                            checked={reventaInventory.controlarStock !== false}
                            onChange={(e) => setReventaInventory((prev) => ({ ...prev, controlarStock: e.target.checked }))}
                            className="h-4 w-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                          <span>Controlar stock numérico y alertas de reabastecimiento</span>
                        </label>
                      </div>
                    )}

                    {/* REQUERIMIENTO 5: Precio de venta sugerido cargado en la sección Datos & Tipo */}
                    {!configCombo.esCombo && (precioReferenciaSugerido > 0 || costoTotalInsumos > 0) && (
                      <div className="mt-2.5 p-3 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-800/60 rounded-xl flex items-center justify-between gap-2 animate-in fade-in duration-150">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/60 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
                            <Calculator className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-amber-900 dark:text-amber-200 truncate">
                              Recomendación de Precio ({origenPrecioRecomendado}):
                            </p>
                            <p className="text-[11px] text-amber-700 dark:text-amber-400">
                              {tipoElaboracion === "base" ? "Costo compra:" : "Costo insumos:"} <span className="font-semibold font-mono">${costoTotalInsumos.toLocaleString("es-CO")} COP</span> &bull; Sugerido editable: <span className="font-bold font-mono text-amber-900 dark:text-amber-100">${precioReferenciaSugerido.toLocaleString("es-CO")} COP</span>
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            lastAutoPrecioRef.current = precioReferenciaSugerido;
                            handleMainPriceChange(String(precioReferenciaSugerido), { fromSuggestion: true });
                            notify.success("Precio Aplicado", `Se cargó el precio sugerido de $${precioReferenciaSugerido.toLocaleString("es-CO")} COP.`);
                          }}
                          className="shrink-0 text-xs font-bold px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition cursor-pointer shadow-xs flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Usar Sugerido</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Descripción */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className={labelCls}>Descripción del Platillo (Opcional)</label>
                      <span className={`text-[10px] ${form.descripcion?.length > 500 ? "text-red-500 font-bold" : "text-gray-400"}`}>
                        {form.descripcion?.length || 0}/500
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={form.descripcion}
                      onBlur={() => handleBlur("descripcion")}
                      onChange={(e) => handleChange("descripcion", e.target.value)}
                      className={`${inputCls} resize-none ${
                        (touched.descripcion || submitted) && errors.descripcion
                          ? "border-red-500 bg-red-50/50 text-red-900 focus:ring-red-400"
                          : ""
                      }`}
                      placeholder="Describe los ingredientes principales, preparación o por qué a los clientes les encanta..."
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* PASO 2: FICHA TÉCNICA (O ARMADOR DE COMBO) - REQUERIMIENTO 1 & 2           */}
          {/* ========================================================================= */}
          {activeStep === 2 && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {configCombo.esCombo ? (
                /* CASO A: ARMADOR DE COMBO GASTRONÓMICO (Paso 2 para combos) */
                <div className="space-y-5">
                  <div className="p-4 bg-blue-50/70 dark:bg-blue-950/30 rounded-2xl border border-blue-200/80 dark:border-blue-900/50 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 mt-0.5">
                      <FoodIcon name="combo" size={20} />
                    </div>
                    <div className="space-y-0.5 text-xs">
                      <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm">
                        Armador de Combo Gastronómico
                      </h4>
                      <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
                        Selecciona los platillos existentes que componen este paquete. El cliente recibirá todo en una sola orden con precio promocional.
                      </p>
                    </div>
                  </div>

                  {/* 1. SELECCIÓN DE PRODUCTOS CON BUSCADOR INTUITIVO */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-extrabold text-gray-900 dark:text-gray-100 uppercase tracking-wider">
                        1. Platillos y Acompañamientos Incluidos:
                      </label>
                      <span className="text-[11px] font-black text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/60 px-2.5 py-0.5 rounded-full">
                        {totalUnidadesCombo} {totalUnidadesCombo === 1 ? "unidad" : "unidades"} en el combo
                      </span>
                    </div>

                    <div className="relative" ref={comboPickerRef}>
                      <div className="relative flex items-center">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                        <input
                          type="text"
                          value={busquedaComboProd}
                          onChange={(e) => {
                            setBusquedaComboProd(e.target.value);
                            setComboDropdownOpen(true);
                          }}
                          onFocus={() => setComboDropdownOpen(true)}
                          placeholder="Buscar producto para agregar al combo (ej. Hamburguesa, Perro, Papas)..."
                          className="w-full pl-10 pr-24 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition shadow-xs"
                        />
                        <div className="absolute right-2 flex items-center gap-1.5">
                          {busquedaComboProd && (
                            <button
                              type="button"
                              onClick={() => setBusquedaComboProd("")}
                              className="p-1 text-gray-400 hover:text-gray-600 text-xs rounded-full hover:bg-gray-100"
                              title="Limpiar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setComboDropdownOpen(prev => !prev)}
                            className="px-2.5 py-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 rounded-xl flex items-center gap-1 cursor-pointer transition"
                          >
                            <span>{comboDropdownOpen ? "Cerrar" : "Catálogo"}</span>
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${comboDropdownOpen ? "rotate-180" : ""}`} />
                          </button>
                        </div>
                      </div>

                      {/* Dropdown flotante */}
                      {comboDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full mt-2 z-40 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in duration-150">
                          {categoriasProductosCatalogo.length > 2 && (
                            <div className="p-2 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex items-center gap-1.5 overflow-x-auto text-xs no-scrollbar">
                              {categoriasProductosCatalogo.map(cat => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setFiltroCatCombo(cat)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize transition shrink-0 cursor-pointer ${
                                    filtroCatCombo === cat
                                      ? "bg-blue-600 text-white shadow-xs"
                                      : "bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 border border-gray-200"
                                  }`}
                                >
                                  {cat === "todas" ? "Todos los productos" : cat}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="max-h-56 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 p-1.5 space-y-1">
                            {productosComboFiltrados.length === 0 ? (
                              <div className="p-6 text-center text-gray-400 text-xs">
                                No se encontraron productos.
                              </div>
                            ) : (
                              productosComboFiltrados.map((prod) => {
                                const pId = prod.id || prod.idProducto;
                                const itemEnCombo = (configCombo.productosAsociados || []).find(
                                  (a) => String(a.idProducto || a.id) === String(pId)
                                );
                                return (
                                  <div
                                    key={pId}
                                    onClick={() => agregarProductoACombo(prod)}
                                    className={`flex items-center justify-between gap-3 p-2 rounded-xl cursor-pointer transition select-none ${
                                      itemEnCombo
                                        ? "bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200"
                                        : "hover:bg-gray-50 dark:hover:bg-gray-800"
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center shrink-0 overflow-hidden">
                                        {prod.imagen && (prod.imagen.startsWith("http") || prod.imagen.startsWith("/")) ? (
                                          <img src={prod.imagen} alt={prod.nombre} className="w-full h-full object-cover" />
                                        ) : (
                                          <FoodIcon name={prod.categoria || prod.nombre} size={16} />
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                                          {prod.nombre}
                                        </p>
                                        <span className="text-[10px] text-emerald-600 font-bold">
                                          ${Number(prod.precio || 0).toLocaleString("es-CO")} COP
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                      {itemEnCombo ? (
                                        <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-lg">
                                          {itemEnCombo.cantidad} en combo
                                        </span>
                                      ) : null}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          agregarProductoACombo(prod);
                                        }}
                                        className="p-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition cursor-pointer"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Lista de productos agregados al combo */}
                    {Array.isArray(configCombo.productosAsociados) && configCombo.productosAsociados.length > 0 ? (
                      <div className="space-y-2 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {configCombo.productosAsociados.map((item, idx) => {
                            const itemSubtotal = (Number(item.precio || 0) * (item.cantidad || 1));
                            return (
                              <div
                                key={idx}
                                className="flex items-center justify-between gap-2.5 p-2.5 bg-white dark:bg-gray-900 rounded-2xl border border-blue-200 dark:border-blue-900/60 text-xs shadow-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center shrink-0 overflow-hidden">
                                    {item.imagen && (item.imagen.startsWith("http") || item.imagen.startsWith("/")) ? (
                                      <img src={item.imagen} alt={item.nombre} className="w-full h-full object-cover" />
                                    ) : (
                                      <FoodIcon name={item.nombre} size={16} />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-bold text-gray-900 dark:text-gray-100 block truncate">
                                      {item.nombre}
                                    </span>
                                    <div className="flex items-center gap-1.5 text-[10px] text-gray-500">
                                      <span>${Number(item.precio || 0).toLocaleString("es-CO")} c/u</span>
                                      <span>=</span>
                                      <span className="font-bold text-blue-600 font-mono">
                                        ${itemSubtotal.toLocaleString("es-CO")}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-xl p-0.5 border border-gray-200 dark:border-gray-700">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = configCombo.productosAsociados.map((a, i) => i === idx ? { ...a, cantidad: Math.max(1, (a.cantidad || 1) - 1) } : a);
                                        setConfigCombo(prev => ({ ...prev, productosAsociados: next }));
                                      }}
                                      className="w-5 h-5 rounded-lg flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 font-bold cursor-pointer text-xs"
                                    >
                                      -
                                    </button>
                                    <span className="w-5 text-center font-bold text-xs text-gray-900 dark:text-gray-100">
                                      {item.cantidad || 1}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = configCombo.productosAsociados.map((a, i) => i === idx ? { ...a, cantidad: (a.cantidad || 1) + 1 } : a);
                                        setConfigCombo(prev => ({ ...prev, productosAsociados: next }));
                                      }}
                                      className="w-5 h-5 rounded-lg flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 font-bold cursor-pointer text-xs"
                                    >
                                      +
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = configCombo.productosAsociados.filter((_, i) => i !== idx);
                                      setConfigCombo(prev => ({ ...prev, productosAsociados: next }));
                                    }}
                                    className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg cursor-pointer"
                                    title="Quitar"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Comparación financiera y ahorro */}
                        <div className="p-3 bg-white dark:bg-gray-900 border border-blue-200 dark:border-blue-900/60 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shadow-xs">
                          <div>
                            <p className="font-bold text-gray-900 dark:text-gray-100">
                              Suma por separado: <span className="font-mono text-blue-700 dark:text-blue-300 font-black">${subtotalProductosCombo.toLocaleString("es-CO")} COP</span>
                            </p>
                            <p className="text-[11px] text-gray-500">
                              {Number(form.precio) > 0 && Number(form.precio) < subtotalProductosCombo ? (
                                <span className="text-emerald-600 font-bold">
                                  ✓ El cliente ahorra ${(subtotalProductosCombo - Number(form.precio)).toLocaleString("es-CO")} COP ({Math.round(((subtotalProductosCombo - Number(form.precio)) / subtotalProductosCombo) * 100)}% de descuento).
                                </span>
                              ) : (
                                "Precio fijado del combo: $" + Number(form.precio || 0).toLocaleString("es-CO") + " COP"
                              )}
                            </p>
                          </div>
                          {subtotalProductosCombo > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setForm(prev => ({ ...prev, precio: subtotalProductosCombo }));
                                notify.success("Precio Aplicado", `Se fijó $${subtotalProductosCombo.toLocaleString("es-CO")} COP como precio del combo.`);
                              }}
                              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 transition cursor-pointer"
                            >
                              Usar suma como precio
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-6 rounded-2xl border border-dashed border-blue-200 dark:border-blue-900/60 bg-blue-50/30 text-center">
                        <Utensils className="w-6 h-6 mx-auto text-blue-400 mb-1" />
                        <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                          Aún no has agregado productos al combo
                        </p>
                        <p className="text-[11px] text-gray-400">
                          Escribe en el buscador para añadir los platos que integran este combo especial.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* 2. BEBIDAS INCLUIDAS EN EL COMBO */}
                  <div className="pt-3 border-t border-blue-150 dark:border-blue-900/40 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <label className="block text-xs font-extrabold text-gray-900 dark:text-gray-100 uppercase tracking-wider">
                          2. Bebidas a elección del cliente:
                        </label>
                        <p className="text-[11px] text-gray-500">
                          {configCombo.cantidadBebidas === 0
                            ? "✓ Este combo no incluye bebidas."
                            : `✓ El cliente elegirá ${configCombo.cantidadBebidas} bebida(s) incluida(s) en el precio ($0 COP).`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {[0, 1, 2, 3].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setConfigCombo(prev => ({ ...prev, cantidadBebidas: num }))}
                            className={`px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                              (configCombo.cantidadBebidas ?? 1) === num
                                ? "bg-blue-600 text-white shadow-xs"
                                : "bg-white dark:bg-gray-800 text-gray-700 border border-gray-200 hover:bg-gray-50"
                            }`}
                          >
                            {num === 0 ? "0 (Sin bebida)" : num === 1 ? "1 Bebida" : `${num} Bebidas`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {Number(configCombo.cantidadBebidas) > 0 && todasBebidas.length > 0 && (
                      <div className="bg-white dark:bg-gray-900 p-3 rounded-2xl border border-blue-150 space-y-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-gray-700 dark:text-gray-300">
                            Bebidas permitidas ({todasBebidas.length} en catálogo):
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfigCombo(prev => ({ ...prev, bebidasPermitidas: [] }))}
                              className="font-bold text-blue-600 hover:underline cursor-pointer"
                            >
                              Permitir todas
                            </button>
                            <span className="text-gray-300">•</span>
                            <button
                              type="button"
                              onClick={() => {
                                const comunes = todasBebidas.filter(b => {
                                  const n = b.nombre.toLowerCase();
                                  return n.includes("coca") || n.includes("manzana") || n.includes("agua");
                                }).map(b => b.id || b.idProducto);
                                setConfigCombo(prev => ({ ...prev, bebidasPermitidas: comunes }));
                              }}
                              className="font-bold text-gray-500 hover:underline cursor-pointer"
                            >
                              Solo clásicas
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {todasBebidas.map((bebida) => {
                            const bId = bebida.id || bebida.idProducto;
                            const isAllowed = configCombo.bebidasPermitidas.length === 0 || configCombo.bebidasPermitidas.includes(bId);
                            return (
                              <button
                                key={bId}
                                type="button"
                                onClick={() => {
                                  const current = configCombo.bebidasPermitidas.length === 0
                                    ? todasBebidas.map(b => b.id || b.idProducto)
                                    : [...configCombo.bebidasPermitidas];
                                  let updated;
                                  if (current.includes(bId)) {
                                    updated = current.filter(id => id !== bId);
                                  } else {
                                    updated = [...current, bId];
                                  }
                                  setConfigCombo(prev => ({
                                    ...prev,
                                    bebidasPermitidas: updated.length === todasBebidas.length ? [] : updated
                                  }));
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border transition cursor-pointer select-none ${
                                  isAllowed
                                    ? "bg-blue-50 border-blue-400 text-blue-900 shadow-2xs"
                                    : "bg-gray-50 border-gray-200 text-gray-400 opacity-60"
                                }`}
                              >
                                <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px] font-black ${
                                  isAllowed ? "bg-blue-600 text-white" : "border border-gray-300"
                                }`}>
                                  {isAllowed && "✓"}
                                </span>
                                <span>{bebida.nombre}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : tipoElaboracion === "base" ? (
                /* CASO B: FICHA TÉCNICA DE PRODUCTO BASE (REQUERIMIENTO 2) */
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="p-4 bg-purple-50/70 dark:bg-purple-950/20 rounded-2xl border border-purple-200/80 dark:border-purple-900/40 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/60 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                      <PackageCheck className="w-5 h-5" />
                    </div>
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2">
                        <h4 className="font-extrabold text-gray-900 dark:text-gray-100 text-sm">
                          Ficha Técnica de Producto Base / Terminado
                        </h4>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-700 dark:bg-purple-900/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          Reventa / Sin Preparación en Cocina
                        </span>
                      </div>
                      <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
                        Este producto viene <strong>elaborado o envasado de fábrica por el proveedor</strong> (ej. gaseosas en botella o lata, agua envasada, salsas industriales compradas como BBQ, salsa roja o rosada en galón/pote, paquetes o snacks).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="p-3.5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-1.5 shadow-2xs">
                      <span className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                        Operación en Cocina
                      </span>
                      <p className="text-xs font-bold text-gray-900 dark:text-gray-100">
                        Sin receta culinaria
                      </p>
                      <p className="text-[11px] text-gray-500 leading-relaxed">
                        No consume ingredientes de receta ni requiere tiempo de preparación en cocina. Se despacha sellado.
                      </p>
                    </div>

                    <div className="p-3.5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-1.5 shadow-2xs">
                      <span className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                        Regla de Adiciones (Requerimiento 3)
                      </span>
                      <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                        Adiciones Desactivadas
                      </p>
                      <p className="text-[11px] text-gray-500 leading-relaxed">
                        Por ser un producto base cerrado o estándar, el sistema bloquea automáticamente la selección de adiciones.
                      </p>
                    </div>

                    <div className="p-3.5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-1.5 shadow-2xs">
                      <span className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                        Control de Inventario
                      </span>
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        Descuento 1 a 1 por Unidad
                      </p>
                      <p className="text-[11px] text-gray-500 leading-relaxed">
                        Cada venta descuenta directamente 1 unidad del producto o de la presentación comercial seleccionada.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-3">
                    <h5 className="text-xs font-black text-gray-800 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-purple-600" />
                      Especificaciones de Almacenamiento & Manipulación Comercial
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                          Condiciones de Conservación / Almacén:
                        </label>
                        <input
                          type="text"
                          value={fichaTecnica?.condicionesAlmacenamiento || "Almacenar en lugar fresco, seco y protegido de la luz solar directa."}
                          onChange={(e) => setFichaTecnica(prev => ({ ...prev, condicionesAlmacenamiento: e.target.value }))}
                          className={inputCls}
                          placeholder="Ej. Mantener refrigerado entre 2°C y 6°C"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                          Vida Útil / Rotación Comercial:
                        </label>
                        <input
                          type="text"
                          value={fichaTecnica?.vidaUtil || "Según fecha de vencimiento impresa por el fabricante"}
                          onChange={(e) => setFichaTecnica(prev => ({ ...prev, vidaUtil: e.target.value }))}
                          className={inputCls}
                          placeholder="Ej. 6 meses a partir de la fecha de envasado"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* CASO C: PRODUCTO PREPARADO (EDITOR COMPLETO DE FICHA TÉCNICA) */
                <div className="space-y-4">
                  <div className="p-4 bg-orange-50/70 dark:bg-orange-950/20 rounded-2xl border border-orange-200/80 dark:border-orange-900/40 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-900/60 text-orange-600 dark:text-orange-300 flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5 text-xs">
                      <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm">
                        {isDrink ? "Ficha Técnica de Bebida Especial / Preparada (Paso 2 de 4)" : "Ficha Técnica Oficial del Producto (Paso 2 de 4)"}
                      </h4>
                      <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
                        {isDrink
                          ? "Configura la receta (leche, fruta, jarabes, hielo), fases de elaboración y costos reales de este batido o bebida especial."
                          : "Configura los ingredientes / insumos necesarios con sus cantidades, las fases de preparación, tiempo, porciones y costos reales."}
                      </p>
                    </div>
                  </div>

                  <FichaTecnicaProducto
                    productId={producto?.id || producto?.idProducto}
                    productName={form.nombre}
                    initialData={fichaTecnica || producto?.fichaTecnica || null}
                    entityData={entityDataActual}
                    prevEntityData={prevEntityDataInicial}
                    onRestoreEntityData={handleRestoreEntityData}
                    onPrecioSugeridoChange={handlePrecioSugeridoChange}
                    onChange={handleFichaChange}
                    onSave={handleFichaSave}
                  />
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* PASO 3: PRESENTACIONES & VARIANTES (REQUERIMIENTO 1)                       */}
          {/* ========================================================================= */}
          {activeStep === 3 && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Si es Combo Especial: no lleva variantes ya que agrupa productos */}
              {configCombo.esCombo ? (
                <div className="p-8 text-center bg-blue-50/40 dark:bg-blue-950/20 rounded-2xl border border-blue-200/80 dark:border-blue-900/40 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 flex items-center justify-center mx-auto">
                    <FoodIcon name="combo" size={28} />
                  </div>
                  <div className="max-w-md mx-auto space-y-1">
                    <h4 className="font-extrabold text-sm text-gray-900 dark:text-gray-100">
                      Los Combos no requieren variantes manuales
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                      Un combo agrupa productos individuales del catálogo. La configuración se realiza directamente en el <strong>Paso 2 (Armador de Combo)</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                  >
                    <span>Ir al Armador de Combo</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (() => {
                const activeVariantIndex = variantes.findIndex((item) => item._key === expandedVariantKey);
                const resolvedIdx = activeVariantIndex >= 0 ? activeVariantIndex : 0;
                const activeVariant = variantes[resolvedIdx] || null;

                const handleSelectRailVariant = (targetKey) => {
                  selectAndResetVariantWorkspace(targetKey);
                };

                const renderRailItem = (v) => {
                  const isSelected = activeVariant?._key === v._key;
                  const varDetalles = Array.isArray(v.fichaTecnica?.detalles) ? v.fichaTecnica.detalles : [];
                  const hasCustomPrice = v.precio !== undefined && v.precio !== "" && Number(v.precio) > 0 && Number(v.precio) !== Number(form.precio || 0);
                  const displayPrice = Number(hasCustomPrice ? v.precio : (form.precio || 0));
                  const hasExpired = varDetalles.some((det) => {
                    const cat = todosInsumosCatalogo.find((c) => Number(c.idInsumo || c.id) === Number(det.idInsumo));
                    return cat ? checkInsumoInvalido(cat).vencido : false;
                  });
                  const factorItem = Number(v.factorTamano || 1);
                  const railExtras = summarizeVariantExtras(
                    varDetalles,
                    baseIngredients,
                    v.insumosModificados,
                    isDrink,
                    v.nombre
                  );
                  const railCat =
                    railExtras.variantCategory || classifyVariantCategory(v, baseIngredients, isDrink);

                  return (
                    <button
                      key={v._key}
                      type="button"
                      onClick={() => handleSelectRailVariant(v._key)}
                      className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 transition-all cursor-pointer relative ${
                        isSelected
                          ? "bg-white dark:bg-gray-800 shadow-xs ring-1 ring-gray-900/8 dark:ring-white/10"
                          : "hover:bg-white/75 dark:hover:bg-gray-800/50 text-gray-600 dark:text-gray-300"
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#d2414c]" />
                      )}

                      <div className={`w-9 h-9 rounded-lg shrink-0 flex items-center justify-center overflow-hidden border ${
                        v.previewUrl || v.imagen
                          ? "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                          : isSelected
                            ? "border-red-100 dark:border-red-900/40 bg-red-50/70 dark:bg-red-950/30 text-[#d2414c]"
                            : "border-gray-200/80 dark:border-gray-700 bg-white/80 dark:bg-gray-800 text-gray-400"
                      }`}>
                        {v.previewUrl || v.imagen ? (
                          <img src={v.previewUrl || v.imagen} alt={v.nombre || "Opción"} className="w-full h-full object-contain p-0.5" />
                        ) : (
                          <Layers className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className={`text-xs font-bold truncate ${
                            !isVariantActive(v)
                              ? "text-gray-400 line-through"
                              : isSelected
                                ? "text-gray-900 dark:text-gray-100"
                                : "text-gray-700 dark:text-gray-200"
                          }`}>
                            {v.nombre?.trim() || "Sin nombre"}
                          </p>
                          {isVariantFromEvent(v) && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-black bg-amber-100 text-amber-800 border border-amber-200 shrink-0"
                              title={v.eventoOrigen?.nombre ? `Evento: ${v.eventoOrigen.nombre}` : "Hecha por evento"}
                            >
                              <Sparkles className="w-2.5 h-2.5" /> Evento
                            </span>
                          )}
                          {!isVariantActive(v) && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200 shrink-0">
                              Off
                            </span>
                          )}
                          {hasExpired && (
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" title="Contiene insumos vencidos" />
                          )}
                        </div>
                        <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate tabular-nums mt-0.5">
                          <span className={hasCustomPrice ? "text-emerald-600 dark:text-emerald-400 font-semibold" : ""}>
                            ${displayPrice.toLocaleString("es-CO")}
                          </span>
                          <span> · {varDetalles.length} ins.</span>
                          {railCat && (
                            <span className="ml-1 px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 font-semibold text-[9.5px]">
                              {railCat.shortLabel}
                            </span>
                          )}
                          {railExtras.extrasCount > 0 && (
                            <span className="ml-1 px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                              {railExtras.extrasCount} cambio{railExtras.extrasCount > 1 ? "s" : ""}
                            </span>
                          )}
                          {factorItem > 1 && <span className="text-amber-600 dark:text-amber-400"> · ×{factorItem}</span>}
                        </p>
                      </div>

                      <ChevronRight className={`w-3.5 h-3.5 shrink-0 transition ${isSelected ? "text-gray-500 translate-x-0.5" : "text-gray-300 dark:text-gray-600"}`} />
                    </button>
                  );
                };

                return (
                  <div className="space-y-4">
                    {/* Guía estructural: Producto Base (Padre) vs Variante (Hijo) vs Adiciones (Add-ons) */}
                    <div className="px-3.5 py-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/50 border border-slate-200/80 dark:border-gray-700/70 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                      <div className="flex items-start gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 font-black text-[9.5px] shrink-0">
                          1. BASE
                        </span>
                        <span className="text-gray-600 dark:text-gray-300 leading-snug">
                          <strong>Producto Base (Padre):</strong> Receta principal definida en Paso 2.
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-200 font-black text-[9.5px] shrink-0">
                          2. VARIANTE
                        </span>
                        <span className="text-gray-600 dark:text-gray-300 leading-snug">
                          <strong>Variante (Hijo):</strong> Tamaño/Porción, Base/Proteína o Sabor/Salsa.
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-black text-[9.5px] shrink-0">
                          3. ADICIONES
                        </span>
                        <span className="text-gray-600 dark:text-gray-300 leading-snug">
                          <strong>Add-ons:</strong> Toppings opcionales configurados en Paso 4.
                        </span>
                      </div>
                    </div>

                    {/* Cabecera superior minimalista */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                          {isDrink ? "Tamaños y Sabores" : "Presentaciones"}
                        </h4>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 tabular-nums">
                          {variantes.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {!isDrink && (
                          <div className="relative" ref={quickTemplatesRef}>
                            <button
                              type="button"
                              onClick={() => setShowQuickTemplates((prev) => !prev)}
                              className="px-2.5 py-1.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                              <span>Plantillas</span>
                              <ChevronDown className="w-3 h-3 opacity-60" />
                            </button>

                            {showQuickTemplates && (
                              <div className="absolute right-0 top-full mt-1.5 w-60 p-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl z-40 space-y-0.5 animate-in fade-in duration-100">
                                {[
                                  "Doble Carne (300g)",
                                  "Familiar (2 a 3 Personas)",
                                  "En Pan Integral con Semillas",
                                  "Proteína Pechuga Grillé",
                                  "Sabor Salsa Miel Mostaza",
                                  "Sabor Salsa Buffalo Picante"
                                ].map((sug) => (
                                  <button
                                    key={sug}
                                    type="button"
                                    onClick={() => {
                                      handleAddVariante(sug);
                                      setShowQuickTemplates(false);
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-1.5 transition cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3 text-[#d2414c] shrink-0" />
                                    <span className="truncate">{sug}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {isDrink ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAddTamano()}
                              className="px-3 py-1.5 bg-white dark:bg-gray-800 hover:bg-amber-50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Tamaño</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddSabor()}
                              className="px-3 py-1.5 bg-[#d2414c] hover:bg-[#bf3742] text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>Sabor</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddVariante()}
                            className="px-3.5 py-1.5 bg-[#d2414c] hover:bg-[#bf3742] text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>Nueva variante</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Estado Vacío Ultra Limpio */}
                    {variantes.length === 0 ? (
                      <div className="py-10 px-6 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 bg-gray-50/40 dark:bg-gray-900/20 text-center space-y-4">
                        <div className="w-12 h-12 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 flex items-center justify-center mx-auto shadow-2xs">
                          <FoodIcon name={isDrink ? "drink" : "burger"} size={26} />
                        </div>
                        <div className="max-w-md mx-auto space-y-1">
                          <p className="text-sm font-bold text-gray-900 dark:text-gray-100">
                            Sin presentaciones configuradas
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            Se venderá en su versión estándar ({form.precio ? `$${Number(form.precio).toLocaleString("es-CO")}` : "precio base"}). Agrega opciones solo si este producto tiene tamaños, sabores o preparaciones distintas.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                          {(isDrink
                            ? [
                                { label: "Personal 400ml", action: () => handleAddTamano("Personal 400ml") },
                                { label: "1.5 Litros", action: () => handleAddTamano("1.5 Litros") },
                                { label: "Sin Azúcar / Zero", action: () => handleAddSabor("Sin Azúcar / Zero") },
                                { label: "Manzana", action: () => handleAddSabor("Manzana") }
                              ]
                            : [
                                "Doble Carne (300g)",
                                "Familiar (2 a 3 Personas)",
                                "En Pan Integral con Semillas",
                                "Proteína Pechuga Grillé",
                                "Sabor Salsa Miel Mostaza",
                                "Sabor Salsa Buffalo Picante"
                              ].map((sug) => ({
                                label: sug,
                                action: () => handleAddVariante(sug)
                              }))
                          ).map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={item.action}
                              className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-[#d2414c]/50 hover:text-[#d2414c] text-xs font-medium text-gray-600 dark:text-gray-300 transition shadow-2xs cursor-pointer"
                            >
                              + {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      /* Estudio Master-Detail: Lista limpia a la izquierda + Editor enfocado a la derecha */
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                        {/* Columna Izquierda: Lista de Presentaciones */}
                        <div className="lg:col-span-4 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 bg-gray-50/60 dark:bg-gray-900/30 p-2 space-y-2">
                          {isDrink ? (
                            <>
                              {sizeVariantes.length > 0 && (
                                <div className="space-y-1">
                                  <p className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                    Tamaños ({sizeVariantes.length})
                                  </p>
                                  {sizeVariantes.map(renderRailItem)}
                                </div>
                              )}
                              {flavorVariantes.length > 0 && (
                                <div className="space-y-1">
                                  <p className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                    Sabores ({flavorVariantes.length})
                                  </p>
                                  {flavorVariantes.map(renderRailItem)}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="space-y-1">
                              {variantes.map(renderRailItem)}
                            </div>
                          )}

                          {!isDrink && (
                            <button
                              type="button"
                              onClick={() => handleAddVariante()}
                              className="w-full py-2 px-3 rounded-xl border border-dashed border-gray-300/90 dark:border-gray-700 hover:border-[#d2414c]/60 hover:bg-white dark:hover:bg-gray-800 text-xs font-semibold text-gray-500 hover:text-[#d2414c] transition flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Agregar otra</span>
                            </button>
                          )}
                        </div>

                        {/* Columna Derecha: Estudio Enfocado de la Variante Activa */}
                        <div className="lg:col-span-8">
                          {activeVariant && renderVariantStudio(activeVariant, resolvedIdx)}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* ========================================================================= */}
          {/* PASO 4: ADICIONES PERMITIDAS (REQUERIMIENTO 1 & 3)                         */}
          {/* ========================================================================= */}
          {activeStep === 4 && (
            <div className="space-y-5 animate-in fade-in duration-150">
              {tipoElaboracion === "base" ? (
                /* REQUERIMIENTO 3: ADICIONES DESACTIVADAS PARA PRODUCTO BASE */
                <div className="p-8 text-center bg-gray-50 dark:bg-gray-800/40 rounded-3xl border border-dashed border-gray-300 dark:border-gray-700 space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-xs">
                    <Lock className="w-7 h-7" />
                  </div>
                  <div className="max-w-md mx-auto space-y-1.5">
                    <h4 className="font-extrabold text-base text-gray-900 dark:text-gray-100">
                      Adiciones Desactivadas para Producto Base
                    </h4>
                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                      Al haber clasificado este ítem como <strong>Producto Base / Terminado</strong> (gaseosas embotelladas, salsas industriales, snacks empacados), el producto se comercializa tal como viene del fabricante y no admite adiciones ni extras en el pedido.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-100/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-bold">
                    <span>✓ Configuración conforme a normas gastronómicas</span>
                  </div>
                </div>
              ) : (
                /* PRODUCTO PREPARADO: ADICIONES PERMITIDAS */
                /* CASO B: ADICIONES DISPONIBLES PARA PRODUCTO REGULAR */
                <div className="space-y-4">
                  
                  {/* Encabezado con Contador y Acciones */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-red-50/50 dark:bg-red-950/20 rounded-2xl border border-red-100 dark:border-red-900/40">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-red-100 dark:bg-red-900/50 text-[#d2414c] flex items-center justify-center font-bold text-xs">
                        {form.adiciones?.length || 0}
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold text-gray-900 dark:text-gray-100 uppercase tracking-wider">
                          Adiciones Permitidas al Comensal
                        </h4>
                        <p className="text-[11px] text-gray-500">
                          {form.adiciones?.length || 0} seleccionadas de {todasAdiciones.length} registradas en el restaurante.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      {todasAdiciones.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const allSelected = todasAdiciones.every(ad =>
                              form.adiciones.some(a => (a.idAdicion || a.id || a) === (ad.idAdicion || ad.id))
                            );
                            if (allSelected) {
                              setForm({ ...form, adiciones: [] });
                            } else {
                              setForm({
                                ...form,
                                adiciones: todasAdiciones.map(a => ({
                                  idAdicion: a.idAdicion || a.id,
                                  nombre: a.nombre,
                                  precio: Number(a.precio || 0),
                                  imagen: a.imagen || ''
                                }))
                              });
                            }
                          }}
                          className="px-3 py-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-bold text-[#d2414c] rounded-xl hover:bg-gray-50 transition shadow-2xs cursor-pointer"
                        >
                          {todasAdiciones.every(ad => form.adiciones.some(a => (a.idAdicion || a.id || a) === (ad.idAdicion || ad.id)))
                            ? "Desmarcar todas"
                            : "Seleccionar todas"}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Buscador de adiciones para no tener que hacer scroll infinito */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={busquedaAdicion}
                      onChange={(e) => setBusquedaAdicion(e.target.value)}
                      placeholder="Filtrar adiciones por nombre (ej. Queso, Tocineta, Salsas, Papas)..."
                      className="w-full pl-9 pr-8 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d2414c]/40 transition"
                    />
                    {busquedaAdicion && (
                      <button
                        type="button"
                        onClick={() => setBusquedaAdicion("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Grid de Adiciones Compacto y Elegante */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                    {adicionesFiltradas.length === 0 ? (
                      <div className="col-span-full py-8 text-center text-gray-400 text-xs">
                        No se encontraron adiciones con ese término.
                      </div>
                    ) : (
                      adicionesFiltradas.map((adicion) => {
                        const adId = adicion.idAdicion || adicion.id;
                        const isSelected = form.adiciones.some((a) => (a.idAdicion || a.id || a) === adId);
                        return (
                          <label
                            key={adId}
                            className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition select-none ${
                              isSelected 
                                ? "border-[#d2414c] bg-red-50/70 dark:bg-red-950/30 shadow-2xs" 
                                : "border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/60"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleAdicion(adicion)}
                              className="rounded text-[#d2414c] focus:ring-[#d2414c] cursor-pointer"
                            />
                            <span className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-sm shrink-0 border border-gray-200/60 overflow-hidden">
                              {adicion.imagen && (adicion.imagen.startsWith("http") || adicion.imagen.startsWith("/")) ? (
                                <img src={adicion.imagen} alt={adicion.nombre} className="w-full h-full object-cover" />
                              ) : (
                                <FoodIcon name={adicion.nombre} size={16} />
                              )}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                                {adicion.nombre}
                              </p>
                              <p className="text-[11px] text-[#d2414c] font-semibold font-mono">
                                +${Number(adicion.precio).toLocaleString('es-CO')}
                              </p>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>

                </div>
              )}
            </div>
          )}

          </div>

          {/* Footer de Navegación y Guardado (siempre fijo al fondo del modal) */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-gray-100 dark:border-gray-800 shrink-0 bg-white dark:bg-gray-900">
            
            {/* Resumen rápido en vivo */}
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <span className="font-extrabold text-gray-900 dark:text-gray-100 truncate max-w-[140px]">
                {form.nombre || "Sin nombre"}
              </span>
              <span>•</span>
              <span className="font-mono font-black text-[#d2414c]">
                {Number(form.precio) > 0 ? `$${Number(form.precio).toLocaleString("es-CO")}` : "$0"}
              </span>
              <span>•</span>
              <span className="font-semibold text-gray-600 dark:text-gray-300">
                {configCombo.esCombo
                  ? `Combo (${configCombo.productosAsociados?.length || 0} platos)`
                  : tipoElaboracion === "base"
                  ? `Base (${variantes.length} opciones • Sin adic.)`
                  : `${variantes.length} var. • ${form.adiciones?.length || 0} adic. • ${fichaTecnica?.detalles?.length || fichaTecnica?.insumos?.length || 0} insumos`}
              </span>
            </div>

            {/* Controles de Acción */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handleCancelOrClose}
                className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition cursor-pointer"
              >
                Cancelar
              </button>

              {activeStep > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (isCommercialDrink && activeStep === 3) {
                      setActiveStep(1);
                    } else {
                      setActiveStep(prev => prev - 1);
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 rounded-xl transition cursor-pointer shadow-2xs flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
              )}

              {/* Botón Siguiente */}
              {((configCombo.esCombo && activeStep < 2) || (isCommercialDrink && activeStep === 1) || (!configCombo.esCombo && !isCommercialDrink && activeStep < 4)) && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeStep === 1) {
                      setTouched((prev) => ({ ...prev, nombre: true, ...(tipoElaboracion === "base" || configCombo.esCombo ? { precio: true } : {}) }));
                      const nameErr = validateField("nombre", form.nombre);
                      // Para producto preparado nuevo, permitir ir al Paso 2 (Ficha Técnica) aunque el precio aún no se haya digitado,
                      // de modo que los insumos calculen y precarguen automáticamente el precio sugerido editable.
                      const exigirPrecioPaso1 = configCombo.esCombo || tipoElaboracion === "base" || isEditing;
                      const priceErr = exigirPrecioPaso1 ? validateField("precio", form.precio) : "";
                      if (nameErr || priceErr) {
                        setErrors((prev) => ({ ...prev, nombre: nameErr, ...(exigirPrecioPaso1 ? { precio: priceErr } : {}) }));
                        notify.warning(
                          "Datos Incompletos",
                          exigirPrecioPaso1
                            ? "Por favor ingresa el nombre y precio del producto."
                            : "Por favor ingresa el nombre del producto antes de continuar."
                        );
                        return;
                      }
                      if (configCombo.esCombo) {
                        setActiveStep(2);
                        return;
                      }
                      if (isCommercialDrink) {
                        setActiveStep(3); // Salta directo al paso de sabores/presentaciones
                        return;
                      }
                      setActiveStep(2);
                      return;
                    }
                    if (activeStep === 2) {
                      if (configCombo.esCombo) return;
                      setActiveStep(3);
                      return;
                    }
                    if (activeStep === 3) {
                      if (isCommercialDrink) return;
                      setActiveStep(4);
                      return;
                    }
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#d2414c] hover:bg-[#bf3742] rounded-xl transition cursor-pointer shadow-xs flex items-center gap-1"
                >
                  <span>
                    {activeStep === 1
                      ? (configCombo.esCombo ? "Ir a Armador de Combo" : isCommercialDrink ? "Ir a Sabores & Tamaños (Opcional)" : "Ir a Ficha Técnica")
                      : activeStep === 2
                      ? "Ir a Variantes"
                      : "Ir a Adiciones"}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Botón Guardar / Crear: Destacado en el paso final */}
              <button
                type="submit"
                disabled={uploading}
                className={`px-5 py-2 text-xs font-bold text-white rounded-xl transition cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-50 ${
                  (configCombo.esCombo && activeStep === 2) || (isCommercialDrink) || (!configCombo.esCombo && activeStep === 4)
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : isStep1Valid
                    ? "bg-gray-900 hover:bg-black dark:bg-gray-100 dark:text-gray-900"
                    : "bg-gray-400 cursor-not-allowed"
                }`}
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 stroke-[3]" />
                )}
                <span>{isCloning ? "Crear Copia del Producto" : isEditing ? "Guardar Cambios" : "Crear Producto"}</span>
              </button>
            </div>
          </div>
        </form>

        {/* ========================================================================= */}
        {/* REQUERIMIENTO 7: MODAL DE CONFIRMACIÓN ANTES DE GUARDAR NUEVA VERSIÓN       */}
        {/* ========================================================================= */}
        {showConfirmVersionModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl max-w-lg w-full border border-gray-100 dark:border-gray-800 p-6 space-y-5 animate-in zoom-in-95 duration-150">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-xs">
                  <AlertCircle className="w-6 h-6 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900 dark:text-gray-100">
                    ¿Confirmas guardar esta nueva versión?
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Revisión de datos para evitar generar versiones erróneas
                  </p>
                </div>
              </div>

              <div className="p-3.5 bg-amber-50/80 dark:bg-amber-950/30 rounded-2xl border border-amber-200/80 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-1.5">
                <p className="font-bold">
                  ⚠️ Al guardar los cambios, el sistema archivará la versión actual y generará una nueva versión histórica del producto.
                </p>
                <p className="text-amber-800 dark:text-amber-300">
                  Por favor verifica que el precio, descripción, variantes e insumos sean definitivos antes de confirmar. Si necesitas corregir algún dato, presiona <strong>"Revisar Información"</strong>.
                </p>
              </div>

              {/* Resumen de Datos Clave */}
              <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-4 border border-gray-200/80 dark:border-gray-700 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-gray-200/60 dark:border-gray-700/60">
                  <span className="text-gray-500">Producto:</span>
                  <span className="font-bold text-gray-900 dark:text-gray-100 truncate max-w-[200px]">{form.nombre}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-200/60 dark:border-gray-700/60">
                  <span className="text-gray-500">Precio de Venta:</span>
                  <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                    ${Number(form.precio || 0).toLocaleString("es-CO")} COP
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-200/60 dark:border-gray-700/60">
                  <span className="text-gray-500">Modalidad:</span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    {configCombo.esCombo ? "Combo Especial" : tipoElaboracion === "base" ? "Producto Base (Terminado)" : "Producto Preparado"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-200/60 dark:border-gray-700/60">
                  <span className="text-gray-500">Versión:</span>
                  <span className="font-bold text-purple-600 dark:text-purple-400">
                    v{versionActualNum.toFixed(1)} ➔ v{(versionActualNum + 0.1).toFixed(1)}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-gray-500">Variantes / Adiciones:</span>
                  <span className="text-gray-700 dark:text-gray-300">
                    {variantes.length} variantes • {tipoElaboracion === "base" ? "0 adiciones (Base)" : `${form.adiciones?.length || 0} adiciones`}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmVersionModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
                >
                  Revisar Información (Cancelar)
                </button>
                <button
                  type="button"
                  onClick={executeActualSave}
                  disabled={uploading}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition cursor-pointer shadow-sm flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Confirmar y Guardar Versión</span>
                </button>
              </div>
            </div>
          </div>
        )}

    </ModalOrPageView>
  );
}

export default ProductoModal;

import { useState, useEffect, useRef } from "react";
import {
  X,
  Package,
  FlaskConical,
  Sparkles,
  UploadCloud,
  Loader2,
  Check,
  CheckCircle2,
  Info,
  Percent,
  AlertCircle
} from "lucide-react";
import { NumberInput } from "@/shared/components/ui/NumberInput";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import { FichaTecnicaInsumo } from "@/features/fichas-tecnicas/componentes/FichaTecnicaInsumo";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { FoodIcon, AVAILABLE_FOOD_SLUGS } from "@/shared/components/ui/FoodIcon";
import { uploadImageToCloudinary } from "@/shared/servicios/cloudinaryService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { validateTexto, validateNumeroPositivo, validateMoneda, validateRequerido } from "@/shared/utils/validationUtils";
import { convertirUnidadYCantidad } from "@/features/fichas-tecnicas/utils/costoUtils";

const baseInputCls = "w-full px-3.5 py-2 border rounded-xl transition-all duration-150 text-base placeholder:text-gray-400 outline-none";
const inputCls = "w-full px-3.5 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 rounded-xl focus:ring-2 focus:ring-[#d2414c] focus:border-transparent transition-colors text-base placeholder:text-gray-400";
const labelCls = "block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1";

// Paleta rápida de iconos gastronómicos comunes para adiciones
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

// Detección automática de salsas y aderezos para requerir/sugerir rol de adición
export const isSalsaItem = (nombre = "", categoria = "") => {
  const n = String(nombre || "").toLowerCase().trim();
  const c = String(categoria || "").toLowerCase().trim();
  const salsaKeywords = [
    "salsa",
    "mayonesa",
    "mostaza",
    "aderezo",
    "tartara",
    "tártara",
    "bbq",
    "barbacoa",
    "guacamole",
    "suero",
    "chimichurri",
    "vinagreta",
    "ketchup",
    "catsup"
  ];
  return salsaKeywords.some((k) => n.includes(k)) || c.includes("salsa") || c.includes("aderezo");
};

export function InsumoModal({
  isOpen,
  onClose,
  onSave,
  onFichaSaved = null,
  insumo = null,
  categorias = [],
  proveedores = [],
  insumosDisponibles = [],
  asPageView = false
}) {
  const notify = useNotifications();
  const isEditing = !!insumo;

  // Switch de tipo: "Base" (Normal) | "Preparado"
  const [tipo, setTipo] = useState("Base");
  const [costoManualPreparado, setCostoManualPreparado] = useState(false);
  const [costoAutoPreparado, setCostoAutoPreparado] = useState(0);
  const prevAutoCostRef = useRef(null);
  const [paquetePreset, setPaquetePreset] = useState("1x5");

  // Borradores para persistencia de datos al alternar (#61)
  const draftBaseRef = useRef(null);
  const draftPreparadoRef = useRef(null);
  const fichaSavedDirectlyRef = useRef(false);
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const categoriasRef = useRef(categorias);
  categoriasRef.current = categorias;

  // Estado del formulario
  const [form, setForm] = useState({
    nombre: "",
    idCategoriaInsumo: "",
    categoria: "",
    unidadMedida: "",
    tamanioPaquete: "1x5",
    precioUnitario: 0,
    precioVenta: 0,
    esProducto: false,
    stock: 0,
    stockMinimo: 5,
    stockMaximo: 100,
    controlarStock: true,
    descripcion: "",
    estado: "Activo",
    // Adición integrada
    esAdicion: false,
    precioAdicion: 0,
    porcionMinimaCantidad: 1,
    porcionMinimaUnidad: "gr",
    imagen: "",
    incluyeIva: false,
    porcentajeIva: "19"
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  // Estado para Ficha Técnica (Insumo Preparado)
  const [initialFichaTecnica, setInitialFichaTecnica] = useState(null);
  const [fichaTecnica, setFichaTecnica] = useState(null);

  // Subida de imagen
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const handleClose = () => {
    if (fichaSavedDirectlyRef.current) {
      fichaSavedDirectlyRef.current = false;
      onFichaSaved?.();
    }
    onClose();
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        if (fichaSavedDirectlyRef.current) {
          fichaSavedDirectlyRef.current = false;
          onFichaSaved?.();
        }
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, onFichaSaved]);

  // Reset anti-double-submit lock when modal closes
  useEffect(() => {
    if (!isOpen) {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const currentCategorias = categoriasRef.current || [];
    fichaSavedDirectlyRef.current = false;
    setErrors({});
    setTouched({});

    if (insumo) {
      const isPrep = insumo.tipo === "Preparado" || !!insumo.insumosReceta || (!insumo.idCategoriaInsumo && !insumo.idProveedor && (insumo.costo !== undefined || insumo.rendimiento !== undefined));
      setTipo(isPrep ? "Preparado" : "Base");

      const catNom = insumo.categoria || insumo.categoriaNombre || (currentCategorias[0]?.nombre || "");
      const esSalsa = isSalsaItem(insumo.nombre, catNom);
      const esAdicionVal = !!(insumo.esAdicion === 1 || insumo.esAdicion === true || insumo.esAdicion === "1") || esSalsa;
      const precioAdicionVal = Number(insumo.precioAdicion || 0) > 0 ? Number(insumo.precioAdicion) : (esSalsa ? 1500 : 0);
      const imagenVal = insumo.imagen || (esSalsa ? "sauce" : "");

      const savedPaquete = insumo.tamanioPaquete || "1x5";
      const isPresetPaquete = ["1x5", "1x8", "1x12"].includes(savedPaquete);
      setPaquetePreset(isPresetPaquete ? savedPaquete : "manual");
      setCostoManualPreparado(false);
      setCostoAutoPreparado(0);
      prevAutoCostRef.current = null;

      setForm({
        nombre: insumo.nombre || "",
        idCategoriaInsumo: insumo.idCategoriaInsumo || (currentCategorias[0]?.id || ""),
        categoria: catNom,
        unidadMedida: insumo.unidadMedida || (isPrep ? "und — unidad" : "Kg"),
        tamanioPaquete: savedPaquete,
        precioUnitario: insumo.precioUnitario || insumo.costo || insumo.precio || 0,
        precioVenta: Number(insumo.precioVenta ?? insumo.precio_venta ?? 0),
        esProducto: Boolean(insumo.esProducto === 1 || insumo.esProducto === true || insumo.esProducto === "1" || insumo.es_producto === 1 || insumo.es_producto === true),
        idProveedor: insumo.idProveedor || "",
        proveedor: insumo.proveedor || insumo.proveedorNombre || "",
        stock: Math.max(0, Number(insumo.stock || 0)),
        stockMinimo: Math.max(0, Number(insumo.stockMinimo !== undefined && insumo.stockMinimo !== null ? insumo.stockMinimo : (isPrep ? 0 : 5))),
        stockMaximo: Math.max(0, Number(insumo.stockMaximo !== undefined && insumo.stockMaximo !== null ? insumo.stockMaximo : (isPrep ? 0 : 100))),
        controlarStock: insumo.controlarStock !== false,
        descripcion: insumo.descripcion || "",
        estado: insumo.estado === 1 || insumo.estado === "Activo" || insumo.estado === "1" ? "Activo" : "Inactivo",
        esAdicion: esAdicionVal,
        precioAdicion: precioAdicionVal,
        porcionMinimaCantidad: insumo.porcionMinimaCantidad !== undefined && insumo.porcionMinimaCantidad !== null ? Number(insumo.porcionMinimaCantidad) : 1,
        porcionMinimaUnidad: insumo.porcionMinimaUnidad || (isPrep ? "und" : "gr"),
        imagen: imagenVal,
        incluyeIva: isPrep ? false : !!(insumo.incluyeIva === 1 || insumo.incluyeIva === true || insumo.incluyeIva === "1"),
        porcentajeIva: (insumo.porcentajeIva !== undefined && insumo.porcentajeIva !== null)
          ? String(insumo.porcentajeIva)
          : (insumo.incluyeIva ? "19" : "19")
      });

      if (isPrep) {
        const prepId = insumo.id || insumo.idInsumo;
        const fallbackDetalles = Array.isArray(insumo.ingredientes)
          ? insumo.ingredientes.map((ing) => ({
            idInsumo: ing.idInsumo || ing.id,
            nombreInsumo: ing.nombreInsumo || ing.nombre || ing.insumoNombre || `Insumo #${ing.idInsumo || ing.id}`,
            cantidad: Number(ing.cantidad || 1),
            unidadMedida: ing.unidadMedida || "und",
            precioUnitario: Number(ing.precioUnitario || 0),
            insumo: ing.insumo || null
          }))
          : [];

        const existingFt = insumo.fichaTecnica;
        const hasExistingFtData = Boolean(
          existingFt &&
          (existingFt.idFichaTecnica ||
            existingFt.id ||
            (existingFt.procedimiento && String(existingFt.procedimiento).trim()) ||
            (Array.isArray(existingFt.detalles) && existingFt.detalles.length > 0))
        );

        if (hasExistingFtData) {
          const hydratedFt =
            (!existingFt.detalles || existingFt.detalles.length === 0) && fallbackDetalles.length > 0
              ? { ...existingFt, detalles: fallbackDetalles }
              : existingFt;
          setInitialFichaTecnica(hydratedFt);
          setFichaTecnica(hydratedFt);
        } else if (prepId) {
          setInitialFichaTecnica(fallbackDetalles.length > 0 ? { detalles: fallbackDetalles } : null);
          setFichaTecnica(fallbackDetalles.length > 0 ? { detalles: fallbackDetalles } : null);
          fichasTecnicasService.getFichaByInsumoPreparado(prepId)
            .then((f) => {
              if (cancelled) return;
              const hasFetchedData = Boolean(
                f &&
                (f.idFichaTecnica ||
                  f.id ||
                  (f.procedimiento && String(f.procedimiento).trim()) ||
                  (Array.isArray(f.detalles) && f.detalles.length > 0))
              );
              if (hasFetchedData) {
                const hydrated =
                  (!f.detalles || f.detalles.length === 0) && fallbackDetalles.length > 0
                    ? { ...f, detalles: fallbackDetalles }
                    : f;
                setInitialFichaTecnica(hydrated);
                setFichaTecnica(hydrated);
              }
            })
            .catch(console.error);
        } else {
          setInitialFichaTecnica(fallbackDetalles.length > 0 ? { detalles: fallbackDetalles } : null);
          setFichaTecnica(fallbackDetalles.length > 0 ? { detalles: fallbackDetalles } : null);
        }
      } else {
        setInitialFichaTecnica(null);
        setFichaTecnica(null);
      }
    } else {
      setTipo("Base");
      const esSalsaDefault = false;
      setPaquetePreset("1x5");
      setCostoManualPreparado(false);
      setCostoAutoPreparado(0);
      prevAutoCostRef.current = null;
      setForm({
        nombre: "",
        idCategoriaInsumo: "",
        categoria: "",
        unidadMedida: "",
        tamanioPaquete: "1x5",
        precioUnitario: 0,
        precioVenta: 0,
        esProducto: false,
        stock: 0,
        stockMinimo: 5,
        stockMaximo: 100,
        controlarStock: true,
        descripcion: "",
        estado: "Activo",
        esAdicion: esSalsaDefault,
        precioAdicion: esSalsaDefault ? 1500 : 0,
        porcionMinimaCantidad: 1,
        porcionMinimaUnidad: "gr",
        imagen: esSalsaDefault ? "sauce" : "bacon",
        incluyeIva: false,
        porcentajeIva: "19"
      });
      setInitialFichaTecnica(null);
      setFichaTecnica(null);
    }

    return () => {
      cancelled = true;
    };
  }, [insumo, isOpen]);

  if (!isOpen) return null;

  const handleTipoChange = (nuevoTipo) => {
    if (nuevoTipo === tipo) return;

    // Guardar borrador del formulario actual (#61)
    if (tipo === "Base") {
      draftBaseRef.current = { ...form };
    } else {
      draftPreparadoRef.current = { ...form, fichaTecnica };
    }

    setTipo(nuevoTipo);

    // Conservar datos comunes ya digitados (#61)
    const commonFields = {
      nombre: form.nombre,
      descripcion: form.descripcion,
      precioUnitario: form.precioUnitario,
      precioVenta: form.precioVenta,
      esProducto: form.esProducto,
      stock: form.stock,
      stockMinimo: form.stockMinimo,
      stockMaximo: form.stockMaximo,
      controlarStock: form.controlarStock,
      estado: form.estado,
      esAdicion: form.esAdicion,
      precioAdicion: form.precioAdicion,
      porcionMinimaCantidad: form.porcionMinimaCantidad,
      porcionMinimaUnidad: form.porcionMinimaUnidad,
      imagen: form.imagen,
      incluyeIva: nuevoTipo === "Preparado" ? false : form.incluyeIva,
      porcentajeIva: form.porcentajeIva
    };

    // Restaurar borrador del formulario destino si existe (#61)
    if (nuevoTipo === "Base" && draftBaseRef.current) {
      setForm({ ...draftBaseRef.current, ...commonFields });
    } else if (nuevoTipo === "Preparado" && draftPreparadoRef.current) {
      const { fichaTecnica: ftDraft, ...formDraft } = draftPreparadoRef.current;
      setForm({ ...formDraft, ...commonFields });
      if (ftDraft) setFichaTecnica(ftDraft);
    } else {
      // Ajustar unidad de medida por defecto según el tipo al alternar
      setForm(prev => ({
        ...prev,
        ...commonFields,
        unidadMedida: nuevoTipo === "Preparado" ? "und — unidad" : ""
      }));
    }
  };

  const getUnitShort = (u) => {
    if (!u) return "und";
    const s = String(u).toLowerCase();
    if (s.includes("kg") || s.includes("kilo")) return "Kg";
    if (s.includes("gr") || s.includes("gram")) return "Gr";
    if (s === "lb" || s.includes("libra") || s.includes("(lb)")) return "Lb";
    if (s.includes("lt") || s.includes("litr")) return "Lt";
    if (s.includes("ml") || s.includes("mili") || s.includes("cc")) return "Ml";
    if (s.includes("paq")) return "Paq";
    if (s.includes("porc")) return "Porción";
    return "Ud";
  };

  const validateField = (field, val, currentForm = form) => {
    let err = "";
    if (field === "nombre") {
      const res = validateTexto(val, "nombre del insumo", { min: 2, max: 100 });
      if (!res.isValid) err = res.error;
    } else if (field === "idCategoriaInsumo" && tipo === "Base") {
      const res = validateRequerido(val, "categoría");
      if (!res.isValid) err = res.error;
    } else if (field === "unidadMedida") {
      const res = validateRequerido(val, "unidad de medida");
      if (!res.isValid) err = res.error;
    } else if (field === "precioUnitario") {
      const res = validateMoneda(val, "precio de compra", { allowZero: true });
      if (!res.isValid) err = res.error;
    } else if (field === "precioVenta" && tipo === "Base") {
      const res = validateMoneda(val, "precio de venta", { allowZero: !currentForm.esProducto });
      if (!res.isValid) {
        err = currentForm.esProducto && (val === "" || Number(val) <= 0)
          ? 'Al marcar "También es producto", el precio de venta debe ser mayor a $0.'
          : res.error;
      }
    } else if (field === "stock" && tipo === "Base" && currentForm.controlarStock !== false) {
      const res = validateNumeroPositivo(val, "stock actual", { min: 0, allowZero: true });
      if (!res.isValid) {
        err = res.error;
      } else if (!isEditing && currentForm.stockMaximo !== "" && Number(currentForm.stockMaximo) > 0 && Number(val) > Number(currentForm.stockMaximo)) {
        err = "El stock inicial no puede superar el stock máximo / capacidad.";
      }
    } else if (field === "stockMinimo" && tipo === "Base" && currentForm.controlarStock !== false) {
      const res = validateNumeroPositivo(val, "stock mínimo", { min: 0, allowZero: true });
      if (!res.isValid) {
        err = res.error;
      } else if (currentForm.stockMaximo !== "" && Number(currentForm.stockMaximo) > 0 && Number(val) >= Number(currentForm.stockMaximo)) {
        err = "El stock mínimo debe ser estrictamente menor al stock máximo.";
      }
    } else if (field === "stockMaximo" && tipo === "Base" && currentForm.controlarStock !== false) {
      const res = validateNumeroPositivo(val, "stock máximo", { min: 0.01, allowZero: false });
      const stockActivoActual = isEditing
        ? Number(insumo?.stock ?? currentForm.stock ?? 0)
        : Number(currentForm.stock || 0);
      if (!res.isValid) {
        err = val !== "" && Number(val) <= 0
          ? "El stock máximo / capacidad debe ser mayor a 0."
          : res.error;
      } else if (currentForm.stockMinimo !== "" && Number(val) <= Number(currentForm.stockMinimo)) {
        err = "El stock máximo debe ser estrictamente mayor al stock mínimo.";
      } else if (isEditing && stockActivoActual > 0 && Number(val) + 1e-9 < stockActivoActual) {
        err = `El stock máximo no puede ser inferior al stock activo actual (${stockActivoActual} ${getUnitShort(currentForm.unidadMedida)}). Puedes mantenerlo o ingresar un tope superior.`;
      } else if (!isEditing && currentForm.stock !== "" && Number(val) < Number(currentForm.stock)) {
        err = "El stock máximo no puede ser inferior al stock inicial.";
      }
    } else if (field === "precioAdicion" && (currentForm.esAdicion || isSalsaItem(currentForm.nombre, currentForm.categoria))) {
      const esSalsa = isSalsaItem(currentForm.nombre, currentForm.categoria);
      if (!esSalsa) {
        const res = validateMoneda(val, "precio de adición", { allowZero: false });
        if (!res.isValid) err = res.error;
      }
    }
    return err;
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, form[field], form);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  const handleNumberInput = (field, val) => {
    let sanitized = val;
    if (val === "") {
      sanitized = "";
    } else {
      if (String(val).includes("-")) {
        sanitized = String(val).replace(/-/g, "");
      }
      if (sanitized.length > 1 && sanitized.startsWith("0") && !sanitized.startsWith("0.")) {
        sanitized = sanitized.replace(/^0+/, "");
      }
    }

    const updated = { ...form, [field]: sanitized };
    setForm(updated);
    setFichaTecnica((prev) =>
      prev?._isRestoredVersionCommit ? { ...prev, _isRestoredVersionCommit: false } : prev
    );
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, sanitized, updated);
    const nextErrors = { ...errors, [field]: err };

    // Validación cruzada coherente de stock, stock mínimo y stock máximo en tiempo real
    if (field === "stockMinimo") {
      if (touched.stockMaximo || updated.stockMaximo !== "") {
        nextErrors.stockMaximo = validateField("stockMaximo", updated.stockMaximo, updated);
      }
    } else if (field === "stockMaximo") {
      if (touched.stockMinimo || updated.stockMinimo !== "") {
        nextErrors.stockMinimo = validateField("stockMinimo", updated.stockMinimo, updated);
      }
      if (!isEditing && (touched.stock || updated.stock !== "")) {
        nextErrors.stock = validateField("stock", updated.stock, updated);
      }
    } else if (field === "stock" && !isEditing) {
      if (touched.stockMaximo || updated.stockMaximo !== "") {
        nextErrors.stockMaximo = validateField("stockMaximo", updated.stockMaximo, updated);
      }
    }

    setErrors(nextErrors);
  };

  const handleNombreChange = (nuevoNombre) => {
    const esSalsa = isSalsaItem(nuevoNombre, form.categoria);
    const updated = {
      ...form,
      nombre: nuevoNombre,
      esAdicion: esSalsa ? true : form.esAdicion,
      precioAdicion: esSalsa && (!form.precioAdicion || Number(form.precioAdicion) <= 0) ? 1500 : form.precioAdicion,
      imagen: esSalsa && (!form.imagen || form.imagen === "bacon") ? "sauce" : form.imagen
    };
    setForm(updated);
    setFichaTecnica((prev) =>
      prev?._isRestoredVersionCommit ? { ...prev, _isRestoredVersionCommit: false } : prev
    );
    setTouched((prev) => ({ ...prev, nombre: true }));
    const err = validateField("nombre", nuevoNombre, updated);
    setErrors((prev) => ({ ...prev, nombre: err }));
  };

  const handleCategoriaChange = (catId, catNombre) => {
    const esSalsa = isSalsaItem(form.nombre, catNombre);
    const updated = {
      ...form,
      idCategoriaInsumo: catId,
      categoria: catNombre,
      esAdicion: esSalsa ? true : form.esAdicion,
      precioAdicion: esSalsa && (!form.precioAdicion || Number(form.precioAdicion) <= 0) ? 1500 : form.precioAdicion,
      imagen: esSalsa && (!form.imagen || form.imagen === "bacon") ? "sauce" : form.imagen
    };
    setForm(updated);
    setTouched((prev) => ({ ...prev, idCategoriaInsumo: true }));
    const err = validateField("idCategoriaInsumo", catId, updated);
    setErrors((prev) => ({ ...prev, idCategoriaInsumo: err }));
  };

  // Subida de imagen a Cloudinary
  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify.warning("Archivo Inválido", "Por favor selecciona un archivo de imagen válido.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify.warning("Archivo muy pesado", "La imagen no debe superar los 5MB.");
      return;
    }

    setUploading(true);
    try {
      const url = await uploadImageToCloudinary(file);
      setForm(prev => ({ ...prev, imagen: url }));
      notify.success("Imagen Subida", "La imagen se cargó correctamente.");
    } catch (err) {
      console.error(err);
      notify.error("Error al subir", "No se pudo subir la imagen a la nube.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const estaEnPreparado = Boolean(insumo?.estaEnPreparado);
  const tieneLotesActivos = Array.isArray(insumo?.lotes) && insumo.lotes.some(
    (l) => String(l?.estado || "").toUpperCase() !== "AGOTADO" && Number(l?.cantidadDisponible ?? l?.cantidad ?? 0) > 0
  );
  const tieneStockActivo = insumo?.controlarStock !== false && Number(insumo?.stock || 0) > 0;
  const bloquearUnidadEdicion = isEditing && (estaEnPreparado || tieneLotesActivos || tieneStockActivo);

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    // ── Anti-double-submit guard ──
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    const _resetSubmitting = () => { submittingRef.current = false; setIsSubmitting(false); };

    // ── Modo Edición: Categoría y Unidad editables si no está en preparado; Precio de Compra siempre editable ──
    if (isEditing) {
      const editErrors = {};
      const touchedFields = {};

      if (tipo === "Base" && form.controlarStock !== false) {
        touchedFields.stockMinimo = true;
        touchedFields.stockMaximo = true;
        touchedFields.precioUnitario = true;

        if (form.precioUnitario === "" || form.precioUnitario === null || form.precioUnitario === undefined || Number(form.precioUnitario) < 0) {
          editErrors.precioUnitario = "El precio de compra debe ser mayor o igual a $0.";
        }
      }

      if (tipo === "Base") {
        touchedFields.precioVenta = true;
        const pvEdit = form.precioVenta === "" || form.precioVenta === null || form.precioVenta === undefined ? 0 : Number(form.precioVenta);
        if (isNaN(pvEdit) || pvEdit < 0) {
          editErrors.precioVenta = "El precio de venta debe ser un número válido mayor o igual a $0.";
        } else if (form.esProducto && pvEdit <= 0) {
          editErrors.precioVenta = 'Si marcas el insumo como "También es producto", debes ingresar un precio de venta mayor a $0.';
        }
      }

      if (tipo === "Base" && form.controlarStock !== false) {

        if (form.stockMinimo === "" || form.stockMinimo === null || form.stockMinimo === undefined) {
          editErrors.stockMinimo = "El stock mínimo es requerido.";
        } else {
          const sMin = Number(form.stockMinimo);
          if (isNaN(sMin) || sMin < 0) {
            editErrors.stockMinimo = "El stock mínimo debe ser un número mayor o igual a 0.";
          }
        }

        if (form.stockMaximo === "" || form.stockMaximo === null || form.stockMaximo === undefined) {
          editErrors.stockMaximo = "El stock máximo / capacidad es requerido.";
        } else {
          const sMax = Number(form.stockMaximo);
          const stockActivoActual = Number(insumo?.stock ?? form.stock ?? 0);
          if (isNaN(sMax) || sMax <= 0) {
            editErrors.stockMaximo = "El stock máximo / capacidad debe ser mayor a 0.";
          } else if (!editErrors.stockMinimo && sMax <= Number(form.stockMinimo)) {
            editErrors.stockMaximo = "El stock máximo debe ser estrictamente mayor al stock mínimo.";
          } else if (stockActivoActual > 0 && sMax + 1e-9 < stockActivoActual) {
            editErrors.stockMaximo = `El stock máximo no puede ser inferior al stock activo actual (${stockActivoActual} ${getUnitShort(form.unidadMedida)}). Puedes mantenerlo o ingresar un tope superior.`;
          }
        }
      }

      if (form.esAdicion) {
        touchedFields.precioAdicion = true;
        const esSalsa = isSalsaItem(form.nombre, form.categoria);
        if (!esSalsa) {
          if (form.precioAdicion === "" || form.precioAdicion === null || form.precioAdicion === undefined) {
            editErrors.precioAdicion = "El precio de adición es requerido.";
          } else {
            const pAdic = Number(form.precioAdicion);
            if (isNaN(pAdic) || pAdic <= 0) {
              editErrors.precioAdicion = "Al habilitar este insumo como adición, debes ingresar un precio de venta mayor a $0.";
            }
          }
        }
        const pCant = Number(form.porcionMinimaCantidad);
        if (isNaN(pCant) || pCant <= 0) {
          editErrors.porcionMinimaCantidad = "Debes indicar la cantidad de la adición mayor a 0.";
        }
      }

      if (tipo === "Base" && form.incluyeIva) {
        touchedFields.porcentajeIva = true;
        if (form.porcentajeIva === "" || form.porcentajeIva === null || form.porcentajeIva === undefined) {
          editErrors.porcentajeIva = "El porcentaje de IVA es requerido.";
        } else {
          const pIva = Number(form.porcentajeIva);
          if (isNaN(pIva) || pIva < 0 || pIva > 100) {
            editErrors.porcentajeIva = "El porcentaje de IVA debe estar entre 0% y 100%.";
          }
        }
      }

      if (Object.keys(editErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...editErrors }));
        setTouched((prev) => ({ ...prev, ...touchedFields }));
        notify.warning("Datos requeridos o inválidos", Object.values(editErrors)[0]);
        _resetSubmitting();
        return;
      }

      const minVal = tipo === "Base" && form.controlarStock !== false ? Number(form.stockMinimo) : 0;
      const maxVal = tipo === "Base" && form.controlarStock !== false ? Number(form.stockMaximo) : 0;

      let preparedEditExtras = {};
      if (tipo === "Preparado") {
        const ft = fichaTecnica || {};
        const ingredientes = ft.detalles || ft.insumos || ft.ingredientes || [];
        const missingFields = [];

        if (!ingredientes || ingredientes.length === 0) {
          missingFields.push("Ingredientes / Insumos Base (mínimo 1)");
        }
        if (!ft.procedimiento || !String(ft.procedimiento).trim()) {
          missingFields.push("Procedimiento de Preparación");
        }
        if (!ft.tiempoPreparacion || Number(ft.tiempoPreparacion) < 1) {
          missingFields.push("Tiempo de Preparación (mínimo 1 min)");
        }
        if ((!ft.rendimiento || !String(ft.rendimiento).trim()) && !(Number(ft.cantidad) > 0)) {
          missingFields.push("Cantidad producida");
        }
        if (!ft.condicionesAlmacenamiento || !String(ft.condicionesAlmacenamiento).trim()) {
          missingFields.push("Condiciones de Almacenamiento");
        }
        if (!ft.vidaUtil || !String(ft.vidaUtil).trim()) {
          missingFields.push("Vida Útil");
        }
        if (!ft.especificaciones || !String(ft.especificaciones).trim()) {
          missingFields.push("Especificaciones Técnicas / Calidad");
        }
        if (!ft.caracteristicas || !String(ft.caracteristicas).trim()) {
          missingFields.push("Características Organolépticas");
        }
        if (!ft.informacionNutricional || !String(ft.informacionNutricional).trim()) {
          missingFields.push("Información Nutricional");
        }

        if (missingFields.length > 0) {
          notify.error(
            "Ficha Técnica Incompleta",
            `Completa los campos obligatorios de la ficha técnica: ${missingFields.join(", ")}.`
          );
          _resetSubmitting();
          return;
        }

        const esSalsaEdit = isSalsaItem(insumo.nombre || form.nombre, insumo.categoria || form.categoria);
        const esAdicionEdit = Boolean(form.esAdicion || esSalsaEdit);
        const precioAdicionEdit = esAdicionEdit
          ? (Number(form.precioAdicion) > 0 ? Number(form.precioAdicion) : (esSalsaEdit ? 1500 : 0))
          : 0;
        const precioBaseInmutable = Number(form.precioUnitario ?? insumo.precioUnitario ?? insumo.precio ?? 0);
        const unidadInmutable = insumo.unidadMedida || form.unidadMedida || "und — unidad";

        const entityDataActualInsumo = {
          nombre: (insumo.nombre || form.nombre || "").trim(),
          descripcion: (form.descripcion || "").trim(),
          precioUnitario: precioBaseInmutable,
          unidadMedida: unidadInmutable,
          estado: form.estado || "Activo",
          incluyeIva: form.incluyeIva ? 1 : 0,
          porcentajeIva: form.incluyeIva ? (parseFloat(form.porcentajeIva) >= 0 ? parseFloat(form.porcentajeIva) : 19) : 0,
          esAdicion: esAdicionEdit,
          precioAdicion: precioAdicionEdit
        };

        const prevEntityDataInicialInsumo = {
          nombre: insumo.nombre || "",
          descripcion: insumo.descripcion || "",
          precioUnitario: Number(insumo.precioUnitario ?? insumo.precio ?? 0),
          unidadMedida: insumo.unidadMedida || "und — unidad",
          estado: insumo.estado || "Activo",
          incluyeIva: insumo.incluyeIva ? 1 : 0,
          porcentajeIva: insumo.incluyeIva ? (parseFloat(insumo.porcentajeIva) >= 0 ? parseFloat(insumo.porcentajeIva) : 19) : 0,
          esAdicion: Boolean(insumo.esAdicion),
          precioAdicion: Number(insumo.precioAdicion || 0)
        };

        preparedEditExtras = {
          tipo: "Preparado",
          precio: precioBaseInmutable,
          precioUnitario: precioBaseInmutable,
          costo: precioBaseInmutable,
          costoTotal: precioBaseInmutable,
          unidadMedida: unidadInmutable,
          fichaTecnica: {
            ...ft,
            procedimiento: String(ft.procedimiento).trim(),
            tiempoPreparacion: Number(ft.tiempoPreparacion) || 1,
            rendimiento: String(ft.rendimiento).trim(),
            especificaciones: String(ft.especificaciones).trim(),
            caracteristicas: String(ft.caracteristicas).trim(),
            informacionNutricional: String(ft.informacionNutricional).trim(),
            condicionesAlmacenamiento: String(ft.condicionesAlmacenamiento).trim(),
            vidaUtil: String(ft.vidaUtil).trim(),
            observaciones: String(ft.observaciones || "").trim(),
            datosEntidad: entityDataActualInsumo,
            _prevDatosEntidad: prevEntityDataInicialInsumo,
            detalles: ingredientes
          },
          ingredientes
        };
      }

      const savePayload = async () => {
        if (insumo?.estado === "Activo" && form.estado === "Inactivo") {
          if (tipo === "Base" && form.controlarStock !== false && Number(insumo?.stock || 0) > 0) {
            notify.warning(
              "No se puede inactivar el insumo",
              `"${form.nombre || insumo.nombre}" aún tiene stock activo (${Number(insumo.stock)} ${insumo.unidadMedida || "und"}). Debes agotar o descartar todo su stock antes de inactivarlo.`
            );
            _resetSubmitting();
            return;
          }
          const confirmed = await notify.confirmAction(
            "¿Inactivar insumo?",
            `¿Estás seguro de que deseas inactivar "${form.nombre || insumo.nombre}"? Este insumo no estará disponible en recetas ni compras mientras permanezca inactivo.`,
            "Sí, inactivar"
          );
          if (!confirmed) { _resetSubmitting(); return; }
        }

        fichaSavedDirectlyRef.current = false;
        await Promise.resolve(onSave({
          ...insumo,
          ...preparedEditExtras,
          controlarStock: form.controlarStock !== false,
          idCategoriaInsumo: tipo === "Base" && !estaEnPreparado ? Number(form.idCategoriaInsumo) : insumo.idCategoriaInsumo,
          unidadMedida: tipo === "Base" && !bloquearUnidadEdicion ? form.unidadMedida : insumo.unidadMedida,
          tamanioPaquete: tipo === "Base" && form.unidadMedida === "Paquete" ? (form.tamanioPaquete || "1x5") : null,
          precioUnitario: tipo === "Base" ? (Number(form.precioUnitario) || 0) : (Number(form.precioUnitario) || Number(insumo.precioUnitario) || 0),
          precioVenta: tipo === "Base" ? Math.max(0, Number(form.precioVenta) || 0) : 0,
          esProducto: tipo === "Base" ? (form.esProducto ? 1 : 0) : 0,
          stockMinimo: minVal,
          stockMaximo: maxVal,
          descripcion: (form.descripcion || "").trim(),
          estado: form.estado,
          esAdicion: form.esAdicion ? 1 : 0,
          precioAdicion: form.esAdicion ? (Number(form.precioAdicion) || 0) : 0,
          porcionMinimaCantidad: form.esAdicion ? (Number(form.porcionMinimaCantidad) || 1) : null,
          porcionMinimaUnidad: form.esAdicion ? (form.porcionMinimaUnidad || "gr") : null,
          imagen: form.esAdicion ? (form.imagen || "bacon") : "",
          incluyeIva: tipo === "Preparado" ? 0 : (form.incluyeIva ? 1 : 0),
          porcentajeIva: tipo === "Preparado" ? 0 : (form.incluyeIva ? (parseFloat(form.porcentajeIva) >= 0 ? parseFloat(form.porcentajeIva) : 19) : 0)
        }));
      };

      try {
        await savePayload();
      } finally {
        _resetSubmitting();
      }
      return;
    }

    const fieldsToValidate = ["nombre", "unidadMedida"];
    if (tipo === "Base") {
      fieldsToValidate.push("idCategoriaInsumo", "precioUnitario", "precioVenta");
      if (form.controlarStock !== false) {
        fieldsToValidate.push("stockMinimo", "stockMaximo");
      }
    } else {
      fieldsToValidate.push("precioUnitario");
    }
    if (form.esAdicion) {
      fieldsToValidate.push("precioAdicion");
    }

    const newErrors = {};
    fieldsToValidate.forEach((f) => {
      const err = validateField(f, form[f], form);
      if (err) newErrors[f] = err;
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      setTouched(fieldsToValidate.reduce((acc, f) => ({ ...acc, [f]: true }), {}));
      notify.warning("Datos requeridos", Object.values(newErrors)[0]);
      _resetSubmitting();
      return;
    }

    // Regla de negocio: Las salsas y aderezos deben ser adiciones para el menú
    const esSalsa = isSalsaItem(form.nombre, form.categoria);

    // Si el usuario habilitó manualmente el rol de adición (y no es salsa), exigir precio > 0
    if (form.esAdicion && !esSalsa) {
      const pAdic = Number(form.precioAdicion);
      if (isNaN(pAdic) || pAdic <= 0) {
        notify.warning(
          "Precio de Adición Requerido",
          "Al habilitar este insumo como adición, debes ingresar un precio de venta mayor a $0."
        );
        _resetSubmitting();
        return;
      }
    }

    const esAdicionFinal = form.esAdicion || esSalsa;
    if (esAdicionFinal && (!form.porcionMinimaCantidad || Number(form.porcionMinimaCantidad) <= 0)) {
      notify.warning(
        "Cantidad de Adición Requerida",
        "Por favor indica la cantidad que se venderá como adición (mayor a 0)."
      );
      _resetSubmitting();
      return;
    }
    const precioAdicionFinal = esAdicionFinal
      ? (Number(form.precioAdicion) > 0 ? Number(form.precioAdicion) : (esSalsa ? 1500 : 0))
      : 0;
    const imagenFinal = esAdicionFinal
      ? (form.imagen || (esSalsa ? "sauce" : "bacon"))
      : "";
    const porcionMinCantFinal = esAdicionFinal ? (Number(form.porcionMinimaCantidad) || 1) : null;
    const porcionMinUniFinal = esAdicionFinal ? (form.porcionMinimaUnidad || "gr") : null;

    if (tipo === "Preparado") {
      // Validaciones de Insumo Preparado y Ficha Técnica
      const pUnit = Number(form.precioUnitario);
      if (isNaN(pUnit) || pUnit < 0) {
        notify.warning("Costo Requerido", "Por favor ingresa un costo o precio válido para el preparado.");
        _resetSubmitting();
        return;
      }

      const ft = fichaTecnica || {};
      const missingFields = [];
      const ingredientes = ft.detalles || ft.insumos || ft.ingredientes || [];

      if (!ingredientes || ingredientes.length === 0) {
        missingFields.push("Ingredientes / Insumos Base (mínimo 1)");
      }
      if (!ft.procedimiento || !ft.procedimiento.trim()) {
        missingFields.push("Procedimiento de Preparación");
      }
      if (!ft.tiempoPreparacion || Number(ft.tiempoPreparacion) < 1) {
        missingFields.push("Tiempo de Preparación (mínimo 1 min)");
      }
      if (!ft.rendimiento || !String(ft.rendimiento).trim()) {
        missingFields.push("Rendimiento / Porciones");
      }
      if (!ft.condicionesAlmacenamiento || !ft.condicionesAlmacenamiento.trim()) {
        missingFields.push("Condiciones de Almacenamiento");
      }
      if (!ft.vidaUtil || !ft.vidaUtil.trim()) {
        missingFields.push("Vida Útil");
      }
      if (!ft.especificaciones || !ft.especificaciones.trim()) {
        missingFields.push("Especificaciones Técnicas / Calidad");
      }
      if (!ft.caracteristicas || !ft.caracteristicas.trim()) {
        missingFields.push("Características Organolépticas");
      }
      if (!ft.informacionNutricional || !ft.informacionNutricional.trim()) {
        missingFields.push("Información Nutricional");
      }

      if (missingFields.length > 0) {
        notify.error(
          "Ficha Técnica Incompleta",
          "Primero debes completar y guardar la ficha técnica con todos sus campos obligatorios."
        );
        _resetSubmitting();
        return;
      }

      const entityDataActualInsumo = {
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim(),
        precioUnitario: Number(form.precioUnitario) || 0,
        unidadMedida: form.unidadMedida || "und — unidad",
        estado: form.estado || "Activo",
        incluyeIva: form.incluyeIva ? 1 : 0,
        porcentajeIva: form.incluyeIva ? (parseFloat(form.porcentajeIva) >= 0 ? parseFloat(form.porcentajeIva) : 19) : 0,
        esAdicion: esAdicionFinal,
        precioAdicion: precioAdicionFinal
      };

      const prevEntityDataInicialInsumo = insumo
        ? {
          nombre: insumo.nombre || "",
          descripcion: insumo.descripcion || "",
          precioUnitario: Number(insumo.precioUnitario ?? insumo.precio ?? 0),
          unidadMedida: insumo.unidadMedida || "und — unidad",
          estado: insumo.estado || "Activo",
          incluyeIva: insumo.incluyeIva ? 1 : 0,
          esAdicion: Boolean(insumo.esAdicion),
          precioAdicion: Number(insumo.precioAdicion || 0)
        }
        : null;

      try {
        await Promise.resolve(onSave({
          nombre: form.nombre.trim(),
          descripcion: form.descripcion.trim(),
          precio: Number(form.precioUnitario) || 0,
          precioUnitario: Number(form.precioUnitario) || 0,
          unidadMedida: form.unidadMedida,
          tipo: "Preparado",
          estado: form.estado,
          incluyeIva: 0,
          porcentajeIva: 0,
          esAdicion: esAdicionFinal,
          precioAdicion: precioAdicionFinal,
          porcionMinimaCantidad: porcionMinCantFinal,
          porcionMinimaUnidad: porcionMinUniFinal,
          imagen: imagenFinal,
          fichaTecnica: {
            ...ft,
            procedimiento: ft.procedimiento.trim(),
            tiempoPreparacion: Number(ft.tiempoPreparacion) || 1,
            rendimiento: String(ft.rendimiento).trim(),
            especificaciones: ft.especificaciones.trim(),
            caracteristicas: ft.caracteristicas.trim(),
            informacionNutricional: ft.informacionNutricional.trim(),
            condicionesAlmacenamiento: ft.condicionesAlmacenamiento.trim(),
            vidaUtil: ft.vidaUtil.trim(),
            observaciones: (ft.observaciones || "").trim(),
            datosEntidad: entityDataActualInsumo,
            _prevDatosEntidad: prevEntityDataInicialInsumo,
            detalles: ingredientes
          },
          ingredientes
        }));
      } finally {
        _resetSubmitting();
      }
    } else {
      // Guardado como Insumo Base / Directo (#62, #63)
      const defaultCatId = form.idCategoriaInsumo ? Number(form.idCategoriaInsumo) : (categorias[0]?.id || categorias[0]?.idCategoriaInsumo || 1);
      const defaultProvId = form.idProveedor && String(form.idProveedor).trim() !== "" ? Number(form.idProveedor) : null;

      try {
        await Promise.resolve(onSave({
          ...form,
          nombre: form.nombre.trim(),
          tipo: "Base",
          idCategoriaInsumo: defaultCatId,
          idProveedor: defaultProvId,
          tamanioPaquete: form.unidadMedida === "Paquete" ? (form.tamanioPaquete || "1x5") : null,
          precioUnitario: Math.max(0, form.precioUnitario === "" ? 0 : Number(form.precioUnitario)),
          precioVenta: Math.max(0, form.precioVenta === "" ? 0 : Number(form.precioVenta)),
          esProducto: form.esProducto ? 1 : 0,
          controlarStock: form.controlarStock !== false,
          stock: 0, // El stock inicial siempre es 0; solo se actualiza por compras
          stockMinimo: form.controlarStock !== false ? Math.max(0, form.stockMinimo === "" ? 0 : Number(form.stockMinimo)) : 0,
          stockMaximo: form.controlarStock !== false ? Math.max(0, form.stockMaximo === "" ? 0 : Number(form.stockMaximo)) : 0,
          fechaExpedicion: null, // #62: Eliminada fecha de expedición
          fechaVencimiento: null, // #62: Retirada de Insumo maestro, gestionada por Lote en Compras
          incluyeIva: form.incluyeIva ? 1 : 0,
          porcentajeIva: form.incluyeIva ? (parseFloat(form.porcentajeIva) >= 0 ? parseFloat(form.porcentajeIva) : 19) : 0,
          esAdicion: esAdicionFinal,
          precioAdicion: precioAdicionFinal,
          porcionMinimaCantidad: porcionMinCantFinal,
          porcionMinimaUnidad: porcionMinUniFinal,
          imagen: imagenFinal
        }));
      } finally {
        _resetSubmitting();
      }
    }
  };

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Insumos"
      pageMaxWidthClass="max-w-7xl"
      backdropClassName="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-3 bg-black/50 backdrop-blur-sm"
      cardClassName="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-[96vw] xl:max-w-[1400px] max-h-[96dvh] flex flex-col overflow-hidden border border-gray-100 dark:border-gray-800"
    >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-[#fff5f5] dark:bg-rose-950/40 text-[#d2414c] border border-[#f5d6d6] dark:border-rose-900/40 flex items-center justify-center font-bold">
              {tipo === "Preparado" ? (
                <FlaskConical className="w-5 h-5" />
              ) : (
                <Package className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                {isEditing ? `Editar ${form.nombre || "Insumo"}` : "Nuevo Insumo"}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {tipo === "Preparado"
                  ? "Configura un insumo elaborado a partir de una receta o ficha técnica"
                  : "Registra un insumo base o materia prima para el inventario"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden min-h-0" noValidate>
          {/* Banner Informativo en Modo Edición */}
          {isEditing && (
            <div className="mx-5 mt-2.5 px-3.5 py-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 shrink-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <div>
                {tipo === "Preparado" ? (
                  <>
                    <span className="font-bold">Modo Edición:</span> Puedes editar la <strong>Ficha Técnica</strong> (ingredientes, elaboración, parámetros y conservación), el <strong>Costo Estimado</strong>, <strong>Descripción</strong>, <strong>Estado</strong> y <strong>Disponibilidad como Adición</strong>.
                  </>
                ) : (
                  <>
                    <span className="font-bold">Modo Edición:</span> El <strong>nombre</strong> y el <strong>stock actual</strong> son inmutables (el stock solo cambia mediante compras).{" "}
                    {estaEnPreparado ? (
                      <>Este insumo está asociado a un <strong>insumo preparado</strong>, por lo que su <strong>categoría</strong> y <strong>unidad de medida</strong> están bloqueadas.</>
                    ) : (
                      <>Puedes editar <strong>categoría</strong>, <strong>unidad de medida</strong> (si no tiene stock ni lotes activos), <strong>precio de compra y venta</strong>, <strong>también es producto</strong>, <strong>stock mín/máx</strong>, <strong>adición</strong> e <strong>IVA</strong>.</>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Scrollable Form Body */}
          <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
            {/* ════ SWITCH / SELECTOR TIPO DE INSUMO (Estilo Proveedores) ════ */}
            {!isEditing && (
              <div className="flex flex-col gap-1">
                <div className="grid grid-cols-2 gap-2 bg-gray-100 dark:bg-gray-800/80 p-1 rounded-2xl border border-gray-200/50 dark:border-gray-700/50">
                  <button
                    type="button"
                    onClick={() => handleTipoChange("Base")}
                    className={`flex items-center justify-center gap-2 py-2 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer ${tipo === "Base"
                      ? "bg-white dark:bg-gray-900 text-[#d2414c] shadow-sm ring-1 ring-black/5"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                      }`}
                  >
                    <Package className="w-4 h-4" />
                    <span>Insumo Base / Materia Prima</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTipoChange("Preparado")}
                    className={`flex items-center justify-center gap-2 py-2 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer ${tipo === "Preparado"
                      ? "bg-white dark:bg-gray-900 text-[#d2414c] shadow-sm ring-1 ring-black/5"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                      }`}
                  >
                    <FlaskConical className="w-4 h-4" />
                    <span>Insumo Preparado (Receta)</span>
                  </button>
                </div>
              </div>
            )}

            {/* ════ INSUMO BASE / DIRECTO ════ */}
            {tipo === "Base" && (
              <div className="space-y-3">
                {/* Banner de Guía de Unidades y Stock */}
                {!isEditing && (
                  <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border border-blue-100 dark:border-blue-900/50 rounded-xl px-3.5 py-2 flex items-center gap-2.5 text-xs sm:text-sm text-blue-900 dark:text-blue-200">
                    <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>
                      <strong>Control de Inventario:</strong> Si compras en <strong>Kg</strong> o <strong>Lt</strong>, en recetas/ventas puedes usar porciones en <strong>Gr</strong> o <strong>Ml</strong> y el sistema convertirá automáticamente.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-start">
                  <div className="lg:col-span-4">
                    <label className={labelCls}>
                      Nombre del Insumo {isEditing ? <span className="text-gray-400 font-normal text-xs">(Inmutable)</span> : <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="text"
                      required
                      disabled={isEditing}
                      value={form.nombre}
                      onChange={(e) => handleNombreChange(e.target.value)}
                      onBlur={() => handleBlur("nombre")}
                      className={`${baseInputCls} ${isEditing
                        ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed border-gray-200 dark:border-gray-700"
                        : touched.nombre && errors.nombre
                          ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                          : touched.nombre && form.nombre && !errors.nombre
                            ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                            : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                        }`}
                      placeholder="Ej. Queso Cheddar o Pan Brioche"
                    />
                    {!isEditing && touched.nombre && errors.nombre && (
                      <p className="text-xs text-red-500 mt-0.5 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.nombre}</span>
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-3">
                    <label className={labelCls}>
                      Categoría {isEditing && estaEnPreparado ? <span className="text-amber-600 font-normal text-xs">(En preparado)</span> : <span className="text-red-500">*</span>}
                    </label>
                    <select
                      disabled={isEditing && estaEnPreparado}
                      value={String(form.idCategoriaInsumo || "")}
                      onChange={(e) => {
                        const val = e.target.value;
                        const selectedCat = categorias.find(c => String(c.id || c.idCategoriaInsumo) === String(val) || c.nombre === val);
                        const catId = selectedCat ? (selectedCat.id || selectedCat.idCategoriaInsumo) : (val ? Number(val) : "");
                        const catNom = selectedCat ? selectedCat.nombre : val;
                        handleCategoriaChange(catId, catNom);
                      }}
                      onBlur={() => handleBlur("idCategoriaInsumo")}
                      className={`${baseInputCls} ${isEditing && estaEnPreparado
                        ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed border-gray-200 dark:border-gray-700 pointer-events-none"
                        : touched.idCategoriaInsumo && errors.idCategoriaInsumo
                          ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400 cursor-pointer"
                          : touched.idCategoriaInsumo && form.idCategoriaInsumo && !errors.idCategoriaInsumo
                            ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400 cursor-pointer"
                            : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c] cursor-pointer"
                        }`}
                    >
                      <option value="">Seleccionar categoría</option>
                      {categorias
                        .filter((c) => {
                          const isActiva = c.estado === "Activo" || c.estado === 1 || c.estado === "1" || c.estado === true || c.estado === undefined;
                          const catId = c.id || c.idCategoriaInsumo;
                          return isActiva || (isEditing && String(catId) === String(form.idCategoriaInsumo));
                        })
                        .map((c) => {
                          const catId = c.id || c.idCategoriaInsumo;
                          const isActiva = c.estado === "Activo" || c.estado === 1 || c.estado === "1" || c.estado === true || c.estado === undefined;
                          return (
                            <option key={catId || c.nombre} value={String(catId)}>
                              {isActiva ? c.nombre : `${c.nombre} (Inactiva)`}
                            </option>
                          );
                        })}
                    </select>
                    {!isEditing && touched.idCategoriaInsumo && errors.idCategoriaInsumo && (
                      <p className="text-xs text-red-500 mt-0.5 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.idCategoriaInsumo}</span>
                      </p>
                    )}
                  </div>

                  {/* Unidad de Medida */}
                  <div className="lg:col-span-3">
                    <label className={labelCls}>
                      Unidad de Medida {bloquearUnidadEdicion ? <span className="text-amber-600 font-normal text-xs">({estaEnPreparado ? "En preparado" : "Con stock/lotes"})</span> : <span className="text-red-500">*</span>}
                    </label>
                    <select
                      disabled={bloquearUnidadEdicion}
                      value={form.unidadMedida}
                      onChange={(e) => {
                        const nuevaUnidad = e.target.value;
                        if (isEditing && insumo && Number(insumo.stock || 0) > 0) {
                          const stockConv = convertirUnidadYCantidad(insumo.stock, insumo.unidadMedida, nuevaUnidad);
                          setForm(prev => ({ ...prev, unidadMedida: nuevaUnidad, stock: stockConv }));
                        } else {
                          setForm(prev => ({ ...prev, unidadMedida: nuevaUnidad }));
                        }
                        setTouched((prev) => ({ ...prev, unidadMedida: true }));
                        setErrors((prev) => ({ ...prev, unidadMedida: validateField("unidadMedida", nuevaUnidad) }));
                      }}
                      onBlur={() => handleBlur("unidadMedida")}
                      className={`${baseInputCls} ${bloquearUnidadEdicion
                        ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed border-gray-200 dark:border-gray-700 pointer-events-none"
                        : touched.unidadMedida && errors.unidadMedida
                          ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400 cursor-pointer"
                          : touched.unidadMedida && form.unidadMedida && !errors.unidadMedida
                            ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400 cursor-pointer"
                            : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 cursor-pointer"
                        }`}
                    >
                      <option value="">Seleccionar unidad de medida</option>
                      <option value="Kg">Kilogramos (Kg) — Peso / Masa</option>
                      <option value="Gr">Gramos (Gr) — Peso / Masa</option>
                      <option value="Lb">Libra (Lb) — Peso Imperial</option>
                      <option value="Lt">Litros (Lt) — Volumen / Líquidos</option>
                      <option value="Ml">Mililitros (Ml) — Volumen / Líquidos</option>
                      <option value="Unidad">Unidad (Ud) — Conteo individual</option>
                      <option value="Paquete">Paquete — Presentación cerrada</option>
                      <option value="Porción">Porción — Ración individual</option>
                    </select>
                    {touched.unidadMedida && errors.unidadMedida && (
                      <p className="text-xs text-red-500 mt-0.5 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.unidadMedida}</span>
                      </p>
                    )}
                    {bloquearUnidadEdicion ? (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5 font-medium">
                        {estaEnPreparado
                          ? "No editable porque este insumo está asociado a un insumo preparado."
                          : "La unidad de medida no puede cambiarse mientras tenga stock activo o lotes asociados. Descarta o agota el stock primero."}
                      </p>
                    ) : isEditing && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">
                        Editable porque este insumo no tiene stock activo ni lotes asociados.
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-2">
                    <label className={labelCls}>Estado</label>
                    <select
                      value={form.estado}
                      onChange={(e) => setForm({ ...form, estado: e.target.value })}
                      className={`${inputCls} cursor-pointer font-medium`}
                    >
                      <option value="Activo">Activo</option>
                      <option
                        value="Inactivo"
                        disabled={Boolean(insumo) && insumo?.estado === "Activo" && form.controlarStock !== false && Number(insumo?.stock || 0) > 0}
                      >
                        Inactivo{Boolean(insumo) && insumo?.estado === "Activo" && form.controlarStock !== false && Number(insumo?.stock || 0) > 0 ? " (requiere stock 0)" : ""}
                      </option>
                    </select>
                  </div>

                  {/* Contenido del Paquete (si Unidad === Paquete) */}
                  {form.unidadMedida === "Paquete" && (
                    <div className="lg:col-span-3">
                      <label className={labelCls}>
                        Contenido Paquete <span className="text-red-500">*</span>
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={paquetePreset}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPaquetePreset(val);
                            if (val !== "manual") {
                              setForm(prev => ({ ...prev, tamanioPaquete: val }));
                            }
                          }}
                          className={`${baseInputCls} cursor-pointer border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100`}
                        >
                          <option value="1x5">1×5 unidades</option>
                          <option value="1x8">1×8 unidades</option>
                          <option value="1x12">1×12 unidades</option>
                          <option value="manual">Manual...</option>
                        </select>
                        {paquetePreset === "manual" && (
                          <input
                            type="text"
                            value={form.tamanioPaquete}
                            onChange={(e) => setForm(prev => ({ ...prev, tamanioPaquete: e.target.value }))}
                            placeholder="Ej: 1x24"
                            className={`${baseInputCls} border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100`}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  <div className="lg:col-span-3">
                    <label className={labelCls}>
                      Precio Compra (${form.unidadMedida ? ` / ${getUnitShort(form.unidadMedida)}` : ""}) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-base pointer-events-none">$</span>
                      <NumberInput
                        min="0"
                        step="500"
                        formatThousands={true}
                        value={form.precioUnitario}
                        onChange={(e) => handleNumberInput("precioUnitario", e.target.value)}
                        onBlur={() => handleBlur("precioUnitario")}
                        className={`${baseInputCls} pl-8 pr-16 ${touched.precioUnitario && errors.precioUnitario
                          ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                          : touched.precioUnitario && form.precioUnitario !== "" && !errors.precioUnitario
                            ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                            : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                          }`}
                        placeholder="0.00"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase pointer-events-none">
                        / {getUnitShort(form.unidadMedida)}
                      </span>
                    </div>
                    {touched.precioUnitario && errors.precioUnitario && (
                      <p className="text-xs text-red-500 mt-0.5 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.precioUnitario}</span>
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-3">
                    <label className={labelCls}>
                      Precio Venta ({form.unidadMedida ? `/ ${getUnitShort(form.unidadMedida)}` : "COP"}) {form.esProducto && <span className="text-red-500">*</span>}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-500 font-bold text-base pointer-events-none">$</span>
                      <NumberInput
                        min="0"
                        step="500"
                        formatThousands={true}
                        value={form.precioVenta}
                        onChange={(e) => handleNumberInput("precioVenta", e.target.value)}
                        onBlur={() => handleBlur("precioVenta")}
                        className={`${baseInputCls} pl-8 pr-16 ${touched.precioVenta && errors.precioVenta
                          ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                          : touched.precioVenta && Number(form.precioVenta) > 0 && !errors.precioVenta
                            ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                            : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                          }`}
                        placeholder="Ej: 4.500"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase pointer-events-none">
                        / {getUnitShort(form.unidadMedida)}
                      </span>
                    </div>
                    {touched.precioVenta && errors.precioVenta ? (
                      <p className="text-xs text-red-500 mt-0.5 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.precioVenta}</span>
                      </p>
                    ) : Number(form.precioVenta) > 0 && Number(form.precioUnitario) > 0 ? (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">
                        Margen estimado: {Math.round(((Number(form.precioVenta) - Number(form.precioUnitario)) / Number(form.precioVenta)) * 100)}% (+${(Number(form.precioVenta) - Number(form.precioUnitario)).toLocaleString("es-CO")})
                      </p>
                    ) : null}
                  </div>

                  {/* Control seleccionable "También es producto" */}
                  <div className="lg:col-span-6">
                    <label className={labelCls}>Venta directa sin preparación</label>
                    <label
                      htmlFor="insumo-es-producto"
                      className={`px-3.5 py-2 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        form.esProducto
                          ? "border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30"
                          : "border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/40 hover:border-gray-300"
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                          <span>También es producto</span>
                          {form.esProducto && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
                              Venta directa
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] text-gray-500 dark:text-gray-400 block leading-snug">
                          Ideal para gaseosas, papitas de limón o snacks sin receta. Sugiere su precio al crear productos.
                        </span>
                      </div>
                      <input
                        id="insumo-es-producto"
                        type="checkbox"
                        checked={Boolean(form.esProducto)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const updated = { ...form, esProducto: checked };
                          setForm(updated);
                          setTouched((prev) => ({ ...prev, precioVenta: true }));
                          setErrors((prev) => ({
                            ...prev,
                            precioVenta: validateField("precioVenta", updated.precioVenta, updated)
                          }));
                        }}
                        className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                      />
                    </label>
                  </div>

                  {form.controlarStock !== false && (
                    <>
                      <div className="lg:col-span-3">
                        <label className={labelCls}>
                          Stock Actual <span className="text-gray-400 font-normal text-xs">(Por compra)</span>
                        </label>
                        <div className="relative">
                          <NumberInput
                            min="0"
                            step={form.unidadMedida === "Kg" || form.unidadMedida === "Lt" ? "0.01" : "1"}
                            disabled={true}
                            value={form.stock}
                            onChange={() => { }}
                            className={`${baseInputCls} pr-16 font-semibold bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed border-gray-200 dark:border-gray-700`}
                            placeholder="0"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 pointer-events-none">
                            {getUnitShort(form.unidadMedida)}
                          </span>
                        </div>
                      </div>

                      <div className="lg:col-span-3">
                        <label className={labelCls}>
                          Stock Mín. Alerta ({getUnitShort(form.unidadMedida)})
                        </label>
                        <div className="relative">
                          <NumberInput
                            min="0"
                            step={form.unidadMedida === "Kg" || form.unidadMedida === "Lt" ? "0.01" : "1"}
                            value={form.stockMinimo}
                            onChange={(e) => handleNumberInput("stockMinimo", e.target.value)}
                            onBlur={() => handleBlur("stockMinimo")}
                            className={`${baseInputCls} pr-16 ${touched.stockMinimo && errors.stockMinimo
                              ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                              : touched.stockMinimo && form.stockMinimo !== "" && !errors.stockMinimo
                                ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                                : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                              }`}
                            placeholder="5"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 pointer-events-none">
                            {getUnitShort(form.unidadMedida)}
                          </span>
                        </div>
                        {touched.stockMinimo && errors.stockMinimo && (
                          <p className="text-xs text-red-500 mt-0.5 font-medium flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errors.stockMinimo}</span>
                          </p>
                        )}
                      </div>

                      <div className="lg:col-span-3">
                        <label className={labelCls}>
                          Stock Máx. Capacidad ({getUnitShort(form.unidadMedida)})
                        </label>
                        <div className="relative">
                          <NumberInput
                            min={
                              isEditing && Number(insumo?.stock ?? form.stock ?? 0) > 0
                                ? String(Number(insumo?.stock ?? form.stock ?? 0))
                                : (form.unidadMedida === "Kg" || form.unidadMedida === "Lt" ? "0.01" : "1")
                            }
                            step={form.unidadMedida === "Kg" || form.unidadMedida === "Lt" ? "0.01" : "1"}
                            value={form.stockMaximo}
                            onChange={(e) => handleNumberInput("stockMaximo", e.target.value)}
                            onBlur={() => handleBlur("stockMaximo")}
                            className={`${baseInputCls} pr-16 ${touched.stockMaximo && errors.stockMaximo
                              ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                              : touched.stockMaximo && form.stockMaximo !== "" && !errors.stockMaximo
                                ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                                : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                              }`}
                            placeholder="100"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800 pointer-events-none">
                            {getUnitShort(form.unidadMedida)}
                          </span>
                        </div>
                        {touched.stockMaximo && errors.stockMaximo ? (
                          <p className="text-xs text-red-500 mt-0.5 font-medium flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errors.stockMaximo}</span>
                          </p>
                        ) : isEditing && tieneStockActivo ? (
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-snug">
                            Tope mínimo permitido: <span className="font-semibold text-gray-700 dark:text-gray-300">{Number(insumo?.stock ?? form.stock ?? 0)} {getUnitShort(form.unidadMedida)}</span> (stock activo). Puedes aumentarlo.
                          </p>
                        ) : null}
                      </div>
                    </>
                  )}

                  <div className={form.controlarStock === false ? "lg:col-span-5" : (form.unidadMedida === "Paquete" ? "lg:col-span-6" : "lg:col-span-5")}>
                    <label className={labelCls}>Control de Stock</label>
                    <div className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/40 flex items-center justify-between gap-3">
                      <label htmlFor="insumo-controlar-stock" className="text-sm font-semibold text-gray-800 dark:text-gray-100 cursor-pointer flex items-center gap-2 truncate">
                        <span>Controlar stock numérico</span>
                        {form.controlarStock === false && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                            Solo Disponible/Agotado
                          </span>
                        )}
                      </label>
                      <input
                        id="insumo-controlar-stock"
                        type="checkbox"
                        checked={form.controlarStock !== false}
                        onChange={(e) => setForm((prev) => ({ ...prev, controlarStock: e.target.checked }))}
                        className="h-4 w-4 rounded border-gray-300 text-[#d2414c] focus:ring-[#d2414c] cursor-pointer shrink-0"
                      />
                    </div>
                  </div>

                  <div className={form.controlarStock === false ? "lg:col-span-4" : (form.unidadMedida === "Paquete" ? "lg:col-span-12" : "lg:col-span-7")}>
                    <label className={labelCls}>Descripción u Observaciones</label>
                    <input
                      type="text"
                      value={form.descripcion}
                      onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                      className={inputCls}
                      placeholder="Descripción u observaciones sobre el insumo..."
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ════ INSUMO PREPARADO (RECETA / FICHA TÉCNICA) ════ */}
            {tipo === "Preparado" && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                  <div className="lg:col-span-7">
                    <label className={labelCls}>
                      Nombre del Insumo Preparado {isEditing ? <span className="text-gray-400 font-normal text-xs">(Inmutable)</span> : <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="text"
                      required
                      disabled={isEditing}
                      value={form.nombre}
                      onChange={(e) => handleNombreChange(e.target.value)}
                      onBlur={() => handleBlur("nombre")}
                      className={`${baseInputCls} ${isEditing
                        ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed border-gray-200 dark:border-gray-700"
                        : touched.nombre && errors.nombre
                          ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                          : touched.nombre && form.nombre && !errors.nombre
                            ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                            : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                        }`}
                      placeholder="Ej. Salsa Chazin, Carne Sazonada, Cebolla Caramelizada..."
                    />
                    {!isEditing && touched.nombre && errors.nombre ? (
                      <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.nombre}</span>
                      </p>
                    ) : !isEditing && touched.nombre && form.nombre && !errors.nombre ? (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Nombre de preparado válido</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="lg:col-span-5">
                    <label className={labelCls}>
                      Unidad de Medida {isEditing ? <span className="text-gray-400 font-normal text-xs">(Inmutable)</span> : <span className="text-red-500">*</span>}
                    </label>
                    <select
                      disabled={isEditing}
                      value={form.unidadMedida}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm({ ...form, unidadMedida: val });
                        setTouched((prev) => ({ ...prev, unidadMedida: true }));
                        setErrors((prev) => ({ ...prev, unidadMedida: validateField("unidadMedida", val) }));
                      }}
                      onBlur={() => handleBlur("unidadMedida")}
                      className={`${baseInputCls} ${isEditing
                        ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed border-gray-200 dark:border-gray-700 pointer-events-none"
                        : touched.unidadMedida && errors.unidadMedida
                          ? "border-red-500 bg-red-50/30 text-red-900 cursor-pointer"
                          : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 cursor-pointer"
                        }`}
                    >
                      <option value="">Seleccionar unidad de medida</option>
                      <option value="und — unidad">und — unidad</option>
                      <option value="porción">porción</option>
                      <option value="Gr">Gr — Gramos</option>
                      <option value="Ml">Ml — Mililitros</option>
                    </select>
                    {touched.unidadMedida && errors.unidadMedida && (
                      <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.unidadMedida}</span>
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-7">
                    <label className={labelCls}>Descripción u Observaciones</label>
                    <textarea
                      rows={2}
                      value={form.descripcion}
                      onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                      className={`${baseInputCls} resize-none border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]`}
                      placeholder="Descripción, características sensoriales o modo de uso del preparado..."
                    />
                  </div>

                  <div className="lg:col-span-5">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                        Costo / Precio Estimado <span className="text-red-500">*</span>
                      </label>
                      {costoManualPreparado && costoAutoPreparado > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCostoManualPreparado(false);
                            setForm(prev => ({ ...prev, precioUnitario: costoAutoPreparado }));
                          }}
                          className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 cursor-pointer"
                        >
                          Usar cálculo receta (${Number(costoAutoPreparado).toLocaleString("es-CO")})
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Auto-actualizable (editable directo)
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 font-bold text-base pointer-events-none">$</span>
                      <NumberInput
                        min="0"
                        step="500"
                        formatThousands={true}
                        required
                        value={form.precioUnitario}
                        onChange={(e) => {
                          setCostoManualPreparado(true);
                          handleNumberInput("precioUnitario", e.target.value);
                        }}
                        onBlur={() => handleBlur("precioUnitario")}
                        className={`${baseInputCls} pl-8 font-bold ${touched.precioUnitario && errors.precioUnitario
                          ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                          : touched.precioUnitario && form.precioUnitario !== "" && !errors.precioUnitario
                            ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                            : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                          }`}
                        placeholder="0"
                      />
                    </div>
                    <p className="text-xs text-gray-400 mt-1">
                      Se actualiza al agregar o quitar insumos, o puedes editarlo directamente.
                    </p>
                    {touched.precioUnitario && errors.precioUnitario && (
                      <p className="text-xs text-red-500 mt-0.5 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.precioUnitario}</span>
                      </p>
                    )}
                  </div>

                  {/* Nota informativa de disponibilidad dinámica para Insumo Preparado */}
                  <div className="lg:col-span-12 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 px-3.5 py-2 flex items-center gap-2.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
                    <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <p className="leading-snug">
                      El stock y disponibilidad de un <strong>insumo preparado</strong> se calculan automáticamente a partir del inventario disponible de sus ingredientes base en la ficha técnica.
                    </p>
                  </div>
                </div>

                {/* Sección Ficha Técnica del Preparado (Creación y Edición) */}
                <div className="pt-1">
                  <FichaTecnicaInsumo
                    insumoId={insumo?.id || insumo?.idInsumo}
                    insumoName={form.nombre}
                    initialData={initialFichaTecnica}
                    entityData={{
                      nombre: form.nombre || "",
                      descripcion: form.descripcion || "",
                      precioUnitario: Number(form.precioUnitario) || 0,
                      unidadMedida: form.unidadMedida || "und — unidad",
                      estado: form.estado || "Activo",
                      incluyeIva: form.incluyeIva ? 1 : 0,
                      porcentajeIva: form.incluyeIva ? (parseFloat(form.porcentajeIva) >= 0 ? parseFloat(form.porcentajeIva) : 19) : 0,
                      esAdicion: Boolean(form.esAdicion),
                      precioAdicion: form.esAdicion ? (Number(form.precioAdicion) || 0) : 0
                    }}
                    prevEntityData={
                      insumo
                        ? {
                          nombre: insumo.nombre || "",
                          descripcion: insumo.descripcion || "",
                          precioUnitario: Number(insumo.precioUnitario ?? insumo.precio ?? 0),
                          unidadMedida: insumo.unidadMedida || "und — unidad",
                          estado: insumo.estado || "Activo",
                          incluyeIva: insumo.incluyeIva ? 1 : 0,
                          porcentajeIva: insumo.incluyeIva ? (parseFloat(insumo.porcentajeIva) >= 0 ? parseFloat(insumo.porcentajeIva) : 19) : 0,
                          esAdicion: Boolean(insumo.esAdicion),
                          precioAdicion: Number(insumo.precioAdicion || 0)
                        }
                        : null
                    }
                    onRestoreEntityData={(restoredEnt) => {
                      if (!restoredEnt || typeof restoredEnt !== "object") return;
                      setForm((prev) => ({
                        ...prev,
                        nombre: isEditing ? prev.nombre : (restoredEnt.nombre ?? prev.nombre),
                        descripcion: restoredEnt.descripcion ?? prev.descripcion,
                        precioUnitario:
                          restoredEnt.precioUnitario !== undefined
                            ? String(restoredEnt.precioUnitario)
                            : prev.precioUnitario,
                        unidadMedida: isEditing ? prev.unidadMedida : (restoredEnt.unidadMedida ?? prev.unidadMedida),
                        estado: restoredEnt.estado || prev.estado
                      }));
                    }}
                    onChange={(data) => {
                      setFichaTecnica(data);
                      if (data?.costoEstimado !== undefined) {
                        setCostoAutoPreparado(data.costoEstimado);
                        if (!data?._isHydrating) {
                          const prevAuto = prevAutoCostRef.current;
                          prevAutoCostRef.current = data.costoEstimado;
                          if (!costoManualPreparado && (!isEditing || (prevAuto !== null && prevAuto !== data.costoEstimado))) {
                            setForm(prev => ({ ...prev, precioUnitario: data.costoEstimado }));
                          }
                        }
                      }
                    }}
                    onSave={(data) => {
                      setFichaTecnica(data);
                      if (isEditing) {
                        fichaSavedDirectlyRef.current = true;
                      }
                      if (data?.costoEstimado !== undefined) {
                        setCostoAutoPreparado(data.costoEstimado);
                        if (!costoManualPreparado) {
                          setForm(prev => ({ ...prev, precioUnitario: data.costoEstimado }));
                        }
                      }
                    }}
                  />
                </div>
              </div>
            )}

            {/* ════ ESTADO GENERAL DEL INSUMO (solo Preparado; Base ya lo tiene en su grilla) ════ */}
            {tipo === "Preparado" && (
              <div>
                <label className={labelCls}>Estado en el Sistema</label>
                <select
                  value={form.estado}
                  onChange={(e) => setForm({ ...form, estado: e.target.value })}
                  className={`${inputCls} cursor-pointer font-medium`}
                >
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
              </div>
            )}

            {/* ════ ADICIÓN E IVA EN 2 COLUMNAS PARA EVITAR SCROLL VERTICAL ════ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {/* ════ SELECCIONABLE PARA UTILIZAR COMO ADICIÓN ════ */}
              <div className={`p-4 rounded-3xl border transition-all ${form.esAdicion || isSalsaItem(form.nombre, form.categoria)
                ? "border-purple-300 dark:border-purple-800/80 bg-purple-50/40 dark:bg-purple-950/20 shadow-xs"
                : "border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40"
                }`}>
                {isSalsaItem(form.nombre, form.categoria) && (
                  <div className="mb-3 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <span className="text-base leading-none">🥫</span>
                    <div className="leading-snug">
                      <strong>Salsa / Aderezo detectado:</strong> Las salsas se configuran automáticamente como adición para el menú ($1.500).
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-colors ${form.esAdicion
                      ? "bg-purple-600 text-white shadow-xs"
                      : "bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                      }`}>
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <span>¿Disponible como adición en el menú?</span>
                        {form.esAdicion && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 uppercase tracking-wider">
                            Adición Activa
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Permite que clientes y cajeros seleccionen este insumo como un extra adicional de pago en productos
                      </p>
                    </div>
                  </div>

                  {/* Switch Toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.esAdicion}
                    onClick={() => setForm(prev => ({ ...prev, esAdicion: !prev.esAdicion }))}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${form.esAdicion ? 'bg-purple-600' : 'bg-gray-300 dark:bg-gray-700'
                      }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${form.esAdicion ? 'translate-x-5' : 'translate-x-0'
                        }`}
                    />
                  </button>
                </div>

                {/* Subformulario dinámico de Adición */}
                {form.esAdicion && (
                  <div className="mt-4 pt-4 border-t border-purple-100 dark:border-purple-900/40 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelCls}>
                          Precio de Venta de la Adición ($) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-purple-600 dark:text-purple-400 font-bold text-sm pointer-events-none">$</span>
                          <NumberInput
                            min="0"
                            step="100"
                            formatThousands={true}
                            required={form.esAdicion}
                            value={form.precioAdicion}
                            onChange={(e) => handleNumberInput("precioAdicion", e.target.value)}
                            onBlur={() => handleBlur("precioAdicion")}
                            className={`${baseInputCls} pl-8 font-bold text-purple-700 dark:text-purple-300 ${touched.precioAdicion && errors.precioAdicion
                              ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                              : touched.precioAdicion && form.precioAdicion !== "" && Number(form.precioAdicion) > 0 && !errors.precioAdicion
                                ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                                : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 focus:ring-2 focus:ring-[#d2414c]"
                              }`}
                            placeholder="Ej. 3500"
                          />
                        </div>
                        {touched.precioAdicion && errors.precioAdicion ? (
                          <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1 animate-in fade-in duration-150">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errors.precioAdicion}</span>
                          </p>
                        ) : touched.precioAdicion && form.precioAdicion !== "" && Number(form.precioAdicion) > 0 && !errors.precioAdicion ? (
                          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium flex items-center gap-1 animate-in fade-in duration-150">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Precio de adición válido</span>
                          </p>
                        ) : null}
                        <p className="text-[11px] text-gray-400 mt-1">Valor extra que se cobrará al agregar esta adición.</p>
                      </div>

                      <div>
                        <label className={labelCls}>
                          Cantidad de Adición a Vender <span className="text-red-500">*</span>
                        </label>
                        <div className="flex gap-2">
                          <NumberInput
                            min="0.01"
                            step="1"
                            allowDecimals={true}
                            required={form.esAdicion}
                            value={form.porcionMinimaCantidad}
                            onChange={(e) => handleNumberInput("porcionMinimaCantidad", e.target.value)}
                            className={`${baseInputCls} w-28 font-bold text-purple-700 dark:text-purple-300 border-gray-200 dark:border-gray-700 dark:bg-gray-800`}
                            placeholder="Ej. 50"
                          />
                          <select
                            value={form.porcionMinimaUnidad || "gr"}
                            onChange={(e) => setForm(prev => ({ ...prev, porcionMinimaUnidad: e.target.value }))}
                            className={`${baseInputCls} flex-1 border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 cursor-pointer`}
                          >
                            <option value="gr">Gramos (gr)</option>
                            <option value="kg">Kilogramos (kg)</option>
                            <option value="ml">Mililitros (ml)</option>
                            <option value="lt">Litros (lt)</option>
                            <option value="und">Unidad (und)</option>
                            <option value="porcion">Porción</option>
                            <option value="paq">Paquete (paq)</option>
                            <option value="otro">Otro</option>
                          </select>
                        </div>
                        <p className="text-[11px] text-gray-400 mt-1">Cantidad que se descuenta del stock por cada adición vendida.</p>
                      </div>

                      <div className="sm:col-span-2">
                        <label className={labelCls}>
                          Ícono o Imagen de la Adición
                        </label>
                        <div className="flex items-center gap-2">
                          {/* Preview */}
                          <div className="w-10 h-10 rounded-xl bg-white dark:bg-gray-900 border-2 border-purple-300 dark:border-purple-700 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                            {form.imagen && (form.imagen.startsWith("http") || form.imagen.startsWith("/")) ? (
                              <img src={form.imagen} alt="Preview" className="w-full h-full object-cover" />
                            ) : (
                              <FoodIcon name={form.imagen || form.nombre} size={22} stroke={1.75} className="text-purple-600 dark:text-purple-400" />
                            )}
                          </div>

                          {/* Input slug / URL */}
                          <input
                            type="text"
                            value={form.imagen}
                            onChange={(e) => setForm({ ...form, imagen: e.target.value })}
                            className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs focus:ring-2 focus:ring-purple-500"
                            placeholder="Slug de ícono (ej. bacon) o URL..."
                          />

                          {/* Botón subir imagen */}
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                            className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 transition shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                            title="Subir imagen"
                          >
                            {uploading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UploadCloud className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">{uploading ? "..." : "Subir"}</span>
                          </button>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleImageFileChange}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Paleta rápida de íconos gastronómicos */}
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        O elige rápidamente un ícono sugerido:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_ADICION_ICONS.map((ic) => {
                          const isSelected = form.imagen === ic.slug;
                          return (
                            <button
                              key={ic.slug}
                              type="button"
                              onClick={() => setForm({ ...form, imagen: ic.slug })}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs transition-all cursor-pointer ${isSelected
                                ? "bg-purple-600 text-white font-bold shadow-xs scale-105"
                                : "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-purple-50 hover:border-purple-300"
                                }`}
                            >
                              <FoodIcon name={ic.slug} size={14} stroke={1.75} />
                              <span>{ic.label}</span>
                              {isSelected && <Check className="w-3 h-3 ml-0.5" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ════ SECCIÓN IVA SELECCIONABLE Y MANUAL (#83) ════ */}
              <div className={`p-4 rounded-3xl border transition-all ${tipo === "Preparado"
                ? "opacity-60 border-gray-200 dark:border-gray-800 bg-gray-100/70 dark:bg-gray-800/30"
                : form.incluyeIva
                  ? "border-blue-300 dark:border-blue-800/80 bg-blue-50/40 dark:bg-blue-950/20 shadow-xs"
                  : "border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40"
                }`}>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-colors ${form.incluyeIva && tipo !== "Preparado"
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                      }`}>
                      <Percent className="w-4 h-4 stroke-[2.5]" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <span>¿Lleva impuesto IVA?</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${tipo === "Preparado"
                          ? "bg-gray-200 dark:bg-gray-700 text-gray-500"
                          : form.incluyeIva
                            ? "bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300"
                            : "bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                          }`}>
                          {tipo === "Preparado"
                            ? "No aplica"
                            : form.incluyeIva
                              ? (Number(form.porcentajeIva) === 0 ? "IVA 0% (Exento)" : `IVA ${form.porcentajeIva}% Activo`)
                              : "Exento de IVA"}
                        </span>
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {tipo === "Preparado"
                          ? "El IVA no es habilitable en insumos preparados, solo en insumos base."
                          : "Indica si este insumo grava IVA y digita el porcentaje de tarifa que le corresponde"}
                      </p>
                    </div>
                  </div>

                  {/* Switch Toggle */}
                  <button
                    type="button"
                    role="switch"
                    disabled={tipo === "Preparado"}
                    aria-checked={tipo !== "Preparado" && form.incluyeIva}
                    onClick={() => {
                      if (tipo === "Preparado") return;
                      setForm(prev => ({
                        ...prev,
                        incluyeIva: !prev.incluyeIva,
                        porcentajeIva: !prev.incluyeIva ? (prev.porcentajeIva && prev.porcentajeIva !== "0" ? prev.porcentajeIva : "19") : "0"
                      }));
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${tipo === "Preparado"
                      ? "bg-gray-300 dark:bg-gray-700 cursor-not-allowed"
                      : form.incluyeIva
                        ? "bg-blue-600 cursor-pointer"
                        : "bg-gray-300 dark:bg-gray-700 cursor-pointer"
                      }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${tipo !== "Preparado" && form.incluyeIva ? 'translate-x-5' : 'translate-x-0'
                        }`}
                    />
                  </button>
                </div>

                {/* Subformulario de Tarifa Manual de IVA */}
                {tipo !== "Preparado" && form.incluyeIva && (
                  <div className="mt-4 pt-4 border-t border-blue-100 dark:border-blue-900/40 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                      <div>
                        <label className={labelCls}>
                          Porcentaje de IVA Manual (%) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Percent className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <NumberInput
                            min="0"
                            max="100"
                            step="1"
                            value={form.porcentajeIva}
                            onChange={(e) => handleNumberInput("porcentajeIva", e.target.value)}
                            className={`${baseInputCls} pl-9 font-bold text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 focus:ring-2 focus:ring-blue-400`}
                            placeholder="19"
                          />
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                          Digita cualquier tarifa manual aplicable al insumo (ej. 19, 5, 8 ó 0).
                        </p>
                      </div>

                      {/* Botones de selección rápida de tarifas comunes */}
                      <div>
                        <label className={labelCls}>Tarifas comunes sugeridas</label>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { val: "19", label: "19% (General)" },
                            { val: "5", label: "5% (Reducido)" },
                            { val: "8", label: "8% (Consumo)" },
                            { val: "0", label: "0% (Exento)" }
                          ].map(tarifa => {
                            const isSelected = String(form.porcentajeIva) === tarifa.val;
                            return (
                              <button
                                key={tarifa.val}
                                type="button"
                                onClick={() => setForm(prev => ({ ...prev, porcentajeIva: tarifa.val }))}
                                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${isSelected
                                  ? "bg-blue-600 text-white shadow-xs font-bold scale-105"
                                  : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-blue-50 hover:border-blue-300"
                                  }`}
                              >
                                {tarifa.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Cálculo previo en vivo */}
                    {Number(form.precioUnitario) > 0 && (
                      <div className="p-3 bg-white dark:bg-gray-800/80 rounded-2xl border border-blue-200/60 dark:border-blue-900/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-gray-600 dark:text-gray-300 font-medium">
                          Precio base: <strong className="text-gray-900 dark:text-gray-100">${Number(form.precioUnitario).toLocaleString("es-CO")}</strong>
                        </span>
                        <span className="text-blue-600 dark:text-blue-400 font-bold">
                          + IVA ({Number(form.porcentajeIva) || 0}%): +${Math.round(Number(form.precioUnitario) * ((Number(form.porcentajeIva) || 0) / 100)).toLocaleString("es-CO")}
                        </span>
                        <span className="text-gray-900 dark:text-gray-100 font-extrabold bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-xl border border-blue-200 dark:border-blue-800">
                          Total unitario: ${Math.round(Number(form.precioUnitario) * (1 + ((Number(form.porcentajeIva) || 0) / 100))).toLocaleString("es-CO")}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Modal Sticky Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 bg-gray-50 dark:bg-gray-800/80 border-t border-gray-100 dark:border-gray-800 shrink-0">
            <button
              type="button"
              onClick={handleClose}
              className="px-5 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-700/60 rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`px-6 py-2.5 text-sm font-bold text-white rounded-xl transition-all shadow-md flex items-center gap-2 ${isSubmitting ? 'bg-gray-400 cursor-not-allowed opacity-70' : 'bg-[#d2414c] hover:bg-[#bf3742] hover:shadow-lg cursor-pointer'}`}
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : tipo === "Preparado" ? (
                <FlaskConical className="w-4 h-4" />
              ) : (
                <Package className="w-4 h-4" />
              )}
              <span>{isSubmitting ? 'Guardando...' : isEditing ? "Guardar Cambios" : tipo === "Preparado" ? "Crear Insumo Preparado" : "Crear Insumo"}</span>
            </button>
          </div>
        </form>
    </ModalOrPageView>
  );
}

export default InsumoModal;

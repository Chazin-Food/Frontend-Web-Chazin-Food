import { useState, useEffect, useRef } from "react";
import { X, Boxes, UploadCloud, Loader2, AlertCircle, CheckCircle2, Sparkles, Image as ImageIcon } from "lucide-react";
import { uploadImageToCloudinary } from "@/shared/servicios/cloudinaryService";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";
import { useNotifications } from "@/shared/hooks/useNotifications";

const inputCls = "w-full px-3.5 py-2.5 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 rounded-xl focus:ring-2 focus:ring-[#d2414c] focus:border-transparent transition-colors text-sm outline-none";
const labelCls = "block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5";

// Opciones de íconos curadas para insumos y materia prima (12 opciones = 3 filas x 4 columnas)
const INSUMO_CATEGORY_ICONS = [
  { slug: "bread", label: "Panes y Masas" },
  { slug: "meat", label: "Carnes y Proteínas" },
  { slug: "cheese", label: "Lácteos y Quesos" },
  { slug: "salad", label: "Verduras Frescas" },
  { slug: "sauce", label: "Salsas y Aderezos" },
  { slug: "bottle", label: "Bebidas y Líquidos" },
  { slug: "sausage", label: "Embutidos" },
  { slug: "bacon", label: "Tocinetas y Grasas" },
  { slug: "pepper", label: "Condimentos" },
  { slug: "egg", label: "Huevos y Bases" },
  { slug: "takeout", label: "Empaques / Cajas" },
  { slug: "kitchen", label: "Insumos Generales" }
];

export function CategoriaInsumoModal({ isOpen, onClose, onSave, categoria = null }) {
  const isEditing = !!categoria;
  const insumosCount = Number(categoria?.insumosCount ?? categoria?.cantidad ?? (categoria?.insumos?.length || 0));
  const tieneInsumos = isEditing && insumosCount > 0;
  const { warning, error: notifyError } = useNotifications();
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [icon, setIcon] = useState("bread");
  const [estado, setEstado] = useState("Activo");
  const [activeTab, setActiveTab] = useState("icons"); // "icons" | "image"
  const [userSelectedIcon, setUserSelectedIcon] = useState(false);

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);

  const [uploading, setUploading] = useState(false);
  const submittingRef = useRef(false);
  const [fileToUpload, setFileToUpload] = useState(null);
  const [previewIcon, setPreviewIcon] = useState("bread");
  const fileInputRef = useRef(null);

  const validateField = (name, value) => {
    switch (name) {
      case "nombre": {
        const val = (value || "").trim();
        if (!val) {
          return "El nombre de la categoría es obligatorio.";
        }
        if (val.length < 2) {
          return "El nombre debe tener al menos 2 caracteres.";
        }
        if (val.length > 50) {
          return "El nombre no puede superar los 50 caracteres.";
        }
        if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/.test(val)) {
          return "El nombre solo puede contener letras y espacios.";
        }
        return null;
      }
      case "descripcion": {
        const val = value || "";
        if (val.length > 200) {
          return "La descripción no puede superar los 200 caracteres.";
        }
        return null;
      }
      default:
        return null;
    }
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const val = field === "nombre" ? nombre : descripcion;
    const err = validateField(field, val);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  // Autodetección inteligente de ícono de insumo según el texto escrito
  const detectIconFromName = (text) => {
    const t = String(text || "").toLowerCase();
    if (t.includes("pan") || t.includes("masa") || t.includes("harina")) return "bread";
    if (t.includes("carne") || t.includes("res") || t.includes("pollo") || t.includes("cerdo") || t.includes("prote")) return "meat";
    if (t.includes("queso") || t.includes("lacteo") || t.includes("cheddar") || t.includes("mozzarella") || t.includes("leche") || t.includes("mantequilla")) return "cheese";
    if (t.includes("verdur") || t.includes("vegetal") || t.includes("lechuga") || t.includes("tomate") || t.includes("cebolla") || t.includes("papa") || t.includes("aguacate")) return "salad";
    if (t.includes("salsa") || t.includes("aderezo") || t.includes("mayonesa") || t.includes("mostaza") || t.includes("tartara")) return "sauce";
    if (t.includes("bebida") || t.includes("gaseosa") || t.includes("agua") || t.includes("jugo") || t.includes("refresco")) return "bottle";
    if (t.includes("salchicha") || t.includes("embutido") || t.includes("chorizo")) return "sausage";
    if (t.includes("tocineta") || t.includes("tocino") || t.includes("grasa") || t.includes("aceite")) return "bacon";
    if (t.includes("condimento") || t.includes("especia") || t.includes("pimienta") || t.includes("sal") || t.includes("oregano")) return "pepper";
    if (t.includes("huevo") || t.includes("huevos")) return "egg";
    if (t.includes("empaque") || t.includes("desechable") || t.includes("caja") || t.includes("vaso") || t.includes("bolsa") || t.includes("servilleta")) return "takeout";
    return null;
  };

  const handleChange = (field, val) => {
    let cleanVal = val;
    if (field === "nombre") {
      cleanVal = val.replace(/[0-9]/g, "");
      setNombre(cleanVal);

      // Si el usuario no ha forzado un ícono manualmente y no tiene foto subida, sugerir ícono automático
      if (!userSelectedIcon && !fileToUpload && activeTab === "icons") {
        const detected = detectIconFromName(cleanVal);
        if (detected) {
          setIcon(detected);
          setPreviewIcon(detected);
        }
      }
    }
    if (field === "descripcion") setDescripcion(cleanVal);
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, cleanVal);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  const handleCancelOrClose = () => {
    setFileToUpload(null);
    setPreviewIcon("bread");
    setErrors({});
    setTouched({});
    setSubmitted(false);
    setUserSelectedIcon(false);
    onClose();
  };

  useEffect(() => {
    setFileToUpload(null);
    setErrors({});
    setTouched({});
    setSubmitted(false);
    setUserSelectedIcon(false);

    if (categoria) {
      setNombre(categoria.nombre || "");
      setDescripcion(categoria.descripcion || "");
      const currentIcon = categoria.icon || detectIconFromName(categoria.nombre) || "bread";
      setIcon(currentIcon);
      setPreviewIcon(currentIcon);
      setEstado(categoria.estado === 1 || categoria.estado === "Activo" ? "Activo" : "Inactivo");

      if (typeof currentIcon === "string" && (currentIcon.startsWith("http") || currentIcon.startsWith("/") || currentIcon.startsWith("blob:"))) {
        setActiveTab("image");
      } else {
        setActiveTab("icons");
      }
    } else {
      setNombre("");
      setDescripcion("");
      setIcon("bread");
      setPreviewIcon("bread");
      setEstado("Activo");
      setActiveTab("icons");
    }
  }, [categoria, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || uploading) return;
    setSubmitted(true);
    const errNombre = validateField("nombre", nombre);
    const errDesc = validateField("descripcion", descripcion);
    const errs = {};
    if (errNombre) errs.nombre = errNombre;
    if (errDesc) errs.descripcion = errDesc;
    setErrors(errs);
    setTouched({ nombre: true, descripcion: true });

    if (Object.keys(errs).length > 0) {
      return;
    }

    submittingRef.current = true;
    try {
      setUploading(true);
      let finalIcon = icon || "bread";

      // SUBIDA DIFERIDA: Solo sube a Cloudinary al momento de confirmar el formulario
      if (fileToUpload) {
        finalIcon = await uploadImageToCloudinary(fileToUpload);
      } else if (activeTab === "icons") {
        finalIcon = icon || "bread";
      }

      await onSave({
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        icon: finalIcon,
        estado
      });
      handleCancelOrClose();
    } catch (err) {
      console.error("Error al guardar categoría de insumos:", err);
      const rawMsg = err.response?.data?.message || err.message || "";
      const friendlyMsg = rawMsg.toLowerCase().includes("unique") || rawMsg.toLowerCase().includes("duplicad")
        ? "Ya existe una categoría registrada con este nombre."
        : rawMsg || "No se pudo procesar la solicitud en este momento.";
      notifyError("Atención", friendlyMsg);
    } finally {
      submittingRef.current = false;
      setUploading(false);
    }
  };

  const handleImageSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      warning("Formato no válido", "El archivo seleccionado debe ser una imagen (JPG, PNG, WEBP).");
      return;
    }

    const maxSizeInBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeInBytes) {
      warning("Tamaño excedido", "La imagen no debe superar los 5 MB de tamaño.");
      return;
    }

    setFileToUpload(file);
    const localUrl = URL.createObjectURL(file);
    setPreviewIcon(localUrl);
    setIcon(localUrl);
    setActiveTab("image");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = () => {
    setFileToUpload(null);
    setIcon("bread");
    setPreviewIcon("bread");
    setActiveTab("icons");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const isCustomImage = Boolean(
    previewIcon &&
    typeof previewIcon === "string" &&
    (previewIcon.startsWith("http") || previewIcon.startsWith("/") || previewIcon.startsWith("blob:"))
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancelOrClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm"
    >
      {/* Contenedor Modal: Amplio Horizontalmente, Altura Baja Cómoda y Esquinas Bien Redondeadas (rounded-[32px]) */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-[32px] shadow-2xl shadow-black/30 w-full max-w-4xl max-h-[94dvh] overflow-hidden border border-gray-100 dark:border-gray-800 flex flex-col transition-all">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between px-4 sm:px-7 py-3.5 sm:py-4 border-b border-gray-100 dark:border-gray-800 shrink-0 bg-gray-50/50 dark:bg-gray-850/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-950/60 text-[#d2414c] flex items-center justify-center border border-red-100 dark:border-red-900/40 shadow-xs">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-gray-900 dark:text-gray-100 leading-tight">
                {isEditing ? "Editar Categoría de Insumos" : "Nueva Categoría de Insumos"}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Configura la información y el estilo visual de tu categoría de insumos y materia prima
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelOrClose}
            aria-label="Cerrar modal"
            className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulario en 2 Columnas Horizontales Equilibradas con scroll responsivo */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0" noValidate>
          <div className="p-4 sm:p-7 grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-8 items-start flex-1 overflow-y-auto custom-modal-scrollbar">
            
            {/* COLUMNA IZQUIERDA (5 columnas): Datos de la Categoría y Vista Previa */}
            <div className="md:col-span-5 space-y-4">
              {/* Tarjeta de Vista Previa en Vivo */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-red-50/70 via-amber-50/40 to-gray-50 dark:from-red-950/20 dark:via-gray-800/60 dark:to-gray-800/40 border border-red-100/90 dark:border-gray-800 flex items-center gap-3.5 shadow-2xs">
                <div className="w-13 h-13 rounded-2xl bg-white dark:bg-gray-800 shadow-sm border border-gray-200/80 dark:border-gray-700 flex items-center justify-center shrink-0 overflow-hidden">
                  {isCustomImage ? (
                    <img src={previewIcon} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <FoodIcon name={previewIcon || icon || "bread"} size={28} className="text-[#d2414c]" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-black text-gray-900 dark:text-gray-100 truncate">
                      {nombre.trim() || "Nombre de Categoría"}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      estado === "Activo"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        : "bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-400 border border-gray-300 dark:border-gray-700"
                    }`}>
                      {estado}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                    {descripcion.trim() || "Vista previa de la categoría de insumos"}
                  </p>
                </div>
              </div>

              {/* Campo Nombre */}
              <div>
                <label className={labelCls}>
                  Nombre de la Categoría {tieneInsumos ? <span className="text-amber-600 dark:text-amber-400 font-normal normal-case">(Inmutable: tiene {insumosCount} insumo{insumosCount === 1 ? "" : "s"} asociado{insumosCount === 1 ? "" : "s"})</span> : <span className="text-red-500">*</span>}
                </label>
                <input
                  type="text"
                  value={nombre}
                  disabled={tieneInsumos}
                  onBlur={() => handleBlur("nombre")}
                  onKeyDown={(e) => {
                    if (/^[0-9]$/.test(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => handleChange("nombre", e.target.value)}
                  className={`${inputCls} ${
                    tieneInsumos
                      ? "bg-gray-100 dark:bg-gray-800/80 text-gray-500 dark:text-gray-400 cursor-not-allowed border-gray-200 dark:border-gray-700"
                      : (touched.nombre || submitted || nombre.length > 0) && errors.nombre
                      ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                      : (touched.nombre || submitted || nombre.length > 0) && !errors.nombre && nombre.trim().length >= 2
                      ? "border-emerald-500/80 bg-emerald-50/15 text-gray-900 dark:text-gray-100 focus:ring-emerald-400"
                      : ""
                  }`}
                  placeholder="Ej. Panes, Carnes, Verduras, Salsas..."
                />
                {(touched.nombre || submitted || nombre.length > 0) && errors.nombre ? (
                  <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium animate-in fade-in duration-150">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errors.nombre}</span>
                  </p>
                ) : nombre.trim().length >= 2 && !errors.nombre ? (
                  <p className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium animate-in fade-in duration-150">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Nombre válido</span>
                  </p>
                ) : null}
              </div>

              {/* Campo Descripción */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className={labelCls}>Descripción (Opcional)</label>
                  <span className={`text-[10px] ${descripcion.length > 200 ? "text-red-500 font-bold" : "text-gray-400"}`}>
                    {descripcion.length}/200
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={descripcion}
                  onBlur={() => handleBlur("descripcion")}
                  onChange={(e) => handleChange("descripcion", e.target.value)}
                  className={`${inputCls} resize-none ${
                    (touched.descripcion || submitted) && errors.descripcion
                      ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                      : ""
                  }`}
                  placeholder="Breve detalle sobre los insumos de esta categoría..."
                />
              </div>

              {/* Campo Estado */}
              <div>
                <label className={labelCls}>
                  Estado de la Categoría <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEstado("Activo")}
                    className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                      estado === "Activo"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 ring-2 ring-emerald-400/30"
                        : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:border-gray-300"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Activo</span>
                  </button>
                  <button
                    type="button"
                    disabled={tieneInsumos}
                    title={tieneInsumos ? "No se puede inactivar porque esta categoría tiene insumos asociados" : "Inactivar categoría"}
                    onClick={() => {
                      if (tieneInsumos) {
                        warning("Acción bloqueada", "No se puede inactivar la categoría porque tiene insumos asociados.");
                        return;
                      }
                      setEstado("Inactivo");
                    }}
                    className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all ${
                      tieneInsumos
                        ? "opacity-50 cursor-not-allowed border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 text-gray-400"
                        : estado === "Inactivo"
                        ? "border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300 ring-2 ring-rose-400/30 cursor-pointer"
                        : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:border-gray-300 cursor-pointer"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Inactivo</span>
                  </button>
                </div>
                {tieneInsumos && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5 font-medium">
                    Esta categoría tiene {insumosCount} insumo{insumosCount === 1 ? "" : "s"} asociado{insumosCount === 1 ? "" : "s"}: no se puede editar su nombre ni inactivar.
                  </p>
                )}
              </div>
            </div>

            {/* COLUMNA DERECHA (7 columnas): Selector Visual de Íconos / Foto de Insumos */}
            <div className="md:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <label className={labelCls}>Ícono o Foto de la Categoría</label>
                {isCustomImage && (
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="text-xs font-bold text-red-500 hover:text-red-600 cursor-pointer transition-colors"
                  >
                    Restablecer a ícono
                  </button>
                )}
              </div>

              {/* Selector de Pestañas: Ícono vs Imagen */}
              <div className="flex rounded-2xl bg-gray-100 dark:bg-gray-800 p-1 border border-gray-200/80 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("icons");
                    if (fileToUpload) setFileToUpload(null);
                    if (isCustomImage) {
                      setPreviewIcon(icon && !icon.includes("/") ? icon : "bread");
                    }
                  }}
                  className={`flex-1 py-2 px-2 text-[11px] sm:text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer ${
                    activeTab === "icons"
                      ? "bg-white dark:bg-gray-700 text-[#d2414c] shadow-xs"
                      : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Íconos de Insumos</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("image")}
                  className={`flex-1 py-2 px-2 text-[11px] sm:text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer ${
                    activeTab === "image"
                      ? "bg-white dark:bg-gray-700 text-[#d2414c] shadow-xs"
                      : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Subir Foto de Insumos</span>
                </button>
              </div>

              {/* Pestaña 1: Cuadrícula Completa de 12 Íconos de Insumos (3 filas x 4 columnas) con tamaño original y SIN SCROLL */}
              {activeTab === "icons" && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {INSUMO_CATEGORY_ICONS.map((opt) => {
                    const isSelected = !isCustomImage && icon === opt.slug;
                    return (
                      <button
                        key={opt.slug}
                        type="button"
                        onClick={() => {
                          setFileToUpload(null);
                          setIcon(opt.slug);
                          setPreviewIcon(opt.slug);
                          setUserSelectedIcon(true);
                        }}
                        className={`p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all text-center cursor-pointer ${
                          isSelected
                            ? "border-[#d2414c] bg-red-50/90 dark:bg-red-950/50 text-[#d2414c] shadow-xs ring-2 ring-red-400/30"
                            : "border-gray-200/90 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50/80"
                        }`}
                      >
                        <div className="w-8 h-8 rounded-xl flex items-center justify-center">
                          <FoodIcon
                            name={opt.slug}
                            size={22}
                            className={isSelected ? "text-[#d2414c]" : "text-gray-600 dark:text-gray-300"}
                          />
                        </div>
                        <span className="text-[11px] font-bold leading-tight truncate w-full text-center">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Pestaña 2: Subida de Foto */}
              {activeTab === "image" && (
                <div className="pt-1">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleImageSelected}
                  />
                  {isCustomImage ? (
                    <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                      <div className="w-16 h-16 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 shrink-0 bg-white shadow-xs">
                        <img src={previewIcon} alt="Preview" className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate">
                          {fileToUpload ? fileToUpload.name : "Foto personalizada de categoría"}
                        </p>
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 mt-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Lista para guardar
                        </p>
                        <div className="flex items-center gap-3 mt-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                          >
                            Cambiar foto
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="text-xs font-bold text-red-500 hover:text-red-700 cursor-pointer"
                          >
                            Quitar foto
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-gray-300 dark:border-gray-700 hover:border-red-400 dark:hover:border-red-500 rounded-2xl p-8 text-center cursor-pointer transition-all bg-gray-50/50 dark:bg-gray-800/40 hover:bg-red-50/20 group"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/60 text-[#d2414c] flex items-center justify-center mx-auto mb-2 group-hover:scale-105 transition-transform shadow-xs">
                        {uploading ? <Loader2 className="w-6 h-6 animate-spin" /> : <UploadCloud className="w-6 h-6" />}
                      </div>
                      <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        {uploading ? "Subiendo foto a Cloudinary..." : "Haz clic para subir una foto desde tu equipo"}
                      </p>
                      <p className="text-[11px] text-gray-400 mt-1">
                        Formatos permitidos: JPG, PNG, WEBP (Hasta 5MB)
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>

          {/* Footer Acciones con Bordes Redondeados */}
          <div className="flex flex-wrap justify-end gap-2.5 sm:gap-3 px-4 sm:px-7 py-3.5 sm:py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/40 dark:bg-gray-850/40 shrink-0">
            <button
              type="button"
              onClick={handleCancelOrClose}
              className="px-5 py-2.5 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-6 py-2.5 text-xs font-bold text-white bg-[#d2414c] hover:bg-[#bf3742] rounded-xl transition-all shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer flex items-center gap-2"
            >
              {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isEditing ? "Guardar Cambios" : "Crear Categoría"}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}

export default CategoriaInsumoModal;

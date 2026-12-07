import { useState, useEffect, useRef } from "react";
import { X, Plus, Edit, Trash2, Save, Image as ImageIcon, Sparkles, UploadCloud, Loader2, AlertCircle } from "lucide-react";
import { adicionesService } from "../../servicios/adicionesService";
import { useToast } from "@/shared/context/ToastContext";
import { useConfirm } from "@/shared/context/ConfirmContext";
import { getAdditionEmoji, FOOD_EMOJI_LIST } from "@/shared/utils/foodEmojiUtils";
import { FoodIcon, FoodIconBadge, AVAILABLE_FOOD_SLUGS } from "@/shared/components/ui/FoodIcon";
import { NumberInput } from "@/shared/components/ui/NumberInput";
import { uploadImageToCloudinary, deleteImageFromCloudinary } from "@/shared/servicios/cloudinaryService";
import { validateTexto, validateMoneda, validateRequerido } from "@/shared/utils/validationUtils";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import { ADICION_UNIT_OPTIONS, normalizeUnit } from "@/shared/utils/unitUtils";

export function AdicionesModal({ isOpen, onClose, insumos = [], onSaved, asPageView = false }) {
  const toast = useToast();
  const { confirm } = useConfirm();
  const [adiciones, setAdiciones] = useState([]);
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    id: null,
    nombre: "",
    idInsumo: "",
    precio: "",
    porcionMinimaCantidad: "",
    porcionMinimaUnidad: "gr",
    estado: "Activo",
    descripcion: "",
    imagen: "",
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const [isEditing, setIsEditing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const submittingRef = useRef(false);
  const [fileToUpload, setFileToUpload] = useState(null);
  const fileInputRef = useRef(null);

  const resetFormState = () => {
    setFileToUpload(null);
    setIsEditing(false);
    setShowForm(false);
    setFormData({
      id: null,
      nombre: "",
      idInsumo: "",
      precio: "",
      porcionMinimaCantidad: "",
      porcionMinimaUnidad: "gr",
      estado: "Activo",
      descripcion: "",
      imagen: "",
    });
    setErrors({});
    setTouched({});
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCloseModal = () => {
    resetFormState();
    onClose();
  };

  const handleCancelForm = () => {
    resetFormState();
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        handleCloseModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      resetFormState();
      loadAdiciones();
    }
  }, [isOpen]);

  const loadAdiciones = async () => {
    setLoading(true);
    try {
      const data = await adicionesService.getAdiciones();
      setAdiciones(data);
    } catch (err) {
      console.error(err);
      toast.error("Error", "No se pudieron cargar las adiciones");
    } finally {
      setLoading(false);
    }
  };

  const validateField = (field, val, currentForm = formData) => {
    let err = "";
    if (field === "nombre") {
      const res = validateTexto(val, "nombre de la adición", { min: 2, max: 60 });
      if (!res.isValid) err = res.error;
    } else if (field === "idInsumo") {
      const res = validateRequerido(val, "Insumo base");
      if (!res.isValid) err = res.error;
    } else if (field === "precio") {
      const res = validateMoneda(val, "precio", { allowZero: false });
      if (!res.isValid) err = res.error;
    }
    return err;
  };

  const handleCreateNew = () => {
    setFileToUpload(null);
    setIsEditing(false);
    const initialInsumo = insumos && insumos.length > 0 ? insumos[0] : null;
    const initialInsumoId = initialInsumo ? (initialInsumo.id || initialInsumo.idInsumo) : "";
    setFormData({
      id: null,
      nombre: "",
      idInsumo: initialInsumoId,
      precio: "",
      porcionMinimaCantidad: initialInsumo?.porcionMinimaCantidad ?? "",
      porcionMinimaUnidad: initialInsumo?.porcionMinimaUnidad || initialInsumo?.unidadMedida || "gr",
      estado: "Activo",
      descripcion: "",
      imagen: "bacon",
    });
    setErrors({});
    setTouched({});
    setShowForm(true);
  };

  const handleEdit = (adicion) => {
    setFileToUpload(null);
    setIsEditing(true);
    const isAct = !(adicion.estado === 0 || adicion.estado === "0" || String(adicion.estado || "").toLowerCase() === "inactivo");
    setFormData({
      id: adicion.idAdicion,
      nombre: adicion.nombre,
      idInsumo: adicion.idInsumo,
      precio: adicion.precio,
      porcionMinimaCantidad: adicion.porcionMinimaCantidad ?? "",
      porcionMinimaUnidad: adicion.porcionMinimaUnidad || adicion.unidadMedida || "gr",
      estado: isAct ? "Activo" : "Inactivo",
      descripcion: adicion.descripcion || "",
      imagen: adicion.imagen || getAdditionEmoji(adicion.nombre, ""),
    });
    setErrors({});
    setTouched({});
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      const isConfirmed = await confirm({
        title: "¿Eliminar adición?",
        message: "¿Estás seguro de que deseas desactivar esta adición?",
        type: "danger",
        confirmText: "Eliminar",
        cancelText: "Cancelar"
      });
      if (isConfirmed) {
        try {
          await adicionesService.deleteAdicion(id);
          toast.success("Topping deshabilitado", "El topping / adición fue deshabilitado correctamente");
          await loadAdiciones();
          onSaved?.();
        } catch (err) {
          console.error(err);
          toast.error("Error", err.message || "Error al eliminar el topping");
        }
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handleImageSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Archivo inválido", "El archivo debe ser una imagen (JPG, PNG, WEBP).");
      return;
    }

    const maxSizeInBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeInBytes) {
      toast.error("Archivo pesado", "La imagen no debe superar los 5 MB de tamaño.");
      return;
    }

    setFileToUpload(file);
    const localUrl = URL.createObjectURL(file);
    setFormData((prev) => ({ ...prev, imagen: localUrl }));

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClearImage = () => {
    setFileToUpload(null);
    setFormData((prev) => ({ ...prev, imagen: "" }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSelectEmoji = (emoji) => {
    setFileToUpload(null);
    setFormData((prev) => ({ ...prev, imagen: emoji }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || uploading) return;
    setTouched({ nombre: true, idInsumo: true, precio: true });

    const nombreErr = validateField("nombre", formData.nombre);
    const insumoErr = validateField("idInsumo", formData.idInsumo);
    const precioErr = validateField("precio", formData.precio);

    const newErrors = {};
    if (nombreErr) newErrors.nombre = nombreErr;
    if (insumoErr) newErrors.idInsumo = insumoErr;
    if (precioErr) newErrors.precio = precioErr;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error("Campos requeridos", Object.values(newErrors)[0]);
      return;
    }

    submittingRef.current = true;
    try {
      setUploading(true);
      let finalImageUrl = formData.imagen;

      // SUBIDA DIFERIDA: Si se seleccionó archivo local, subirlo a Cloudinary ahora
      if (fileToUpload) {
        finalImageUrl = await uploadImageToCloudinary(fileToUpload);
      } else if (finalImageUrl && finalImageUrl.startsWith("blob:")) {
        finalImageUrl = getAdditionEmoji(formData.nombre, "");
      }

      const payload = {
        ...formData,
        idInsumo: Number(formData.idInsumo),
        precio: Number(formData.precio),
        porcionMinimaCantidad: formData.porcionMinimaCantidad !== "" && formData.porcionMinimaCantidad !== null
          ? Number(formData.porcionMinimaCantidad)
          : null,
        porcionMinimaUnidad: formData.porcionMinimaUnidad || null,
        estado: formData.estado || "Activo",
        imagen: finalImageUrl || getAdditionEmoji(formData.nombre, "")
      };

      if (isEditing) {
        await adicionesService.updateAdicion(formData.id, payload);
        toast.success("Topping actualizado", "Los cambios del topping / adición se guardaron correctamente");
      } else {
        await adicionesService.createAdicion(payload);
        toast.success("Topping creado", "El topping / adición se creó exitosamente");
      }

      resetFormState();
      await loadAdiciones();
      onSaved?.();
    } catch (err) {
      console.error(err);
      toast.error("Error al guardar", err.message || "No se pudo guardar la adición");
    } finally {
      submittingRef.current = false;
      setUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={handleCloseModal}
      backLabel="Volver a Gestión de Insumos"
      pageMaxWidthClass="max-w-5xl"
      backdropOnClick={(e) => {
        if (e.target === e.currentTarget) handleCloseModal();
      }}
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
      cardClassName="relative bg-white dark:bg-gray-900 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
    >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
              Gestión de Toppings y Adiciones
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Crea, edita precios, íconos y detalles de los toppings disponibles para el menú y el POS
            </p>
          </div>
          <button
            onClick={handleCloseModal}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {showForm ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Nombre Adición *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.nombre}
                    onChange={(e) => {
                      const newNombre = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        nombre: newNombre,
                        imagen: prev.imagen && prev.imagen.length > 2 ? prev.imagen : getAdditionEmoji(newNombre, prev.imagen)
                      }));
                      setTouched((prev) => ({ ...prev, nombre: true }));
                      const err = validateField("nombre", newNombre);
                      setErrors((prev) => ({ ...prev, nombre: err }));
                    }}
                    onBlur={() => {
                      setTouched((prev) => ({ ...prev, nombre: true }));
                      const err = validateField("nombre", formData.nombre);
                      setErrors((prev) => ({ ...prev, nombre: err }));
                    }}
                    className={`w-full px-4 py-2.5 rounded-xl text-sm transition-all duration-150 outline-none ${
                      touched.nombre && errors.nombre
                        ? "border border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                        : "bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-[#e5636b]/40 focus:border-[#d2414c]"
                    }`}
                    placeholder="Ej. Tocineta Extra"
                  />
                  {touched.nombre && errors.nombre && (
                    <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1 animate-in fade-in duration-150">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errors.nombre}</span>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Insumo Base *
                  </label>
                  <select
                    required
                    disabled={isEditing}
                    value={formData.idInsumo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData({ ...formData, idInsumo: val });
                      setTouched((prev) => ({ ...prev, idInsumo: true }));
                      const err = validateField("idInsumo", val);
                      setErrors((prev) => ({ ...prev, idInsumo: err }));
                    }}
                    onBlur={() => {
                      setTouched((prev) => ({ ...prev, idInsumo: true }));
                      const err = validateField("idInsumo", formData.idInsumo);
                      setErrors((prev) => ({ ...prev, idInsumo: err }));
                    }}
                    className={`w-full px-4 py-2.5 rounded-xl text-sm transition-all duration-150 outline-none ${
                      isEditing ? "opacity-70 cursor-not-allowed bg-gray-100 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700" : "cursor-pointer"
                    } ${
                      !isEditing && touched.idInsumo && errors.idInsumo
                        ? "border border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                        : !isEditing
                        ? "bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-[#e5636b]/40 focus:border-[#d2414c]"
                        : ""
                    }`}
                  >
                    <option value="">Selecciona un insumo...</option>
                    {insumos.map((i) => (
                      <option key={i.id || i.idInsumo} value={i.id || i.idInsumo}>
                        {i.nombre}
                      </option>
                    ))}
                  </select>
                  {touched.idInsumo && errors.idInsumo && (
                    <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1 animate-in fade-in duration-150">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errors.idInsumo}</span>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Precio ($ COP) *
                  </label>
                  <NumberInput
                    required
                    min="0"
                    step={500}
                    formatThousands={true}
                    value={formData.precio}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData({ ...formData, precio: val });
                      setTouched((prev) => ({ ...prev, precio: true }));
                      const err = validateField("precio", val);
                      setErrors((prev) => ({ ...prev, precio: err }));
                    }}
                    onBlur={() => {
                      setTouched((prev) => ({ ...prev, precio: true }));
                      const err = validateField("precio", formData.precio);
                      setErrors((prev) => ({ ...prev, precio: err }));
                    }}
                    className={`w-full px-4 py-2.5 rounded-xl text-sm transition-all duration-150 outline-none font-bold ${
                      touched.precio && errors.precio
                        ? "border border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                        : "bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-[#e5636b]/40 focus:border-[#d2414c]"
                    }`}
                    placeholder="Ej. 3.500"
                  />
                  {touched.precio && errors.precio && (
                    <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1 animate-in fade-in duration-150">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errors.precio}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Porción por Adición y Unidad
                  </label>
                  <div className="flex gap-2">
                    <NumberInput
                      min="0"
                      step={1}
                      value={formData.porcionMinimaCantidad}
                      onChange={(e) => setFormData({ ...formData, porcionMinimaCantidad: e.target.value })}
                      className="flex-1 px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#e5636b]/40 focus:border-[#d2414c]"
                      placeholder="Ej. 30"
                    />
                    <select
                      value={normalizeUnit(formData.porcionMinimaUnidad, "gr")}
                      onChange={(e) => setFormData({ ...formData, porcionMinimaUnidad: e.target.value })}
                      className="w-32 px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold cursor-pointer outline-none focus:ring-2 focus:ring-[#e5636b]/40 focus:border-[#d2414c]"
                    >
                      {ADICION_UNIT_OPTIONS.map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Estado en Menú y POS
                  </label>
                  <select
                    value={formData.estado}
                    onChange={(e) => setFormData({ ...formData, estado: e.target.value })}
                    className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold cursor-pointer outline-none focus:ring-2 focus:ring-[#e5636b]/40 focus:border-[#d2414c]"
                  >
                    <option value="Activo">Activo (Disponible)</option>
                    <option value="Inactivo">Inactivo (Oculto)</option>
                  </select>
                </div>

                {/* Emoji / Imagen selector with visual preview */}
                <div className="md:col-span-2 space-y-2 p-3.5 rounded-2xl bg-[#faf8f8] dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#e5636b]" />
                      <span>Ícono o Imagen de la Adición</span>
                    </label>
                    <span className="text-xs text-gray-500">Selecciona un ícono o pega una URL</span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    {/* Live Preview Avatar */}
                    <div className="w-14 h-14 rounded-2xl bg-white dark:bg-gray-900 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                      {formData.imagen && (formData.imagen.startsWith("http") || formData.imagen.startsWith("/")) ? (
                        <img src={formData.imagen} alt="Preview" className="w-full h-full object-cover" />
                      ) : (
                        <FoodIcon name={formData.imagen || formData.nombre} size={28} stroke={1.75} className="text-[#d2414c] dark:text-rose-300" />
                      )}
                    </div>

                    <div className="flex-1 w-full space-y-2">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={formData.imagen}
                          onChange={(e) => setFormData({ ...formData, imagen: e.target.value })}
                          className="flex-1 px-4 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#e5636b]/40 focus:border-[#d2414c]"
                          placeholder="Pega URL directa de imagen (.jpg, .png) o slug (ej. bacon, cheese)..."
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploading}
                          className="px-3.5 py-2 bg-[#d2414c] hover:bg-[#bf3742] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                          title="Seleccionar archivo de imagen"
                        >
                          {uploading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <UploadCloud className="w-4 h-4" />
                          )}
                          <span>{uploading ? "Subiendo..." : fileToUpload ? "Cambiar Imagen" : "Seleccionar Imagen"}</span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleImageSelected}
                        />
                        {formData.imagen && (
                          <button
                            type="button"
                            onClick={handleClearImage}
                            className="px-2.5 py-2 text-xs font-semibold text-gray-500 hover:text-[#bf3742] hover:bg-[#fff7f7] dark:hover:bg-rose-950/30 rounded-xl transition cursor-pointer shrink-0"
                            title="Limpiar imagen"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Quick Food Vector Slugs Palette */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[11px] font-bold text-gray-400 mr-1">Rápidos:</span>
                        {AVAILABLE_FOOD_SLUGS.map((item) => (
                          <button
                            key={item.slug}
                            type="button"
                            onClick={() => handleSelectEmoji(item.slug)}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all cursor-pointer shadow-2xs border ${
                              formData.imagen === item.slug
                                ? "bg-[#fff7f7] dark:bg-rose-950/50 border-[#e5636b] scale-105 ring-2 ring-[#fbdce0] text-[#bf3742] dark:text-rose-300"
                                : "bg-white dark:bg-gray-850 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-750 text-gray-600 dark:text-gray-300"
                            }`}
                            title={item.label}
                          >
                            <item.icon size={18} stroke={1.75} />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Descripción (Opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={formData.descripcion}
                    onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                    className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#e5636b]/40 focus:border-[#d2414c]"
                    placeholder="Detalles sobre esta adición..."
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                <button
                  type="button"
                  onClick={handleCancelForm}
                  className="px-5 py-2.5 text-gray-600 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 rounded-xl font-medium transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="flex items-center gap-2 px-5 py-2.5 bg-[#d2414c] hover:bg-[#bf3742] text-white font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />
                  <span>{uploading ? "Guardando..." : "Guardar"}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  onClick={handleCreateNew}
                  className="flex items-center gap-2 px-4 py-2.5 bg-[#d2414c] hover:bg-[#bf3742] text-white font-semibold text-sm rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Crear Adición</span>
                </button>
              </div>

              {loading ? (
                <div className="text-center py-8 text-gray-500">Cargando...</div>
              ) : adiciones.length === 0 ? (
                <div className="text-center py-8 text-gray-500 bg-gray-50 dark:bg-gray-800/50 rounded-xl">
                  No hay adiciones creadas
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {adiciones.map((adicion) => {
                    const isUrl = adicion.imagen && (adicion.imagen.startsWith("http") || adicion.imagen.startsWith("/"));
                    const emojiChar = getAdditionEmoji(adicion.nombre, adicion.imagen);

                    return (
                      <div key={adicion.idAdicion} className="flex items-center gap-3.5 p-4 bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 rounded-2xl shadow-[0_1px_2px_rgba(28,25,26,0.03)] hover:border-[#fbdce0] hover:shadow-sm transition-all">
                        {isUrl ? (
                          <img src={adicion.imagen} alt={adicion.nombre} className="w-12 h-12 rounded-xl object-cover border border-gray-200 dark:border-gray-700 shrink-0" />
                        ) : (
                          <FoodIconBadge name={adicion.imagen || adicion.nombre} size="md" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-sm text-gray-900 dark:text-gray-100 truncate">
                            {adicion.nombre}
                          </p>
                          <p className="text-xs text-gray-500 font-medium truncate">Insumo: {adicion.insumo?.nombre || "General"}</p>
                          <p className="text-sm font-bold text-[#bf3742] dark:text-rose-300 tabular-nums mt-0.5">
                            +${Number(adicion.precio).toLocaleString("es-CO")}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleEdit(adicion)}
                            className="p-2 text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors cursor-pointer"
                            title="Editar adición"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(adicion.idAdicion)}
                            className="p-2 text-gray-500 hover:text-[#bf3742] hover:bg-[#fff7f7] dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                            title="Eliminar adición"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
    </ModalOrPageView>
  );
}

export default AdicionesModal;

import { useState, useEffect, useRef } from "react";
import { X, FlaskConical, AlertCircle, CheckCircle2 } from "lucide-react";
import { FichaTecnicaInsumo } from "@/features/fichas-tecnicas/componentes/FichaTecnicaInsumo";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { validateTexto, validateMoneda } from "@/shared/utils/validationUtils";
import { NumberInput } from "@/shared/components/ui/NumberInput";

const baseInputCls = "w-full px-3.5 py-2 border rounded-xl transition-all duration-150 text-base placeholder:text-gray-400 outline-none";
const inputCls = "w-full px-3.5 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 rounded-xl focus:ring-2 focus:ring-[#d2414c] focus:border-transparent transition-colors text-base placeholder:text-gray-400";
const labelCls = "block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1";

export function InsumoPreparadoModal({
  isOpen,
  onClose,
  onSave,
  insumoPreparado = null,
  insumosDisponibles = []
}) {
  const notify = useNotifications();
  const isEditing = !!insumoPreparado;

  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [precio, setPrecio] = useState(0);
  const [precioManual, setPrecioManual] = useState(false);
  const [costoAuto, setCostoAuto] = useState(0);
  const [unidadMedida, setUnidadMedida] = useState("");
  const [estado, setEstado] = useState("Activo");
  const [initialFichaTecnica, setInitialFichaTecnica] = useState(null);
  const [fichaTecnica, setFichaTecnica] = useState(null);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (insumoPreparado) {
      setNombre(insumoPreparado.nombre || "");
      setDescripcion(insumoPreparado.descripcion || "");
      setPrecio(insumoPreparado.precio || insumoPreparado.costo || 0);
      setUnidadMedida(insumoPreparado.unidadMedida || "und — unidad");
      setEstado(insumoPreparado.estado === 1 || insumoPreparado.estado === "Activo" || insumoPreparado.estado === "1" ? "Activo" : "Inactivo");

      if (insumoPreparado.fichaTecnica) {
        setInitialFichaTecnica(insumoPreparado.fichaTecnica);
        setFichaTecnica(insumoPreparado.fichaTecnica);
      } else if (insumoPreparado.id) {
        fichasTecnicasService.getFichaByInsumoPreparado(insumoPreparado.id)
          .then(f => {
            if (f) {
              setInitialFichaTecnica(f);
              setFichaTecnica(f);
            }
          })
          .catch(console.error);
      } else {
        setInitialFichaTecnica(null);
        setFichaTecnica(null);
      }
    } else {
      setNombre("");
      setDescripcion("");
      setPrecio(0);
      setPrecioManual(false);
      setCostoAuto(0);
      setUnidadMedida("");
      setEstado("Activo");
      setInitialFichaTecnica(null);
      setFichaTecnica(null);
    }
    setErrors({});
    setTouched({});
  }, [insumoPreparado, isOpen]);

  if (!isOpen) return null;

  const validateField = (field, val) => {
    let err = "";
    if (field === "nombre") {
      const res = validateTexto(val, "nombre del insumo preparado", { min: 2, max: 80 });
      if (!res.isValid) err = res.error;
    } else if (field === "precio") {
      const res = validateMoneda(val, "precio o costo", { allowZero: true });
      if (!res.isValid) err = res.error;
    }
    return err;
  };

  const handleNombreChange = (val) => {
    setNombre(val);
    setTouched((prev) => ({ ...prev, nombre: true }));
    const err = validateField("nombre", val);
    setErrors((prev) => ({ ...prev, nombre: err }));
  };

  const handlePrecioChange = (val) => {
    let sanitized = val;
    if (val !== "") {
      if (String(val).includes("-")) sanitized = String(val).replace(/-/g, "");
      if (sanitized.length > 1 && sanitized.startsWith("0") && !sanitized.startsWith("0.")) {
        sanitized = sanitized.replace(/^0+/, "");
      }
    }
    setPrecio(sanitized);
    setTouched((prev) => ({ ...prev, precio: true }));
    const err = validateField("precio", sanitized);
    setErrors((prev) => ({ ...prev, precio: err }));
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const val = field === "nombre" ? nombre : precio;
    const err = validateField(field, val);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || submitting) return;
    setTouched({ nombre: true, precio: true });

    const nombreErr = validateField("nombre", nombre);
    const precioErr = validateField("precio", precio);

    const newErrors = {};
    if (nombreErr) newErrors.nombre = nombreErr;
    if (!unidadMedida) newErrors.unidadMedida = "Debes seleccionar una unidad de medida.";
    if (precioErr) newErrors.precio = precioErr;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      notify.warning("Campo Requerido", Object.values(newErrors)[0]);
      return;
    }

    // Validar todos los campos de la ficha técnica (menos observaciones)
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

    if (!ft.rendimiento || !ft.rendimiento.trim()) {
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
        "Primero debes completar y guardar la ficha técnica"
      );
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await Promise.resolve(
        onSave({
          nombre: nombre.trim(),
          descripcion: descripcion.trim(),
          precio: Number(precio) || 0,
          unidadMedida,
          tipo: "Preparado",
          estado,
          fichaTecnica: {
            ...ft,
            procedimiento: ft.procedimiento.trim(),
            tiempoPreparacion: Number(ft.tiempoPreparacion) || 1,
            rendimiento: ft.rendimiento.trim(),
            especificaciones: ft.especificaciones.trim(),
            caracteristicas: ft.caracteristicas.trim(),
            informacionNutricional: ft.informacionNutricional.trim(),
            condicionesAlmacenamiento: ft.condicionesAlmacenamiento.trim(),
            vidaUtil: ft.vidaUtil.trim(),
            observaciones: (ft.observaciones || "").trim(),
            detalles: ingredientes
          },
          ingredientes
        })
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      /* Evitar cierre accidental al hacer clic fuera (#7) */
    >
      <div
        className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden border border-gray-100 dark:border-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 dark:border-gray-800 shrink-0 bg-white dark:bg-gray-900">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-[#d2414c] flex items-center justify-center shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                {isEditing ? "Editar Insumo Preparado" : "Nuevo Insumo Preparado"}
              </h2>
              <p className="text-xs text-gray-400">
                {isEditing ? "Modifica la receta, ingredientes, estado y parámetros del preparado" : "Registra un nuevo insumo preparado y crea su ficha técnica de una vez"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5" noValidate>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7">
              <label className={labelCls}>
                Nombre del Insumo Preparado <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => handleNombreChange(e.target.value)}
                onBlur={() => handleBlur("nombre")}
                className={`${baseInputCls} ${
                  touched.nombre && errors.nombre
                    ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                    : touched.nombre && nombre && !errors.nombre
                    ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                    : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                }`}
                placeholder="Ej: Salsa de la Casa, Carne Especial, Masa para Pizza..."
              />
              {touched.nombre && errors.nombre ? (
                <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1 animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.nombre}</span>
                </p>
              ) : touched.nombre && nombre && !errors.nombre ? (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium flex items-center gap-1 animate-in fade-in duration-150">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Nombre válido</span>
                </p>
              ) : null}
            </div>

            <div className="lg:col-span-5">
              <label className={labelCls}>Unidad de Medida <span className="text-red-500">*</span></label>
              <select
                value={unidadMedida}
                onChange={(e) => setUnidadMedida(e.target.value)}
                className={`${inputCls} cursor-pointer`}
              >
                <option value="">Seleccionar unidad de medida</option>
                <option value="und — unidad">und — unidad</option>
                <option value="porción">porción</option>
                <option value="Kg">Kg — Kilogramos</option>
                <option value="Gr">Gr — Gramos</option>
                <option value="Lt">Lt — Litros</option>
                <option value="Ml">Ml — Mililitros</option>
                <option value="paq">paq — Paquete</option>
              </select>
            </div>

            <div className="lg:col-span-7">
              <label className={labelCls}>Descripción u Observaciones</label>
              <textarea
                rows={2}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className={`${baseInputCls} resize-none border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]`}
                placeholder="Descripción, características o modo de uso del preparado..."
              />
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                    Costo / Precio Estimado <span className="text-red-500">*</span>
                  </label>
                  {precioManual && costoAuto > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrecioManual(false);
                        setPrecio(costoAuto);
                      }}
                      className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      Auto (${Number(costoAuto).toLocaleString("es-CO")})
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-base">$</span>
                  <NumberInput
                    min="0"
                    step="500"
                    formatThousands={true}
                    required
                    value={precio}
                    onChange={(e) => {
                      setPrecioManual(true);
                      handlePrecioChange(e.target.value);
                    }}
                    onBlur={() => handleBlur("precio")}
                    className={`${baseInputCls} pl-8 ${
                      touched.precio && errors.precio
                        ? "border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400"
                        : touched.precio && precio !== "" && !errors.precio
                        ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                        : "border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]"
                    }`}
                    placeholder="0"
                  />
                </div>
                {touched.precio && errors.precio ? (
                  <p className="text-xs text-red-500 mt-1 font-medium flex items-center gap-1 animate-in fade-in duration-150">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errors.precio}</span>
                  </p>
                ) : null}
              </div>

              <div>
                <label className={labelCls}>Estado</label>
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value)}
                  className={`${inputCls} cursor-pointer font-medium`}
                >
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section: Ficha Técnica */}
          <FichaTecnicaInsumo
            insumoId={insumoPreparado?.id}
            insumoName={nombre}
            initialData={initialFichaTecnica}
            onChange={(data) => {
              setFichaTecnica(data);
              if (data?.costoEstimado !== undefined) {
                setCostoAuto(data.costoEstimado);
                if (!precioManual) {
                  setPrecio(data.costoEstimado);
                }
              }
            }}
            onSave={(data) => {
              setFichaTecnica(data);
              if (data?.costoEstimado !== undefined) {
                setCostoAuto(data.costoEstimado);
                if (!precioManual) {
                  setPrecio(data.costoEstimado);
                }
              }
            }}
          />

          {/* Footer */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-bold text-white bg-[#d2414c] hover:bg-[#bf3742] rounded-xl transition-all shadow-md hover:shadow-lg cursor-pointer flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <FlaskConical className="w-4 h-4" />
              <span>{submitting ? "Guardando..." : isEditing ? "Guardar Cambios" : "Crear Insumo Preparado"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default InsumoPreparadoModal;

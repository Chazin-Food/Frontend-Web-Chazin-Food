import { useState, useEffect } from "react";
import {
  X,
  User,
  Briefcase,
  Phone,
  Mail,
  MapPin,
  DollarSign,
  Calendar,
  Clock,
  ShieldCheck,
  Plus,
  List,
  AlertCircle,
  FileText,
  Activity
} from "lucide-react";
import { useNotifications } from "@/shared/hooks/useNotifications";
import {
  validateNombre,
  validateDocumento,
  validateTelefono,
  validateEmail,
  validateRequerido,
  validateNumeroPositivo,
  formatMilesCOP,
  parseMilesCOP,
  sanitizeDocumento,
  sanitizeTelefono
} from "@/shared/utils/validationUtils";
import { getColombiaDateISO, extractDateOnlyISO } from "@/shared/utils/dateUtils";
import { AceptacionLegalCheckbox } from "@/shared/components/ui/PoliticaDatosModal";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import {
  isTerminoIndefinido,
  getFechaInicioBounds,
  getFechaFinBounds,
  validateFechaInicioEmpleado,
  validateFechaFinEmpleado
} from "../../utils/empleadoDateValidation";

const normalizeDate = (raw) => {
  if (!raw) return "";
  const s = String(raw).trim();
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return extractDateOnlyISO(s) || "";
};

// Helper robusto para extraer y limpiar la dirección
function extractCleanDireccion(raw) {
  if (!raw) return "";
  if (typeof raw === "object" && raw !== null) {
    return raw.direccion ? extractCleanDireccion(raw.direccion) : "";
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && parsed.direccion !== undefined) {
          return extractCleanDireccion(parsed.direccion);
        }
      } catch (_) {}
    }
    return trimmed;
  }
  return String(raw).trim();
}

export function EmpleadoModal({
  isOpen,
  onClose,
  onSave,
  empleado = null,
  rolesDisponibles = ["Administrador", "Cocinero", "Vendedor"],
  cargosDisponibles,
  asPageView = false
}) {
  const notify = useNotifications();
  const isEditing = Boolean(empleado);

  const availableRoles = rolesDisponibles || cargosDisponibles || ["Administrador", "Cocinero", "Vendedor"];

  const initialForm = {
    tipoDocumento: "C.C.",
    numeroDocumento: "",
    nombre: "",
    apellidos: "",
    telefono: "",
    correo: "",
    direccion: "",
    rol: "Cocinero",
    tipoContrato: "Término Fijo",
    fechaInicio: getColombiaDateISO(),
    fechaFin: "",
    turno: "Completo",
    salario: "",
    estado: "Activo"
  };

  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [isCustomRol, setIsCustomRol] = useState(false);
  const [aceptaPoliticaDatos, setAceptaPoliticaDatos] = useState(false);

  useEffect(() => {
    if (empleado) {
      const currentRol = empleado.rol || empleado.cargo || "Cocinero";
      const isBaseOrAvailable = ["Administrador", "Cocinero", "Vendedor", ...availableRoles].includes(currentRol);

      const numSalario = Number(empleado.salario) || 0;
      const fInicio = normalizeDate(empleado.fechaInicio || empleado.fechaContratacion) || getColombiaDateISO();
      const fFin = normalizeDate(empleado.fechaFin);

      let estadoValue = "Activo";
      if (empleado.estado === "Incapacitado" || empleado.estado === 2 || empleado.estado === "2") {
        estadoValue = "Incapacitado";
      } else if (empleado.estado === 0 || empleado.estado === "0" || empleado.estado === "Inactivo" || empleado.estado === false) {
        estadoValue = "Inactivo";
      } else {
        estadoValue = "Activo";
      }

      setForm({
        tipoDocumento: empleado.tipoDocumento || "C.C.",
        numeroDocumento: empleado.numeroDocumento || "",
        nombre: empleado.nombre || "",
        apellidos: empleado.apellidos || "",
        telefono: empleado.telefono || "",
        correo: empleado.correo || "",
        direccion: extractCleanDireccion(empleado.direccion) || "",
        rol: currentRol,
        tipoContrato: empleado.tipoContrato || "Término Fijo",
        fechaInicio: fInicio,
        fechaFin: fFin,
        salario: numSalario > 0 ? formatMilesCOP(Math.round(numSalario)) : "",
        turno: empleado.turno || "Completo",
        estado: estadoValue
      });

      setIsCustomRol(!isBaseOrAvailable);
    } else {
      setForm({
        ...initialForm,
        fechaInicio: getColombiaDateISO()
      });
      setIsCustomRol(false);
    }
    setErrors({});
    setTouched({});
    setAceptaPoliticaDatos(Boolean(empleado));
  }, [empleado, isOpen]);

  const existingFechaInicio = empleado?.fechaInicio || empleado?.fechaContratacion || null;
  const fechaInicioBounds = getFechaInicioBounds({
    isEditing: Boolean(empleado),
    existingFechaInicio
  });
  const fechaFinBounds = getFechaFinBounds({
    tipoContrato: form.tipoContrato,
    fechaInicio: form.fechaInicio
  });

  // Validador individual de campo en tiempo real
  const validateField = (name, value, currentForm = form) => {
    let errorMsg = "";

    switch (name) {
      case "numeroDocumento": {
        const res = validateDocumento(value, currentForm.tipoDocumento);
        if (!res.isValid) errorMsg = res.error;
        break;
      }
      case "nombre": {
        const res = validateNombre(value, "nombres");
        if (!res.isValid) errorMsg = res.error;
        break;
      }
      case "apellidos": {
        const res = validateNombre(value, "apellidos");
        if (!res.isValid) errorMsg = res.error;
        break;
      }
      case "telefono": {
        if (value && value.trim()) {
          const res = validateTelefono(value);
          if (!res.isValid) errorMsg = res.error;
        }
        break;
      }
      case "correo": {
        if (value && value.trim()) {
          const res = validateEmail(value);
          if (!res.isValid) errorMsg = res.error;
        }
        break;
      }
      case "rol": {
        const res = validateRequerido(value, "El rol del empleado");
        if (!res.isValid) errorMsg = res.error;
        else if (value.trim().length < 2) errorMsg = "El rol debe tener al menos 2 caracteres.";
        break;
      }
      case "tipoContrato": {
        const res = validateRequerido(value, "El tipo de contrato");
        if (!res.isValid) errorMsg = res.error;
        break;
      }
      case "turno": {
        const res = validateRequerido(value, "El turno u horario");
        if (!res.isValid) errorMsg = res.error;
        break;
      }
      case "fechaInicio": {
        errorMsg = validateFechaInicioEmpleado(value, {
          isEditing: Boolean(empleado),
          existingFechaInicio
        });
        break;
      }
      case "fechaFin": {
        errorMsg = validateFechaFinEmpleado(value, {
          tipoContrato: currentForm.tipoContrato,
          fechaInicio: currentForm.fechaInicio
        });
        break;
      }
      case "salario": {
        if (value && String(value).trim()) {
          const res = validateNumeroPositivo(value, "salario", { min: 0, allowZero: true, isCurrency: true });
          if (!res.isValid) errorMsg = res.error;
        }
        break;
      }
      default:
        break;
    }

    setErrors((prev) => ({
      ...prev,
      [name]: errorMsg || null
    }));

    return !errorMsg;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    let nextVal = value;

    if (name === "numeroDocumento") {
      nextVal = sanitizeDocumento(value, form.tipoDocumento);
    } else if (name === "telefono") {
      nextVal = sanitizeTelefono(value);
    } else if (name === "salario") {
      const rawNum = parseMilesCOP(value, false);
      nextVal = rawNum !== "" ? formatMilesCOP(rawNum) : "";
    }

    const updatedForm = { ...form, [name]: nextVal };
    if (name === "tipoContrato" && isTerminoIndefinido(nextVal)) {
      updatedForm.fechaFin = "";
    }

    setForm(updatedForm);

    if (name === "tipoContrato") {
      if (isTerminoIndefinido(nextVal)) {
        setErrors((errs) => ({ ...errs, fechaFin: null }));
      } else {
        const finErr = validateFechaFinEmpleado(updatedForm.fechaFin, {
          tipoContrato: nextVal,
          fechaInicio: updatedForm.fechaInicio
        });
        setErrors((errs) => ({
          ...errs,
          fechaFin: touched.fechaFin || updatedForm.fechaFin ? (finErr || null) : null
        }));
      }
    }

    if (name === "fechaInicio" && (touched.fechaFin || updatedForm.fechaFin)) {
      validateField("fechaFin", updatedForm.fechaFin, updatedForm);
    }

    if (touched[name]) {
      validateField(name, nextVal, updatedForm);
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    validateField(name, value);
  };

  const validateAll = () => {
    const fieldsToValidate = [
      "numeroDocumento",
      "nombre",
      "apellidos",
      "telefono",
      "correo",
      "rol",
      "tipoContrato",
      "turno",
      "fechaInicio",
      "fechaFin",
      "salario"
    ];

    const markTouched = {};
    const errObj = {};

    fieldsToValidate.forEach((f) => {
      markTouched[f] = true;
      const val = form[f];
      let msg = "";

      if (f === "numeroDocumento") {
        const r = validateDocumento(val, form.tipoDocumento);
        if (!r.isValid) msg = r.error;
      } else if (f === "nombre") {
        const r = validateNombre(val, "nombres");
        if (!r.isValid) msg = r.error;
      } else if (f === "apellidos") {
        const r = validateNombre(val, "apellidos");
        if (!r.isValid) msg = r.error;
      } else if (f === "telefono" && val && val.trim()) {
        const r = validateTelefono(val);
        if (!r.isValid) msg = r.error;
      } else if (f === "correo" && val && val.trim()) {
        const r = validateEmail(val);
        if (!r.isValid) msg = r.error;
      } else if (f === "rol") {
        const r = validateRequerido(val, "El rol del empleado");
        if (!r.isValid) msg = r.error;
      } else if (f === "tipoContrato") {
        const r = validateRequerido(val, "El tipo de contrato");
        if (!r.isValid) msg = r.error;
      } else if (f === "turno") {
        const r = validateRequerido(val, "El turno u horario");
        if (!r.isValid) msg = r.error;
      } else if (f === "fechaInicio") {
        msg = validateFechaInicioEmpleado(val, {
          isEditing: Boolean(empleado),
          existingFechaInicio
        });
      } else if (f === "fechaFin") {
        msg = validateFechaFinEmpleado(val, {
          tipoContrato: form.tipoContrato,
          fechaInicio: form.fechaInicio
        });
      } else if (f === "salario" && val && String(val).trim()) {
        const r = validateNumeroPositivo(val, "salario", { min: 0, allowZero: true, isCurrency: true });
        if (!r.isValid) msg = r.error;
      }

      if (msg) errObj[f] = msg;
    });

    if (!isEditing && !aceptaPoliticaDatos) {
      errObj.politicaDatos = "Debes confirmar la autorización de tratamiento de datos personales (Ley 1581 de 2012).";
    }

    setTouched(markTouched);
    setErrors(errObj);

    return Object.keys(errObj).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const isValid = validateAll();

    if (!isValid) {
      notify.warning(
        "Campos Incompletos o Inválidos",
        "Por favor completa o corrige los campos obligatorios resaltados en rojo."
      );
      return;
    }

    try {
      setSubmitting(true);
      const parsedSalario = form.salario ? Number(parseMilesCOP(form.salario, false)) : 0;
      await onSave({
        ...form,
        cargo: form.rol, // Para retrocompatibilidad
        salario: parsedSalario,
        fechaInicio: form.fechaInicio,
        fechaFin: isTerminoIndefinido(form.tipoContrato) ? null : (form.fechaFin ? form.fechaFin : null),
        fechaContratacion: form.fechaInicio
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  // Lista unificada de roles disponibles
  const listaRoles = Array.from(
    new Set(["Administrador", "Cocinero", "Vendedor", ...availableRoles, form.rol])
  ).filter(Boolean);

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Empleados"
      pageMaxWidthClass="max-w-7xl"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200"
      cardClassName="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-6xl border border-gray-100 dark:border-gray-800 my-4 overflow-hidden flex flex-col max-h-[94dvh]"
    >
        {/* Header Espacioso y Legible */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/70 dark:bg-gray-800/50 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#fff5f5] text-[#d2414c] dark:bg-rose-950/50 dark:text-rose-300 border border-[#f5d6d6] dark:border-rose-900/40 flex items-center justify-center font-bold shadow-2xs shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white leading-tight">
                {isEditing ? "Editar Empleado" : "Registrar Nuevo Empleado"}
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                Información del personal, rol asignado y condiciones de contratación en Chazin Food
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl hover:bg-gray-200/60 dark:hover:bg-gray-700 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulario Simétrico 4×4 en 2 Columnas Amplias (Sin scroll innecesario) */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* ──── COLUMNA 1: DOCUMENTO DE IDENTIDAD Y DATOS PERSONALES (4 filas) ──── */}
            <div className="p-5 rounded-2xl bg-gray-50/70 dark:bg-gray-800/40 border border-gray-200/70 dark:border-gray-800/80 space-y-4 flex flex-col">
              <h3 className="text-sm font-bold uppercase tracking-wider text-gray-800 dark:text-gray-100 flex items-center gap-2 pb-2.5 border-b border-gray-200/70 dark:border-gray-700">
                <User className="w-4 h-4 text-[#d2414c]" />
                <span>Identificación y Datos Personales</span>
              </h3>

              {/* Fila 1: Documento de identidad */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Tipo de Documento
                  </label>
                  <select
                    name="tipoDocumento"
                    value={form.tipoDocumento}
                    onChange={(e) => {
                      handleChange(e);
                      validateField("numeroDocumento", form.numeroDocumento, { ...form, tipoDocumento: e.target.value });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white text-sm outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30 dark:bg-gray-800 dark:text-white cursor-pointer"
                  >
                    <option value="C.C.">Cédula (C.C.)</option>
                    <option value="C.E.">Cédula Ext. (C.E.)</option>
                    <option value="T.I.">Tarjeta Id. (T.I.)</option>
                    <option value="Pasaporte">Pasaporte (P.P.)</option>
                    <option value="PPT">Permiso Temp. (PPT)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Número de Documento <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="numeroDocumento"
                    value={form.numeroDocumento}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Ej: 1020304050"
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white ${
                      errors.numeroDocumento && touched.numeroDocumento
                        ? "border-red-500 bg-red-50/30 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                        : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                    }`}
                  />
                  {errors.numeroDocumento && touched.numeroDocumento && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.numeroDocumento}
                    </p>
                  )}
                </div>
              </div>

              {/* Fila 2: Nombres y Apellidos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Nombres <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="nombre"
                    value={form.nombre}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Ej: Carlos Andrés"
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white ${
                      errors.nombre && touched.nombre
                        ? "border-red-500 bg-red-50/30 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                        : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                    }`}
                  />
                  {errors.nombre && touched.nombre && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.nombre}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Apellidos <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="apellidos"
                    value={form.apellidos}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Ej: Martínez Gómez"
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white ${
                      errors.apellidos && touched.apellidos
                        ? "border-red-500 bg-red-50/30 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                        : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                    }`}
                  />
                  {errors.apellidos && touched.apellidos && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.apellidos}
                    </p>
                  )}
                </div>
              </div>

              {/* Fila 3: Teléfono y Correo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Teléfono / Celular
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      name="telefono"
                      value={form.telefono}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="Ej: 3109876543"
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white ${
                        errors.telefono && touched.telefono
                          ? "border-red-500 bg-red-50/30 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                          : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                      }`}
                    />
                  </div>
                  {errors.telefono && touched.telefono && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.telefono}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Correo Electrónico
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="email"
                      name="correo"
                      value={form.correo}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="Ej: empleado@chazinfood.com"
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white ${
                        errors.correo && touched.correo
                          ? "border-red-500 bg-red-50/30 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                          : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                      }`}
                    />
                  </div>
                  {errors.correo && touched.correo && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.correo}
                    </p>
                  )}
                </div>
              </div>

              {/* Fila 4: Dirección */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                  Dirección de Residencia
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    name="direccion"
                    value={form.direccion}
                    onChange={handleChange}
                    placeholder="Ej: Calle 45 # 12-34, Medellín"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white text-sm outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30 dark:bg-gray-800 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* ──── COLUMNA 2: ROL, CONTRATACIÓN Y ESTADO OPERATIVO (4 filas equilibradas) ──── */}
            <div className="p-5 rounded-2xl bg-gray-50/70 dark:bg-gray-800/40 border border-gray-200/70 dark:border-gray-800/80 space-y-4 flex flex-col">
              <h3 className="text-sm font-bold uppercase tracking-wider text-gray-800 dark:text-gray-100 flex items-center gap-2 pb-2.5 border-b border-gray-200/70 dark:border-gray-700">
                <Briefcase className="w-4 h-4 text-[#d2414c]" />
                <span>Rol, Contratación y Estado Operativo</span>
              </h3>

              {/* Fila 1: Rol del Empleado + Estado Operativo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200">
                      Rol del Empleado <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomRol(!isCustomRol);
                        if (!isCustomRol && !form.rol) {
                          setForm((prev) => ({ ...prev, rol: "" }));
                        }
                      }}
                      className="text-xs font-bold text-[#d2414c] hover:text-[#bf3742] dark:text-rose-400 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                    >
                      {isCustomRol ? (
                        <>
                          <List className="w-3.5 h-3.5" />
                          <span>Lista</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Nuevo rol</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isCustomRol ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        name="rol"
                        value={form.rol}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        autoFocus
                        placeholder="Ej: Supervisor, Repartidor..."
                        className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white ${
                          errors.rol && touched.rol
                            ? "border-red-500 bg-red-50/30 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                            : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomRol(false);
                          setForm((prev) => ({ ...prev, rol: "Cocinero" }));
                          validateField("rol", "Cocinero");
                        }}
                        className="px-2.5 py-2.5 text-xs font-semibold rounded-xl bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 shrink-0 cursor-pointer"
                        title="Cancelar"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <select
                      name="rol"
                      value={form.rol}
                      onChange={(e) => {
                        if (e.target.value === "__CREAR_NUEVO__") {
                          setIsCustomRol(true);
                          setForm((prev) => ({ ...prev, rol: "" }));
                        } else {
                          handleChange(e);
                          validateField("rol", e.target.value);
                        }
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white font-medium cursor-pointer ${
                        errors.rol && touched.rol
                          ? "border-red-500 focus:ring-2 focus:ring-red-200"
                          : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                      }`}
                    >
                      {listaRoles.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                      <option value="__CREAR_NUEVO__">+ Crear nuevo rol...</option>
                    </select>
                  )}
                  {errors.rol && touched.rol && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.rol}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Estado Operativo <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="estado"
                    value={form.estado}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white text-sm outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30 dark:bg-gray-800 dark:text-white font-medium cursor-pointer"
                  >
                    <option value="Activo">🟢 Activo (Operando)</option>
                    <option value="Incapacitado">🟣 Incapacitado (Licencia médica)</option>
                    <option value="Inactivo">⚪ Inactivo (Pausado / Finalizado)</option>
                  </select>
                </div>
              </div>

              {/* Fila 2: Tipo de Contrato y Turno */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Tipo de Contrato <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="tipoContrato"
                    value={form.tipoContrato}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white text-sm outline-none focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30 dark:bg-gray-800 dark:text-white font-medium cursor-pointer"
                  >
                    <option value="Término Fijo">Término Fijo</option>
                    <option value="Término Indefinido">Término Indefinido</option>
                    <option value="Prestación de Servicios">Prestación de Servicios</option>
                    <option value="Aprendizaje SENA">Aprendizaje SENA</option>
                    <option value="Por Obra o Labor">Por Obra o Labor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Turno / Horario <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      name="turno"
                      value={form.turno}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="Ej: Completo / Mañana / Noche"
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white ${
                        errors.turno && touched.turno
                          ? "border-red-500 bg-red-50/30 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                          : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                      }`}
                    />
                  </div>
                  {errors.turno && touched.turno && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.turno}
                    </p>
                  )}
                </div>
              </div>

              {/* Fila 3: Fechas de Contratación limpias y sin saltos de línea */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Fecha de Inicio <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="date"
                      name="fechaInicio"
                      value={form.fechaInicio}
                      min={fechaInicioBounds.min}
                      max={fechaInicioBounds.max}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      className={`w-full pl-10 pr-3 py-2.5 rounded-xl border bg-white text-sm outline-none dark:bg-gray-800 dark:text-white ${
                        errors.fechaInicio && touched.fechaInicio
                          ? "border-red-500"
                          : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                      }`}
                    />
                  </div>
                  {errors.fechaInicio && touched.fechaInicio ? (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.fechaInicio}
                    </p>
                  ) : (
                    <p className="text-[11px] text-gray-400 mt-1 truncate" title={`Rango permitido: ${fechaInicioBounds.min} a ${fechaInicioBounds.max} (máx. 30 días de anticipación)`}>
                      Máx. hasta {fechaInicioBounds.max} (30 días anticip.)
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                    Fecha de Finalización {fechaFinBounds.required && <span className="text-red-500">*</span>}
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="date"
                      name="fechaFin"
                      value={fechaFinBounds.disabled ? "" : form.fechaFin}
                      disabled={fechaFinBounds.disabled}
                      min={fechaFinBounds.min}
                      max={fechaFinBounds.max}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="dd/mm/aaaa"
                      className={`w-full pl-10 pr-3 py-2.5 rounded-xl border text-sm outline-none ${
                        fechaFinBounds.disabled
                          ? "bg-gray-100 dark:bg-gray-800/80 text-gray-400 dark:text-gray-500 border-gray-200 dark:border-gray-700 cursor-not-allowed"
                          : errors.fechaFin && touched.fechaFin
                          ? "border-red-500 bg-white dark:bg-gray-800 dark:text-white"
                          : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30 bg-white dark:bg-gray-800 dark:text-white"
                      }`}
                    />
                  </div>
                  {!fechaFinBounds.disabled && errors.fechaFin && touched.fechaFin ? (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.fechaFin}
                    </p>
                  ) : (
                    <p
                      className={`text-[11px] mt-1 truncate ${fechaFinBounds.disabled ? "text-amber-600 dark:text-amber-400 italic" : "text-gray-400"}`}
                      title={fechaFinBounds.rule.hint}
                    >
                      {fechaFinBounds.rule.badge} · {fechaFinBounds.rule.hint}
                    </p>
                  )}
                </div>
              </div>

              {/* Fila 4: Salario Mensual */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                  Salario Mensual (COP)
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    name="salario"
                    value={form.salario}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Ej: 1.600.000"
                    className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border bg-white text-sm outline-none transition-all dark:bg-gray-800 dark:text-white ${
                      errors.salario && touched.salario
                        ? "border-red-500 bg-red-50/30 dark:bg-red-950/20 focus:ring-2 focus:ring-red-200"
                        : "border-gray-200 dark:border-gray-700 focus:border-[#d2414c] focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/30"
                    }`}
                  />
                </div>
                {errors.salario && touched.salario && (
                  <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {errors.salario}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Autorización de tratamiento de datos personales (Ley 1581 de 2012) */}
          {!isEditing && (
            <AceptacionLegalCheckbox
              id="empleado-modal-politica-datos"
              context="admin_register"
              checked={aceptaPoliticaDatos}
              onChange={(checked) => {
                setAceptaPoliticaDatos(checked);
                if (checked) {
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.politicaDatos;
                    return next;
                  });
                }
              }}
              error={errors.politicaDatos || ""}
            />
          )}

          {/* Footer Limpio y Legible */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-800 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-white rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-bold text-white bg-[#d2414c] hover:bg-[#bf3742] rounded-xl transition-all shadow-xs active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Guardando..." : isEditing ? "Actualizar Empleado" : "Registrar Empleado"}
            </button>
          </div>
        </form>

    </ModalOrPageView>
  );
}

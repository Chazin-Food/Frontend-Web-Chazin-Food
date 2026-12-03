import { useState, useEffect } from "react";
import {
  X, User, Save, Eye, EyeOff, UserCircle,
  Mail, Phone, MapPin, CreditCard, Lock, AlertCircle, CheckCircle2, Shield
} from "lucide-react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { DOCUMENTO_CONFIG, sanitizeDocumento, validateDocumento, sanitizeTelefono, validateDireccionMedellin } from "@/shared/utils/validationUtils";
import { MedellinAddressStatus, useMedellinAddressValidation } from "@/shared/components/ui/MedellinAddressStatus";
import { useNotifications } from "@/shared/hooks/useNotifications";

const TIPOS_DOCUMENTO = ["C.C.", "C.E.", "T.I.", "Pasaporte", "PPT", "NIT"];

function FieldError({ msg }) {
  if (!msg) return null;
  return (
    <p className="mt-1 text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {msg}
    </p>
  );
}

export function MiPerfilModal({ isOpen, onClose }) {
  const { user, updateProfile } = useAuth();
  const notify = useNotifications();

  const [tab, setTab] = useState("datos"); // "datos" | "seguridad"
  const [saving, setSaving] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  const [form, setForm] = useState({
    nombre: "",
    apellidos: "",
    email: "",
    telefono: "",
    direccion: "",
    tipoDocumento: "C.C.",
    numeroDocumento: "",
  });

  const [passForm, setPassForm] = useState({
    passwordActual: "",
    passwordNueva: "",
    passwordConfirm: "",
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const addressValidation = useMedellinAddressValidation(
    isOpen && tab === "datos" ? form.direccion : "",
    { required: false }
  );

  // Inicializar formulario con datos del usuario cuando el modal se abre
  useEffect(() => {
    if (isOpen && user) {
      setForm({
        nombre: user.nombre || "",
        apellidos: user.apellidos || user.apellido || "",
        email: user.email || "",
        telefono: user.telefono || "",
        direccion: user.direccion || "",
        tipoDocumento: user.tipoDocumento || "C.C.",
        numeroDocumento: user.numeroDocumento || user.documento || "",
      });
      setPassForm({ passwordActual: "", passwordNueva: "", passwordConfirm: "" });
      setErrors({});
      setTouched({});
      setTab("datos");
    }
  }, [isOpen, user]);

  const isGoogleUser = Boolean(
    user?.esUsuarioGoogle ||
    (user?.foto && user?.foto.includes("googleusercontent.com")) ||
    (user?.avatar && user?.avatar.includes("googleusercontent.com"))
  );

  const tienePassword =
    typeof user?.tiene_password === "boolean"
      ? user.tiene_password
      : typeof user?.tienePassword === "boolean"
        ? user.tienePassword
        : !isGoogleUser;

  if (!isOpen) return null;

  const docConfig = DOCUMENTO_CONFIG[form.tipoDocumento] || DOCUMENTO_CONFIG["C.C."];

  const validateSingleField = (name, val, extra = {}) => {
    switch (name) {
      case "nombre":
        return !val.trim() ? "El nombre es obligatorio." : val.trim().length < 2 ? "Mínimo 2 caracteres." : "";
      case "apellidos":
        return !val.trim() ? "Los apellidos son obligatorios." : val.trim().length < 2 ? "Mínimo 2 caracteres." : "";
      case "email":
        return !val.trim() ? "El correo es obligatorio." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) ? "Correo inválido." : "";
      case "numeroDocumento":
        if (!val) return "";
        return validateDocumento(val, extra.tipoDocumento || form.tipoDocumento).error || "";
      case "telefono":
        if (!val) return "";
        return val.length < 7 ? "El teléfono debe tener mínimo 7 dígitos." : "";
      case "direccion":
        return validateDireccionMedellin(val, { required: false }).error || "";
      case "passwordActual":
        return tienePassword && !val ? "Ingresa tu contraseña actual." : "";
      case "passwordNueva":
        return !val ? "Ingresa la nueva contraseña." : val.length < 6 ? "Mínimo 6 caracteres." : "";
      case "passwordConfirm":
        return !val ? "Confirma la nueva contraseña." : val !== (extra.passwordNueva || passForm.passwordNueva) ? "Las contraseñas no coinciden." : "";
      default:
        return "";
    }
  };

  const handleBlur = (name, isPass = false) => {
    setTouched(prev => ({ ...prev, [name]: true }));
    const val = isPass ? passForm[name] || "" : form[name] || "";
    const err = validateSingleField(name, val);
    setErrors(prev => ({ ...prev, [name]: err }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    let v = value;

    if (name === "numeroDocumento") {
      v = sanitizeDocumento(value, form.tipoDocumento);
    } else if (name === "telefono") {
      v = sanitizeTelefono(value);
    } else if (name === "tipoDocumento") {
      setForm((prev) => ({ ...prev, tipoDocumento: v, numeroDocumento: "" }));
      setErrors((prev) => ({ ...prev, tipoDocumento: "", numeroDocumento: "" }));
      return;
    }

    setForm((prev) => ({ ...prev, [name]: v }));
    if (touched[name]) {
      const err = validateSingleField(name, v);
      setErrors((prev) => ({ ...prev, [name]: err }));
    }
  };

  const handlePassChange = (e) => {
    const { name, value } = e.target;
    setPassForm((prev) => ({ ...prev, [name]: value }));
    if (touched[name]) {
      const err = validateSingleField(name, value);
      setErrors((prev) => ({ ...prev, [name]: err }));
    }
  };

  const validateDatos = () => {
    const errs = {};
    if (!form.nombre.trim()) errs.nombre = "El nombre es obligatorio.";
    if (!form.apellidos.trim()) errs.apellidos = "Los apellidos son obligatorios.";
    if (!form.email.trim()) errs.email = "El correo es obligatorio.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = "Correo inválido.";

    if (form.numeroDocumento) {
      const docVal = validateDocumento(form.numeroDocumento, form.tipoDocumento);
      if (!docVal.isValid) errs.numeroDocumento = docVal.error;
    }

    if (form.telefono && form.telefono.length < 7) {
      errs.telefono = "El teléfono debe tener mínimo 7 dígitos.";
    }

    const dirVal = validateDireccionMedellin(form.direccion, { required: false });
    if (!dirVal.isValid) {
      errs.direccion = dirVal.error;
    } else if (form.direccion.trim() && addressValidation.status === "invalid" && addressValidation.error) {
      errs.direccion = addressValidation.error;
    }

    return errs;
  };

  const validatePass = () => {
    const errs = {};
    if (tienePassword && !passForm.passwordActual) errs.passwordActual = "Ingresa tu contraseña actual.";
    if (!passForm.passwordNueva) errs.passwordNueva = "Ingresa la nueva contraseña.";
    else if (passForm.passwordNueva.length < 6) errs.passwordNueva = "Mínimo 6 caracteres.";
    if (passForm.passwordNueva !== passForm.passwordConfirm) errs.passwordConfirm = "Las contraseñas no coinciden.";
    return errs;
  };

  const handleSubmitDatos = async (e) => {
    e.preventDefault();
    setTouched((prev) => ({
      ...prev,
      nombre: true,
      apellidos: true,
      email: true,
      numeroDocumento: true,
      telefono: true,
      direccion: true
    }));
    const errs = validateDatos();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setSaving(true);
    try {
      const payload = {
        nombre: form.nombre.trim(),
        apellidos: form.apellidos.trim(),
        email: form.email.trim(),
        telefono: form.telefono || null,
        direccion: form.direccion.trim() || null,
        tipoDocumento: form.tipoDocumento,
        numeroDocumento: form.numeroDocumento || null,
      };
      const result = await updateProfile(payload);
      if (result.success) {
        notify.success("¡Perfil actualizado!", "Tus datos han sido guardados correctamente.");
        onClose();
      } else {
        notify.error("No se pudo actualizar", result.message || "Ocurrió un error al guardar los datos.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitPass = async (e) => {
    e.preventDefault();
    const errs = validatePass();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setSaving(true);
    try {
      const payload = tienePassword
        ? {
            passwordActual: passForm.passwordActual,
            passwordNueva: passForm.passwordNueva,
          }
        : {
            passwordNueva: passForm.passwordNueva,
          };
      const result = await updateProfile(payload);
      if (result.success) {
        notify.success(
          !tienePassword ? "¡Contraseña creada!" : "¡Contraseña actualizada!",
          !tienePassword
            ? "Tu contraseña local ha sido asignada correctamente."
            : "Tu contraseña ha sido actualizada correctamente."
        );
        setPassForm({ passwordActual: "", passwordNueva: "", passwordConfirm: "" });
      } else {
        notify.error("Error", result.message || "No se pudo cambiar la contraseña.");
      }
    } finally {
      setSaving(false);
    }
  };

  const rolBadgeTone = {
    administrador: "bg-[#fff5f5] dark:bg-red-950/30 text-[#bf3742] dark:text-red-300 border border-[#f5d5d5] dark:border-red-900/40",
    admin: "bg-[#fff5f5] dark:bg-red-950/30 text-[#bf3742] dark:text-red-300 border border-[#f5d5d5] dark:border-red-900/40",
    vendedor: "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700",
    cocinero: "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700",
  };
  const roleBadgeCls = rolBadgeTone[(user?.rol || "").toLowerCase()] || "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700";
  const initials = `${(user?.nombre || "U")[0]}${(user?.apellidos || user?.apellido || "")[0] || ""}`.toUpperCase();

  return (
    <div
      className="fixed inset-0 bg-gray-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-900 w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] my-auto border border-gray-200/80 dark:border-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Header editorial sobrio ── */}
        <div className="bg-white dark:bg-gray-900 p-5 relative flex items-center gap-4 shrink-0 border-b border-gray-100 dark:border-gray-800">
          <div className="w-13 h-13 rounded-2xl bg-[#fff5f5] dark:bg-red-950/40 border border-[#f5d5d5] dark:border-red-900/40 text-[#bf3742] dark:text-red-300 flex items-center justify-center font-black text-xl shrink-0">
            {initials || <UserCircle className="w-7 h-7" />}
          </div>
          <div className="min-w-0 pr-10">
            <h2 className="text-lg font-extrabold tracking-tight text-gray-900 dark:text-white">Mi Perfil</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium truncate">
              {user?.nombre} {user?.apellidos || user?.apellido}
            </p>
            <span className={`inline-block mt-1.5 text-[10px] font-bold uppercase tracking-wider rounded-full px-2.5 py-0.5 ${roleBadgeCls}`}>
              {user?.rol || "Usuario"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de mi perfil"
            className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 transition-colors flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Tabs ── */}
        <div className="flex border-b border-gray-100 dark:border-gray-800 shrink-0">
          <button
            onClick={() => setTab("datos")}
            className={`flex-1 py-3 text-sm font-bold transition-colors cursor-pointer ${tab === "datos" ? "text-[#d2414c] border-b-2 border-[#d2414c]" : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"}`}
          >
            Datos Personales
          </button>
          <button
            onClick={() => setTab("seguridad")}
            className={`flex-1 py-3 text-sm font-bold transition-colors cursor-pointer ${tab === "seguridad" ? "text-[#d2414c] border-b-2 border-[#d2414c]" : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"}`}
          >
            Cambiar Contraseña
          </button>
        </div>

        {/* ── Body ── */}
        <div className="overflow-y-auto flex-1">
          {tab === "datos" && (
            <form onSubmit={handleSubmitDatos} className="p-5 space-y-4" noValidate>
              {/* Documento (Primero en el formulario, inmutable si ya está registrado) */}
              <div className="p-3.5 rounded-2xl bg-gray-50/80 dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-700 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#d2414c]" />
                    <span>Documento de Identidad</span>
                    <span className="text-red-500">*</span>
                  </label>
                  {user?.numeroDocumento || user?.documento ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      <span>Dato verificado (Inmutable)</span>
                    </span>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-1">Tipo Doc.</label>
                    <select
                      name="tipoDocumento"
                      value={form.tipoDocumento}
                      onChange={handleChange}
                      disabled={Boolean(user?.numeroDocumento || user?.documento)}
                      className={`w-full px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium transition ${
                        user?.numeroDocumento || user?.documento
                          ? "bg-gray-100 dark:bg-gray-800 text-gray-500 cursor-not-allowed border-gray-200 dark:border-gray-700"
                          : "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-[#d2414c]/40 cursor-pointer"
                      }`}
                    >
                      {TIPOS_DOCUMENTO.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-1">
                      N.º Documento ({docConfig.helper})
                    </label>
                    <div className="relative">
                      <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        name="numeroDocumento"
                        value={form.numeroDocumento}
                        onBlur={() => handleBlur("numeroDocumento")}
                        onChange={handleChange}
                        readOnly={Boolean(user?.numeroDocumento || user?.documento)}
                        disabled={Boolean(user?.numeroDocumento || user?.documento)}
                        inputMode={docConfig.numericOnly ? "numeric" : "text"}
                        placeholder={docConfig.helper}
                        className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs sm:text-sm font-medium transition ${
                          user?.numeroDocumento || user?.documento
                            ? "bg-gray-100 dark:bg-gray-800 text-gray-500 cursor-not-allowed border-gray-200 dark:border-gray-700"
                            : errors.numeroDocumento
                            ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                            : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-[#d2414c]/40"
                        }`}
                      />
                      {(user?.numeroDocumento || user?.documento) && (
                        <Lock className="w-3.5 h-3.5 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      )}
                    </div>
                    <FieldError msg={errors.numeroDocumento} />
                  </div>
                </div>
              </div>

              {/* Nombre */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5">
                    Nombre <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      name="nombre"
                      value={form.nombre}
                      onBlur={() => handleBlur("nombre")}
                      onChange={handleChange}
                      placeholder="Ej: Juan"
                      className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm font-medium bg-gray-50 dark:bg-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-[#d2414c]/40 transition ${errors.nombre ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400" : "border-gray-200 dark:border-gray-700"}`}
                    />
                  </div>
                  <FieldError msg={errors.nombre} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5">
                    Apellidos <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="apellidos"
                    value={form.apellidos}
                    onBlur={() => handleBlur("apellidos")}
                    onChange={handleChange}
                    placeholder="Ej: García López"
                    className={`w-full px-3 py-2.5 rounded-xl border text-sm font-medium bg-gray-50 dark:bg-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-[#d2414c]/40 transition ${errors.apellidos ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400" : "border-gray-200 dark:border-gray-700"}`}
                  />
                  <FieldError msg={errors.apellidos} />
                </div>
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5">
                  Correo Electrónico <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onBlur={() => handleBlur("email")}
                    onChange={handleChange}
                    placeholder="correo@ejemplo.com"
                    className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm font-medium bg-gray-50 dark:bg-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-[#d2414c]/40 transition ${errors.email ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400" : "border-gray-200 dark:border-gray-700"}`}
                  />
                </div>
                <FieldError msg={errors.email} />
              </div>

              {/* Teléfono */}
              <div>
                <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5">Teléfono</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="tel"
                    name="telefono"
                    value={form.telefono}
                    onBlur={() => handleBlur("telefono")}
                    onChange={handleChange}
                    inputMode="numeric"
                    placeholder="3001234567"
                    className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm font-medium bg-gray-50 dark:bg-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-[#d2414c]/40 transition ${errors.telefono ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400" : "border-gray-200 dark:border-gray-700"}`}
                  />
                </div>
                <FieldError msg={errors.telefono} />
              </div>

              {/* Dirección */}
              <div>
                <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5">Dirección (Medellín)</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                  <textarea
                    name="direccion"
                    value={form.direccion}
                    onBlur={() => handleBlur("direccion")}
                    onChange={handleChange}
                    rows={2}
                    placeholder="Ej: Calle 50 # 30-20, Medellín"
                    className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm font-medium bg-gray-50 dark:bg-gray-800 dark:text-gray-100 outline-none focus:ring-2 transition resize-none ${
                      errors.direccion || (form.direccion.trim() && addressValidation.status === "invalid")
                        ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                        : addressValidation.status === "verified"
                        ? "border-emerald-500/70 focus:ring-emerald-400"
                        : "border-gray-200 dark:border-gray-700 focus:ring-[#d2414c]/40"
                    }`}
                  />
                </div>
                <MedellinAddressStatus
                  status={addressValidation.status}
                  error={errors.direccion || (form.direccion.trim() ? addressValidation.error : "")}
                  verifiedInfo={addressValidation.verifiedInfo}
                  showError={Boolean(errors.direccion || (touched.direccion && addressValidation.error) || (form.direccion.trim() && addressValidation.status === "invalid"))}
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 bg-[#d2414c] hover:bg-[#b92d2f] text-white font-bold rounded-2xl transition-colors shadow-sm active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {saving ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                    </svg>
                    Guardando...
                  </>
                ) : (
                  <><Save className="w-4 h-4" /> Guardar Cambios</>
                )}
              </button>
            </form>
          )}

          {tab === "seguridad" && (
            <form onSubmit={handleSubmitPass} className="p-5 space-y-4" noValidate>
              {isGoogleUser ? (
                <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
                  <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Cuenta vinculada con Google OAuth 2.0</p>
                    <p className="text-blue-700 dark:text-blue-300/90 mt-0.5 leading-relaxed">
                      {!tienePassword
                        ? "Actualmente accedes mediante Google. Puedes crear una contraseña local aquí para iniciar sesión también con tu correo y contraseña."
                        : "Tu cuenta está vinculada con Google y ya cuenta con una contraseña local activa. Por seguridad, ingresa tu contraseña actual si deseas modificarla."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl p-3 text-xs text-amber-800 dark:text-amber-300 font-medium">
                  La contraseña debe tener mínimo 6 caracteres.
                </div>
              )}

              {/* Contraseña actual (solo si el usuario ya cuenta con contraseña local) */}
              {tienePassword && (
              <div>
                <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5">Contraseña Actual <span className="text-red-500">*</span></label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showPass ? "text" : "password"}
                    name="passwordActual"
                    value={passForm.passwordActual}
                    onBlur={() => handleBlur("passwordActual", true)}
                    onChange={handlePassChange}
                    placeholder="Tu contraseña actual"
                    className={`w-full pl-9 pr-10 py-2.5 rounded-xl border text-sm font-medium bg-gray-50 dark:bg-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-[#d2414c]/40 transition ${errors.passwordActual ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400" : "border-gray-200 dark:border-gray-700"}`}
                  />
                  <button type="button" onClick={() => setShowPass(!showPass)} aria-label={showPass ? "Ocultar contraseña actual" : "Mostrar contraseña actual"} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer">
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <FieldError msg={errors.passwordActual} />
              </div>
              )}

              {/* Nueva contraseña */}
              <div>
                <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5">Nueva Contraseña <span className="text-red-500">*</span></label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showNewPass ? "text" : "password"}
                    name="passwordNueva"
                    value={passForm.passwordNueva}
                    onBlur={() => handleBlur("passwordNueva", true)}
                    onChange={handlePassChange}
                    placeholder="Mínimo 6 caracteres"
                    className={`w-full pl-9 pr-10 py-2.5 rounded-xl border text-sm font-medium bg-gray-50 dark:bg-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-[#d2414c]/40 transition ${errors.passwordNueva ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400" : "border-gray-200 dark:border-gray-700"}`}
                  />
                  <button type="button" onClick={() => setShowNewPass(!showNewPass)} aria-label={showNewPass ? "Ocultar nueva contraseña" : "Mostrar nueva contraseña"} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer">
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <FieldError msg={errors.passwordNueva} />
              </div>

              {/* Confirmar contraseña */}
              <div>
                <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5">Confirmar Contraseña <span className="text-red-500">*</span></label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showConfirmPass ? "text" : "password"}
                    name="passwordConfirm"
                    value={passForm.passwordConfirm}
                    onBlur={() => handleBlur("passwordConfirm", true)}
                    onChange={handlePassChange}
                    placeholder="Repite la nueva contraseña"
                    className={`w-full pl-9 pr-10 py-2.5 rounded-xl border text-sm font-medium bg-gray-50 dark:bg-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-[#d2414c]/40 transition ${errors.passwordConfirm ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400" : "border-gray-200 dark:border-gray-700"}`}
                  />
                  <button type="button" onClick={() => setShowConfirmPass(!showConfirmPass)} aria-label={showConfirmPass ? "Ocultar confirmación de contraseña" : "Mostrar confirmación de contraseña"} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer">
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.passwordConfirm ? <FieldError msg={errors.passwordConfirm} /> : passForm.passwordNueva && passForm.passwordNueva === passForm.passwordConfirm && (
                  <p className="mt-1 text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Las contraseñas coinciden
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 bg-[#d2414c] hover:bg-[#b92d2f] text-white font-bold rounded-2xl transition-colors shadow-sm active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {saving ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                    </svg>
                    Guardando...
                  </>
                ) : (
                  <><Lock className="w-4 h-4" /> {!tienePassword ? "Crear y Asignar Contraseña" : "Actualizar Contraseña"}</>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default MiPerfilModal;

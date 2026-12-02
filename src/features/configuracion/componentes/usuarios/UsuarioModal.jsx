import { useState, useEffect } from "react";
import { X, Upload, Eye, EyeOff, Lock, AlertCircle, CheckCircle2, Shield, Check } from "lucide-react";
import {
  sanitizeTelefono,
  sanitizeDocumento,
  getDocConfig,
  validateTelefono,
  validateDocumento,
  validateNombre,
  validateEmail,
  validateContrasena,
  validateConfirmarContrasena,
  getPasswordCriteria,
  formatNombreCompleto
} from "@/shared/utils/validationUtils";
import { AceptacionLegalCheckbox } from "@/shared/components/ui/PoliticaDatosModal";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import {
  MAX_ASSIGNABLE_ROLES,
  getUserRoleIds,
  isAdminUser,
  toggleAssignableRoleSelection,
  choosePrimaryAssignableRoleId
} from "@/shared/utils/userRoleUtils";

const baseInputCls = "w-full px-4 py-2.5 border rounded-xl transition-all duration-150 text-xs placeholder:text-gray-400 outline-none";
const inputCls = "w-full px-4 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 rounded-xl focus:ring-2 focus:ring-[#F05454]/40 transition-colors text-xs placeholder:text-gray-400";
const labelCls = "block text-xs font-bold text-gray-800 dark:text-gray-200 mb-1.5";

const isAdminRoleOption = (role) => {
  if (!role) return false;
  const idNum = Number(role.id ?? role.idRol);
  const name = String(role.nombre || role.rol || "").trim().toLowerCase();
  return idNum === 1 || name === "administrador" || name === "admin";
};

const FALLBACK_ASSIGNABLE_ROLES = [
  { id: 2, nombre: "Cocinero" },
  { id: 3, nombre: "Vendedor" },
  { id: 4, nombre: "Cliente" }
];

export function UsuarioModal({ isOpen, onClose, onSave, usuario = null, rolesList = [], usuariosList = [], asPageView = false }) {
  const isEditing = !!usuario;
  const isEditingAdminUser = Boolean(isEditing && isAdminUser(usuario));
  const assignableRoles = (() => {
    const filtered = (Array.isArray(rolesList) ? rolesList : []).filter((r) => !isAdminRoleOption(r));
    return filtered.length > 0 ? filtered : FALLBACK_ASSIGNABLE_ROLES;
  })();
  const defaultAssignableRoleId = String(assignableRoles[0]?.id ?? "2");

  const [form, setForm] = useState({
    nombre: "",
    apellidos: "",
    tipoDocumento: "C.C.",
    documento: "",
    email: "",
    telefono: "",
    password: "",
    confirmPassword: "",
    idRolStr: defaultAssignableRoleId,
    idRoles: [Number(defaultAssignableRoleId)],
    estado: "Activo",
    enviarCorreoBienvenida: true,
    notificarCambios: true,
    avatarFile: null
  });
  const [roleHint, setRoleHint] = useState("");
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [showPasswords, setShowPasswords] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [aceptaPoliticaDatos, setAceptaPoliticaDatos] = useState(false);

  const validateSingleField = (name, value, currentForm = form) => {
    let err = "";
    switch (name) {
      case "nombre": {
        const res = validateNombre(value, "nombre");
        if (!res.isValid) err = res.error;
        break;
      }
      case "apellidos": {
        if (value && value.trim()) {
          const res = validateNombre(value, "apellido");
          if (!res.isValid) err = res.error;
        }
        break;
      }
      case "documento": {
        if (isEditing) {
          // En modo edición el documento es inmutable y no se puede exigir al usuario si no fue registrado
          return "";
        }
        const res = validateDocumento(value, currentForm.tipoDocumento);
        if (!res.isValid) {
          err = res.error;
        } else if (Array.isArray(usuariosList)) {
          const cleanDoc = String(value || "").trim();
          const currentId = usuario?.id || usuario?.idUsuario;
          const yaExiste = usuariosList.some((u) => {
            const uId = u.id || u.idUsuario;
            if (isEditing && String(uId) === String(currentId)) return false;
            const uDoc = String(u.documento || u.numeroDocumento || "").trim();
            return uDoc && uDoc === cleanDoc;
          });
          if (yaExiste) {
            err = "Este número de documento ya se encuentra registrado con otro usuario.";
          }
        }
        break;
      }
      case "email": {
        const res = validateEmail(value);
        if (!res.isValid) err = res.error;
        break;
      }
      case "telefono": {
        if (value && value.trim()) {
          const res = validateTelefono(value);
          if (!res.isValid) err = res.error;
        }
        break;
      }
      case "password": {
        if (!isEditing || value) {
          const res = validateContrasena(value, 6, "contraseña");
          if (!res.isValid) err = res.error;
        }
        break;
      }
      case "confirmPassword": {
        if (!isEditing || currentForm.password) {
          const res = validateConfirmarContrasena(currentForm.password, value);
          if (!res.isValid) err = res.error;
        }
        break;
      }
      default:
        break;
    }
    return err;
  };

  const handleFieldChange = (name, value) => {
    const updatedForm = { ...form, [name]: value };
    setForm(updatedForm);
    setTouched((prev) => ({ ...prev, [name]: true }));

    const err = validateSingleField(name, value, updatedForm);
    setErrors((prev) => {
      const next = { ...prev, [name]: err };
      // If changing password, revalidate confirmPassword if already touched
      if (name === "password" && (touched.confirmPassword || form.confirmPassword)) {
        next.confirmPassword = validateSingleField("confirmPassword", form.confirmPassword, updatedForm);
      }
      return next;
    });
  };

  const handleFieldBlur = (name) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
    const err = validateSingleField(name, form[name], form);
    setErrors((prev) => ({ ...prev, [name]: err }));
  };

  useEffect(() => {
    if (usuario) {
      const existingRoleIds = getUserRoleIds(usuario).filter((rid) => isAdminUser(usuario) || rid !== 1);
      const initialRoleIds = existingRoleIds.length > 0
        ? existingRoleIds.slice(0, MAX_ASSIGNABLE_ROLES)
        : [Number(usuario.idRol || usuario.idRolStr || defaultAssignableRoleId)];
      const primaryId = choosePrimaryAssignableRoleId(initialRoleIds, assignableRoles);
      setForm({
        nombre: usuario.nombre || "",
        apellidos: usuario.apellidos || "",
        tipoDocumento: usuario.tipoDocumento || "C.C.",
        documento: usuario.documento !== undefined && usuario.documento !== null && String(usuario.documento).trim() !== ""
          ? String(usuario.documento).trim()
          : usuario.numeroDocumento !== undefined && usuario.numeroDocumento !== null && String(usuario.numeroDocumento).trim() !== ""
          ? String(usuario.numeroDocumento).trim()
          : "",
        email: usuario.email || usuario.correo || "",
        telefono: sanitizeTelefono(usuario.telefono || ""),
        password: "",
        confirmPassword: "",
        idRolStr: String(primaryId),
        idRoles: initialRoleIds,
        estado: usuario.estado || "Activo",
        enviarCorreoBienvenida: true,
        notificarCambios: true,
        avatarFile: null
      });
    } else {
      const defId = Number(defaultAssignableRoleId);
      setForm({
        nombre: "",
        apellidos: "",
        tipoDocumento: "C.C.",
        documento: "",
        email: "",
        telefono: "",
        password: "",
        confirmPassword: "",
        idRolStr: String(defId),
        idRoles: [defId],
        estado: "Activo",
        enviarCorreoBienvenida: true,
        notificarCambios: true,
        avatarFile: null
      });
    }
    setErrors({});
    setTouched({});
    setErrorMsg("");
    setRoleHint("");
    setAceptaPoliticaDatos(Boolean(usuario));
  }, [usuario, isOpen, rolesList, defaultAssignableRoleId]);

  if (!isOpen || !usuario) return null;

  const docConfig = getDocConfig(form.tipoDocumento);

  const handleToggleRole = (roleId) => {
    if (isEditingAdminUser) return;
    const result = toggleAssignableRoleSelection(form.idRoles, roleId, MAX_ASSIGNABLE_ROLES);
    if (!result.changed) {
      if (result.reason === "MIN_ONE_REQUIRED") {
        setRoleHint("El usuario debe mantener al menos 1 rol asignado.");
      } else if (result.reason === "MAX_REACHED") {
        setRoleHint(`Solo puedes asignar máximo ${MAX_ASSIGNABLE_ROLES} roles. Desmarca uno para elegir otro.`);
      }
      return;
    }
    setRoleHint("");
    const primaryId = choosePrimaryAssignableRoleId(result.ids, assignableRoles);
    setForm((prev) => ({
      ...prev,
      idRoles: result.ids,
      idRolStr: String(primaryId)
    }));
  };

  const selectedRoleIds = Array.isArray(form.idRoles) && form.idRoles.length > 0
    ? form.idRoles
    : [Number(form.idRolStr || defaultAssignableRoleId)];

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorMsg("");

    // Validate all fields
    const newErrors = {};
    const fieldsToValidate = ["nombre", "email"];
    if (!isEditing) {
      fieldsToValidate.push("documento", "password", "confirmPassword");
    }
    if (form.apellidos) fieldsToValidate.push("apellidos");
    if (form.telefono) fieldsToValidate.push("telefono");

    let hasErrors = false;
    fieldsToValidate.forEach((f) => {
      const err = validateSingleField(f, form[f], form);
      if (err) {
        newErrors[f] = err;
        hasErrors = true;
      }
    });

    if (!isEditing && !aceptaPoliticaDatos) {
      newErrors.politicaDatos = "Debes confirmar la autorización de tratamiento de datos personales (Ley 1581 de 2012).";
      hasErrors = true;
    }

    if (hasErrors) {
      setErrors(newErrors);
      setTouched(fieldsToValidate.reduce((acc, f) => ({ ...acc, [f]: true }), {}));
      const firstError = Object.values(newErrors).find(Boolean);
      setErrorMsg(firstError || "Por favor corrige los errores antes de continuar.");
      return;
    }

    if (!isEditingAdminUser) {
      if (selectedRoleIds.length < 1 || selectedRoleIds.length > MAX_ASSIGNABLE_ROLES) {
        setErrorMsg(`Debes seleccionar entre 1 y ${MAX_ASSIGNABLE_ROLES} roles para el usuario.`);
        return;
      }
      if (selectedRoleIds.some((rid) => Number(rid) === 1)) {
        setErrorMsg("No está permitido asignar el rol Administrador desde este formulario.");
        return;
      }
    }

    const primaryRoleId = choosePrimaryAssignableRoleId(selectedRoleIds, assignableRoles);
    const payload = {
      ...form,
      idRolStr: String(primaryRoleId),
      idRoles: selectedRoleIds.map(Number),
      nombre: form.nombre.trim(),
      apellidos: form.apellidos.trim(),
      telefono: sanitizeTelefono(form.telefono),
      notificarEmail: isEditing ? form.notificarCambios : form.enviarCorreoBienvenida
    };
    if (isEditingAdminUser) {
      delete payload.idRolStr;
      delete payload.idRoles;
      delete payload.estado;
    }
    if (isEditing) {
      delete payload.documento;
      delete payload.tipoDocumento;
    } else {
      payload.documento = sanitizeDocumento(form.documento, form.tipoDocumento);
    }

    onSave(payload);
  };

  const getInputClass = (fieldName) => {
    if (isEditing && fieldName === "documento") {
      return `${baseInputCls} border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800/80 text-gray-500 dark:text-gray-400 cursor-not-allowed`;
    }
    const hasValue = form[fieldName] && String(form[fieldName]).length > 0;
    const hasError = (touched[fieldName] || hasValue) && errors[fieldName];
    const isValid = (touched[fieldName] || hasValue) && !errors[fieldName] && hasValue;
    if (hasError) {
      return `${baseInputCls} border-red-500 bg-red-50/30 text-red-900 focus:ring-2 focus:ring-red-400 focus:border-red-500 dark:border-red-600 dark:bg-red-950/20 dark:text-red-300`;
    }
    if (isValid) {
      return `${baseInputCls} border-emerald-400/80 bg-emerald-50/15 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-emerald-400/40 dark:border-emerald-600 dark:bg-emerald-950/10`;
    }
    return `${baseInputCls} border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-[#F05454]/40 focus:border-transparent`;
  };

  const displayName = formatNombreCompleto(form.nombre, form.apellidos) || "Usuario";
  const initials = displayName
    .split(" ")
    .slice(0, 2)
    .map((n) => n.charAt(0).toUpperCase())
    .join("") || "US";

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Usuarios"
      pageMaxWidthClass="max-w-4xl"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs"
      cardClassName="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto border border-gray-100 dark:border-gray-800 animate-in fade-in zoom-in-95 duration-150"
    >
        {/* Header */}
        <div className="flex items-start justify-between p-6 pb-3 border-b border-gray-100/60 dark:border-gray-800/60">
          {isEditing ? (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#c95454] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                {initials}
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-gray-900 dark:text-gray-100">
                  Editar Usuario
                </h2>
                <p className="text-xs text-gray-400 font-medium">
                  {displayName}
                </p>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-lg font-extrabold text-gray-900 dark:text-gray-100">
                Nuevo Usuario
              </h2>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate autoComplete="off">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-semibold border border-rose-200 dark:border-rose-800">
              {errorMsg}
            </div>
          )}

          {/* CREATION ONLY: Avatar Upload */}
          {!isEditing && (
            <div className="space-y-1.5">
              <label className={labelCls}>Imagen de Perfil (Opcional)</label>
              <div className="border-2 border-dashed border-gray-200 dark:border-gray-700/80 rounded-2xl p-6 text-center hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer flex flex-col items-center justify-center gap-2">
                <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400">
                  <Upload className="w-5 h-5 stroke-[1.75]" />
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                    Haz clic para subir foto de perfil
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    PNG, JPG hasta 2MB
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Tipo de Documento y Número de Documento — PRIMER campo del formulario (Punto 16: No editable en edición) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={labelCls}>
                  Tipo de Documento {!isEditing && <span className="text-red-500 font-bold">*</span>}
                </label>
                {isEditing && (
                  <span className="text-[10px] text-gray-400 font-medium">
                    (Inmutable)
                  </span>
                )}
              </div>
              <div className="relative">
                <select
                  disabled={isEditing}
                  aria-disabled={isEditing}
                  tabIndex={isEditing ? -1 : 0}
                  value={form.tipoDocumento}
                  onChange={(e) => {
                    if (isEditing) return;
                    const newTipo = e.target.value;
                    const newDoc = sanitizeDocumento(form.documento, newTipo);
                    const updated = { ...form, tipoDocumento: newTipo, documento: newDoc };
                    setForm(updated);
                    setTouched((prev) => ({ ...prev, tipoDocumento: true, documento: true }));
                    const err = validateSingleField("documento", newDoc, updated);
                    setErrors((prev) => ({ ...prev, documento: err }));
                  }}
                  className={`${baseInputCls} border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 ${
                    isEditing ? "pr-9 opacity-60 bg-gray-100 dark:bg-gray-800/80 cursor-not-allowed select-none appearance-none" : "focus:ring-2 focus:ring-[#F05454]/40 cursor-pointer"
                  }`}
                >
                  <option value="C.C.">Cédula de Ciudadanía (C.C.)</option>
                  <option value="T.I.">Tarjeta de Identidad (T.I.)</option>
                  <option value="C.E.">Cédula de Extranjería (C.E.)</option>
                  <option value="PPT">Permiso por Protección Temporal (PPT)</option>
                  <option value="Pasaporte">Pasaporte</option>
                  <option value="NIT">NIT</option>
                </select>
                {isEditing && (
                  <Lock
                    className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={labelCls}>
                  Número de Identificación {!isEditing && <span className="text-red-500 font-bold">*</span>}
                </label>
                <span className="text-[10px] text-gray-400 font-medium">
                  {isEditing ? (form.documento ? "Documento no editable" : "Sin documento registrado") : docConfig.helper}
                </span>
              </div>
              <div className="relative">
                <input
                  type="text"
                  disabled={isEditing}
                  readOnly={isEditing}
                  tabIndex={isEditing ? -1 : 0}
                  aria-disabled={isEditing}
                  value={form.documento}
                  maxLength={docConfig.max}
                  onChange={(e) => {
                    if (isEditing) return;
                    const clean = sanitizeDocumento(e.target.value, form.tipoDocumento);
                    handleFieldChange("documento", clean);
                  }}
                  onBlur={() => {
                    if (!isEditing) handleFieldBlur("documento");
                  }}
                  className={`${getInputClass("documento")} ${
                    isEditing ? "pr-9 opacity-60 bg-gray-100 dark:bg-gray-800/80 cursor-not-allowed select-none font-medium" : ""
                  }`}
                  placeholder={isEditing && !form.documento ? "Sin documento registrado (Pendiente)" : docConfig.helper}
                />
                {isEditing && (
                  <Lock
                    className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                )}
              </div>
              {!isEditing && (touched.documento || form.documento) && errors.documento ? (
                <p className="text-[11px] text-red-500 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.documento}</span>
                </p>
              ) : !isEditing && form.documento && !errors.documento ? (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Documento válido</span>
                </p>
              ) : isEditing && !form.documento ? (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Sin documento registrado. Se le notificará al usuario por correo para que lo complete.</span>
                </p>
              ) : null}
            </div>
          </div>

          {/* Nombres y Apellidos Separados */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Nombres *</label>
              <input
                type="text"
                required
                value={form.nombre}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s-]*$/.test(val)) {
                    handleFieldChange("nombre", val);
                  }
                }}
                onBlur={() => handleFieldBlur("nombre")}
                className={getInputClass("nombre")}
                placeholder="Ej: Juan Carlos"
              />
              {(touched.nombre || form.nombre) && errors.nombre ? (
                <p className="text-[11px] text-red-500 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.nombre}</span>
                </p>
              ) : form.nombre && !errors.nombre ? (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Nombre válido</span>
                </p>
              ) : null}
            </div>
            <div>
              <label className={labelCls}>Apellidos</label>
              <input
                type="text"
                value={form.apellidos}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s-]*$/.test(val)) {
                    handleFieldChange("apellidos", val);
                  }
                }}
                onBlur={() => handleFieldBlur("apellidos")}
                className={getInputClass("apellidos")}
                placeholder="Ej: Pérez Gómez"
              />
              {(touched.apellidos || form.apellidos) && errors.apellidos ? (
                <p className="text-[11px] text-red-500 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.apellidos}</span>
                </p>
              ) : form.apellidos && !errors.apellidos ? (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Apellido válido</span>
                </p>
              ) : null}
            </div>
          </div>

          {/* Email + Telefono (2 Cols) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Email *</label>
              <input
                type="email"
                required
                autoComplete="off"
                name="new_user_email"
                value={form.email}
                onChange={(e) => handleFieldChange("email", e.target.value)}
                onBlur={() => handleFieldBlur("email")}
                className={getInputClass("email")}
                placeholder="usuario@chazinfood.com"
              />
              {(touched.email || form.email) && errors.email ? (
                <p className="text-[11px] text-red-500 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.email}</span>
                </p>
              ) : form.email && !errors.email ? (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Correo electrónico válido</span>
                </p>
              ) : null}
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={labelCls}>Teléfono</label>
                <span className="text-[10px] text-gray-400 font-medium">
                  Máx. 10 dígitos ({form.telefono.length}/10)
                </span>
              </div>
              <input
                type="tel"
                value={form.telefono}
                maxLength={10}
                onChange={(e) => {
                  const clean = sanitizeTelefono(e.target.value);
                  handleFieldChange("telefono", clean);
                }}
                onBlur={() => handleFieldBlur("telefono")}
                className={getInputClass("telefono")}
                placeholder="3190000000"
                inputMode="numeric"
              />
              {(touched.telefono || form.telefono) && errors.telefono ? (
                <p className="text-[11px] text-red-500 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.telefono}</span>
                </p>
              ) : form.telefono && !errors.telefono ? (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Teléfono válido</span>
                </p>
              ) : null}
            </div>
          </div>

          {/* EDITING MODE: Roles (máx. 2) + Estado & Blue Banner */}
          {isEditing ? (
            <>
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-bold text-gray-800 dark:text-gray-200">
                      Roles asignados {!isEditingAdminUser && <span className="font-medium text-gray-400">(mín. 1, máx. {MAX_ASSIGNABLE_ROLES})</span>}
                    </label>
                    {!isEditingAdminUser && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          selectedRoleIds.length >= MAX_ASSIGNABLE_ROLES
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                            : "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300"
                        }`}
                      >
                        {selectedRoleIds.length}/{MAX_ASSIGNABLE_ROLES} seleccionados
                      </span>
                    )}
                  </div>

                  {isEditingAdminUser ? (
                    <div className={`${baseInputCls} border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800/80 text-gray-500 dark:text-gray-400 flex items-center justify-between cursor-not-allowed`}>
                      <span className="font-semibold">Administrador (Protegido)</span>
                      <Lock className="w-3.5 h-3.5 text-gray-400" />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {assignableRoles.map((r) => {
                          const rid = Number(r.id ?? r.idRol);
                          const isSelected = selectedRoleIds.includes(rid);
                          const isMaxReached = !isSelected && selectedRoleIds.length >= MAX_ASSIGNABLE_ROLES;
                          const isOnlySelected = isSelected && selectedRoleIds.length === 1;
                          return (
                            <button
                              key={rid}
                              type="button"
                              onClick={() => handleToggleRole(rid)}
                              disabled={isMaxReached}
                              aria-pressed={isSelected}
                              title={
                                isMaxReached
                                  ? `Máximo ${MAX_ASSIGNABLE_ROLES} roles asignados. Desmarca uno para elegir este.`
                                  : isOnlySelected
                                    ? "Al menos un rol debe permanecer seleccionado"
                                    : isSelected
                                      ? `Quitar rol ${r.nombre}`
                                      : `Asignar rol ${r.nombre}`
                              }
                              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition-all text-xs font-semibold ${
                                isSelected
                                  ? "border-[#F05454] bg-rose-50/70 dark:bg-rose-950/30 text-gray-900 dark:text-gray-100 shadow-2xs cursor-pointer"
                                  : isMaxReached
                                    ? "border-gray-200/70 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/30 text-gray-400 dark:text-gray-500 opacity-60 cursor-not-allowed"
                                    : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50/80 dark:hover:bg-gray-800/80 cursor-pointer"
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <Shield className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-[#F05454]" : "text-gray-400"}`} />
                                <span className="truncate">{r.nombre}</span>
                              </span>
                              <span
                                className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                                  isSelected
                                    ? "bg-[#F05454] border-[#F05454] text-white"
                                    : "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                        Puedes combinar hasta 2 roles (por ejemplo, <span className="font-semibold text-gray-700 dark:text-gray-300">Cocinero + Cliente</span> o <span className="font-semibold text-gray-700 dark:text-gray-300">Vendedor + Cliente</span>) para que un empleado también pueda comprar en la tienda con sus beneficios de cliente.
                      </p>
                      {roleHint && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{roleHint}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Estado</label>
                  <select
                    disabled={isEditingAdminUser}
                    value={form.estado}
                    onChange={(e) => setForm({ ...form, estado: e.target.value })}
                    className={`${baseInputCls} border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 ${
                      isEditingAdminUser ? "opacity-60 bg-gray-100 dark:bg-gray-800/80 cursor-not-allowed" : "cursor-pointer"
                    }`}
                  >
                    <option value="Activo">Activo</option>
                    {!isEditingAdminUser && <option value="Inactivo">Inactivo</option>}
                  </select>
                </div>
              </div>

              {/* Blue Notification Box for Editing */}
              <div className="bg-blue-50/70 dark:bg-blue-950/40 border border-blue-100/80 dark:border-blue-900/50 rounded-2xl p-4 space-y-1.5">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-blue-900 dark:text-blue-200">
                  <input
                    type="checkbox"
                    checked={form.notificarCambios}
                    onChange={(e) => setForm({ ...form, notificarCambios: e.target.checked })}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-blue-300 cursor-pointer"
                  />
                  <span>Notificar al usuario por correo electrónico sobre los cambios</span>
                </label>
                <p className="text-[11px] text-blue-600 dark:text-blue-400 pl-6 leading-relaxed">
                  Se enviará un correo automático a <span className="font-semibold">{form.email || "usuario@chazinfood.com"}</span> detallando los datos modificados.
                </p>
              </div>
            </>
          ) : (
            /* CREATION MODE: Credenciales Box & Rol Assignment Box */
            <>
              {/* Box 1: Credenciales de Acceso */}
              <div className="bg-gray-50/70 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-xs font-extrabold text-gray-800 dark:text-gray-200">
                  Credenciales de Acceso
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Contraseña *</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPasswords ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        name="new_user_password"
                        value={form.password}
                        onChange={(e) => handleFieldChange("password", e.target.value)}
                        onBlur={() => handleFieldBlur("password")}
                        className={`${getInputClass("password")} pl-10`}
                        placeholder="••••••••"
                      />
                    </div>
                    {(touched.password || form.password) && (
                      <div className="mt-2 space-y-1 bg-white/80 dark:bg-gray-900/80 p-2.5 rounded-xl border border-gray-200/60 dark:border-gray-700/60 text-[10.5px]">
                        <p className="font-bold text-gray-700 dark:text-gray-300 mb-1">Requisitos de seguridad:</p>
                        {(() => {
                          const crit = getPasswordCriteria(form.password, 6);
                          return (
                            <div className="grid grid-cols-2 gap-1 font-medium">
                              <span className={`flex items-center gap-1 ${crit.hasLength ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-gray-400"}`}>
                                <CheckCircle2 className={`w-3 h-3 ${crit.hasLength ? "text-emerald-500" : "text-gray-300"}`} />
                                Mín. 6 caracteres
                              </span>
                              <span className={`flex items-center gap-1 ${crit.hasUpper ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-gray-400"}`}>
                                <CheckCircle2 className={`w-3 h-3 ${crit.hasUpper ? "text-emerald-500" : "text-gray-300"}`} />
                                1 Mayúscula
                              </span>
                              <span className={`flex items-center gap-1 ${crit.hasLower ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-gray-400"}`}>
                                <CheckCircle2 className={`w-3 h-3 ${crit.hasLower ? "text-emerald-500" : "text-gray-300"}`} />
                                1 Minúscula
                              </span>
                              <span className={`flex items-center gap-1 ${crit.hasNumber ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-gray-400"}`}>
                                <CheckCircle2 className={`w-3 h-3 ${crit.hasNumber ? "text-emerald-500" : "text-gray-300"}`} />
                                1 Número
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className={labelCls}>Confirmar Contraseña *</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPasswords ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        name="new_user_confirm_password"
                        value={form.confirmPassword}
                        onChange={(e) => handleFieldChange("confirmPassword", e.target.value)}
                        onBlur={() => handleFieldBlur("confirmPassword")}
                        className={`${getInputClass("confirmPassword")} pl-10`}
                        placeholder="Repite tu contraseña"
                      />
                    </div>
                    {(touched.confirmPassword || form.confirmPassword) && (
                      form.confirmPassword ? (
                        form.password === form.confirmPassword ? (
                          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Las contraseñas coinciden</span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-red-500 font-medium mt-1 flex items-center gap-1 animate-in fade-in duration-150">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Las contraseñas no coinciden</span>
                          </p>
                        )
                      ) : null
                    )}
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPasswords(!showPasswords)}
                    className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors cursor-pointer"
                  >
                    {showPasswords ? (
                      <>
                        <EyeOff className="w-4 h-4 text-gray-500" />
                        <span>Ocultar contraseñas</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4 text-gray-500" />
                        <span>Mostrar contraseñas</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-gray-400">
                  La contraseña debe tener al menos 6 caracteres
                </p>
              </div>

              {/* Box 2: Asignación de Rol */}
              <div className="bg-gray-50/70 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-xs font-extrabold text-gray-800 dark:text-gray-200">
                  Asignación de Rol
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Rol</label>
                    <select
                      value={form.idRolStr}
                      onChange={(e) => setForm({ ...form, idRolStr: e.target.value })}
                      className={`${baseInputCls} border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 cursor-pointer`}
                    >
                      {assignableRoles.map((r) => (
                        <option key={r.id} value={String(r.id)}>
                          {r.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Estado</label>
                    <select
                      value={form.estado}
                      onChange={(e) => setForm({ ...form, estado: e.target.value })}
                      className={`${inputCls} cursor-pointer`}
                    >
                      <option value="Activo">Activo</option>
                      <option value="Inactivo">Inactivo</option>
                    </select>
                  </div>
                </div>

                <div className="bg-blue-50/80 dark:bg-blue-950/40 p-2.5 rounded-xl border border-blue-100/80 dark:border-blue-900/50 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  El usuario heredará todos los permisos asignados al rol seleccionado
                </div>
              </div>

              {/* Welcome Checkbox */}
              <div className="pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={form.enviarCorreoBienvenida}
                    onChange={(e) => setForm({ ...form, enviarCorreoBienvenida: e.target.checked })}
                    className="w-4 h-4 rounded text-[#F05454] focus:ring-[#F05454] border-gray-300 cursor-pointer"
                  />
                  <span>Enviar correo de bienvenida con credenciales de acceso</span>
                </label>
              </div>

              {/* Autorización de tratamiento de datos personales (Ley 1581 de 2012) */}
              <AceptacionLegalCheckbox
                id="usuario-modal-politica-datos"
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
            </>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100/60 dark:border-gray-800/60">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-xs font-semibold text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-2xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-bold text-white bg-[#c95454] hover:bg-[#ad4242] rounded-2xl transition-colors shadow-xs cursor-pointer"
            >
              {isEditing ? "Guardar Cambios" : "Crear Usuario"}
            </button>
          </div>
        </form>
    </ModalOrPageView>
  );
}

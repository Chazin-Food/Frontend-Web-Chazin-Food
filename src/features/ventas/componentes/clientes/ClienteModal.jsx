import { useState, useEffect, useRef } from "react";
import { X, AlertTriangle, Clock, Lightbulb, Mail, CheckCircle2, AlertCircle, Lock, Loader2 } from "lucide-react";
import {
  sanitizeTelefono,
  sanitizeDocumento,
  getDocConfig,
  validateTelefono,
  validateDocumento,
  validateTexto,
  validateEmail,
  validateDireccionMedellin,
  formatNombreCompleto
} from "@/shared/utils/validationUtils";
import { MedellinAddressStatus, useMedellinAddressValidation } from "@/shared/components/ui/MedellinAddressStatus";
import { AceptacionLegalCheckbox } from "@/shared/components/ui/PoliticaDatosModal";
import { clientesService } from "../../servicios/clientesService";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";

export function ClienteModal({ isOpen, onClose, onSave, cliente = null, clientes = [], zIndex = "z-50", asPageView = false }) {
  const isEditing = !!cliente;
  const isIdentificationLocked = isEditing;
  const [form, setForm] = useState({
    nombre: "",
    apellidos: "",
    tipoDocumento: "C.C.",
    documento: "",
    email: "",
    telefono: "",
    direccion: "",
    tipo: "Nuevo",
    descuentoPorcentaje: 0
  });
  const [errorMsg, setErrorMsg] = useState("");
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [aceptaPoliticaDatos, setAceptaPoliticaDatos] = useState(false);
  const [docCheck, setDocCheck] = useState({ status: "idle", doc: "", ownerName: "" });
  const docCheckSeqRef = useRef(0);

  const addressValidation = useMedellinAddressValidation(
    isOpen ? form.direccion : "",
    { required: false }
  );

  useEffect(() => {
    if (cliente) {
      const currentTipo = cliente.tipo || (cliente.esVip ? "VIP" : "Nuevo");
      const defaultDesc = currentTipo === "VIP" ? 15 : currentTipo === "Frecuente" ? 10 : currentTipo === "Regular" ? 5 : 0;
      setForm({
        nombre: cliente.nombre || "",
        apellidos: cliente.apellidos || "",
        tipoDocumento: cliente.tipoDocumento || "C.C.",
        documento: cliente.documento !== undefined && cliente.documento !== null && String(cliente.documento).trim() !== ""
          ? String(cliente.documento).trim()
          : cliente.numeroDocumento !== undefined && cliente.numeroDocumento !== null && String(cliente.numeroDocumento).trim() !== ""
          ? String(cliente.numeroDocumento).trim()
          : "",
        email: cliente.email || "",
        telefono: sanitizeTelefono(cliente.telefono || ""),
        direccion: cliente.direccion || "",
        tipo: currentTipo,
        descuentoPorcentaje: defaultDesc
      });
    } else {
      setForm({
        nombre: "",
        apellidos: "",
        tipoDocumento: "C.C.",
        documento: "",
        email: "",
        telefono: "",
        direccion: "",
        tipo: "Nuevo",
        descuentoPorcentaje: 0
      });
    }
    setErrorMsg("");
    setErrors({});
    setTouched({});
    setSubmitted(false);
    setIsSubmitting(false);
    setAceptaPoliticaDatos(Boolean(cliente));
    docCheckSeqRef.current += 1;
    setDocCheck({ status: "idle", doc: "", ownerName: "" });
  }, [cliente, isOpen]);

  const docConfig = getDocConfig(form.tipoDocumento);
  const cleanDocCurrent = sanitizeDocumento(form.documento, form.tipoDocumento);

  const findLocalDuplicate = (rawDoc, tipoDoc) => {
    if (isIdentificationLocked) return null;
    const clean = sanitizeDocumento(rawDoc || "", tipoDoc || form.tipoDocumento).trim();
    if (!clean || clean.length < 5) return null;
    return (clientes || []).find((c) => {
      const cDoc = sanitizeDocumento(c.documento || c.numeroDocumento || "", c.tipoDocumento || tipoDoc || form.tipoDocumento).trim();
      return cDoc && clean === cDoc;
    }) || null;
  };

  const localExistingClient = findLocalDuplicate(cleanDocCurrent, form.tipoDocumento);

  // Validación en vivo contra toda la BD (usuarios y todas las páginas de clientes) al ingresar el documento
  useEffect(() => {
    if (!isOpen || isIdentificationLocked) return;

    const clean = sanitizeDocumento(form.documento, form.tipoDocumento).trim();
    const docFormatCheck = validateDocumento(clean, form.tipoDocumento);

    if (!clean || !docFormatCheck.isValid) {
      docCheckSeqRef.current += 1;
      setDocCheck({ status: "idle", doc: clean, ownerName: "" });
      return;
    }

    const localHit = findLocalDuplicate(clean, form.tipoDocumento);
    if (localHit) {
      docCheckSeqRef.current += 1;
      const ownerName = formatNombreCompleto(localHit.nombre, localHit.apellidos);
      setDocCheck({ status: "duplicate", doc: clean, ownerName });
      setErrors((prev) => ({
        ...prev,
        documento: `Este número de documento ya pertenece a otra persona (${ownerName}). No es posible crear el cliente.`
      }));
      return;
    }

    const seq = ++docCheckSeqRef.current;
    setDocCheck({ status: "checking", doc: clean, ownerName: "" });

    const timer = setTimeout(async () => {
      try {
        const res = await clientesService.verificarDocumento(clean, form.tipoDocumento);
        if (docCheckSeqRef.current !== seq) return;
        if (res?.existe) {
          const ownerLabel = res.nombre ? ` (${res.nombre})` : "";
          setDocCheck({ status: "duplicate", doc: clean, ownerName: res.nombre || "" });
          setErrors((prev) => ({
            ...prev,
            documento: `Este número de documento ya pertenece a otra persona${ownerLabel}. No es posible crear el cliente.`
          }));
        } else {
          setDocCheck({ status: "available", doc: clean, ownerName: "" });
          setErrors((prev) => {
            if (prev.documento && prev.documento.toLowerCase().includes("ya pertenece")) {
              return { ...prev, documento: null };
            }
            return prev;
          });
        }
      } catch {
        if (docCheckSeqRef.current !== seq) return;
        setDocCheck({ status: "idle", doc: clean, ownerName: "" });
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [isOpen, isIdentificationLocked, form.documento, form.tipoDocumento, clientes]);

  if (!isOpen) return null;

  const isCheckingDoc = !isIdentificationLocked && docCheck.status === "checking" && docCheck.doc === cleanDocCurrent.trim();
  const isRemoteDuplicate = !isIdentificationLocked && docCheck.status === "duplicate" && docCheck.doc === cleanDocCurrent.trim();
  const existingClient = isIdentificationLocked
    ? null
    : localExistingClient || (isRemoteDuplicate ? { nombre: docCheck.ownerName || "otra persona registrada", apellidos: "" } : null);
  const existingOwnerDisplay = existingClient
    ? (existingClient.apellidos ? formatNombreCompleto(existingClient.nombre, existingClient.apellidos) : existingClient.nombre)
    : "";

  const validateField = (name, value, currentForm = form) => {
    switch (name) {
      case "documento": {
        if (!value || !value.trim()) return "El número de documento es obligatorio.";
        const docVal = validateDocumento(value, currentForm.tipoDocumento);
        if (!docVal.isValid) return docVal.error;
        const localHit = findLocalDuplicate(value, currentForm.tipoDocumento);
        if (localHit) {
          return `Este número de documento ya pertenece a otra persona (${formatNombreCompleto(localHit.nombre, localHit.apellidos)}). No es posible crear el cliente.`;
        }
        const cleanVal = sanitizeDocumento(value, currentForm.tipoDocumento).trim();
        if (!isIdentificationLocked && docCheck.status === "duplicate" && docCheck.doc === cleanVal) {
          const ownerLabel = docCheck.ownerName ? ` (${docCheck.ownerName})` : "";
          return `Este número de documento ya pertenece a otra persona${ownerLabel}. No es posible crear el cliente.`;
        }
        return null;
      }
      case "nombre": {
        const res = validateTexto(value, "El nombre del cliente", 2, 60);
        return res.isValid ? null : res.error;
      }
      case "apellidos": {
        if (value && value.trim()) {
          const res = validateTexto(value, "Los apellidos", 2, 60);
          return res.isValid ? null : res.error;
        }
        return null;
      }
      case "email": {
        const res = validateEmail(value);
        return res.isValid ? null : res.error;
      }
      case "telefono": {
        if (!value || !value.trim()) return "El número de teléfono es obligatorio.";
        const telVal = validateTelefono(value);
        return telVal.isValid ? null : telVal.error;
      }
      case "direccion": {
        const res = validateDireccionMedellin(value, { required: false });
        return res.isValid ? null : res.error;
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
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, val, updated);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting || isCheckingDoc || existingClient) return;
    setSubmitted(true);
    setErrorMsg("");

    const errDoc = isIdentificationLocked ? null : validateField("documento", form.documento);
    const errNom = validateField("nombre", form.nombre);
    const errApe = validateField("apellidos", form.apellidos);
    const errEmail = validateField("email", form.email);
    const errTel = validateField("telefono", form.telefono);
    const errDir = validateField("direccion", form.direccion);

    const newErrors = {};
    if (errDoc) newErrors.documento = errDoc;
    if (errNom) newErrors.nombre = errNom;
    if (errApe) newErrors.apellidos = errApe;
    if (errEmail) newErrors.email = errEmail;
    if (errTel) newErrors.telefono = errTel;
    if (errDir) newErrors.direccion = errDir;
    else if (form.direccion.trim() && addressValidation.status === "invalid" && addressValidation.error) {
      newErrors.direccion = addressValidation.error;
    }
    if (!isEditing && !aceptaPoliticaDatos) {
      newErrors.politicaDatos = "Debes confirmar la autorización de tratamiento de datos personales (Ley 1581 de 2012).";
    }

    setErrors(newErrors);
    setTouched({
      documento: true,
      nombre: true,
      apellidos: true,
      email: true,
      telefono: true,
      direccion: true
    });

    if (Object.keys(newErrors).length > 0) {
      setErrorMsg(Object.values(newErrors)[0]);
      return;
    }

    // Si el usuario pegó el documento y envió antes de que terminara el debounce, verificar en BD antes de crear
    if (!isIdentificationLocked) {
      const cleanSubmitDoc = sanitizeDocumento(form.documento, form.tipoDocumento).trim();
      if (!(docCheck.status === "available" && docCheck.doc === cleanSubmitDoc)) {
        setIsSubmitting(true);
        try {
          const liveRes = await clientesService.verificarDocumento(cleanSubmitDoc, form.tipoDocumento);
          if (liveRes?.existe) {
            const ownerLabel = liveRes.nombre ? ` (${liveRes.nombre})` : "";
            const dupMsg = `Este número de documento ya pertenece a otra persona${ownerLabel}. No es posible crear el cliente.`;
            setDocCheck({ status: "duplicate", doc: cleanSubmitDoc, ownerName: liveRes.nombre || "" });
            setErrors((prev) => ({ ...prev, documento: dupMsg }));
            setErrorMsg(dupMsg);
            setIsSubmitting(false);
            return;
          }
          setDocCheck({ status: "available", doc: cleanSubmitDoc, ownerName: "" });
        } catch {
          // Si falla la red en precheck, el backend igual validará al intentar crear
        }
        setIsSubmitting(false);
      }
    }

    const payload = {
      ...form,
      nombre: form.nombre.trim(),
      apellidos: form.apellidos.trim(),
      email: form.email.trim().toLowerCase(),
      telefono: sanitizeTelefono(form.telefono)
    };
    if (isIdentificationLocked) {
      delete payload.documento;
      delete payload.tipoDocumento;
    } else {
      payload.documento = sanitizeDocumento(form.documento, form.tipoDocumento);
    }

    setIsSubmitting(true);
    try {
      await onSave(payload);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTipoChange = (newTipo) => {
    let desc = 0;
    if (newTipo === "VIP") desc = 15;
    else if (newTipo === "Frecuente") desc = 10;
    else if (newTipo === "Regular") desc = 5;
    setForm({ ...form, tipo: newTipo, descuentoPorcentaje: desc });
  };

  const firstChar = form.nombre ? form.nombre.charAt(0).toUpperCase() : "C";

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Clientes"
      pageMaxWidthClass="max-w-4xl"
      pageCardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full p-5 sm:p-6 space-y-4"
      backdropClassName={`fixed inset-0 ${zIndex} flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs`}
      cardClassName="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-lg p-5 space-y-3.5 border border-gray-100 dark:border-gray-800 max-h-[95dvh] overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
    >
        {/* Header with initial avatar & close icon */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#c95454] text-white font-bold text-base flex items-center justify-center shadow-xs">
              {firstChar}
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                {isEditing ? "Editar Cliente" : "Nuevo Cliente"}
              </h2>
              <p className="text-xs text-gray-400">
                {isEditing ? "Modifica los datos del cliente" : "Registra un nuevo cliente con cuenta y activación"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-semibold border border-rose-200 dark:border-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ÍTEM 121: Aviso de activación por correo para cuentas nuevas */}
        {!isEditing && (
          <div className="p-3.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-xl flex items-start gap-3 text-xs text-blue-700 dark:text-blue-300">
            <Mail className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Activación de Cuenta por Correo</p>
              <p className="mt-0.5 leading-relaxed">
                Se enviará un correo de activación al cliente con un enlace seguro para que confirme su correo y cree su contraseña de acceso.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs" noValidate>

          {/* ── ÍTEM 120: Número y Tipo de Documento en Primer Lugar ── */}
          <div className="bg-gray-50/70 dark:bg-gray-800/40 p-3 rounded-2xl border border-gray-100 dark:border-gray-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                Identificación del Cliente
              </span>
              {isIdentificationLocked ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Dato verificado (inmutable)</span>
                </span>
              ) : (
                <span className="text-[11px] text-gray-400 font-medium">Paso 1: Verificación</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cliente-tipo-doc" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                  Tipo de Documento {!isIdentificationLocked && <span className="text-red-500 font-bold">*</span>}
                </label>
                <div className="relative">
                  <select
                    id="cliente-tipo-doc"
                    value={form.tipoDocumento}
                    disabled={isIdentificationLocked}
                    aria-required={!isIdentificationLocked}
                    aria-disabled={isIdentificationLocked}
                    tabIndex={isIdentificationLocked ? -1 : 0}
                    onChange={(e) => {
                      if (isIdentificationLocked) return;
                      const newTipo = e.target.value;
                      const cleanDoc = sanitizeDocumento(form.documento, newTipo);
                      setForm({
                        ...form,
                        tipoDocumento: newTipo,
                        documento: cleanDoc
                      });
                      setTouched((prev) => ({ ...prev, documento: true }));
                      const err = validateField("documento", cleanDoc, { ...form, tipoDocumento: newTipo, documento: cleanDoc });
                      setErrors((prev) => ({ ...prev, documento: err }));
                    }}
                    className={`w-full px-4 py-2.5 border rounded-xl outline-none text-xs font-medium transition-colors ${
                      isIdentificationLocked
                        ? "pr-9 bg-gray-100 dark:bg-gray-800/70 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed select-none appearance-none"
                        : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 cursor-pointer"
                    }`}
                    required={!isIdentificationLocked}
                  >
                    <option value="C.C.">Cédula de Ciudadanía (C.C.)</option>
                    <option value="T.I.">Tarjeta de Identidad (T.I.)</option>
                    <option value="C.E.">Cédula de Extranjería (C.E.)</option>
                    <option value="Pasaporte">Pasaporte</option>
                    <option value="PPT">Permiso por Protección Temporal (PPT)</option>
                    <option value="NIT">NIT</option>
                  </select>
                  {isIdentificationLocked && (
                    <Lock
                      className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="cliente-documento" className="block font-semibold text-gray-700 dark:text-gray-300">
                    Número de Documento {!isIdentificationLocked && <span className="text-red-500 font-bold">*</span>}
                  </label>
                  <span className="text-[10px] text-gray-400 font-medium">
                    {isIdentificationLocked ? (form.documento ? "Documento no editable" : "Sin documento registrado") : docConfig.helper}
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="cliente-documento"
                    type="text"
                    required={!isIdentificationLocked}
                    disabled={isIdentificationLocked}
                    readOnly={isIdentificationLocked}
                    tabIndex={isIdentificationLocked ? -1 : 0}
                    aria-required={!isIdentificationLocked}
                    aria-disabled={isIdentificationLocked}
                    aria-invalid={!isIdentificationLocked && (!!existingClient || (!!(touched.documento || submitted) && !!errors.documento))}
                    value={form.documento}
                    maxLength={docConfig.max}
                    onBlur={() => {
                      if (!isIdentificationLocked) handleBlur("documento");
                    }}
                    onChange={(e) => {
                      if (isIdentificationLocked) return;
                      const clean = sanitizeDocumento(e.target.value, form.tipoDocumento);
                      handleChange("documento", clean);
                    }}
                    className={`w-full px-4 py-2.5 border rounded-xl outline-none text-xs transition-colors ${
                      isIdentificationLocked
                        ? "pr-9 bg-gray-100 dark:bg-gray-800/70 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed select-none font-medium"
                        : existingClient || ((touched.documento || submitted) && errors.documento)
                        ? "bg-red-50/50 dark:bg-red-950/20 border-red-500 text-red-900 dark:text-red-200 focus:ring-2 focus:ring-red-400"
                        : isCheckingDoc
                        ? "bg-blue-50/20 border-blue-300 dark:border-blue-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-400"
                        : touched.documento && form.documento && !errors.documento && docCheck.status === "available"
                        ? "bg-emerald-50/10 border-emerald-500/60 dark:border-emerald-500/40 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-emerald-400"
                        : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50"
                    }`}
                    placeholder={isIdentificationLocked ? "Sin documento registrado" : docConfig.helper}
                  />
                  {isIdentificationLocked && (
                    <Lock
                      className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                </div>
                {!isIdentificationLocked && (
                  isCheckingDoc ? (
                    <p className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 mt-1 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      Verificando documento...
                    </p>
                  ) : existingClient ? (
                    <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Número de documento ya registrado
                    </p>
                  ) : (touched.documento || submitted) && errors.documento ? (
                    <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.documento}
                    </p>
                  ) : touched.documento && form.documento && !errors.documento && docCheck.status === "available" ? (
                    <p className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Documento disponible
                    </p>
                  ) : null
                )}
                {isIdentificationLocked && !form.documento && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Sin documento registrado. Se le notificará al cliente por correo para que lo complete.</span>
                  </p>
                )}
              </div>
            </div>

            {isIdentificationLocked && (
              <p className="text-[10.5px] text-gray-500 dark:text-gray-400 italic">
                Por seguridad y validación fiscal, el tipo y número de documento del cliente no se pueden modificar una vez registrados.
              </p>
            )}

            {/* Alerta de Documento Duplicado en Tiempo Real (Ítem 120) */}
            {!isIdentificationLocked && existingClient && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs flex items-start gap-2 animate-fadeIn"
              >
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-rose-800 dark:text-rose-300">Documento ya registrado</p>
                  <p className="text-[11px] text-rose-700 dark:text-rose-400 mt-0.5">
                    Este número de documento ya pertenece a{" "}
                    <strong>{existingOwnerDisplay || "otra persona registrada"}</strong>. No es posible crear el cliente con un documento duplicado.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* ── Nombres y Apellidos ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cliente-nombre" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                Nombres <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                id="cliente-nombre"
                type="text"
                required
                aria-required="true"
                value={form.nombre}
                onBlur={() => handleBlur("nombre")}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s-]*$/.test(val)) {
                    handleChange("nombre", val);
                  }
                }}
                className={`w-full px-4 py-2.5 bg-white dark:bg-gray-800 border rounded-xl text-gray-900 dark:text-gray-100 outline-none text-xs transition-colors ${
                  (touched.nombre || submitted) && errors.nombre
                    ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                    : touched.nombre && form.nombre && !errors.nombre
                    ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                    : "border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-red-500/50"
                }`}
                placeholder="Ej: Juan Carlos"
              />
              {(touched.nombre || submitted) && errors.nombre ? (
                <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {errors.nombre}
                </p>
              ) : touched.nombre && form.nombre && !errors.nombre ? (
                <p className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Nombre válido
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor="cliente-apellidos" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                Apellidos
              </label>
              <input
                id="cliente-apellidos"
                type="text"
                value={form.apellidos}
                onBlur={() => handleBlur("apellidos")}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s-]*$/.test(val)) {
                    handleChange("apellidos", val);
                  }
                }}
                className={`w-full px-4 py-2.5 bg-white dark:bg-gray-800 border rounded-xl text-gray-900 dark:text-gray-100 outline-none text-xs transition-colors ${
                  (touched.apellidos || submitted) && errors.apellidos
                    ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                    : touched.apellidos && form.apellidos && !errors.apellidos
                    ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                    : "border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-red-500/50"
                }`}
                placeholder="Ej: Pérez Gómez"
              />
              {(touched.apellidos || submitted) && errors.apellidos ? (
                <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {errors.apellidos}
                </p>
              ) : touched.apellidos && form.apellidos && !errors.apellidos ? (
                <p className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Apellidos válidos
                </p>
              ) : null}
            </div>
          </div>

          {/* ── Email & Teléfono ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cliente-email" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                Email <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                id="cliente-email"
                type="email"
                required
                aria-required="true"
                value={form.email}
                onBlur={() => handleBlur("email")}
                onChange={(e) => handleChange("email", e.target.value)}
                className={`w-full px-4 py-2.5 bg-white dark:bg-gray-800 border rounded-xl text-gray-900 dark:text-gray-100 outline-none text-xs transition-colors ${
                  (touched.email || submitted) && errors.email
                    ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                    : touched.email && form.email && !errors.email
                    ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                    : "border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-red-500/50"
                }`}
                placeholder="juan.perez@email.com"
              />
              {(touched.email || submitted) && errors.email ? (
                <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {errors.email}
                </p>
              ) : touched.email && form.email && !errors.email ? (
                <p className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Correo electrónico válido
                </p>
              ) : null}
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="cliente-telefono" className="block font-semibold text-gray-700 dark:text-gray-300">
                  Teléfono <span className="text-red-500 font-bold">*</span>
                </label>
                <span className="text-[10px] text-gray-400 font-medium">
                  10 dígitos ({form.telefono.length}/10)
                </span>
              </div>
              <input
                id="cliente-telefono"
                type="text"
                required
                aria-required="true"
                value={form.telefono}
                maxLength={10}
                onBlur={() => handleBlur("telefono")}
                onChange={(e) => {
                  const clean = sanitizeTelefono(e.target.value);
                  handleChange("telefono", clean);
                }}
                className={`w-full px-4 py-2.5 bg-white dark:bg-gray-800 border rounded-xl text-gray-900 dark:text-gray-100 outline-none text-xs transition-colors ${
                  (touched.telefono || submitted) && errors.telefono
                    ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                    : touched.telefono && form.telefono && !errors.telefono
                    ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                    : "border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-red-500/50"
                }`}
                placeholder="3191234567"
              />
              {(touched.telefono || submitted) && errors.telefono ? (
                <p className="flex items-center gap-1 text-[11px] text-red-500 mt-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {errors.telefono}
                </p>
              ) : touched.telefono && form.telefono && !errors.telefono ? (
                <p className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Teléfono móvil válido
                </p>
              ) : null}
            </div>
          </div>

          {/* ── Dirección ── */}
          <div>
            <label htmlFor="cliente-direccion" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
              Dirección
            </label>
            <input
              id="cliente-direccion"
              type="text"
              value={form.direccion}
              onBlur={() => handleBlur("direccion")}
              onChange={(e) => handleChange("direccion", e.target.value)}
              className={`w-full px-4 py-2.5 bg-white dark:bg-gray-800 border rounded-xl text-gray-900 dark:text-gray-100 outline-none text-xs transition-colors ${
                ((touched.direccion || submitted) && errors.direccion) || (form.direccion.trim() && addressValidation.status === "invalid")
                  ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-red-400"
                  : addressValidation.status === "verified"
                  ? "border-emerald-500/60 dark:border-emerald-500/40 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-400"
                  : "border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-red-500/50"
              }`}
              placeholder="Calle 50 # 45-30, Belén, Medellín"
            />
            <MedellinAddressStatus
              status={addressValidation.status}
              error={((touched.direccion || submitted) && errors.direccion) || (form.direccion.trim() ? addressValidation.error : "")}
              verifiedInfo={addressValidation.verifiedInfo}
              showError={Boolean(((touched.direccion || submitted) && errors.direccion) || (form.direccion.trim() && addressValidation.status === "invalid"))}
            />
          </div>

          {/* ── ÍTEM 121: Banner Informativo de Activación por Correo ── */}
          {!isEditing && (
            <div className="p-3.5 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/50 rounded-2xl flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
              <Mail className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                  <span>Activación de Cuenta por Correo</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
                </p>
                <p className="text-[11px] text-blue-700 dark:text-blue-300/90 mt-0.5 leading-relaxed">
                  Se creará automáticamente la cuenta de usuario del cliente y se le enviará un correo de bienvenida con sus credenciales y enlace para que configure su contraseña y active su acceso.
                </p>
              </div>
            </div>
          )}

          {/* ── Nivel de Fidelidad & Descuento (%) ── */}
          <div className="bg-amber-50/40 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/30 rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                <span>⭐ Nivel de Fidelidad (Automatizado)</span>
              </span>
              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 rounded-md">
                3 compras / ciclo
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cliente-tipo-fidelidad" className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                  Nivel Asignado
                </label>
                <select
                  id="cliente-tipo-fidelidad"
                  value={form.tipo}
                  onChange={(e) => handleTipoChange(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-red-500/50 text-xs cursor-pointer font-bold"
                >
                  <option value="VIP">VIP (15% OFF)</option>
                  <option value="Frecuente">Frecuente (10% OFF)</option>
                  <option value="Regular">Regular (5% OFF)</option>
                  <option value="Nuevo">Nuevo (0%)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                  Descuento Automático
                </label>
                <input
                  type="text"
                  readOnly
                  aria-label="Descuento automático asignado"
                  value={`${form.descuentoPorcentaje}% de descuento`}
                  className="w-full px-3 py-2 bg-gray-100 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-700 dark:text-gray-300 font-bold cursor-not-allowed outline-none select-none text-xs"
                />
              </div>
            </div>

            {cliente && cliente.fidelidad && form.tipo !== "Nuevo" && (
              <div className="mt-2 p-2.5 bg-white/70 dark:bg-gray-800/70 rounded-xl border border-amber-200/50 dark:border-amber-800/40 text-[11px] space-y-1">
                <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                  <span className="font-semibold">Vigencia de Nivel:</span>
                  <span className="font-black text-emerald-600 dark:text-emerald-400">
                    {cliente.fidelidad.enGracia ? (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="w-3 h-3" />
                        <span>En Gracia: {cliente.fidelidad.diasGraciaRestantes || 0} días restantes</span>
                      </span>
                    ) : cliente.fidelidad.expirado || cliente.fidelidad.diasRestantes === 0 ? (
                      <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                        <Clock className="w-3 h-3" />
                        <span>Ciclo vencido (por renovar)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>{cliente.fidelidad.diasRestantes !== null && cliente.fidelidad.diasRestantes !== undefined ? cliente.fidelidad.diasRestantes : 30} días restantes</span>
                      </span>
                    )}
                  </span>
                </div>
                {cliente.fidelidad.fechaVencimientoNivel && (
                  <div className="flex items-center justify-between text-[10px] text-gray-400">
                    <span>Fecha de Renovación / Vencimiento:</span>
                    <span className="font-bold">{new Date(cliente.fidelidad.fechaVencimientoNivel).toLocaleDateString('es-CO')}</span>
                  </div>
                )}
              </div>
            )}

            <p className="text-[10.5px] text-gray-500 dark:text-gray-400 flex items-start gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>Fidelización: cada 3 compras acumuladas desbloquean beneficios y descuentos para la siguiente compra.</span>
            </p>
          </div>

          {/* Autorización de tratamiento de datos personales (Ley 1581 de 2012) */}
          {!isEditing && (
            <AceptacionLegalCheckbox
              id="cliente-modal-politica-datos"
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

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!!existingClient || isCheckingDoc || isSubmitting}
              title={
                existingClient
                  ? "No es posible crear cliente con un número de documento que ya pertenece a otra persona"
                  : isCheckingDoc
                  ? "Verificando disponibilidad del documento..."
                  : ""
              }
              className={`px-6 py-2.5 text-xs font-bold text-white rounded-xl transition-all shadow-xs ${
                existingClient || isCheckingDoc || isSubmitting
                  ? "bg-gray-400 dark:bg-gray-700 cursor-not-allowed opacity-60"
                  : "bg-[#c95454] hover:bg-[#ad4242] cursor-pointer"
              }`}
            >
              {isSubmitting ? "Guardando..." : isEditing ? "Guardar Cambios" : "Crear Cliente"}
            </button>
          </div>
        </form>

    </ModalOrPageView>
  );
}

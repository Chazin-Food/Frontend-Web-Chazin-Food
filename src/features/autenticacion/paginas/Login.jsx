import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { useAuth, getLoginErrorToast } from "@/features/autenticacion/hooks/useAuth";
import { loadPrefs } from "@/shared/utils/secureStorage";
const GoogleAuthButton = lazy(() => import("@/features/autenticacion/componentes/GoogleAuthButton").then((m) => ({ default: m.GoogleAuthButton })));
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ChefHat,
  Sparkles,
  User,
  UserPlus,
  LogIn,
  Phone,
  MapPin,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Check
} from "lucide-react";
import { useToast } from "@/shared/context/ToastContext";
import logoImg from "@/shared/assets/logo_optimized.webp";
import {
  sanitizeTelefono,
  sanitizeDocumento,
  getDocConfig,
  validateTelefono,
  validateDocumento,
  validateNombre,
  validateEmail
} from "@/shared/utils/validationUtils";
import { AceptacionLegalCheckbox } from "@/shared/components/ui/PoliticaDatosModal";

const TIPOS_DOC_OPTIONS = [
  { value: "C.C.", label: "C.C. (Cédula de Ciudadanía)" },
  { value: "T.I.", label: "T.I. (Tarjeta de Identidad)" },
  { value: "C.E.", label: "C.E. (Cédula de Extranjería)" },
  { value: "Pasaporte", label: "Pasaporte" },
  { value: "PPT", label: "PPT (Permiso por Protección Temporal)" }
];

export function Login() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") === "register" ? "register" : "login";
  const [tab, setTab] = useState(initialTab);
  const [loginCorreo, setLoginCorreo] = useState("");
  const [loginContraseña, setLoginContraseña] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isLoginLoading, setIsLoginLoading] = useState(false);

  const [regNombre, setRegNombre] = useState("");
  const [regApellidos, setRegApellidos] = useState("");
  const [regTipoDocumento, setRegTipoDocumento] = useState("C.C.");
  const [isTipoDocOpen, setIsTipoDocOpen] = useState(false);
  const tipoDocRef = useRef(null);

  const [regDocumento, setRegDocumento] = useState("");
  const [regCorreo, setRegCorreo] = useState("");
  const [regTelefono, setRegTelefono] = useState("");
  const [regDireccion, setRegDireccion] = useState("");
  const [regContraseña, setRegContraseña] = useState("");
  const [regConfirmar, setRegConfirmar] = useState("");
  const [regAceptaPolitica, setRegAceptaPolitica] = useState(false);
  const [regPoliticaError, setRegPoliticaError] = useState("");

  const [showRegPassword, setShowRegPassword] = useState(false);
  const [isRegLoading, setIsRegLoading] = useState(false);

  // Control de campos interactuados para mostrar validaciones en tiempo real
  const [touched, setTouched] = useState({});

  const { login, register, user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab === "register" || paramTab === "login") {
      setTab(paramTab);
    }
  }, [searchParams]);

  const requestedEmailParam = String(searchParams.get("email") || "").trim();
  const currentUserEmail = String(user?.email || user?.correo || "").trim().toLowerCase();
  const isSwitchAccountPrompt = Boolean(
    isAuthenticated &&
    user &&
    ((requestedEmailParam && currentUserEmail && currentUserEmail !== requestedEmailParam.toLowerCase()) ||
      (!requestedEmailParam && searchParams.get("switchAccount") === "1"))
  );

  useEffect(() => {
    if (requestedEmailParam) {
      setLoginCorreo(requestedEmailParam);
      if (isSwitchAccountPrompt) {
        setLoginContraseña("");
      }
    }
  }, [requestedEmailParam, isSwitchAccountPrompt]);

  const rawRedirect = searchParams.get("redirect") || "";
  const safeRedirectTarget =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") && !rawRedirect.startsWith("/login")
      ? rawRedirect
      : "/";

  const resolvePostLoginTarget = (loggedUser) => {
    const rawRol = typeof loggedUser?.rol === "object" ? loggedUser?.rol?.nombre : loggedUser?.rol;
    const roleName = String(rawRol || "").toLowerCase().trim();
    const isClienteUser = !loggedUser || roleName === "cliente" || Number(loggedUser?.idRol) === 4;
    // Evitar que un redirect residual de cliente (/perfil) abra el modal de perfil al iniciar como staff/admin
    if (!isClienteUser && safeRedirectTarget.startsWith("/perfil") && !requestedEmailParam) {
      return "/";
    }
    return safeRedirectTarget;
  };

  const handleGoogleSuccess = (loggedUser) => {
    navigate(resolvePostLoginTarget(loggedUser), { replace: true });
  };

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event) {
      if (tipoDocRef.current && !tipoDocRef.current.contains(event.target)) {
        setIsTipoDocOpen(false);
      }
    }
    if (isTipoDocOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isTipoDocOpen]);

  // Evitar que el autocompletado del navegador ensucie el registro con credenciales guardadas
  useEffect(() => {
    if (tab === "register") {
      const timer = setTimeout(() => {
        setRegDireccion((prev) => (prev.includes("@") ? "" : prev));
        setRegContraseña((prev) => (!touched.regContraseña && prev ? "" : prev));
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [tab, touched.regContraseña]);

  useEffect(() => {
    const wasDark = document.documentElement.classList.contains("dark");
    if (wasDark) document.documentElement.classList.remove("dark");
    return () => {
      if (loadPrefs().darkMode) {
        document.documentElement.classList.add("dark");
      }
    };
  }, []);

  const markTouched = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  // Validaciones en tiempo real para LOGIN
  const getLoginCorreoError = () => {
    if (!touched.loginCorreo && !loginCorreo) return "";
    return validateEmail(loginCorreo).error;
  };

  const getLoginContraseñaError = () => {
    if (!touched.loginContraseña && !loginContraseña) return "";
    if (!loginContraseña) return "La contraseña es requerida.";
    if (loginContraseña.length < 6) return "La contraseña debe tener al menos 6 caracteres.";
    return "";
  };

  // Validaciones en tiempo real para REGISTRO
  const getRegNombreError = () => {
    if (!touched.regNombre && !regNombre) return "";
    return validateNombre(regNombre, "nombre").error;
  };

  const getRegApellidosError = () => {
    if (!touched.regApellidos && !regApellidos) return "";
    return validateNombre(regApellidos, "apellido").error;
  };

  const getRegDocumentoError = () => {
    if (!touched.regDocumento && !regDocumento) return "";
    return validateDocumento(regDocumento, regTipoDocumento).error;
  };

  const getRegTelefonoError = () => {
    if (!touched.regTelefono && !regTelefono) return "";
    if (!regTelefono.trim()) {
      return "El número de teléfono es obligatorio.";
    }
    if (regTelefono.length < 10) {
      return `Debe tener 10 dígitos (llevas ${regTelefono.length}/10).`;
    }
    return "";
  };

  const getRegCorreoError = () => {
    if (!touched.regCorreo && !regCorreo) return "";
    return validateEmail(regCorreo).error;
  };

  const getRegDireccionError = () => {
    if (!touched.regDireccion && !regDireccion) return "";
    if (!regDireccion.trim()) return "La dirección de entrega es obligatoria.";
    if (regDireccion.trim().length < 5) return "Ingresa una dirección completa (ej: Calle 12 # 34-56).";
    return "";
  };

  const getRegContraseñaError = () => {
    if (!touched.regContraseña && !regContraseña) return "";
    if (!regContraseña) return "La contraseña es requerida.";
    if (regContraseña.length < 6) return `Mínimo 6 caracteres (llevas ${regContraseña.length}).`;
    return "";
  };

  const getRegConfirmarError = () => {
    if (!touched.regConfirmar && !regConfirmar) return "";
    if (!regConfirmar) return "Por favor confirma tu contraseña.";
    if (regConfirmar !== regContraseña) return "Las contraseñas no coinciden.";
    return "";
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setTouched({ loginCorreo: true, loginContraseña: true });

    const emailCheck = validateEmail(loginCorreo);
    if (!emailCheck.isValid) {
      toast.error("Correo inválido", emailCheck.error);
      return;
    }

    if (!loginContraseña || loginContraseña.length < 6) {
      toast.error("Contraseña inválida", "La contraseña debe tener al menos 6 caracteres");
      return;
    }

    setIsLoginLoading(true);
    const result = await login(loginCorreo, loginContraseña);
    if (result === true || result?.success) {
      toast.success("¡Bienvenido!", "Inicio de sesión exitoso");
      navigate(resolvePostLoginTarget(result?.user), { replace: true });
    } else {
      const [errTitle, errMsg] = getLoginErrorToast(result);
      toast.error(errTitle, errMsg);
    }
    setIsLoginLoading(false);
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setTouched({
      regNombre: true,
      regApellidos: true,
      regDocumento: true,
      regCorreo: true,
      regTelefono: true,
      regDireccion: true,
      regContraseña: true,
      regConfirmar: true
    });

    const nomVal = validateNombre(regNombre, "nombre");
    if (!nomVal.isValid) {
      toast.error("Nombre inválido", nomVal.error);
      return;
    }

    const apeVal = validateNombre(regApellidos, "apellido");
    if (!apeVal.isValid) {
      toast.error("Apellidos inválidos", apeVal.error);
      return;
    }

    const docVal = validateDocumento(regDocumento, regTipoDocumento);
    if (!docVal.isValid) {
      toast.error("Documento inválido", docVal.error);
      return;
    }

    const emailCheck = validateEmail(regCorreo);
    if (!emailCheck.isValid) {
      toast.error("Correo inválido", emailCheck.error);
      return;
    }

    if (!regTelefono.trim()) {
      toast.error("Teléfono requerido", "El número de teléfono es obligatorio");
      return;
    }
    const telVal = validateTelefono(regTelefono);
    if (!telVal.isValid) {
      toast.error("Teléfono inválido", telVal.error);
      return;
    }

    if (!regDireccion.trim() || regDireccion.trim().length < 5) {
      toast.error("Dirección requerida", "Ingresa una dirección de entrega completa");
      return;
    }

    if (regContraseña.length < 6) {
      toast.error("Contraseña débil", "La contraseña debe tener al menos 6 caracteres");
      return;
    }
    if (regContraseña !== regConfirmar) {
      toast.error("Contraseñas no coinciden", "Verifica que ambas contraseñas sean iguales");
      return;
    }
    if (!regAceptaPolitica) {
      const legalErr = "Debes aceptar los Términos y Condiciones y la Política de Tratamiento de Datos (Ley 1581 de 2012).";
      setRegPoliticaError(legalErr);
      toast.error("Aceptación legal requerida", legalErr);
      return;
    }
    setRegPoliticaError("");
    setIsRegLoading(true);

    const result = await register({
      idUsuario: sanitizeDocumento(regDocumento, regTipoDocumento),
      nombre: regNombre.trim(),
      apellidos: regApellidos.trim(),
      tipoDocumento: regTipoDocumento,
      telefono: sanitizeTelefono(regTelefono) || null,
      direccion: regDireccion.trim(),
      email: regCorreo.trim(),
      contrasena: regContraseña
    });

    if (result.success) {
      toast.success("¡Cuenta creada!", result.message);
      navigate(safeRedirectTarget, { replace: true });
    } else {
      toast.error("Error al registrar", result.message);
    }
    setIsRegLoading(false);
  };

  const getInputClass = (hasError, isOk) =>
    `relative w-full pl-11 pr-4 py-2.5 border rounded-xl transition-all outline-none text-sm ${
      hasError
        ? "border-red-400 bg-red-50/40 text-red-900 focus:ring-2 focus:ring-red-300/60 focus:border-red-400"
        : isOk
        ? "border-emerald-400/80 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-400/20"
        : "border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#c95454] focus:ring-2 focus:ring-[#c95454]/15"
    }`;

  const getInputWithRightClass = (hasError, isOk) =>
    `relative w-full pl-11 pr-11 py-2.5 border rounded-xl transition-all outline-none text-sm ${
      hasError
        ? "border-red-400 bg-red-50/40 text-red-900 focus:ring-2 focus:ring-red-300/60 focus:border-red-400"
        : isOk
        ? "border-emerald-400/80 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-400/20"
        : "border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#c95454] focus:ring-2 focus:ring-[#c95454]/15"
    }`;

  const getRegInputClass = (hasError, isOk) =>
    `relative w-full pl-9 pr-3 py-2 border rounded-xl transition-all outline-none text-xs sm:text-[13px] ${
      hasError
        ? "border-red-400 bg-red-50/40 text-red-900 focus:ring-2 focus:ring-red-300/60 focus:border-red-400"
        : isOk
        ? "border-emerald-400/80 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-400/20"
        : "border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#c95454] focus:ring-2 focus:ring-[#c95454]/15"
    }`;

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden bg-white flex flex-col lg:flex-row">
      {/* ═══ PANEL IZQUIERDO EDITORIAL (SOLO DESKTOP lg+) — ROJO PASTEL SUAVE ═══ */}
      <aside className="hidden lg:flex lg:w-[42%] xl:w-[44%] relative overflow-hidden bg-gradient-to-br from-[#fff5f5] via-[#fdecec] to-[#fae0e1] border-r border-[#f5d4d4]/80 flex-col justify-between p-10 xl:p-12 select-none">
        {/* Esferas pastel suaves */}
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#efb1b3]/30 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-28 -right-20 w-80 h-80 rounded-full bg-[#e38484]/25 blur-3xl pointer-events-none" />

        {/* Logo y regreso al menú */}
        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-3 group" title="Volver al inicio">
            <div className="w-11 h-11 rounded-2xl bg-white p-1.5 shadow-sm border border-[#f5d4d4] group-hover:scale-105 transition-transform">
              <img src={logoImg} alt="Chazin Food" width="44" height="44" loading="eager" decoding="async" className="w-full h-full object-contain" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-800 block leading-tight">
                Chazin <span className="text-[#c95454]">Food</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500">Cocina Urbana Artesanal</span>
            </div>
          </Link>
        </div>

        {/* Contenido editorial central */}
        <div className="relative z-10 space-y-6 my-auto py-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 border border-[#f5d4d4] text-[#ad4242] text-xs font-semibold shadow-2xs">
            <ChefHat className="w-3.5 h-3.5 text-[#c95454]" />
            <span>Experiencia gastronómica y gestión integral</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl xl:text-4xl font-black tracking-tight text-slate-800 leading-[1.15]">
              {tab === "login" ? (
                <>
                  Bienvenido de vuelta a{" "}
                  <span className="text-[#c95454]">Chazin Food</span>
                </>
              ) : (
                <>
                  Únete a la familia{" "}
                  <span className="text-[#c95454]">Chazin Food</span>
                </>
              )}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-md">
              {tab === "login"
                ? "Accede a tu cuenta para gestionar pedidos, explorar nuestras recetas artesanales y disfrutar beneficios exclusivos."
                : "Crea tu cuenta en segundos para personalizar tus platos, acumular beneficios de fidelidad y seguir tus pedidos en vivo."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 pt-1 max-w-md">
            {[
              { title: "100% Fresco y Artesanal", desc: "Ingredientes seleccionados y preparación al momento" },
              { title: "Programa de Fidelidad", desc: "Descuentos automáticos del 5%, 10% y 15% según tu racha" },
              { title: "Acceso Seguro", desc: "Protección de datos Ley 1581 e inicio rápido con Google" }
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3 p-3 rounded-2xl bg-white/75 border border-[#f5d4d4]/70 backdrop-blur-xs">
                <span className="w-6 h-6 rounded-lg bg-[#fdeaea] text-[#c95454] flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                </span>
                <div>
                  <p className="text-xs font-bold text-slate-800">{item.title}</p>
                  <p className="text-[11px] text-slate-500 leading-snug">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer del panel izquierdo */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-500">
          <span>Medellín, Colombia</span>
          <Link to="/" className="font-semibold text-[#ad4242] hover:underline">
            Explorar menú sin cuenta →
          </Link>
        </div>
      </aside>

      {/* ═══ PANEL DERECHO: FORMULARIO COMPACTO SIN SCROLL EN DESKTOP ═══ */}
      <main className="flex-1 bg-white flex flex-col items-center justify-center p-4 sm:p-6 lg:px-10 lg:py-4 lg:overflow-hidden">
        <div className={`w-full ${tab === "register" ? "max-w-[540px]" : "max-w-[420px]"} transition-all duration-300`}>
          {/* Header compacto solo en móvil/tablet (< lg) */}
          <div className="lg:hidden flex items-center justify-center gap-3 mb-4">
            <Link to="/" className="w-11 h-11 rounded-2xl bg-[#fff5f5] p-1.5 border border-[#f5d4d4] shadow-2xs shrink-0">
              <img src={logoImg} alt="Chazin Food" width="44" height="44" loading="eager" decoding="async" className="w-full h-full object-contain" />
            </Link>
            <div className="text-left">
              <h1 className="text-xl font-black text-slate-800 leading-tight">
                Chazin <span className="text-[#c95454]">Food</span>
              </h1>
              <p className="text-[11px] text-slate-500 font-medium flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#c95454]" />
                Sistema de Gestión
              </p>
            </div>
          </div>

          {/* Segmented Tab Switcher limpio */}
          <div className="p-1 bg-slate-100/90 rounded-2xl grid grid-cols-2 gap-1 mb-4 border border-slate-200/70">
            <button
              type="button"
              onClick={() => setTab("login")}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all cursor-pointer ${
                tab === "login"
                  ? "bg-white text-[#ad4242] shadow-xs border border-[#f5d4d4]/80"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <LogIn className="w-4 h-4" />
              Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={() => setTab("register")}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all cursor-pointer ${
                tab === "register"
                  ? "bg-white text-[#ad4242] shadow-xs border border-[#f5d4d4]/80"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Registrarse
            </button>
          </div>

          {/* Contenedor del formulario limpio en blanco */}
          <div className={`bg-white rounded-2xl border border-slate-200/80 shadow-xs ${tab === "register" ? "p-4 sm:p-5" : "p-5 sm:p-6"}`}>
            {isSwitchAccountPrompt && (
              <div className="mb-3 p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 text-amber-900 text-xs leading-snug">
                <p className="font-semibold mb-0.5">Cambio de cuenta requerido</p>
                <p>
                  Este enlace pertenece a <span className="font-bold">{requestedEmailParam || "otra cuenta"}</span>, pero sigue abierta la sesión de{" "}
                  <span className="font-bold">{user?.email || user?.nombre}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="mt-1 inline-flex items-center gap-1 text-amber-800 font-bold underline hover:text-amber-950 cursor-pointer"
                >
                  Cerrar sesión actual ({user?.email || user?.nombre})
                </button>
              </div>
            )}

            {/* LOGIN */}
            {tab === "login" && (
              <form onSubmit={handleLogin} className="space-y-3.5">
                <div className="mb-1">
                  <h2 className="text-lg font-bold text-slate-800">Iniciar Sesión</h2>
                  <p className="text-xs text-slate-500">Ingresa tus credenciales para continuar</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Correo Electrónico <span className="text-[#c95454]">*</span>
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-4 h-4 transition-colors z-10" />
                    <input
                      type="email"
                      value={loginCorreo}
                      onChange={(e) => {
                        setLoginCorreo(e.target.value);
                        markTouched("loginCorreo");
                      }}
                      onBlur={() => markTouched("loginCorreo")}
                      className={getInputClass(!!getLoginCorreoError(), touched.loginCorreo && !getLoginCorreoError())}
                      placeholder="usuario@chazinfood.com"
                    />
                  </div>
                  {getLoginCorreoError() && (
                    <p className="mt-1 text-[11px] font-medium text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{getLoginCorreoError()}</span>
                    </p>
                  )}
                  {touched.loginCorreo && !getLoginCorreoError() && loginCorreo && (
                    <p className="mt-1 text-[11px] font-medium text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Correo válido</span>
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Contraseña <span className="text-[#c95454]">*</span>
                    </label>
                    <Link to="/forgot-password" className="text-xs text-[#ad4242] hover:text-[#91383d] font-semibold hover:underline transition-colors">
                      ¿Olvidaste tu contraseña?
                    </Link>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-4 h-4 transition-colors z-10" />
                    <input
                      type={showLoginPassword ? "text" : "password"}
                      value={loginContraseña}
                      autoComplete={isSwitchAccountPrompt ? "new-password" : "current-password"}
                      onChange={(e) => {
                        setLoginContraseña(e.target.value);
                        markTouched("loginContraseña");
                      }}
                      onBlur={() => markTouched("loginContraseña")}
                      className={getInputWithRightClass(!!getLoginContraseñaError(), touched.loginContraseña && !getLoginContraseñaError())}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#c95454] transition-colors z-10 cursor-pointer"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {getLoginContraseñaError() && (
                    <p className="mt-1 text-[11px] font-medium text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{getLoginContraseñaError()}</span>
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoginLoading || !loginCorreo.includes("@")}
                  className="relative w-full bg-[#c95454] hover:bg-[#ad4242] text-white font-bold py-3 px-4 rounded-xl transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed overflow-hidden group text-sm cursor-pointer"
                >
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    {isLoginLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Ingresando...
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        Iniciar Sesión
                      </>
                    )}
                  </span>
                </button>

                <div className="relative my-3">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200"></div>
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase">
                    <span className="bg-white px-2.5 text-slate-400 font-medium">O continúa con</span>
                  </div>
                </div>

                <Suspense fallback={<div className="w-full h-[40px] rounded-xl bg-slate-100 animate-pulse" />}>
                  <GoogleAuthButton onSuccess={handleGoogleSuccess} />
                </Suspense>
              </form>
            )}

            {/* REGISTRO — Grid compacto 2 columnas diseñado para caber 100% sin scroll */}
            {tab === "register" && (
              <form onSubmit={handleRegister} className="space-y-2.5" noValidate autoComplete="off">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <h2 className="text-base font-bold text-slate-800">Crear cuenta</h2>
                  <p className="text-[11px] text-slate-400">
                    Campos con <span className="text-[#c95454] font-bold">*</span> obligatorios
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
                  {/* Tipo de Documento */}
                  <div className="relative" ref={tipoDocRef}>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Tipo de Documento <span className="text-[#c95454]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsTipoDocOpen(!isTipoDocOpen)}
                      className="relative w-full pl-9 pr-8 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#c95454]/15 focus:border-[#c95454] hover:border-slate-300 transition-all bg-slate-50/60 outline-none text-xs sm:text-[13px] text-slate-800 text-left flex items-center justify-between cursor-pointer"
                    >
                      <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5" />
                      <span className="truncate">
                        {TIPOS_DOC_OPTIONS.find((opt) => opt.value === regTipoDocumento)?.label || regTipoDocumento}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                          isTipoDocOpen ? "rotate-180 text-[#c95454]" : ""
                        }`}
                      />
                    </button>

                    {isTipoDocOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-xl shadow-xl border border-slate-200 p-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                        <div className="space-y-0.5">
                          {TIPOS_DOC_OPTIONS.map((opt) => {
                            const isSelected = regTipoDocumento === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setRegTipoDocumento(opt.value);
                                  setRegDocumento(sanitizeDocumento(regDocumento, opt.value));
                                  setIsTipoDocOpen(false);
                                  markTouched("regDocumento");
                                }}
                                className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center justify-between cursor-pointer ${
                                  isSelected
                                    ? "bg-[#fff5f5] text-[#ad4242] font-semibold"
                                    : "text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                <span>{opt.label}</span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-[#c95454] shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Número de Documento */}
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        N° Documento <span className="text-[#c95454]">*</span>
                      </label>
                      <span className="text-[10px] text-slate-400">{getDocConfig(regTipoDocumento).helper}</span>
                    </div>
                    <div className="relative group">
                      <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-3.5 h-3.5 transition-colors z-10" />
                      <input
                        type="text"
                        value={regDocumento}
                        maxLength={getDocConfig(regTipoDocumento).max}
                        onChange={(e) => {
                          setRegDocumento(sanitizeDocumento(e.target.value, regTipoDocumento));
                          markTouched("regDocumento");
                        }}
                        onBlur={() => markTouched("regDocumento")}
                        className={getRegInputClass(!!getRegDocumentoError(), touched.regDocumento && !getRegDocumentoError())}
                        placeholder={getDocConfig(regTipoDocumento).helper}
                      />
                    </div>
                    {getRegDocumentoError() && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getRegDocumentoError()}</span>
                      </p>
                    )}
                  </div>

                  {/* Nombres */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Nombres <span className="text-[#c95454]">*</span>
                    </label>
                    <div className="relative group">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-3.5 h-3.5 transition-colors z-10" />
                      <input
                        type="text"
                        name="reg_first_name"
                        autoComplete="off"
                        value={regNombre}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[@0-9]/g, "");
                          setRegNombre(val);
                          markTouched("regNombre");
                        }}
                        onBlur={() => markTouched("regNombre")}
                        className={getRegInputClass(!!getRegNombreError(), touched.regNombre && !getRegNombreError())}
                        placeholder="Juan"
                      />
                    </div>
                    {getRegNombreError() && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getRegNombreError()}</span>
                      </p>
                    )}
                  </div>

                  {/* Apellidos */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Apellidos <span className="text-[#c95454]">*</span>
                    </label>
                    <div className="relative group">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-3.5 h-3.5 transition-colors z-10" />
                      <input
                        type="text"
                        name="reg_last_name"
                        autoComplete="off"
                        value={regApellidos}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[@0-9]/g, "");
                          setRegApellidos(val);
                          markTouched("regApellidos");
                        }}
                        onBlur={() => markTouched("regApellidos")}
                        className={getRegInputClass(!!getRegApellidosError(), touched.regApellidos && !getRegApellidosError())}
                        placeholder="Pérez"
                      />
                    </div>
                    {getRegApellidosError() && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getRegApellidosError()}</span>
                      </p>
                    )}
                  </div>

                  {/* Teléfono */}
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Teléfono <span className="text-[#c95454]">*</span>
                      </label>
                      <span className="text-[10px] text-slate-400">{regTelefono.length}/10</span>
                    </div>
                    <div className="relative group">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-3.5 h-3.5 transition-colors z-10" />
                      <input
                        type="tel"
                        value={regTelefono}
                        maxLength={10}
                        onChange={(e) => {
                          setRegTelefono(sanitizeTelefono(e.target.value));
                          markTouched("regTelefono");
                        }}
                        onBlur={() => markTouched("regTelefono")}
                        className={getRegInputClass(
                          !!getRegTelefonoError(),
                          touched.regTelefono && !getRegTelefonoError() && regTelefono.length === 10
                        )}
                        placeholder="3190000000"
                        inputMode="numeric"
                      />
                    </div>
                    {getRegTelefonoError() && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getRegTelefonoError()}</span>
                      </p>
                    )}
                  </div>

                  {/* Correo */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Correo Electrónico <span className="text-[#c95454]">*</span>
                    </label>
                    <div className="relative group">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-3.5 h-3.5 transition-colors z-10" />
                      <input
                        type="email"
                        name="reg_user_email"
                        autoComplete="off"
                        value={regCorreo}
                        onChange={(e) => {
                          setRegCorreo(e.target.value);
                          markTouched("regCorreo");
                        }}
                        onBlur={() => markTouched("regCorreo")}
                        className={getRegInputClass(!!getRegCorreoError(), touched.regCorreo && !getRegCorreoError())}
                        placeholder="tu@correo.com"
                      />
                    </div>
                    {getRegCorreoError() && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getRegCorreoError()}</span>
                      </p>
                    )}
                  </div>

                  {/* Dirección */}
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Dirección de Entrega <span className="text-[#c95454]">*</span>
                    </label>
                    <div className="relative group">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-3.5 h-3.5 transition-colors z-10" />
                      <input
                        type="text"
                        name="delivery_address_reg"
                        autoComplete="street-address"
                        value={regDireccion}
                        onChange={(e) => {
                          setRegDireccion(e.target.value);
                          markTouched("regDireccion");
                        }}
                        onBlur={() => markTouched("regDireccion")}
                        className={getRegInputClass(!!getRegDireccionError(), touched.regDireccion && !getRegDireccionError())}
                        placeholder="Calle 12 # 34-56"
                      />
                    </div>
                    {getRegDireccionError() && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getRegDireccionError()}</span>
                      </p>
                    )}
                  </div>

                  {/* Contraseña con toggle integrado (ahorra fila vertical!) */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Contraseña <span className="text-[#c95454]">*</span>
                    </label>
                    <div className="relative group">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-3.5 h-3.5 transition-colors z-10" />
                      <input
                        type={showRegPassword ? "text" : "password"}
                        name="new_user_reg_password"
                        autoComplete="new-password"
                        value={regContraseña}
                        onChange={(e) => {
                          setRegContraseña(e.target.value);
                          markTouched("regContraseña");
                        }}
                        onBlur={() => markTouched("regContraseña")}
                        className={`${getRegInputClass(!!getRegContraseñaError(), touched.regContraseña && !getRegContraseñaError())} pr-9`}
                        placeholder="Mín. 6 caracteres"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword(!showRegPassword)}
                        aria-label={showRegPassword ? "Ocultar contraseñas" : "Mostrar contraseñas"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#c95454] transition-colors cursor-pointer z-10"
                      >
                        {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {getRegContraseñaError() && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getRegContraseñaError()}</span>
                      </p>
                    )}
                  </div>

                  {/* Confirmar Contraseña */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Confirmar Contraseña <span className="text-[#c95454]">*</span>
                    </label>
                    <div className="relative group">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#c95454] w-3.5 h-3.5 transition-colors z-10" />
                      <input
                        type={showRegPassword ? "text" : "password"}
                        name="new_user_reg_confirm_password"
                        autoComplete="new-password"
                        value={regConfirmar}
                        onChange={(e) => {
                          setRegConfirmar(e.target.value);
                          markTouched("regConfirmar");
                        }}
                        onBlur={() => markTouched("regConfirmar")}
                        className={getRegInputClass(!!getRegConfirmarError(), touched.regConfirmar && !getRegConfirmarError())}
                        placeholder="Repite contraseña"
                      />
                    </div>
                    {getRegConfirmarError() && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getRegConfirmarError()}</span>
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2 pt-0.5">
                    <AceptacionLegalCheckbox
                      id="login-reg-aceptacion-legal"
                      checked={regAceptaPolitica}
                      onChange={(val) => {
                        setRegAceptaPolitica(val);
                        if (val) setRegPoliticaError("");
                      }}
                      error={regPoliticaError}
                      context="register"
                    />
                  </div>
                </div>

                {/* Acciones en fila compacta en desktop para evitar overflow vertical */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 items-center">
                  <button
                    type="submit"
                    disabled={isRegLoading || !regCorreo.includes("@") || regTelefono.length !== 10}
                    className="w-full bg-[#c95454] hover:bg-[#ad4242] text-white font-bold py-2.5 px-4 rounded-xl transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2"
                  >
                    {isRegLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Creando...
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        Crear Cuenta
                      </>
                    )}
                  </button>

                  <Suspense fallback={<div className="w-full h-[40px] rounded-xl bg-slate-100 animate-pulse" />}>
                    <GoogleAuthButton onSuccess={handleGoogleSuccess} text="signup_with" />
                  </Suspense>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

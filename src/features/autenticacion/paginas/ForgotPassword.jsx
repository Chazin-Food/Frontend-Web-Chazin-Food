import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Mail, Send, AlertCircle, CheckCircle2 } from "lucide-react";
import { useToast } from "@/shared/context/ToastContext";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { loadPrefs } from "@/shared/utils/secureStorage";
import { validateEmail } from "@/shared/utils/validationUtils";

export function ForgotPassword() {
  const navigate = useNavigate();
  const toast = useToast();
  const { isAuthenticated } = useAuth();
  const [correo, setCorreo] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [touched, setTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState("");
  const [serverErrorCode, setServerErrorCode] = useState("");

  // Mantener siempre modo claro en pantallas de autenticación (evita overrides globales .dark)
  useEffect(() => {
    const wasDark = document.documentElement.classList.contains("dark");
    if (wasDark) document.documentElement.classList.remove("dark");
    return () => {
      if (loadPrefs().darkMode) {
        document.documentElement.classList.add("dark");
      }
    };
  }, []);

  const emailValidation = validateEmail(correo);
  const emailError = (touched || submitted) ? emailValidation.error : "";
  const activeError = emailError || serverError;
  const isEmailValid = (touched || submitted) && emailValidation.isValid && !serverError && correo.trim().length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    setTouched(true);
    setServerError("");
    setServerErrorCode("");
    if (!emailValidation.isValid) {
      toast.error("Correo inválido", emailValidation.error || "Por favor ingresa un correo electrónico válido");
      return;
    }
    const cleanEmail = correo.trim();
    setIsLoading(true);
    try {
      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
      const response = await fetch(`${API_URL}/usuarios/recuperar-contrasena`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail })
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        setServerError("");
        setServerErrorCode("");
        setEmailSent(true);
        toast.success("¡Correo enviado!", data.message || "Revisa tu bandeja de entrada para restablecer tu contraseña");
      } else {
        const isNotRegistered =
          response.status === 404 ||
          data?.code === "EMAIL_NOT_REGISTERED" ||
          String(data?.message || "").toLowerCase().includes("no está registrado");
        const errMsg =
          data?.message ||
          (isNotRegistered
            ? "Este correo electrónico no está registrado en el sistema."
            : "No se pudo enviar el correo de recuperación");
        setServerError(errMsg);
        setServerErrorCode(isNotRegistered ? "EMAIL_NOT_REGISTERED" : (data?.code || "ERROR"));
        toast.error(isNotRegistered ? "Correo no registrado" : "Error", errMsg);
      }
    } catch (err) {
      console.error("Error en forgot-password:", err);
      const connMsg = "No se pudo conectar con el servidor. Intenta nuevamente.";
      setServerError(connMsg);
      setServerErrorCode("NETWORK_ERROR");
      toast.error("Error de conexión", connMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white relative overflow-hidden flex items-center justify-center p-4">
      {/* Decorative circles background */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-gradient-to-br from-[#f7d4d4]/45 to-[#fdeaea]/20 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-gradient-to-br from-[#fdeaea]/40 to-[#fff5f5]/20 rounded-full blur-3xl translate-x-1/2 translate-y-1/2" />

      {/* Dot pattern */}
      <div className="absolute inset-0 opacity-[0.04]" style={{
        backgroundImage: "radial-gradient(circle, #ad4242 1px, transparent 1px)",
        backgroundSize: "30px 30px"
      }} />

      {/* SVG Wave decoration */}
      <svg className="absolute bottom-0 left-0 w-full h-32 opacity-20" viewBox="0 0 1440 320" preserveAspectRatio="none">
        <path fill="#ebb2b2" fillOpacity="1" d="M0,96L48,112C96,128,192,160,288,160C384,160,480,128,576,112C672,96,768,96,864,112C960,128,1056,160,1152,165.3C1248,171,1344,149,1392,138.7L1440,128L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z" />
      </svg>

      {/* Main content */}
      <div className="relative z-10 w-full max-w-md">
        {/* Back button */}
        <button
          onClick={() => navigate(isAuthenticated ? "/login?switchAccount=1" : "/login")}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-800 mb-6 transition-colors group cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          <span className="font-medium">Volver al inicio de sesión</span>
        </button>

        {/* Card */}
        <div className="bg-white/90 backdrop-blur-sm rounded-3xl shadow-xl p-5 sm:p-8 border border-[#f5e0e0]">
          {!emailSent ? (
            <>
              {/* Icon */}
              <div className="flex justify-center mb-6">
                <div className="w-20 h-20 bg-gradient-to-br from-[#d96666] to-[#c95454] rounded-full flex items-center justify-center shadow-md shadow-[#c95454]/20">
                  <Mail className="w-10 h-10 text-white" />
                </div>
              </div>

              {/* Title */}
              <h1 className="text-3xl font-bold text-center text-gray-800 mb-3">
                ¿Olvidaste tu contraseña?
              </h1>
              <p className="text-center text-gray-600 mb-8">
                Ingresa tu correo electrónico y te enviaremos las instrucciones para restablecer tu contraseña.
              </p>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <label htmlFor="correo" className="block text-sm font-semibold text-gray-700 mb-2">
                    Correo Electrónico <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      id="correo"
                      type="email"
                      value={correo}
                      onChange={(e) => {
                        setCorreo(e.target.value);
                        setTouched(true);
                        if (serverError) {
                          setServerError("");
                          setServerErrorCode("");
                        }
                      }}
                      onBlur={() => setTouched(true)}
                      placeholder="tu@correo.com"
                      aria-invalid={Boolean(activeError)}
                      className={`w-full pl-12 pr-4 py-3.5 border-2 rounded-xl focus:outline-none transition-all text-gray-800 font-medium ${
                        activeError
                          ? "border-red-500 bg-red-50/50 text-red-900 focus:ring-2 focus:ring-red-400 focus:border-red-500"
                          : isEmailValid
                          ? "border-emerald-500/80 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          : "border-gray-200 bg-gray-50 focus:border-red-500 focus:bg-white"
                      }`}
                      disabled={isLoading}
                    />
                  </div>
                  {activeError && (
                    <div
                      role="alert"
                      className="mt-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 space-y-1.5 animate-in fade-in"
                    >
                      <p className="flex items-start gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
                        <span>{activeError}</span>
                      </p>
                      {serverErrorCode === "EMAIL_NOT_REGISTERED" && (
                        <p className="pl-5.5 text-[11px] font-medium text-red-600/90">
                          Verifica que el correo esté bien escrito o{" "}
                          <button
                            type="button"
                            onClick={() => navigate("/login?tab=register")}
                            className="font-bold text-red-700 underline hover:text-red-800 cursor-pointer"
                          >
                            crea una cuenta nueva aquí
                          </button>
                          .
                        </p>
                      )}
                    </div>
                  )}
                  {isEmailValid && (
                    <p className="mt-1.5 text-xs font-semibold text-emerald-600 flex items-center gap-1 animate-in fade-in">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                      <span>Correo válido</span>
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-4 bg-gradient-to-r from-red-500 to-red-600 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-red-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 group"
                >
                  {isLoading ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                      <span>Enviar instrucciones</span>
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            <>
              {/* Success state */}
              <div className="flex justify-center mb-6">
                <div className="w-20 h-20 bg-gradient-to-br from-green-500 to-green-600 rounded-full flex items-center justify-center shadow-lg animate-bounce">
                  <Mail className="w-10 h-10 text-white" />
                </div>
              </div>

              <h1 className="text-3xl font-bold text-center text-gray-800 mb-3">
                ¡Correo enviado!
              </h1>
              <p className="text-center text-gray-600 mb-4">
                Hemos enviado las instrucciones para restablecer tu contraseña a:
              </p>
              <p className="text-center font-bold text-red-600 mb-6">
                {correo}
              </p>
              <p className="text-center text-sm text-gray-500">
                Revisa tu bandeja de entrada (incluyendo las pestañas <strong>Spam / Correo no deseado</strong>, <strong>Promociones</strong> y <strong>Notificaciones</strong>) y haz clic en el enlace para restablecer tu contraseña.
              </p>
            </>
          )}
        </div>

        {/* Help text (solo visible tras envío exitoso) */}
        {emailSent && (
          <p className="text-center text-sm text-gray-600 mt-6">
            ¿No recibiste el correo?{" "}
            <button
              type="button"
              onClick={() => {
                setEmailSent(false);
                setCorreo("");
                setTouched(false);
                setSubmitted(false);
                setServerError("");
                setServerErrorCode("");
              }}
              className="text-red-600 font-semibold hover:underline cursor-pointer"
            >
              Intentar nuevamente
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

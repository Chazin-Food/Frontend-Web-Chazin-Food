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
  const isEmailValid = (touched || submitted) && emailValidation.isValid && correo.trim().length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    setTouched(true);
    if (!emailValidation.isValid) {
      toast.error("Correo inválido", emailValidation.error || "Por favor ingresa un correo electrónico válido");
      return;
    }
    setIsLoading(true);
    try {
      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
      const response = await fetch(`${API_URL}/usuarios/recuperar-contrasena`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: correo })
      });

      const data = await response.json();

      if (response.ok) {
        setEmailSent(true);
        toast.success("¡Correo enviado!", "Revisa tu bandeja de entrada para restablecer tu contraseña");
      } else {
        toast.error("Error", data.message || "No se pudo enviar el correo de recuperación");
      }
    } catch (err) {
      console.error("Error en forgot-password:", err);
      toast.error("Error de conexión", "No se pudo conectar con el servidor");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50 relative overflow-hidden flex items-center justify-center p-4">
      {/* Main content */}
      <div className="relative z-10 w-full max-w-md">
        {/* Back button */}
        <button
          onClick={() => navigate(isAuthenticated ? "/login?switchAccount=1" : "/login")}
          className="flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-6 transition-colors group cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          <span className="font-medium">Volver al inicio de sesión</span>
        </button>

        {/* Card */}
        <div className="bg-white rounded-3xl shadow-lg p-5 sm:p-8 border border-slate-200/80">
          {!emailSent ? (
            <>
              {/* Icon */}
              <div className="flex justify-center mb-6">
                <div className="w-16 h-16 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-center">
                  <Mail className="w-8 h-8 text-[#D9383A]" />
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
                      }}
                      onBlur={() => setTouched(true)}
                      placeholder="tu@correo.com"
                      className={`w-full pl-12 pr-4 py-3.5 border-2 rounded-xl focus:outline-none transition-all text-gray-800 font-medium ${
                        emailError
                          ? "border-red-500 bg-red-50/50 text-red-900 focus:ring-2 focus:ring-red-400 focus:border-red-500"
                          : isEmailValid
                          ? "border-emerald-500/80 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          : "border-gray-200 bg-gray-50 focus:border-red-500 focus:bg-white"
                      }`}
                      disabled={isLoading}
                    />
                  </div>
                  {emailError && (
                    <p className="mt-1.5 text-xs font-semibold text-red-600 flex items-center gap-1 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                      <span>{emailError}</span>
                    </p>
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
                  className="w-full py-3.5 bg-[#D9383A] hover:bg-[#b92d2f] text-white font-bold rounded-xl shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 group cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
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
                <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-center">
                  <Mail className="w-8 h-8 text-emerald-600" />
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

        {/* Help text */}
        <p className="text-center text-sm text-gray-600 mt-6">
          ¿No recibiste el correo?{" "}
          <button
            onClick={() => {
              setEmailSent(false);
              setCorreo("");
            }}
            className="text-red-600 font-semibold hover:underline"
          >
            Intentar nuevamente
          </button>
        </p>
      </div>
    </div>
  );
}

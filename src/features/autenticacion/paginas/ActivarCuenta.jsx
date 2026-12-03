import { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Lock, Eye, EyeOff, CheckCircle, AlertCircle, ShieldCheck } from "lucide-react";
import { useToast } from "@/shared/context/ToastContext";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { loadPrefs } from "@/shared/utils/secureStorage";
import { validateContrasena, validateConfirmarContrasena } from "@/shared/utils/validationUtils";
import { apiClient } from "@/shared/api/apiClient";
import logoImg from "@/shared/assets/logo_optimized.webp";

export function ActivarCuenta() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const { isAuthenticated, logout } = useAuth();

  const [nuevaContraseña, setNuevaContraseña] = useState("");
  const [confirmarContraseña, setConfirmarContraseña] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isVerifying, setIsVerifying] = useState(true);
  const [activationSuccess, setActivationSuccess] = useState(false);
  const [userData, setUserData] = useState(null);
  const [tokenError, setTokenError] = useState("");
  const [touched, setTouched] = useState({ nueva: false, confirmar: false });
  const [submitted, setSubmitted] = useState(false);

  const token = searchParams.get("token");

  // Evitar que los overrides globales .dark alteren los inputs de la pantalla de activación
  useEffect(() => {
    const wasDark = document.documentElement.classList.contains("dark");
    if (wasDark) document.documentElement.classList.remove("dark");
    return () => {
      if (loadPrefs().darkMode) {
        document.documentElement.classList.add("dark");
      }
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setTokenError("El enlace de activación no es válido o no incluye el token requerido.");
      setIsVerifying(false);
      return;
    }

    const checkToken = async () => {
      try {
        const response = await apiClient.get(`/auth/verificar-activacion?token=${encodeURIComponent(token)}`);
        setUserData(response?.user || response?.data?.user || response?.data || response || null);
      } catch (err) {
        setTokenError(err?.data?.message || err?.message || "El enlace de activación ha expirado o ya fue utilizado.");
      } finally {
        setIsVerifying(false);
      }
    };

    checkToken();
  }, [token]);

  const valNueva = validateContrasena(nuevaContraseña, 6);
  const valConfirmar = validateConfirmarContrasena(nuevaContraseña, confirmarContraseña);

  const errorNueva = (touched.nueva || submitted) && !valNueva.isValid ? valNueva.error : "";
  const errorConfirmar = (touched.confirmar || submitted) && !valConfirmar.isValid ? valConfirmar.error : "";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    setTouched({ nueva: true, confirmar: true });

    if (!valNueva.isValid) {
      toast.error("Validación", valNueva.error);
      return;
    }
    if (!valConfirmar.isValid) {
      toast.error("Validación", valConfirmar.error);
      return;
    }

    setIsLoading(true);
    try {
      await apiClient.post("/auth/activar-cuenta", {
        token,
        password: nuevaContraseña
      });

      setActivationSuccess(true);
      toast.success("¡Cuenta activada!", "Tu cuenta ha sido activada con éxito. Ya puedes iniciar sesión.");
      if (isAuthenticated) {
        logout();
      }
      const activatedEmail = userData?.email || userData?.correo || "";
      const targetLogin = activatedEmail ? `/login?email=${encodeURIComponent(activatedEmail)}` : "/login";
      setTimeout(() => {
        navigate(targetLogin, { replace: true });
      }, 2500);
    } catch (err) {
      const msg = err?.data?.message || err?.message || "No se pudo activar la cuenta. Intenta de nuevo.";
      toast.error("Error al activar", msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoToLogin = () => {
    if (isAuthenticated) {
      logout();
    }
    const activatedEmail = userData?.email || userData?.correo || "";
    const targetLogin = activatedEmail
      ? `/login?switchAccount=1&email=${encodeURIComponent(activatedEmail)}`
      : "/login?switchAccount=1";
    navigate(targetLogin, { replace: true });
  };

  if (isVerifying) {
    return (
      <div className="min-h-[100dvh] bg-[#faf8f8] flex flex-col justify-center items-center px-4">
        <div className="w-11 h-11 border-4 border-[#d2414c] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-gray-600 text-sm font-semibold">Verificando enlace de activación...</p>
      </div>
    );
  }

  if (tokenError) {
    return (
      <div className="min-h-[100dvh] bg-[#faf8f8] relative overflow-hidden flex flex-col justify-center items-center px-4">
        <div className="absolute top-0 left-0 w-96 h-96 bg-[#fbdce0]/40 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2 pointer-events-none" />
        <div className="relative z-10 max-w-md w-full bg-white border border-gray-200/80 rounded-3xl p-6 sm:p-8 text-center shadow-xl">
          <div className="w-14 h-14 bg-[#fff5f5] border border-[#f5d5d5] text-[#bf3742] rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-gray-900 mb-2">Enlace inválido o expirado</h2>
          <p className="text-gray-500 text-sm mb-6 leading-relaxed">{tokenError}</p>
          <button
            type="button"
            onClick={handleGoToLogin}
            className="inline-block w-full py-3 px-4 bg-[#d2414c] hover:bg-[#bf3742] text-white font-bold rounded-xl transition duration-200 cursor-pointer shadow-xs"
          >
            Ir al inicio de sesión
          </button>
        </div>
      </div>
    );
  }

  if (activationSuccess) {
    return (
      <div className="min-h-[100dvh] bg-[#faf8f8] relative overflow-hidden flex flex-col justify-center items-center px-4">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-100/40 rounded-full blur-3xl translate-x-1/2 -translate-y-1/2 pointer-events-none" />
        <div className="relative z-10 max-w-md w-full bg-white border border-gray-200/80 rounded-3xl p-6 sm:p-8 text-center shadow-xl">
          <div className="w-14 h-14 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-gray-900 mb-2">¡Cuenta activada!</h2>
          <p className="text-gray-500 text-sm mb-6 leading-relaxed">
            Tu contraseña ha sido establecida exitosamente. Redirigiéndote al inicio de sesión...
          </p>
          <button
            type="button"
            onClick={handleGoToLogin}
            className="inline-block w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition duration-200 cursor-pointer shadow-xs"
          >
            Iniciar sesión ahora
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#faf8f8] relative overflow-hidden flex flex-col justify-center items-center px-4 py-8">
      <div className="absolute top-0 left-0 w-96 h-96 bg-[#fbdce0]/45 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2 pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#feeff0]/40 rounded-full blur-3xl translate-x-1/2 translate-y-1/2 pointer-events-none" />

      <div className="relative z-10 mb-5">
        <Link to="/menu" className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-white border border-[#f5d5d5] shadow-md transition-transform hover:scale-105">
          <img src={logoImg} alt="Chazin Food" className="w-12 h-12 object-contain" />
        </Link>
      </div>

      <div className="relative z-10 max-w-md w-full bg-white border border-[#f5e0e0] rounded-3xl p-6 sm:p-8 shadow-xl">
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-[#fff5f5] border border-[#f5d5d5] text-[#bf3742] rounded-2xl flex items-center justify-center mx-auto mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-gray-900">Activar tu cuenta</h1>
          {userData?.nombre && (
            <p className="text-[#bf3742] font-semibold text-sm mt-1">
              Hola, {userData.nombre} {userData.apellidos || ''}
            </p>
          )}
          <p className="text-gray-500 text-xs mt-1.5 leading-relaxed">
            Crea una contraseña segura para activar y acceder a tu cuenta en Chazin Food.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Nueva Contraseña <span className="text-[#d2414c]">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPasswords ? "text" : "password"}
                value={nuevaContraseña}
                onChange={(e) => {
                  setNuevaContraseña(e.target.value);
                  if (!touched.nueva) setTouched((t) => ({ ...t, nueva: true }));
                }}
                placeholder="Mínimo 6 caracteres"
                className={`w-full pl-10 pr-10 py-2.5 bg-gray-50 border rounded-xl text-gray-900 text-sm font-medium focus:outline-none focus:bg-white transition ${
                  errorNueva
                    ? "border-red-500 bg-red-50/40 focus:ring-2 focus:ring-red-400/30"
                    : "border-gray-200 focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/20"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errorNueva && (
              <p className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errorNueva}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Confirmar Contraseña <span className="text-[#d2414c]">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPasswords ? "text" : "password"}
                value={confirmarContraseña}
                onChange={(e) => {
                  setConfirmarContraseña(e.target.value);
                  if (!touched.confirmar) setTouched((t) => ({ ...t, confirmar: true }));
                }}
                placeholder="Repite la contraseña"
                className={`w-full pl-10 pr-4 py-2.5 bg-gray-50 border rounded-xl text-gray-900 text-sm font-medium focus:outline-none focus:bg-white transition ${
                  errorConfirmar
                    ? "border-red-500 bg-red-50/40 focus:ring-2 focus:ring-red-400/30"
                    : "border-gray-200 focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/20"
                }`}
              />
            </div>
            {errorConfirmar && (
              <p className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errorConfirmar}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 bg-[#d2414c] hover:bg-[#bf3742] disabled:opacity-50 text-white font-bold rounded-xl transition duration-200 shadow-sm text-sm mt-4 flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Activando cuenta...</span>
              </>
            ) : (
              <span>Activar mi cuenta</span>
            )}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link to="/login" className="text-xs font-semibold text-[#bf3742] hover:underline">
            ¿Ya activaste tu cuenta? Inicia sesión
          </Link>
        </div>
      </div>
    </div>
  );
}


export default ActivarCuenta;

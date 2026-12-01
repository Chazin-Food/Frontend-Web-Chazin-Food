import { useState } from "react";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { AlertCircle } from "lucide-react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { useToast } from "@/shared/context/ToastContext";

export function GoogleAuthButton({ onSuccess, text = "signin_with", width = "100%", className = "" }) {
  const { loginWithGoogle } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
  const isRealClientId = envClientId.length > 20 && envClientId.includes(".apps.googleusercontent.com");

  const handleOfficialGoogleSuccess = async (credentialResponse) => {
    setAuthError("");
    if (!credentialResponse?.credential) {
      const msg = "No se recibió la credencial de Google.";
      setAuthError(msg);
      toast.error("Error de autenticación", msg);
      return;
    }

    setLoading(true);
    try {
      const isRegisterMode = text === "signup_with";
      const res = await loginWithGoogle(credentialResponse.credential, {
        mode: isRegisterMode ? "register" : "login",
        allowRegister: isRegisterMode
      });

      if (res && res.success) {
        setAuthError("");
        toast.success(`¡Bienvenido, ${res.user?.nombre || "Usuario"}!`, "Sesión iniciada con Google exitosamente");
        if (onSuccess) {
          onSuccess(res.user);
        }
      } else {
        const errorMsg = res?.message || "";
        const lower = errorMsg.toLowerCase();
        const isNotRegistered =
          res?.status === 404 ||
          res?.code === "EMAIL_NOT_REGISTERED" ||
          lower.includes("no está registrado") ||
          lower.includes("no existe");
        if (isNotRegistered) {
          const notRegMsg =
            errorMsg ||
            "Este correo electrónico no está registrado en el sistema. Regístrate primero para crear tu cuenta.";
          setAuthError(notRegMsg);
          toast.error("Correo no registrado", notRegMsg);
        } else {
          const fallbackMsg = errorMsg || "No se pudo autenticar con Google";
          setAuthError(fallbackMsg);
          toast.error("Error al autenticar", fallbackMsg);
        }
      }
    } catch (err) {
      console.error("Error en GoogleAuth:", err);
      const errorMsg = err?.message || "";
      const lower = errorMsg.toLowerCase();
      const isNotRegistered =
        err?.status === 404 ||
        err?.data?.code === "EMAIL_NOT_REGISTERED" ||
        lower.includes("no está registrado") ||
        lower.includes("no existe");
      if (isNotRegistered) {
        const notRegMsg =
          errorMsg ||
          "Este correo electrónico no está registrado en el sistema. Regístrate primero para crear tu cuenta.";
        setAuthError(notRegMsg);
        toast.error("Correo no registrado", notRegMsg);
      } else {
        const fallbackMsg = errorMsg || "Ocurrió un problema inesperado";
        setAuthError(fallbackMsg);
        toast.error("Error al conectar con Google", fallbackMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOfficialGoogleError = () => {
    toast.error("Error con Google", "No se pudo completar la conexión con la cuenta de Google");
  };

  const handleMissingClientIdClick = () => {
    toast.error(
      "Google Auth no configurado",
      "Se requiere configurar VITE_GOOGLE_CLIENT_ID en el archivo .env para iniciar sesión con Google."
    );
  };

  const validPixelWidth = typeof width === "number" ? width : (typeof width === "string" && !width.includes("%") && !isNaN(Number(width)) ? Number(width) : undefined);

  return (
    <div className={`w-full flex flex-col items-center ${className}`}>
      {isRealClientId ? (
        <GoogleOAuthProvider clientId={envClientId}>
          <div className="w-full flex justify-center items-center overflow-hidden min-h-[42px]">
            {loading ? (
              <div className="w-full py-2.5 px-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center gap-2 text-slate-500 text-sm font-medium">
                <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin"></div>
                <span>Conectando con Google...</span>
              </div>
            ) : (
              <div className="w-full flex justify-center items-center [&>div]:flex [&>div]:justify-center [&>div>iframe]:!mx-auto">
                <GoogleLogin
                  onSuccess={handleOfficialGoogleSuccess}
                  onError={handleOfficialGoogleError}
                  theme="outline"
                  size="large"
                  text={text}
                  shape="pill"
                  locale="es"
                  {...(validPixelWidth ? { width: validPixelWidth } : {})}
                />
              </div>
            )}
          </div>
        </GoogleOAuthProvider>
      ) : (
        <button
          type="button"
          onClick={handleMissingClientIdClick}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 font-medium text-sm rounded-xl border border-slate-200 shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group"
        >
          <svg className="w-5 h-5 shrink-0 transition-transform group-hover:scale-105" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span className="font-semibold text-slate-700">
            {text === "signup_with" ? "Registrarse con Google" : "Continuar con Google"}
          </span>
        </button>
      )}
      {authError && (
        <div
          role="alert"
          className="mt-2.5 w-full p-2.5 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 text-xs font-semibold text-red-700 dark:text-red-300 flex items-start gap-1.5 text-left"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
          <span>{authError}</span>
        </div>
      )}
    </div>
  );
}

export default GoogleAuthButton;

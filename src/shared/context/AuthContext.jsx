import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import API_BASE_URL, { apiClient, clearApiCache } from "@/shared/api/apiClient";
import { loadSessionUser, saveSessionUser, clearSessionUser } from "@/shared/utils/secureStorage";
import { getUserRoleIds, isPureClienteUser } from "@/shared/utils/userRoleUtils";

export const AuthContext = createContext(undefined);

function serializePermissions(perms) {
  if (!Array.isArray(perms)) return "";
  return [...perms].map(String).sort().join("|");
}

function serializeRoleIds(userObj) {
  const ids = getUserRoleIds(userObj);
  return [...ids].sort((a, b) => a - b).join(",");
}

function isProfileUnchanged(prev, next) {
  if (!prev || !next) return false;
  for (const k of Object.keys(next)) {
    if (k === "permisos") {
      if (serializePermissions(prev.permisos) !== serializePermissions(next.permisos)) {
        return false;
      }
      continue;
    }
    const pv = prev[k];
    const nv = next[k];
    if (pv !== nv) {
      if (typeof pv === "object" && typeof nv === "object" && pv !== null && nv !== null) {
        try {
          if (JSON.stringify(pv) === JSON.stringify(nv)) continue;
        } catch (_) {}
      }
      return false;
    }
  }
  return true;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const parsed = loadSessionUser();
      if (!parsed) return null;
      // Sanitize stale JSON-encoded direccion from old sessions
      if (parsed && parsed.direccion && typeof parsed.direccion === 'string' && parsed.direccion.trim().startsWith('{')) {
        try { const d = JSON.parse(parsed.direccion); parsed.direccion = d.direccion || parsed.direccion; } catch (e) { /* keep */ }
      }
      return parsed;
    } catch (e) {
      return null;
    }
  });

  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const lastRefreshAtRef = useRef(0);

  const refreshUser = useCallback(async ({ force = false } = {}) => {
    try {
      const saved = loadSessionUser();
      const token = saved?.token || null;
      if (!token) return null;

      const now = Date.now();
      if (!force && now - lastRefreshAtRef.current < 800) {
        return null;
      }
      lastRefreshAtRef.current = now;

      const profileData = await apiClient.get("/usuarios/perfil", {
        noCache: true,
        cache: "no-store"
      });
      if (profileData) {
        const prevSnap = userRef.current || saved;
        const prevPermSig = serializePermissions(prevSnap?.permisos);
        const nextPermSig = serializePermissions(profileData?.permisos);
        const prevRolesSig = serializeRoleIds(prevSnap);
        const nextRolesSig = serializeRoleIds(profileData);
        const permsOrRoleChanged =
          prevPermSig !== nextPermSig ||
          prevRolesSig !== nextRolesSig ||
          String(prevSnap?.idRol || "") !== String(profileData?.idRol || "") ||
          String(prevSnap?.rol || "") !== String(profileData?.rol || "");

        if (permsOrRoleChanged) {
          clearApiCache();
        }

        setUser((prev) => {
          if (!permsOrRoleChanged && isProfileUnchanged(prev, profileData)) {
            return prev;
          }
          const merged = { ...prev, ...profileData, token: prev?.token || token };
          saveSessionUser(merged);
          userRef.current = merged;
          return merged;
        });
        return profileData;
      }
    } catch (err) {
      // Si el rol o la cuenta fue inactivada/revocada en BD (401), cerrar sesión inmediatamente
      if (err?.status === 401) {
        clearApiCache();
        setUser(null);
        userRef.current = null;
        clearSessionUser();
      }
    }
    return null;
  }, []);

  useEffect(() => {
    if (user?.token || loadSessionUser()?.token) {
      refreshUser({ force: true });
    }
  }, [refreshUser]);

  // Refrescar permisos en vivo al volver a la pestaña/ventana y periódicamente para roles staff
  useEffect(() => {
    if (!user?.token) return;
    const isClienteOnly = isPureClienteUser(user);

    const handleFocus = () => {
      refreshUser({ force: false });
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        refreshUser({ force: false });
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    let intervalId = null;
    if (!isClienteOnly) {
      intervalId = window.setInterval(() => {
        if (document.visibilityState === "visible") {
          refreshUser({ force: false });
        }
      }, 15000);
    }

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [user?.token, user?.idRol, user?.rol, user?.idRoles, refreshUser]);

  // Soporte multiusuario entre pestañas + sincronización instantánea cuando se editan Roles/Permisos
  useEffect(() => {
    const handleStorageSync = (e) => {
      if (e?.key === "chazin_roles_sync") {
        refreshUser({ force: true });
        return;
      }
      const latest = loadSessionUser();
      setUser((prev) => {
        const prevKey = `${prev?.idUsuario || prev?.id || ""}:${prev?.token || ""}:${prev?.idRol || ""}:${serializeRoleIds(prev)}:${serializePermissions(prev?.permisos)}`;
        const nextKey = `${latest?.idUsuario || latest?.id || ""}:${latest?.token || ""}:${latest?.idRol || ""}:${serializeRoleIds(latest)}:${serializePermissions(latest?.permisos)}`;
        if (prevKey === nextKey) return prev;
        clearApiCache();
        userRef.current = latest || null;
        return latest || null;
      });
    };
    window.addEventListener("storage", handleStorageSync);

    let bc = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        bc = new BroadcastChannel("chazin_roles_sync");
        bc.onmessage = () => {
          refreshUser({ force: true });
        };
      }
    } catch (_) {}

    return () => {
      window.removeEventListener("storage", handleStorageSync);
      try {
        if (bc) bc.close();
      } catch (_) {}
    };
  }, [refreshUser]);

  const login = async (correo, contraseña) => {
    try {
      const userData = await apiClient.post("/usuarios/login", { email: correo, contrasena: contraseña });
      if (userData) {
        clearApiCache();
        setUser(userData);
        saveSessionUser(userData);
        return { success: true, user: userData };
      }
      return { success: false, message: "Error al iniciar sesión" };
    } catch (err) {
      console.error("Error en login:", err);
      return { success: false, message: err.message || "Correo o contraseña incorrectos", status: err.status };
    }
  };

  const register = async (userData) => {
    try {
      const data = await apiClient.post("/usuarios/registro", userData);
      if (data) {
        clearApiCache();
        setUser(data);
        saveSessionUser(data);
        return { success: true, user: data, message: "¡Cuenta creada exitosamente!" };
      }
      return { success: false, message: "Error al crear la cuenta" };
    } catch (err) {
      console.error("Error en register:", err);
      return { success: false, message: err.message || "Fallo de conexión al registrar cuenta" };
    }
  };

  const updateProfile = async (profileData) => {
    try {
      const updated = await apiClient.put("/autenticacion/perfil", profileData);
      if (updated) {
        // Sanitize direccion if needed
        if (updated.direccion && typeof updated.direccion === "string" && updated.direccion.trim().startsWith("{")) {
          try { const d = JSON.parse(updated.direccion); updated.direccion = d.direccion || updated.direccion; } catch (e) { /* keep */ }
        }
        setUser(updated);
        saveSessionUser(updated);
        return { success: true, user: updated };
      }
      return { success: false, message: "No se pudo actualizar el perfil" };
    } catch (err) {
      console.error("Error en updateProfile:", err);
      return { success: false, message: err.message || "Error al actualizar el perfil" };
    }
  };

  const loginWithGoogle = async (credential, options = {}) => {
    try {
      const tokenStr = typeof credential === "string"
        ? credential
        : (credential?.credential || credential?.token || "");
      const payload = { credential: tokenStr, ...options };
      const userData = await apiClient.post("/usuarios/google", payload);
      if (userData) {
        clearApiCache();
        setUser(userData);
        saveSessionUser(userData);
        return { success: true, user: userData, message: "¡Autenticación con Google exitosa!" };
      }
      return { success: false, message: "Error al iniciar sesión con Google" };
    } catch (err) {
      console.error("Error en loginWithGoogle:", err);
      return {
        success: false,
        message: err.message || "Fallo al conectar con Google",
        status: err.status,
        code: err?.data?.code || null
      };
    }
  };

  const logout = () => {
    // Seguridad (AUD-021): revocar el JWT en el servidor antes de limpiar la sesión local
    try {
      const saved = loadSessionUser();
      if (saved?.token) {
        fetch(`${API_BASE_URL}/autenticacion/logout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${saved.token}`
          },
          keepalive: true
        }).catch(() => {});
      }
    } catch (_) {}
    clearApiCache();
    setUser(null);
    clearSessionUser();
  };

  return (
    <AuthContext.Provider value={{
      user,
      login,
      register,
      loginWithGoogle,
      logout,
      updateProfile,
      refreshUser,
      isAuthenticated: !!user
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

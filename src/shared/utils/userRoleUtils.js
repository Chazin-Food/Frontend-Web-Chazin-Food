export const MAX_ASSIGNABLE_ROLES = 2;

export function normalizeRoleName(value) {
  if (!value) return "";
  if (typeof value === "object") {
    return String(value.nombre || value.rol || "").trim().toLowerCase();
  }
  return String(value).trim().toLowerCase();
}

export function isAdminRoleEntry(roleOrId) {
  if (roleOrId === null || roleOrId === undefined) return false;
  if (typeof roleOrId === "object") {
    const idNum = Number(roleOrId.idRol ?? roleOrId.id ?? 0);
    const name = normalizeRoleName(roleOrId);
    return idNum === 1 || name === "administrador" || name === "admin";
  }
  const num = Number(roleOrId);
  if (Number.isFinite(num) && num === 1) return true;
  const name = normalizeRoleName(roleOrId);
  return name === "administrador" || name === "admin";
}

export function isClienteRoleEntry(roleOrId) {
  if (roleOrId === null || roleOrId === undefined) return false;
  if (typeof roleOrId === "object") {
    const idNum = Number(roleOrId.idRol ?? roleOrId.id ?? 0);
    const name = normalizeRoleName(roleOrId);
    return idNum === 4 || name === "cliente";
  }
  const num = Number(roleOrId);
  if (Number.isFinite(num) && num === 4) return true;
  return normalizeRoleName(roleOrId) === "cliente";
}

/**
 * Devuelve el arreglo normalizado y deduplicado de roles del usuario: [{ idRol, nombre, estado }].
 * Compatible tanto con usuarios multi-rol (`user.roles`) como con sesiones/respuestas legadas de 1 rol.
 */
export function getUserRoles(user) {
  if (!user) return [];
  const raw = [];

  if (Array.isArray(user.roles) && user.roles.length > 0) {
    raw.push(...user.roles);
  }

  const primaryId = Number(user.idRol ?? user.idRolStr ?? 0) || null;
  const primaryName =
    (typeof user.rol === "object" ? user.rol?.nombre : user.rol) ||
    user.rolNombre ||
    "";

  if (raw.length === 0 && (primaryId || primaryName)) {
    raw.push({
      idRol: primaryId,
      nombre: primaryName || (primaryId === 4 ? "Cliente" : "Usuario"),
      estado: user.rolEstado !== undefined ? user.rolEstado : 1
    });
  } else if (primaryId && !raw.some((r) => Number(r?.idRol ?? r?.id ?? 0) === primaryId)) {
    raw.unshift({
      idRol: primaryId,
      nombre: primaryName || `Rol #${primaryId}`,
      estado: user.rolEstado !== undefined ? user.rolEstado : 1
    });
  }

  const byId = new Map();
  const byName = new Map();

  for (const r of raw) {
    if (!r) continue;
    if (typeof r === "string") {
      const clean = r.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!byName.has(key)) {
        byName.set(key, { idRol: null, nombre: clean, estado: 1 });
      }
      continue;
    }
    const idRol = Number(r.idRol ?? r.id ?? 0) || null;
    const nombre = String(r.nombre || r.rol || "").trim();
    const estado = r.estado !== undefined ? r.estado : 1;
    if (idRol) {
      if (!byId.has(idRol)) {
        byId.set(idRol, { idRol, nombre: nombre || `Rol #${idRol}`, estado });
      }
    } else if (nombre) {
      const key = nombre.toLowerCase();
      if (!byName.has(key)) {
        byName.set(key, { idRol: null, nombre, estado });
      }
    }
  }

  const list = [...byId.values(), ...byName.values()];
  list.sort((a, b) => {
    const aStaff = isClienteRoleEntry(a) ? 1 : 0;
    const bStaff = isClienteRoleEntry(b) ? 1 : 0;
    if (aStaff !== bStaff) return aStaff - bStaff;
    return Number(a.idRol || 999) - Number(b.idRol || 999);
  });
  return list;
}

export function getUserRoleIds(user) {
  if (!user) return [];
  if (Array.isArray(user.idRoles) && user.idRoles.length > 0) {
    return [...new Set(user.idRoles.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  }
  const roles = getUserRoles(user);
  const ids = roles.map((r) => Number(r.idRol)).filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length > 0) return [...new Set(ids)];
  const fallback = Number(user.idRol ?? user.idRolStr ?? 0);
  return fallback > 0 ? [fallback] : [];
}

export function getUserRoleNames(user) {
  const roles = getUserRoles(user);
  if (roles.length > 0) {
    return roles.map((r) => r.nombre).filter(Boolean);
  }
  if (Array.isArray(user?.rolesNombres) && user.rolesNombres.length > 0) {
    return user.rolesNombres.filter(Boolean);
  }
  const single = (typeof user?.rol === "object" ? user.rol?.nombre : user?.rol) || user?.rolNombre || "";
  return single ? [single] : [];
}

export function userHasRole(user, target) {
  if (!user || target === null || target === undefined) return false;
  const roles = getUserRoles(user);
  const ids = getUserRoleIds(user);

  const isNumeric = typeof target === "number" || /^\d+$/.test(String(target));
  if (isNumeric) {
    const num = Number(target);
    return ids.includes(num) || roles.some((r) => Number(r.idRol) === num);
  }

  const normTarget = normalizeRoleName(target);
  return roles.some((r) => {
    const rn = normalizeRoleName(r);
    return rn === normTarget || (normTarget === "vendedor" && rn.includes("vendedor"));
  });
}

export function isAdminUser(user) {
  if (!user) return false;
  const roles = getUserRoles(user);
  if (roles.some((r) => isAdminRoleEntry(r))) return true;
  return isAdminRoleEntry(user.idRol) || isAdminRoleEntry(user.rolNombre || user.rol);
}

export function userHasClienteRole(user) {
  if (!user) return false;
  if (user.tieneRolCliente === true) return true;
  return userHasRole(user, "cliente") || userHasRole(user, 4);
}

export function userHasStaffRole(user) {
  if (!user) return false;
  const roles = getUserRoles(user);
  if (roles.length > 0) {
    return roles.some((r) => !isClienteRoleEntry(r));
  }
  const id = Number(user.idRol ?? 0);
  const nom = normalizeRoleName(user.rol || user.rolNombre);
  if (!id && !nom) return false;
  return !(id === 4 || nom === "cliente");
}

export function isPureClienteUser(user) {
  if (!user) return false;
  return userHasClienteRole(user) && !userHasStaffRole(user);
}

export function isDualStaffAndCliente(user) {
  if (!user) return false;
  return userHasStaffRole(user) && userHasClienteRole(user);
}

/**
 * Alterna la selección de un rol dentro de un arreglo de IDs (strings o números),
 * respetando mínimo 1 rol y máximo `maxRoles` (2), y prohibiendo rol Administrador (id=1).
 */
export function toggleAssignableRoleSelection(currentIds = [], targetId, maxRoles = MAX_ASSIGNABLE_ROLES) {
  const cleanTarget = Number(targetId);
  if (!Number.isInteger(cleanTarget) || cleanTarget <= 0 || cleanTarget === 1) {
    return {
      ids: [...new Set((currentIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 1))],
      changed: false,
      reason: "ADMIN_FORBIDDEN"
    };
  }

  const normalized = [...new Set((currentIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 1))];
  const exists = normalized.includes(cleanTarget);

  if (exists) {
    if (normalized.length <= 1) {
      return { ids: normalized, changed: false, reason: "MIN_ONE_REQUIRED" };
    }
    return {
      ids: normalized.filter((id) => id !== cleanTarget),
      changed: true,
      reason: "REMOVED"
    };
  }

  if (normalized.length >= maxRoles) {
    return { ids: normalized, changed: false, reason: "MAX_REACHED" };
  }

  return {
    ids: [...normalized, cleanTarget],
    changed: true,
    reason: "ADDED"
  };
}

export function choosePrimaryAssignableRoleId(roleIds = [], rolesCatalog = []) {
  const clean = [...new Set((roleIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (clean.length === 0) return 4;
  const byId = new Map((rolesCatalog || []).map((r) => [Number(r.id ?? r.idRol), r]));
  const staffId = clean.find((id) => {
    const roleObj = byId.get(id);
    return roleObj ? !isClienteRoleEntry(roleObj) : id !== 4;
  });
  return staffId ?? clean[0];
}

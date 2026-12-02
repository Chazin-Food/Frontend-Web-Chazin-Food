import { useState, useEffect, useCallback } from "react";
import { usuariosService } from "../servicios/usuariosService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { matchesSmartSearch, formatStatusTokens, formatIdTokens } from "@/shared/utils/searchUtils";
import { isCedulaValida, formatNombreCompleto } from "@/shared/utils/validationUtils";
import { useUrlFilters } from "@/shared/hooks/useUrlFilters";
import { getUserRoles, getUserRoleIds, getUserRoleNames, isAdminUser } from "@/shared/utils/userRoleUtils";

const USUARIOS_URL_DEFAULTS = {
  q: "",
  rol: "Todos",
  estado: "Todos",
  page: 1,
  limit: 5
};

function getIniciales(nombre = "") {
  return nombre.trim().split(/\s+/).map((w) => w[0]?.toUpperCase() ?? "").join("").slice(0, 2);
}

export function useUsuarios() {
  const { success, error: notifError, warning, confirmDelete, confirmAction } = useNotifications();
  const { filters, setFilter, setFilters } = useUrlFilters(USUARIOS_URL_DEFAULTS);

  const [usuarios, setUsuarios] = useState([]);
  const [rolesList, setRolesList] = useState([]);
  const [loading, setLoading] = useState(true);

  const searchTerm = filters.q;
  const filterRol = filters.rol;
  const filterEstado = filters.estado;
  const currentPage = filters.page;
  const pageSize = filters.limit;

  const setSearchTerm = useCallback((v) => setFilter("q", v), [setFilter]);
  const setFilterRol = useCallback((v) => setFilter("rol", v), [setFilter]);
  const setFilterEstado = useCallback((v) => setFilter("estado", v), [setFilter]);
  const setCurrentPage = useCallback((v) => setFilter("page", v, { resetPage: false }), [setFilter]);
  const setPageSize = useCallback((v) => setFilters({ limit: v, page: 1 }), [setFilters]);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const data = await usuariosService.getUsuarios();
      const mapped = (data || [])
        .filter((u) => !isAdminUser(u))
        .map((u) => {
          const roles = getUserRoles(u);
          const idRoles = getUserRoleIds(u);
          const rolesNombres = getUserRoleNames(u);
          return {
            ...u,
            idRolStr: String(u.idRol || idRoles[0] || 4),
            idRoles: idRoles.length > 0 ? idRoles : [Number(u.idRol || 4)],
            roles,
            rolesNombres: rolesNombres.length > 0 ? rolesNombres : [u.rol || "Cliente"],
            rolNombre: rolesNombres[0] || u.rol || "Cliente",
            estado: u.estado === "ACTIVO" || u.estado === "Activo" || u.estado === 1 ? "Activo" : "Inactivo",
            iniciales: getIniciales(u.nombre)
          };
        });
      setUsuarios(mapped);
    } catch (err) {
      console.error(err);
      notifError("Error", err.message || "Error al obtener usuarios");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRoles = useCallback(async () => {
    try {
      const data = await usuariosService.getRoles();
      setRolesList(
        (data || []).filter(
          (r) => (r.estado === "Activo" || r.estado === 1) && r.nombre?.toLowerCase() !== "administrador" && String(r.id) !== "1"
        )
      );
    } catch (err) {
      console.error("Error al cargar roles:", err);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
    fetchRoles();
  }, [fetchUsers, fetchRoles]);

  const filteredUsuarios = usuarios.filter((u) => {
    if (isAdminUser(u)) return false;

    const fullName = formatNombreCompleto(u.nombre, u.apellidos) || `${u.nombre || ""} ${u.apellidos || ""}`.trim();
    const roleNamesList = getUserRoleNames(u);

    const hasDoc = isCedulaValida(u.documento, u.tipoDocumento);
    const docText = hasDoc
      ? `${u.documento} ${u.tipoDocumento || ""} ${u.tipoDocumento ? `${u.tipoDocumento} ${u.documento}` : ""} con_documento con documento con_cedula con cedula`
      : "sin_documento sin documento sin_registrar sin registrar Sin reg. Sin reg pendiente documento pendiente sin cedula sin_cedula";

    const rawTel = String(u.telefono || "").trim();
    const hasTel = Boolean(rawTel && rawTel !== "-");
    const cleanTelDigits = hasTel ? rawTel.replace(/\D/g, "") : "";
    const formattedTelSpaced = cleanTelDigits.length >= 10
      ? `${cleanTelDigits.slice(0, 3)} ${cleanTelDigits.slice(3, 6)} ${cleanTelDigits.slice(6)}`
      : rawTel;
    const telText = hasTel
      ? `${rawTel} ${formattedTelSpaced} ${cleanTelDigits} con_telefono con telefono`
      : "- Sin registrar - sin_registrar sin registrar sin_telefono sin telefono";

    const hasEmail = Boolean(u.email && String(u.email).trim() && u.email !== "-");
    const emailText = hasEmail ? `${u.email} con_correo con correo con_email con email` : "sin_correo sin correo sin_email sin email";

    const hasDir = Boolean(u.direccion && String(u.direccion).trim() && u.direccion !== "-");
    const dirText = hasDir ? `${u.direccion} con_direccion con direccion` : "sin_direccion sin direccion";

    const matchSearch = matchesSmartSearch(
      [
        u.nombre,
        u.apellidos,
        fullName,
        u.email,
        emailText,
        hasDoc ? u.documento : "",
        hasDoc ? u.numeroDocumento : "",
        docText,
        hasTel ? rawTel : "",
        telText,
        u.direccion,
        dirText,
        u.rolNombre,
        u.rol,
        ...roleNamesList,
        roleNamesList.join(" "),
        formatStatusTokens(u.estado),
        ...formatIdTokens(u.id || u.idUsuario)
      ],
      searchTerm
    );

    const hasSearch = Boolean(searchTerm && searchTerm.trim());
    const isActivo = u.estado?.toLowerCase() === "activo" || u.estado === 1 || u.estado === "1";
    const matchEstadoFiltro =
      filterEstado === "Todos" ||
      (filterEstado.toLowerCase() === "activo" && isActivo) ||
      (filterEstado.toLowerCase() === "inactivo" && !isActivo);

    const matchEstado = !hasSearch ? matchEstadoFiltro : true;
    const matchRol = !hasSearch
      ? (filterRol === "Todos" || roleNamesList.some((rn) => rn.toLowerCase() === filterRol?.toLowerCase()))
      : true;

    return matchSearch && matchRol && matchEstado;
  });

  const createUsuario = async (form) => {
    try {
      const normalizedIds = Array.isArray(form.idRoles) && form.idRoles.length > 0
        ? form.idRoles.map((rid) => parseInt(rid, 10)).filter((n) => Number.isInteger(n) && n > 0)
        : [parseInt(form.idRolStr, 10)].filter((n) => Number.isInteger(n) && n > 0);
      const payload = {
        documento: form.documento,
        tipoDocumento: form.tipoDocumento,
        nombre: form.nombre,
        apellidos: form.apellidos,
        email: form.email,
        telefono: form.telefono,
        direccion: form.direccion,
        password: form.password,
        contrasena: form.password,
        idRol: parseInt(form.idRolStr, 10) || normalizedIds[0],
        idRoles: normalizedIds,
        estado: form.estado.toUpperCase(),
        enviarCorreoBienvenida: form.enviarCorreoBienvenida,
        notificarEmail: form.notificarEmail || form.enviarCorreoBienvenida
      };
      await usuariosService.createUsuario(payload);
      success("Éxito", "Usuario creado correctamente");
      await fetchUsers();
      return true;
    } catch (err) {
      notifError("Error", err.message || "No se pudo crear el usuario");
      return false;
    }
  };

  const updateUsuario = async (id, form) => {
    try {
      const normalizedIds = Array.isArray(form.idRoles) && form.idRoles.length > 0
        ? form.idRoles.map((rid) => parseInt(rid, 10)).filter((n) => Number.isInteger(n) && n > 0)
        : [parseInt(form.idRolStr, 10)].filter((n) => Number.isInteger(n) && n > 0);
      const payload = {
        nombre: form.nombre,
        apellidos: form.apellidos,
        tipoDocumento: form.tipoDocumento,
        email: form.email,
        telefono: form.telefono,
        direccion: form.direccion,
        idRol: parseInt(form.idRolStr, 10) || normalizedIds[0],
        idRoles: normalizedIds,
        estado: form.estado.toUpperCase(),
        notificarCambios: form.notificarCambios,
        notificarEmail: form.notificarEmail || form.notificarCambios
      };
      await usuariosService.updateUsuario(id, payload);
      success("Éxito", "Usuario actualizado correctamente");
      await fetchUsers();
      return true;
    } catch (err) {
      notifError("Error", err.message || "No se pudo actualizar el usuario");
      return false;
    }
  };

  const deleteUsuario = async (id, nombre) => {
    const confirmed = await confirmDelete("¿Eliminar usuario?", `¿Estás seguro de que deseas eliminar a ${nombre}?`);
    if (!confirmed) return false;
    try {
      await usuariosService.deleteUsuario(id);
      success("Eliminado", "El usuario ha sido eliminado exitosamente");
      await fetchUsers();
      return true;
    } catch (err) {
      const msg = err.message || "";
      // Si el usuario tiene ventas, compras o registros asociados y la BD/backend indica que se debe inactivar
      if (
        msg.includes("Inactivo") ||
        msg.includes("venta") ||
        msg.includes("pedido") ||
        msg.includes("compra") ||
        msg.includes("integridad") ||
        msg.includes("foreign key") ||
        msg.includes("CONSTRAINT")
      ) {
        const deseaInactivar = await confirmAction(
          "¿Cambiar estado a Inactivo?",
          `No es posible eliminar a "${nombre}" porque tiene transacciones históricas registradas (ventas, pedidos o compras).\n\n¿Deseas cambiar su estado a Inactivo para suspender su acceso al sistema de forma segura?`,
          "Sí, cambiar a Inactivo"
        );
        if (deseaInactivar) {
          try {
            await usuariosService.toggleEstado(id, "INACTIVO");
            success("Estado actualizado", `El usuario ${nombre} ahora está Inactivo`);
            await fetchUsers();
            return true;
          } catch (toggleErr) {
            notifError("Error", toggleErr.message || "No se pudo cambiar el estado a Inactivo");
            return false;
          }
        } else {
          warning("Acción cancelada", "No se modificó el registro del usuario.");
          return false;
        }
      }

      notifError("Error", msg || "No se pudo eliminar el usuario");
      return false;
    }
  };

  const changePassword = async (id, data) => {
    try {
      const passwordVal = typeof data === "string" ? data : data.password;
      const notifVal = typeof data === "object" ? data.notificarEmail : true;
      await usuariosService.changePassword(id, {
        password: passwordVal,
        contrasena: passwordVal,
        notificarEmail: notifVal
      });
      success("Éxito", "Contraseña cambiada exitosamente");
      return true;
    } catch (err) {
      notifError("Error", err.message || "Error al cambiar la contraseña");
      return false;
    }
  };

  return {
    usuarios,
    filteredUsuarios,
    rolesList,
    loading,
    searchTerm,
    setSearchTerm,
    filterRol,
    setFilterRol,
    filterEstado,
    setFilterEstado,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    refetch: fetchUsers,
    createUsuario,
    updateUsuario,
    deleteUsuario,
    changePassword
  };
}

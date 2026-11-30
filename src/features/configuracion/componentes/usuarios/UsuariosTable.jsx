import { Edit, Trash2, Lock, Shield, Mail, Phone, MapPin, User, Eye, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, AlertCircle } from "lucide-react";
import { formatNombreCompleto, isCedulaValida } from "@/shared/utils/validationUtils";

const parseDireccion = (raw) => {
  if (!raw) return "-";
  if (typeof raw === "string" && raw.trim().startsWith("{")) {
    try {
      const obj = JSON.parse(raw);
      return obj.direccion || raw;
    } catch { return raw; }
  }
  return raw;
};

const isAdminUser = (u) => {
  if (!u) return false;
  const r = String(u.rolNombre || u.rol?.nombre || u.rol || "").trim().toLowerCase();
  return Number(u.idRol) === 1 || r === "administrador" || r === "admin";
};

const getRolStyle = (rol = "") => {
  const r = rol.toLowerCase();
  if (r.includes("admin")) {
    return "bg-purple-100/80 dark:bg-purple-900/30 text-purple-600 dark:text-purple-300";
  }
  if (r.includes("cocinero") || r.includes("cocina")) {
    return "bg-emerald-100/80 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-300";
  }
  if (r.includes("cliente")) {
    return "bg-blue-100/80 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300";
  }
  return "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300";
};

const getAvatarBg = (rol = "") => {
  const r = rol.toLowerCase();
  if (r.includes("admin")) return "bg-[#8b5cf6]";
  if (r.includes("cocinero") || r.includes("cocina")) return "bg-[#10b981]";
  if (r.includes("cliente")) return "bg-[#F05454]";
  return "bg-blue-500";
};

function getIniciales(nombre = "", apellidos = "") {
  const n = (nombre || "").trim();
  const a = (apellidos || "").trim();
  if (n && a) {
    return (n[0] + a[0]).toUpperCase();
  }
  const parts = n.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return n.slice(0, 2).toUpperCase() || "US";
}

const formatTelefonoLines = (tel) => {
  if (!tel) return ["-", "", ""];
  const clean = String(tel).replace(/\D/g, "");
  if (clean.length >= 10) {
    return [clean.slice(0, 3), clean.slice(3, 6), clean.slice(6)];
  }
  const parts = String(tel).trim().split(/\s+/);
  if (parts.length >= 3) return parts.slice(0, 3);
  return [String(tel), "", ""];
};

// ── Paginator ──────────────────────────────────────────────────────────
function Paginator({ currentPage, totalPages, onPageChange, totalItems, pageSize, onPageSizeChange }) {
  if (totalItems === 0) return null;

  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);

  // Build page numbers with ellipsis
  const pages = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (currentPage > 3) pages.push("...");
    for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
      pages.push(i);
    }
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
  }

  const btnBase = "w-8 h-8 flex items-center justify-center rounded-lg text-xs font-semibold transition-all";
  const btnActive = `${btnBase} bg-[#F05454] text-white shadow-sm`;
  const btnInactive = `${btnBase} text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800`;
  const btnDisabled = `${btnBase} text-gray-300 dark:text-gray-600 cursor-not-allowed`;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 rounded-b-2xl">
      <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
        <span>Mostrar:</span>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange && onPageSizeChange(Number(e.target.value))}
          className="px-2.5 py-1.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium outline-none focus:ring-2 focus:ring-[#F05454]/40"
        >
          <option value={5}>5</option>
          <option value={10}>10</option>
          <option value={20}>20</option>
          <option value={50}>50</option>
          <option value={100}>100</option>
        </select>
        <span>usuarios</span>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Mostrando <span className="font-semibold text-gray-700 dark:text-gray-300">{start}–{end}</span> de{" "}
        <span className="font-semibold text-gray-700 dark:text-gray-300">{totalItems}</span> usuarios
      </p>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className={currentPage === 1 ? btnDisabled : btnInactive}
          aria-label="Página anterior"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        {pages.map((p, idx) =>
          p === "..." ? (
            <span key={`ellipsis-${idx}`} className="w-8 text-center text-xs text-gray-400">…</span>
          ) : (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              className={currentPage === p ? btnActive : btnInactive}
            >
              {p}
            </button>
          )
        )}
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className={currentPage === totalPages ? btnDisabled : btnInactive}
          aria-label="Página siguiente"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function UsuariosTable({
  usuarios = [],
  onEdit,
  onDelete,
  onChangePassword,
  onView,
  currentPage = 1,
  pageSize = 5,
  totalItems: controlledTotalItems,
  serverPaginated = false,
  onPageChange,
  onPageSizeChange,
  canEdit = true,
  canDelete = true
}) {
  const totalItems = serverPaginated && controlledTotalItems !== undefined ? Number(controlledTotalItems) : usuarios.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const paginated = serverPaginated ? usuarios : usuarios.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <>
      {/* Mobile Cards View (< lg) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:hidden mb-2">
        {paginated.map((usuario) => {
          const iniciales = usuario.iniciales || getIniciales(usuario.nombre, usuario.apellidos);
          const [t1, t2, t3] = formatTelefonoLines(usuario.telefono);

          return (
            <div
              key={usuario.id || usuario.idUsuario}
              className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 overflow-hidden"
            >
              <div className="p-4 flex items-center justify-between gap-3 border-b border-gray-50 dark:border-gray-800">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 ${getAvatarBg(
                      usuario.rolNombre
                    )} rounded-2xl flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm`}
                  >
                    {iniciales}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900 dark:text-gray-100 text-sm leading-tight truncate">
                      {formatNombreCompleto(usuario.nombre, usuario.apellidos) || "Usuario"}
                    </p>
                    <p className="text-xs text-gray-400 dark:text-gray-500 font-medium">
                      {isCedulaValida(usuario.documento, usuario.tipoDocumento)
                        ? `ID #${usuario.id || usuario.idUsuario} · Doc: ${usuario.documento}`
                        : `ID #${usuario.id || usuario.idUsuario} · Sin reg.`}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
                    usuario.estado === "Activo"
                      ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  {usuario.estado}
                </span>
              </div>

              <div className="p-4 space-y-2 text-xs text-slate-600 dark:text-gray-400">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="truncate">{usuario.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  {usuario.telefono && String(usuario.telefono).trim() && String(usuario.telefono).trim() !== "-" ? (
                    <span>{[t1, t2, t3].filter(Boolean).join(" ")}</span>
                  ) : (
                    <span className="italic text-gray-400 dark:text-gray-500">- Sin registrar</span>
                  )}
                </div>
                {usuario.rolNombre === "Cliente" && usuario.direccion && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                    <span className="truncate">{parseDireccion(usuario.direccion)}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 pt-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${getRolStyle(
                      usuario.rolNombre
                    )}`}
                  >
                    <Shield className="w-3.5 h-3.5 stroke-[2]" />
                    {usuario.rolNombre}
                  </span>
                </div>
              </div>

              <div className="border-t border-gray-100 dark:border-gray-700/60 px-4 py-2.5 flex items-center justify-end gap-2">
                {onView && (
                  <button
                    onClick={() => onView(usuario)}
                    className="p-2 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors cursor-pointer"
                    title="Inspeccionar usuario"
                  >
                    <Eye className="w-4 h-4 stroke-[2]" />
                  </button>
                )}
                {isAdminUser(usuario) ? (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-gray-800 text-slate-500 dark:text-gray-400"
                    title="Cuenta Administrador del sistema protegida (solo editable desde Mi Perfil)"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Protegido</span>
                  </span>
                ) : (
                  <>
                    {canEdit && (
                      <button
                        onClick={() => onEdit(usuario)}
                        className="p-2 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors cursor-pointer"
                        title="Editar"
                      >
                        <Edit className="w-4 h-4 stroke-[2]" />
                      </button>
                    )}
                    {canEdit && (
                      <button
                        onClick={() => onChangePassword(usuario)}
                        className="p-2 text-purple-500 hover:text-purple-700 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-lg transition-colors cursor-pointer"
                        title="Cambiar contraseña"
                      >
                        <Lock className="w-4 h-4 stroke-[2]" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => onDelete(usuario.id || usuario.idUsuario, usuario.nombre)}
                        className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-colors cursor-pointer"
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4 stroke-[2]" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
        {paginated.length === 0 && (
          <div className="sm:col-span-2 bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 p-12 text-center">
            <User className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-gray-400 text-sm">No se encontraron usuarios</p>
          </div>
        )}
      </div>

      {/* Mobile Pagination */}
      <div className="lg:hidden mb-6">
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 overflow-hidden">
          <Paginator
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={onPageChange}
            totalItems={totalItems}
            pageSize={pageSize}
          onPageSizeChange={onPageSizeChange}
          />
        </div>
      </div>

      {/* Desktop Table View (lg+) — sin scroll horizontal */}
      <div className="hidden lg:block bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 overflow-hidden mb-6">
        <div className="w-full overflow-hidden">
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900">
                <th className="px-4 py-3.5 w-[22%] text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">USUARIO</th>
                <th className="px-3 py-3.5 w-[13%] text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">DOCUMENTO</th>
                <th className="px-3 py-3.5 w-[21%] text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">EMAIL</th>
                <th className="px-3 py-3.5 w-[12%] text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">TELÉFONO</th>
                <th className="px-3 py-3.5 w-[12%] text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">ROL</th>
                <th className="px-2.5 py-3.5 w-[9%] text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">ESTADO</th>
                <th className="px-3 py-3.5 w-[11%] text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">ACCIONES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 dark:divide-gray-800/60">
              {paginated.map((usuario) => {
                const iniciales = usuario.iniciales || getIniciales(usuario.nombre, usuario.apellidos);
                const fullName = formatNombreCompleto(usuario.nombre, usuario.apellidos) || "Usuario";

                return (
                  <tr
                    key={usuario.id || usuario.idUsuario}
                    className="hover:bg-gray-50/50 dark:hover:bg-gray-800/40 transition-colors"
                  >
                    {/* USUARIO */}
                    <td className="px-4 py-3.5 align-middle overflow-hidden max-w-0">
                      <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
                        <div
                          className={`w-9 h-9 ${getAvatarBg(
                            usuario.rolNombre
                          )} rounded-2xl flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-xs`}
                        >
                          {iniciales}
                        </div>
                        <div className="min-w-0 flex-1 overflow-hidden">
                          <p className="font-semibold text-sm text-gray-900 dark:text-gray-100 leading-tight truncate" title={fullName}>
                            {fullName}
                          </p>
                          <p className="text-xs text-gray-400 dark:text-gray-500 font-normal mt-0.5 truncate">
                            ID #{usuario.id || usuario.idUsuario}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* DOCUMENTO */}
                    <td className="px-3 py-3.5 align-middle">
                      <div className="text-xs xl:text-sm text-slate-600 dark:text-gray-300 truncate">
                        {isCedulaValida(usuario.documento, usuario.tipoDocumento) ? (
                          <span title={`${usuario.tipoDocumento || ""} ${usuario.documento}`}>
                            {usuario.tipoDocumento && (
                              <span className="text-xs text-gray-400 font-medium mr-1">{usuario.tipoDocumento}</span>
                            )}
                            <span className="font-medium">{usuario.documento}</span>
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60"
                            title="Cédula no registrada o pendiente de validación"
                          >
                            <AlertCircle className="w-3 h-3 text-amber-500 shrink-0" />
                            <span className="truncate">Sin reg.</span>
                          </span>
                        )}
                      </div>
                    </td>

                    {/* EMAIL */}
                    <td className="px-3 py-3.5 align-middle">
                      <div className="flex items-center gap-1.5 text-xs xl:text-sm text-slate-600 dark:text-gray-300 min-w-0">
                        <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate block min-w-0 flex-1" title={usuario.email}>{usuario.email}</span>
                      </div>
                    </td>

                    {/* TELÉFONO */}
                    <td className="px-3 py-3.5 align-middle">
                      {usuario.telefono && String(usuario.telefono).trim() && String(usuario.telefono).trim() !== "-" ? (
                        <div className="flex items-center gap-1.5 text-xs xl:text-sm text-slate-600 dark:text-gray-300 min-w-0">
                          <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="font-medium truncate" title={usuario.telefono}>{usuario.telefono}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs xl:text-sm text-gray-400 dark:text-gray-500 min-w-0">
                          <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="italic truncate" title="- Sin registrar">- Sin registrar</span>
                        </div>
                      )}
                    </td>

                    {/* ROL */}
                    <td className="px-3 py-3.5 align-middle">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium max-w-full truncate ${getRolStyle(
                          usuario.rolNombre
                        )}`}
                        title={usuario.rolNombre}
                      >
                        <Shield className="w-3 h-3 stroke-[2] shrink-0" />
                        <span className="truncate">{usuario.rolNombre}</span>
                      </span>
                    </td>

                    {/* ESTADO */}
                    <td className="px-2.5 py-3.5 align-middle">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                          usuario.estado === "Activo"
                            ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                            : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {usuario.estado}
                      </span>
                    </td>

                    {/* ACCIONES */}
                    <td className="px-3 py-3.5 align-middle">
                      <div className="flex items-center gap-1">
                        {onView && (
                          <button
                            onClick={() => onView(usuario)}
                            className="p-1.5 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors cursor-pointer"
                            title="Inspeccionar usuario"
                          >
                            <Eye className="w-4 h-4 stroke-[2]" />
                          </button>
                        )}
                        {isAdminUser(usuario) ? (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold bg-slate-100 dark:bg-gray-800 text-slate-500 dark:text-gray-400"
                            title="Cuenta Administrador protegida (solo editable desde Mi Perfil)"
                          >
                            <Shield className="w-3 h-3 shrink-0" />
                            <span>Protegido</span>
                          </span>
                        ) : (
                          <>
                            {canEdit && (
                              <button
                                onClick={() => onEdit(usuario)}
                                className="p-1.5 text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors cursor-pointer"
                                title="Editar usuario"
                              >
                                <Edit className="w-4 h-4 stroke-[2]" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                onClick={() => onChangePassword(usuario)}
                                className="p-1.5 text-purple-500 hover:text-purple-700 dark:text-purple-400 dark:hover:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-lg transition-colors cursor-pointer"
                                title="Cambiar contraseña"
                              >
                                <Lock className="w-4 h-4 stroke-[2]" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => onDelete(usuario.id || usuario.idUsuario, usuario.nombre)}
                                className="p-1.5 text-rose-500 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors cursor-pointer"
                                title="Eliminar usuario"
                              >
                                <Trash2 className="w-4 h-4 stroke-[2]" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-400 dark:text-gray-500 text-sm">
                    No se encontraron usuarios con los filtros aplicados
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Paginator
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={onPageChange}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageSizeChange={onPageSizeChange}
        />
      </div>
    </>
  );
}

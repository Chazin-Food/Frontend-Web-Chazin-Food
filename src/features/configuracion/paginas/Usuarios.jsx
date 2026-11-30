import { useState } from "react";
import { Plus, Search, Users, UserCheck, UserX, Download, Shield, X, Filter } from "lucide-react";
import { useUsuarios } from "../hooks/useUsuarios";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/features/configuracion/utils/privilegiosUtils";
import { UsuariosTable } from "../componentes/usuarios/UsuariosTable";
import { UsuarioModal } from "../componentes/usuarios/UsuarioModal";
import { UsuarioPasswordModal } from "../componentes/usuarios/UsuarioPasswordModal";
import { UsuarioDetalleModal } from "../componentes/usuarios/UsuarioDetalleModal";
import { ChazinLoader } from "@/shared/components/ui/ChazinLoader";
import { getColombiaDateISO } from "@/shared/utils/dateUtils";
import { escapeHtml } from "@/shared/utils/htmlSanitizer";
import { exportTableToExcel } from "@/shared/utils/excelExport";
import {
  BRAND_REPORT_CSS,
  buildBrandReportHeaderHtml,
  buildBrandReportFooterHtml
} from "@/shared/utils/reportBranding";

export function Usuarios() {
  const { user } = useAuth();
  const canCreate = hasPrivilege(user, "Usuarios", "crear");
  const canEdit = hasPrivilege(user, "Usuarios", "editar");
  const canDelete = hasPrivilege(user, "Usuarios", "eliminar");

  const {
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
    createUsuario,
    updateUsuario,
    deleteUsuario,
    changePassword
  } = useUsuarios();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUsuario, setEditingUsuario] = useState(null);

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordUsuario, setPasswordUsuario] = useState(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewingUsuario, setViewingUsuario] = useState(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const totalActivos = usuarios.filter((u) => u.estado === "Activo" || u.estado === 1 || u.estado === "1").length;
  const totalInactivos = usuarios.filter((u) => u.estado === "Inactivo" || u.estado === 0 || u.estado === "0").length;
  const totalRolesEnUso = new Set(
    usuarios
      .map((u) => u.rolNombre || u.rol?.nombre || u.rol || u.idRol)
      .filter(Boolean)
  ).size;

  const ROLES_FILTRO = ["Todos", ...(rolesList.length > 0 ? rolesList.map(r => r.nombre) : ["Administrador", "Cocinero", "Cliente"])];
  const ESTADOS_FILTRO = ["Todos", "Activo", "Inactivo"];

  const pillBtn = (active) => active
    ? "px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F05454] text-white shadow-sm"
    : "px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors";

  const handleOpenView = (usuario) => {
    setViewingUsuario(usuario);
    setViewModalOpen(true);
  };

  const handleOpenCreate = () => {
    setEditingUsuario(null);
    setModalOpen(true);
  };

  const isProtectedAdmin = (u) => {
    if (!u) return false;
    const r = String(u.rolNombre || u.rol?.nombre || u.rol || "").trim().toLowerCase();
    return Number(u.idRol) === 1 || r === "administrador" || r === "admin";
  };

  const handleOpenEdit = (usuario) => {
    if (isProtectedAdmin(usuario)) return;
    setEditingUsuario(usuario);
    setModalOpen(true);
  };

  const handleSaveUsuario = async (form) => {
    let ok = false;
    if (editingUsuario) {
      const userId = editingUsuario.idUsuario || editingUsuario.id;
      ok = await updateUsuario(userId, form);
    } else {
      ok = await createUsuario(form);
    }
    if (ok) {
      setModalOpen(false);
      setEditingUsuario(null);
    }
  };

  const handleOpenPassword = (usuario) => {
    if (isProtectedAdmin(usuario)) return;
    setPasswordUsuario(usuario);
    setPasswordModalOpen(true);
  };

  const handleSavePassword = async (data) => {
    if (passwordUsuario) {
      const userId = passwordUsuario.idUsuario || passwordUsuario.id;
      const ok = await changePassword(userId, data);
      if (ok) {
        setPasswordModalOpen(false);
        setPasswordUsuario(null);
      }
    }
  };

  const exportarExcel = async () => {
    const rows = filteredUsuarios;
    if (rows.length === 0) return;

    const headers = [
      "ID",
      "Tipo Doc.",
      "N.º Documento",
      "Nombre",
      "Apellidos",
      "Correo Electrónico",
      "Teléfono",
      "Dirección",
      "Rol",
      "Estado"
    ];

    let activosCount = 0;
    let inactivosCount = 0;
    const rolesSet = new Set();

    const data = rows.map((u) => {
      const rolNombre = u.rolNombre || u.rol?.nombre || u.rol || "Sin rol";
      const estadoStr =
        u.estado === 1 || u.estado === "1"
          ? "Activo"
          : u.estado === 0 || u.estado === "0"
          ? "Inactivo"
          : (u.estado || "Activo");

      if (String(estadoStr).toLowerCase() === "activo") {
        activosCount++;
      } else {
        inactivosCount++;
      }
      if (rolNombre) rolesSet.add(rolNombre);

      return [
        u.idUsuario || u.id,
        u.tipoDocumento || "C.C.",
        u.numeroDocumento || u.documento || "",
        u.nombre || "",
        u.apellidos || "",
        u.email || "",
        u.telefono || "",
        u.direccion || "—",
        rolNombre,
        estadoStr
      ];
    });

    const filtros = [];
    if (filterRol && filterRol !== "Todos") filtros.push(`Rol: ${filterRol}`);
    if (filterEstado && filterEstado !== "Todos") filtros.push(`Estado: ${filterEstado}`);
    if (searchTerm?.trim()) filtros.push(`Búsqueda: "${searchTerm.trim()}"`);

    await exportTableToExcel({
      sheetName: "Usuarios",
      fileName: `Usuarios_ChazinFood_${getColombiaDateISO()}.xlsx`,
      title: "Reporte General de Usuarios y Accesos",
      subtitle: `${rows.length} cuenta(s) exportadas · Gestión de Accesos`,
      filtersText: filtros.length > 0 ? filtros.join(" | ") : "Todos los usuarios registrados",
      sectionTitle: "Listado de cuentas registradas, roles asignados y estado de acceso",
      kpis: [
        { label: "Total Usuarios", value: rows.length, format: "integer", tone: "slate" },
        { label: "Cuentas Activas", value: activosCount, format: "integer", tone: "emerald" },
        { label: "Cuentas Inactivas", value: inactivosCount, format: "integer", tone: inactivosCount > 0 ? "rose" : "slate" },
        { label: "Roles Distintos", value: rolesSet.size, format: "integer", tone: "purple" }
      ],
      headers,
      rows: data,
      columnTypes: [
        "textId",
        "textId",
        "textId",
        "text",
        "text",
        "text",
        "textId",
        "text",
        "status",
        "status"
      ],
      colWidths: [10, 11, 18, 19, 19, 28, 16, 26, 18, 14],
      totals: {
        0: "TOTAL",
        3: "count"
      }
    });
    setExportMenuOpen(false);
  };

  const exportarPDF = () => {
    const rows = filteredUsuarios;
    if (rows.length === 0) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const tableRows = rows.map((u) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0;">${escapeHtml(u.idUsuario || u.id)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 600;">${escapeHtml(u.nombre)} ${escapeHtml(u.apellidos || '')}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0;">${escapeHtml(u.email || '-')}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0;">${escapeHtml(u.telefono || '-')}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0;">${escapeHtml(u.rolNombre || u.rol?.nombre || u.rol || '-')}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0;">
          <span style="padding: 3px 8px; border-radius: 12px; font-size: 11px; font-weight: 600; ${u.estado === 'Activo' ? 'background: #dcfce7; color: #166534;' : 'background: #f1f5f9; color: #475569;'}">${escapeHtml(u.estado)}</span>
        </td>
      </tr>
    `).join('');

    const headerHtml = buildBrandReportHeaderHtml({
      title: "Reporte General de Usuarios",
      metaItems: [{ label: "Total usuarios", value: `${rows.length}` }]
    });

    printWindow.opener = null;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>Reporte de Usuarios - Chazin Food</title>
          <style>${BRAND_REPORT_CSS}</style>
        </head>
        <body>
          ${headerHtml}
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Usuario</th>
                <th>Email</th>
                <th>Teléfono</th>
                <th>Rol</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
            </tbody>
          </table>
          ${buildBrandReportFooterHtml("Módulo de Configuración y Usuarios")}
          <script>
            window.onload = function() {
              setTimeout(function() { window.print(); }, 250);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
    setExportMenuOpen(false);
  };

  if (loading) {
    return (
      <div className="p-4 md:p-6 lg:p-8 bg-gray-50 dark:bg-gray-950 min-h-full flex items-center justify-center py-24">
        <ChazinLoader text="CARGANDO USUARIOS" size="md" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 lg:p-8 bg-gray-50 dark:bg-gray-950 min-h-full">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-gray-900 dark:text-gray-100 font-bold text-2xl">Gestión de Usuarios</h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1 text-sm font-medium">Administra los usuarios del sistema</p>
      </div>

      {/* KPI Cards: 2x2 compacto en móvil, 4 columnas en escritorio */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-5 sm:mb-6">
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-rose-50 dark:bg-rose-900/20 rounded-xl flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 sm:w-5 sm:h-5 text-[#F05454]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium truncate">Total Usuarios</p>
              <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{usuarios.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500 dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium truncate">Activos</p>
              <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{totalActivos}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center shrink-0">
              <UserX className="w-4 h-4 sm:w-5 sm:h-5 text-slate-500 dark:text-slate-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium truncate">Inactivos</p>
              <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{totalInactivos}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-blue-50 dark:bg-blue-900/20 rounded-xl flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-blue-500 dark:text-blue-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium truncate">Roles en Uso</p>
              <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{totalRolesEnUso}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Actions Bar */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 p-3.5 sm:p-4 mb-4">
        <div className="flex flex-col md:flex-row gap-2.5 sm:gap-3 items-stretch md:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Buscar por documento, nombre, apellido, correo, teléfono o rol..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 rounded-xl focus:ring-2 focus:ring-[#F05454] focus:border-transparent transition-colors text-xs sm:text-sm"
              autoComplete="off"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
            <button onClick={exportarExcel} className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer">
              <Download className="w-4 h-4 shrink-0" />
              <span>Excel</span>
            </button>
            <button onClick={exportarPDF} className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer">
              <Download className="w-4 h-4 shrink-0" />
              <span>PDF</span>
            </button>
            {canCreate && (
              <button onClick={handleOpenCreate} className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 bg-[#F05454] text-white rounded-xl hover:bg-[#c0392b] transition-colors text-xs sm:text-sm font-medium shadow-sm whitespace-nowrap cursor-pointer">
                <Plus className="w-4 h-4 shrink-0" />
                <span>Nuevo Usuario</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter pills */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/60 p-3 mb-4 flex flex-wrap gap-2 items-center">
        <span className="text-xs text-gray-500 dark:text-gray-400 font-medium mr-1">Rol:</span>
        {ROLES_FILTRO.map((r) => (
          <button key={r} onClick={() => { setFilterRol(r); setCurrentPage(1); }} className={pillBtn(filterRol === r)}>{r}</button>
        ))}
        <div className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />
        <span className="text-xs text-gray-500 dark:text-gray-400 font-medium mr-1">Estado:</span>
        {ESTADOS_FILTRO.map((e) => (
          <button key={e} onClick={() => { setFilterEstado(e); setCurrentPage(1); }} className={pillBtn(filterEstado === e)}>{e}</button>
        ))}
      </div>

      {/* Active Filter Indicators (#55, #56) */}
      {(filterRol !== "Todos" || filterEstado !== "Todos" || searchTerm.trim() !== "") && (
        <div className="flex flex-wrap items-center gap-2 mb-6 text-xs">
          <span className="inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400 font-medium">
            <Filter className="w-3.5 h-3.5" />
            Filtros activos:
          </span>
          {filterRol !== "Todos" && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 font-semibold">
              Rol: {filterRol}
              <button
                type="button"
                onClick={() => { setFilterRol("Todos"); setCurrentPage(1); }}
                className="hover:text-red-800 ml-0.5"
                title="Quitar filtro de rol"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {filterEstado !== "Todos" && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 font-semibold">
              Estado: {filterEstado}
              <button
                type="button"
                onClick={() => { setFilterEstado("Todos"); setCurrentPage(1); }}
                className="hover:text-red-800 ml-0.5"
                title="Quitar filtro de estado"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {searchTerm.trim() !== "" && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border border-slate-200 dark:border-gray-700 font-medium">
              Búsqueda: &ldquo;{searchTerm}&rdquo;
              <button
                type="button"
                onClick={() => { setSearchTerm(""); setCurrentPage(1); }}
                className="hover:text-slate-900 ml-0.5"
                title="Limpiar búsqueda"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setFilterRol("Todos");
              setFilterEstado("Todos");
              setSearchTerm("");
              setCurrentPage(1);
            }}
            className="text-xs text-red-500 hover:text-red-600 underline font-medium ml-2 cursor-pointer"
          >
            Restablecer todo
          </button>
        </div>
      )}

      {/* Table */}
      <UsuariosTable
        usuarios={filteredUsuarios}
        onEdit={handleOpenEdit}
        onDelete={deleteUsuario}
        onChangePassword={handleOpenPassword}
        onView={handleOpenView}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageSizeChange={(newSize) => {
          setPageSize(newSize);
          setCurrentPage(1);
        }}
        onPageChange={setCurrentPage}
        canEdit={canEdit}
        canDelete={canDelete}
      />

      {/* Modals */}
      <UsuarioModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveUsuario}
        usuario={editingUsuario}
        rolesList={rolesList}
        usuariosList={usuarios}
      />

      <UsuarioPasswordModal
        isOpen={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onSave={handleSavePassword}
        usuario={passwordUsuario}
      />

      <UsuarioDetalleModal
        isOpen={viewModalOpen}
        onClose={() => {
          setViewModalOpen(false);
          setViewingUsuario(null);
        }}
        usuario={viewingUsuario}
      />
    </div>
  );
}

import { useState } from "react";
import { Search, Users, UserCheck, UserX, Download, Shield, X, Filter } from "lucide-react";
import { useUsuarios } from "../hooks/useUsuarios";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/features/configuracion/utils/privilegiosUtils";
import { UsuariosTable } from "../componentes/usuarios/UsuariosTable";
import { UsuarioModal } from "../componentes/usuarios/UsuarioModal";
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
import { getUserRoleNames, isAdminUser } from "@/shared/utils/userRoleUtils";

export function Usuarios() {
  const { user } = useAuth();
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
    updateUsuario,
    deleteUsuario
  } = useUsuarios();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUsuario, setEditingUsuario] = useState(null);

  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewingUsuario, setViewingUsuario] = useState(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const totalActivos = usuarios.filter((u) => u.estado === "Activo" || u.estado === 1 || u.estado === "1").length;
  const totalInactivos = usuarios.filter((u) => u.estado === "Inactivo" || u.estado === 0 || u.estado === "0").length;
  const totalRolesEnUso = new Set(
    usuarios.flatMap((u) => {
      const names = getUserRoleNames(u);
      return names.length > 0 ? names : [u.rolNombre || u.rol?.nombre || u.rol || u.idRol].filter(Boolean);
    })
  ).size;

  const ROLES_FILTRO = ["Todos", ...(rolesList.length > 0 ? rolesList.map(r => r.nombre) : ["Cocinero", "Vendedor", "Cliente"])];
  const ESTADOS_FILTRO = ["Todos", "Activo", "Inactivo"];

  const pillBtn = (active) => active
    ? "px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#d2414c] text-white shadow-sm"
    : "px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors";

  const handleOpenView = (usuario) => {
    setViewingUsuario(usuario);
    setViewModalOpen(true);
  };

  const isProtectedAdmin = (u) => isAdminUser(u);

  const handleOpenEdit = (usuario) => {
    if (isProtectedAdmin(usuario)) return;
    setEditingUsuario(usuario);
    setModalOpen(true);
  };

  const handleSaveUsuario = async (form) => {
    if (!editingUsuario) return;
    const userId = editingUsuario.idUsuario || editingUsuario.id;
    const ok = await updateUsuario(userId, form);
    if (ok) {
      setModalOpen(false);
      setEditingUsuario(null);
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
      const roleNamesList = getUserRoleNames(u);
      const rolNombre = roleNamesList.length > 0 ? roleNamesList.join(", ") : (u.rolNombre || u.rol?.nombre || u.rol || "Sin rol");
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
      (roleNamesList.length > 0 ? roleNamesList : [rolNombre]).filter(Boolean).forEach((rn) => rolesSet.add(rn));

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

    let activosCount = 0;
    let inactivosCount = 0;
    const rolesSet = new Set();

    const tableRows = rows
      .map((u) => {
        const roleNamesList = getUserRoleNames(u);
        const rolNombre =
          roleNamesList.length > 0
            ? roleNamesList.join(", ")
            : (u.rolNombre || u.rol?.nombre || u.rol || "Sin rol");
        const estadoStr =
          u.estado === 1 || u.estado === "1"
            ? "Activo"
            : u.estado === 0 || u.estado === "0"
            ? "Inactivo"
            : (u.estado || "Activo");
        const isActivo = String(estadoStr).toLowerCase() === "activo";
        if (isActivo) activosCount++;
        else inactivosCount++;
        (roleNamesList.length > 0 ? roleNamesList : [rolNombre]).filter(Boolean).forEach((rn) => rolesSet.add(rn));

        const docText = u.numeroDocumento || u.documento
          ? `${u.tipoDocumento || "C.C."} ${u.numeroDocumento || u.documento}`
          : "—";

        return `
      <tr>
        <td>${escapeHtml(u.idUsuario || u.id)}</td>
        <td><strong>${escapeHtml(u.nombre || "")} ${escapeHtml(u.apellidos || "")}</strong></td>
        <td>${escapeHtml(docText)}</td>
        <td>${escapeHtml(u.email || "—")}</td>
        <td>${escapeHtml(u.telefono || "—")}</td>
        <td><span class="badge badge-blue">${escapeHtml(rolNombre)}</span></td>
        <td class="center"><span class="badge ${isActivo ? "" : "badge-slate"}">${escapeHtml(estadoStr)}</span></td>
      </tr>`;
      })
      .join("");

    const filtros = [];
    if (filterRol && filterRol !== "Todos") filtros.push(`Rol: ${filterRol}`);
    if (filterEstado && filterEstado !== "Todos") filtros.push(`Estado: ${filterEstado}`);
    if (searchTerm?.trim()) filtros.push(`Búsqueda: "${searchTerm.trim()}"`);

    const headerHtml = buildBrandReportHeaderHtml({
      title: "Reporte General de Usuarios y Accesos",
      subtitle: `${rows.length} cuenta(s) · Gestión de Accesos`,
      metaItems: [
        { label: "Total usuarios", value: `${rows.length}` },
        { label: "Cuentas activas", value: `${activosCount}` }
      ],
      filtersSummary: filtros.length > 0 ? filtros.join(" · ") : "Todos los usuarios registrados"
    });

    const kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Usuarios</div>
          <div class="kpi-value">${escapeHtml(rows.length)}</div>
          <div class="kpi-sub">Cuentas incluidas en el reporte</div>
        </div>
        <div class="kpi-card net">
          <div class="kpi-label">Cuentas Activas</div>
          <div class="kpi-value">${escapeHtml(activosCount)}</div>
          <div class="kpi-sub">Con acceso habilitado</div>
        </div>
        <div class="kpi-card ${inactivosCount > 0 ? "warn" : ""}">
          <div class="kpi-label">Cuentas Inactivas</div>
          <div class="kpi-value">${escapeHtml(inactivosCount)}</div>
          <div class="kpi-sub">Acceso restringido o suspendido</div>
        </div>
        <div class="kpi-card info">
          <div class="kpi-label">Roles Distintos</div>
          <div class="kpi-value">${escapeHtml(rolesSet.size)}</div>
          <div class="kpi-sub">Perfiles asignados en el listado</div>
        </div>
      </div>
    `;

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
          ${kpiHtml}
          <h2 class="section-title">Listado de Cuentas Registradas, Roles y Estado de Acceso</h2>
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Usuario</th>
                <th>Documento</th>
                <th>Email</th>
                <th>Teléfono</th>
                <th>Rol</th>
                <th class="center">Estado</th>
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

  // Vistas completas (2.8) para Crear/Editar Usuario y Ver Detalle de Usuario
  if (modalOpen) {
    return (
      <UsuarioModal
        asPageView
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingUsuario(null);
        }}
        onSave={handleSaveUsuario}
        usuario={editingUsuario}
        rolesList={rolesList}
        usuariosList={usuarios}
      />
    );
  }

  if (viewModalOpen && viewingUsuario) {
    return (
      <UsuarioDetalleModal
        asPageView
        isOpen={viewModalOpen}
        onClose={() => {
          setViewModalOpen(false);
          setViewingUsuario(null);
        }}
        usuario={viewingUsuario}
      />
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
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xs border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 rounded-xl flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600 dark:text-slate-300" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium truncate">Total Usuarios</p>
              <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{usuarios.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xs border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 rounded-xl flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600 dark:text-slate-300" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium truncate">Activos</p>
              <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{totalActivos}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xs border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 rounded-xl flex items-center justify-center shrink-0">
              <UserX className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600 dark:text-slate-300" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium truncate">Inactivos</p>
              <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{totalInactivos}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xs border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 rounded-xl flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600 dark:text-slate-300" />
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
              className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 rounded-xl focus:ring-2 focus:ring-[#d2414c] focus:border-transparent transition-colors text-xs sm:text-sm"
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
    </div>
  );
}

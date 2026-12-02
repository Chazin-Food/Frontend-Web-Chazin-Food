import { useState } from "react";
import {
  Plus,
  Search,
  Users,
  Briefcase,
  CheckCircle2,
  XCircle,
  Download,
  Trash2,
  RotateCcw,
  X,
  Activity
} from "lucide-react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/shared/utils/privilegiosUtils";
import { useEmpleados } from "../hooks/useEmpleados";
import { EmpleadosTable } from "../componentes/empleados/EmpleadosTable";
import { EmpleadoModal } from "../componentes/empleados/EmpleadoModal";
import { VerEmpleadoModal } from "../componentes/empleados/VerEmpleadoModal";
import { ChazinLoader } from "@/shared/components/ui/ChazinLoader";
import { HelpTooltip } from "@/shared/components/ui/HelpTooltip";
import { useConfirm } from "@/shared/context/ConfirmContext";
import { getColombiaDateISO, extractDateOnlyISO } from "@/shared/utils/dateUtils";
import { exportTableToExcel } from "@/shared/utils/excelExport";

export function Empleados() {
  const { user } = useAuth();
  const canCreate = hasPrivilege(user, "Empleados", "crear");
  const canEdit = hasPrivilege(user, "Empleados", "editar");
  const canDelete = hasPrivilege(user, "Empleados", "eliminar");

  const {
    empleados,
    papeleraEmpleados,
    filteredEmpleados,
    rolesDisponibles,
    stats,
    loading,
    searchTerm,
    setSearchTerm,
    filterEstado,
    setFilterEstado,
    filterRol,
    setFilterRol,
    createEmpleado,
    updateEmpleado,
    deleteEmpleado,
    restoreEmpleado
  } = useEmpleados();

  const { confirm } = useConfirm();

  const [modalOpen, setModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedEmpleado, setSelectedEmpleado] = useState(null);
  const [viewMode, setViewMode] = useState("activos"); // "activos" | "papelera"

  const handleOpenCreate = () => {
    if (!canCreate) return;
    setSelectedEmpleado(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (emp) => {
    if (!canEdit) return;
    setSelectedEmpleado(emp);
    setModalOpen(true);
  };

  const handleOpenView = (emp) => {
    setSelectedEmpleado(emp);
    setViewModalOpen(true);
  };

  const handleSave = async (formData) => {
    if (selectedEmpleado && !canEdit) return;
    if (!selectedEmpleado && !canCreate) return;
    let ok = false;
    if (selectedEmpleado) {
      ok = await updateEmpleado(selectedEmpleado.idEmpleado, formData);
    } else {
      ok = await createEmpleado(formData);
    }
    if (ok) {
      setModalOpen(false);
      setSelectedEmpleado(null);
    }
  };

  const handleDelete = async (emp) => {
    if (!canDelete) return;
    const confirmed = await confirm({
      title: "¿Enviar a la Papelera?",
      message: `El empleado ${emp.nombre} ${emp.apellidos} será trasladado a la papelera. Podrás restaurarlo en cualquier momento.`,
      confirmText: "Sí, Eliminar",
      type: "danger"
    });

    if (confirmed) {
      await deleteEmpleado(emp.idEmpleado);
    }
  };

  const handleRestore = async (emp) => {
    if (!canEdit) return;
    await restoreEmpleado(emp.idEmpleado);
  };

  const exportarExcel = async () => {
    const listToExport = viewMode === "papelera" ? papeleraEmpleados : filteredEmpleados;
    if (listToExport.length === 0) return;

    // Documento de identidad de primero en el reporte
    const headers = [
      "Tipo Doc.",
      "N.º Documento",
      "ID",
      "Nombres",
      "Apellidos",
      "Rol / Cargo",
      "Turno",
      "Tipo Contrato",
      "Fecha Inicio",
      "Fecha Fin",
      "Teléfono",
      "Correo Electrónico",
      "Dirección",
      "Salario (COP)",
      "Estado"
    ];

    let activosCount = 0;
    let noActivosCount = 0;
    let nominaTotal = 0;

    const data = listToExport.map((e) => {
      const estadoStr = e.estado || "Activo";
      const salarioNum = Number(e.salario || 0);
      if (estadoStr.toLowerCase() === "activo") {
        activosCount++;
      } else {
        noActivosCount++;
      }
      nominaTotal += salarioNum;

      return [
        e.tipoDocumento || "C.C.",
        e.numeroDocumento || "",
        e.idEmpleado,
        e.nombre || "",
        e.apellidos || "",
        e.rol || e.cargo || "",
        e.turno || "",
        e.tipoContrato || "",
        e.fechaInicio ? (extractDateOnlyISO(e.fechaInicio) || "") : "",
        e.fechaFin ? (extractDateOnlyISO(e.fechaFin) || "Indefinido") : "Indefinido",
        e.telefono || "",
        e.correo || "",
        e.direccion || "",
        salarioNum,
        estadoStr
      ];
    });

    const filtros = [
      `Vista: ${viewMode === "papelera" ? "Papelera" : "Personal Activo"}`
    ];
    if (filterRol && filterRol !== "Todos") filtros.push(`Rol: ${filterRol}`);
    if (filterEstado && filterEstado !== "Todos") filtros.push(`Estado: ${filterEstado}`);
    if (searchTerm?.trim()) filtros.push(`Búsqueda: "${searchTerm.trim()}"`);

    await exportTableToExcel({
      sheetName: viewMode === "papelera" ? "Papelera Empleados" : "Empleados",
      fileName: `Empleados_ChazinFood_${getColombiaDateISO()}.xlsx`,
      title: viewMode === "papelera" ? "Papelera de Empleados Eliminados" : "Directorio de Personal y Nómina",
      subtitle: `${listToExport.length} colaborador(es) · Subproceso de Personal`,
      filtersText: filtros.join(" | "),
      sectionTitle: "Registro de colaboradores, contratación y salarios vigentes",
      kpis: [
        { label: "Total Empleados", value: listToExport.length, format: "integer", tone: "slate" },
        { label: "Activos", value: activosCount, format: "integer", tone: "emerald" },
        { label: "Incap. / Inactivos", value: noActivosCount, format: "integer", tone: noActivosCount > 0 ? "amber" : "slate" },
        { label: "Nómina Mensual Total", value: nominaTotal, format: "currency", tone: "blue" }
      ],
      headers,
      rows: data,
      columnTypes: [
        "textId",
        "textId",
        "textId",
        "text",
        "text",
        "status",
        "text",
        "text",
        "date",
        "status",
        "textId",
        "text",
        "text",
        "currency",
        "status"
      ],
      colWidths: [12, 18, 9, 20, 20, 18, 16, 18, 14, 14, 16, 26, 26, 18, 14],
      totals: {
        0: "TOTAL NÓMINA",
        3: "count",
        13: "sum"
      }
    });
  };

  // Vistas completas (2.8) para Crear/Editar Empleado y Ver Detalle de Empleado
  if (modalOpen) {
    return (
      <EmpleadoModal
        asPageView
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        empleado={selectedEmpleado}
        rolesDisponibles={rolesDisponibles}
      />
    );
  }

  if (viewModalOpen && selectedEmpleado) {
    return (
      <VerEmpleadoModal
        asPageView
        isOpen={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        empleado={selectedEmpleado}
      />
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full space-y-6 animate-in fade-in duration-300">
      
      {/* Encabezado y Título */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
              Gestión de Empleados
            </h1>
            <HelpTooltip
              title="Ayuda — Empleados y Contratos"
              text="Registra colaboradores permitiendo nombres homónimos (unicidad por documento). En contratos a Término Indefinido la fecha fin se deshabilita; en Término Fijo es obligatoria."
            />
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400 border border-red-200/60 dark:border-red-900/40">
              Subproceso de Personal
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
            Administración del personal, roles, contratos y desempeño de funciones en Chazin Food
          </p>
        </div>

        {/* Botones de Acción */}
        <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap sm:flex-nowrap">
          <button
            onClick={() => setViewMode(viewMode === "activos" ? "papelera" : "activos")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-colors border shadow-xs cursor-pointer ${
              viewMode === "papelera"
                ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700"
            }`}
          >
            {viewMode === "papelera" ? (
              <>
                <RotateCcw className="w-4 h-4 text-amber-600" />
                <span>Volver a Empleados</span>
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4 text-gray-400" />
                <span>Papelera ({stats.papelera})</span>
              </>
            )}
          </button>

          <button
            onClick={exportarExcel}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4 text-gray-500" />
            <span>Exportar Excel</span>
          </button>

          {canCreate && (
            <button
              onClick={handleOpenCreate}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition-all shadow-md shadow-red-600/20 active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Empleado</span>
            </button>
          )}
        </div>
      </div>

      {/* Tarjetas de Estadísticas (KPIs) con Incapacitados */}
      <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-2.5 sm:gap-4">
        
        {/* Total Empleados */}
        <div className="bg-white dark:bg-gray-900 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs flex items-center gap-2.5 sm:gap-4 transition-all hover:shadow-sm min-w-0">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400 flex items-center justify-center font-bold shrink-0">
            <Users className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] sm:text-xs text-gray-400 dark:text-gray-500 block font-medium uppercase tracking-wider truncate">Total</span>
            <span className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white leading-tight">{stats.total}</span>
            <span className="text-[10.5px] sm:text-[11px] text-gray-400 block truncate">en nómina</span>
          </div>
        </div>

        {/* Empleados Activos */}
        <div className="bg-white dark:bg-gray-900 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs flex items-center gap-2.5 sm:gap-4 transition-all hover:shadow-sm min-w-0">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold shrink-0">
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] sm:text-xs text-gray-400 dark:text-gray-500 block font-medium uppercase tracking-wider truncate">Activos</span>
            <span className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100 leading-tight">{stats.activos}</span>
            <span className="text-[10.5px] sm:text-[11px] text-emerald-600 dark:text-emerald-400 font-medium block truncate">operando</span>
          </div>
        </div>

        {/* Empleados Incapacitados (NUEVO KPI) */}
        <div className="bg-white dark:bg-gray-900 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs flex items-center gap-2.5 sm:gap-4 transition-all hover:shadow-sm min-w-0">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold shrink-0">
            <Activity className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] sm:text-xs text-gray-400 dark:text-gray-500 block font-medium uppercase tracking-wider truncate">Incapacitados</span>
            <span className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100 leading-tight">{stats.incapacitados}</span>
            <span className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium block truncate">licencia médica</span>
          </div>
        </div>

        {/* Empleados Inactivos */}
        <div className="bg-white dark:bg-gray-900 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs flex items-center gap-2.5 sm:gap-4 transition-all hover:shadow-sm min-w-0">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold shrink-0">
            <XCircle className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] sm:text-xs text-gray-400 dark:text-gray-500 block font-medium uppercase tracking-wider truncate">Inactivos</span>
            <span className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100 leading-tight">{stats.inactivos}</span>
            <span className="text-[10.5px] sm:text-[11px] text-gray-400 block truncate">pausados</span>
          </div>
        </div>

        {/* Papelera de Reciclaje */}
        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-gray-900 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs flex items-center gap-2.5 sm:gap-4 transition-all hover:shadow-sm min-w-0">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold shrink-0">
            <Briefcase className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] sm:text-xs text-gray-400 dark:text-gray-500 block font-medium uppercase tracking-wider truncate">Papelera</span>
            <span className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100 leading-tight">{stats.papelera}</span>
            <span className="text-[10.5px] sm:text-[11px] text-amber-600 dark:text-amber-400 font-medium block truncate">recuperables</span>
          </div>
        </div>

      </div>

      {/* Barra de Búsqueda y Filtros Optimizada */}
      <div className="bg-white dark:bg-gray-900 p-4 sm:p-5 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs flex flex-col lg:flex-row items-center justify-between gap-4">
        
        {/* Buscador Multicriterio Flexible con Documento de Primero */}
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por documento, nombre, rol, salario (ej: 1.600.000), teléfono, correo..."
            className="w-full pl-11 pr-10 py-2.5 bg-gray-50/60 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/30 focus:border-red-500 transition-all outline-none"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-200/50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer"
              title="Limpiar búsqueda"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filtros a la Derecha */}
        <div className="flex items-center gap-3 w-full lg:w-auto flex-wrap sm:flex-nowrap justify-between lg:justify-end shrink-0">
          
          {/* Pastillas de Estado: Todos, Activo, Inactivo, Incapacitado */}
          <div className="flex items-center gap-1.5 text-xs bg-gray-100/70 dark:bg-gray-800 p-1 rounded-2xl border border-gray-200/60 dark:border-gray-700 w-full sm:w-auto max-w-full overflow-x-auto no-scrollbar touch-scroll-x">
            <span className="text-gray-400 font-semibold px-2 whitespace-nowrap shrink-0">Estado:</span>
            {["Todos", "Activo", "Inactivo", "Incapacitado"].map((st) => (
              <button
                key={st}
                onClick={() => setFilterEstado(st)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                  filterEstado === st
                    ? "bg-red-600 text-white shadow-xs"
                    : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Selector de Rol (Antes Cargo) */}
          <div className="flex items-center gap-2 text-xs">
            <select
              value={filterRol}
              onChange={(e) => setFilterRol(e.target.value)}
              className="px-3.5 py-2 rounded-2xl border border-gray-200 dark:border-gray-700 text-xs font-semibold outline-none bg-white dark:bg-gray-800 dark:text-white focus:border-red-500 focus:ring-2 focus:ring-red-500/20 cursor-pointer"
            >
              <option value="Todos">Todos los Roles</option>
              {rolesDisponibles.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

        </div>

      </div>

      {/* Vista de Tabla a Ancho Completo */}
      {loading && empleados.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xs py-12 flex items-center justify-center">
          <ChazinLoader text="CARGANDO EMPLEADOS" size="md" />
        </div>
      ) : viewMode === "papelera" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-amber-50 dark:bg-amber-950/30 p-4 rounded-2xl border border-amber-200 dark:border-amber-800/60">
            <div>
              <h3 className="text-sm font-bold text-amber-800 dark:text-amber-200">
                Papelera de Empleados
              </h3>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Los empleados en esta sección están en papelera. Puedes restaurarlos en cualquier momento.
              </p>
            </div>
          </div>
          <EmpleadosTable
            empleados={papeleraEmpleados}
            onView={handleOpenView}
            onEdit={canEdit ? handleRestore : null}
            onDelete={canEdit ? handleRestore : null}
            onRestore={canEdit ? handleRestore : null}
            canEdit={false}
            canDelete={false}
            isTrash={true}
          />
        </div>
      ) : (
        <EmpleadosTable
          empleados={filteredEmpleados}
          onView={handleOpenView}
          onEdit={handleOpenEdit}
          onDelete={handleDelete}
          canEdit={canEdit}
          canDelete={canDelete}
          isTrash={false}
        />
      )}

    </div>
  );
}

export default Empleados;

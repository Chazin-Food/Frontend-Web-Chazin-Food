import { useState, useMemo } from "react";
import { Plus, Search, Building2, Bell, Trash2, ClipboardList, CheckCircle2, XCircle, Briefcase, Filter, X } from "lucide-react";
import { useProveedores } from "../hooks/useProveedores";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/features/configuracion/utils/privilegiosUtils";
import { ProveedoresTable } from "../componentes/proveedores/ProveedoresTable";
import { ProveedorModal } from "../componentes/proveedores/ProveedorModal";
import { VerProveedorModal } from "../componentes/proveedores/VerProveedorModal";
import { TrazabilidadProveedoresModal } from "../componentes/proveedores/TrazabilidadProveedoresModal";
import { PapeleraProveedoresView } from "../componentes/proveedores/PapeleraProveedoresView";
import { ChazinLoader } from "@/shared/components/ui/ChazinLoader";
import { matchesSmartSearch } from "@/shared/utils/searchUtils";

export function Proveedores() {
  const { user } = useAuth();
  const canCreate = hasPrivilege(user, "Proveedores", "crear");
  const canEdit = hasPrivilege(user, "Proveedores", "editar");
  const canDelete = hasPrivilege(user, "Proveedores", "eliminar");

  const {
    proveedores,
    activosProveedores,
    papeleraProveedores,
    filteredProveedores,
    loading,
    procesandoId,
    searchTerm,
    setSearchTerm,
    filterEstado,
    setFilterEstado,
    filterTipo,
    setFilterTipo,
    eventos,
    unreadCount,
    createProveedor,
    updateProveedor,
    toggleEstadoProveedor,
    deleteProveedor,
    restoreProveedor,
    deleteDefinitivoProveedor,
    clearEventos,
    resetUnreadCount
  } = useProveedores();

  const [viewMode, setViewMode] = useState("activos"); // "activos" | "papelera"
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingProveedor, setViewingProveedor] = useState(null);
  const [trazabilidadOpen, setTrazabilidadOpen] = useState(false);
  const [editingProveedor, setEditingProveedor] = useState(null);

  // Stats calculation
  const stats = useMemo(() => {
    const total = proveedores.length;
    const activos = proveedores.filter((p) => p.estado === "Activo" || p.estado === 1).length;
    const inactivos = proveedores.filter((p) => p.estado === "Inactivo" || p.estado === 0).length;
    const juridicas = proveedores.filter((p) => p.tipoPersona === "Jurídica" || p.idTipoDocumento === 3 || p.tipoDocumento === "NIT").length;
    return { total, activos, inactivos, juridicas };
  }, [proveedores]);

  const handleOpenTrazabilidad = () => {
    resetUnreadCount();
    setTrazabilidadOpen(true);
  };

  const handleOpenCreate = () => {
    setEditingProveedor(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (p) => {
    setEditingProveedor(p);
    setModalOpen(true);
  };

  const handleOpenView = (p) => {
    setViewingProveedor(p);
  };

  const handleSave = async (form) => {
    let ok = false;
    if (editingProveedor) {
      ok = await updateProveedor(editingProveedor.id || editingProveedor.idProveedor, form);
    } else {
      ok = await createProveedor(form);
    }
    if (ok) {
      setModalOpen(false);
      setEditingProveedor(null);
    }
  };

  // Show filtered results - include inactive when searching or filter is Todos
  const displayProveedores = viewMode === "papelera"
    ? papeleraProveedores.filter((p) =>
      matchesSmartSearch(
        [
          p.nombre,
          p.nit,
          p.numeroDocumento,
          p.contacto,
          p.nombreContacto,
          p.email,
          p.correo,
          p.telefono,
          p.celular,
          p.direccion,
          p.tipoProveedor,
          p.tipoPersona,
          p.id,
          p.idProveedor
        ],
        searchTerm
      )
    )
    : filteredProveedores;

  const statCards = [
    {
      id: "total",
      title: "Total Proveedores",
      value: stats.total,
      subtext: "registrados",
      subtextColor: "text-slate-400 dark:text-gray-500",
      icon: ClipboardList,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "activos",
      title: "Proveedores Activos",
      value: stats.activos,
      subtext: "en operación",
      subtextColor: "text-emerald-600 dark:text-emerald-400",
      icon: CheckCircle2,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "inactivos",
      title: "Inactivos",
      value: stats.inactivos,
      subtext: "suspendidos",
      subtextColor: "text-[#bf3742] dark:text-rose-300",
      icon: XCircle,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "juridicas",
      title: "Personas Jurídicas",
      value: stats.juridicas,
      subtext: "empresas con NIT",
      subtextColor: "text-slate-500 dark:text-slate-400",
      icon: Briefcase,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    }
  ];

  // Vistas completas (2.8) para Proveedores (Crear/Editar, Ver Detalle y Trazabilidad)
  if (modalOpen) {
    return (
      <ProveedorModal
        asPageView
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingProveedor(null);
        }}
        onSave={handleSave}
        proveedor={editingProveedor}
        proveedores={proveedores}
      />
    );
  }

  if (viewingProveedor) {
    return (
      <VerProveedorModal
        asPageView
        isOpen={!!viewingProveedor}
        onClose={() => setViewingProveedor(null)}
        proveedor={viewingProveedor}
        onEdit={(p) => {
          setViewingProveedor(null);
          handleOpenEdit(p);
        }}
      />
    );
  }

  if (trazabilidadOpen) {
    return (
      <TrazabilidadProveedoresModal
        asPageView
        isOpen={trazabilidadOpen}
        onClose={() => setTrazabilidadOpen(false)}
        eventos={eventos}
        onClearAll={clearEventos}
        onOpenPapelera={() => {
          setTrazabilidadOpen(false);
          setViewMode("papelera");
        }}
      />
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full max-w-full space-y-6">
      {/* Top Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          Gestión de Proveedores
        </h1>
        <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
          Administra la información de proveedores, contactos comerciales y acuerdos de suministro
        </p>
      </div>

      {/* 4 Stat Cards Grid: 2x2 compacto en móvil */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {statCards.map((card) => {
          const IconComponent = card.icon;
          return (
            <div
              key={card.id}
              className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-gray-100 dark:border-gray-800 shadow-xs flex items-center gap-2.5 sm:gap-4 transition-all hover:shadow-sm min-w-0"
            >
              <div className={`w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl ${card.bgColor} ${card.iconColor} flex items-center justify-center shrink-0`}>
                <IconComponent className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-[11px] sm:text-xs font-medium text-gray-500 dark:text-gray-400 mb-0.5 truncate">
                  {card.title}
                </p>
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
                  <span className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 leading-tight">
                    {card.value}
                  </span>
                  <span className={`text-[10.5px] sm:text-xs font-medium ${card.subtextColor} truncate`}>
                    {card.subtext}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* VIEW MODE: PAPELERA */}
      {viewMode === "papelera" ? (
        <div className="space-y-6">
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar en papelera..."
                className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 focus:border-transparent transition-colors placeholder:text-gray-400 outline-none"
              />
            </div>
            <button
              onClick={() => setViewMode("activos")}
              className="px-5 py-2.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-bold text-xs sm:text-sm rounded-2xl transition-colors cursor-pointer"
            >
              Volver a Proveedores Activos
            </button>
          </div>

          <PapeleraProveedoresView
            papeleraProveedores={papeleraProveedores}
            onVolverActivos={() => setViewMode("activos")}
            onRestaurarProveedor={restoreProveedor}
            onEliminarDefinitivoProveedor={deleteDefinitivoProveedor}
          />
        </div>
      ) : (
        /* VIEW MODE: ACTIVOS */
        <div className="space-y-6">
          {/* Filter and Action Bar Box - En una sola línea */}
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800 shadow-xs flex flex-col lg:flex-row items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por nombre, NIT, email o contacto..."
                className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 focus:border-transparent transition-colors placeholder:text-gray-400 outline-none"
              />
            </div>

            {/* Filter Dropdowns, Papelera, Trazabilidad & Primary Action Button */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 w-full lg:w-auto sm:flex-wrap lg:flex-nowrap">
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
                <select
                  value={filterEstado}
                  onChange={(e) => setFilterEstado(e.target.value)}
                  className="px-3 sm:px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-red-500/50 cursor-pointer w-full sm:w-auto outline-none font-medium min-w-0"
                >
                  <option value="Todos">Todos los estados</option>
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>

                <select
                  value={filterTipo}
                  onChange={(e) => setFilterTipo(e.target.value)}
                  className="px-3 sm:px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-red-500/50 cursor-pointer w-full sm:w-auto outline-none font-medium min-w-0"
                >
                  <option value="Todos">Todos los tipos</option>
                  <option value="Jurídica">P. Jurídica</option>
                  <option value="Natural">P. Natural</option>
                </select>
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-3 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode("papelera")}
                  className="w-full sm:w-auto px-3 sm:px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-slate-700 dark:text-gray-200 font-medium text-xs sm:text-sm shadow-xs flex items-center justify-center gap-1.5 sm:gap-2 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0" />
                  <span>Papelera ({papeleraProveedores.length})</span>
                </button>

                <div className="relative w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleOpenTrazabilidad}
                    className="w-full sm:w-auto px-3 sm:px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-slate-700 dark:text-gray-200 font-medium text-xs sm:text-sm shadow-xs flex items-center justify-center gap-1.5 sm:gap-2 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer shrink-0"
                  >
                    <Bell className="w-4 h-4 text-slate-600 dark:text-gray-300 shrink-0" />
                    <span>Trazabilidad</span>
                  </button>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-[#d2414c] text-white font-bold text-xs w-5 h-5 rounded-full flex items-center justify-center shadow-xs animate-pulse">
                      {unreadCount}
                    </span>
                  )}
                </div>

                {canCreate && (
                  <button
                    onClick={handleOpenCreate}
                    className="col-span-2 sm:col-span-1 px-5 py-2.5 bg-red-500 hover:bg-red-600 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-xs transition-colors flex items-center justify-center gap-2 w-full sm:w-auto shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[3] shrink-0" />
                    <span>Nuevo Proveedor</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Active Filter Badges */}
          {(filterEstado !== "Todos" || filterTipo !== "Todos" || (searchTerm && searchTerm.trim() !== "")) && (
            <div className="flex items-center gap-2 flex-wrap text-xs px-2 py-1">
              <span className="text-gray-500 dark:text-gray-400 font-semibold text-[11px] uppercase tracking-wider flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" />
                Filtros activos:
              </span>
              {filterEstado !== "Todos" && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-[#d2414c] border border-red-200 dark:border-red-900/60 font-medium">
                  <span>Estado: {filterEstado}</span>
                  <button type="button" onClick={() => setFilterEstado("Todos")} className="hover:text-red-700 cursor-pointer font-bold ml-0.5">×</button>
                </span>
              )}
              {filterTipo !== "Todos" && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-900/60 font-medium">
                  <span>Tipo: P. {filterTipo}</span>
                  <button type="button" onClick={() => setFilterTipo("Todos")} className="hover:text-purple-800 cursor-pointer font-bold ml-0.5">×</button>
                </span>
              )}
              {searchTerm.trim() !== "" && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 font-medium">
                  <span>Búsqueda: &quot;{searchTerm}&quot;</span>
                  <button type="button" onClick={() => setSearchTerm("")} className="hover:text-gray-900 cursor-pointer font-bold ml-0.5">×</button>
                </span>
              )}
              <button
                type="button"
                onClick={() => { setFilterEstado("Todos"); setFilterTipo("Todos"); setSearchTerm(""); }}
                className="text-xs text-gray-500 hover:text-red-500 underline ml-2 cursor-pointer font-medium"
              >
                Limpiar todos
              </button>
            </div>
          )}

          {/* Table */}
          {loading ? (
            <ChazinLoader text="CARGANDO PROVEEDORES" size="md" />
          ) : (
            <ProveedoresTable
              proveedores={displayProveedores}
              onView={handleOpenView}
              onEdit={handleOpenEdit}
              onDelete={deleteProveedor}
              onToggleEstado={toggleEstadoProveedor}
              procesandoId={procesandoId}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default Proveedores;

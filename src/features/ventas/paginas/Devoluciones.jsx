import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Filter, X, RotateCcw, Plus } from "lucide-react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/shared/utils/privilegiosUtils";
import { useDevoluciones } from "../hooks/useDevoluciones";
import { devolucionesService } from "../servicios/devolucionesService";
import { DevolucionesStatsCards } from "../componentes/devoluciones/DevolucionesStatsCards";
import { DevolucionesTable } from "../componentes/devoluciones/DevolucionesTable";
import { DevolucionDetalleModal } from "../componentes/devoluciones/DevolucionDetalleModal";
import { ChazinLoader } from "@/shared/components/ui/ChazinLoader";

const NuevaDevolucionModal = lazy(() =>
  import("../componentes/devoluciones/NuevaDevolucionModal").then((m) => ({ default: m.NuevaDevolucionModal }))
);

export default function Devoluciones() {
  const { user } = useAuth();
  const canCreate = hasPrivilege(user, "Devoluciones", "crear");
  const canManage = hasPrivilege(user, "Devoluciones", "editar");

  const {
    devoluciones,
    stats,
    politicas,
    loading,
    searchTerm,
    setSearchTerm,
    filtroEstado,
    setFiltroEstado,
    filtroMotivo,
    setFiltroMotivo,
    filtroResolucion,
    setFiltroResolucion,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    filteredDevoluciones,
    activeFilters,
    clearAllFilters,
    crearDevolucion,
    aprobarDevolucion,
    rechazarDevolucion,
    completarDevolucion,
    actualizarReembolso,
    verificarElegibilidadVenta
  } = useDevoluciones();

  const [searchParams, setSearchParams] = useSearchParams();
  const verParam = searchParams.get("ver");
  const autoOpenedRef = useRef(null);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [nuevaModalOpen, setNuevaModalOpen] = useState(false);
  const [selectedDevolucion, setSelectedDevolucion] = useState(null);
  const activeSelectedDevolucion = selectedDevolucion
    ? devoluciones.find((item) => item.idDevolucion === selectedDevolucion.idDevolucion) || selectedDevolucion
    : null;

  // Abrir automáticamente la solicitud indicada en ?ver=<id> (ej. redirección desde el Dashboard)
  useEffect(() => {
    if (!verParam) {
      autoOpenedRef.current = null;
      return;
    }
    const targetKey = String(verParam).trim();
    if (!targetKey || autoOpenedRef.current === targetKey) return;

    const match = devoluciones.find(
      (d) =>
        String(d.idDevolucion) === targetKey ||
        String(d.id) === targetKey ||
        String(d.codigoDevolucion || "").toUpperCase() === targetKey.toUpperCase()
    );

    if (match) {
      autoOpenedRef.current = targetKey;
      setSelectedDevolucion(match);
      setDetailModalOpen(true);
      return;
    }

    if (loading) return;

    let cancelled = false;
    autoOpenedRef.current = targetKey;
    devolucionesService
      .getDevolucionById(targetKey)
      .then((fetched) => {
        if (!cancelled && fetched) {
          setSelectedDevolucion(fetched);
          setDetailModalOpen(true);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [verParam, devoluciones, loading]);

  const handleOpenDetail = (d) => {
    setSelectedDevolucion(d);
    setDetailModalOpen(true);
  };

  const handleOpenResolve = (d) => {
    setSelectedDevolucion(d);
    setDetailModalOpen(true);
  };

  const handleCloseDetail = () => {
    setDetailModalOpen(false);
    setSelectedDevolucion(null);
    if (searchParams.has("ver")) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("ver");
          return next;
        },
        { replace: true }
      );
    }
  };

  // Vistas completas (2.8) para Nueva Devolución y Detalle / Resolución
  if (nuevaModalOpen) {
    return (
      <Suspense fallback={null}>
        <NuevaDevolucionModal
          asPageView
          isOpen={nuevaModalOpen}
          onClose={() => setNuevaModalOpen(false)}
          onSubmit={async (payload) => {
            const ok = await crearDevolucion(payload);
            if (ok) setNuevaModalOpen(false);
            return ok;
          }}
          onCheckElegibilidad={verificarElegibilidadVenta}
          politicas={politicas}
        />
      </Suspense>
    );
  }

  if (detailModalOpen && activeSelectedDevolucion) {
    return (
      <DevolucionDetalleModal
        asPageView
        isOpen={detailModalOpen}
        onClose={handleCloseDetail}
        devolucion={activeSelectedDevolucion}
        onAprobar={aprobarDevolucion}
        onRechazar={rechazarDevolucion}
        onCompletar={completarDevolucion}
        onActualizarReembolso={actualizarReembolso}
        canManage={canManage}
      />
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Devoluciones
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
            Gestión, revisión, aprobación y resolución de devoluciones, reposiciones y reembolsos solicitados por los clientes
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setNuevaModalOpen(true)}
            className="px-5 py-2.5 bg-red-500 hover:bg-red-600 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-xs transition-colors flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Nueva Devolución</span>
          </button>
        )}
      </div>

      {/* 4 Stat KPI Cards */}
      <DevolucionesStatsCards stats={stats} devoluciones={devoluciones} />

      {/* Filter and Action Bar Box - Estandarizado */}
      <div className="bg-white dark:bg-gray-900 rounded-3xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800 shadow-xs flex flex-col lg:flex-row items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar devolución por código, venta, cliente, motivo, resolución o producto..."
            className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 focus:border-transparent transition-colors placeholder:text-gray-500 dark:placeholder:text-gray-400 outline-none"
          />
        </div>

        {/* Filter Dropdowns */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto sm:flex-wrap lg:flex-nowrap">
          {/* Estado */}
          <select
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
            className="px-3 sm:px-3.5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 cursor-pointer w-full sm:w-auto outline-none font-medium min-w-0"
          >
            <option value="Todos">Todos los estados</option>
            <option value="PENDIENTE">Pendientes</option>
            <option value="APROBADA">Aprobadas</option>
            <option value="COMPLETADA">Completadas</option>
            <option value="RECHAZADA">Rechazadas</option>
          </select>

          {/* Motivo */}
          <select
            value={filtroMotivo}
            onChange={(e) => setFiltroMotivo(e.target.value)}
            className="px-3 sm:px-3.5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 cursor-pointer w-full sm:w-auto outline-none font-medium min-w-0"
          >
            <option value="Todos">Todos los motivos</option>
            <option value="Comida en mal estado">Comida en mal estado</option>
            <option value="Pedido incorrecto">Pedido incorrecto</option>
          </select>

          {/* Resolución */}
          <select
            value={filtroResolucion}
            onChange={(e) => setFiltroResolucion(e.target.value)}
            className="col-span-2 sm:col-span-1 px-3 sm:px-3.5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 cursor-pointer w-full sm:w-auto outline-none font-medium min-w-0"
          >
            <option value="Todos">Todas las resoluciones</option>
            <option value="Cambio de producto">Cambio de producto</option>
            <option value="Devolución de dinero">Devolución de dinero</option>
            <option value="Cambio de producto y devolución de dinero">Ambos (Cambio y Dinero)</option>
          </select>
        </div>
      </div>

      {/* Active Filter Badges (Solo se muestran si hay filtros aplicados) */}
      {activeFilters.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap text-xs px-2 py-0.5">
          <span className="text-gray-500 dark:text-gray-400 font-semibold text-[11px] uppercase tracking-wider flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            FILTROS ACTIVOS:
          </span>
          <button
            onClick={clearAllFilters}
            className="text-red-500 hover:text-red-600 font-bold underline hover:no-underline text-xs mr-2 cursor-pointer"
          >
            Limpiar todos
          </button>
          {activeFilters.map((f) => (
            <span
              key={f.key}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/50 text-xs font-medium"
            >
              <span>{f.label}</span>
              <button
                onClick={f.onRemove}
                className="hover:bg-red-200/60 dark:hover:bg-red-900/60 rounded-full p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Content Table or Loader */}
      {loading ? (
        <ChazinLoader text="CARGANDO DEVOLUCIONES" size="md" />
      ) : (
        <DevolucionesTable
          devoluciones={filteredDevoluciones}
          currentPage={currentPage}
          onPageChange={setCurrentPage}
          pageSize={itemsPerPage}
          onPageSizeChange={setItemsPerPage}
          onViewDetail={handleOpenDetail}
          onResolve={handleOpenResolve}
          canManage={canManage}
        />
      )}
    </div>
  );
}


import { useState, useEffect } from "react";
import { matchesSmartSearch } from "@/shared/utils/searchUtils";
import {
  X,
  Bell,
  Trash2,
  Filter,
  PlusCircle,
  Edit,
  Clock,
  RotateCcw,
  CheckCircle2,
  User,
  Search,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";

const MAX_TRAZABILIDAD_DEFAULT = 8;
const FILTERED_CHUNK_SIZE = 40;

export function TrazabilidadProveedoresModal({
  isOpen,
  onClose,
  eventos = [],
  onClearAll,
  onOpenPapelera,
  asPageView = false
}) {
  const [filterType, setFilterType] = useState("Todos");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [filteredLimit, setFilteredLimit] = useState(FILTERED_CHUNK_SIZE);

  useEffect(() => {
    if (isOpen) {
      setCurrentPage(1);
      setFilteredLimit(FILTERED_CHUNK_SIZE);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const creadosCount = eventos.filter((e) => e.tipo === "Creado").length;
  const editadosCount = eventos.filter((e) => e.tipo === "Editado").length;
  const eliminadosCount = eventos.filter((e) => e.tipo === "Eliminado" || e.tipo === "Inactivado").length;
  const restauradosCount = eventos.filter((e) => e.tipo === "Restaurado").length;

  const filteredEventos = eventos.filter((e) => {
    const hasSearch = Boolean(searchTerm && searchTerm.trim());

    let matchType = true;
    if (filterType === "Creados") matchType = e.tipo === "Creado";
    else if (filterType === "Editados") matchType = e.tipo === "Editado";
    else if (filterType === "Eliminados") matchType = e.tipo === "Eliminado" || e.tipo === "Inactivado";
    else if (filterType === "Restaurados") matchType = e.tipo === "Restaurado";

    if (!hasSearch && !matchType) return false;
    if (!hasSearch) return true;

    return matchesSmartSearch(
      [
        e.nombre,
        e.descripcion,
        e.tipo,
        e.motivo,
        e.usuarioNombre,
        e.fecha,
        e.id
      ],
      searchTerm
    );
  });

  const isFiltering = filterType !== "Todos" || Boolean(searchTerm && searchTerm.trim());
  const totalPages = Math.max(1, Math.ceil(filteredEventos.length / MAX_TRAZABILIDAD_DEFAULT));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * MAX_TRAZABILIDAD_DEFAULT;

  const visibleEventos = isFiltering
    ? filteredEventos.slice(0, filteredLimit)
    : filteredEventos.slice(startIdx, startIdx + MAX_TRAZABILIDAD_DEFAULT);
  const remainingFilteredCount = isFiltering
    ? Math.max(0, filteredEventos.length - visibleEventos.length)
    : 0;

  const handleSelectFilter = (next) => {
    setFilterType(next);
    setCurrentPage(1);
    setFilteredLimit(FILTERED_CHUNK_SIZE);
  };

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Proveedores"
      pageMaxWidthClass="max-w-5xl"
      pageCardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full flex flex-col overflow-hidden h-[calc(100dvh-9.25rem)] sm:h-[calc(100dvh-10.5rem)] lg:h-[calc(100dvh-11.5rem)] min-h-[430px]"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/40 backdrop-blur-sm"
      cardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-[28px] shadow-2xl w-full max-w-[750px] h-[88dvh] max-h-[88dvh] flex flex-col overflow-hidden"
    >
        {/* Header */}
        <div className="px-4 py-3 sm:p-6 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#fff5f5] dark:bg-rose-950/40 text-[#d2414c] border border-[#f5d6d6] dark:border-rose-900/40 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-bold text-[#1e293b] dark:text-gray-100 leading-tight truncate">
                Trazabilidad de Proveedores
              </h2>
              <p className="text-[11px] sm:text-xs text-gray-400">
                {eventos.length} {eventos.length === 1 ? "evento registrado" : "eventos registrados"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenPapelera}
              className="px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-gray-500" />
              <span>Papelera</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
              aria-label="Cerrar trazabilidad"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search + Single-line Horizontal Scroll Filter Pills on Mobile */}
        <div className="px-4 py-2.5 sm:px-6 sm:pt-3.5 sm:pb-3 border-b border-gray-100 dark:border-gray-800 space-y-2 shrink-0">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
                setFilteredLimit(FILTERED_CHUNK_SIZE);
              }}
              placeholder="Buscar por proveedor, acción o responsable..."
              className="w-full pl-9 pr-9 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 outline-none transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setCurrentPage(1);
                }}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto sm:flex-wrap no-scrollbar touch-scroll-x pb-0.5 text-xs">
            <div className="hidden sm:flex items-center gap-1.5 text-gray-400 mr-1 shrink-0 font-medium">
              <Filter className="w-3.5 h-3.5" />
              <span className="text-[11px] uppercase tracking-wider">Filtros:</span>
            </div>

            <button
              type="button"
              onClick={() => handleSelectFilter("Todos")}
              className={`px-2.5 sm:px-3 py-1 rounded-full font-medium transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                filterType === "Todos"
                  ? "bg-[#272a30] text-white"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200"
              }`}
            >
              Todos ({eventos.length})
            </button>

            <button
              type="button"
              onClick={() => handleSelectFilter("Creados")}
              className={`px-2.5 sm:px-3 py-1 rounded-full font-medium transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                filterType === "Creados"
                  ? "bg-[#272a30] text-white"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200"
              }`}
            >
              Creados ({creadosCount})
            </button>

            <button
              type="button"
              onClick={() => handleSelectFilter("Editados")}
              className={`px-2.5 sm:px-3 py-1 rounded-full font-medium transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                filterType === "Editados"
                  ? "bg-[#272a30] text-white"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200"
              }`}
            >
              Editados ({editadosCount})
            </button>

            <button
              type="button"
              onClick={() => handleSelectFilter("Eliminados")}
              className={`px-2.5 sm:px-3 py-1 rounded-full font-medium transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                filterType === "Eliminados"
                  ? "bg-[#272a30] text-white"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200"
              }`}
            >
              Eliminados ({eliminadosCount})
            </button>

            <button
              type="button"
              onClick={() => handleSelectFilter("Restaurados")}
              className={`px-2.5 sm:px-3 py-1 rounded-full font-medium transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                filterType === "Restaurados"
                  ? "bg-[#272a30] text-white"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200"
              }`}
            >
              Restaurados ({restauradosCount})
            </button>
          </div>
        </div>

        {/* Events Cards List / Empty State — scroll estrictamente interno del módulo */}
        <div className="p-3.5 sm:p-5 overflow-y-auto overflow-x-hidden flex-1 min-h-0 space-y-2.5 sm:space-y-3 custom-modal-scrollbar">
          {filteredEventos.length === 0 ? (
            <div className="py-12 text-center flex flex-col items-center justify-center">
              <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-slate-400 dark:text-gray-500 mb-3">
                <CheckCircle2 className="w-7 h-7 stroke-[1.8]" />
              </div>
              <h3 className="font-bold text-[#1e293b] dark:text-gray-100 text-base mb-1">
                Sin eventos registrados
              </h3>
              <p className="text-xs text-gray-400">
                Los cambios en proveedores aparecerán aquí
              </p>
            </div>
          ) : (
            <>
              {visibleEventos.map((ev) => {
                const isCreado = ev.tipo === "Creado";
                const isEditado = ev.tipo === "Editado";
                const isEliminado = ev.tipo === "Eliminado" || ev.tipo === "Inactivado";

                const badgeBg = isCreado
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                  : isEditado
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                  : isEliminado
                  ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                  : "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300";

                const iconCircle = isCreado ? (
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                    <PlusCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                ) : isEditado ? (
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/40 flex items-center justify-center shrink-0">
                    <Edit className="w-4 h-4" />
                  </div>
                ) : isEliminado ? (
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-red-100 text-red-600 dark:bg-red-900/40 flex items-center justify-center shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </div>
                ) : (
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-purple-100 text-purple-600 dark:bg-purple-900/40 flex items-center justify-center shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                );

                return (
                  <div
                    key={ev.id}
                    className="bg-white dark:bg-gray-800/60 rounded-2xl border border-gray-100 dark:border-gray-700/60 p-3 sm:p-4 flex items-start gap-2.5 sm:gap-3.5 shadow-2xs hover:shadow-xs transition-shadow"
                  >
                    {iconCircle}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 flex-wrap mb-1">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${badgeBg}`}>
                            • {ev.tipo}
                          </span>
                          <span className="font-bold text-gray-900 dark:text-gray-100 text-xs sm:text-sm break-words">
                            {ev.nombre}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-gray-400 shrink-0">
                          <Clock className="w-3 h-3" />
                          <span>{ev.fecha}</span>
                        </div>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed break-words">
                        {ev.descripcion}
                      </p>
                      <div className="flex items-center gap-1.5 mt-2 pt-1.5 border-t border-gray-100 dark:border-gray-700/40 text-[11px] text-gray-500 dark:text-gray-400">
                        <div className="w-4 h-4 rounded-full bg-slate-100 dark:bg-gray-700 flex items-center justify-center text-slate-500 dark:text-gray-300 shrink-0">
                          <User className="w-2.5 h-2.5" />
                        </div>
                        <span className="truncate">
                          Responsable: <strong className="font-semibold text-gray-800 dark:text-gray-200">{ev.usuarioNombre || "Sistema"}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {remainingFilteredCount > 0 && (
                <div className="pt-1 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setFilteredLimit((prev) => prev + FILTERED_CHUNK_SIZE)}
                    className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 transition-colors cursor-pointer"
                  >
                    Cargar más resultados ({remainingFilteredCount} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer con paginación de 8 eventos máximo por página cuando no hay filtro activo */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-gray-50/40 dark:bg-gray-900">
          <span className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400">
            {filteredEventos.length === 0
              ? "0 eventos"
              : isFiltering
              ? `Mostrando ${visibleEventos.length} de ${filteredEventos.length} resultados filtrados`
              : `Mostrando ${startIdx + 1}–${Math.min(startIdx + visibleEventos.length, filteredEventos.length)} de ${filteredEventos.length} eventos (máx. ${MAX_TRAZABILIDAD_DEFAULT})`}
          </span>

          <div className="flex items-center gap-2">
            {!isFiltering && totalPages > 1 && (
              <div className="flex items-center gap-1 mr-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 px-2 tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  aria-label="Página siguiente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-1.5 sm:px-6 sm:py-2 rounded-xl sm:rounded-2xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              {asPageView ? "Volver a Proveedores" : "Cerrar"}
            </button>
          </div>
        </div>
    </ModalOrPageView>
  );
}

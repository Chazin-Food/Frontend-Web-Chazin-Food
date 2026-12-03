import { useState, useEffect } from "react";
import {
  Edit,
  Trash2,
  UtensilsCrossed,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight
} from "lucide-react";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";

export function CategoriaProductosTable({
  categorias = [],
  onEdit,
  onDelete,
  canEdit = true,
  canDelete = true
}) {
  const hasActions = canEdit || canDelete;
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  useEffect(() => {
    setCurrentPage(1);
  }, [categorias]);

  const totalRecords = categorias.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const startIndex = (validCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalRecords);
  const paginatedCategorias = categorias.slice(startIndex, endIndex);

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (validCurrentPage <= 3) {
        for (let i = 1; i <= 4; i++) {
          pages.push(i);
        }
        pages.push("...");
        pages.push(totalPages);
      } else if (validCurrentPage >= totalPages - 2) {
        pages.push(1);
        pages.push("...");
        for (let i = totalPages - 3; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push("...");
        pages.push(validCurrentPage - 1);
        pages.push(validCurrentPage);
        pages.push(validCurrentPage + 1);
        pages.push("...");
        pages.push(totalPages);
      }
    }
    return pages;
  };

  return (
    <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden flex flex-col">
      {/* Mobile Cards (< md) */}
      <div className="md:hidden divide-y divide-gray-100 dark:divide-gray-800">
        {totalRecords === 0 ? (
          <div className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
            <UtensilsCrossed className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
            <p className="font-semibold text-sm text-gray-700 dark:text-gray-300">
              No se encontraron categorías de productos
            </p>
          </div>
        ) : (
          paginatedCategorias.map((c) => {
            const isCustomImg = Boolean(
              c.icon && typeof c.icon === "string" && (c.icon.startsWith("http") || c.icon.startsWith("/"))
            );
            const isActivo = c.estado === "Activo" || c.estado === 1 || c.estado === true;

            return (
              <div key={c.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0 overflow-hidden text-[#d2414c]">
                      {isCustomImg ? (
                        <img src={c.icon} alt={c.nombre} width="40" height="40" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                      ) : (
                        <FoodIcon name={c.icon || c.nombre || "burger"} category={c.nombre} size={20} stroke={1.75} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-gray-900 dark:text-gray-100 truncate">{c.nombre}</p>
                      <p className="text-[11px] text-gray-400">ID #{c.id}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                    isActivo
                      ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300"
                      : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300"
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${isActivo ? "bg-green-500" : "bg-red-500"}`} />
                    {typeof c.estado === "boolean" ? (c.estado ? "Activo" : "Inactivo") : c.estado === 1 ? "Activo" : c.estado || "Activo"}
                  </span>
                </div>

                {c.descripcion && (
                  <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">{c.descripcion}</p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
                  <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-bold">
                    {c.cantidad || c.productosCount || 0} platillos
                  </span>
                  {hasActions && (
                    <div className="flex items-center gap-2">
                      {canEdit && (
                        <button
                          onClick={() => onEdit(c)}
                          title="Editar categoría"
                          className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => onDelete(c.id, c.nombre)}
                          title="Eliminar categoría"
                          className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-[#fff5f5] dark:hover:bg-red-950/35 hover:text-[#bf3742] dark:hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (md+) — sin scroll horizontal */}
      <div className="hidden md:block w-full overflow-hidden">
        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-gray-50/50 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-800 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              <th className={`px-5 py-4 ${hasActions ? "w-[28%]" : "w-[32%]"}`}>Categoría</th>
              <th className={`px-5 py-4 ${hasActions ? "w-[32%]" : "w-[36%]"}`}>Descripción</th>
              <th className={`px-4 py-4 ${hasActions ? "w-[16%]" : "w-[18%]"}`}>Productos en Menú</th>
              <th className={`px-4 py-4 ${hasActions ? "w-[12%]" : "w-[14%]"}`}>Estado</th>
              {hasActions && <th className="px-5 py-4 w-[12%] text-right">Acciones</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
            {totalRecords === 0 ? (
              <tr>
                <td
                  colSpan={hasActions ? 5 : 4}
                  className="px-6 py-12 text-center text-gray-500 dark:text-gray-400"
                >
                  <UtensilsCrossed className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                  <p className="font-semibold text-gray-700 dark:text-gray-300">
                    No se encontraron categorías de productos
                  </p>
                </td>
              </tr>
            ) : (
              paginatedCategorias.map((c) => {
                const isCustomImg = Boolean(
                  c.icon && typeof c.icon === "string" && (c.icon.startsWith("http") || c.icon.startsWith("/"))
                );

                return (
                  <tr
                    key={c.id}
                    className="hover:bg-gray-50/50 dark:hover:bg-gray-800/50 transition-colors"
                  >
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0 overflow-hidden text-[#d2414c] shadow-2xs">
                          {isCustomImg ? (
                            <img src={c.icon} alt={c.nombre} className="w-full h-full object-cover" />
                          ) : (
                            <FoodIcon name={c.icon || c.nombre || "burger"} category={c.nombre} size={20} stroke={1.75} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-gray-900 dark:text-gray-100 block truncate" title={c.nombre}>
                            {c.nombre}
                          </span>
                          <span className="text-[11px] text-gray-400 font-normal">
                            ID #{c.id}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-gray-600 dark:text-gray-300">
                      <span className="line-clamp-2 break-words" title={c.descripcion || "Sin descripción"}>
                        {c.descripcion || "Sin descripción"}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-gray-900 dark:text-gray-100 font-bold">
                      <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs">
                        {c.cantidad || c.productosCount || 0} platillos
                      </span>
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          c.estado === "Activo" || c.estado === 1 || c.estado === true
                            ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800"
                            : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          c.estado === "Activo" || c.estado === 1 || c.estado === true ? "bg-green-500" : "bg-red-500"
                        }`} />
                        {typeof c.estado === "boolean"
                          ? c.estado
                            ? "Activo"
                            : "Inactivo"
                          : c.estado === 1
                          ? "Activo"
                          : c.estado || "Activo"}
                      </span>
                    </td>
                    {hasActions && (
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {canEdit && (
                            <button
                              onClick={() => onEdit(c)}
                              title="Editar categoría"
                              className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => onDelete(c.id, c.nombre)}
                              title="Eliminar categoría"
                              className="p-2 rounded-xl hover:bg-red-50 dark:hover:bg-red-900/20 text-red-600 dark:text-red-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="p-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-500 dark:text-gray-400 bg-gray-50/30 dark:bg-gray-800/20">
        <div className="flex items-center gap-2">
          <span>Mostrar:</span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="px-2.5 py-1.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium outline-none focus:ring-2 focus:ring-[#d2414c]/40 cursor-pointer text-xs"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
          <span>categorías por página</span>
        </div>

        <div className="font-medium text-gray-600 dark:text-gray-400">
          Mostrando{" "}
          <span className="font-bold text-gray-900 dark:text-gray-100">
            {totalRecords === 0 ? 0 : startIndex + 1}
          </span>{" "}
          a{" "}
          <span className="font-bold text-gray-900 dark:text-gray-100">
            {endIndex}
          </span>{" "}
          de{" "}
          <span className="font-bold text-gray-900 dark:text-gray-100">
            {totalRecords}
          </span>{" "}
          categorías
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={validCurrentPage === 1}
            title="Primera página"
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed text-gray-600 dark:text-gray-300"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>

          <button
            onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
            disabled={validCurrentPage === 1}
            title="Página anterior"
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed text-gray-600 dark:text-gray-300"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1 px-1">
            {getPageNumbers().map((page, index) =>
              page === "..." ? (
                <span
                  key={`ellipsis-${index}`}
                  className="px-2 py-1 text-gray-400 select-none text-xs"
                >
                  ...
                </span>
              ) : (
                <button
                  key={`page-${page}`}
                  onClick={() => setCurrentPage(page)}
                  className={`w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center transition cursor-pointer ${
                    validCurrentPage === page
                      ? "bg-[#d2414c] text-white shadow-2xs"
                      : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                  }`}
                >
                  {page}
                </button>
              )
            )}
          </div>

          <button
            onClick={() =>
              setCurrentPage((prev) => Math.min(prev + 1, totalPages))
            }
            disabled={validCurrentPage === totalPages || totalRecords === 0}
            title="Página siguiente"
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed text-gray-600 dark:text-gray-300"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={validCurrentPage === totalPages || totalRecords === 0}
            title="Última página"
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed text-gray-600 dark:text-gray-300"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default CategoriaProductosTable;

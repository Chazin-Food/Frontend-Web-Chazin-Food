import { useState, useMemo } from "react";
import { Plus, Search } from "lucide-react";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/shared/utils/privilegiosUtils";
import { useCategoriaProductos } from "../hooks/useCategoriaProductos";
import { CategoriaProductosTable } from "../componentes/categorias/CategoriaProductosTable";
import { CategoriaProductoModal } from "../componentes/categorias/CategoriaProductoModal";
import { ChazinLoader } from "@/shared/components/ui/ChazinLoader";

export function CategoriaProductos() {
  const { user } = useAuth();
  const canCreate = hasPrivilege(user, "Categoría Productos", "crear");
  const canEdit = hasPrivilege(user, "Categoría Productos", "editar");
  const canDelete = hasPrivilege(user, "Categoría Productos", "eliminar");

  const {
    categorias,
    filteredCategorias,
    loading,
    searchTerm,
    setSearchTerm,
    filterEstado,
    setFilterEstado,
    createCategoria,
    updateCategoria,
    deleteCategoria
  } = useCategoriaProductos();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategoria, setEditingCategoria] = useState(null);

  // Stats calculation
  const stats = useMemo(() => {
    const total = categorias.length;
    const activas = categorias.filter(
      (c) => c.estado === 1 || c.estado === true || c.estado === "Activo"
    ).length;
    const inactivas = total - activas;
    return { total, activas, inactivas };
  }, [categorias]);

  const handleOpenCreate = () => {
    if (!canCreate) return;
    setEditingCategoria(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (cat) => {
    if (!canEdit) return;
    setEditingCategoria(cat);
    setModalOpen(true);
  };

  const handleSave = async (form) => {
    if (editingCategoria && !canEdit) return;
    if (!editingCategoria && !canCreate) return;
    let ok = false;
    if (editingCategoria) {
      ok = await updateCategoria(editingCategoria.id, form);
    } else {
      ok = await createCategoria(form);
    }
    if (ok) {
      setModalOpen(false);
      setEditingCategoria(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          Categoría de Productos
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Gestiona las categorías de productos del menú
        </p>
      </div>

      {/* Separator */}
      <hr className="border-gray-200 dark:border-gray-700" />

      {/* Stat Cards - 3 columnas compactas desde móvil */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {/* Total Categorías */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl p-3.5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-sm text-center">
          <p className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">{stats.total}</p>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 sm:mt-2 font-medium">Total</p>
        </div>

        {/* Activas */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl p-3.5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-sm text-center">
          <p className="text-2xl sm:text-3xl font-bold text-emerald-500">{stats.activas}</p>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 sm:mt-2 font-medium">Activas</p>
        </div>

        {/* Inactivas */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl p-3.5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-sm text-center">
          <p className="text-2xl sm:text-3xl font-bold text-slate-600 dark:text-slate-400">{stats.inactivas}</p>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 sm:mt-2 font-medium">Inactivas</p>
        </div>
      </div>

      {/* Search + Action Card: Button next to search input */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-sm">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar categoría..."
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm focus:ring-2 focus:ring-[#d2414c] focus:border-transparent transition-colors"
            />
          </div>
          <select
            value={filterEstado}
            onChange={(e) => setFilterEstado(e.target.value)}
            aria-label="Filtrar categorías por estado"
            className="px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-[#d2414c] focus:border-transparent transition-colors shrink-0 cursor-pointer"
          >
            <option value="Todos">Todos los estados</option>
            <option value="Activo">Activas</option>
            <option value="Inactivo">Inactivas</option>
          </select>
          {canCreate && (
            <button
              onClick={handleOpenCreate}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[#d2414c] hover:bg-[#bf3742] text-white font-medium rounded-xl shadow-md transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>Nueva Categoría</span>
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <ChazinLoader text="CARGANDO CATEGORÍAS" size="md" />
      ) : (
        <CategoriaProductosTable
          categorias={filteredCategorias}
          onEdit={handleOpenEdit}
          onDelete={deleteCategoria}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}

      {/* Modal */}
      <CategoriaProductoModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        categoria={editingCategoria}
      />
    </div>
  );
}

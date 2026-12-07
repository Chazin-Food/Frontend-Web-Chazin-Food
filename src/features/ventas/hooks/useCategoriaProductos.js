import { useState, useEffect, useCallback, useMemo } from "react";
import { categoriaProductosService } from "../servicios/categoriaProductosService";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { matchesSmartSearch, formatStatusTokens, formatIdTokens } from "@/shared/utils/searchUtils";

export function useCategoriaProductos() {
  const notify = useNotifications();
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterEstado, setFilterEstado] = useState("Todos");

  const fetchCategorias = useCallback(async () => {
    try {
      setLoading(true);
      const data = await categoriaProductosService.getCategorias();
      setCategorias(data || []);
    } catch (err) {
      console.error(err);
      notify.error("Error", err.message || "Error al cargar categorías de productos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategorias();
  }, [fetchCategorias]);

  // Buscador multicriterio generalizado por todas las columnas + filtro de estado
  const filteredCategorias = useMemo(() => {
    return categorias.filter((c) => {
      const isActiva = c.estado === 1 || c.estado === true || c.estado === "Activo" || c.estado === "1";
      const matchEstado =
        filterEstado === "Todos" ||
        (filterEstado === "Activo" && isActiva) ||
        (filterEstado === "Inactivo" && !isActiva);
      if (!matchEstado) return false;
      if (!searchTerm || !searchTerm.trim()) return true;

      const count = Number(c.cantidad ?? c.totalProductos ?? c.cantidadProductos ?? c.productosCount ?? c.productos?.length ?? 0);
      const unidadesText = `${count} platillos ${count} platillo ${count} productos ${count} producto ${count} unidades ${count} unidad`;

      const productosNombres = Array.isArray(c.productos)
        ? c.productos.map((p) => (typeof p === "string" ? p : p.nombre || "")).join(" ")
        : "";

      const hasDesc = Boolean(c.descripcion && String(c.descripcion).trim());
      const descText = hasDesc ? `${c.descripcion} con_descripcion con descripcion` : "sin_descripcion sin descripcion";

      return matchesSmartSearch(
        [
          c.nombre,
          descText,
          formatStatusTokens(c.estado !== undefined ? c.estado : (c.activo === false ? "Inactivo" : "Activo")),
          count,
          String(count),
          unidadesText,
          ...formatIdTokens(c.id || c.idCategoriaProducto),
          productosNombres
        ],
        searchTerm
      );
    });
  }, [categorias, searchTerm, filterEstado]);

  const createCategoria = async (form) => {
    try {
      await categoriaProductosService.createCategoria(form);
      notify.success("Categoría creada", "Categoría de producto registrada exitosamente");
      await fetchCategorias();
      return true;
    } catch (err) {
      notify.error("Error", err.message || "No se pudo guardar la categoría");
      return false;
    }
  };

  const updateCategoria = async (id, form) => {
    try {
      await categoriaProductosService.updateCategoria(id, form);
      notify.success("Categoría actualizada", "Cambios guardados correctamente");
      await fetchCategorias();
      return true;
    } catch (err) {
      notify.error("Error", err.message || "No se pudo actualizar la categoría");
      return false;
    }
  };

  const deleteCategoria = async (id, nombre) => {
    const confirmed = await notify.confirmDelete(
      "¿Eliminar categoría?",
      `¿Estás seguro de que deseas eliminar "${nombre}"?`
    );
    if (!confirmed) return false;
    try {
      await categoriaProductosService.deleteCategoria(id);
      notify.success("Categoría eliminada", "Categoría eliminada del sistema");
      await fetchCategorias();
      return true;
    } catch (err) {
      notify.error("Error al eliminar", err.message || "No se pudo eliminar la categoría");
      return false;
    }
  };

  return {
    categorias,
    filteredCategorias,
    loading,
    searchTerm,
    setSearchTerm,
    filterEstado,
    setFilterEstado,
    refetch: fetchCategorias,
    createCategoria,
    updateCategoria,
    deleteCategoria
  };
}

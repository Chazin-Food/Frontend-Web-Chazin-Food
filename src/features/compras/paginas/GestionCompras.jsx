import { useState, useMemo, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { Plus, Search, FileText, CheckCircle2, XCircle, DollarSign, RotateCcw } from "lucide-react";
import { useGestionCompras } from "../hooks/useGestionCompras";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/features/configuracion/utils/privilegiosUtils";
import { ComprasTable } from "../componentes/gestion/ComprasTable";
import { NuevaCompraModal } from "../componentes/gestion/NuevaCompraModal";
import { DetalleCompraModal } from "../componentes/gestion/DetalleCompraModal";
import { CancelarCompraModal } from "../componentes/gestion/CancelarCompraModal";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { ChazinLoader } from "@/shared/components/ui/ChazinLoader";

export function GestionCompras() {
  const { user } = useAuth();
  const rawRol = typeof user?.rol === "object" ? user?.rol?.nombre : user?.rol;
  const userRol = String(rawRol || "").toLowerCase().trim();
  const isAdmin = userRol === "administrador" || userRol === "admin" || Number(user?.idRol) === 1;
  const canCreate = hasPrivilege(user, "Gestión de Compras", "crear");
  // Ficha SENA 3209616: la anulación de compras es exclusiva del Administrador
  const canCancel = isAdmin;

  const notify = useNotifications();
  const {
    compras,
    filteredCompras,
    pagination,
    summary,
    serverPaginated,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    loading,
    searchTerm,
    setSearchTerm,
    filterEstado,
    setFilterEstado,
    filterTipoCompra,
    setFilterTipoCompra,
    updateEstado,
    cancelarCompra,
    confirmarRecepcionDevolucion,
    confirmarReembolsoDevolucion,
    refetch
  } = useGestionCompras();

  const location = useLocation();
  const [selectedCompra, setSelectedCompra] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [initialInsumo, setInitialInsumo] = useState(null);
  const [procesandoId, setProcesandoId] = useState(null);
  const procesandoRef = useRef(new Set());
  const [cancelarCompraModal, setCancelarCompraModal] = useState(null);

  const activeSelectedCompra = selectedCompra
    ? (compras.find((c) => String(c.id || c.idCompra) === String(selectedCompra.id || selectedCompra.idCompra)) || selectedCompra)
    : null;

  useEffect(() => {
    if (location.state?.openNuevaCompra) {
      if (location.state.initialInsumo) {
        setInitialInsumo(location.state.initialInsumo);
      }
      setModalOpen(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const stats = useMemo(() => {
    if (summary) {
      return {
        total: summary.total || 0,
        completadas: summary.completadas || 0,
        anuladas: summary.anuladas || 0,
        enEspera: summary.enEspera || 0,
        montoTotal: summary.montoTotal || 0,
        montoReembolsado: summary.montoReembolsado || 0,
        montoReembolsoPendiente: summary.montoReembolsoPendiente || 0
      };
    }
    const total = compras.length;
    const completadas = compras.filter((c) => {
      const e = String(c.estado || "").toUpperCase();
      return e === "COMPLETADA" || e === "RECIBIDA";
    }).length;
    const anuladas = compras.filter((c) => {
      const e = String(c.estado || "").toUpperCase();
      return e === "ANULADA" || e === "CANCELADA";
    }).length;
    const enEspera = compras.filter((c) => String(c.estado || "").toUpperCase() === "EN_ESPERA").length;

    let montoTotal = 0;
    let montoReembolsado = 0;
    let montoReembolsoPendiente = 0;

    for (const c of compras) {
      const e = String(c.estado || "").toUpperCase();
      let dc = c.detallesCancelacion;
      if (typeof dc === "string") {
        try { dc = JSON.parse(dc); } catch (_) { dc = null; }
      }
      const dcObj = dc && !Array.isArray(dc) && typeof dc === "object" ? dc : null;
      const estDinero = String(dcObj?.estadoDinero || "").toUpperCase();
      const montoReemb = parseFloat(dcObj?.montoReembolsado || 0) || 0;

      const totalCompraVal = parseFloat(c.total) || 0;
      if (e === "CANCELADA" || e === "ANULADA") {
        if (dcObj) {
          if (estDinero === "NO_APLICA") {
            montoTotal += totalCompraVal;
          } else if (montoReemb > 0) {
            montoTotal += Math.max(0, totalCompraVal - montoReemb);
          }
        }
      } else if (e === "DEVUELTA_PARCIAL" || e === "EN_ESPERA") {
        if (dcObj && estDinero !== "NO_APLICA" && montoReemb > 0) {
          montoTotal += Math.max(0, totalCompraVal - montoReemb);
        } else {
          montoTotal += totalCompraVal;
        }
      } else {
        montoTotal += totalCompraVal;
      }
      if (e === "CANCELADA" || e === "ANULADA" || e === "DEVUELTA_PARCIAL" || e === "EN_ESPERA") {
        if (estDinero === "REEMBOLSADO" || estDinero === "ENTREGA_INMEDIATA" || (!estDinero && montoReemb > 0)) {
          montoReembolsado += montoReemb;
        } else if (estDinero === "EN_PROCESO" || estDinero === "PENDIENTE") {
          montoReembolsoPendiente += montoReemb;
        }
      }
    }

    return {
      total,
      completadas,
      anuladas,
      enEspera,
      montoTotal: Math.round(montoTotal * 100) / 100,
      montoReembolsado: Math.round(montoReembolsado * 100) / 100,
      montoReembolsoPendiente: Math.round(montoReembolsoPendiente * 100) / 100
    };
  }, [compras, summary]);

  const handleViewDetail = (c) => {
    setSelectedCompra(c);
  };

  const handleCompraCreated = async () => {
    await refetch();
    notify.success(
      "¡Compra confirmada!",
      "La compra se registró exitosamente y los insumos fueron sumados automáticamente al inventario."
    );
  };

  const handleCancelar = (idCompra) => {
    if (procesandoId === idCompra) return;
    const compraTarget = compras.find((c) => c.id === idCompra || c.idCompra === idCompra);
    setCancelarCompraModal(compraTarget || { id: idCompra });
    if (selectedCompra && selectedCompra.id === idCompra) {
      setSelectedCompra(null);
    }
  };

  const handleEditarCancelacion = (compraTarget) => {
    setCancelarCompraModal(compraTarget);
    setSelectedCompra(null);
  };

  const buildStockMovementSummary = (res) => {
    const entradas = res?.stockMovimientos?.entradas || [];
    const salidas = res?.stockMovimientos?.salidas || [];
    const parts = [];
    if (entradas.length > 0) {
      parts.push(`Entró a stock: ${entradas.map((e) => `${e.nombre} (+${e.cantidad} ${e.unidadMedida || "und"})`).join(", ")}`);
    }
    if (salidas.length > 0) {
      parts.push(`Salió de stock: ${salidas.map((s) => `${s.nombre} (-${s.cantidad} ${s.unidadMedida || "und"})`).join(", ")}`);
    }
    return parts.join(" · ");
  };

  const handleConfirmarCancelacion = async (idCompra, cancelData) => {
    if (procesandoRef.current.has(idCompra)) return false;
    procesandoRef.current.add(idCompra);
    setProcesandoId(idCompra);
    try {
      const res = await cancelarCompra(idCompra, cancelData);
      if (res) {
        const estadoRes = String(res.estado || "").toUpperCase();
        const movText = buildStockMovementSummary(res);
        if (estadoRes === "EN_ESPERA") {
          notify.info(
            "Compra en espera de confirmación",
            "La solicitud quedó registrada en espera. El stock se actualizará cuando confirmes que los productos se recibieron."
          );
        } else if (movText) {
          notify.success("Devolución y Stock Actualizados", movText);
        } else {
          notify.success(
            "Compra Anulada y Gestionada",
            `Anulación registrada con motivo: "${cancelData?.motivo || "sin motivo"}". El inventario fue actualizado.`
          );
        }
        setCancelarCompraModal(null);
        return true;
      }
      return false;
    } finally {
      procesandoRef.current.delete(idCompra);
      setProcesandoId(null);
    }
  };

  const handleConfirmarRecepcion = async (idCompra) => {
    if (procesandoRef.current.has(idCompra)) return false;
    const confirmed = await notify.confirmAction(
      "¿Confirmar productos recibidos?",
      "Al confirmar que los productos ya fueron recibidos, se aplicarán los ajustes de stock y se reabastecerán los insumos de cambio.",
      "Sí, confirmar recepción"
    );
    if (!confirmed) return false;
    procesandoRef.current.add(idCompra);
    setProcesandoId(idCompra);
    try {
      const res = await confirmarRecepcionDevolucion(idCompra);
      if (res) {
        const movText = buildStockMovementSummary(res);
        notify.success(
          "Recepción Confirmada y Stock Actualizado",
          movText || "Los productos se marcaron como recibidos y el inventario fue actualizado."
        );
        if (selectedCompra && String(selectedCompra.id || selectedCompra.idCompra) === String(idCompra)) {
          setSelectedCompra(res);
        }
        return true;
      }
      return false;
    } finally {
      procesandoRef.current.delete(idCompra);
      setProcesandoId(null);
    }
  };

  const handleConfirmarReembolso = async (idCompra) => {
    if (procesandoRef.current.has(idCompra)) return false;
    const confirmed = await notify.confirmAction(
      "¿Marcar dinero como ya recibido?",
      "Esto cerrará el ciclo financiero de la devolución y sumará el monto al KPI de dinero reembolsado.",
      "Sí, dinero recibido"
    );
    if (!confirmed) return false;
    procesandoRef.current.add(idCompra);
    setProcesandoId(idCompra);
    try {
      const res = await confirmarReembolsoDevolucion(idCompra);
      if (res) {
        const monto = Number(res?.detallesCancelacion?.montoReembolsado || 0);
        notify.success(
          "Ciclo de Reembolso Completado",
          `El dinero ($${monto.toLocaleString("es-CO")}) fue marcado como recibido y reingresado.`
        );
        if (selectedCompra && String(selectedCompra.id || selectedCompra.idCompra) === String(idCompra)) {
          setSelectedCompra(res);
        }
        return true;
      }
      return false;
    } finally {
      procesandoRef.current.delete(idCompra);
      setProcesandoId(null);
    }
  };

  const statCards = [
    {
      id: "total",
      title: "Total de Compras",
      value: stats.total,
      subtext: stats.enEspera > 0 ? `${stats.enEspera} en espera` : "registradas",
      subtextColor: stats.enEspera > 0 ? "text-amber-600 dark:text-amber-400 font-semibold" : "text-slate-400 dark:text-gray-500",
      icon: FileText,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "completadas",
      title: "Compras Confirmadas",
      value: stats.completadas,
      subtext: "stock reabastecido",
      subtextColor: "text-emerald-600 dark:text-emerald-400",
      icon: CheckCircle2,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "anuladas",
      title: "Compras Anuladas",
      value: stats.anuladas,
      subtext: "canceladas",
      subtextColor: "text-[#bf3742] dark:text-rose-300",
      icon: XCircle,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "monto",
      title: "Total Invertido",
      value: `$${stats.montoTotal.toLocaleString("es-CO", { minimumFractionDigits: 0 })}`,
      subtext: "inversión neta",
      subtextColor: "text-slate-500 dark:text-slate-400",
      icon: DollarSign,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "reembolsado",
      title: "Dinero Reembolsado",
      value: `$${(stats.montoReembolsado || 0).toLocaleString("es-CO", { minimumFractionDigits: 0 })}`,
      subtext: stats.montoReembolsoPendiente > 0
        ? `pendiente: $${stats.montoReembolsoPendiente.toLocaleString("es-CO")}`
        : "reingresa a caja",
      subtextColor: "text-emerald-600 dark:text-emerald-400 font-semibold",
      icon: RotateCcw,
      bgColor: "bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60",
      iconColor: "text-emerald-600 dark:text-emerald-400"
    }
  ];

  // Vistas completas (2.8) para Nueva Compra y Detalle de Compra
  if (modalOpen) {
    return (
      <NuevaCompraModal
        asPageView
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setInitialInsumo(null);
        }}
        onCreated={handleCompraCreated}
        initialInsumo={initialInsumo}
      />
    );
  }

  if (activeSelectedCompra) {
    return (
      <>
        <DetalleCompraModal
          asPageView
          isOpen={!!activeSelectedCompra}
          onClose={() => setSelectedCompra(null)}
          compra={activeSelectedCompra}
          onCancelar={canCancel ? handleCancelar : null}
          onEditarCancelacion={null}
          onConfirmarRecepcion={canCancel ? handleConfirmarRecepcion : null}
          onConfirmarReembolso={canCancel ? handleConfirmarReembolso : null}
          procesando={procesandoId === (activeSelectedCompra.id || activeSelectedCompra.idCompra)}
        />
        <CancelarCompraModal
          isOpen={!!cancelarCompraModal}
          onClose={() => setCancelarCompraModal(null)}
          compra={cancelarCompraModal}
          onConfirm={handleConfirmarCancelacion}
        />
      </>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full max-w-full space-y-6">
      {/* Top Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          Gestión de Compras
        </h1>
        <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
          Administra compras a proveedores de insumos de cocina y productos de reventa, recepciones y trazabilidad de lotes
        </p>
      </div>

      {/* 5 Stat Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-4">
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
                  <span className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">
                    {card.value}
                  </span>
                  <span className={`text-[10.5px] sm:text-xs font-medium ${card.subtextColor} shrink-0`}>
                    {card.subtext}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter and Action Bar Box - En una sola línea */}
      <div className="bg-white dark:bg-gray-900 rounded-3xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800 shadow-xs flex flex-col lg:flex-row items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar compra por ID, factura, proveedor, insumo, monto, lote o fecha..."
            className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 focus:border-transparent transition-colors placeholder:text-gray-400 outline-none"
          />
        </div>

        {/* Filter Dropdowns & Primary Action Button */}
        <div className="flex items-center gap-2.5 w-full lg:w-auto flex-wrap sm:flex-nowrap">
          <select
            value={filterTipoCompra}
            onChange={(e) => setFilterTipoCompra(e.target.value)}
            aria-label="Filtrar compras por tipo de ítem"
            className="px-3.5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-red-500/50 cursor-pointer w-full sm:w-auto outline-none font-medium"
          >
            <option value="Todos">Todos los tipos</option>
            <option value="INSUMOS">Insumos de cocina</option>
            <option value="REVENTA">Productos de reventa</option>
            <option value="MIXTA">Compras mixtas</option>
          </select>

          <select
            value={filterEstado}
            onChange={(e) => setFilterEstado(e.target.value)}
            aria-label="Filtrar compras por estado"
            className="px-3.5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-red-500/50 cursor-pointer w-full sm:w-auto outline-none font-medium"
          >
            <option value="Todos">Todos los estados</option>
            <option value="RECIBIDA">Confirmadas</option>
            <option value="EN_ESPERA">En espera confirmación</option>
            <option value="DEVUELTA_PARCIAL">Devolución Parcial</option>
            <option value="CANCELADA">Canceladas</option>
          </select>

          {canCreate && (
            <button
              onClick={() => setModalOpen(true)}
              className="px-5 py-2.5 bg-red-500 hover:bg-red-600 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-xs transition-colors flex items-center justify-center gap-2 w-full sm:w-auto shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Nueva Compra</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Filter Badges */}
      {(filterEstado !== "Todos" || filterTipoCompra !== "Todos" || (searchTerm && searchTerm.trim() !== "")) && (
        <div className="flex items-center gap-2 flex-wrap text-xs px-2 py-1">
          <span className="text-gray-500 dark:text-gray-400 font-semibold text-[11px] uppercase tracking-wider">
            Filtros activos:
          </span>
          {filterTipoCompra !== "Todos" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/60 font-medium">
              <span>
                Tipo: {filterTipoCompra === "REVENTA" ? "Productos de reventa" : filterTipoCompra === "MIXTA" ? "Compras mixtas" : "Insumos de cocina"}
              </span>
              <button
                type="button"
                onClick={() => setFilterTipoCompra("Todos")}
                className="hover:text-indigo-900 cursor-pointer font-bold ml-0.5"
              >×</button>
            </span>
          )}
          {filterEstado !== "Todos" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-[#d2414c] border border-red-200 dark:border-red-900/60 font-medium">
              <span>Estado: {filterEstado === "RECIBIDA" ? "Confirmadas" : filterEstado === "EN_ESPERA" ? "En espera" : filterEstado}</span>
              <button
                type="button"
                onClick={() => setFilterEstado("Todos")}
                className="hover:text-red-700 cursor-pointer font-bold ml-0.5"
              >×</button>
            </span>
          )}
          {searchTerm.trim() !== "" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 font-medium">
              <span>Búsqueda: &quot;{searchTerm}&quot;</span>
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="hover:text-gray-900 cursor-pointer font-bold ml-0.5"
              >×</button>
            </span>
          )}
          <button
            type="button"
            onClick={() => { setFilterEstado("Todos"); setFilterTipoCompra("Todos"); setSearchTerm(""); }}
            className="text-xs text-gray-500 hover:text-red-500 underline ml-2 cursor-pointer font-medium"
          >
            Limpiar todos
          </button>
        </div>
      )}

      {/* Main Content Table */}
      {loading ? (
        <ChazinLoader text="CARGANDO HISTORIAL DE COMPRAS" size="md" />
      ) : (
        <ComprasTable
          compras={filteredCompras}
          onViewDetail={handleViewDetail}
          onCancelar={canCancel ? handleCancelar : null}
          onConfirmarRecepcion={canCancel ? handleConfirmarRecepcion : null}
          onConfirmarReembolso={canCancel ? handleConfirmarReembolso : null}
          procesandoId={procesandoId}
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={serverPaginated ? pagination.total : filteredCompras.length}
          serverPaginated={serverPaginated}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      )}

      {/* Confirmación ligera de anulación */}
      <CancelarCompraModal
        isOpen={!!cancelarCompraModal}
        onClose={() => setCancelarCompraModal(null)}
        compra={cancelarCompraModal}
        onConfirm={handleConfirmarCancelacion}
      />
    </div>
  );
}


export default GestionCompras;

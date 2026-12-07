import { useState, useRef, useEffect, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Bell, Download, FileSpreadsheet, FileText, AlertTriangle, ShoppingCart, Filter, Layers, Sparkles } from "lucide-react";
import { useInsumos } from "../hooks/useInsumos";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege } from "@/features/configuracion/utils/privilegiosUtils";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { InsumosStatsCards } from "../componentes/insumos/InsumosStatsCards";
import { InsumosTable } from "../componentes/insumos/InsumosTable";
import { ChazinLoader } from "@/shared/components/ui/ChazinLoader";
import { getColombiaDateISO } from "@/shared/utils/dateUtils";
import { escapeHtml } from "@/shared/utils/htmlSanitizer";
import { exportTableToExcel } from "@/shared/utils/excelExport";
import {
  BRAND_REPORT_CSS,
  buildBrandReportHeaderHtml,
  buildBrandReportFooterHtml
} from "@/shared/utils/reportBranding";

const InsumoModal = lazy(() => import("../componentes/insumos/InsumoModal").then((m) => ({ default: m.InsumoModal })));
const TrazabilidadModal = lazy(() => import("../componentes/insumos/TrazabilidadModal").then((m) => ({ default: m.TrazabilidadModal })));
const PapeleraReciclajeView = lazy(() => import("../componentes/insumos/PapeleraReciclajeView").then((m) => ({ default: m.PapeleraReciclajeView })));
const VerInsumoModal = lazy(() => import("../componentes/insumos/VerInsumoModal").then((m) => ({ default: m.VerInsumoModal })));
const AdicionesModal = lazy(() => import("../componentes/insumos/AdicionesModal").then((m) => ({ default: m.AdicionesModal })));

export function Insumos() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const notify = useNotifications();




  const canCreate = hasPrivilege(user, "Insumos", "crear");
  const canEdit = hasPrivilege(user, "Insumos", "editar");
  const canDelete = hasPrivilege(user, "Insumos", "eliminar");
  const canDeleteLote = canDelete || hasPrivilege(user, "Gestión de Compras", "eliminar");

  const {
    insumos,
    filteredInsumos,
    categorias,
    proveedores,
    loading,
    viewMode,
    setViewMode,
    searchTerm,
    setSearchTerm,
    filterCategoria,
    setFilterCategoria,
    filterEstado,
    setFilterEstado,
    filterTipo,
    setFilterTipo,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    insumosVencidos = [],
    eventos,
    unreadCount,
    papeleraInsumos,
    papeleraPreparados,
    createInsumo,
    updateInsumo,
    deleteInsumo,
    deletePreparado,
    restoreInsumo,
    deleteDefinitivoInsumo,
    deleteLoteVencido,
    deleteLotesVencidos,
    discardLotesSinFecha,
    clearEventos,
    resetUnreadCount,
    toggleEstadoInsumo,
    refetch
  } = useInsumos();

  const alertShownRef = useRef(false);
  useEffect(() => {
    if (insumosVencidos && insumosVencidos.length > 0 && !alertShownRef.current) {
      alertShownRef.current = true;
      notify.warning(
        "Alerta de Vencimiento de Lote",
        `${insumosVencidos.length === 1 ? `"${insumosVencidos[0].nombre}"` : `${insumosVencidos.length} insumos`} tienen lote(s) vencido(s) y se han inactivado. Dirígete a Compras para registrar la compra.`
      );
    }
  }, [insumosVencidos, notify]);

  const [trazabilidadOpen, setTrazabilidadOpen] = useState(false);
  const [adicionesModalOpen, setAdicionesModalOpen] = useState(false);
  const [modalInsumoOpen, setModalInsumoOpen] = useState(false);
  const [editingInsumo, setEditingInsumo] = useState(null);
  const [viewingInsumo, setViewingInsumo] = useState(null);
  const [viewingInsumoInitialTab, setViewingInsumoInitialTab] = useState("general");
  const activeViewingInsumo = viewingInsumo
    ? insumos.find((item) => (item.idInsumo || item.id) === (viewingInsumo.idInsumo || viewingInsumo.id)) || viewingInsumo
    : null;
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const exportarExcel = async () => {
    const rows = filteredInsumos;
    if (rows.length === 0) return;

    const headers = [
      "ID",
      "Nombre del Insumo",
      "Tipo",
      "Categoría",
      "Control Stock",
      "Stock Actual",
      "Unidad",
      "Stock Mín.",
      "Stock Máx.",
      "Alerta Stock",
      "Costo Unit. (COP)",
      "Valor en Stock (COP)",
      "Es Adición",
      "Precio Adición (COP)",
      "Estado"
    ];

    let activosCount = 0;
    let criticosCount = 0;
    let adicionesCount = 0;
    let valorInventarioTotal = 0;

    const data = rows.map((i, index) => {
      const sinControl = i.controlarStock === false;
      const stockNum = Number(i.stock ?? 0);
      const minNum = Number(i.stockMinimo ?? 0);
      const maxNum = Number(i.stockMaximo ?? 100);
      const costoUnit = Number(i.precioUnitario || i.costo || 0);
      const valorStock = sinControl ? 0 : Math.round(stockNum * costoUnit);
      const esAdicion = i.esAdicion === 1 || i.esAdicion === true;
      const estadoStr = i.estado || "Activo";

      if (estadoStr.toLowerCase() === "activo") activosCount++;
      if (esAdicion) adicionesCount++;
      valorInventarioTotal += valorStock;

      let alerta = "Óptimo";
      let stockCell = stockNum;
      if (sinControl) {
        alerta = "Sin control";
        stockCell = { value: "N/A", align: "center", textColor: "#64748B" };
      } else if (stockNum <= 0) {
        alerta = "Agotado";
        criticosCount++;
        stockCell = { value: stockNum, backgroundColor: "#FEE2E2", textColor: "#991B1B", fontWeight: "bold", align: "right" };
      } else if (stockNum <= minNum) {
        alerta = "Bajo";
        criticosCount++;
        stockCell = { value: stockNum, backgroundColor: "#FEF3C7", textColor: "#92400E", fontWeight: "bold", align: "right" };
      }

      return [
        i.id || i.idInsumo || index + 1,
        i.nombre || "",
        i.tipo === "Preparado" ? "Preparado" : "Insumo Base",
        i.categoriaNombre || (typeof i.categoria === "string" ? i.categoria : i.categoria?.nombre) || "Sin categoría",
        sinControl ? "Sin control" : "Controlado",
        stockCell,
        i.unidadMedida || "und",
        sinControl ? { value: "N/A", align: "center", textColor: "#64748B" } : minNum,
        sinControl ? { value: "N/A", align: "center", textColor: "#64748B" } : maxNum,
        alerta,
        costoUnit,
        valorStock,
        esAdicion ? "Sí" : "No",
        Number(i.precioAdicion || 0),
        estadoStr
      ];
    });

    const filtros = [];
    if (filterTipo && filterTipo !== "Todos") filtros.push(`Tipo: ${filterTipo}`);
    if (filterCategoria && filterCategoria !== "Todas" && filterCategoria !== "Todos") filtros.push(`Categoría: ${filterCategoria}`);
    if (filterEstado && filterEstado !== "Todos") filtros.push(`Estado: ${filterEstado}`);
    if (searchTerm?.trim()) filtros.push(`Búsqueda: "${searchTerm.trim()}"`);

    await exportTableToExcel({
      sheetName: "Inventario Insumos",
      fileName: `Inventario_Insumos_ChazinFood_${getColombiaDateISO()}.xlsx`,
      title: "Reporte de Inventario de Insumos y Adiciones",
      subtitle: `${rows.length} insumo(s) registrados · Valorización en COP`,
      filtersText: filtros.length > 0 ? filtros.join(" | ") : "Catálogo completo sin filtros adicionales",
      sectionTitle: "Control de existencias, alertas de reposición y valorización",
      kpis: [
        { label: "Total Insumos", value: rows.length, format: "integer", tone: "slate" },
        { label: "Activos", value: activosCount, format: "integer", tone: "emerald" },
        { label: "Bajo Stock / Agotados", value: criticosCount, format: "integer", tone: criticosCount > 0 ? "rose" : "emerald" },
        { label: "Adiciones / Toppings", value: adicionesCount, format: "integer", tone: "purple" },
        { label: "Valor Inv. Estimado", value: valorInventarioTotal, format: "currency", tone: "blue" }
      ],
      headers,
      rows: data,
      columnTypes: [
        "textId",
        "text",
        "status",
        "text",
        "status",
        "decimal",
        "textId",
        "decimal",
        "decimal",
        "status",
        "currency",
        "currency",
        "status",
        "currency",
        "status"
      ],
      colWidths: [10, 28, 15, 20, 15, 13, 10, 12, 12, 14, 17, 20, 12, 18, 12],
      totals: {
        0: "TOTAL",
        1: "count",
        11: "sum"
      }
    });
    setExportMenuOpen(false);
  };

  const exportarPDF = () => {
    const rows = filteredInsumos;
    if (rows.length === 0) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    let activosCount = 0;
    let criticosCount = 0;
    let adicionesCount = 0;
    let valorInventarioTotal = 0;

    const tableRows = rows
      .map((i, idx) => {
        const sinControl = i.controlarStock === false;
        const stockNum = Number(i.stock ?? 0);
        const minNum = Number(i.stockMinimo ?? 0);
        const costoUnit = Number(i.precioUnitario || i.costo || 0);
        const valorStock = sinControl ? 0 : Math.round(stockNum * costoUnit);
        const estadoStr = i.estado || "Activo";
        const isActivo = estadoStr.toLowerCase() === "activo";

        if (isActivo) activosCount++;
        if (i.esAdicion === 1 || i.esAdicion === true) adicionesCount++;
        valorInventarioTotal += valorStock;

        let alertaLabel = "Óptimo";
        let alertaBadgeClass = "badge";
        if (sinControl) {
          alertaLabel = "Sin control";
          alertaBadgeClass = "badge badge-slate";
        } else if (stockNum <= 0) {
          criticosCount++;
          alertaLabel = "Agotado";
          alertaBadgeClass = "badge badge-rose";
        } else if (stockNum <= minNum) {
          criticosCount++;
          alertaLabel = "Bajo stock";
          alertaBadgeClass = "badge badge-amber";
        }

        const unidad = i.unidadMedida || "und";
        return `
      <tr>
        <td>${escapeHtml(i.id || i.idInsumo || idx + 1)}</td>
        <td><strong>${escapeHtml(i.nombre || "")}</strong></td>
        <td>${i.tipo === "Preparado" ? "Preparado" : "Insumo Base"}</td>
        <td>${escapeHtml(i.categoriaNombre || (typeof i.categoria === "string" ? i.categoria : i.categoria?.nombre) || "Sin categoría")}</td>
        <td class="num">${sinControl ? "N/A" : `${escapeHtml(stockNum)} ${escapeHtml(unidad)}`}</td>
        <td class="num">${sinControl ? "N/A" : `${escapeHtml(minNum)} ${escapeHtml(unidad)}`}</td>
        <td class="center"><span class="${alertaBadgeClass}">${escapeHtml(alertaLabel)}</span></td>
        <td class="num">$${escapeHtml(costoUnit.toLocaleString("es-CO"))}</td>
        <td class="num pos">$${escapeHtml(valorStock.toLocaleString("es-CO"))}</td>
        <td class="center"><span class="badge ${isActivo ? "" : "badge-slate"}">${escapeHtml(estadoStr)}</span></td>
      </tr>`;
      })
      .join("");

    const filtros = [];
    if (filterTipo && filterTipo !== "Todos") filtros.push(`Tipo: ${filterTipo}`);
    if (filterCategoria && filterCategoria !== "Todas" && filterCategoria !== "Todos") filtros.push(`Categoría: ${filterCategoria}`);
    if (filterEstado && filterEstado !== "Todos") filtros.push(`Estado: ${filterEstado}`);
    if (searchTerm?.trim()) filtros.push(`Búsqueda: "${searchTerm.trim()}"`);

    const headerHtml = buildBrandReportHeaderHtml({
      title: "Reporte de Inventario de Insumos y Adiciones",
      subtitle: `${rows.length} insumo(s) · Valorización en COP`,
      metaItems: [
        { label: "Total insumos", value: `${rows.length}` },
        { label: "Valor inventario", value: `$${valorInventarioTotal.toLocaleString("es-CO")} COP` }
      ],
      filtersSummary: filtros.length > 0 ? filtros.join(" · ") : "Catálogo completo sin filtros adicionales"
    });

    const kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Insumos</div>
          <div class="kpi-value">${escapeHtml(rows.length)}</div>
          <div class="kpi-sub">${escapeHtml(adicionesCount)} configurados como adición</div>
        </div>
        <div class="kpi-card net">
          <div class="kpi-label">Insumos Activos</div>
          <div class="kpi-value">${escapeHtml(activosCount)}</div>
          <div class="kpi-sub">${escapeHtml(rows.length - activosCount)} inactivo(s)</div>
        </div>
        <div class="kpi-card ${criticosCount > 0 ? "refund" : "net"}">
          <div class="kpi-label">Bajo Stock / Agotados</div>
          <div class="kpi-value">${escapeHtml(criticosCount)}</div>
          <div class="kpi-sub">${criticosCount > 0 ? "Requieren reposición" : "Stock saludable"}</div>
        </div>
        <div class="kpi-card info">
          <div class="kpi-label">Valor Inv. Estimado</div>
          <div class="kpi-value">$${escapeHtml(valorInventarioTotal.toLocaleString("es-CO"))}</div>
          <div class="kpi-sub">Valorización total en COP</div>
        </div>
      </div>
    `;

    printWindow.opener = null;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>Reporte de Insumos - Chazin Food</title>
          <style>${BRAND_REPORT_CSS}</style>
        </head>
        <body>
          ${headerHtml}
          ${kpiHtml}
          <h2 class="section-title">Control de Existencias, Alertas de Reposición y Valorización</h2>
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Nombre</th>
                <th>Tipo</th>
                <th>Categoría</th>
                <th class="num">Stock</th>
                <th class="num">Stock Mín.</th>
                <th class="center">Alerta</th>
                <th class="num">Costo Unit.</th>
                <th class="num">Valor Stock</th>
                <th class="center">Estado</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
              <tr class="total-row">
                <td colspan="8">VALORIZACIÓN TOTAL DEL INVENTARIO (${escapeHtml(rows.length)} insumos)</td>
                <td class="num pos">$${escapeHtml(valorInventarioTotal.toLocaleString("es-CO"))}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
          ${buildBrandReportFooterHtml("Módulo de Compras e Inventario")}
          <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
        </body>
      </html>
    `);
    printWindow.document.close();
    setExportMenuOpen(false);
  };


  // Filter unified kitchen insumos (base + prepared) respecting filterTipo even while searching
  const itemsToShow = filteredInsumos.filter((item) => {
    if (filterTipo === "Base") return item.tipo !== "Preparado";
    if (filterTipo === "Preparado") return item.tipo === "Preparado";
    return true;
  });

  const handleOpenTrazabilidad = () => {
    resetUnreadCount();
    setTrazabilidadOpen(true);
  };

  const handleOpenCreate = () => {
    setEditingInsumo(null);
    setModalInsumoOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingInsumo(item);
    setModalInsumoOpen(true);
  };

  const handleDeleteItem = async (id, nombre, tipo, bloqueoInfo) => {
    // Buscar si el insumo tiene stock o compras
    const insumoTarget = insumos.find((ins) => (ins.id || ins.idInsumo) === id);
    const stockVal = insumoTarget ? Number(insumoTarget.stock || 0) : 0;
    const tieneCompras = insumoTarget ? Boolean(insumoTarget.tieneCompras || (insumoTarget.totalCompras && insumoTarget.totalCompras > 0)) : false;

    if (bloqueoInfo?.noSePuedeEliminar || stockVal > 0 || tieneCompras) {
      const msg = stockVal > 0
        ? `No se puede eliminar el insumo "${nombre}" porque cuenta con un stock activo de ${stockVal} ${insumoTarget?.unidadMedida || 'und'}. Para eliminarlo, su stock debe ser 0.`
        : `No se puede eliminar el insumo "${nombre}" porque ya fue asociado a compras registradas en el historial.`;
      notify.warning("Acción no permitida", msg);
      return;
    }

    if (tipo === "Preparado") {
      await deletePreparado(id, nombre);
    } else {
      await deleteInsumo(id, nombre);
    }
  };

  const handleSaveInsumo = async (form) => {
    let ok = false;
    if (editingInsumo) {
      ok = await updateInsumo(editingInsumo.id || editingInsumo.idInsumo, form);
    } else {
      ok = await createInsumo(form);
    }
    if (ok) {
      setModalInsumoOpen(false);
      setEditingInsumo(null);
    }
  };

  // Vistas completas (2.8) para evitar saturación en modales de insumos, ficha técnica, trazabilidad y adiciones
  if (modalInsumoOpen) {
    return (
      <Suspense fallback={<ChazinLoader text="CARGANDO FORMULARIO" size="md" />}>
        <InsumoModal
          asPageView
          isOpen={modalInsumoOpen}
          onClose={() => {
            setModalInsumoOpen(false);
            setEditingInsumo(null);
          }}
          onSave={handleSaveInsumo}
          onFichaSaved={refetch}
          insumo={editingInsumo}
          categorias={categorias}
          proveedores={proveedores}
          insumosDisponibles={insumos.filter((i) => i.tipo !== "Preparado")}
        />
      </Suspense>
    );
  }

  if (activeViewingInsumo) {
    return (
      <Suspense fallback={<ChazinLoader text="CARGANDO DETALLE" size="md" />}>
        <VerInsumoModal
          asPageView
          isOpen={!!activeViewingInsumo}
          onClose={() => {
            setViewingInsumo(null);
            setViewingInsumoInitialTab("general");
          }}
          insumo={activeViewingInsumo}
          initialTab={viewingInsumoInitialTab}
          onDeleteLoteVencido={canDeleteLote ? deleteLoteVencido : undefined}
          onDeleteLotesVencidos={canDeleteLote ? deleteLotesVencidos : undefined}
          onDiscardLoteSinFecha={canDeleteLote ? discardLotesSinFecha : undefined}
          onEdit={
            canEdit
              ? (ins) => {
                setViewingInsumo(null);
                handleOpenEdit(ins);
              }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (trazabilidadOpen) {
    return (
      <Suspense fallback={<ChazinLoader text="CARGANDO TRAZABILIDAD" size="md" />}>
        <TrazabilidadModal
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
      </Suspense>
    );
  }

  if (adicionesModalOpen) {
    return (
      <Suspense fallback={<ChazinLoader text="CARGANDO ADICIONES" size="md" />}>
        <AdicionesModal
          asPageView
          isOpen={adicionesModalOpen}
          onClose={() => setAdicionesModalOpen(false)}
          insumos={insumos}
          onSaved={refetch}
        />
      </Suspense>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full max-w-full space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Gestión de Insumos de Cocina
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Materia prima, ingredientes preparados y adiciones de cocina · Sin productos de reventa
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate("/ventas/productos?tipo=REVENTA")}
          className="self-start md:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 transition-colors cursor-pointer"
          title="Las bebidas embotelladas y productos listos para venta directa se gestionan dentro de Producción"
        >
          <span>¿Buscas gaseosas o reventa? Ver en Producción →</span>
        </button>
      </div>

      {/* 4 Stat Cards Grid */}
      <InsumosStatsCards insumos={insumos} />

      {/* Alerta de Lotes Vencidos / Insumos Inactivados (#5) */}
      {insumosVencidos && insumosVencidos.length > 0 && (
        <div className="bg-white dark:bg-gray-900 border border-gray-200/85 dark:border-gray-800 border-l-4 border-l-[#e5636b] rounded-2xl px-4 py-3.5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3.5 shadow-[0_1px_2px_rgba(28,25,26,0.03)] animate-in fade-in duration-300">
          <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#fff7f7] dark:bg-rose-950/40 border border-[#fbdce0] dark:border-rose-900/50 text-[#d2414c] dark:text-rose-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                  Vencimiento de lote detectado
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-800/50">
                  {insumosVencidos.length} {insumosVencidos.length === 1 ? "insumo inactivado" : "insumos inactivados"}
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                {insumosVencidos.length === 1 ? (
                  <>
                    El insumo <strong className="font-semibold text-gray-800 dark:text-gray-200">{insumosVencidos[0].nombre}</strong> cumplió la fecha de vencimiento de su lote y fue inactivado automáticamente. Registra una nueva compra para reabastecerlo.
                  </>
                ) : (
                  <>
                    Los insumos <strong className="font-semibold text-gray-800 dark:text-gray-200">{insumosVencidos.map((i) => i.nombre).slice(0, 3).join(", ")}{insumosVencidos.length > 3 ? ` y ${insumosVencidos.length - 3} más` : ""}</strong> cumplieron la fecha de vencimiento de su lote y fueron inactivados automáticamente. Registra una compra para reabastecerlos.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                navigate("/compras/gestion", {
                  state: {
                    openNuevaCompra: true,
                    initialInsumo: insumosVencidos[0]
                  }
                });
              }}
              className="px-4 py-2 bg-[#d2414c] hover:bg-[#bf3742] text-white font-semibold text-xs rounded-xl shadow-2xs transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Registrar compra</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewingInsumoInitialTab("lotes");
                setViewingInsumo(insumosVencidos[0]);
              }}
              className="px-3.5 py-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
              <span>Ver / Retirar vencidos</span>
            </button>
          </div>
        </div>
      )}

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
                placeholder="Buscar insumo en papelera..."
                className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-red-500/50 focus:border-transparent transition-colors placeholder:text-gray-400 outline-none"
              />
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setViewMode("activos")}
                className="px-5 py-2.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-bold text-xs sm:text-sm rounded-2xl transition-colors cursor-pointer"
              >
                Volver a Insumos Activos
              </button>
            </div>
          </div>

          <Suspense fallback={<ChazinLoader text="CARGANDO PAPELERA" size="sm" />}>
            <PapeleraReciclajeView
              papeleraInsumos={papeleraInsumos}
              papeleraPreparados={papeleraPreparados}
              onVolverActivos={() => setViewMode("activos")}
              onRestaurarInsumo={restoreInsumo}
              onEliminarDefinitivoInsumo={deleteDefinitivoInsumo}
            />
          </Suspense>
        </div>
      ) : (
        /* VIEW MODE: ACTIVOS */
        <div className="space-y-6">
          {/* Filter and Action Bar Box — 2 niveles ordenados sin desbordes */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl p-4 border border-gray-200/80 dark:border-gray-800 shadow-[0_1px_2px_rgba(28,25,26,0.03)] space-y-3">
            {/* Fila 1: Buscador amplio + Acciones principales contenidas */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Search Input */}
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar insumo por nombre, categoría, lote, estado, código o precio..."
                  className="w-full pl-10 pr-4 py-2 bg-[#faf8f8] dark:bg-gray-800/80 border border-gray-200/90 dark:border-gray-700 rounded-xl text-xs sm:text-sm text-gray-800 dark:text-gray-100 focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-[#e5636b]/25 focus:border-[#d2414c] transition-colors placeholder:text-gray-400 outline-none"
                />
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                <div className="relative" ref={exportRef}>
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((prev) => !prev)}
                    className="w-full sm:w-auto px-3.5 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-700 dark:text-gray-200 font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0" />
                    <span>Exportar</span>
                  </button>
                  {exportMenuOpen && (
                    <div className="absolute right-0 mt-2 w-44 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xl py-1.5 z-40">
                      <button
                        type="button"
                        onClick={exportarExcel}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-2 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                        <span>Excel (.xlsx)</span>
                      </button>
                      <button
                        type="button"
                        onClick={exportarPDF}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-[#d2414c]" />
                        <span>Imprimir / PDF</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={handleOpenTrazabilidad}
                    className="w-full sm:w-auto px-3.5 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-700 dark:text-gray-200 font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Bell className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0" />
                    <span>Trazabilidad</span>
                  </button>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-[#d2414c] text-white font-bold text-[10px] w-5 h-5 rounded-full flex items-center justify-center shadow-xs animate-pulse">
                      {unreadCount}
                    </span>
                  )}
                </div>

                {(canCreate || canEdit) && (
                  <button
                    type="button"
                    onClick={() => setAdicionesModalOpen(true)}
                    className="w-full sm:w-auto px-3.5 py-2 bg-white hover:bg-[#fff7f7] dark:bg-gray-800 dark:hover:bg-gray-700 border border-gray-200 hover:border-[#fbdce0] dark:border-gray-700 rounded-xl text-gray-700 hover:text-[#bf3742] dark:text-gray-200 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    title="Crear y editar toppings / adiciones disponibles para los productos"
                  >
                    <Sparkles className="w-4 h-4 text-[#e5636b] shrink-0" />
                    <span>Toppings</span>
                  </button>
                )}

                {canCreate && (
                  <button
                    onClick={handleOpenCreate}
                    className="w-full sm:w-auto px-4 py-2 bg-[#d2414c] hover:bg-[#bf3742] text-white font-semibold text-xs sm:text-sm rounded-xl shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
                    <span>Nuevo Insumo</span>
                  </button>
                )}
              </div>
            </div>

            {/* Fila 2: Filtros limpios alineados */}
            <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider inline-flex items-center gap-1.5 mr-1">
                <Filter className="w-3.5 h-3.5" />
                <span>Filtros</span>
              </span>

              <select
                value={filterEstado}
                onChange={(e) => setFilterEstado(e.target.value)}
                className="px-3 py-1.5 bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-xl text-xs font-medium text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-[#e5636b]/25 focus:border-[#d2414c] cursor-pointer outline-none"
              >
                <option value="Todos">Todos los estados</option>
                <option value="Activo">Activos</option>
                <option value="Inactivo">Inactivos</option>
              </select>

              <select
                value={filterTipo}
                onChange={(e) => setFilterTipo(e.target.value)}
                className="px-3 py-1.5 bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-xl text-xs font-medium text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-[#e5636b]/25 focus:border-[#d2414c] cursor-pointer outline-none"
              >
                <option value="Todos los tipos">Todos los tipos</option>
                <option value="Base">Insumo Base</option>
                <option value="Preparado">Insumo Preparado</option>
              </select>

              <select
                value={filterCategoria}
                onChange={(e) => setFilterCategoria(e.target.value)}
                className="px-3 py-1.5 bg-[#faf8f8] dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-xl text-xs font-medium text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-[#e5636b]/25 focus:border-[#d2414c] cursor-pointer outline-none max-w-full sm:max-w-[240px]"
              >
                <option value="Todas">Todas las categorías</option>
                {categorias.map((c) => (
                  <option key={c.id || c.nombre} value={c.nombre}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Active Filter Badges / Identificación de Filtros (#55) */}
          {(filterEstado !== "Todos" || (filterTipo !== "Todos los tipos" && filterTipo !== "Todos") || filterCategoria !== "Todas" || (searchTerm && searchTerm.trim() !== "")) && (
            <div className="flex items-center gap-2 flex-wrap text-xs px-2 py-1">
              <span className="text-gray-500 dark:text-gray-400 font-semibold text-[11px] uppercase tracking-wider flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" />
                Filtros activos:
              </span>
              {filterEstado !== "Todos" && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-medium">
                  <span>Estado: {filterEstado}</span>
                  <button
                    type="button"
                    onClick={() => setFilterEstado("Todos")}
                    className="hover:text-emerald-900 cursor-pointer font-bold ml-0.5"
                    title="Quitar filtro"
                  >
                    ×
                  </button>
                </span>
              )}
              {filterTipo !== "Todos los tipos" && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-[#d2414c] border border-red-200 dark:border-red-900/60 font-medium">
                  <span>Tipo: {filterTipo}</span>
                  <button
                    type="button"
                    onClick={() => setFilterTipo("Todos los tipos")}
                    className="hover:text-red-700 cursor-pointer font-bold ml-0.5"
                    title="Quitar filtro"
                  >
                    ×
                  </button>
                </span>
              )}
              {filterCategoria !== "Todas" && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/60 font-medium">
                  <span>Categoría: {filterCategoria}</span>
                  <button
                    type="button"
                    onClick={() => setFilterCategoria("Todas")}
                    className="hover:text-blue-800 cursor-pointer font-bold ml-0.5"
                    title="Quitar filtro"
                  >
                    ×
                  </button>
                </span>
              )}
              {searchTerm.trim() !== "" && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 font-medium">
                  <span>Búsqueda: &quot;{searchTerm}&quot;</span>
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    className="hover:text-gray-900 cursor-pointer font-bold ml-0.5"
                    title="Quitar filtro"
                  >
                    ×
                  </button>
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setFilterEstado("Todos");
                  setFilterTipo("Todos los tipos");
                  setFilterCategoria("Todas");
                  setSearchTerm("");
                }}
                className="text-xs text-gray-500 hover:text-red-500 underline ml-2 cursor-pointer font-medium"
              >
                Limpiar todos
              </button>
            </div>
          )}

          {/* Unified Table: Base + Preparados */}
          {loading ? (
            <ChazinLoader text="CARGANDO INSUMOS" size="md" />
          ) : (
            <InsumosTable
              insumos={itemsToShow}
              onEdit={handleOpenEdit}
              onDelete={handleDeleteItem}
              onView={(item) => {
                setViewingInsumoInitialTab("general");
                setViewingInsumo(item);
              }}
              onToggleEstado={toggleEstadoInsumo}
              onRegistrarCompra={(item) =>
                navigate("/compras/gestion", {
                  state: { openNuevaCompra: true, initialInsumo: item }
                })
              }
              onReabastecer={(item) =>
                navigate("/compras/gestion", {
                  state: { openNuevaCompra: true, initialInsumo: item }
                })
              }
              canEdit={canEdit}
              canDelete={canDelete}
              currentPage={currentPage}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default Insumos;

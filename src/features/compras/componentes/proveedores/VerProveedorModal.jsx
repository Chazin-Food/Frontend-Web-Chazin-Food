import { useState, useEffect, useMemo } from "react";
import {
  X,
  Building2,
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  FileText,
  ShoppingCart,
  Package,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Edit,
  ExternalLink,
  Hash,
  Tag,
  ShieldCheck,
  Building,
  Layers,
  DollarSign,
  XCircle,
  Receipt,
  Search,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { proveedoresService } from "../../servicios/proveedoresService";
import { comprasService } from "../../servicios/comprasService";
import { COLOMBIA_TZ, parseDateOnlySafe } from "@/shared/utils/dateUtils";
import { matchesSmartSearch, formatCurrencyTokens, formatIdTokens } from "@/shared/utils/searchUtils";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";

const COMPRAS_PROVEEDOR_PER_PAGE = 5;

export function VerProveedorModal({ isOpen, onClose, proveedor, onEdit, asPageView = false }) {
  const [activeTab, setActiveTab] = useState("general"); // "general" | "compras"
  const [detalles, setDetalles] = useState(null);
  const [comprasProveedor, setComprasProveedor] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingCompras, setLoadingCompras] = useState(false);
  const [searchCompras, setSearchCompras] = useState("");
  const [comprasPage, setComprasPage] = useState(1);

  useEffect(() => {
    if (!isOpen || !proveedor) return;

    setActiveTab("general");
    setSearchCompras("");
    setComprasPage(1);
    setDetalles(proveedor);

    const id = proveedor.idProveedor || proveedor.id;
    if (!id) return;

    const fetchDetalles = async () => {
      try {
        setLoading(true);
        const res = await proveedoresService.getProveedores();
        const lista = Array.isArray(res) ? res : res?.data || [];
        const encontrado = lista.find((p) => (p.idProveedor || p.id) === id);
        if (encontrado) {
          setDetalles((prev) => ({ ...prev, ...encontrado }));
        }
      } catch (err) {
        console.error("Error al obtener detalles del proveedor:", err);
      } finally {
        setLoading(false);
      }
    };

    const fetchCompras = async () => {
      try {
        setLoadingCompras(true);
        const res = await comprasService.getCompras();
        const lista = Array.isArray(res) ? res : res?.data || [];
        const idStr = String(id);
        const filtradas = lista.filter(
          (c) => String(c.idProveedor) === idStr || String(c.proveedor?.idProveedor) === idStr
        );
        setComprasProveedor(filtradas);
      } catch (err) {
        console.error("Error al obtener compras del proveedor:", err);
      } finally {
        setLoadingCompras(false);
      }
    };

    fetchDetalles();
    fetchCompras();
  }, [isOpen, proveedor]);

  // Filtrado multicriterio de compras por factura, insumo, lote, día/fecha, estado o monto
  const filteredComprasProveedor = useMemo(() => {
    const query = searchCompras.trim();
    if (!query) return comprasProveedor;

    return comprasProveedor.filter((c) => {
      const estadoRaw = String(c.estado || "").toUpperCase();
      const estaConfirmada = estadoRaw === "RECIBIDA" || estadoRaw === "COMPLETADA";
      const estaCancelada = estadoRaw === "CANCELADA" || estadoRaw === "ANULADA";
      const estadoTokens = estaConfirmada
        ? "confirmada recibida completada activa"
        : estaCancelada
        ? "anulada cancelada"
        : c.estado;

      const rawFechaProv = c.fechaFactura || c.fechaCompra || "";
      const parsedProv = rawFechaProv ? parseDateOnlySafe(rawFechaProv) : null;
      const dateTokens = [];
      if (rawFechaProv) dateTokens.push(String(rawFechaProv));
      if (parsedProv && !isNaN(parsedProv.getTime())) {
        dateTokens.push(
          parsedProv.toLocaleDateString("es-CO", {
            timeZone: COLOMBIA_TZ,
            day: "2-digit",
            month: "short",
            year: "numeric"
          }),
          parsedProv.toLocaleDateString("es-CO", {
            timeZone: COLOMBIA_TZ,
            day: "numeric",
            month: "long",
            year: "numeric"
          }),
          parsedProv.toLocaleDateString("es-CO", {
            timeZone: COLOMBIA_TZ,
            weekday: "long"
          }),
          parsedProv.toLocaleDateString("es-CO", {
            timeZone: COLOMBIA_TZ,
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
          }),
          parsedProv
            .toLocaleDateString("es-CO", {
              timeZone: COLOMBIA_TZ,
              day: "2-digit",
              month: "2-digit",
              year: "numeric"
            })
            .replace(/\//g, "-")
        );
      }

      const detallesTokens = (c.detalles || []).flatMap((d) => {
        const lotesArr =
          Array.isArray(d.lotes) && d.lotes.length > 0
            ? d.lotes
            : d.numeroLote
            ? [{ numeroLote: d.numeroLote, fechaVencimiento: d.fechaVencimiento }]
            : [];
        const loteStrings = lotesArr.flatMap((lot) => [
          lot.numeroLote,
          lot.numeroLote ? `lote ${lot.numeroLote}` : "",
          lot.fechaVencimiento
        ]);
        return [
          d.insumo?.nombre,
          d.nombreInsumo,
          d.insumo?.unidadMedida,
          d.cantidad,
          ...formatCurrencyTokens(d.precioUnitario),
          ...formatCurrencyTokens(d.subtotal),
          ...loteStrings
        ];
      });

      return matchesSmartSearch(
        [
          c.numeroFactura,
          c.numeroFactura ? `factura ${c.numeroFactura}` : "",
          ...formatIdTokens(c.id || c.idCompra),
          ...dateTokens,
          estadoRaw,
          estadoTokens,
          ...formatCurrencyTokens(c.total),
          ...formatCurrencyTokens(c.subtotal),
          ...formatCurrencyTokens(c.iva),
          c.observaciones,
          c.motivoCancelacion,
          ...detallesTokens
        ],
        query
      );
    });
  }, [comprasProveedor, searchCompras]);

  const totalComprasPages = Math.max(1, Math.ceil(filteredComprasProveedor.length / COMPRAS_PROVEEDOR_PER_PAGE));
  const safeComprasPage = Math.min(comprasPage, totalComprasPages);
  const comprasStartIdx = (safeComprasPage - 1) * COMPRAS_PROVEEDOR_PER_PAGE;
  const paginatedComprasProveedor = filteredComprasProveedor.slice(
    comprasStartIdx,
    comprasStartIdx + COMPRAS_PROVEEDOR_PER_PAGE
  );

  if (!isOpen || !proveedor) return null;

  const data = detalles || proveedor;
  const isJuridica = data.tipoPersona === "Jurídica" || data.idTipoDocumento === 3 || data.tipoDocumento === "NIT";
  const docTipo = isJuridica ? "NIT" : (data.tipoDocumento || "CC");
  const docNumero = data.nit || data.numeroDocumento || "Sin registrar";
  const isActivo = data.estado === "Activo" || data.estado === 1;

  const clasificaciones = Array.isArray(data.tiposProveedor)
    ? data.tiposProveedor
    : (data.tipoProveedor ? [data.tipoProveedor] : ["Mayorista"]);

  const comprasCount = comprasProveedor.length || data.comprasCount || (data.ultimasCompras?.length || 0);

  // Calcular el total histórico comprado con este proveedor
  const totalHistoricoComprado = comprasProveedor.reduce((acc, c) => {
    const estado = String(c.estado || "").toUpperCase();
    if (estado !== "CANCELADA" && estado !== "ANULADA") {
      return acc + (Number(c.total) || 0);
    }
    return acc;
  }, 0);

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Proveedores"
      pageMaxWidthClass="max-w-5xl"
      pageCardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full flex flex-col overflow-hidden h-[calc(100dvh-9.25rem)] sm:h-[calc(100dvh-10.5rem)] lg:h-[calc(100dvh-11.5rem)] min-h-[430px]"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      cardClassName="relative w-full max-w-3xl bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-100 dark:border-gray-800 flex flex-col h-[90dvh] max-h-[90dvh] overflow-hidden"
      cardStyle={{ animation: "fadeInScale 0.2s ease-out" }}
    >
        {/* Header Modal */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-4 shrink-0 bg-gradient-to-r from-gray-50/80 via-white to-gray-50/50 dark:from-gray-850 dark:via-gray-900 dark:to-gray-850">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-900/40 flex items-center justify-center shrink-0 shadow-xs">
              <Building2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 truncate">
                  {data.nombre}
                </h2>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    isActivo
                      ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
                      : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
                  }`}
                >
                  {isActivo ? "Activo" : "Inactivo"}
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2 mt-0.5">
                <span className="font-semibold text-gray-700 dark:text-gray-300">
                  {docTipo}: {docNumero}
                </span>
                <span>•</span>
                <span>Persona {isJuridica ? "Jurídica" : "Natural"}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer shrink-0"
            title="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Pestañas de navegación */}
        <div className="px-6 pt-2 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2 bg-white dark:bg-gray-900 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("general")}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "general"
                ? "border-[#d2414c] text-[#d2414c]"
                : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Datos Principales</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("compras")}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "compras"
                ? "border-[#d2414c] text-[#d2414c]"
                : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Compras & Operaciones</span>
            {comprasCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                {comprasCount}
              </span>
            )}
          </button>
        </div>

        {/* Body scrollable — sin scroll de página; scroll interno por módulo */}
        {activeTab === "general" ? (
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-5 text-sm custom-modal-scrollbar">
            <div className="space-y-4">
              {/* Tarjetas de Datos Clave */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Documento y Persona */}
                <div className="p-4 rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-gray-50/40 dark:bg-gray-850/40 space-y-1.5">
                  <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-blue-500" />
                    Identificación Fiscal
                  </span>
                  <p className="text-sm font-bold text-gray-900 dark:text-gray-100">
                    {docTipo}: {docNumero}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Tipo de persona: <strong className="text-gray-700 dark:text-gray-300">{isJuridica ? "Jurídica (Empresa)" : "Natural"}</strong>
                  </p>
                </div>

                {/* Clasificación Comercial */}
                <div className="p-4 rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-gray-50/40 dark:bg-gray-850/40 space-y-1.5">
                  <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-purple-500" />
                    Tipo de Proveedor
                  </span>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {clasificaciones.map((c) => (
                      <span
                        key={c}
                        className="px-2.5 py-1 rounded-xl text-xs font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/40"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Clasificación comercial asignada en el catálogo
                  </p>
                </div>
              </div>

              {/* Información de Contacto */}
              <div className="p-4 rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-850 space-y-3">
                <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100 uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Contacto & Ubicación
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Persona de Contacto */}
                  <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/50">
                    <span className="text-gray-400 dark:text-gray-500 block mb-0.5">Persona de Contacto:</span>
                    <span className="font-semibold text-gray-800 dark:text-gray-200">
                      {data.contacto || data.nombreContacto || "No registrado"}
                    </span>
                  </div>

                  {/* Teléfono */}
                  <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/50">
                    <span className="text-gray-400 dark:text-gray-500 block mb-0.5 flex items-center gap-1">
                      <Phone className="w-3 h-3" /> Teléfono / Celular:
                    </span>
                    {data.telefono ? (
                      <a
                        href={`tel:${data.telefono}`}
                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {data.telefono}
                      </a>
                    ) : (
                      <span className="font-semibold text-gray-400">No registrado</span>
                    )}
                  </div>

                  {/* Correo Electrónico */}
                  <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/50">
                    <span className="text-gray-400 dark:text-gray-500 block mb-0.5 flex items-center gap-1">
                      <Mail className="w-3 h-3" /> Correo Electrónico:
                    </span>
                    {data.email || data.correo ? (
                      <a
                        href={`mailto:${data.email || data.correo}`}
                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline break-all"
                      >
                        {data.email || data.correo}
                      </a>
                    ) : (
                      <span className="font-semibold text-gray-400">No registrado</span>
                    )}
                  </div>

                  {/* Dirección */}
                  <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/50">
                    <span className="text-gray-400 dark:text-gray-500 block mb-0.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> Dirección Comercial:
                    </span>
                    <span className="font-semibold text-gray-800 dark:text-gray-200">
                      {data.direccion || "No registrada"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Indicador de integridad y trazabilidad */}
              <div className="p-3.5 rounded-2xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/40 dark:bg-blue-950/20 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="text-gray-600 dark:text-gray-300">
                    {comprasCount > 0 ? (
                      <>
                        Este proveedor cuenta con <strong>{comprasCount} compra(s) registrada(s)</strong>. Por integridad contable y tributaria, no se permite su eliminación.
                      </>
                    ) : (
                      <>
                        Proveedor sin compras registradas actualmente en el sistema.
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>
        </div>
        ) : (
        <div className="p-4 sm:p-5 flex-1 min-h-0 flex flex-col gap-3.5 overflow-hidden text-sm">
              {/* KPIs de compras (compactos para priorizar el historial) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
                <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/40">
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                    <ShoppingCart className="w-4 h-4" />
                    Compras Registradas
                  </span>
                  <p className="text-xl sm:text-2xl font-black text-blue-900 dark:text-blue-100 mt-0.5">
                    {comprasCount}
                  </p>
                  <p className="text-[11px] text-blue-600/80 dark:text-blue-400">
                    Facturas procesadas con este proveedor
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-900/40">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4" />
                    Total Comprado (Facturado)
                  </span>
                  <p className="text-xl sm:text-2xl font-black text-emerald-900 dark:text-emerald-100 mt-0.5">
                    ${totalHistoricoComprado.toLocaleString("es-CO", { minimumFractionDigits: 0 })}
                  </p>
                  <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400">
                    Monto total en compras confirmadas
                  </p>
                </div>
              </div>

              {/* Lista Detallada con Búsqueda Multicriterio + Paginación Máx. 5 + Scroll Interno */}
              {loadingCompras ? (
                <div className="flex-1 flex items-center justify-center text-gray-400 text-xs gap-2">
                  <Clock className="w-4 h-4 animate-spin text-[#d2414c]" />
                  <span>Cargando historial de compras del proveedor...</span>
                </div>
              ) : comprasProveedor.length > 0 ? (
                <div className="flex-1 min-h-0 flex flex-col gap-3">
                  {/* Encabezado + Buscador multicriterio (factura, insumo, día/fecha, lote, total, estado) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
                    <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-[#d2414c] shrink-0" />
                      <span>
                        Historial de Compras ({filteredComprasProveedor.length}
                        {searchCompras.trim() ? ` de ${comprasProveedor.length}` : ""})
                      </span>
                    </h3>

                    <div className="relative w-full sm:w-80">
                      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchCompras}
                        onChange={(e) => {
                          setSearchCompras(e.target.value);
                          setComprasPage(1);
                        }}
                        placeholder="Buscar por factura, insumo, día, fecha, lote..."
                        className="w-full pl-9 pr-8 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-800 dark:text-gray-100 placeholder:text-gray-400 focus:ring-2 focus:ring-[#d2414c]/40 focus:border-[#d2414c] outline-none transition-colors"
                      />
                      {searchCompras && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchCompras("");
                            setComprasPage(1);
                          }}
                          aria-label="Limpiar búsqueda de compras"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredComprasProveedor.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center py-8 px-4 text-center border border-dashed border-gray-200 dark:border-gray-800 rounded-2xl bg-gray-50/30 dark:bg-gray-850/30 space-y-2">
                      <Search className="w-8 h-8 text-gray-300 dark:text-gray-600" />
                      <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                        No se encontraron compras que coincidan con "{searchCompras}"
                      </p>
                      <p className="text-[11px] text-gray-400">
                        Prueba buscando por número de factura, nombre de insumo, lote, fecha o día.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchCompras("");
                          setComprasPage(1);
                        }}
                        className="mt-1 px-3.5 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 transition-colors cursor-pointer"
                      >
                        Limpiar búsqueda
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 custom-modal-scrollbar">
                        {paginatedComprasProveedor.map((c) => {
                      const estaConfirmada =
                        String(c.estado || "").toUpperCase() === "RECIBIDA" ||
                        String(c.estado || "").toUpperCase() === "COMPLETADA";
                      const estaCancelada =
                        String(c.estado || "").toUpperCase() === "CANCELADA" ||
                        String(c.estado || "").toUpperCase() === "ANULADA";

                      const rawFechaProv = c.fechaFactura || c.fechaCompra;
                      const parsedProv = rawFechaProv ? parseDateOnlySafe(rawFechaProv) : null;
                      const fechaFacturaStr = parsedProv
                        ? parsedProv.toLocaleDateString("es-CO", {
                            timeZone: COLOMBIA_TZ,
                            day: "2-digit",
                            month: "short",
                            year: "numeric"
                          })
                        : "Sin fecha";

                      const detallesCompra = c.detalles || [];

                      return (
                        <div
                          key={c.id || c.idCompra}
                          className="border border-gray-200/80 dark:border-gray-800 rounded-2xl overflow-hidden bg-white dark:bg-gray-850 shadow-xs"
                        >
                          {/* Cabecera de la Compra */}
                          <div className="bg-gray-50/90 dark:bg-gray-800/60 px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-xs text-gray-900 dark:text-gray-100">
                                    Factura: {c.numeroFactura || `#${c.id || c.idCompra}`}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                      estaConfirmada
                                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                        : estaCancelada
                                        ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800"
                                        : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700"
                                    }`}
                                  >
                                    {estaConfirmada && <CheckCircle2 className="w-3 h-3" />}
                                    {estaCancelada && <XCircle className="w-3 h-3" />}
                                    {estaConfirmada ? "Confirmada" : estaCancelada ? "Anulada" : c.estado}
                                  </span>
                                </div>
                                <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1">
                                  <Calendar className="w-3 h-3" /> Fecha: {fechaFacturaStr}
                                </p>
                              </div>
                            </div>

                            <div className="text-right">
                              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block">
                                Total Compra
                              </span>
                              <span className="text-sm font-black text-[#d2414c]">
                                ${Number(c.total || 0).toLocaleString("es-CO", { minimumFractionDigits: 0 })}
                              </span>
                            </div>
                          </div>

                          {/* Tabla de Insumos Adquiridos (Vista Rápida idéntica a Gestión de Compras) */}
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-gray-50/50 dark:bg-gray-800/40 border-b border-gray-100 dark:border-gray-800 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                                  <th className="px-4 py-2">Insumo</th>
                                  <th className="px-4 py-2 text-center">Cantidad</th>
                                  <th className="px-4 py-2 text-right">Precio Unitario</th>
                                  <th className="px-4 py-2 text-right">Subtotal</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {detallesCompra.length === 0 ? (
                                  <tr>
                                    <td colSpan={4} className="px-4 py-3 text-center text-gray-400 text-xs">
                                      Sin insumos detallados
                                    </td>
                                  </tr>
                                ) : (
                                  detallesCompra.map((d, di) => {
                                    const insNombre = d.insumo?.nombre || d.nombreInsumo || `Insumo #${d.idInsumo}`;
                                    const unidad = d.insumo?.unidadMedida || "";
                                    const lotesArr = Array.isArray(d.lotes) && d.lotes.length > 0
                                      ? d.lotes
                                      : (d.numeroLote ? [{ numeroLote: d.numeroLote, fechaVencimiento: d.fechaVencimiento }] : []);

                                    return (
                                      <tr key={di} className="hover:bg-gray-50/40 dark:hover:bg-gray-800/30">
                                        <td className="px-4 py-2.5">
                                          <span className="font-semibold text-gray-800 dark:text-gray-200 block">
                                            {insNombre}
                                          </span>
                                          {lotesArr.length > 0 && (
                                            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                              {lotesArr.map((lot, li) => (
                                                <span
                                                  key={li}
                                                  className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[9px] font-medium"
                                                >
                                                  <Layers className="w-2.5 h-2.5" />
                                                  Lote: {lot.numeroLote}
                                                  {lot.fechaVencimiento && ` · Vence: ${lot.fechaVencimiento}`}
                                                </span>
                                              ))}
                                            </div>
                                          )}
                                        </td>
                                        <td className="px-4 py-2.5 text-center">
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 font-bold text-xs">
                                            {Number(d.cantidad).toLocaleString("es-CO")} {unidad}
                                          </span>
                                        </td>
                                        <td className="px-4 py-2.5 text-right text-gray-600 dark:text-gray-300">
                                          ${Number(d.precioUnitario).toLocaleString("es-CO", { minimumFractionDigits: 0 })}
                                        </td>
                                        <td className="px-4 py-2.5 text-right">
                                          <span className="font-bold text-gray-900 dark:text-gray-100 block">
                                            ${Number(d.subtotal || (d.cantidad * d.precioUnitario)).toLocaleString("es-CO", { minimumFractionDigits: 0 })}
                                          </span>
                                          {Boolean(d.incluyeIva && Number(d.porcentajeIva) > 0) || Number(d.iva) > 0 ? (
                                            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold block">
                                              +IVA ({Number(d.porcentajeIva) || 0}%): ${Number(d.iva || 0).toLocaleString("es-CO")}
                                            </span>
                                          ) : (
                                            <span className="text-[10px] text-gray-400 block">
                                              Exento de IVA
                                            </span>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </table>
                          </div>

                          {/* Footer de la Compra con Resumen de IVA */}
                          <div className="px-4 py-2.5 bg-gray-50/70 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs flex-wrap gap-2">
                            <div className="flex items-center gap-3 text-[11px] text-gray-500">
                              <span>Subtotal base: <strong>${Number(c.subtotal || c.total || 0).toLocaleString("es-CO")}</strong></span>
                              {Boolean(c.incluyeIva || Number(c.iva) > 0) ? (
                                <span className="text-blue-600 dark:text-blue-400 font-semibold">
                                  IVA Total: +${Number(c.iva || 0).toLocaleString("es-CO")}
                                </span>
                              ) : (
                                <span className="text-gray-400">Sin IVA</span>
                              )}
                            </div>
                            <div className="text-right">
                              <span className="text-xs font-bold text-gray-700 dark:text-gray-200">
                                Total: <strong className="text-[#d2414c]">${Number(c.total || 0).toLocaleString("es-CO")}</strong>
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                      </div>

                      {/* Paginación fija (máximo 5 compras por página) */}
                      <div className="pt-2 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <span className="text-[11px] text-gray-500 dark:text-gray-400">
                          Mostrando {comprasStartIdx + 1}–{Math.min(comprasStartIdx + paginatedComprasProveedor.length, filteredComprasProveedor.length)} de {filteredComprasProveedor.length} compras (máx. {COMPRAS_PROVEEDOR_PER_PAGE} por página)
                        </span>
                        {totalComprasPages > 1 && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setComprasPage((p) => Math.max(1, p - 1))}
                              disabled={safeComprasPage <= 1}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                              <span>Anterior</span>
                            </button>
                            <span className="text-xs font-bold text-gray-700 dark:text-gray-200 px-2 tabular-nums">
                              {safeComprasPage} / {totalComprasPages}
                            </span>
                            <button
                              type="button"
                              onClick={() => setComprasPage((p) => Math.min(totalComprasPages, p + 1))}
                              disabled={safeComprasPage >= totalComprasPages}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                              <span>Siguiente</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center py-10 text-center border border-dashed border-gray-200 dark:border-gray-800 rounded-2xl bg-gray-50/30 dark:bg-gray-850/30">
                  <ShoppingCart className="w-9 h-9 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                    No hay compras registradas para este proveedor
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Las compras generadas a este proveedor aparecerán aquí con su detalle de insumos, facturas y costos.
                  </p>
                </div>
              )}
        </div>
        )}

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-850 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <span className="text-[11px] text-gray-400 font-medium">
            ID de Registro: #{data.idProveedor || data.id}
          </span>
          <div className="flex items-center gap-2">
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(data);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Editar Proveedor</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 text-xs font-bold transition-colors cursor-pointer"
            >
              {asPageView ? "Volver a Proveedores" : "Cerrar"}
            </button>
          </div>
        </div>
    </ModalOrPageView>
  );
}

export default VerProveedorModal;

import { useState, useEffect } from "react";
import {
  X,
  FileText,
  Utensils,
  Package,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Edit2,
  ShieldAlert,
  Info,
  Flame,
  Scale,
  HelpCircle,
  FlaskConical,
  History,
  Calendar,
  RotateCcw
} from "lucide-react";
import { fichasTecnicasService } from "../servicios/fichasTecnicasService";
import { FichaVersionesHistorial } from "./FichaVersionesHistorial";
import { classifyVariantIngredientStatus } from "@/features/ventas/utils/variantFichaUtils";
import {
  normalizeFichaWithVersions,
  formatFechaHoraFicha,
  formatPeriodoVigenciaFicha,
  extractFichaVersionMeta
} from "../utils/fichaVersionUtils";
import {
  formatKitchenIngredientQty,
  dedupeSpecifications
} from "@/features/cocinero/utils/kdsUtils";

export function FichaTecnicaDetalleModal({
  isOpen,
  onClose,
  item,
  isProducto = true,
  onEdit,
  readOnly = false,
}) {
  const [ficha, setFicha] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedHistoricalVersion, setSelectedHistoricalVersion] = useState(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && item) {
      const id = item.id || item.idProducto || item.idInsumo;
      setLoading(true);
      setSelectedHistoricalVersion(null);

      const fetchPromise = item.idVariante
        ? fichasTecnicasService.getFichaByVariante(item.idVariante).catch(() => item.fichaOverride || null)
        : item.fichaOverride
        ? Promise.resolve(item.fichaOverride)
        : isProducto
        ? fichasTecnicasService.getFichaByProducto(id)
        : fichasTecnicasService.getFichaByInsumoPreparado(id);

      fetchPromise
        .then((res) => {
          const effective = res || item.fichaOverride || null;
          if (
            effective &&
            (effective.idFichaTecnica ||
              effective.procedimiento ||
              (Array.isArray(effective.detalles) && effective.detalles.length > 0) ||
              (Array.isArray(effective.insumos) && effective.insumos.length > 0) ||
              effective.especificaciones ||
              effective.caracteristicas ||
              effective.condicionesAlmacenamiento ||
              effective.vidaUtil ||
              effective.informacionNutricional)
          ) {
            setFicha(
              normalizeFichaWithVersions(
                effective,
                item.idVariante ? "VARIANTE" : isProducto ? "PRODUCTO" : "INSUMO_PREPARADO",
                item.idVariante || id
              )
            );
          } else {
            setFicha(null);
          }
        })
        .catch((err) => {
          console.warn("No se encontró ficha técnica para el ítem:", err);
          setFicha(null);
        })
        .finally(() => setLoading(false));
    } else {
      setFicha(null);
      setSelectedHistoricalVersion(null);
    }
  }, [isOpen, item, isProducto]);

  if (!isOpen || !item) return null;

  const itemName = item.nombre || "Ficha Técnica";
  const itemCategoria =
    item.categoria || item.categoriaNombre || item.categoria?.nombre || (isProducto ? "Producto" : "Insumo Preparado");
  const unidadMedida = item.unidadMedida || item.unidad || "und";

  // Si el usuario seleccionó previsualizar una versión anterior, mostramos los datos de esa versión
  const activeDisplayData = selectedHistoricalVersion || ficha;

  // Data extraction
  const listaInsumos =
    activeDisplayData?.detalles ||
    activeDisplayData?.insumos ||
    activeDisplayData?.ingredientes ||
    [];
  const procedimientoText = (
    activeDisplayData?.procedimiento ||
    activeDisplayData?.descripcion ||
    ""
  ).trim();
  const pasos = procedimientoText
    ? procedimientoText
        .split("\n")
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const tiempoEstimado = activeDisplayData?.tiempoPreparacion
    ? `${activeDisplayData.tiempoPreparacion} min`
    : null;
  const rendimientoText = activeDisplayData?.rendimiento || null;
  const vidaUtilText = activeDisplayData?.vidaUtil || null;
  const almacenamientoText = activeDisplayData?.condicionesAlmacenamiento || null;
  const cleanObs = extractFichaVersionMeta(activeDisplayData?.observaciones || "").cleanObservaciones;

  const versionActual = ficha?.versionActual || 1;
  const fechaInicioActual = ficha?.fechaInicioVigencia || ficha?.fechaCreacion || null;
  const versionesAnteriores = Array.isArray(ficha?.versionesAnteriores) ? ficha.versionesAnteriores : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl max-w-3xl w-full p-4 sm:p-7 shadow-2xl space-y-6 relative border border-gray-100 dark:border-gray-800 max-h-[92dvh] overflow-y-auto overflow-x-hidden custom-modal-scrollbar">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors z-10 cursor-pointer"
          title="Cerrar ventana"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-start gap-4 pr-8">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-[#d2414c] flex items-center justify-center shrink-0 shadow-xs">
            {isProducto ? <Utensils className="w-7 h-7" /> : <FlaskConical className="w-7 h-7" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-black uppercase tracking-wider bg-rose-100 text-[#d2414c] dark:bg-rose-950/60 dark:text-rose-300">
                {item.varianteNombre ? "Ficha Técnica de Variante" : isProducto ? "Ficha de Producto" : "Ficha de Insumo Preparado"}
              </span>
              <span className="text-xs text-gray-400 font-medium">• {itemCategoria}</span>
              {ficha ? (
                !readOnly && (
                  <>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Versión {versionActual} (Vigente)
                    </span>
                    {versionesAnteriores.length > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 flex items-center gap-1">
                        <History className="w-3 h-3" /> {versionesAnteriores.length}{" "}
                        {versionesAnteriores.length === 1 ? "versión anterior" : "versiones anteriores"}
                      </span>
                    )}
                  </>
                )
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Sin Ficha Registrada
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100 mt-1 truncate">
              {itemName}
            </h2>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-8 h-8 border-3 border-[#d2414c] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-gray-400 font-bold">Cargando datos desde la base de datos...</p>
          </div>
        ) : !ficha ? (
          <div className="py-10 px-6 text-center bg-gray-50 dark:bg-gray-800/40 rounded-3xl border border-dashed border-gray-200 dark:border-gray-700 space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center mx-auto shadow-2xs">
              <HelpCircle className="w-8 h-8" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">
                No hay ficha técnica registrada
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                Este {isProducto ? "producto" : "insumo preparado"} aún no tiene receta, procedimiento ni parámetros registrados en la base de datos.
              </p>
            </div>
            {!readOnly && onEdit && !item.varianteNombre && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(item);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#d2414c] hover:bg-red-600 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                <Edit2 className="w-4 h-4" />
                <span>Configurar Ficha Técnica Ahora</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Banner de Vigencia Temporal (solo para administración; en cocina readOnly se prioriza receta directa) */}
            {!readOnly && (selectedHistoricalVersion ? (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-600 text-white flex items-center gap-1">
                      <History className="w-3.5 h-3.5" />
                      Viendo Versión Anterior #{selectedHistoricalVersion.version}
                    </span>
                    <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Registro Histórico (No vigente)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedHistoricalVersion(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer self-start sm:self-center"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Volver a Versión Actual (v{versionActual})</span>
                  </button>
                </div>
                <p className="text-xs text-amber-950 dark:text-amber-100 font-semibold leading-relaxed">
                  Esta ficha técnica estuvo en uso{" "}
                  <span className="underline decoration-amber-500 font-black">
                    {formatPeriodoVigenciaFicha(
                      selectedHistoricalVersion.fechaInicio || selectedHistoricalVersion.fechaCreacion,
                      selectedHistoricalVersion.fechaFin || selectedHistoricalVersion.fechaFinalizacion
                    )}
                  </span>
                  .
                </p>
              </div>
            ) : (
              <div className="p-3.5 sm:px-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-black text-emerald-900 dark:text-emerald-200">
                      Versión {versionActual} (En uso actual):{" "}
                    </span>
                    <span className="text-gray-700 dark:text-gray-300 font-medium">
                      Creada y vigente desde el{" "}
                      <strong className="text-gray-900 dark:text-gray-100">
                        {formatFechaHoraFicha(fechaInicioActual)}
                      </strong>
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 font-bold text-[11px] self-start sm:self-center shrink-0">
                  Finalización de uso: Vigente
                </span>
              </div>
            ))}

            {/* Métricas clave */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/40 rounded-2xl">
                <p className="text-[11px] font-bold text-[#d2414c] uppercase tracking-wider flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Tiempo Prep.
                </p>
                <p className={`text-base font-black mt-0.5 ${tiempoEstimado ? "text-gray-900 dark:text-gray-100" : "text-gray-400 italic text-xs"}`}>
                  {tiempoEstimado || "Sin registrar"}
                </p>
              </div>

              <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/40 rounded-2xl">
                <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5" /> Rendimiento
                </p>
                <p className={`text-base font-black mt-0.5 ${rendimientoText ? "text-gray-900 dark:text-gray-100" : "text-gray-400 italic text-xs"}`}>
                  {rendimientoText || "1 unidad"}
                </p>
              </div>

              <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40 rounded-2xl">
                <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Vida Útil
                </p>
                <p className={`text-base font-black mt-0.5 ${vidaUtilText ? "text-gray-900 dark:text-gray-100" : "text-gray-400 italic text-xs"}`}>
                  {vidaUtilText || "Sin registrar"}
                </p>
              </div>

              <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 rounded-2xl">
                <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1">
                  <Package className="w-3.5 h-3.5" /> Presentación
                </p>
                <p className="text-base font-black text-gray-900 dark:text-gray-100 mt-0.5">
                  {unidadMedida}
                </p>
              </div>
            </div>

            {/* Checklist de Ingredientes Base Requeridos */}
            <div className="bg-gray-50/80 dark:bg-gray-800/40 p-4 sm:p-5 rounded-2xl border border-gray-200/70 dark:border-gray-700/60 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs sm:text-sm font-black text-gray-900 dark:text-gray-100 uppercase tracking-wider flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#d2414c]" />
                  <span>
                    Ingredientes / Insumos Base Requeridos
                    {selectedHistoricalVersion ? ` (Versión ${selectedHistoricalVersion.version})` : ""}
                  </span>
                </h4>
                <span className="text-[11px] font-bold text-gray-400">
                  {listaInsumos.length} insumo{listaInsumos.length === 1 ? "" : "s"}
                </span>
              </div>

              {listaInsumos.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {listaInsumos.map((det, idx) => {
                    const insName =
                      det.insumo?.nombre ||
                      det.insumoNombre ||
                      det.nombreInsumo ||
                      det.nombre ||
                      `Insumo #${det.idInsumo || det.id || idx + 1}`;
                    const cant = det.cantidad ?? 1;
                    const unidad = det.unidadMedida || det.insumo?.unidadMedida || "und";
                    const baseRef = item?.baseFichaDetalles || item?.fichaTecnica?.detalles || [];
                    const varDeltas = item?.varianteObj?.insumosModificados || [];
                    const ingStatus = item?.varianteNombre
                      ? classifyVariantIngredientStatus(det, baseRef, varDeltas, false)
                      : null;

                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 shadow-2xs transition-colors ${
                          ingStatus?.kind === "reemplazo"
                            ? "border-purple-300 dark:border-purple-700 bg-purple-50/50 dark:bg-purple-950/25"
                            : ingStatus?.isExtra
                              ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/25"
                              : "border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600"
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                              ingStatus?.kind === "reemplazo"
                                ? "bg-purple-500"
                                : ingStatus?.isExtra
                                  ? "bg-emerald-500"
                                  : "bg-[#d2414c]"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <span className="text-xs font-bold text-gray-900 dark:text-gray-100 leading-snug break-words block">
                              {insName}
                            </span>
                            {ingStatus && (
                              <span
                                className={`inline-block mt-0.5 text-[9.5px] font-bold px-1.5 py-0.2 rounded ${
                                  ingStatus.kind === "reemplazo"
                                    ? "bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200"
                                    : ingStatus.isExtra
                                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                                      : "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                                }`}
                              >
                                {ingStatus.badgeText}
                              </span>
                            )}
                          </div>
                        </div>

                        <span className="font-mono font-black text-xs text-[#d2414c] dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 px-2.5 py-1 rounded-lg shrink-0 tabular-nums">
                          {readOnly ? formatKitchenIngredientQty(`${cant} ${unidad}`).display : `${cant} ${unidad}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-4 text-center text-xs text-gray-400 italic">
                  No se han registrado insumos para esta receta.
                </div>
              )}
            </div>

            {/* Procedimiento Paso a Paso */}
            <div className="bg-gray-50/80 dark:bg-gray-800/40 p-4 sm:p-5 rounded-2xl border border-gray-200/70 dark:border-gray-700/60 space-y-3">
              <h4 className="text-xs sm:text-sm font-black text-gray-900 dark:text-gray-100 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#d2414c]" />
                <span>
                  Procedimiento de Preparación / Elaboración
                  {selectedHistoricalVersion ? ` (Versión ${selectedHistoricalVersion.version})` : ""}
                </span>
              </h4>

              {pasos.length > 0 ? (
                <div className="space-y-2.5">
                  {pasos.map((paso, i) => {
                    // #102: Evitar numeración duplicada "1. 1." al renderizar junto a la viñeta numérica
                    const cleanPaso = paso.replace(/^\d+[\.\-\)]\s*/, "");
                    return (
                      <div
                        key={i}
                        className="flex items-start gap-3 p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200/70 dark:border-gray-700/70 shadow-2xs text-xs sm:text-sm"
                      >
                        <span className="w-6 h-6 rounded-full bg-rose-100 dark:bg-rose-950/60 text-[#d2414c] font-black flex items-center justify-center text-xs shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <p className="text-gray-800 dark:text-gray-200 font-medium leading-relaxed flex-1">
                          {cleanPaso}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-gray-400 italic py-2">
                  No se ha registrado procedimiento de preparación.
                </p>
              )}
            </div>

            {/* Especificaciones y Almacenamiento */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {activeDisplayData.especificaciones && (
                <div className="p-4 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-1">
                  <p className="text-[11px] font-black text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-blue-500" /> Especificaciones Técnicas / Calidad
                  </p>
                  <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                    {dedupeSpecifications(activeDisplayData.especificaciones)}
                  </p>
                </div>
              )}

              {activeDisplayData.caracteristicas && (
                <div className="p-4 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-1">
                  <p className="text-[11px] font-black text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Características Organolépticas
                  </p>
                  <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                    {activeDisplayData.caracteristicas}
                  </p>
                </div>
              )}

              {activeDisplayData.informacionNutricional && (
                <div className="p-4 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-1">
                  <p className="text-[11px] font-black text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-orange-500" /> Información Nutricional
                  </p>
                  <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                    {activeDisplayData.informacionNutricional}
                  </p>
                </div>
              )}

              {almacenamientoText && (
                <div className="p-4 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-1">
                  <p className="text-[11px] font-black text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-emerald-500" /> Almacenamiento & Conservación
                  </p>
                  <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                    {almacenamientoText}
                  </p>
                </div>
              )}

              {cleanObs && (
                <div className="col-span-full p-4 bg-amber-50/60 dark:bg-amber-950/30 rounded-2xl border border-amber-200/80 dark:border-amber-900/40 space-y-1">
                  <p className="text-[11px] font-black text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600" /> Observaciones y Alérgenos
                  </p>
                  <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
                    {cleanObs}
                  </p>
                </div>
              )}
            </div>

            {/* Historial de Versiones Anteriores (solo para administración) */}
            {!readOnly && (
              <FichaVersionesHistorial
                versionActual={versionActual}
                fechaInicioVigencia={fechaInicioActual}
                versionesAnteriores={versionesAnteriores}
                selectedVersion={selectedHistoricalVersion}
                onSelectVersion={(ver) => setSelectedHistoricalVersion(ver)}
              />
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-gray-800 flex-wrap gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            Cerrar
          </button>

          <div className="flex items-center gap-2">
            {!readOnly && onEdit && !item.varianteNombre && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(item);
                }}
                className="px-5 py-2.5 bg-[#d2414c] hover:bg-red-600 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>{isProducto ? "Editar Ficha de Producto" : "Editar Ficha de Insumo Preparado"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default FichaTecnicaDetalleModal;

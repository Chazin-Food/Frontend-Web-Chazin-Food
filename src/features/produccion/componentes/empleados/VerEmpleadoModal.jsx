import {
  X,
  User,
  Briefcase,
  Phone,
  Mail,
  MapPin,
  DollarSign,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Activity,
  AlertCircle
} from "lucide-react";
import { formatDateLong } from "@/shared/utils/dateUtils";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";

export function VerEmpleadoModal({ isOpen, onClose, empleado, asPageView = false }) {
  if (!isOpen || !empleado) return null;

  const initials = `${empleado.nombre?.[0] || ""}${empleado.apellidos?.[0] || ""}`.toUpperCase();

  const estadoStr = empleado.estado || (empleado.estado === 0 ? "Inactivo" : "Activo");
  const isActivo = estadoStr === "Activo";
  const isIncapacitado = estadoStr === "Incapacitado";
  const isInactivo = estadoStr === "Inactivo";

  const rolDisplay = empleado.rol || empleado.cargo || "Cocinero";

  const formatMoney = (val) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0
    }).format(num);
  };

  const formatDate = (d) => {
    if (!d) return "No registrada";
    return formatDateLong(d, String(d));
  };

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Empleados"
      pageMaxWidthClass="max-w-4xl"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/50 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200"
      cardClassName="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-xl max-h-[92dvh] flex flex-col border border-gray-200/80 dark:border-gray-800 my-auto overflow-hidden transition-all"
    >
        
        {/* Cabecera Editorial Pastel (Modo Claro y Oscuro) */}
        <div className="relative bg-gradient-to-r from-[#fff7f7] via-white to-white dark:from-[#22191b] dark:via-gray-900 dark:to-gray-900 px-5 sm:px-6 py-5 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <button
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-4 pr-10">
            <div className="w-14 h-14 rounded-2xl bg-[#feeff0] dark:bg-rose-950/60 text-[#bf3742] dark:text-rose-200 border border-[#fbdce0] dark:border-rose-900/50 flex items-center justify-center font-extrabold text-lg shrink-0 overflow-hidden shadow-2xs">
              {empleado.foto ? (
                <img
                  src={empleado.foto}
                  alt={empleado.nombre}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials || "EM"
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 uppercase tracking-wider">
                  ID #{empleado.idEmpleado}
                </span>
                {isIncapacitado ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                    <Activity className="w-3 h-3" /> Incapacitado
                  </span>
                ) : isActivo ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60">
                    <CheckCircle2 className="w-3 h-3" /> Activo
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                    <XCircle className="w-3 h-3" /> Inactivo
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white mt-1 leading-tight truncate">
                {empleado.nombre} {empleado.apellidos}
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1.5 mt-0.5 font-medium">
                <Briefcase className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" />
                <span>Rol: {rolDisplay}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Contenido en Rejilla */}
        <div className="p-5 sm:p-6 space-y-5 flex-1 overflow-y-auto custom-modal-scrollbar">
          
          {/* Bloque 1: Documento de Identidad y Datos Personales (DE PRIMERO) */}
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2.5 flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" /> Identificación y Contacto
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-[#faf8f8] dark:bg-gray-800/50 p-4 rounded-2xl border border-gray-200/75 dark:border-gray-800 text-sm">
              <div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Documento de Identidad</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 block mt-0.5">
                  {empleado.tipoDocumento || "C.C."} {empleado.numeroDocumento}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Teléfono de Contacto</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 mt-0.5">
                  <Phone className="w-3.5 h-3.5 text-gray-400" />
                  {empleado.telefono || "No registrado"}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Correo Electrónico</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 truncate mt-0.5">
                  <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  {empleado.correo || "No registrado"}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Dirección de Residencia</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  {empleado.direccion || "No registrada"}
                </span>
              </div>
            </div>
          </div>

          {/* Bloque 2: Rol, Turno y Contratación */}
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2.5 flex items-center gap-2">
              <Briefcase className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" /> Condiciones de Contratación y Rol
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-[#faf8f8] dark:bg-gray-800/50 p-4 rounded-2xl border border-gray-200/75 dark:border-gray-800 text-sm">
              <div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Rol Asignado</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 mt-0.5 block">
                  {rolDisplay}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Tipo de Contrato</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 mt-0.5 block">
                  {empleado.tipoContrato || "Término Fijo"}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Turno / Horario</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-gray-400" />
                  {empleado.turno || "Completo"}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Fecha de Inicio</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 mt-0.5">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  {formatDate(empleado.fechaInicio || empleado.fechaContratacion)}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Fecha de Finalización</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 mt-0.5">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  {empleado.fechaFin ? formatDate(empleado.fechaFin) : "Indefinido"}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 block">Salario Mensual</span>
                <span className="font-bold text-base text-gray-900 dark:text-white mt-0.5 block tabular-nums">
                  {formatMoney(empleado.salario)} <span className="text-xs font-normal text-gray-400">COP</span>
                </span>
              </div>
              {empleado.contratoVencido && (
                <div className="sm:col-span-2 p-2.5 rounded-xl bg-[#fff7f7] dark:bg-rose-950/40 border border-[#fbdce0] dark:border-rose-900/50 text-[#bf3742] dark:text-rose-200 text-xs flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Este empleado tiene su fecha de contrato vencida.</span>
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer"
          >
            {asPageView ? "Volver a Empleados" : "Cerrar"}
          </button>
        </div>

    </ModalOrPageView>
  );
}

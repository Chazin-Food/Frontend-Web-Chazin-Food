import { RotateCcw, Clock, CheckCircle2, CheckCheck, XCircle } from "lucide-react";

export function DevolucionesStatsCards({ stats = null, devoluciones = [] }) {
  const total = stats ? stats.total : devoluciones.length;
  const pendientes = stats
    ? stats.pendientes
    : devoluciones.filter((d) => String(d.estado || "").toUpperCase() === "PENDIENTE").length;
  const aprobadas = stats
    ? stats.aprobadas
    : devoluciones.filter((d) => String(d.estado || "").toUpperCase() === "APROBADA").length;
  const completadas = stats
    ? stats.completadas
    : devoluciones.filter((d) => String(d.estado || "").toUpperCase() === "COMPLETADA").length;
  const canceladas = stats
    ? (stats.rechazadas !== undefined ? stats.rechazadas : (stats.canceladas || 0))
    : devoluciones.filter((d) => {
        const est = String(d.estado || "").toUpperCase();
        return est === "RECHAZADA" || est === "CANCELADA";
      }).length;

  const statCards = [
    {
      id: "total",
      title: "Total Devoluciones",
      value: total,
      subtext: "solicitudes registradas",
      subtextColor: "text-slate-400 dark:text-gray-500",
      icon: RotateCcw,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "pendientes",
      title: "Pendientes",
      value: pendientes,
      subtext: "por revisar / aprobar",
      subtextColor: "text-amber-600 dark:text-amber-400 font-semibold",
      icon: Clock,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "aprobadas",
      title: "Aprobadas",
      value: aprobadas,
      subtext: "en reposición / cambio",
      subtextColor: "text-sky-600 dark:text-sky-400 font-semibold",
      icon: CheckCircle2,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "completadas",
      title: "Completadas",
      value: completadas,
      subtext: "resueltas con éxito",
      subtextColor: "text-emerald-600 dark:text-emerald-400 font-semibold",
      icon: CheckCheck,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    },
    {
      id: "canceladas",
      title: "Rechazadas",
      value: canceladas,
      subtext: "solicitudes rechazadas",
      subtextColor: "text-[#bf3742] dark:text-rose-300 font-semibold",
      icon: XCircle,
      bgColor: "bg-slate-100/90 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700",
      iconColor: "text-slate-600 dark:text-slate-300"
    }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3.5 sm:gap-4">
      {statCards.map((card) => {
        const IconComponent = card.icon;
        return (
          <div
            key={card.id}
            className="bg-white dark:bg-gray-900 rounded-3xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800 shadow-xs flex items-center gap-3.5 transition-all hover:shadow-sm"
          >
            <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl ${card.bgColor} flex items-center justify-center shrink-0`}>
              <IconComponent className={`w-5 h-5 sm:w-6 sm:h-6 ${card.iconColor}`} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-600 dark:text-gray-300 truncate">{card.title}</p>
              <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
                <span className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">{card.value}</span>
                <span className={`text-xs ${card.subtextColor === "text-slate-400 dark:text-gray-500" ? "text-slate-600 dark:text-gray-300" : card.subtextColor} truncate`}>{card.subtext}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}


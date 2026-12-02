import { useEffect } from "react";
import { ChevronLeft } from "lucide-react";

/**
 * Contenedor estándar de vista completa (página interna) para formularios y detalles
 * complejos que antes saturaban un modal. Sigue el mismo patrón ergonómico de RolFormView.
 */
export function PageViewShell({
  onBack,
  backLabel = "Volver",
  maxWidthClass = "max-w-6xl",
  badge = null,
  children
}) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div
      className={`p-3.5 sm:p-6 lg:p-8 w-full ${maxWidthClass} mx-auto space-y-4 sm:space-y-5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#ad4242] dark:hover:text-rose-300 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
          <span>{backLabel}</span>
        </button>
        {badge}
      </div>

      {children}
    </div>
  );
}

/**
 * Envuelve un componente como vista completa cuando `asPageView={true}`,
 * o conserva su presentación modal tradicional cuando `asPageView={false}` (ej. creación rápida anidada).
 */
export function ModalOrPageView({
  asPageView = false,
  onClose,
  backLabel = "Volver",
  pageMaxWidthClass = "max-w-6xl",
  pageCardClassName = "bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-gray-800 shadow-xs w-full flex flex-col overflow-hidden",
  backdropClassName = "fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm",
  backdropOnClick,
  cardClassName = "bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden border border-gray-100 dark:border-gray-800",
  cardOnClick,
  cardStyle,
  children,
  afterCard = null
}) {
  if (asPageView) {
    return (
      <PageViewShell
        onBack={onClose}
        backLabel={backLabel}
        maxWidthClass={pageMaxWidthClass}
      >
        <div className={pageCardClassName}>
          {children}
        </div>
        {afterCard}
      </PageViewShell>
    );
  }

  return (
    <div className={backdropClassName} onClick={backdropOnClick}>
      <div className={cardClassName} onClick={cardOnClick} style={cardStyle}>
        {children}
      </div>
      {afterCard}
    </div>
  );
}

export default PageViewShell;

import { useEffect, useState } from "react";
import { AlertTriangle, Trash2, X, CheckCircle, Info } from "lucide-react";

export function ConfirmModal({
  isOpen,
  type = "danger",
  icon = null,
  title,
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  onConfirm,
  onCancel
}) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsVisible(true);
    } else {
      setIsVisible(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const config = {
    danger: {
      icon: Trash2,
      iconBg: "bg-[#fff5f5] dark:bg-red-950/40 border border-[#f7d4d4] dark:border-red-900/50",
      iconColor: "text-[#c95454] dark:text-red-300",
      confirmBg: "bg-[#c95454] hover:bg-[#ad4242]",
      confirmText: "text-white"
    },
    warning: {
      icon: AlertTriangle,
      iconBg: "bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/50",
      iconColor: "text-amber-600 dark:text-amber-300",
      confirmBg: "bg-[#c95454] hover:bg-[#ad4242]",
      confirmText: "text-white"
    },
    info: {
      icon: Info,
      iconBg: "bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700",
      iconColor: "text-gray-600 dark:text-gray-300",
      confirmBg: "bg-[#c95454] hover:bg-[#ad4242]",
      confirmText: "text-white"
    },
    success: {
      icon: CheckCircle,
      iconBg: "bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50",
      iconColor: "text-emerald-600 dark:text-emerald-400",
      confirmBg: "bg-emerald-600 hover:bg-emerald-700",
      confirmText: "text-white"
    }
  };

  const currentConfig = config[type] || config.danger;
  const Icon = icon || currentConfig.icon;

  return (
    <div
      className={`
        fixed inset-0 z-[9998] flex items-center justify-center p-3 sm:p-4
        transition-all duration-200
        ${isVisible ? "opacity-100" : "opacity-0"}
      `}
      onClick={onCancel}
    >
      <div className="absolute inset-0 bg-black/40 backdrop-blur-xs" />

      <div
        role="alertdialog"
        aria-modal="true"
        className={`
          relative bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200/80 dark:border-gray-800
          max-w-md w-full max-h-[92dvh] overflow-y-auto custom-modal-scrollbar
          transform transition-all duration-200
          ${isVisible ? "scale-100 translate-y-0" : "scale-95 translate-y-3"}
        `}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onCancel}
          className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
          aria-label="Cerrar"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 sm:p-7">
          <div className={`w-14 h-14 rounded-2xl ${currentConfig.iconBg} flex items-center justify-center mx-auto mb-4`}>
            <Icon className={`w-6 h-6 ${currentConfig.iconColor}`} />
          </div>

          <div className="text-center mb-6">
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-1.5">
              {title}
            </h3>
            <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed">
              {message}
            </p>
          </div>

          <div className="flex gap-2.5">
            <button
              onClick={onCancel}
              className="flex-1 px-4 py-2.5 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-sm font-semibold cursor-pointer"
            >
              {cancelText}
            </button>
            <button
              onClick={onConfirm}
              className={`flex-1 px-4 py-2.5 ${currentConfig.confirmBg} ${currentConfig.confirmText} rounded-xl transition-colors text-sm font-semibold shadow-xs cursor-pointer`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

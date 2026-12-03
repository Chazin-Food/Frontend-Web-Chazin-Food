import React, { useEffect, useState, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { CheckCircle, XCircle, AlertTriangle, Info, X, Layers } from "lucide-react";

export function Toast({
  id,
  type,
  title,
  message,
  duration = 4000,
  action = null,
  onClose,
  indexFromFront = 0,
  isHovered = false,
  totalToasts = 1,
  onBringToFront,
  onNextToast,
  onHeightChange
}) {
  const [isMounted, setIsMounted] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const toastRef = useRef(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setIsMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Medir altura de la tarjeta para el contenedor
  useEffect(() => {
    if (toastRef.current && onHeightChange) {
      onHeightChange(id, toastRef.current.offsetHeight);
    }
  }, [id, title, message, onHeightChange]);

  const handleClose = useCallback(() => {
    setIsLeaving(true);
    setTimeout(() => {
      onClose(id);
    }, 300);
  }, [id, onClose]);

  // Temporizador de auto-cierre: corre únicamente cuando la tarjeta está al frente y sin hover
  useEffect(() => {
    if (duration <= 0 || isHovered || isLeaving) return;
    if (indexFromFront !== 0) return;

    const timer = setTimeout(() => {
      handleClose();
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, isHovered, isLeaving, indexFromFront, handleClose]);

  const config = {
    success: {
      icon: CheckCircle,
      accentBar: "bg-emerald-500",
      iconPill: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/50",
      progressTrack: "bg-emerald-50 dark:bg-emerald-950/30",
      progressFill: "bg-emerald-500/80"
    },
    error: {
      icon: XCircle,
      accentBar: "bg-[#d2414c]",
      iconPill: "bg-[#fff5f5] dark:bg-red-950/50 text-[#d2414c] dark:text-red-300 border border-[#fbdce0] dark:border-red-900/50",
      progressTrack: "bg-[#fff5f5] dark:bg-red-950/30",
      progressFill: "bg-[#d2414c]/85"
    },
    warning: {
      icon: AlertTriangle,
      accentBar: "bg-amber-500",
      iconPill: "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 border border-amber-200/75 dark:border-amber-800/50",
      progressTrack: "bg-amber-50 dark:bg-amber-950/30",
      progressFill: "bg-amber-500/80"
    },
    info: {
      icon: Info,
      accentBar: "bg-slate-400",
      iconPill: "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700",
      progressTrack: "bg-gray-100 dark:bg-gray-800",
      progressFill: "bg-gray-400/80"
    }
  };

  const currentConfig = config[type] || config.info;
  const Icon = currentConfig.icon;

  // Cálculo de transformación 3D: SIEMPRE sobrepuestas una detrás de otra (baraja)
  let transform = "translate3d(0, 0, 0)";
  let opacity = 1;
  let zIndex = 50 - indexFromFront;
  let pointerEvents = "auto";
  let cursor = "default";
  let filter = "none";
  let shadow = "shadow-xl";

  if (isLeaving || !isMounted) {
    transform = "translateX(120%)";
    opacity = 0;
  } else {
    // Modo baraja: superpuestas una detrás de la otra
    if (indexFromFront === 0) {
      transform = "translate3d(0, 0px, 0) scale(1)";
      opacity = 1;
      zIndex = 50;
      shadow = "shadow-2xl";
    } else if (indexFromFront === 1) {
      const yOffset = isHovered ? 16 : 10;
      transform = `translate3d(0, ${yOffset}px, 0) scale(0.96)`;
      opacity = 0.92;
      zIndex = 40;
      cursor = "pointer";
      filter = "brightness(0.96)";
      shadow = "shadow-lg";
    } else if (indexFromFront === 2) {
      const yOffset = isHovered ? 30 : 20;
      transform = `translate3d(0, ${yOffset}px, 0) scale(0.92)`;
      opacity = 0.78;
      zIndex = 30;
      cursor = "pointer";
      filter = "brightness(0.92)";
      shadow = "shadow-md";
    } else {
      transform = "translate3d(0, 28px, 0) scale(0.88)";
      opacity = 0;
      zIndex = 20;
      pointerEvents = "none";
    }
  }

  return (
    <div
      ref={toastRef}
      onClick={() => {
        if (indexFromFront > 0) {
          onBringToFront?.(id);
        }
      }}
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        width: "100%",
        zIndex,
        transform,
        opacity,
        pointerEvents,
        cursor,
        filter,
        transformOrigin: "top center",
        transition: "transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s cubic-bezier(0.16, 1, 0.3, 1), filter 0.3s ease"
      }}
      className={`
        bg-white/95 dark:bg-gray-900/95 backdrop-blur-md
        border border-gray-200/90 dark:border-gray-800 rounded-2xl ${shadow}
        shadow-[0_14px_34px_-10px_rgba(28,25,26,0.14)]
        select-none overflow-hidden relative
      `}
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${currentConfig.accentBar}`} />
      <div className="p-3.5 sm:p-4 pl-4 sm:pl-4.5 flex items-start gap-3">
        <div className={`shrink-0 w-8 h-8 rounded-xl flex items-center justify-center ${currentConfig.iconPill}`}>
          <Icon className="w-4 h-4 stroke-[2.2]" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-sm text-gray-900 dark:text-gray-100 truncate">
              {typeof title === "string" ? title : (title && typeof title === "object" ? (title.title || title.message || JSON.stringify(title)) : (title ? String(title) : ""))}
            </h4>
            
            {/* Indicador de baraja cuando hay múltiples notificaciones */}
            {indexFromFront === 0 && totalToasts > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNextToast?.();
                }}
                className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 flex items-center gap-1 transition cursor-pointer"
                title="Haz clic para ver la siguiente notificación detrás"
              >
                <Layers className="w-3 h-3 text-[#d2414c] dark:text-red-300" />
                <span>1 de {totalToasts}</span>
              </button>
            )}
          </div>

          {typeof message === "string" && message.trim().length > 0 && (
            <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5 leading-relaxed line-clamp-2">
              {message}
            </p>
          )}

          {action && action.label && typeof action.onClick === "function" && (
            <div className="mt-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  action.onClick();
                  handleClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-[#d2414c] hover:bg-[#bf3742] text-white shadow-2xs transition-colors cursor-pointer"
              >
                {action.label}
              </button>
            </div>
          )}
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            handleClose();
          }}
          className="shrink-0 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
          aria-label="Cerrar notificación"
          title="Cerrar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Barra de progreso de tiempo de vida */}
      <div className={`h-1 ${currentConfig.progressTrack} overflow-hidden rounded-b-2xl`}>
        <div
          className={`h-full ${currentConfig.progressFill}`}
          style={{
            animation: `shrink ${duration}ms linear forwards`,
            animationPlayState: indexFromFront === 0 && !isHovered ? "running" : "paused"
          }}
        />
      </div>

      <style>{`
        @keyframes shrink {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>
    </div>
  );
}

export function ToastContainer({ toasts, onClose, onBringToFront }) {
  const [isHovered, setIsHovered] = useState(false);
  const [heights, setHeights] = useState({});

  const handleHeightChange = useCallback((id, height) => {
    setHeights((prev) => (prev[id] === height ? prev : { ...prev, [id]: height }));
  }, []);

  if (typeof document === "undefined" || !toasts || toasts.length === 0) return null;

  // Notificación más reciente al frente
  const frontToasts = [...toasts].reverse();
  const frontToastId = frontToasts[0]?.id;
  const frontHeight = heights[frontToastId] || 76;
  const stackOffset = Math.min(frontToasts.length - 1, 2) * (isHovered ? 16 : 10);
  const containerHeight = frontHeight + stackOffset + 8;

  const handleNextToast = () => {
    if (frontToasts.length > 1) {
      // Mover la frontal al final de toasts (lo que la manda al fondo de la baraja)
      onBringToFront?.(frontToasts[1].id);
    }
  };

  return createPortal(
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        position: "fixed",
        top: "20px",
        right: "20px",
        zIndex: 999999999,
        width: "380px",
        maxWidth: "calc(100vw - 32px)",
        height: `${containerHeight}px`,
        transition: "height 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        pointerEvents: "none"
      }}
      className="fixed top-5 right-5 pointer-events-none"
    >
      {frontToasts.map((toast, index) => (
        <Toast
          key={toast.id}
          id={toast.id}
          type={toast.type}
          title={toast.title}
          message={toast.message}
          duration={toast.duration}
          action={toast.action}
          onClose={onClose}
          indexFromFront={index}
          isHovered={isHovered}
          totalToasts={toasts.length}
          onBringToFront={onBringToFront}
          onNextToast={handleNextToast}
          onHeightChange={handleHeightChange}
        />
      ))}
    </div>,
    document.body
  );
}

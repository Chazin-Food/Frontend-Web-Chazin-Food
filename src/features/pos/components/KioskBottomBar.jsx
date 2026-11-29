import React, { useState, useEffect } from "react";
import { ShoppingBag, ChevronRight, Trash2 } from "lucide-react";
import { motion } from "motion/react";

export default function KioskBottomBar({
  totalItems = 0,
  total = 0,
  onOpenReview,
  onCancelOrder,
  isBouncing = false
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const formatPrice = (val) => `$${Number(val || 0).toLocaleString("es-CO")}`;

  useEffect(() => {
    if (totalItems === 0 && confirmClear) setConfirmClear(false);
  }, [totalItems, confirmClear]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 4500);
    return () => clearTimeout(t);
  }, [confirmClear]);

  return (
    <nav
      aria-label="Barra de resumen del pedido"
      className="lg:hidden fixed bottom-0 right-0 left-0 z-40 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-slate-200 dark:border-gray-800 shadow-[0_-8px_30px_rgba(0,0,0,0.1)] px-3 pt-2.5 pb-3 select-none"
    >
      <div className="w-full sm:px-3 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Cart Counter & Total */}
        <div className="flex items-center gap-2.5 min-w-0">
          <motion.div
            animate={isBouncing ? { scale: [1, 1.25, 0.92, 1.12, 1] } : {}}
            transition={{ duration: 0.45 }}
            className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-[#D9383A] text-white shadow-md shadow-[#D9383A]/25 shrink-0"
          >
            <ShoppingBag className="h-5 w-5" />
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[10.5px] font-black border-2 border-white shadow-xs tabular-nums">
                {totalItems}
              </span>
            )}
          </motion.div>

          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-gray-400 block truncate">
              {totalItems} {totalItems === 1 ? "producto" : "productos"}
            </span>
            <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-tight truncate tabular-nums">
              {formatPrice(total)}
            </p>
          </div>
        </div>

        {/* Right: Actions con confirmación rápida en 2 pasos (sin modal extra) */}
        <div className="flex items-center gap-2 shrink-0">
          {totalItems > 0 && (
            confirmClear ? (
              <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 dark:text-gray-300 cursor-pointer"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    onCancelOrder?.();
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#D9383A] text-white text-[11px] font-extrabold cursor-pointer"
                >
                  Sí, vaciar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                aria-label="Vaciar pedido"
                className="h-11 px-3 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-slate-500 hover:text-slate-800 dark:text-gray-400 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Vaciar</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={onOpenReview}
            disabled={totalItems === 0}
            className="h-11 px-4 sm:px-6 rounded-xl bg-[#D9383A] hover:bg-[#B91C1C] text-white disabled:opacity-40 text-xs sm:text-sm font-extrabold shadow-md shadow-[#D9383A]/25 flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer disabled:pointer-events-none whitespace-nowrap"
          >
            <span>Ver pedido</span>
            <ChevronRight className="w-4 h-4 stroke-[2.75]" />
          </button>
        </div>
      </div>
    </nav>
  );
}

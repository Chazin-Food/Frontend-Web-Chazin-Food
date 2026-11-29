import React, { useState, useEffect, useRef } from "react";
import { CheckCircle2, RotateCcw, UtensilsCrossed, Banknote } from "lucide-react";
import { motion } from "motion/react";

const formatCOP = (val) => `$${Math.round(Number(val || 0)).toLocaleString("es-CO")}`;

export default function KioskConfirmation({ orderId, orderData, onReset }) {
  const [secondsLeft, setSecondsLeft] = useState(12);
  const hasResetRef = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0 && !hasResetRef.current) {
      hasResetRef.current = true;
      onReset();
    }
  }, [secondsLeft, onReset]);

  const rawOrderStr = String(orderId || "VEN-0001").trim().replace(/^#+/, "");
  const formattedNumber = rawOrderStr.toUpperCase().startsWith("VEN-")
    ? `#${rawOrderStr.toUpperCase()}`
    : `#VEN-${rawOrderStr.slice(-4).padStart(4, "0")}`;
  const shortTicketDigits = rawOrderStr.replace(/\D/g, "").slice(-4).padStart(4, "0") || "0001";

  const totalCobrado = Number(orderData?.total || 0);
  const efectivoRecibido = Number(orderData?.datosPago?.efectivoConCuanto || 0);
  const cambioDevolver = Number(orderData?.datosPago?.vueltoEfectivo || 0);

  return (
    <div className="min-h-full w-full bg-[#F8FAFC] dark:bg-gray-950 flex flex-col items-center justify-center p-4 sm:p-8 select-none">
      <div className="w-full max-w-xl bg-white dark:bg-gray-900 rounded-3xl border border-slate-200/90 dark:border-gray-800 shadow-lg p-6 sm:p-8 text-center space-y-5">
        <div className="flex flex-col items-center">
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 280, damping: 20 }}
            className="w-16 h-16 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/25 mb-4"
          >
            <CheckCircle2 className="w-9 h-9 stroke-[2.5]" />
          </motion.div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-extrabold uppercase tracking-wider">
            Comanda enviada a cocina
          </span>

          <h1 className="mt-3 text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Venta registrada con éxito
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-gray-400">
            El pedido ya está en cola de preparación y el inventario fue actualizado.
          </p>
        </div>

        {/* Código de orden unificado */}
        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-gray-800/70 border-2 border-dashed border-slate-300 dark:border-gray-700 space-y-2">
          <span className="text-[10.5px] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-gray-400 block">
            Número de orden
          </span>
          <div className="text-4xl sm:text-5xl font-black text-[#D9383A] dark:text-red-400 tracking-tight font-mono tabular-nums">
            {formattedNumber}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs font-bold text-slate-600 dark:text-gray-300">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700">
              <UtensilsCrossed className="w-3.5 h-3.5 text-[#D9383A]" />
              <span>Turno #{shortTicketDigits}</span>
            </span>
            {orderData?.clienteNombre && (
              <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700">
                {orderData.clienteNombre} · {orderData.tipoEntrega || "En Mesa"}
              </span>
            )}
          </div>
        </div>

        {/* Resumen rápido de caja (Total, Recibido, Cambio) */}
        {totalCobrado > 0 && (
          <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-gray-800/50 border border-slate-200/80 dark:border-gray-800 text-center">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-gray-400 block">
                Total
              </span>
              <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                {formatCOP(totalCobrado)}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-gray-400 block">
                Recibido
              </span>
              <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                {efectivoRecibido > 0 ? formatCOP(efectivoRecibido) : formatCOP(totalCobrado)}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block flex items-center justify-center gap-0.5">
                <Banknote className="w-3 h-3" /> Cambio
              </span>
              <span className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatCOP(cambioDevolver)}
              </span>
            </div>
          </div>
        )}

        {/* Temporizador y botón inmediato para nueva venta */}
        <div className="space-y-3 pt-1">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-gray-400">
              <span>Volviendo al menú del mostrador...</span>
              <span className="font-black text-slate-800 dark:text-gray-200 tabular-nums">
                {secondsLeft}s
              </span>
            </div>
            <div className="w-full h-2 bg-slate-200 dark:bg-gray-800 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: "100%" }}
                animate={{ width: "0%" }}
                transition={{ duration: 12, ease: "linear" }}
                className="h-full bg-[#D9383A]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onReset}
            className="w-full py-3.5 px-6 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#D9383A] dark:hover:bg-[#B91C1C] text-white text-sm font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Nueva venta ahora</span>
          </button>
        </div>
      </div>
    </div>
  );
}

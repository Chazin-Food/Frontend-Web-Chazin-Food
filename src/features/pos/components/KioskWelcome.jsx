import React from "react";
import { UtensilsCrossed, ShoppingBag, ArrowLeft, Sparkles, ChefHat } from "lucide-react";
import { motion } from "motion/react";
import logoImg from "@/shared/assets/logo_optimized.webp";

export default function KioskWelcome({ onSelectOrderMode, onExitStaff }) {
  return (
    <div className="relative min-h-[100dvh] w-full bg-gradient-to-b from-[#fff7f7] via-white to-[#faf5f5] dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 flex flex-col justify-between p-4 sm:p-10 select-none overflow-hidden">
      {/* Background ambient decorative shapes */}
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#fbdce0]/45 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-[#feeff0]/40 blur-3xl pointer-events-none" />

      {/* Top Header with Brand Badge and Discrete Staff Exit */}
      <header className="relative z-10 w-full max-w-5xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-gray-900 border border-emerald-200/80 dark:border-emerald-900/50 shadow-2xs">
          <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold tracking-wider text-emerald-700 dark:text-emerald-400 uppercase">
            Kiosco de Autoservicio Activo
          </span>
        </div>

        {/* Staff Discrete Exit Button */}
        <button
          type="button"
          onClick={onExitStaff}
          aria-label="Acceso para el personal - Gestión de Ventas"
          className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/90 hover:bg-white border border-gray-200 text-gray-600 hover:text-gray-900 text-xs font-bold shadow-2xs backdrop-blur-xs transition-all cursor-pointer active:scale-95"
          title="Gestión de Ventas (Solo Personal)"
        >
          <ChefHat className="w-4 h-4 text-[#bf3742]" />
          <span className="hidden sm:inline">Personal</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      </header>

      {/* Center Welcome Content */}
      <main className="relative z-10 w-full max-w-4xl mx-auto my-auto flex flex-col items-center text-center py-6 sm:py-10">
        {/* Brand Logo with gentle floating bounce */}
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1, y: [0, -5, 0] }}
          transition={{ duration: 0.6, y: { repeat: Infinity, duration: 3.8, ease: "easeInOut" } }}
          className="relative mb-6"
        >
          <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-white p-3.5 shadow-xl border border-[#f5d5d5] flex items-center justify-center overflow-hidden">
            <img
              src={logoImg}
              alt="Chazin Food Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="absolute -bottom-2 -right-2 bg-[#d2414c] text-white p-2 rounded-xl shadow-md border-2 border-white">
            <Sparkles className="w-4 h-4" />
          </div>
        </motion.div>

        {/* Big Catchy Titles Legible from Distance */}
        <motion.div
          initial={{ y: 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15, duration: 0.5 }}
        >
          <h1 className="text-4xl sm:text-5xl font-black text-gray-900 dark:text-white tracking-tight leading-tight">
            ¡Bienvenido a <span className="text-[#d2414c]">Chazin Food</span>!
          </h1>
          <p className="mt-2.5 text-base sm:text-xl font-medium text-gray-500 dark:text-gray-400">
            Pide en pantalla en menos de 1 minuto
          </p>
          <div className="mt-4 inline-flex items-center gap-2 bg-[#fff5f5] dark:bg-red-950/40 text-[#bf3742] dark:text-red-200 border border-[#f5d5d5] dark:border-red-900/50 px-4 py-1.5 rounded-full text-sm font-bold shadow-2xs">
            <span>¿Cómo deseas disfrutar tu pedido hoy?</span>
          </div>
        </motion.div>

        {/* Two Giant Tactile Choice Buttons (Comer aquí / Para llevar) */}
        <div className="mt-8 sm:mt-10 w-full grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-7 max-w-2xl">
          {/* Option 1: Comer aquí */}
          <motion.button
            type="button"
            onClick={() => onSelectOrderMode("Comer aquí")}
            whileHover={{ y: -3, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            aria-label="Seleccionar opción comer aquí en mesa"
            className="group relative flex flex-col items-center justify-center min-h-[180px] sm:min-h-[210px] p-6 sm:p-8 rounded-3xl bg-white dark:bg-gray-900 border-2 border-[#f5d5d5] hover:border-[#d2414c] shadow-sm hover:shadow-xl transition-all text-center cursor-pointer overflow-hidden focus:outline-hidden focus:ring-4 focus:ring-[#d2414c]/25"
          >
            <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-2xl bg-[#fff5f5] dark:bg-red-950/40 border border-[#f5d5d5] text-[#d2414c] flex items-center justify-center mb-4 group-hover:bg-[#d2414c] group-hover:text-white transition-colors">
              <UtensilsCrossed className="w-9 h-9 sm:w-10 sm:h-10" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white group-hover:text-[#bf3742] transition-colors leading-tight">
              Comer aquí
            </h2>
            <p className="mt-1.5 text-sm font-medium text-gray-500 dark:text-gray-400">
              Servido en mesa para disfrutar en el local
            </p>
          </motion.button>

          {/* Option 2: Para llevar */}
          <motion.button
            type="button"
            onClick={() => onSelectOrderMode("Para llevar")}
            whileHover={{ y: -3, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            aria-label="Seleccionar opción para llevar empacado"
            className="group relative flex flex-col items-center justify-center min-h-[180px] sm:min-h-[210px] p-6 sm:p-8 rounded-3xl bg-white dark:bg-gray-900 border-2 border-gray-200 dark:border-gray-800 hover:border-[#d2414c] shadow-sm hover:shadow-xl transition-all text-center cursor-pointer overflow-hidden focus:outline-hidden focus:ring-4 focus:ring-[#d2414c]/25"
          >
            <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-2xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 flex items-center justify-center mb-4 group-hover:bg-[#1c191a] group-hover:text-white transition-colors">
              <ShoppingBag className="w-9 h-9 sm:w-10 sm:h-10" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white group-hover:text-[#bf3742] transition-colors leading-tight">
              Para llevar
            </h2>
            <p className="mt-1.5 text-sm font-medium text-gray-500 dark:text-gray-400">
              Empacado listo para retirar y llevar
            </p>
          </motion.button>
        </div>
      </main>

      {/* Friendly Bottom Banner */}
      <footer className="relative z-10 w-full max-w-5xl mx-auto text-center pt-4 border-t border-gray-200/60">
        <p className="text-sm font-extrabold text-gray-400">
          Chazin Food • Calidad, Rapidez y el Mejor Sabor
        </p>
      </footer>
    </div>
  );
}


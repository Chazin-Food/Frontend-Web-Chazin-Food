import React from "react";
import { motion } from "motion/react";
import {
  Sparkles,
  Flame,
  Clock,
  Truck,
  Star,
  ChevronRight,
  ShieldCheck,
  ArrowDown
} from "lucide-react";
import { FoodIcon } from "@/shared/components/ui/FoodIcon";

export function BrandHeroBanner({
  onExplorarMenu,
  onSelectCategoria,
  categorias = []
}) {
  const scrollToMenu = () => {
    if (onExplorarMenu) {
      onExplorarMenu();
      return;
    }
    const el = document.getElementById("menu-categorias") || document.getElementById("search-menu-input");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleSelectCategoryByKeyword = (keyword) => {
    if (onSelectCategoria && Array.isArray(categorias)) {
      const matched = categorias.find((c) =>
        String(c.nombre || "").toLowerCase().includes(keyword.toLowerCase())
      );
      if (matched) {
        onSelectCategoria(matched.id || matched.idCategoriaProducto);
      }
    }
    scrollToMenu();
  };

  const highlights = [
    {
      keyword: "hamburguesa",
      icon: "burger",
      title: "Hamburguesas Artesanales",
      badge: "Favoritas",
      desc: "Pan brioche dorado, carne jugosa y queso cheddar"
    },
    {
      keyword: "salchipapa",
      icon: "fries",
      title: "Salchipapas Gourmet",
      badge: "Populares",
      desc: "Papas crujientes con lluvia de queso y tocineta"
    },
    {
      keyword: "perro",
      icon: "hotdog",
      title: "Perros Calientes Especiales",
      badge: "Clásicos",
      desc: "Salchicha suiza ahumada y salsas de la casa"
    }
  ];

  return (
    <section
      aria-label="Presentación Chazin Food"
      className="w-full px-3 sm:px-6 lg:px-8 py-5 sm:py-7 select-none bg-gradient-to-b from-[#fff5f5] via-[#fdeeee]/75 to-white dark:from-[#16202c] dark:via-[#192533]/80 dark:to-gray-950"
    >
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#fff5f5] via-[#fdecec] to-[#fae0e0] dark:from-[#1a2635] dark:via-[#221f2b] dark:to-[#18222f] shadow-sm border border-[#f5d4d4]/90 dark:border-rose-900/35 text-slate-800 dark:text-white">
        {/* Esferas ambientales pastel suaves animadas */}
        <motion.div
          aria-hidden="true"
          animate={{ y: [0, -10, 0], scale: [1, 1.04, 1] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-24 -right-20 w-72 h-72 rounded-full bg-[#efb1b3]/30 dark:bg-rose-500/10 blur-3xl pointer-events-none"
        />
        <motion.div
          aria-hidden="true"
          animate={{ y: [0, 12, 0], scale: [1, 1.05, 1] }}
          transition={{ duration: 8.5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-white/80 dark:bg-rose-400/10 blur-3xl pointer-events-none"
        />

        <div className="relative z-10 p-5 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
          {/* Columna Izquierda: Texto, Badges y Acciones */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 space-y-4 sm:space-y-5 text-center lg:text-left"
          >
            {/* Pill de Autenticidad */}
            <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-white/10 border border-[#f5d4d4] dark:border-white/15 text-[#ad4242] dark:text-rose-200 text-[11px] sm:text-xs font-semibold tracking-wide shadow-2xs">
              <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#c95454] dark:text-rose-300 shrink-0" />
              <span>Sabor Urbano 100% Artesanal</span>
              <span className="text-[#efb1b3] hidden sm:inline">•</span>
              <span className="text-slate-700 dark:text-slate-200 font-bold hidden sm:inline">Chazin Food</span>
            </div>

            {/* Gran Título */}
            <div className="space-y-2.5">
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.13] text-slate-900 dark:text-white">
                El auténtico placer de la comida rápida,{" "}
                <span className="text-[#c95454] dark:text-[#eb9496]">
                  hecha con pasión artesanal.
                </span>
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-normal max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Hamburguesas de pura carne de res a la parrilla, salchipapas gourmet cargadas y perros calientes especiales con los ingredientes más frescos de la casa.
              </p>
            </div>

            {/* Badges de Valor y Confianza en blanco descanso visual */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              {[
                { Icon: Clock, title: "15-20 min", sub: "Preparación" },
                { Icon: ShieldCheck, title: "100% Fresco", sub: "Carne seleccionada" },
                { Icon: Truck, title: "Caliente", sub: "A tu puerta" },
                { Icon: Star, title: "4.9 / 5.0", sub: "Clientes felices" }
              ].map((stat, i) => (
                <motion.div
                  key={stat.title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.1 + i * 0.06 }}
                  whileHover={{ y: -2 }}
                  className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/90 dark:bg-white/[0.06] border border-[#f5d4d4]/70 dark:border-white/10 text-left shadow-2xs transition-shadow hover:shadow-sm"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#fff5f5] dark:bg-rose-950/40 border border-[#f5d4d4]/80 dark:border-rose-800/40 flex items-center justify-center shrink-0">
                    <stat.Icon className="w-4 h-4 text-[#c95454] dark:text-rose-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold leading-tight text-slate-800 dark:text-white">{stat.title}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{stat.sub}</p>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Botones de Llamado a la Acción */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
              <motion.button
                type="button"
                whileHover={{ y: -1, scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={scrollToMenu}
                className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-[#c95454] hover:bg-[#ad4242] text-white font-bold text-sm tracking-wide transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer group"
              >
                <span>Explorar Menú Completo</span>
                <ArrowDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleSelectCategoryByKeyword("combo")}
                className="w-full sm:w-auto px-5 py-3.5 rounded-2xl bg-white/90 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 font-semibold text-sm tracking-wide transition-colors border border-[#f5d4d4] dark:border-white/15 flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
              >
                <Sparkles className="w-4 h-4 text-[#c95454] dark:text-rose-300" />
                <span>Ver Combos Especiales</span>
              </motion.button>
            </div>
          </motion.div>

          {/* Columna Derecha: Tarjetas Culinarias Destacadas en blanco limpio */}
          <div className="lg:col-span-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-3">
            {highlights.map((card, i) => (
              <motion.div
                key={card.keyword}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, delay: 0.14 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -2, x: 2 }}
                onClick={() => handleSelectCategoryByKeyword(card.keyword)}
                className={`${i === 2 ? "md:col-span-2 lg:col-span-1" : ""} p-3.5 rounded-2xl bg-white/95 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] border border-[#f5d4d4]/80 dark:border-white/10 hover:border-[#e38484] transition-all cursor-pointer group flex items-center gap-3.5 overflow-hidden shadow-2xs hover:shadow-md`}
              >
                <div className="w-12 h-12 rounded-2xl bg-[#fff5f5] dark:bg-rose-950/40 border border-[#f5d4d4]/80 dark:border-rose-800/40 flex items-center justify-center text-[#c95454] dark:text-rose-300 shrink-0 group-hover:scale-105 transition-transform">
                  <FoodIcon name={card.icon} size={26} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white group-hover:text-[#ad4242] dark:group-hover:text-rose-300 transition-colors leading-tight">
                        {card.title}
                      </h4>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#fff5f5] dark:bg-rose-950/50 text-[#ad4242] dark:text-rose-200 border border-[#f5d4d4] dark:border-rose-800/40 shrink-0">
                        {card.badge}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#c95454] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {card.desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

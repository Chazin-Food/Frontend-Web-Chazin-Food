import React from "react";
import { motion } from "motion/react";
import {
  Sparkles,
  Flame,
  Truck,
  Star,
  ChevronRight,
  ArrowDown,
  Leaf,
  CreditCard
} from "lucide-react";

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
      image: "/hero-burger.webp",
      title: "Hamburguesas Artesanales",
      badge: "Favoritas",
      desc: "Pan brioche dorado, carne jugosa y queso cheddar"
    },
    {
      keyword: "salchipapa",
      image: "/images/Salchipapa-criolla.webp",
      title: "Salchipapas Gourmet",
      badge: "Populares",
      desc: "Papas crujientes con lluvia de queso y tocineta"
    },
    {
      keyword: "perro",
      image: "/images/perro-colombiano-1.webp",
      title: "Perros Calientes Especiales",
      badge: "Clásicos",
      desc: "Salchicha suiza ahumada y salsas de la casa"
    }
  ];

  return (
    <section
      aria-label="Presentación Chazin Food"
      className="relative w-full overflow-hidden select-none bg-gradient-to-br from-[#fffaf6] via-[#fff5f4] to-[#fdeced] dark:from-[#120b0a] dark:via-[#160d0b] dark:to-[#0f0909]"
    >
      {/* Fondo Fotográfico Atmosférico de Restaurante Artesanal (Solo Modo Oscuro — Referencia Imagen 1) */}
      <img
        src="/images/hero-restaurant-dark.webp"
        alt=""
        aria-hidden="true"
        fetchpriority="high"
        loading="eager"
        decoding="async"
        className="hidden dark:block absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none opacity-95"
      />
      <div
        aria-hidden="true"
        className="hidden dark:block absolute inset-0 bg-gradient-to-r from-[#110a09]/88 via-[#160d0b]/58 to-[#120a09]/28 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden dark:block absolute inset-0 bg-gradient-to-t from-[#0e090a] via-transparent to-[#110a09]/35 pointer-events-none"
      />

      {/* Ola Orgánica Carmesí (Solo Modo Claro — Referencia Imagen 2) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 620"
        preserveAspectRatio="none"
        className="dark:hidden absolute inset-0 w-full h-full pointer-events-none select-none"
      >
        <defs>
          <linearGradient id="chazinBrandWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#c81d25" />
            <stop offset="100%" stopColor="#9f141d" />
          </linearGradient>
        </defs>
        <path
          d="M 560,620 C 660,470 790,390 950,305 C 1105,225 1220,70 1360,0 L 1440,0 L 1440,620 Z"
          fill="url(#chazinBrandWaveGrad)"
          opacity="0.95"
        />
      </svg>

      <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12 pb-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Columna Izquierda */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 space-y-5 text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#2b1113]/85 border border-[#c81d25]/35 dark:border-[#e53945]/45 text-[#c81d25] dark:text-[#ff9aa0] text-[11px] sm:text-xs font-extrabold uppercase tracking-wider shadow-2xs backdrop-blur-xs">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>Sabor Urbano 100% Artesanal</span>
              <span className="opacity-40 hidden sm:inline">•</span>
              <span className="text-slate-700 dark:text-white font-bold hidden sm:inline normal-case tracking-normal">Chazin Food</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-[3.1rem] font-black tracking-tight leading-[1.08] text-[#1b1f2a] dark:text-white">
                El auténtico placer de la comida rápida,{" "}
                <span className="text-[#c81d25] dark:text-[#f03e47] italic">
                  hecha con pasión artesanal.
                </span>
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-gray-200/90 font-normal max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Hamburguesas de pura carne de res a la parrilla, salchipapas gourmet cargadas y perros calientes especiales con los ingredientes más frescos de la casa.
              </p>
            </div>

            <div className="pt-1 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
              <motion.button
                type="button"
                whileHover={{ y: -1, scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={scrollToMenu}
                className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-gradient-to-r from-[#d92330] to-[#b81822] hover:from-[#c41c28] hover:to-[#9e131b] text-white font-bold text-sm tracking-wide transition-all shadow-[0_12px_28px_-6px_rgba(200,29,37,0.55)] flex items-center justify-center gap-2 cursor-pointer group"
              >
                <span>Explorar Menú Completo</span>
                <ArrowDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleSelectCategoryByKeyword("combo")}
                className="w-full sm:w-auto px-5 py-3.5 rounded-full bg-white/95 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.15] text-slate-800 dark:text-white font-semibold text-sm tracking-wide transition-colors border border-[#f2d6d6] dark:border-white/20 backdrop-blur-sm flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
              >
                <Sparkles className="w-4 h-4 text-[#c81d25] dark:text-[#ff8a92]" />
                <span>Ver Combos Especiales</span>
              </motion.button>
            </div>
          </motion.div>

          {/* Columna Derecha: Tarjetas Culinarias con Fotografía Real */}
          <div className="lg:col-span-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-3">
            {highlights.map((card, i) => (
              <motion.div
                key={card.keyword}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.45, delay: 0.1 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -2, x: 2 }}
                onClick={() => handleSelectCategoryByKeyword(card.keyword)}
                className={`${i === 2 ? "md:col-span-2 lg:col-span-1" : ""} p-3 rounded-2xl bg-white/95 dark:bg-[#1c1312]/80 backdrop-blur-md hover:bg-white dark:hover:bg-[#241716]/90 border border-white/90 dark:border-white/15 hover:border-[#c81d25]/45 transition-all cursor-pointer group flex items-center gap-3.5 overflow-hidden shadow-md hover:shadow-lg`}
              >
                <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#1a1314] border border-gray-200/80 dark:border-white/15 shrink-0">
                  <img
                    src={card.image}
                    alt={card.title}
                    loading="eager"
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                      <h4 className="text-xs sm:text-sm font-extrabold text-[#1b1f2a] dark:text-white group-hover:text-[#c81d25] dark:group-hover:text-[#ff8a92] transition-colors leading-tight">
                        {card.title}
                      </h4>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#feecec] dark:bg-[#c81d25]/25 text-[#c81d25] dark:text-[#ff9aa0] border border-[#f5c8ca] dark:border-[#e53945]/40 shrink-0">
                        {card.badge}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#c81d25] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-gray-300/85 truncate mt-0.5">
                    {card.desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Barra de Confianza Flotante / Glassmórfica (4 Pilares — Referencia Imagen 1 & 2) */}
      <div className="relative z-10 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pb-7 sm:pb-9 pt-2">
        <div className="bg-white/95 dark:bg-[#1c1311]/75 backdrop-blur-md border border-[#f2e2e2] dark:border-white/15 rounded-2xl shadow-[0_14px_34px_-14px_rgba(28,20,20,0.14)] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.65)] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-gray-100 dark:divide-white/10">
          {[
            { Icon: Truck, title: "Envío rápido", sub: "En toda Medellín", iconColor: "text-[#c81d25] dark:text-[#ff9aa0]" },
            { Icon: Leaf, title: "Ingredientes frescos", sub: "Calidad garantizada", iconColor: "text-emerald-600 dark:text-emerald-300" },
            { Icon: Star, title: "Recetas de la casa", sub: "Sabor único", iconColor: "text-[#c81d25] dark:text-[#ff9aa0]" },
            { Icon: CreditCard, title: "Pago seguro", sub: "Compra sin preocupaciones", iconColor: "text-[#c81d25] dark:text-[#ff9aa0]" }
          ].map((item) => (
            <div key={item.title} className="flex items-center justify-center sm:justify-start lg:justify-center gap-3 px-4 py-3.5 sm:py-4">
              <div className="w-9 h-9 rounded-xl bg-[#fff5f5] dark:bg-white/[0.07] border border-[#f5d8d9] dark:border-white/10 flex items-center justify-center shrink-0">
                <item.Icon className={`w-4 h-4 ${item.iconColor}`} />
              </div>
              <div className="min-w-0 text-left">
                <p className="text-xs sm:text-[13px] font-bold text-[#1b1f2a] dark:text-white leading-tight truncate">
                  {item.title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-gray-300/80 truncate mt-0.5">
                  {item.sub}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

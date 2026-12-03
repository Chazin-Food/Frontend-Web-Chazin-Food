import React, { useState, lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { MapPin, Phone, Mail, Instagram, Clock, Sparkles, ShieldCheck, FileText, Scale, HelpCircle } from "lucide-react";
import logoImg from "@/shared/assets/logo_optimized.webp";
const PoliticaDatosModal = lazy(() => import("@/shared/components/ui/PoliticaDatosModal").then((m) => ({ default: m.PoliticaDatosModal })));
const AyudaEnLineaModal = lazy(() => import("@/shared/components/ui/AyudaEnLineaModal").then((m) => ({ default: m.AyudaEnLineaModal })));

export function ClienteFooter() {
  const [legalModal, setLegalModal] = useState({ open: false, tab: "terminos" });
  const [ayudaOpen, setAyudaOpen] = useState(false);

  return (
    <footer className="w-full bg-[#faf7f7] dark:bg-[#110b0c] text-gray-600 dark:text-gray-300 border-t border-[#f0e0e0] dark:border-white/[0.08] mt-12 relative overflow-hidden transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 mb-10">
          {/* Brand Info */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-3 group">
              <div className="w-11 h-11 rounded-2xl bg-white dark:bg-[#1b1214] p-1.5 shadow-2xs border border-gray-200/80 dark:border-white/10 group-hover:scale-105 transition-transform flex items-center justify-center">
                <img src={logoImg} alt="Chazin Food" width="44" height="44" loading="lazy" decoding="async" className="w-full h-full object-contain" />
              </div>
              <div>
                <span className="text-lg font-black text-[#1b1f2a] dark:text-white tracking-tight flex items-center gap-0.5">
                  Chazin<span className="text-[#c81d25] dark:text-[#f03e47]">Food</span>
                </span>
                <span className="text-[11px] text-gray-500 dark:text-gray-400 font-medium block">Sabor artesanal auténtico</span>
              </div>
            </Link>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed max-w-xs">
              Las mejores hamburguesas, perros calientes, salchipapas y comida rápida artesanal de Medellín. Frescura y calidad en cada mordisco.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <a
                href="https://instagram.com/chazinfood"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram Chazin Food"
                className="w-8 h-8 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-[#fbdce0] hover:text-[#bf3742] flex items-center justify-center text-gray-500 dark:text-gray-400 transition"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href="https://instagram.com/saimonbread"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram Saimon Bread"
                className="w-8 h-8 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-[#fbdce0] hover:text-[#bf3742] flex items-center justify-center text-gray-500 dark:text-gray-400 transition"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 ml-1">@chazinfood · @saimonbread</span>
            </div>
          </div>

          {/* Horario de Atención */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" /> Horario
            </h4>
            <div className="space-y-2 text-xs text-gray-500 dark:text-gray-400">
              <div className="flex justify-between py-1.5 border-b border-gray-200/70 dark:border-gray-800">
                <span>Lunes - Jueves</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">4:00 PM - 11:00 PM</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-200/70 dark:border-gray-800">
                <span>Viernes - Sábado</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">4:00 PM - 12:00 AM</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span>Domingos y Festivos</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">4:00 PM - 11:00 PM</span>
              </div>
            </div>
          </div>

          {/* Contacto Oficial */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" /> Contacto Directo
            </h4>
            <ul className="space-y-2.5 text-xs text-gray-500 dark:text-gray-400">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#d2414c] dark:text-rose-300 shrink-0 mt-0.5" />
                <span>Cl. 21 #80-21, Belén, Medellín, Antioquia</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <a
                  href="https://wa.me/573192028562"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-gray-900 dark:hover:text-white transition font-medium"
                >
                  +57 319 202 8562 (WhatsApp / Pedidos)
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#d2414c] dark:text-rose-300 shrink-0" />
                <a
                  href="mailto:simonpaniagua2907@gmail.com"
                  className="hover:text-[#bf3742] dark:hover:text-rose-300 transition font-medium break-all"
                >
                  simonpaniagua2907@gmail.com
                </a>
              </li>
            </ul>
          </div>

          {/* Redes y Marcas Aliadas */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#d2414c] dark:text-rose-300" /> Nuestras Marcas
            </h4>
            <div className="space-y-2">
              <a
                href="https://instagram.com/chazinfood"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-[#1a1213] border border-gray-200/80 dark:border-white/10 hover:border-[#e6a4a8] dark:hover:border-[#e83844]/50 transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-[#fff4f4] dark:bg-[#2a1416] text-[#c81d25] dark:text-[#ff8a92] border border-[#f5d0d2] dark:border-[#e53945]/35 flex items-center justify-center font-bold text-xs">
                  CF
                </div>
                <div>
                  <p className="text-xs font-bold text-[#1b1f2a] dark:text-white group-hover:text-[#c81d25] dark:group-hover:text-[#ff767d] transition">Chazin Food</p>
                  <p className="text-[10.5px] text-gray-400 dark:text-gray-500">@chazinfood en Instagram</p>
                </div>
              </a>

              <a
                href="https://instagram.com/saimonbread"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-[#1a1213] border border-gray-200/80 dark:border-white/10 hover:border-[#e6a4a8] dark:hover:border-[#e83844]/50 transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-[#fff4f4] dark:bg-[#2a1416] text-[#c81d25] dark:text-[#ff8a92] border border-[#f5d0d2] dark:border-[#e53945]/35 flex items-center justify-center font-bold text-xs">
                  SB
                </div>
                <div>
                  <p className="text-xs font-bold text-[#1b1f2a] dark:text-white group-hover:text-[#c81d25] dark:group-hover:text-[#ff767d] transition">Saimon Bread</p>
                  <p className="text-[10.5px] text-gray-400 dark:text-gray-500">@saimonbread en Instagram</p>
                </div>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Bar en una sola fila equilibrada */}
        <div className="pt-6 border-t border-gray-200/80 dark:border-gray-800 flex flex-col lg:flex-row items-center justify-between gap-4 text-xs text-gray-500 dark:text-gray-400">
          <p className="text-center lg:text-left whitespace-nowrap">
            © 2026 <strong className="text-gray-800 dark:text-gray-200 font-semibold">Chazin Food</strong> · Medellín, Colombia
          </p>
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => setLegalModal({ open: true, tab: "terminos" })}
              className="text-xs font-medium inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-[#bf3742] dark:hover:text-white transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-gray-400" />
              <span>Términos y Condiciones</span>
            </button>
            <button
              type="button"
              onClick={() => setLegalModal({ open: true, tab: "datos" })}
              className="text-xs font-medium inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-[#bf3742] dark:hover:text-white transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-gray-400" />
              <span>Política de Datos</span>
            </button>
            <button
              type="button"
              onClick={() => setLegalModal({ open: true, tab: "licencia" })}
              className="text-xs font-medium inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-[#bf3742] dark:hover:text-white transition-colors cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5 text-gray-400" />
              <span>Licenciamiento</span>
            </button>
            <button
              type="button"
              onClick={() => setAyudaOpen(true)}
              className="text-xs font-medium inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-[#bf3742] dark:hover:text-white transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-gray-400" />
              <span>Ayuda en Línea</span>
            </button>
          </div>
        </div>
      </div>

      {legalModal.open && (
        <Suspense fallback={null}>
          <PoliticaDatosModal
            isOpen={legalModal.open}
            initialTab={legalModal.tab}
            onClose={() => setLegalModal((prev) => ({ ...prev, open: false }))}
          />
        </Suspense>
      )}

      {ayudaOpen && (
        <Suspense fallback={null}>
          <AyudaEnLineaModal
            isOpen={ayudaOpen}
            onClose={() => setAyudaOpen(false)}
            initialModule="tienda"
            audience="cliente"
          />
        </Suspense>
      )}
    </footer>
  );
}
export default ClienteFooter;

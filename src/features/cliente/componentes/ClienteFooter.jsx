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
    <footer className="w-full bg-gradient-to-b from-[#fff5f5] to-[#fdecec] dark:from-[#121a24] dark:to-[#111822] text-slate-700 dark:text-slate-200 border-t border-[#f5d4d4] dark:border-slate-800/80 mt-12 relative overflow-hidden transition-colors">
      {/* Background Decorative Ambient Pastel Glow */}
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-48 bg-[#efb1b3]/25 dark:bg-rose-500/10 blur-3xl pointer-events-none rounded-full" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-10">
          {/* Brand Info */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-3 group">
              <div className="w-12 h-12 rounded-2xl bg-white p-2 shadow-xs border border-[#f5d4d4] dark:border-slate-700 group-hover:scale-105 transition-transform flex items-center justify-center">
                <img src={logoImg} alt="Chazin Food" width="48" height="48" loading="lazy" decoding="async" className="w-full h-full object-contain" />
              </div>
              <div>
                <span className="text-xl font-black text-slate-800 dark:text-white tracking-tight flex items-center gap-1.5">
                  Chazin <span className="text-[#c95454] dark:text-[#eb9496]">Food</span>
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block">Sabor artesanal auténtico</span>
              </div>
            </Link>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Las mejores hamburguesas, perros calientes, salchipapas y comida rápida artesanal de Medellín. Calidad premium y frescura en cada mordisco.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <a
                href="https://instagram.com/chazinfood"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram Chazin Food"
                className="w-8 h-8 rounded-xl bg-white/90 dark:bg-slate-900 border border-[#f5d4d4] dark:border-slate-800 hover:border-[#c95454] hover:text-[#c95454] flex items-center justify-center text-slate-500 dark:text-slate-400 transition"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href="https://instagram.com/saimonbread"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram Saimon Bread"
                className="w-8 h-8 rounded-xl bg-white/90 dark:bg-slate-900 border border-[#f5d4d4] dark:border-slate-800 hover:border-[#c95454] hover:text-[#c95454] flex items-center justify-center text-slate-500 dark:text-slate-400 transition"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">@chazinfood • @saimonbread</span>
            </div>
          </div>

          {/* Horario de Atención */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#c95454]" /> Horario
            </h4>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex justify-between py-1 border-b border-[#f5d4d4]/70 dark:border-slate-800/60">
                <span>Lunes - Jueves:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">4:00 PM - 11:00 PM</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f5d4d4]/70 dark:border-slate-800/60">
                <span>Viernes - Sábado:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">4:00 PM - 12:00 AM</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Domingos y Festivos:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">4:00 PM - 11:00 PM</span>
              </div>
            </div>
          </div>

          {/* Contacto Oficial */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#c95454]" /> Contacto Directo
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#c95454] shrink-0 mt-0.5" />
                <span>Cl. 21 #80-21, Belén, Medellín, Antioquia</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <a
                  href="https://wa.me/573192028562"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-emerald-700 dark:hover:text-emerald-400 transition font-medium"
                >
                  +57 319 202 8562 (WhatsApp / Pedidos)
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#c95454] shrink-0" />
                <a
                  href="mailto:simonpaniagua2907@gmail.com"
                  className="hover:text-[#ad4242] dark:hover:text-rose-300 transition font-medium break-all"
                >
                  simonpaniagua2907@gmail.com
                </a>
              </li>
            </ul>
          </div>

          {/* Redes y Marcas Aliadas */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#c95454]" /> Nuestras Marcas
            </h4>
            <div className="space-y-2">
              <a
                href="https://instagram.com/chazinfood"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-2.5 rounded-xl bg-white/90 dark:bg-slate-900 border border-[#f5d4d4]/80 dark:border-slate-800 hover:border-[#c95454]/60 transition group shadow-2xs"
              >
                <div className="w-8 h-8 rounded-lg bg-[#fff5f5] dark:bg-rose-950/50 text-[#c95454] dark:text-rose-300 border border-[#f5d4d4] dark:border-rose-800/40 flex items-center justify-center font-bold text-xs">
                  CF
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white group-hover:text-[#ad4242] dark:group-hover:text-rose-300 transition">Chazin Food</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">@chazinfood en Instagram</p>
                </div>
              </a>

              <a
                href="https://instagram.com/saimonbread"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-2.5 rounded-xl bg-white/90 dark:bg-slate-900 border border-[#f5d4d4]/80 dark:border-slate-800 hover:border-[#c95454]/60 transition group shadow-2xs"
              >
                <div className="w-8 h-8 rounded-lg bg-[#fff5f5] dark:bg-rose-950/50 text-[#c95454] dark:text-rose-300 border border-[#f5d4d4] dark:border-rose-800/40 flex items-center justify-center font-bold text-xs">
                  SB
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white group-hover:text-[#ad4242] dark:group-hover:text-rose-300 transition">Saimon Bread</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">@saimonbread en Instagram</p>
                </div>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-7 border-t border-[#f5d4d4]/80 dark:border-slate-800/80 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p className="text-center md:text-left">
            © 2026 <strong className="text-slate-700 dark:text-slate-300 font-semibold">Chazin Food</strong>. Todos los derechos reservados.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setLegalModal({ open: true, tab: "terminos" })}
              className="inline-flex items-center gap-1 hover:text-[#ad4242] dark:hover:text-white transition-colors underline underline-offset-2 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#c95454]" />
              <span>Términos y Condiciones</span>
            </button>
            <span className="hidden sm:inline text-[#efb1b3]">•</span>
            <button
              type="button"
              onClick={() => setLegalModal({ open: true, tab: "datos" })}
              className="inline-flex items-center gap-1 hover:text-[#ad4242] dark:hover:text-white transition-colors underline underline-offset-2 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#c95454]" />
              <span>Tratamiento y Política de Datos</span>
            </button>
            <span className="hidden sm:inline text-[#efb1b3]">•</span>
            <button
              type="button"
              onClick={() => setLegalModal({ open: true, tab: "licencia" })}
              className="inline-flex items-center gap-1 hover:text-[#ad4242] dark:hover:text-white transition-colors underline underline-offset-2 cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5 text-[#c95454]" />
              <span>Licenciamiento</span>
            </button>
            <span className="hidden sm:inline text-[#efb1b3]">•</span>
            <button
              type="button"
              onClick={() => setAyudaOpen(true)}
              className="inline-flex items-center gap-1 hover:text-[#ad4242] dark:hover:text-white transition-colors underline underline-offset-2 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#c95454]" />
              <span>Ayuda en Línea</span>
            </button>
            <span className="hidden sm:inline text-[#efb1b3]">•</span>
            <span>Medellín, Colombia</span>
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

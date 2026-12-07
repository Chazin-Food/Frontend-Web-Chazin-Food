import React from "react";
import { Minus, Plus, ShoppingCart, Trash2, X, ChefHat, Pencil } from "lucide-react";

export function Cart({
  cart,
  increment,
  decrement,
  setItemObservacion,
  onEditItem = null,
  submitOrder,
  onOpenCheckout = null,
  loading,
  subtotal,
  descuento,
  total,
  onClose = null
}) {
  const isEmpty = cart.length === 0;
  const totalUnits = cart.reduce((sum, it) => sum + (Number(it.cantidad) || 1), 0);

  const handleProceed = () => {
    if (onOpenCheckout) {
      if (onClose) onClose();
      onOpenCheckout();
    } else {
      submitOrder();
    }
  };

  return (
    <div className="flex h-full flex-col rounded-[24px] border border-[#e7eaee] dark:border-gray-800 bg-[#f6f7f9] dark:bg-gray-900/70 p-4 sm:p-5 shadow-sm transition-colors">
      <div className="mb-4 pb-3 border-b border-gray-200/80 dark:border-gray-800 flex items-center justify-between gap-2">
        <div>
          <p className="text-[0.65rem] uppercase tracking-[0.2em] font-bold text-[#7a8698] dark:text-gray-400">PEDIDO EN CURSO</p>
          <div className="flex items-center gap-2 mt-0.5">
            <h3 className="text-xl font-black text-[#1f2d3d] dark:text-gray-100">Carrito</h3>
            {!isEmpty && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[11px] font-extrabold tabular-nums">
                {cart.length} {cart.length === 1 ? "ítem" : "ítems"} · {totalUnits} und.
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-700 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fef2f2] dark:bg-red-900/30 text-[#d2414c] dark:text-red-400">
            <ShoppingCart className="h-4 w-4" />
          </div>
        </div>
      </div>

      {isEmpty ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-[20px] border-2 border-dashed border-[#dbe3ed] dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-12 text-center text-[#75859a] dark:text-gray-400 min-h-[260px]">
          <ShoppingCart className="mb-2 h-10 w-10 text-[#bfcad7] dark:text-gray-600" />
          <p className="text-sm font-bold text-[#445366] dark:text-gray-200">Carrito vacío</p>
          <p className="mt-1 text-xs text-[#7a8698] dark:text-gray-400 leading-tight">Agrega productos para comenzar la venta</p>
        </div>
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto pr-1 max-h-[520px]">
          {cart.map((it, idx) => {
            const additionsUnit = (it.adiciones || []).reduce(
              (s, a) => s + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
              0
            );
            const baseUnit = Number(it.precio) || 0;
            const unitPrice = baseUnit + additionsUnit;
            const lineTotal = unitPrice * (Number(it.cantidad) || 1);

            return (
              <div key={`${it.productoId}-${it.varianteId}-${idx}`} className="rounded-[20px] border border-[#e4e9f0] dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-2xs space-y-2.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 tabular-nums">
                        #{idx + 1}
                      </span>
                      <div className="text-xs sm:text-sm font-extrabold text-[#1e2b39] dark:text-gray-100 line-clamp-2 leading-snug">
                        {it.nombre}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] tabular-nums">
                      <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-semibold">
                        Base: ${baseUnit.toLocaleString("es-CO")}
                      </span>
                      {additionsUnit > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                          + Extras: ${additionsUnit.toLocaleString("es-CO")}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => decrement(idx)}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-[#fef2f2] dark:bg-red-900/30 text-[#d2414c] dark:text-red-400 transition hover:bg-[#fde7e7] dark:hover:bg-red-900/50 shrink-0 cursor-pointer"
                    aria-label="Eliminar producto"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {Array.isArray(it.adiciones) && it.adiciones.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {it.adiciones.map((adicion, i) => {
                      const adName = typeof adicion === "object" ? (adicion.nombre || adicion.nombreAdicion || "Adición") : String(adicion);
                      const adQty = typeof adicion === "object" && Number(adicion.cantidad) > 1 ? `${adicion.cantidad}x ` : "";
                      const adPrice = typeof adicion === "object" ? (Number(adicion.precio || 0) * (Number(adicion.cantidad) || 1)) : 0;
                      return (
                        <span
                          key={`${typeof adicion === 'object' ? (adicion.idAdicion || adicion.id || i) : i}-${i}`}
                          className="rounded-full bg-[#fef2f2] dark:bg-red-950/40 border border-red-100 dark:border-red-900/50 px-2 py-0.5 text-[10px] font-semibold text-[#d2414c] dark:text-red-300 flex items-center gap-1"
                        >
                          <span>+{adQty}{adName}</span>
                          {adPrice > 0 && (
                            <span className="opacity-75">(${adPrice.toLocaleString("es-CO")})</span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Fila Inferior: Stepper a la izquierda y Precios Apilados a la derecha */}
                <div className="mt-2.5 flex items-center justify-between gap-2 pt-1 border-t border-gray-100 dark:border-gray-800/60">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e9edf3] dark:border-gray-700 bg-[#f7fafc] dark:bg-gray-800 px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() => decrement(idx)}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white dark:bg-gray-700 text-[#1f2d3d] dark:text-gray-100 shadow-sm text-xs cursor-pointer active:scale-95"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[18px] text-center text-xs font-bold text-[#1f2d3d] dark:text-gray-100 font-mono">{it.cantidad || 1}</span>
                    <button
                      type="button"
                      onClick={() => increment(idx)}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-[#d2414c] text-white shadow-sm text-xs cursor-pointer active:scale-95"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  {/* Columna de precios apilados con precio unitario explícito */}
                  <div className="flex flex-col items-end text-right font-mono tabular-nums shrink-0">
                    <div className="text-[10.5px] text-gray-500 dark:text-gray-400 font-medium">
                      Unit: <span className="font-bold text-gray-700 dark:text-gray-200">${unitPrice.toLocaleString("es-CO")}</span>
                    </div>
                    {(it.cantidad || 1) > 1 && (
                      <div className="text-[9.5px] text-gray-400 dark:text-gray-500">
                        {it.cantidad} × ${unitPrice.toLocaleString("es-CO")}
                      </div>
                    )}
                    <div className="text-xs sm:text-sm font-black text-[#d2414c] dark:text-red-400 tracking-tight">
                      ${lineTotal.toLocaleString("es-CO")}
                    </div>
                  </div>
                </div>

                {it.observacion && (
                  <div className="mt-1.5 px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 text-[10.5px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <ChefHat className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="truncate">{it.observacion}</span>
                  </div>
                )}

                <div className="mt-2 space-y-1.5">
                  {onEditItem && (
                    <button
                      type="button"
                      onClick={() => onEditItem(idx)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Editar toppings / adiciones</span>
                    </button>
                  )}
                  <input
                    placeholder="Instrucción de cocina..."
                    className="w-full rounded-lg border border-[#e2e8f0] dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800 px-2.5 py-1 text-xs text-[#29384d] dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 outline-none transition focus:border-[#d2414c]"
                    value={it.observacion || ""}
                    onChange={(e) => setItemObservacion(idx, e.target.value)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Resumen de totales apilado verticalmente */}
      <div className="mt-3 rounded-[18px] bg-white dark:bg-gray-900 p-3 shadow-sm border border-[#edf1f5] dark:border-gray-800 font-mono">
        <div className="flex items-center justify-between text-xs text-[#647489] dark:text-gray-400">
          <span className="font-sans">Subtotal</span>
          <span className="font-bold text-[#1e2b39] dark:text-gray-100 tabular-nums">${Number(subtotal || 0).toLocaleString("es-CO")}</span>
        </div>
        {Number(descuento) > 0 && (
          <div className="mt-1.5 flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
            <span className="font-sans">Descuento</span>
            <span className="font-bold tabular-nums">-${Number(descuento || 0).toLocaleString("es-CO")}</span>
          </div>
        )}
        <div className="mt-2.5 flex items-center justify-between border-t border-[#edf1f5] dark:border-gray-800 pt-2 text-sm font-black text-[#1e2b39] dark:text-gray-100">
          <span className="font-sans">Total</span>
          <span className="text-[#d2414c] dark:text-red-400 tabular-nums text-base">${Number(total || 0).toLocaleString("es-CO")}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleProceed}
        disabled={loading || isEmpty}
        title={isEmpty ? "Agregue al menos un producto a la comanda para continuar" : "Finalizar y cobrar pedido"}
        className="mt-3 w-full rounded-[16px] bg-[#d2414c] hover:bg-[#e04545] px-4 py-3 text-xs sm:text-sm font-black text-white shadow-[0_8px_18px_rgba(240,84,84,0.25)] transition disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer active:scale-98"
      >
        {loading ? "Procesando..." : "Finalizar Pedido"}
      </button>
      {isEmpty && (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 text-center mt-1.5 font-medium">
          Selecciona productos del menú para habilitar el cobro
        </p>
      )}
    </div>
  );
}

export default Cart;

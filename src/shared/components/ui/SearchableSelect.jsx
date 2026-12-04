import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { Search, ChevronDown, Check, X } from "lucide-react";

function normalizeSearchText(str = "") {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Combobox buscable y escalable para catálogos extensos (20, 50, 200+ ítems) y variantes.
 * Renderiza el menú mediante portal posicionado dinámicamente (con auto-flip superior/inferior)
 * para no cortarse jamás dentro de modales o contenedores con scroll.
 */
export function SearchableSelect({
  value = "Todos",
  onChange,
  options = [], // Array<string | { value: string, label: string, group?: string, badge?: string }>
  allOptionValue = "Todos",
  allOptionLabel = "Todos",
  allOptionBadge = "",
  placeholder = "Seleccionar...",
  searchPlaceholder = "Buscar...",
  emptyMessage = "No se encontraron coincidencias",
  showGroupHeaders = true,
  showClearButton = true,
  minSearchItems = 0,
  className = "",
  triggerClassName = "",
  ariaLabel
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [popoverStyle, setPopoverStyle] = useState(null);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const normalizedOptions = useMemo(() => {
    return (Array.isArray(options) ? options : []).map((opt) => {
      if (typeof opt === "string") {
        return { value: opt, label: opt, group: "", badge: "" };
      }
      return {
        value: String(opt?.value ?? ""),
        label: String(opt?.label ?? opt?.value ?? ""),
        group: String(opt?.group ?? ""),
        badge: opt?.badge ? String(opt.badge) : ""
      };
    });
  }, [options]);

  const showSearchInput = normalizedOptions.length >= minSearchItems;

  const filteredOptions = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) return normalizedOptions;
    const tokens = q.split(" ").filter(Boolean);
    return normalizedOptions.filter((opt) => {
      const hay = normalizeSearchText(`${opt.label} ${opt.group} ${opt.badge}`);
      return tokens.every((t) => hay.includes(t));
    });
  }, [normalizedOptions, query]);

  // Agrupación limpia manteniendo el orden original de grupos
  const groupedData = useMemo(() => {
    const hasGroups = showGroupHeaders && filteredOptions.some((o) => o.group);
    if (!hasGroups) {
      return { grouped: false, groups: [{ name: "", items: filteredOptions }] };
    }
    const map = new Map();
    filteredOptions.forEach((opt) => {
      const g = opt.group || "Otros";
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(opt);
    });
    return {
      grouped: true,
      groups: Array.from(map.entries()).map(([name, items]) => ({ name, items }))
    };
  }, [filteredOptions, showGroupHeaders]);

  // Lista plana de ítems navegables por teclado (incluye opción por defecto al inicio si no hay búsqueda activa)
  const flatItems = useMemo(() => {
    const items = [];
    if (!query.trim()) {
      items.push({ value: allOptionValue, label: allOptionLabel, badge: allOptionBadge, isAll: true });
    }
    groupedData.groups.forEach((g) => {
      g.items.forEach((it) => items.push(it));
    });
    return items;
  }, [groupedData, query, allOptionValue, allOptionLabel, allOptionBadge]);

  const updatePopoverPosition = useCallback(() => {
    if (!triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const desiredWidth = Math.min(Math.max(rect.width, 260), viewportW - 24);
    const left = Math.max(12, Math.min(rect.left, viewportW - desiredWidth - 12));
    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 270 && spaceAbove > spaceBelow;

    if (openUpward) {
      setPopoverStyle({
        position: "fixed",
        left: `${left}px`,
        bottom: `${viewportH - rect.top + 6}px`,
        width: `${desiredWidth}px`,
        zIndex: 9999
      });
    } else {
      setPopoverStyle({
        position: "fixed",
        left: `${left}px`,
        top: `${rect.bottom + 6}px`,
        width: `${desiredWidth}px`,
        zIndex: 9999
      });
    }
  }, []);

  // Posicionar popover y cerrar al hacer clic fuera
  useEffect(() => {
    if (!open) return;
    updatePopoverPosition();

    const handleOutside = (e) => {
      const inTrigger = containerRef.current && containerRef.current.contains(e.target);
      const inPopover = popoverRef.current && popoverRef.current.contains(e.target);
      if (!inTrigger && !inPopover) {
        setOpen(false);
      }
    };
    const handleViewportChange = (e) => {
      if (popoverRef.current && e?.target && popoverRef.current.contains(e.target)) {
        return;
      }
      updatePopoverPosition();
    };

    const handleEscapeCapture = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside, { passive: true });
    document.addEventListener("keydown", handleEscapeCapture, true);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleEscapeCapture, true);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, updatePopoverPosition]);

  // Enfocar buscador al abrir
  useEffect(() => {
    if (open) {
      setQuery("");
      setHighlightedIdx(-1);
      if (showSearchInput) {
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    }
  }, [open, showSearchInput]);

  const selectedObj = normalizedOptions.find((o) => o.value === value);
  const isAllSelected = value === allOptionValue || (!value && allOptionValue === "");
  const triggerText = isAllSelected ? allOptionLabel : (selectedObj?.label || value || placeholder);
  const triggerBadge = isAllSelected ? allOptionBadge : (selectedObj?.badge || "");

  const handleSelect = (nextVal) => {
    onChange?.(nextVal);
    setOpen(false);
    setQuery("");
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIdx((prev) => (flatItems.length === 0 ? -1 : (prev + 1) % flatItems.length));
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        flatItems.length === 0 ? -1 : (prev - 1 + flatItems.length) % flatItems.length
      );
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (highlightedIdx >= 0 && flatItems[highlightedIdx]) {
        handleSelect(flatItems[highlightedIdx].value);
      } else if (flatItems.length === 1) {
        handleSelect(flatItems[0].value);
      }
    }
  };

  // Mantener visible el ítem resaltado con teclado
  useEffect(() => {
    if (!open || highlightedIdx < 0 || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-opt-idx="${highlightedIdx}"]`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIdx, open]);

  let flatCursor = !query.trim() ? 1 : 0;

  const popoverNode =
    open && popoverStyle ? (
      <div
        ref={popoverRef}
        style={popoverStyle}
        onKeyDown={handleKeyDown}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Barra de búsqueda interna */}
        {showSearchInput && (
          <div className="p-2 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIdx(0);
                }}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 focus:border-[#d2414c] rounded-xl text-xs font-medium text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none transition"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setHighlightedIdx(-1);
                    inputRef.current?.focus();
                  }}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between px-1 pt-1.5 text-[10.5px] font-semibold text-gray-400 dark:text-gray-500">
              <span>
                {query.trim()
                  ? `${filteredOptions.length} de ${normalizedOptions.length} coincidencias`
                  : `${normalizedOptions.length} opciones disponibles`}
              </span>
              <span className="hidden sm:inline">↑↓ · Enter</span>
            </div>
          </div>
        )}

        {/* Lista scrolleable con altura controlada */}
        <div
          ref={listRef}
          role="listbox"
          className="max-h-60 overflow-y-auto p-1.5 space-y-0.5 custom-modal-scrollbar"
        >
          {/* Opción por defecto / "Todos" siempre accesible al inicio */}
          {!query.trim() && (
            <button
              type="button"
              role="option"
              aria-selected={isAllSelected}
              data-opt-idx={0}
              onClick={() => handleSelect(allOptionValue)}
              onMouseEnter={() => setHighlightedIdx(0)}
              className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                isAllSelected
                  ? "bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 font-bold"
                  : highlightedIdx === 0
                    ? "bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white font-semibold"
                    : "text-gray-700 dark:text-gray-200 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 font-semibold"
              }`}
            >
              <span className="truncate">{allOptionLabel}</span>
              <span className="flex items-center gap-1.5 shrink-0">
                {allOptionBadge && (
                  <span className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-500 dark:text-gray-400 tabular-nums">
                    {allOptionBadge}
                  </span>
                )}
                {isAllSelected && <Check className="w-3.5 h-3.5 text-[#d2414c] shrink-0" />}
              </span>
            </button>
          )}

          {filteredOptions.length === 0 ? (
            <div className="py-6 px-3 text-center text-xs text-gray-400 dark:text-gray-500 font-medium">
              {emptyMessage}
            </div>
          ) : (
            groupedData.groups.map((group) => (
              <div key={group.name || "__default__"} className="pt-1 first:pt-0">
                {groupedData.grouped && group.name && (
                  <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-gray-400 dark:text-gray-500 flex items-center justify-between">
                    <span>{group.name}</span>
                    <span className="tabular-nums">{group.items.length}</span>
                  </div>
                )}

                {group.items.map((opt) => {
                  const itemIdx = flatCursor++;
                  const isSelected = value === opt.value;
                  const isHighlighted = highlightedIdx === itemIdx;

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-opt-idx={itemIdx}
                      onClick={() => handleSelect(opt.value)}
                      onMouseEnter={() => setHighlightedIdx(itemIdx)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                        isSelected
                          ? "bg-[#fff7f7] dark:bg-rose-950/50 text-[#bf3742] dark:text-rose-200 font-bold"
                          : isHighlighted
                            ? "bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white font-medium"
                            : "text-gray-700 dark:text-gray-200 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 font-medium"
                      }`}
                    >
                      <span className="leading-snug break-words">{opt.label}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {opt.badge && (
                          <span className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 tabular-nums whitespace-nowrap">
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#d2414c]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    ) : null;

  return (
    <div ref={containerRef} className={`relative w-full ${className}`} onKeyDown={handleKeyDown}>
      {/* Trigger button */}
      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={ariaLabel || placeholder}
          onClick={() => setOpen((v) => !v)}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-gray-900 border rounded-xl text-xs text-left transition cursor-pointer ${
            open
              ? "border-[#d2414c] ring-2 ring-[#d2414c]/20"
              : !isAllSelected
                ? "border-[#fbdce0] dark:border-rose-800/70 bg-[#fff7f7]/70 dark:bg-rose-950/25"
                : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
          } ${triggerClassName}`}
        >
          <span className="flex items-center gap-1.5 min-w-0 flex-1">
            <span
              className={`truncate font-semibold ${
                !isAllSelected
                  ? "text-[#bf3742] dark:text-rose-200"
                  : "text-gray-800 dark:text-gray-100"
              }`}
              title={triggerText}
            >
              {triggerText}
            </span>
            {triggerBadge && (
              <span className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 tabular-nums shrink-0">
                {triggerBadge}
              </span>
            )}
          </span>

          <span className="flex items-center gap-1 shrink-0">
            {showClearButton && !isAllSelected && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Limpiar selección"
                title="Restablecer"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect(allOptionValue);
                }}
                className="p-0.5 rounded-full text-gray-400 hover:text-[#d2414c] hover:bg-rose-100/70 dark:hover:bg-rose-950/60 transition"
              >
                <X className="w-3.5 h-3.5" />
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-gray-400 transition-transform duration-150 ${
                open ? "rotate-180 text-[#d2414c]" : ""
              }`}
            />
          </span>
        </button>
      </div>

      {/* Popover montado en document.body mediante Portal */}
      {popoverNode && typeof document !== "undefined" ? createPortal(popoverNode, document.body) : popoverNode}
    </div>
  );
}

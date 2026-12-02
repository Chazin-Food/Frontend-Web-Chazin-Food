import { useState, useEffect, useRef, useMemo } from "react";
import {
  X, Zap, Tag, Search, Trash2, CalendarClock, Sparkles, UploadCloud, Loader2,
  Utensils, CupSoda, Plus, Minus, Check, Flame, Crown, ChevronRight, ChevronLeft,
  Image as ImageIcon, Clock, Gift, CheckCircle2, Percent, Rocket, Link,
  AlertCircle, Calendar, ArrowRight, ExternalLink, Eye, HelpCircle, Layers,
  ChevronDown, Info, ShieldCheck, RotateCcw
} from "lucide-react";
import { eventosService } from "../../servicios/eventosService";
import { ModalOrPageView } from "@/shared/components/ui/PageViewShell";
import { categoriaProductosService } from "../../servicios/categoriaProductosService";
import { NumberInput } from "@/shared/components/ui/NumberInput";
import { FichaTecnicaProducto } from "@/features/fichas-tecnicas/componentes/FichaTecnicaProducto";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { adicionesService } from "@/features/compras/servicios/adicionesService";
import { productosService } from "@/features/ventas/servicios/productosService";
import { uploadImageToCloudinary } from "@/shared/servicios/cloudinaryService";
import { getAdditionEmoji, stripEmojis, isDummyOrBaseVariant, parseEventoInsumos, formatEventoToppingsText } from "@/shared/utils/foodEmojiUtils";
import { validateTexto, validateNumeroPositivo, validateRequerido, validatePorcentaje } from "@/shared/utils/validationUtils";
import { matchesSmartSearch } from "@/shared/utils/searchUtils";
import { resolveRecetaUnidadYCantidad, normalizeUnidadMedida } from "@/features/fichas-tecnicas/utils/costoUtils";
import {
  FoodIcon,
  AVAILABLE_FOOD_SLUGS,
  StreamlineFlame,
  StreamlineBolt,
  StreamlineDiscountTicket,
  StreamlineDoubleBurger,
  StreamlineGiftBox,
  StreamlineCrown,
  StreamlineCalendarCheck,
  StreamlinePartyPopper,
  StreamlineRocket,
  StreamlineTag,
  IconLightningBolt,
  IconBaconStrip
} from "@/shared/components/ui/FoodIcon";
import { useNotifications } from "@/shared/hooks/useNotifications";

const TIPO_EVENTO_OPTIONS = [
  { value: "2x1 / Combo Especial", icon: StreamlineDoubleBurger, defaultIcon: "2x1", label: "Promoción 2x1", badge: "2X1", desc: "Lleva 2 unidades al precio de 1", color: "from-[#881337] to-[#9F1239]" },
  { value: "Descuento", icon: StreamlineDiscountTicket, defaultIcon: "discount", label: "Descuento %", badge: "% OFF", desc: "Rebaja porcentual sobre el precio de carta", color: "from-emerald-600 to-teal-700" },
  { value: "Promoción Precio", icon: StreamlineTag, defaultIcon: "tag", label: "Precio Especial", badge: "OFERTA", desc: "Precio promocional fijo y rebajado", color: "from-[#9F1239] to-[#D9383A]" },
  { value: "Añadir Insumos", icon: IconBaconStrip, defaultIcon: "bacon", label: "Topping Extra", badge: "GRATIS", desc: "Topping o ingrediente de cortesía sin costo", color: "from-purple-600 to-indigo-700" },
  { value: "Edición Especial", icon: StreamlineCrown, defaultIcon: "crown", label: "Edición Especial", badge: "FESTIVAL", desc: "Campaña gastronómica o temporada exclusiva", color: "from-[#0F172A] to-[#881337]" },
  { value: "Hora Feliz / Oferta Relámpago", icon: IconLightningBolt, defaultIcon: "flash", label: "Oferta Relámpago", badge: "FLASH", desc: "Promoción express por tiempo limitado", color: "from-[#B91C1C] to-[#881337]" }
];

const PROD_EVENT_TYPES = [
  { value: "EDICION_LIMITADA", label: "Edición Limitada", icon: StreamlineFlame, defaultIcon: "fire", desc: "Platillo festivalero exclusivo y conmemorativo", activeCls: "border-[#9F1239] bg-rose-50 dark:bg-rose-950/45 text-[#881337] dark:text-rose-200 ring-2 ring-[#9F1239]/35" },
  { value: "COMBO_ESPECIAL", label: "Combo Festivo", icon: StreamlineGiftBox, defaultIcon: "gift", desc: "Platillo principal + acompañamiento + bebida", activeCls: "border-[#881337] bg-rose-50 dark:bg-rose-950/45 text-[#881337] dark:text-rose-200 ring-2 ring-[#881337]/35" },
  { value: "PROMOCION_2X1", label: "Promoción 2x1", icon: StreamlineDoubleBurger, defaultIcon: "2x1", desc: "Lleva 2 unidades pagando el precio de 1", activeCls: "border-rose-600 bg-rose-50 dark:bg-rose-950/45 text-rose-900 dark:text-rose-200 ring-2 ring-rose-500/35" },
  { value: "DESCUENTO", label: "Precio Rebajado", icon: StreamlineDiscountTicket, defaultIcon: "discount", desc: "Descuento directo sobre su precio de carta", activeCls: "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-400/40" }
];

const BADGES_GASTRONOMICOS = [
  "Edición Festival",
  "Recomendado del Chef",
  "Picante Gourmet",
  "Plato Estrella",
  "Opción Veggie",
  "Extra Queso"
];

const QUICK_DISCOUNTS = [10, 15, 20, 25, 30, 50];

const normalizeTipoEvento = (raw) => {
  if (!raw) return "2x1 / Combo Especial";
  const low = String(raw).toLowerCase().trim();
  if (low.includes("2x1") || low.includes("dos por uno")) return "2x1 / Combo Especial";
  if (low.includes("combo")) return "2x1 / Combo Especial";
  if (low.includes("descuento") || low.includes("discount") || low.includes("%")) return "Descuento";
  if (low.includes("hora feliz") || low.includes("flash") || low.includes("relampago") || low.includes("relámpago")) return "Hora Feliz / Oferta Relámpago";
  if (low.includes("precio")) return "Promoción Precio";
  if (low.includes("insumo") || low.includes("topping") || low.includes("cortesia") || low.includes("cortesía")) return "Añadir Insumos";
  if (low.includes("edicion") || low.includes("edición") || low.includes("festival") || low.includes("limitada")) return "Edición Especial";
  return "2x1 / Combo Especial";
};

export function CrearEventoModal({ isOpen, onClose, producto, onCreated, eventoToEdit = null, asPageView = false }) {
  const { success, warning: notifyWarning, error: notifyError } = useNotifications();
  const isEditing = Boolean(eventoToEdit);
  const currentProducto = producto || eventoToEdit?.producto || null;

  // Modo Principal: Vincular existentes (false) vs Crear platillo nuevo (true)
  const [modoCrearProducto, setModoCrearProducto] = useState(false);

  // Stepper activo (1, 2 o 3)
  const [activeStep, setActiveStep] = useState(1);

  // Estados Campaña / Evento
  const [tipoEvento, setTipoEvento] = useState("2x1 / Combo Especial");
  const [icono, setIcono] = useState("fire");
  const [isTemporal, setIsTemporal] = useState(false);
  const [nombreEvento, setNombreEvento] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [eventoImagen, setEventoImagen] = useState("");

  // Estados para Beneficio / Descuento / Precio Especial
  const [descuento, setDescuento] = useState("");
  const [nuevoPrecio, setNuevoPrecio] = useState("");
  const [accion, setAccion] = useState("Agregar");
  const [insumoSearch, setInsumoSearch] = useState("");
  const [insumosBD, setInsumosBD] = useState([]);
  const [filteredInsumos, setFilteredInsumos] = useState([]);
  const [showInsumoDropdown, setShowInsumoDropdown] = useState(false);
  const [insumosSeleccionados, setInsumosSeleccionados] = useState([]);

  // Estados para Eventos Globales (Múltiples Productos)
  const [productoSearch, setProductoSearch] = useState("");
  const [productosBD, setProductosBD] = useState([]);
  const [filteredProductos, setFilteredProductos] = useState([]);
  const [showProductoDropdown, setShowProductoDropdown] = useState(false);
  const [productosSeleccionados, setProductosSeleccionados] = useState([]);
  const [selectedCategoriaFilter, setSelectedCategoriaFilter] = useState("TODAS");
  const [fichasBaseByProdMap, setFichasBaseByProdMap] = useState({});
  const [variantesEventoPorProd, setVariantesEventoPorProd] = useState({});
  const [variantExtraInsumoSearch, setVariantExtraInsumoSearch] = useState({});

  // Estados para Crear Producto Nuevo de Evento
  const [prodNombre, setProdNombre] = useState("");
  const [prodCategoria, setProdCategoria] = useState(3);
  const [prodPrecioRegular, setProdPrecioRegular] = useState("");
  const [prodPrecioEvento, setProdPrecioEvento] = useState("");
  const [prodDescripcion, setProdDescripcion] = useState("");
  const [prodImagen, setProdImagen] = useState("");
  const [categoriasBD, setCategoriasBD] = useState([]);
  const [prodTipoEvento, setProdTipoEvento] = useState("EDICION_LIMITADA");
  const [prodEstadoInicial, setProdEstadoInicial] = useState("Activo");
  const [prodRendimiento, setProdRendimiento] = useState("1 porción");
  const [prodVigenciaTipo, setProdVigenciaTipo] = useState("temporal");
  const [prodEtiquetas, setProdEtiquetas] = useState(["Edición Festival"]);
  const [prodDestacadoWeb, setProdDestacadoWeb] = useState(true);
  const [prodFichaTecnica, setProdFichaTecnica] = useState(null);
  const [prodVariantes, setProdVariantes] = useState([]);
  const [todasAdiciones, setTodasAdiciones] = useState([]);
  const [adicionSearch, setAdicionSearch] = useState("");
  const [comboModoBebidas, setComboModoBebidas] = useState("todas"); // 'todas' | 'especificas'
  const [adicionesSeleccionadas, setAdicionesSeleccionadas] = useState([]);
  const [adicionesSearch, setAdicionesSearch] = useState("");
  const [todasBebidas, setTodasBebidas] = useState([]);
  const [comboSearch, setComboSearch] = useState("");
  const [filtroCatCombo, setFiltroCatCombo] = useState("todas");
  const [configCombo, setConfigCombo] = useState({ esCombo: false, cantidadBebidas: 1, bebidasPermitidas: [], productosAsociados: [] });
  const [tieneCortesia, setTieneCortesia] = useState(false);
  const [toppingCortesia, setToppingCortesia] = useState({ idInsumo: "", nombre: "", cantidad: 1, unidadMedida: "und" });

  // Subida de Imagen
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const fileInputRef = useRef(null);
  const [showManualUrl, setShowManualUrl] = useState(false);

  // Estados de Proceso y Validación
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);

  // Inicialización y Carga de Datos
  useEffect(() => {
    if (!isOpen) return;

    setActiveStep(eventoToEdit ? 3 : 1);
    setFormErrors({});
    setTouched({});
    setSubmitted(false);
    setVariantesEventoPorProd({});
    setVariantExtraInsumoSearch({});

    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const future = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
    const localFuture = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, "0")}-${String(future.getDate()).padStart(2, "0")}`;

    if (eventoToEdit) {
      setModoCrearProducto(false);
      setTipoEvento(normalizeTipoEvento(eventoToEdit.tipoEvento));
      setIcono(eventoToEdit.icono || "fire");
      setIsTemporal(Boolean(eventoToEdit.fechaFin));
      setNombreEvento(stripEmojis(eventoToEdit.nombreEvento || eventoToEdit.nombre || ""));
      setDescripcion(stripEmojis(eventoToEdit.descripcion || ""));
      setFechaInicio(eventoToEdit.fechaInicio ? String(eventoToEdit.fechaInicio).split("T")[0] : localToday);
      setFechaFin(eventoToEdit.fechaFin ? String(eventoToEdit.fechaFin).split("T")[0] : localFuture);
      setNuevoPrecio(eventoToEdit.nuevoPrecio != null ? String(eventoToEdit.nuevoPrecio) : "");
      setDescuento(eventoToEdit.descuento != null ? String(eventoToEdit.descuento) : "");

      const parsedInsumos = parseEventoInsumos(eventoToEdit);
      setInsumosSeleccionados(parsedInsumos);

      let parsedProds = [];
      try {
        if (Array.isArray(eventoToEdit.productosAsociados)) {
          parsedProds = eventoToEdit.productosAsociados;
        } else if (typeof eventoToEdit.productosAsociados === "string" && eventoToEdit.productosAsociados.trim()) {
          const tmp = JSON.parse(eventoToEdit.productosAsociados);
          parsedProds = Array.isArray(tmp) ? tmp : [];
        } else if (Array.isArray(eventoToEdit.productos)) {
          parsedProds = eventoToEdit.productos;
        }
      } catch (e) {
        parsedProds = [];
      }

      const fallbackProd = currentProducto || eventoToEdit.producto || null;
      parsedProds = parsedProds
        .filter((item) => item && (item.id || item.idProducto))
        .map((item) => {
          const pid = Number(item.id || item.idProducto);
          const isFallbackMatch = fallbackProd && Number(fallbackProd.id || fallbackProd.idProducto) === pid;
          return {
            id: pid,
            idProducto: pid,
            nombre: item.nombre || (isFallbackMatch ? fallbackProd.nombre : `Producto #${pid}`),
            precioBase: Number(item.precioBase ?? item.precio ?? (isFallbackMatch ? fallbackProd.precio : 0)),
            nuevoPrecio: item.nuevoPrecio != null ? String(item.nuevoPrecio) : (eventoToEdit.nuevoPrecio != null ? String(eventoToEdit.nuevoPrecio) : ""),
            descuento: item.descuento != null ? String(item.descuento) : (eventoToEdit.descuento != null ? String(eventoToEdit.descuento) : "")
          };
        });

      if (parsedProds.length === 0 && (eventoToEdit.idProducto || fallbackProd)) {
        const pid = Number(eventoToEdit.idProducto || fallbackProd?.id || fallbackProd?.idProducto || 0);
        if (pid > 0) {
          parsedProds = [{
            id: pid,
            idProducto: pid,
            nombre: fallbackProd?.nombre || "Producto Principal",
            precioBase: Number(fallbackProd?.precio || 0),
            nuevoPrecio: eventoToEdit.nuevoPrecio != null ? String(eventoToEdit.nuevoPrecio) : "",
            descuento: eventoToEdit.descuento != null ? String(eventoToEdit.descuento) : ""
          }];
        }
      }
      setProductosSeleccionados(parsedProds);

      const existingImg = eventoToEdit.imagen || fallbackProd?.imagen || "";
      setEventoImagen(existingImg);
      setImagePreviewUrl(existingImg);
    } else {
      setModoCrearProducto(false);
      setTipoEvento("2x1 / Combo Especial");
      setIcono("fire");
      setIsTemporal(false);
      setNombreEvento(currentProducto ? `Especial: ${currentProducto.nombre}` : "");
      setDescripcion(currentProducto ? `¡Aprovecha esta promoción exclusiva por tiempo limitado en ${currentProducto.nombre}!` : "");
      setFechaInicio(localToday);
      setFechaFin(localFuture);
      setNuevoPrecio("");
      setDescuento("15");
      setInsumosSeleccionados([]);
      setEventoImagen(currentProducto?.imagen || "");
      setImagePreviewUrl(currentProducto?.imagen || "");

      // Si viene un producto específico, preseleccionarlo
      if (currentProducto) {
        setProductosSeleccionados([{
          id: currentProducto.id || currentProducto.idProducto,
          nombre: currentProducto.nombre,
          precioBase: currentProducto.precio,
          nuevoPrecio: "",
          descuento: "15"
        }]);
      } else {
        setProductosSeleccionados([]);
      }

      // Reset producto nuevo
      setProdNombre("");
      setProdCategoria(3);
      setProdPrecioRegular("");
      setProdPrecioEvento("");
      setProdDescripcion("");
      setProdImagen("");
      setProdFichaTecnica(null);
      setProdVariantes([]);
      setAdicionesSeleccionadas([]);
      setConfigCombo({ esCombo: false, cantidadBebidas: 1, bebidasPermitidas: [], productosAsociados: [] });
      setComboSearch("");
      setFiltroCatCombo("todas");
    }

    // Cargar catálogos auxiliares
    eventosService.getInsumos().then(d => setInsumosBD(d || [])).catch(() => setInsumosBD([]));
    categoriaProductosService.getCategorias().then(d => setCategoriasBD(d || [])).catch(() => setCategoriasBD([]));
    adicionesService.getAdiciones().then(d => setTodasAdiciones(Array.isArray(d) ? d.filter(a => a.estado === 1 || a.estado === "Activo" || a.estado === undefined) : [])).catch(() => setTodasAdiciones([]));
    productosService.getProductos().then(prods => {
      setProductosBD(prods || []);
      const bebidas = (prods || []).filter(p => {
        const cat = String(p.categoria || "").toLowerCase();
        return cat.includes("bebida") || cat.includes("gaseos") || cat.includes("agua");
      });
      setTodasBebidas(bebidas);
    }).catch(() => {
      setProductosBD([]);
      setTodasBebidas([]);
    });
  }, [isOpen, eventoToEdit, currentProducto]);

  // Cargar fichas técnicas base e inicializar editor de variantes de evento por producto
  useEffect(() => {
    if (!isOpen || modoCrearProducto || productosSeleccionados.length === 0) return;

    const extractDetallesFromFicha = (ft) => {
      const dets = Array.isArray(ft?.detalles) ? ft.detalles : (Array.isArray(ft?.insumos) ? ft.insumos : []);
      return dets
        .map((d) => {
          const insId = Number(d.idInsumo || d.insumo?.idInsumo || d.id || 0);
          if (!insId) return null;
          return {
            idInsumo: insId,
            nombre: d.insumo?.nombre || d.nombre || `Insumo #${insId}`,
            cantidad: Number(d.cantidad || 1),
            unidadMedida: normalizeUnidadMedida(d.unidadMedida || d.insumo?.unidadMedida || "und"),
            esBase: true
          };
        })
        .filter(Boolean);
    };

    const seedProductVariantState = (pid, baseDets) => {
      setVariantesEventoPorProd((prev) => {
        if (prev[pid] && (prev[pid]._hydratedBase || baseDets.length === 0)) return prev;

        const existingEventVar = Array.isArray(eventoToEdit?.variantesCreadas)
          ? eventoToEdit.variantesCreadas.find((v) => Number(v.idProducto) === Number(pid))
          : null;

        let initialBase = baseDets.map((b) => ({ ...b }));
        let initialExtras = (insumosSeleccionados || []).map((t) => ({
          idInsumo: Number(t.idInsumo || t.id),
          nombre: t.nombre,
          cantidad: Number(t.cantidad || 1),
          unidadMedida: normalizeUnidadMedida(t.unidadMedida || t.unidad || "und"),
          esExtraTopping: true
        }));

        if (existingEventVar) {
          const varDeltas = Array.isArray(existingEventVar.insumosModificados) ? existingEventVar.insumosModificados : [];
          const addedDeltaMap = new Map();
          const replacedBaseIds = new Set();
          for (const vd of varDeltas) {
            const acc = String(vd.tipoAccion || "AGREGAR").toUpperCase();
            if (acc === "AGREGAR") {
              addedDeltaMap.set(Number(vd.idInsumo), vd);
            } else if (acc === "REEMPLAZAR" && vd.idInsumoReemplazado) {
              replacedBaseIds.add(Number(vd.idInsumoReemplazado));
            }
          }

          const varDetalles = Array.isArray(existingEventVar.fichaTecnica?.detalles)
            ? existingEventVar.fichaTecnica.detalles
            : [];

          if (varDetalles.length > 0) {
            const baseList = [];
            const extrasList = [];
            const baseIdSet = new Set(baseDets.map((b) => Number(b.idInsumo)));

            for (const vd of varDetalles) {
              const idIns = Number(vd.idInsumo || vd.insumo?.idInsumo || 0);
              if (!idIns) continue;
              const nombreIns = vd.insumo?.nombre || `Insumo #${idIns}`;
              const unitIns = normalizeUnidadMedida(vd.unidadMedida || vd.insumo?.unidadMedida || "und");
              const qtyIns = Number(vd.cantidad || 1);
              const deltaMatch = addedDeltaMap.get(idIns);

              if (deltaMatch) {
                const extraQty = Number(deltaMatch.cantidad || 1);
                if (baseIdSet.has(idIns) && qtyIns > extraQty) {
                  baseList.push({
                    idInsumo: idIns,
                    nombre: nombreIns,
                    cantidad: Number((qtyIns - extraQty).toFixed(4)),
                    unidadMedida: unitIns,
                    esBase: true
                  });
                }
                extrasList.push({
                  idInsumo: idIns,
                  nombre: nombreIns,
                  cantidad: extraQty,
                  unidadMedida: unitIns,
                  esExtraTopping: true
                });
              } else if (!baseIdSet.has(idIns) && baseDets.length > 0 && !replacedBaseIds.has(idIns)) {
                extrasList.push({
                  idInsumo: idIns,
                  nombre: nombreIns,
                  cantidad: qtyIns,
                  unidadMedida: unitIns,
                  esExtraTopping: true
                });
              } else {
                baseList.push({
                  idInsumo: idIns,
                  nombre: nombreIns,
                  cantidad: qtyIns,
                  unidadMedida: unitIns,
                  esBase: true
                });
              }
            }
            initialBase = baseList;
            if (extrasList.length > 0) initialExtras = extrasList;
          }
        }

        const existingEntry = prev[pid];
        return {
          ...prev,
          [pid]: {
            nombre: existingEntry?.nombre ?? existingEventVar?.nombre ?? "",
            precio: existingEntry?.precio ?? (existingEventVar?.precio != null ? String(existingEventVar.precio) : ""),
            especificaciones: existingEntry?.especificaciones ?? existingEventVar?.fichaTecnica?.especificaciones ?? existingEventVar?.descripcion ?? "",
            estado: existingEntry?.estado !== undefined
              ? existingEntry.estado
              : (existingEventVar ? (Number(existingEventVar.estado ?? 1) === 0 ? 0 : 1) : 1),
            insumosBase: initialBase,
            toppingsExtra: existingEntry?.toppingsExtra?.length > 0 ? existingEntry.toppingsExtra : initialExtras,
            _hydratedBase: baseDets.length > 0
          }
        };
      });
    };

    productosSeleccionados.forEach((item) => {
      const pid = Number(item.id || item.idProducto || 0);
      if (!pid) return;

      if (fichasBaseByProdMap[pid]) {
        seedProductVariantState(pid, fichasBaseByProdMap[pid]);
        return;
      }

      const cachedProd =
        (currentProducto && Number(currentProducto.id || currentProducto.idProducto) === pid ? currentProducto : null) ||
        (productosBD || []).find((p) => Number(p.id || p.idProducto) === pid);
      const cachedDets = extractDetallesFromFicha(cachedProd?.fichaTecnica || cachedProd?.ficha);

      if (cachedDets.length > 0) {
        setFichasBaseByProdMap((prev) => ({ ...prev, [pid]: cachedDets }));
        seedProductVariantState(pid, cachedDets);
      } else {
        seedProductVariantState(pid, []);
        fichasTecnicasService
          .getFichaByProducto(pid)
          .then((ftData) => {
            const fetchedDets = extractDetallesFromFicha(ftData);
            setFichasBaseByProdMap((prev) => ({ ...prev, [pid]: fetchedDets }));
            if (fetchedDets.length > 0) {
              seedProductVariantState(pid, fetchedDets);
            }
          })
          .catch(() => {
            setFichasBaseByProdMap((prev) => ({ ...prev, [pid]: [] }));
          });
      }
    });
  }, [isOpen, modoCrearProducto, productosSeleccionados, productosBD, currentProducto, eventoToEdit, fichasBaseByProdMap]);

  const updateVariantField = (pid, field, value) => {
    setVariantesEventoPorProd((prev) => ({
      ...prev,
      [pid]: {
        ...(prev[pid] || { nombre: "", precio: "", especificaciones: "", estado: 1, insumosBase: [], toppingsExtra: [] }),
        [field]: value
      }
    }));
  };

  const updateVariantBaseQty = (pid, idInsumo, nextQty) => {
    const val = Math.max(0.01, Number(nextQty) || 1);
    setVariantesEventoPorProd((prev) => {
      const cur = prev[pid];
      if (!cur) return prev;
      return {
        ...prev,
        [pid]: {
          ...cur,
          insumosBase: (cur.insumosBase || []).map((b) =>
            Number(b.idInsumo) === Number(idInsumo) ? { ...b, cantidad: val } : b
          )
        }
      };
    });
  };

  const removeVariantBaseInsumo = (pid, idInsumo) => {
    setVariantesEventoPorProd((prev) => {
      const cur = prev[pid];
      if (!cur) return prev;
      return {
        ...prev,
        [pid]: {
          ...cur,
          insumosBase: (cur.insumosBase || []).filter((b) => Number(b.idInsumo) !== Number(idInsumo))
        }
      };
    });
  };

  const restoreVariantBaseInsumos = (pid) => {
    const originalBase = fichasBaseByProdMap[pid] || [];
    setVariantesEventoPorProd((prev) => ({
      ...prev,
      [pid]: {
        ...(prev[pid] || { nombre: "", precio: "", especificaciones: "", estado: 1, toppingsExtra: [] }),
        insumosBase: originalBase.map((b) => ({ ...b }))
      }
    }));
  };

  const addToppingToAllEventVariants = (insObj) => {
    const insId = Number(insObj.id || insObj.idInsumo);
    const resolvedMedida = resolveRecetaUnidadYCantidad(insObj);
    const unitVal = normalizeUnidadMedida(resolvedMedida.unidadMedida || insObj.unidadMedida || "und");
    const cantVal = resolvedMedida.cantidad || 1;
    setVariantesEventoPorProd((prev) => {
      const next = { ...prev };
      for (const p of productosSeleccionados) {
        const pid = Number(p.id || p.idProducto);
        if (!pid) continue;
        const cur = next[pid] || { nombre: "", precio: "", especificaciones: "", estado: 1, insumosBase: fichasBaseByProdMap[pid] || [], toppingsExtra: [] };
        if (!(cur.toppingsExtra || []).some((t) => Number(t.idInsumo) === insId)) {
          next[pid] = {
            ...cur,
            toppingsExtra: [
              ...(cur.toppingsExtra || []),
              { idInsumo: insId, nombre: insObj.nombre, cantidad: cantVal, unidadMedida: unitVal, esExtraTopping: true }
            ]
          };
        }
      }
      return next;
    });
  };

  const addVariantExtraTopping = (pid, insObj) => {
    const insId = Number(insObj.id || insObj.idInsumo);
    const resolvedMedida = resolveRecetaUnidadYCantidad(insObj);
    const unitVal = normalizeUnidadMedida(resolvedMedida.unidadMedida || insObj.unidadMedida || "und");
    const cantVal = resolvedMedida.cantidad || 1;
    setVariantesEventoPorProd((prev) => {
      const cur = prev[pid] || { nombre: "", precio: "", especificaciones: "", estado: 1, insumosBase: fichasBaseByProdMap[pid] || [], toppingsExtra: [] };
      if ((cur.toppingsExtra || []).some((t) => Number(t.idInsumo) === insId)) return prev;
      return {
        ...prev,
        [pid]: {
          ...cur,
          toppingsExtra: [
            ...(cur.toppingsExtra || []),
            { idInsumo: insId, nombre: insObj.nombre, cantidad: cantVal, unidadMedida: unitVal, esExtraTopping: true }
          ]
        }
      };
    });
    setVariantExtraInsumoSearch((prev) => ({ ...prev, [pid]: "" }));
  };

  const updateVariantExtraToppingQty = (pid, idInsumo, nextQty) => {
    const val = Math.max(0.01, Number(nextQty) || 1);
    setVariantesEventoPorProd((prev) => {
      const cur = prev[pid];
      if (!cur) return prev;
      return {
        ...prev,
        [pid]: {
          ...cur,
          toppingsExtra: (cur.toppingsExtra || []).map((t) =>
            Number(t.idInsumo) === Number(idInsumo) ? { ...t, cantidad: val } : t
          )
        }
      };
    });
  };

  const removeVariantExtraTopping = (pid, idInsumo) => {
    setVariantesEventoPorProd((prev) => {
      const cur = prev[pid];
      if (!cur) return prev;
      return {
        ...prev,
        [pid]: {
          ...cur,
          toppingsExtra: (cur.toppingsExtra || []).filter((t) => Number(t.idInsumo) !== Number(idInsumo))
        }
      };
    });
  };

  // Manejo de Subida de Imagen
  const handleImageSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notifyWarning("Archivo Inválido", "Solo se admiten archivos de imagen (JPG, PNG, WEBP).");
      return;
    }

    const localBlob = URL.createObjectURL(file);
    setImagePreviewUrl(localBlob);

    try {
      setUploadingImage(true);
      const secureUrl = await uploadImageToCloudinary(file);
      setEventoImagen(secureUrl);
      setProdImagen(secureUrl);
      setImagePreviewUrl(secureUrl);
      success("Imagen Subida", "La imagen se cargó exitosamente en Cloudinary.");
    } catch (err) {
      console.error("Error al subir a Cloudinary:", err);
      notifyError("Error al subir imagen", err.message || "No se pudo subir la imagen.");
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = () => {
    setEventoImagen("");
    setProdImagen("");
    setImagePreviewUrl("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Filtrado de Insumos para Topping Extra
  useEffect(() => {
    if (!insumoSearch.trim()) {
      setFilteredInsumos([]);
      setShowInsumoDropdown(false);
    } else {
      const results = (insumosBD || []).filter(i => {
        const match = matchesSmartSearch([i.nombre, i.categoria, i.categoriaNombre, i.id, i.idInsumo], insumoSearch);
        const already = insumosSeleccionados.some(s => String(s.id) === String(i.id || i.idInsumo));
        return match && !already;
      });
      setFilteredInsumos(results.slice(0, 6));
      setShowInsumoDropdown(results.length > 0);
    }
  }, [insumoSearch, insumosBD, insumosSeleccionados]);

  // Filtrado de Productos para Asignación
  useEffect(() => {
    if (producto) return;
    if (!productoSearch.trim()) {
      setFilteredProductos([]);
      setShowProductoDropdown(false);
    } else {
      const results = (productosBD || []).filter(p => {
        const match = matchesSmartSearch([p.nombre, p.categoria, p.categoriaNombre, p.id, p.idProducto, p.precio], productoSearch);
        const already = productosSeleccionados.some(s => String(s.id) === String(p.id || p.idProducto));
        return match && !already;
      });
      setFilteredProductos(results.slice(0, 8));
      setShowProductoDropdown(results.length > 0);
    }
  }, [productoSearch, productosBD, productosSeleccionados, producto]);

  const handleSelectProducto = (prod) => {
    setProductosSeleccionados(prev => [
      ...prev,
      {
        id: prod.id || prod.idProducto,
        nombre: prod.nombre,
        categoria: prod.categoria || "Platillo",
        precioBase: prod.precio,
        imagen: prod.imagen || "",
        nuevoPrecio: "",
        descuento: descuento || "15"
      }
    ]);
    setProductoSearch("");
    setShowProductoDropdown(false);
  };

  const handleRemoveProducto = (idx) => {
    setProductosSeleccionados(prev => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateProductoBenefit = (idx, field, value) => {
    setProductosSeleccionados(prev => prev.map((item, i) => i === idx ? { ...item, [field]: value } : item));
  };

  const handleSelectAllInCategoria = (catNombre) => {
    const prodsInCat = (productosBD || []).filter(p => {
      const matchCat = catNombre === "TODAS" || (p.categoria || "").toLowerCase() === catNombre.toLowerCase();
      const already = productosSeleccionados.some(s => String(s.id) === String(p.id || p.idProducto));
      return matchCat && !already;
    });

    if (prodsInCat.length === 0) {
      notifyWarning("Sin productos", `No hay productos adicionales disponibles en "${catNombre}".`);
      return;
    }

    setProductosSeleccionados(prev => [
      ...prev,
      ...prodsInCat.map(p => ({
        id: p.id || p.idProducto,
        nombre: p.nombre,
        categoria: p.categoria || "Platillo",
        precioBase: p.precio,
        imagen: p.imagen || "",
        nuevoPrecio: "",
        descuento: descuento || "15"
      }))
    ]);
    success("Productos Agregados", `Se añadieron ${prodsInCat.length} productos a la campaña.`);
  };

  // Cálculo de duración
  const diasVigenciaCampaña = useMemo(() => {
    if (!fechaInicio || !fechaFin) return null;
    const ini = new Date(`${fechaInicio}T00:00:00`);
    const fin = new Date(`${fechaFin}T23:59:59`);
    const diffMs = fin.getTime() - ini.getTime();
    if (diffMs < 0) return 0;
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  }, [fechaInicio, fechaFin]);

  // Categorías y Productos para el Armador de Combos
  const categoriasProductosCombo = useMemo(() => {
    const set = new Set();
    (productosBD || []).forEach(p => {
      const cat = String(p.categoria || "").trim();
      const catLower = cat.toLowerCase();
      if (cat && !catLower.includes("combo") && !catLower.includes("bebida") && !catLower.includes("gaseos") && !catLower.includes("agua")) {
        set.add(cat);
      }
    });
    return ["todas", ...Array.from(set)];
  }, [productosBD]);

  const productosComboFiltrados = useMemo(() => {
    return (productosBD || []).filter(p => {
      const cat = String(p.categoria || "").trim().toLowerCase();
      if (cat.includes("combo")) return false;
      if (cat.includes("bebida") || cat.includes("gaseos") || cat.includes("agua")) return false;
      if (filtroCatCombo !== "todas" && String(p.categoria || "").trim().toLowerCase() !== filtroCatCombo.toLowerCase()) {
        return false;
      }
      if (comboSearch && comboSearch.trim()) {
        const q = comboSearch.toLowerCase().trim();
        return (p.nombre || "").toLowerCase().includes(q) || (p.categoria || "").toLowerCase().includes(q);
      }
      return true;
    });
  }, [productosBD, filtroCatCombo, comboSearch]);

  const agregarProductoACombo = (prod) => {
    const pId = prod.id || prod.idProducto;
    const actuales = Array.isArray(configCombo.productosAsociados) ? configCombo.productosAsociados : [];
    const existe = actuales.find(a => String(a.idProducto || a.id) === String(pId));
    if (existe) {
      const next = actuales.map(a =>
        String(a.idProducto || a.id) === String(pId)
          ? { ...a, cantidad: (a.cantidad || 1) + 1 }
          : a
      );
      setConfigCombo(prev => ({ ...prev, productosAsociados: next }));
    } else {
      const nuevoItem = {
        idProducto: pId,
        id: pId,
        nombre: prod.nombre,
        precio: Number(prod.precio || 0),
        cantidad: 1,
        categoria: prod.categoria || '',
        imagen: prod.imagen || ''
      };
      setConfigCombo(prev => ({
        ...prev,
        productosAsociados: [...actuales, nuevoItem]
      }));
    }
  };

  const cambiarCantidadProductoCombo = (idx, delta) => {
    setConfigCombo(prev => ({
      ...prev,
      productosAsociados: (prev.productosAsociados || []).map((item, i) => {
        if (i !== idx) return item;
        const nuevaCant = Math.max(1, (item.cantidad || 1) + delta);
        return { ...item, cantidad: nuevaCant };
      })
    }));
  };

  const quitarProductoDeCombo = (idx) => {
    setConfigCombo(prev => ({
      ...prev,
      productosAsociados: (prev.productosAsociados || []).filter((_, i) => i !== idx)
    }));
  };

  const subtotalProductosCombo = useMemo(() => {
    if (!Array.isArray(configCombo.productosAsociados)) return 0;
    return configCombo.productosAsociados.reduce((sum, item) => sum + ((Number(item.precio) || 0) * (item.cantidad || 1)), 0);
  }, [configCombo.productosAsociados]);

  // Validaciones por paso antes de avanzar
  const handleNextStep = () => {
    if (modoCrearProducto) {
      // Modo B: Crear Producto de Evento
      if (activeStep === 1) {
        if (!nombreEvento.trim()) {
          notifyWarning("Título Requerido", "Por favor ingresa el título de la campaña o festival.");
          return;
        }
        if (!prodNombre.trim()) {
          notifyWarning("Nombre de Platillo Requerido", "Por favor ingresa el nombre del nuevo producto.");
          return;
        }
        if (!prodPrecioRegular || Number(prodPrecioRegular) <= 0) {
          notifyWarning("Precio Requerido", "Por favor ingresa el precio regular del platillo.");
          return;
        }
        if (!prodPrecioEvento || Number(prodPrecioEvento) <= 0) {
          notifyWarning("Precio de Evento Requerido", "Por favor ingresa el precio especial de evento.");
          return;
        }
        setActiveStep(2);
      } else if (activeStep === 2) {
        if (configCombo.esCombo || prodTipoEvento === "COMBO_ESPECIAL") {
          const prods = Array.isArray(configCombo.productosAsociados) ? configCombo.productosAsociados : [];
          if (prods.length === 0) {
            notifyWarning("Armador de Combo", "Debes vincular al menos un producto existente de tu menú para armar este combo.");
            return;
          }
        } else {
          const ft = prodFichaTecnica || {};
          const ingredientes = ft.detalles || ft.insumos || ft.ingredientes || [];
          if (!ingredientes || ingredientes.length === 0) {
            notifyWarning("Ficha Técnica Obligatoria", "Por favor agrega al menos un ingrediente o insumo a la Ficha Técnica del platillo.");
            return;
          }
        }
        setActiveStep(3);
      }
    } else {
      // Modo A: 1. Producto -> 2. Tipo de Evento -> 3. Especificaciones
      if (activeStep === 1) {
        if (productosSeleccionados.length === 0) {
          notifyWarning("Selecciona Productos", "Primero debes elegir al menos un producto para el evento.");
          return;
        }
        setActiveStep(2);
      } else if (activeStep === 2) {
        if (!tipoEvento) {
          notifyWarning("Selecciona Tipo de Evento", "Por favor elige cuál es el tipo de evento o promoción.");
          return;
        }
        if (!nombreEvento.trim() && productosSeleccionados.length > 0) {
          const pFirst = productosSeleccionados[0]?.nombre || "Especial";
          const prefix = tipoEvento === "Añadir Insumos"
            ? "Topping Extra"
            : tipoEvento === "Edición Especial"
            ? "Edición Especial"
            : tipoEvento === "2x1 / Combo Especial"
            ? "2x1"
            : tipoEvento === "Descuento"
            ? "Promo Descuento"
            : "Especial";
          setNombreEvento(`${prefix}: ${pFirst}`);
        }
        setActiveStep(3);
      }
    }
  };

  // Envío del Formulario
  const handleSubmit = async () => {
    setSubmitted(true);

    if (modoCrearProducto) {
      // Validaciones finales Modo B
      if (uploadingImage) {
        notifyWarning("Subiendo Imagen", "Por favor espera a que la imagen culmine de subirse.");
        return;
      }
      if (prodVigenciaTipo === "temporal" && fechaFin && fechaInicio && new Date(fechaFin) < new Date(fechaInicio)) {
        notifyWarning("Fechas Inválidas", "La fecha fin no puede ser anterior a la fecha de inicio.");
        return;
      }

      const isCombo = Boolean(configCombo.esCombo || prodTipoEvento === "COMBO_ESPECIAL");
      if (isCombo) {
        const prods = Array.isArray(configCombo.productosAsociados) ? configCombo.productosAsociados : [];
        if (prods.length === 0) {
          setActiveStep(2);
          notifyWarning("Combo Incompleto", "Debes vincular al menos un producto existente de tu catálogo para este combo.");
          return;
        }
      } else {
        const ft = prodFichaTecnica || {};
        const ingredientes = ft.detalles || ft.insumos || ft.ingredientes || [];
        if (!ingredientes || ingredientes.length === 0) {
          setActiveStep(2);
          notifyWarning("Ficha Técnica Incompleta", "No se puede registrar un platillo individual sin su Ficha Técnica.");
          return;
        }
      }

      setSaving(true);
      try {
        const descParts = [prodDescripcion.trim()];
        if (prodEtiquetas.length > 0) descParts.push(`[${prodEtiquetas.join(", ")}]`);
        if (prodDestacadoWeb) descParts.push("[DESTACADO_WEB]");

        const ft = prodFichaTecnica || {};
        const payload = {
          crearComoProducto: true,
          nombreEvento: nombreEvento.trim(),
          descripcion: descParts.filter(Boolean).join(" ") || (isCombo ? "Combo festivo exclusivo agrupando productos favoritos." : "Edición especial gastronómica de tiempo limitado."),
          tipoEvento: prodTipoEvento || (isCombo ? "COMBO_ESPECIAL" : "EDICION_LIMITADA"),
          icono: icono || (isCombo ? "burger" : "fire"),
          imagen: (eventoImagen || prodImagen || "").trim() || null,
          isTemporal: prodVigenciaTipo === "temporal",
          fechaInicio: prodVigenciaTipo === "temporal" ? fechaInicio : null,
          fechaFin: prodVigenciaTipo === "temporal" ? fechaFin : null,
          nuevoPrecio: Number(prodPrecioEvento),
          descuento: Math.round(((Number(prodPrecioRegular) - Number(prodPrecioEvento)) / Number(prodPrecioRegular)) * 100),
          estado: prodEstadoInicial === "Activo" ? "Activo" : "Inactivo",
          accion: tieneCortesia && toppingCortesia.idInsumo ? "Añadir" : null,
          insumos: tieneCortesia && toppingCortesia.idInsumo ? [{
            idInsumo: Number(toppingCortesia.idInsumo),
            nombre: toppingCortesia.nombre,
            cantidad: Number(toppingCortesia.cantidad || 1),
            unidadMedida: toppingCortesia.unidadMedida || "und"
          }] : null,
          productoNuevo: {
            nombre: prodNombre.trim(),
            descripcion: prodDescripcion.trim() || (isCombo ? "Combo festivo exclusivo agrupando productos favoritos." : "Edición especial gastronómica de tiempo limitado."),
            precio: Number(prodPrecioRegular),
            idCategoriaProducto: isCombo ? 2 : Number(prodCategoria || 3),
            categoria: isCombo ? "Combos" : undefined,
            imagen: prodImagen.trim(),
            procedimiento: prodFichaTecnica?.procedimiento || (isCombo ? 'Armar paquete gastronómico reuniendo los productos vinculados del pedido y bebidas seleccionadas para entrega en mesa o despacho.' : 'Preparar con los más selectos ingredientes de temporada.'),
            tiempoPreparacion: Number(prodFichaTecnica?.tiempoPreparacion) || (isCombo ? 8 : 12),
            rendimiento: prodFichaTecnica?.rendimiento || prodRendimiento || '1 porción',
            especificaciones: prodFichaTecnica?.especificaciones || '',
            caracteristicas: prodFichaTecnica?.caracteristicas || '',
            informacionNutricional: prodFichaTecnica?.informacionNutricional || '',
            condicionesAlmacenamiento: prodFichaTecnica?.condicionesAlmacenamiento || '',
            vidaUtil: prodFichaTecnica?.vidaUtil || '',
            observaciones: prodFichaTecnica?.observaciones || '',
            estado: prodEstadoInicial === "Activo" ? 1 : 0,
            adiciones: adicionesSeleccionadas,
            configuracionCombo: isCombo ? {
              esCombo: true,
              cantidadBebidas: configCombo.cantidadBebidas || 1,
              bebidasPermitidas: configCombo.bebidasPermitidas || [],
              productosAsociados: configCombo.productosAsociados || [],
              itemsCombo: configCombo.productosAsociados || []
            } : null,
            itemsCombo: isCombo ? (configCombo.productosAsociados || []) : [],
            variantes: prodVariantes
              .filter(v => v.nombre?.trim() && !isDummyOrBaseVariant(v.nombre, prodNombre))
              .map(v => ({ nombre: v.nombre.trim(), precio: Number(v.precio || prodPrecioEvento) })),
            fichaTecnica: isCombo ? null : prodFichaTecnica,
            insumosFicha: isCombo ? [] : (ft.detalles || ft.insumos || [])
          }
        };

        const res = await eventosService.createEvento(payload);
        const createdProdId = res?.idProducto || res?.producto?.idProducto || res?.producto?.id;
        if (createdProdId && prodFichaTecnica && !configCombo.esCombo) {
          try {
            await fichasTecnicasService.saveFichaProducto(createdProdId, prodFichaTecnica);
          } catch (e) {
            console.warn("Ficha técnica sincronizada por createEvento:", e);
          }
        }
        success("¡Producto de Evento Creado!", `Se creó "${prodNombre.trim()}" con su ficha técnica, adiciones y evento activo.`);
        if (onCreated) onCreated();
        onClose();
      } catch (err) {
        console.error("Error al crear producto de evento:", err);
        notifyError("Error al crear evento", err.response?.data?.message || err.message || "Ocurrió un error inesperado.");
      } finally {
        setSaving(false);
      }
      return;
    }

    // Modo A: 1. Producto -> 2. Tipo de Evento -> 3. Especificaciones
    if (productosSeleccionados.length === 0) {
      setActiveStep(1);
      notifyWarning("Sin Productos", "Debes seleccionar al menos un producto para aplicar la promoción.");
      return;
    }
    if (!tipoEvento) {
      setActiveStep(2);
      notifyWarning("Tipo de Evento Requerido", "Selecciona cuál es el tipo de evento.");
      return;
    }
    if (!nombreEvento.trim()) {
      setActiveStep(3);
      notifyWarning("Título Requerido", "El título de la campaña es obligatorio.");
      return;
    }
    if (tipoEvento === "Descuento" && (!descuento || Number(descuento) <= 0 || Number(descuento) > 100)) {
      setActiveStep(3);
      notifyWarning("Descuento Inválido", "Por favor especifica un porcentaje de descuento válido (entre 1% y 100%).");
      return;
    }
    if (tipoEvento === "Promoción Precio" && currentProducto && (!nuevoPrecio || Number(nuevoPrecio) <= 0)) {
      setActiveStep(3);
      notifyWarning("Precio Promocional Inválido", "Por favor ingresa un precio promocional válido.");
      return;
    }
    const isVariantCreatingEvent = tipoEvento === "Añadir Insumos" || tipoEvento === "Edición Especial";
    const anyVariantToppings = productosSeleccionados.some(
      (p) => (variantesEventoPorProd[Number(p.id || p.idProducto)]?.toppingsExtra || []).length > 0
    );
    if (tipoEvento === "Añadir Insumos" && insumosSeleccionados.length === 0 && !anyVariantToppings) {
      setActiveStep(3);
      notifyWarning("Topping Requerido", "Por favor selecciona al menos un topping o insumo extra para la variante del producto.");
      return;
    }
    if (isTemporal && fechaFin && fechaInicio && new Date(fechaFin) < new Date(fechaInicio)) {
      setActiveStep(3);
      notifyWarning("Fechas Inválidas", "La fecha fin no puede ser anterior a la fecha de inicio.");
      return;
    }

    setSaving(true);
    try {
      const primaryProdId = producto?.id || producto?.idProducto || (productosSeleccionados.length > 0 ? (productosSeleccionados[0].id || productosSeleccionados[0].idProducto) : null) || eventoToEdit?.idProducto || null;

      const mergedToppingsMap = new Map();
      for (const ins of (insumosSeleccionados || [])) {
        const insId = Number(ins.idInsumo || ins.id);
        if (insId && !mergedToppingsMap.has(insId)) mergedToppingsMap.set(insId, ins);
      }
      if (isVariantCreatingEvent) {
        for (const p of productosSeleccionados) {
          const pid = Number(p.id || p.idProducto);
          const cfg = variantesEventoPorProd[pid];
          for (const tp of (cfg?.toppingsExtra || [])) {
            const tpId = Number(tp.idInsumo || tp.id);
            if (tpId && !mergedToppingsMap.has(tpId)) mergedToppingsMap.set(tpId, tp);
          }
        }
      }
      const combinedEventInsumos = Array.from(mergedToppingsMap.values());

      const payload = {
        productoId: primaryProdId,
        idProducto: primaryProdId,
        tipoEvento,
        icono: icono || "fire",
        imagen: (eventoImagen || "").trim() || null,
        isTemporal,
        nombreEvento: stripEmojis(nombreEvento.trim()),
        descripcion: stripEmojis(descripcion.trim()),
        estado: "Activo"
      };

      if (isTemporal) {
        payload.fechaInicio = fechaInicio;
        payload.fechaFin = fechaFin;
      } else {
        payload.fechaInicio = null;
        payload.fechaFin = null;
      }

      if (tipoEvento === "Añadir Insumos") {
        payload.accion = accion || "Añadir";
        payload.insumos = combinedEventInsumos;
        if (nuevoPrecio) payload.nuevoPrecio = Number(nuevoPrecio);
      } else if (tipoEvento === "Edición Especial") {
        if (combinedEventInsumos.length > 0) {
          payload.insumos = combinedEventInsumos;
        }
        if (nuevoPrecio) payload.nuevoPrecio = Number(nuevoPrecio);
        if (descuento) payload.descuento = Number(descuento);
      }

      if (tipoEvento === "Descuento") {
        payload.descuento = Number(descuento);
      } else if (tipoEvento === "Promoción Precio") {
        payload.nuevoPrecio = Number(nuevoPrecio);
      } else if (tipoEvento === "2x1 / Combo Especial") {
        payload.descuento = 50;
        if (nuevoPrecio) payload.nuevoPrecio = Number(nuevoPrecio);
      } else if (tipoEvento === "Hora Feliz / Oferta Relámpago") {
        if (nuevoPrecio) payload.nuevoPrecio = Number(nuevoPrecio);
        if (descuento) payload.descuento = Number(descuento);
      }

      if (productosSeleccionados.length > 0) {
        payload.productos = productosSeleccionados.map(p => ({
          idProducto: p.id || p.idProducto,
          nombre: p.nombre,
          precioBase: p.precioBase || p.precio,
          nuevoPrecio: tipoEvento === "Promoción Precio" ? Number(p.nuevoPrecio || nuevoPrecio) : null,
          descuento: tipoEvento === "Descuento" ? Number(p.descuento || descuento) : (tipoEvento === "2x1 / Combo Especial" ? 50 : null)
        }));
      }

      if (isVariantCreatingEvent && productosSeleccionados.length > 0) {
        payload.variantesEventoPorProducto = productosSeleccionados.map((p) => {
          const pid = Number(p.id || p.idProducto);
          const cfg = variantesEventoPorProd[pid] || {};
          const varToppings = (Array.isArray(cfg.toppingsExtra) && cfg.toppingsExtra.length > 0)
            ? cfg.toppingsExtra
            : (insumosSeleccionados || []);
          const baseList = Array.isArray(cfg.insumosBase) ? cfg.insumosBase : (fichasBaseByProdMap[pid] || []);
          const mergedDetalles = [
            ...baseList.map((b) => ({
              idInsumo: Number(b.idInsumo),
              nombre: b.nombre,
              cantidad: Number(b.cantidad || 1),
              unidadMedida: b.unidadMedida || "und",
              esExtraTopping: false
            })),
            ...varToppings.map((t) => ({
              idInsumo: Number(t.idInsumo || t.id),
              nombre: t.nombre,
              cantidad: Number(t.cantidad || 1),
              unidadMedida: t.unidadMedida || t.unidad || "und",
              esExtraTopping: true
            }))
          ];
          return {
            idProducto: pid,
            nombre: (cfg.nombre || "").trim() || `${stripEmojis(nombreEvento.trim())}`,
            precio: cfg.precio !== undefined && cfg.precio !== "" ? Number(cfg.precio) : undefined,
            descripcion: stripEmojis((cfg.especificaciones || descripcion || "").trim()),
            especificaciones: stripEmojis((cfg.especificaciones || descripcion || "").trim()),
            estado: cfg.estado !== undefined ? Number(cfg.estado) : 1,
            toppingsExtra: varToppings,
            detalles: mergedDetalles
          };
        });
      }

      if (isEditing) {
        const eventId = eventoToEdit.id || eventoToEdit.idEvento;
        await eventosService.updateEvento(eventId, payload);
        success("¡Evento Actualizado!", "Los parámetros de la campaña se han actualizado correctamente.");
      } else {
        await eventosService.createEvento(payload);
        success("¡Evento Creado!", "La campaña y sus productos asociados se han publicado con éxito.");
      }

      if (onCreated) onCreated();
      onClose();
    } catch (err) {
      console.error("Error al procesar evento:", err);
      notifyError("Error al procesar evento", err.response?.data?.message || err.message || "Ocurrió un error inesperado.");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <ModalOrPageView
      asPageView={asPageView}
      onClose={onClose}
      backLabel="Volver a Gestión de Productos"
      pageMaxWidthClass="max-w-6xl"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-md animate-in fade-in duration-200"
      cardClassName="bg-white dark:bg-gray-900 rounded-3xl max-w-5xl w-full shadow-2xl overflow-hidden border border-gray-100 dark:border-gray-800 flex flex-col max-h-[92dvh] transition-all"
    >

        {/* ═══ 1. HEADER PASTEL DE IMPACTO VISUAL ═══ */}
        <div className="bg-linear-to-r from-[#fff5f5] via-[#fdecec] to-[#fae0e0] dark:from-[#261a22] dark:via-[#2c1c26] dark:to-[#1e1820] border-b border-[#f5d4d4] dark:border-rose-900/40 p-4 sm:p-5 text-slate-900 dark:text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white dark:bg-gray-900/70 flex items-center justify-center border border-[#f5cfcf] dark:border-rose-900/50 shadow-2xs">
              <Sparkles className="w-6 h-6 text-[#c95454] dark:text-rose-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black tracking-tight leading-none text-slate-900 dark:text-white">
                  {isEditing
                    ? "Editar Campaña / Evento"
                    : modoCrearProducto
                    ? "Lanzar Nuevo Platillo de Evento"
                    : currentProducto
                    ? `Crear Campaña para ${currentProducto.nombre}`
                    : "Crear Campaña o Promoción"}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/90 dark:bg-rose-950/50 text-[#ad4242] dark:text-rose-300 border border-[#f2c8c8] dark:border-rose-800/60">
                  {modoCrearProducto ? "Producto Nuevo" : "Productos Existentes"}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-1">
                {modoCrearProducto
                  ? "Crea un producto exclusivo con su receta culinaria para festivales o ediciones especiales."
                  : "Aplica descuentos, 2x1 o beneficios a platillos ya existentes en tu menú."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white rounded-xl hover:bg-white/70 dark:hover:bg-white/15 transition-colors cursor-pointer"
            title={asPageView ? "Volver a Productos" : "Cerrar modal"}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ═══ 2. SELECTOR DE MODALIDAD (SOLO AL CREAR DESDE CERO) ═══ */}
        {!currentProducto && !isEditing && (
          <div className="px-5 pt-4 pb-1 shrink-0 bg-gray-50/80 dark:bg-gray-850 border-b border-gray-100 dark:border-gray-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto">
              <button
                type="button"
                onClick={() => { setModoCrearProducto(false); setActiveStep(1); }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                  !modoCrearProducto
                    ? "border-rose-500 bg-white dark:bg-gray-900 shadow-md ring-2 ring-rose-400/30 text-rose-950 dark:text-rose-200"
                    : "border-gray-200 dark:border-gray-800 bg-gray-100/60 dark:bg-gray-800/50 text-gray-600 dark:text-gray-400 hover:bg-white dark:hover:bg-gray-800"
                }`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${!modoCrearProducto ? "bg-rose-500 text-white" : "bg-gray-200 dark:bg-gray-700 text-gray-500"}`}>
                  <Tag className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black uppercase tracking-wide">Promoción para Menú Existente</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">2x1, % OFF o Toppings en platillos actuales</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => { setModoCrearProducto(true); setActiveStep(1); }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                  modoCrearProducto
                    ? "border-rose-500 bg-white dark:bg-gray-900 shadow-md ring-2 ring-rose-400/30 text-rose-950 dark:text-rose-200"
                    : "border-gray-200 dark:border-gray-800 bg-gray-100/60 dark:bg-gray-800/50 text-gray-600 dark:text-gray-400 hover:bg-white dark:hover:bg-gray-800"
                }`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${modoCrearProducto ? "bg-rose-500 text-white" : "bg-gray-200 dark:bg-gray-700 text-gray-500"}`}>
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black uppercase tracking-wide">Nuevo Platillo de Festival</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">Crear producto con Ficha Técnica desde cero</p>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* ═══ 3. STEPPER VISUAL CON BREADCRUMBS ═══ */}
        <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shrink-0">
          <div className="flex items-center justify-center gap-2 sm:gap-6 max-w-3xl mx-auto">
            {(!modoCrearProducto
              ? [
                  { num: 1, label: `1. Producto (${productosSeleccionados.length})`, desc: "Elige el o los platillos" },
                  { num: 2, label: "2. Tipo de Evento", desc: "Selecciona la dinámica" },
                  { num: 3, label: "3. Especificaciones", desc: "Detalles, variante y vigencia" }
                ]
              : [
                  { num: 1, label: prodTipoEvento === "COMBO_ESPECIAL" || configCombo.esCombo ? "1. Combo & Precio" : "1. Platillo & Oferta", desc: prodTipoEvento === "COMBO_ESPECIAL" || configCombo.esCombo ? "Nombre y precio del paquete" : "Nombre, categoría y precios" },
                  { num: 2, label: prodTipoEvento === "COMBO_ESPECIAL" || configCombo.esCombo ? `2. Armador de Combo (${configCombo.productosAsociados?.length || 0})` : "2. Ficha Técnica", desc: prodTipoEvento === "COMBO_ESPECIAL" || configCombo.esCombo ? "Vincular productos del menú" : "Receta e ingredientes" },
                  { num: 3, label: "3. Variantes & Publicación", desc: "Presentaciones y vigencia" }
                ]
            ).map((st, idx) => {
              const isCurrent = activeStep === st.num;
              const isPast = activeStep > st.num;
              return (
                <div key={st.num} className="flex items-center gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveStep(st.num)}
                    className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-all cursor-pointer text-xs font-black ${
                      isCurrent
                        ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/40"
                        : isPast
                        ? "text-emerald-700 dark:text-emerald-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                        : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    }`}
                  >
                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black ${
                      isCurrent
                        ? "bg-rose-600 text-white shadow-xs"
                        : isPast
                        ? "bg-emerald-600 text-white"
                        : "bg-gray-200 dark:bg-gray-700 text-gray-500"
                    }`}>
                      {isPast ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : st.num}
                    </span>
                    <div className="text-left hidden sm:block">
                      <p className="leading-tight">{st.label}</p>
                      <p className="text-[10px] font-normal text-gray-500 dark:text-gray-400">{st.desc}</p>
                    </div>
                  </button>
                  {idx < 2 && <ChevronRight className="w-4 h-4 text-gray-300 dark:text-gray-700 shrink-0" />}
                </div>
              );
            })}
          </div>
        </div>

        {/* ═══ 4. CUERPO DEL MODAL (ESPACIO OPTIMIZADO) ═══ */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-gray-50/50 dark:bg-gray-900/50 space-y-6">

          {/* ═══════════════════════════════════════════════════════════════════════
              MODALIDAD A: 1. PRODUCTO -> 2. TIPO DE EVENTO -> 3. ESPECIFICACIONES
          ═══════════════════════════════════════════════════════════════════════════ */}
          {!modoCrearProducto && (
            <>
              {/* ── PASO 1: SELECCIONAR PRODUCTO(S) ── */}
              {activeStep === 1 && (
                <div className="space-y-5 animate-in fade-in duration-200">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-gray-850 p-4 rounded-2xl border border-gray-200/80 dark:border-gray-700/80">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <Utensils className="w-4 h-4 text-rose-600" />
                        <span>Paso 1: Selecciona el o los Productos del Evento *</span>
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Elige primero los platillos participantes; luego definirás el tipo de evento y sus especificaciones.
                      </p>
                    </div>

                    {(!producto || isEditing) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-black uppercase text-gray-400 mr-1">Añadir Categoría:</span>
                        {["Hamburguesas", "Perros Calientes", "Salchipapas Gourmet", "Combos", "Bebidas"].map(cat => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => handleSelectAllInCategoria(cat)}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 transition-colors cursor-pointer"
                          >
                            + {cat}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {(!producto || isEditing) && (
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        value={productoSearch}
                        onChange={(e) => setProductoSearch(e.target.value)}
                        placeholder="Buscar producto por nombre o categoría para agregarlo..."
                        className="w-full pl-11 pr-4 py-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl text-sm font-medium focus:ring-2 focus:ring-rose-500 shadow-xs"
                      />
                      {showProductoDropdown && (
                        <div className="absolute z-20 left-0 right-0 mt-1.5 bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                          {filteredProductos.map((p) => (
                            <button
                              key={p.id || p.idProducto}
                              type="button"
                              onClick={() => handleSelectProducto(p)}
                              className="w-full px-4 py-2.5 text-left text-xs hover:bg-rose-50 dark:hover:bg-gray-750 flex items-center justify-between border-b border-gray-100 dark:border-gray-800 last:border-0 cursor-pointer"
                            >
                              <div className="flex items-center gap-3">
                                {p.imagen ? (
                                  <img src={p.imagen} alt="" className="w-8 h-8 rounded-lg object-cover" />
                                ) : (
                                  <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400">
                                    <Utensils className="w-4 h-4" />
                                  </div>
                                )}
                                <div>
                                  <p className="font-bold text-gray-900 dark:text-gray-100">{p.nombre}</p>
                                  <span className="text-[10px] text-gray-400 font-medium">{p.categoria?.nombre || p.categoriaNombre || (typeof p.categoria === "string" ? p.categoria : "") || "Producto"}</span>
                                  {Array.isArray(p.variantes) && p.variantes.length > 0 && (
                                    <span className="text-[9.5px] text-rose-600 dark:text-rose-400 font-medium block">
                                      {p.variantes.length} variantes ({p.variantes.map(v => v.nombre).slice(0, 3).join(", ")}{p.variantes.length > 3 ? "..." : ""})
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="font-black text-gray-900 dark:text-gray-100">
                                ${Number(p.precio || 0).toLocaleString("es-CO")}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {productosSeleccionados.length === 0 ? (
                    <div className="p-8 text-center bg-white dark:bg-gray-850 rounded-3xl border border-dashed border-gray-300 dark:border-gray-700">
                      <Utensils className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                      <p className="text-sm font-black text-gray-700 dark:text-gray-300">No hay productos seleccionados todavía</p>
                      <p className="text-xs text-gray-400 max-w-md mx-auto mt-1">
                        Busca arriba el platillo o añade una categoría para continuar al tipo de evento.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {productosSeleccionados.map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="p-3.5 bg-white dark:bg-gray-850 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 flex items-center justify-between gap-3 shadow-xs hover:border-rose-300 transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {item.imagen ? (
                              <img src={item.imagen} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0 shadow-xs" />
                            ) : (
                              <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center text-rose-600 shrink-0">
                                {String(item?.categoria || item?.nombre || '').toLowerCase().includes('bebida') || String(item?.nombre || '').toLowerCase().includes('pola') ? (
                                  <CupSoda className="w-5 h-5 text-rose-500" />
                                ) : (
                                  <Utensils className="w-5 h-5" />
                                )}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-black text-gray-900 dark:text-gray-100 truncate">{item.nombre}</p>
                              <span className="text-[10px] font-bold text-gray-400 uppercase">{item.categoria?.nombre || item.categoriaNombre || (typeof item.categoria === "string" ? item.categoria : "") || "Producto"}</span>
                              <p className="text-xs font-black text-rose-600 dark:text-rose-400 mt-0.5">
                                Precio carta: ${Number(item.precioBase || item.precio || 0).toLocaleString("es-CO")}
                              </p>
                            </div>
                          </div>

                          {!producto && (
                            <button
                              type="button"
                              onClick={() => handleRemoveProducto(idx)}
                              className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer shrink-0"
                              title="Remover producto"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── PASO 2: TIPO DE EVENTO ── */}
              {activeStep === 2 && (
                <div className="space-y-5 animate-in fade-in duration-200">
                  <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200">
                          Paso 2: ¿Qué tipo de evento deseas crear? *
                        </label>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                          Aplicará sobre {productosSeleccionados.length} {productosSeleccionados.length === 1 ? "producto seleccionado" : "productos seleccionados"}: {productosSeleccionados.map(p => p.nombre).slice(0, 3).join(", ")}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {TIPO_EVENTO_OPTIONS.map((opt) => {
                        const isSel = tipoEvento === opt.value;
                        const Icon = opt.icon;
                        const createsVar = opt.value === "Añadir Insumos" || opt.value === "Edición Especial";
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setTipoEvento(opt.value);
                              if (opt.defaultIcon) setIcono(opt.defaultIcon);
                            }}
                            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between select-none ${
                              isSel
                                ? "border-rose-500 bg-rose-50/40 dark:bg-gray-800 shadow-md ring-2 ring-rose-400/40 text-rose-950 dark:text-rose-200"
                                : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/70 hover:border-gray-300 text-gray-700 dark:text-gray-300"
                            }`}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className={`w-9 h-9 rounded-xl flex items-center justify-center text-white bg-linear-to-br ${opt.color} shadow-xs`}>
                                <Icon size={18} stroke={2} />
                              </span>
                              <div className="flex items-center gap-1.5">
                                {createsVar && (
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                    Crea Variante
                                  </span>
                                )}
                                {isSel && <CheckCircle2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />}
                              </div>
                            </div>
                            <span className="text-xs font-black">{opt.label}</span>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{opt.desc}</p>
                          </button>
                        );
                      })}
                    </div>

                    {(tipoEvento === "Añadir Insumos" || tipoEvento === "Edición Especial") && (
                      <div className="p-3.5 rounded-2xl bg-purple-50/90 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 flex items-start gap-2.5 text-xs text-purple-900 dark:text-purple-200">
                        <Layers className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-black">Generación Automática de Variante del Producto</p>
                          <p className="text-[11px] opacity-90 mt-0.5">
                            En el siguiente paso podrás editar los insumos base del producto, añadir los toppings/insumos extra y definir sus especificaciones. La variante quedará marcada como hecha por evento con interruptor Activa/Inactiva.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── PASO 3: ESPECIFICACIONES, VARIANTE DE EVENTO, BANNER & VIGENCIA ── */}
              {activeStep === 3 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in duration-200">
                  <div className="lg:col-span-7 space-y-5">
                    {/* Título y Descripción */}
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-3.5 shadow-xs">
                      <h3 className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-rose-600" />
                        <span>Paso 3: Especificaciones de la Campaña y Variante</span>
                      </h3>
                      <div>
                        <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1">
                          Título del Evento / Promoción *
                        </label>
                        <input
                          type="text"
                          value={nombreEvento}
                          onChange={(e) => setNombreEvento(e.target.value)}
                          placeholder="Ej. Edición Especial Doble Tocineta, Festival Burger..."
                          className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold focus:ring-2 focus:ring-rose-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1">
                          Especificaciones / Descripción Promocional
                        </label>
                        <textarea
                          rows={2}
                          value={descripcion}
                          onChange={(e) => setDescripcion(e.target.value)}
                          placeholder="Describe los ingredientes especiales, condiciones o notas para cliente y cocina..."
                          className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                    </div>

                    {/* Parámetros Específicos del Tipo de Evento */}
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-4 shadow-xs">
                      {tipoEvento === "Descuento" && (
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200">
                              Porcentaje de Descuento General *
                            </label>
                            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                              {descuento ? `${descuento}% OFF` : "Define un porcentaje"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mb-2.5">
                            <input
                              type="number"
                              min="1"
                              max="100"
                              value={descuento}
                              onChange={(e) => setDescuento(e.target.value)}
                              placeholder="Ej. 15"
                              className="w-28 px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black focus:ring-2 focus:ring-rose-500"
                            />
                            <span className="text-sm font-black text-gray-500">% de descuento</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold text-gray-400 uppercase mr-1">Rápidos:</span>
                            {QUICK_DISCOUNTS.map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => setDescuento(String(d))}
                                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                                  Number(descuento) === d
                                    ? "bg-emerald-600 text-white shadow-xs"
                                    : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-emerald-50"
                                }`}
                              >
                                {d}% OFF
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {tipoEvento === "Promoción Precio" && (
                        <div>
                          <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1.5">
                            Precio Especial Rebajado ($ COP) *
                          </label>
                          <div className="relative max-w-xs">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold z-10">$</span>
                            <NumberInput
                              formatThousands={true}
                              step={1000}
                              value={nuevoPrecio}
                              onChange={(e) => setNuevoPrecio(e.target.value)}
                              placeholder="Ej. 18.000"
                              className="w-full pl-8 pr-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black focus:ring-2 focus:ring-rose-500"
                            />
                          </div>
                        </div>
                      )}

                      {(tipoEvento === "Añadir Insumos" || tipoEvento === "Edición Especial") && (
                        <div className="space-y-4">
                          {tipoEvento === "Edición Especial" && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                              <div className="flex flex-col justify-end">
                                <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1.5">
                                  Precio Especial de Festival ($ COP)
                                </label>
                                <input
                                  type="number"
                                  value={nuevoPrecio}
                                  onChange={(e) => setNuevoPrecio(e.target.value)}
                                  placeholder="Ej. 24000"
                                  className="w-full h-11 px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black text-rose-600 focus:ring-2 focus:ring-rose-500"
                                />
                              </div>
                              <div className="flex flex-col justify-end">
                                <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1.5">
                                  O Descuento de Campaña (%)
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  max="100"
                                  value={descuento}
                                  onChange={(e) => setDescuento(e.target.value)}
                                  placeholder="Ej. 15"
                                  className="w-full h-11 px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black focus:ring-2 focus:ring-rose-500"
                                />
                              </div>
                            </div>
                          )}

                          {/* Selector rápido de Toppings / Insumos Extra del Evento */}
                          <div>
                            <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1">
                              {tipoEvento === "Añadir Insumos"
                                ? "Topping(s) o Insumo(s) Extra del Evento *"
                                : "Toppings / Insumos Extra para esta Edición Especial (Opcional)"}
                            </label>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2">
                              Al agregar toppings aquí se reflejan automáticamente en la variante generada para cada producto seleccionado.
                            </p>
                            <div className="relative">
                              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                              <input
                                type="text"
                                value={insumoSearch}
                                onChange={(e) => setInsumoSearch(e.target.value)}
                                placeholder="Buscar insumo o topping extra (ej. Tocineta, Queso Cheddar, Jalapeños)..."
                                className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm focus:ring-2 focus:ring-rose-500"
                              />
                              {showInsumoDropdown && (
                                <div className="absolute z-20 left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                                  {filteredInsumos.map((ins) => (
                                    <button
                                      key={ins.id || ins.idInsumo}
                                      type="button"
                                      onClick={() => {
                                        const resolvedMedida = resolveRecetaUnidadYCantidad(ins);
                                        const idInsumoVal = ins.id || ins.idInsumo;
                                        const unitVal = resolvedMedida.unidadMedida || ins.unidadMedida || "und";
                                        const cantVal = resolvedMedida.cantidad || 1;
                                        setInsumosSeleccionados(prev => {
                                          const exists = prev.some(s => String(s.idInsumo || s.id) === String(idInsumoVal));
                                          if (exists) return prev;
                                          return [
                                            ...prev,
                                            { id: idInsumoVal, idInsumo: idInsumoVal, nombre: ins.nombre, cantidad: cantVal, unidad: unitVal, unidadMedida: unitVal }
                                          ];
                                        });
                                        addToppingToAllEventVariants(ins);
                                        setInsumoSearch("");
                                        setShowInsumoDropdown(false);
                                      }}
                                      className="w-full px-4 py-2 text-left text-xs hover:bg-rose-50 dark:hover:bg-gray-700 flex items-center justify-between cursor-pointer"
                                    >
                                      <span className="font-bold text-gray-800 dark:text-gray-200">{ins.nombre}</span>
                                      <span className="text-[10px] text-gray-400">Stock: {ins.stock || 0} {ins.unidadMedida}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            {insumosSeleccionados.length > 0 && (
                              <div className="mt-2.5 flex flex-wrap gap-2">
                                {insumosSeleccionados.map((insSel, idx) => {
                                  const selId = insSel.idInsumo || insSel.id || idx;
                                  const unitVal = insSel.unidadMedida || insSel.unidad || "und";
                                  return (
                                    <span
                                      key={selId}
                                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-xs font-bold text-purple-900 dark:text-purple-200"
                                    >
                                      <Gift className="w-3.5 h-3.5 text-purple-600" />
                                      <span>+ {insSel.nombre} ({insSel.cantidad || 1} {unitVal})</span>
                                      <button
                                        type="button"
                                        onClick={() => setInsumosSeleccionados(prev => prev.filter((_, i) => i !== idx))}
                                        className="text-red-500 hover:text-red-700 font-black ml-1 cursor-pointer"
                                        title="Quitar topping"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {tipoEvento === "2x1 / Combo Especial" && (
                        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 flex items-center gap-3">
                          <StreamlineDoubleBurger size={24} stroke={2} className="text-rose-600 shrink-0" />
                          <div>
                            <p className="text-xs font-black text-rose-950 dark:text-rose-200">Dinámica 2x1 Activada</p>
                            <p className="text-[11px] text-rose-800 dark:text-rose-300 leading-tight">
                              El sistema calculará automáticamente 2 unidades al precio de 1 tanto en el Punto de Venta (POS) como en el Menú Web del Comensal.
                            </p>
                          </div>
                        </div>
                      )}

                      {tipoEvento === "Hora Feliz / Oferta Relámpago" && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                            <div className="flex flex-col justify-end">
                              <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1.5">
                                Precio Flash Relámpago ($ COP)
                              </label>
                              <input
                                type="number"
                                value={nuevoPrecio}
                                onChange={(e) => setNuevoPrecio(e.target.value)}
                                placeholder="Ej. 17500"
                                className="w-full h-11 px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black text-red-600 focus:ring-2 focus:ring-rose-500"
                              />
                            </div>
                            <div className="flex flex-col justify-end">
                              <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1.5">
                                O Descuento Flash (%)
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="100"
                                value={descuento}
                                onChange={(e) => setDescuento(e.target.value)}
                                placeholder="Ej. 25"
                                className="w-full h-11 px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black focus:ring-2 focus:ring-rose-500"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* ── SECCIÓN VARIANTE DE EVENTO (TOPING EXTRA / EDICIÓN ESPECIAL) ── */}
                    {(tipoEvento === "Añadir Insumos" || tipoEvento === "Edición Especial") && productosSeleccionados.length > 0 && (
                      <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border-2 border-purple-200 dark:border-purple-800/70 space-y-4 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 dark:border-purple-900/50 pb-3">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                              <Layers className="w-4 h-4" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                                <span>Variante generada en Producto</span>
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-100 text-rose-800 border border-rose-200 inline-flex items-center gap-1">
                                  <Sparkles className="w-2.5 h-2.5" /> Hecha por evento
                                </span>
                              </h4>
                              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                Edita los insumos base de cada producto y los topping(s) extra que se están añadiendo.
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-4">
                          {productosSeleccionados.map((prodItem) => {
                            const pid = Number(prodItem.id || prodItem.idProducto);
                            const cfg = variantesEventoPorProd[pid] || {
                              nombre: "",
                              precio: "",
                              especificaciones: "",
                              estado: 1,
                              insumosBase: fichasBaseByProdMap[pid] || [],
                              toppingsExtra: insumosSeleccionados || []
                            };
                            const originalBase = fichasBaseByProdMap[pid] || [];
                            const prodBasePrice = Number(prodItem.precioBase || prodItem.precio || 0);
                            const isVarActive = Number(cfg.estado ?? 1) !== 0;
                            const extraQuery = (variantExtraInsumoSearch[pid] || "").trim();
                            const matchedExtraInsumos = extraQuery
                              ? (insumosBD || []).filter((ins) =>
                                  String(ins.nombre || "").toLowerCase().includes(extraQuery.toLowerCase()) &&
                                  !(cfg.toppingsExtra || []).some((t) => Number(t.idInsumo) === Number(ins.id || ins.idInsumo))
                                ).slice(0, 6)
                              : [];

                            return (
                              <div key={pid} className="p-3.5 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <p className="text-xs font-black text-gray-900 dark:text-gray-100">{prodItem.nombre}</p>
                                    <p className="text-[10.5px] text-gray-500">Precio base carta: ${prodBasePrice.toLocaleString("es-CO")}</p>
                                  </div>

                                  {/* Switch Activar/Inactivar Variante */}
                                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                                    <span className={`text-[11px] font-bold ${isVarActive ? "text-emerald-700 dark:text-emerald-400" : "text-gray-400"}`}>
                                      {isVarActive ? "Variante Activa (visible en clientes)" : "Variante Inactiva (oculta)"}
                                    </span>
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={isVarActive}
                                      onClick={() => updateVariantField(pid, "estado", isVarActive ? 0 : 1)}
                                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                        isVarActive ? "bg-emerald-600" : "bg-gray-300 dark:bg-gray-700"
                                      }`}
                                    >
                                      <span
                                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                          isVarActive ? "translate-x-4.5" : "translate-x-1"
                                        }`}
                                      />
                                    </button>
                                  </label>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div>
                                    <label className="block text-[10px] font-black uppercase text-gray-600 dark:text-gray-400 mb-1">
                                      Nombre de la variante
                                    </label>
                                    <input
                                      type="text"
                                      value={cfg.nombre}
                                      onChange={(e) => updateVariantField(pid, "nombre", e.target.value)}
                                      placeholder={nombreEvento.trim() || `${prodItem.nombre} (${tipoEvento})`}
                                      className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-black uppercase text-gray-600 dark:text-gray-400 mb-1">
                                      Precio de la variante ($ COP)
                                    </label>
                                    <input
                                      type="number"
                                      value={cfg.precio}
                                      onChange={(e) => updateVariantField(pid, "precio", e.target.value)}
                                      placeholder={nuevoPrecio ? String(nuevoPrecio) : String(prodBasePrice)}
                                      className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold"
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[10px] font-black uppercase text-gray-600 dark:text-gray-400 mb-1">
                                    Especificaciones para cocina y cliente (de esta variante)
                                  </label>
                                  <input
                                    type="text"
                                    value={cfg.especificaciones}
                                    onChange={(e) => updateVariantField(pid, "especificaciones", e.target.value)}
                                    placeholder={descripcion.trim() || "Ej. Preparación especial de evento, dorado extra..."}
                                    className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs"
                                  />
                                </div>

                                {/* Insumos base editables */}
                                <div className="space-y-1.5 pt-1">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10.5px] font-black uppercase tracking-wider text-gray-700 dark:text-gray-300">
                                      Insumos base del producto ({(cfg.insumosBase || []).length}) — Editables
                                    </span>
                                    {originalBase.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => restoreVariantBaseInsumos(pid)}
                                        className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                                      >
                                        <RotateCcw className="w-3 h-3" /> Restaurar base
                                      </button>
                                    )}
                                  </div>

                                  {(!cfg.insumosBase || cfg.insumosBase.length === 0) ? (
                                    <p className="text-[11px] text-gray-400 italic bg-white dark:bg-gray-800 px-3 py-2 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                                      Sin insumos base en Ficha Técnica (o fueron removidos). Usa &quot;Restaurar base&quot; si deseas recargarlos.
                                    </p>
                                  ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                      {cfg.insumosBase.map((baseIns) => (
                                        <div
                                          key={baseIns.idInsumo}
                                          className="flex items-center justify-between gap-2 bg-white dark:bg-gray-800 px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs"
                                        >
                                          <div className="min-w-0 flex-1">
                                            <span className="font-bold text-gray-800 dark:text-gray-200 truncate block">{baseIns.nombre}</span>
                                            <span className="text-[9.5px] font-bold text-slate-400 uppercase">Base editable</span>
                                          </div>
                                          <div className="flex items-center gap-1 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => updateVariantBaseQty(pid, baseIns.idInsumo, Math.max(0.1, Number((Number(baseIns.cantidad) - 0.5).toFixed(2))))}
                                              className="w-5 h-5 rounded bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 font-black cursor-pointer"
                                            >
                                              -
                                            </button>
                                            <input
                                              type="number"
                                              min="0.01"
                                              step="any"
                                              value={baseIns.cantidad}
                                              onChange={(e) => updateVariantBaseQty(pid, baseIns.idInsumo, e.target.value)}
                                              className="w-12 text-center text-xs font-black bg-transparent border border-gray-200 dark:border-gray-600 rounded px-1 py-0.5"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => updateVariantBaseQty(pid, baseIns.idInsumo, Number((Number(baseIns.cantidad) + 0.5).toFixed(2)))}
                                              className="w-5 h-5 rounded bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 font-black cursor-pointer"
                                            >
                                              +
                                            </button>
                                            <span className="text-[10px] text-gray-500 ml-0.5">{baseIns.unidadMedida}</span>
                                            <button
                                              type="button"
                                              onClick={() => removeVariantBaseInsumo(pid, baseIns.idInsumo)}
                                              className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                                              title="Quitar de esta variante"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {/* Toppings / Insumos extra añadidos al producto */}
                                <div className="space-y-1.5 pt-2 border-t border-gray-200 dark:border-gray-700">
                                  <span className="text-[10.5px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 block">
                                    Topping(s) / Insumo(s) Extra Añadidos al Producto ({(cfg.toppingsExtra || []).length})
                                  </span>

                                  {(cfg.toppingsExtra || []).length > 0 && (
                                    <div className="space-y-1.5">
                                      {cfg.toppingsExtra.map((tp) => (
                                        <div
                                          key={tp.idInsumo}
                                          className="flex items-center justify-between gap-2 bg-purple-50/90 dark:bg-purple-950/40 px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 text-xs"
                                        >
                                          <div className="min-w-0 flex-1 flex items-center gap-2">
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase shrink-0">
                                              + Topping Extra
                                            </span>
                                            <span className="font-black text-purple-950 dark:text-purple-100 truncate">{tp.nombre}</span>
                                          </div>
                                          <div className="flex items-center gap-1 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => updateVariantExtraToppingQty(pid, tp.idInsumo, Math.max(0.1, Number((Number(tp.cantidad) - 1).toFixed(2))))}
                                              className="w-5 h-5 rounded bg-white dark:bg-gray-800 border border-purple-300 text-purple-800 font-black cursor-pointer"
                                            >
                                              -
                                            </button>
                                            <input
                                              type="number"
                                              min="0.01"
                                              step="any"
                                              value={tp.cantidad}
                                              onChange={(e) => updateVariantExtraToppingQty(pid, tp.idInsumo, e.target.value)}
                                              className="w-12 text-center text-xs font-black bg-white dark:bg-gray-800 border border-purple-300 rounded px-1 py-0.5"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => updateVariantExtraToppingQty(pid, tp.idInsumo, Number((Number(tp.cantidad) + 1).toFixed(2)))}
                                              className="w-5 h-5 rounded bg-white dark:bg-gray-800 border border-purple-300 text-purple-800 font-black cursor-pointer"
                                            >
                                              +
                                            </button>
                                            <span className="text-[10px] font-bold text-purple-800 dark:text-purple-300 ml-0.5">{tp.unidadMedida}</span>
                                            <button
                                              type="button"
                                              onClick={() => removeVariantExtraTopping(pid, tp.idInsumo)}
                                              className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                                              title="Quitar topping"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <div className="relative">
                                    <Plus className="w-3.5 h-3.5 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                      type="text"
                                      value={variantExtraInsumoSearch[pid] || ""}
                                      onChange={(e) => setVariantExtraInsumoSearch((prev) => ({ ...prev, [pid]: e.target.value }))}
                                      placeholder="Añadir topping/insumo extra a esta variante..."
                                      className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-gray-800 border border-purple-200 dark:border-purple-800 rounded-xl text-xs"
                                    />
                                    {matchedExtraInsumos.length > 0 && (
                                      <div className="absolute z-20 left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg max-h-40 overflow-y-auto">
                                        {matchedExtraInsumos.map((ins) => (
                                          <button
                                            key={ins.id || ins.idInsumo}
                                            type="button"
                                            onClick={() => addVariantExtraTopping(pid, ins)}
                                            className="w-full px-3 py-1.5 text-left text-xs hover:bg-purple-50 dark:hover:bg-gray-700 flex items-center justify-between cursor-pointer"
                                          >
                                            <span className="font-bold text-gray-800 dark:text-gray-200">+ {ins.nombre}</span>
                                            <span className="text-[10px] text-gray-400">{ins.unidadMedida}</span>
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Subida de Banner Promocional */}
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-3.5 shadow-xs">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4 text-rose-600" />
                          <span>Banner Promocional de la Campaña</span>
                        </label>
                        <span className="text-[10px] text-gray-400 font-bold">Panorámico (carrusel & catálogo)</span>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <div className="w-full sm:w-44 h-24 rounded-2xl bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 overflow-hidden flex items-center justify-center shrink-0">
                          {imagePreviewUrl || eventoImagen ? (
                            <img src={imagePreviewUrl || eventoImagen} alt="Banner" className="w-full h-full object-cover" />
                          ) : (
                            <div className="text-center text-gray-400 p-2">
                              <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-50" />
                              <span className="text-[10px] font-bold">Sin banner</span>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 space-y-2 w-full">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={uploadingImage}
                              className="px-4 py-2 bg-linear-to-r from-[#881337] to-[#9F1239] hover:from-[#70102D] hover:to-[#881337] text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              {uploadingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                              <span>{uploadingImage ? "Subiendo a Cloudinary..." : imagePreviewUrl || eventoImagen ? "Cambiar Imagen desde PC" : "Subir Banner desde PC"}</span>
                            </button>
                            {(imagePreviewUrl || eventoImagen) && (
                              <button
                                type="button"
                                onClick={handleRemoveImage}
                                className="px-3 py-2 text-xs text-red-500 hover:text-red-700 font-bold cursor-pointer"
                              >
                                Quitar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowManualUrl(p => !p)}
                              className="text-xs text-rose-600 hover:underline font-semibold ml-auto cursor-pointer"
                            >
                              {showManualUrl ? "Ocultar URL manual" : "O ingresar URL..."}
                            </button>
                          </div>
                          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageSelected} className="hidden" />
                          {showManualUrl && (
                            <input
                              type="text"
                              value={eventoImagen}
                              onChange={(e) => { setEventoImagen(e.target.value); setImagePreviewUrl(e.target.value); }}
                              placeholder="https://images.unsplash.com/..."
                              className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-medium"
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Vigencia & Fechas */}
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-4 shadow-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2 rounded-xl ${isTemporal ? "bg-rose-100 dark:bg-rose-950/40 text-rose-600" : "bg-gray-100 dark:bg-gray-800 text-gray-500"}`}>
                            <CalendarClock className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-gray-100">
                              {isTemporal ? "Campaña con Vigencia Temporal" : "Campaña Permanente"}
                            </p>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400">
                              {isTemporal ? "Estará activa únicamente entre las fechas programadas" : "Permanecerá activa de forma continua hasta que la desactives"}
                            </p>
                          </div>
                        </div>

                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isTemporal}
                            onChange={(e) => setIsTemporal(e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-600"></div>
                        </label>
                      </div>

                      {isTemporal && (
                        <div className="pt-3 border-t border-gray-100 dark:border-gray-800 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] font-black uppercase text-gray-700 dark:text-gray-300 mb-1">
                              Fecha de Inicio *
                            </label>
                            <input
                              type="date"
                              value={fechaInicio}
                              onChange={(e) => setFechaInicio(e.target.value)}
                              className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-rose-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-black uppercase text-gray-700 dark:text-gray-300 mb-1">
                              Fecha de Finalización *
                            </label>
                            <input
                              type="date"
                              value={fechaFin}
                              onChange={(e) => setFechaFin(e.target.value)}
                              className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-rose-500"
                            />
                          </div>

                          {diasVigenciaCampaña !== null && (
                            <div className="sm:col-span-2 p-2.5 bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-rose-600" />
                              <span>Duración calculada: <strong>{diasVigenciaCampaña} días</strong> (del {fechaInicio} al {fechaFin}).</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Columna Derecha: Resumen Final y Vista Previa */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="bg-white dark:bg-linear-to-br dark:from-gray-900 dark:to-gray-950 p-5 rounded-3xl text-gray-900 dark:text-white shadow-xl border border-gray-200 dark:border-gray-800 sticky top-2 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Vista Previa & Resumen Final</span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-xs">
                          Listo para Publicar
                        </span>
                      </div>

                      <div className="bg-gray-50 dark:bg-gray-900 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800">
                        <div className="relative h-28 bg-gray-200 dark:bg-gray-800 overflow-hidden">
                          {imagePreviewUrl || eventoImagen || currentProducto?.imagen || productosSeleccionados[0]?.imagen ? (
                            <img
                              src={imagePreviewUrl || eventoImagen || currentProducto?.imagen || productosSeleccionados[0]?.imagen}
                              alt="Vista previa"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                              <Utensils className="w-7 h-7 opacity-40 mb-1" />
                              <span className="text-[10px] font-bold">Sin banner de campaña</span>
                            </div>
                          )}
                        </div>
                        <div className="p-3.5 space-y-1.5 text-xs">
                          <p className="font-black text-rose-600 dark:text-rose-400 uppercase">{nombreEvento || "Título de la Campaña"}</p>
                          <p className="font-bold text-gray-900 dark:text-white truncate">
                            {productosSeleccionados.map(p => p.nombre).join(", ") || "Platillos seleccionados"}
                          </p>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-2">{descripcion || "Sin especificaciones adicionales"}</p>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="p-3 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-200/80 dark:border-white/10 flex items-center justify-between">
                          <div>
                            <p className="text-[10px] text-gray-500 dark:text-gray-400 uppercase font-black">Tipo de Evento</p>
                            <p className="font-bold text-gray-900 dark:text-white">
                              {tipoEvento === "Añadir Insumos" ? "Topping Extra (Crea Variante)" : tipoEvento}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-red-600 text-white shadow-xs">
                            {tipoEvento === "Descuento"
                              ? `${descuento || 15}% OFF`
                              : tipoEvento === "2x1 / Combo Especial"
                              ? "2X1"
                              : tipoEvento === "Añadir Insumos"
                              ? "+ VARIANTE"
                              : tipoEvento === "Edición Especial"
                              ? "EDICIÓN"
                              : "OFERTA"}
                          </span>
                        </div>

                        {(tipoEvento === "Añadir Insumos" || tipoEvento === "Edición Especial") && (
                          <div className="p-3 bg-purple-50 dark:bg-purple-950/40 rounded-2xl border border-purple-200 dark:border-purple-800/60 flex items-start gap-2.5">
                            <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="text-[10px] text-purple-700 dark:text-purple-300 uppercase font-black">
                                Variante Creada por Evento ({productosSeleccionados.length})
                              </p>
                              <p className="font-bold text-purple-950 dark:text-purple-100 text-[11px] mt-0.5">
                                Guardará insumos base editables y toppings extra con interruptor Activo/Inactivo.
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="p-3 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-200/80 dark:border-white/10 flex items-center justify-between">
                          <div>
                            <p className="text-[10px] text-gray-500 dark:text-gray-400 uppercase font-black">Vigencia</p>
                            <p className="font-bold text-gray-900 dark:text-white">
                              {isTemporal ? `${diasVigenciaCampaña || 0} días (${fechaInicio} a ${fechaFin})` : "Permanente"}
                            </p>
                          </div>
                          <CalendarClock className="w-4 h-4 text-rose-500" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ═══════════════════════════════════════════════════════════════════════
              MODALIDAD B: CREAR UN NUEVO PRODUCTO ESPECIAL DE EVENTO
          ═══════════════════════════════════════════════════════════════════════════ */}
          {modoCrearProducto && (
            <>
              {/* ── PASO 1: DATOS DEL PLATILLO & OFERTA ── */}
              {activeStep === 1 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in duration-200">
                  <div className="lg:col-span-7 space-y-4">
                    {/* Formato del Festival */}
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-3 shadow-xs">
                      <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200">
                        Formato / Dinámica del Platillo Especial *
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {PROD_EVENT_TYPES.map(t => {
                          const isSel = prodTipoEvento === t.value;
                          const Icon = t.icon;
                          return (
                            <button
                              key={t.value}
                              type="button"
                              onClick={() => {
                                setProdTipoEvento(t.value);
                                if (t.value === "COMBO_ESPECIAL") {
                                  setConfigCombo(prev => ({ ...prev, esCombo: true }));
                                  setProdCategoria(2); // Auto-asignar a Combos
                                  if (!nombreEvento) setNombreEvento("Combo Festivo Especial");
                                } else {
                                  setConfigCombo(prev => ({ ...prev, esCombo: false }));
                                  if (t.value === "2X1" && prodPrecioRegular && !prodPrecioEvento) {
                                    setProdPrecioEvento(prodPrecioRegular);
                                  } else if (t.value === "DESCUENTO" && prodPrecioRegular && !prodPrecioEvento) {
                                    setProdPrecioEvento(String(Math.round(Number(prodPrecioRegular) * 0.85)));
                                  } else if (t.value === "EDICION_LIMITADA" && prodCategoria === 2) {
                                    setProdCategoria(3); // Reset a Hamburguesas
                                  }
                                }
                              }}
                              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                                isSel
                                  ? t.activeCls
                                  : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600"
                              }`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-black text-xs flex items-center gap-1.5">
                                  <Icon size={14} stroke={2} />
                                  <span>{t.label}</span>
                                </span>
                                {isSel && <CheckCircle2 className="w-4 h-4 text-rose-600" />}
                              </div>
                              <p className="text-[10px] text-gray-500 line-clamp-2">{t.desc}</p>
                            </button>
                          );
                        })}
                      </div>

                      {/* Banner Explicativo Dinámico según Formato */}
                      {prodTipoEvento === "COMBO_ESPECIAL" && (
                        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5">
                          <StreamlineDoubleBurger className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-black text-rose-900 dark:text-rose-200">Formato Combo Festivo Activo</p>
                            <p className="text-[11px] text-rose-800/80 dark:text-rose-300/80 leading-relaxed">
                              Este platillo se registrará en la categoría <strong>Combos</strong>. Abajo podrás seleccionar las bebidas acompañantes y armar el paquete gastronómico completo.
                            </p>
                          </div>
                        </div>
                      )}

                      {prodTipoEvento === "2X1" && (
                        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5">
                          <Tag className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-black text-rose-900 dark:text-rose-200">Dinámica 2x1 Culinaria Activa</p>
                            <p className="text-[11px] text-rose-800/80 dark:text-rose-300/80 leading-relaxed">
                              El comensal lleva <strong>2 unidades</strong> por el precio fijado. El sistema calculará el valor equivalente por porción y aplicará la insignia 2X1.
                            </p>
                          </div>
                        </div>
                      )}

                      {prodTipoEvento === "DESCUENTO" && (
                        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-2.5">
                          <Percent className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-black text-emerald-900 dark:text-emerald-200">Descuento Directo sobre Carta</p>
                            <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 leading-relaxed">
                              Define el precio regular de carta y el precio rebajado exclusivo para este festival. Puedes usar los botones de descuento rápido abajo.
                            </p>
                          </div>
                        </div>
                      )}

                      {prodTipoEvento === "EDICION_LIMITADA" && (
                        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5">
                          <Crown className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-black text-rose-900 dark:text-rose-200">Platillo Conmemorativo de Festival</p>
                            <p className="text-[11px] text-rose-800/80 dark:text-rose-300/80 leading-relaxed">
                              Receta de autor creada para el festival conmemorativo (Burger Fest, Salchipapa Fest, etc.). Se publicará con su sello de Edición Especial.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Datos Principales */}
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-3.5 shadow-xs">
                      <div>
                        <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1">
                          Título del Evento / Festival *
                        </label>
                        <input
                          type="text"
                          value={nombreEvento}
                          onChange={(e) => setNombreEvento(e.target.value)}
                          placeholder="Ej. Burger Fest 2026, Festival de Temporada..."
                          className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold focus:ring-2 focus:ring-rose-500"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1">
                            Nombre del Platillo en Menú *
                          </label>
                          <input
                            type="text"
                            value={prodNombre}
                            onChange={(e) => setProdNombre(e.target.value)}
                            placeholder="Ej. Hamburguesa Fest Trufada..."
                            className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold focus:ring-2 focus:ring-rose-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1">
                            Categoría *
                          </label>
                          <select
                            value={prodCategoria}
                            onChange={(e) => setProdCategoria(Number(e.target.value))}
                            className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold focus:ring-2 focus:ring-rose-500"
                          >
                            {categoriasBD.filter(c => c.idCategoriaProducto !== 0).map(cat => (
                              <option key={cat.idCategoriaProducto || cat.id} value={cat.idCategoriaProducto || cat.id}>
                                {cat.nombre}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Precios (Regular vs Promocional con cálculo dinámico según formato) */}
                      <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                          <div className="flex flex-col justify-end">
                            <label className="text-[11px] font-black uppercase text-gray-700 dark:text-gray-300 mb-1.5 min-h-[2rem] flex items-end">
                              {prodTipoEvento === "COMBO_ESPECIAL" ? "Precio Combo Regular ($ COP) *" : "Precio Carta Regular ($ COP) *"}
                            </label>
                            <NumberInput
                              formatThousands={true}
                              step={1000}
                              value={prodPrecioRegular}
                              onChange={(e) => {
                                const val = e.target.value;
                                setProdPrecioRegular(val);
                                if (prodTipoEvento === "2X1" && !prodPrecioEvento) {
                                  setProdPrecioEvento(val);
                                }
                              }}
                              placeholder={prodTipoEvento === "COMBO_ESPECIAL" ? "Ej. 38.000" : "Ej. 28.000"}
                              className="w-full h-11 px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black focus:ring-2 focus:ring-rose-500"
                            />
                          </div>

                          <div className="flex flex-col justify-end">
                            <label className="text-[11px] font-black uppercase text-gray-700 dark:text-gray-300 mb-1.5 min-h-[2rem] flex items-end">
                              {prodTipoEvento === "COMBO_ESPECIAL"
                                ? "Precio Combo Festivo ($ COP) *"
                                : prodTipoEvento === "2X1"
                                ? "Precio Promoción 2x1 ($ COP) *"
                                : "Precio Especial Evento ($ COP) *"}
                            </label>
                            <NumberInput
                              formatThousands={true}
                              step={1000}
                              value={prodPrecioEvento}
                              onChange={(e) => setProdPrecioEvento(e.target.value)}
                              placeholder={prodTipoEvento === "COMBO_ESPECIAL" ? "Ej. 34.000" : prodTipoEvento === "2X1" ? "Ej. 20.000" : "Ej. 22.000"}
                              className="w-full h-11 px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black text-red-600 focus:ring-2 focus:ring-rose-500"
                            />
                          </div>
                        </div>

                        {/* Botones de descuento rápido si es formato Descuento */}
                        {prodTipoEvento === "DESCUENTO" && (
                          <div className="flex items-center gap-1.5 flex-wrap pt-1">
                            <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">Descuento rápido:</span>
                            {[10, 15, 20, 25, 30].map(pct => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => {
                                  const reg = Number(prodPrecioRegular) || 0;
                                  if (reg > 0) {
                                    setProdPrecioEvento(String(Math.round(reg * (1 - pct / 100))));
                                  }
                                }}
                                className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/80 text-emerald-800 dark:text-emerald-300 transition cursor-pointer"
                              >
                                -{pct}%
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Cálculo dinámico en tiempo real */}
                        {prodPrecioRegular && prodPrecioEvento && (
                          <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-gray-800 border border-rose-200/80 dark:border-gray-700 flex items-center justify-between text-xs">
                            {prodTipoEvento === "2X1" ? (
                              <span className="font-bold text-rose-950 dark:text-rose-200">
                                🔥 <strong>Lleva 2 por ${Number(prodPrecioEvento).toLocaleString("es-CO")} COP</strong> (Valor equiv. por unidad: ${Math.round(Number(prodPrecioEvento) / 2).toLocaleString("es-CO")} COP)
                              </span>
                            ) : (
                              <>
                                <span className="text-gray-600 dark:text-gray-300">
                                  Ahorro para el comensal:
                                  <strong className="text-emerald-600 dark:text-emerald-400 ml-1">
                                    ${Math.max(0, Number(prodPrecioRegular) - Number(prodPrecioEvento)).toLocaleString("es-CO")} COP
                                  </strong>
                                </span>
                                <span className="font-black text-rose-600 dark:text-rose-400">
                                  {Math.round(((Number(prodPrecioRegular) - Number(prodPrecioEvento)) / Number(prodPrecioRegular)) * 100)}% OFF
                                </span>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Configuración Dinámica y Elegible de Bebidas si es COMBO_ESPECIAL */}
                      {prodTipoEvento === "COMBO_ESPECIAL" && (
                        <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/90 dark:border-rose-800/60 space-y-3.5 shadow-2xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rose-200/60 dark:border-rose-800/40 pb-2.5">
                            <span className="text-xs font-black text-rose-950 dark:text-rose-200 flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-rose-600" />
                              <span>Bebidas Incluidas en el Combo Festivo</span>
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-rose-800 dark:text-rose-300">¿Cuántas bebidas incluye?</span>
                              <div className="flex items-center gap-1 bg-white dark:bg-gray-800 rounded-xl border border-rose-300 dark:border-rose-700 p-0.5 shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => setConfigCombo(c => ({ ...c, cantidadBebidas: Math.max(1, (c.cantidadBebidas || 1) - 1) }))}
                                  className="w-6 h-6 flex items-center justify-center rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-900 dark:text-rose-200 font-black cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="px-2 text-xs font-black text-rose-950 dark:text-rose-100">{configCombo.cantidadBebidas || 1}</span>
                                <button
                                  type="button"
                                  onClick={() => setConfigCombo(c => ({ ...c, cantidadBebidas: (c.cantidadBebidas || 1) + 1 }))}
                                  className="w-6 h-6 flex items-center justify-center rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-900 dark:text-rose-200 font-black cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                              <span className="text-xs font-bold text-rose-900 dark:text-rose-300">
                                {configCombo.cantidadBebidas === 1 ? "bebida" : "bebidas"}
                              </span>
                            </div>
                          </div>

                          {/* Modo de Selección de Bebidas */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                              Opciones elegibles para el comensal:
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setComboModoBebidas("todas");
                                  setConfigCombo(c => ({ ...c, bebidasPermitidas: [] }));
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                  comboModoBebidas === "todas"
                                    ? "bg-rose-600 text-white shadow-2xs"
                                    : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                                }`}
                              >
                                Todas las Bebidas ({todasBebidas.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setComboModoBebidas("especificas");
                                  if (!configCombo.bebidasPermitidas || configCombo.bebidasPermitidas.length === 0) {
                                    setConfigCombo(c => ({ ...c, bebidasPermitidas: todasBebidas.slice(0, 4).map(b => b.id || b.idProducto) }));
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                  comboModoBebidas === "especificas"
                                    ? "bg-rose-600 text-white shadow-2xs"
                                    : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                                }`}
                              >
                                Personalizar Lista
                              </button>
                            </div>
                          </div>

                          {/* Cuadrícula interactiva de bebidas */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto p-1 scrollbar-thin">
                            {todasBebidas.map(b => {
                              const bId = b.id || b.idProducto;
                              const isPermitida = comboModoBebidas === "todas" || (configCombo.bebidasPermitidas || []).includes(bId);
                              return (
                                <button
                                  key={bId}
                                  type="button"
                                  onClick={() => {
                                    if (comboModoBebidas === "todas") {
                                      setComboModoBebidas("especificas");
                                      setConfigCombo(c => ({
                                        ...c,
                                        bebidasPermitidas: todasBebidas.filter(x => (x.id || x.idProducto) !== bId).map(x => x.id || x.idProducto)
                                      }));
                                    } else {
                                      const currentList = configCombo.bebidasPermitidas || [];
                                      const newList = currentList.includes(bId)
                                        ? currentList.filter(id => id !== bId)
                                        : [...currentList, bId];
                                      setConfigCombo(c => ({ ...c, bebidasPermitidas: newList }));
                                    }
                                  }}
                                  className={`p-2 rounded-xl text-left border transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                                    isPermitida
                                      ? "bg-white dark:bg-gray-800 border-rose-500 shadow-2xs ring-1 ring-rose-400/40 text-gray-900 dark:text-gray-100"
                                      : "bg-gray-100/60 dark:bg-gray-900/60 border-gray-200 dark:border-gray-800 opacity-55 text-gray-500"
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="w-5 h-5 rounded-md bg-rose-100 dark:bg-rose-900/50 text-rose-700 flex items-center justify-center text-[10px] shrink-0">🥤</span>
                                    <span className="text-[11px] font-bold truncate leading-tight">{b.nombre}</span>
                                  </div>
                                  {isPermitida && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 mb-1">
                          Descripción Culinaria para Comensales
                        </label>
                        <textarea
                          rows={2}
                          value={prodDescripcion}
                          onChange={(e) => setProdDescripcion(e.target.value)}
                          placeholder="Describe la experiencia de sabor, ingredientes exclusivos y presentación..."
                          className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Columna Derecha: Foto del Platillo y Vista Previa (5 columnas) */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-3.5 shadow-xs">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4 text-rose-600" />
                          <span>Fotografía del Platillo</span>
                        </label>
                        <span className="text-[10px] text-gray-400 font-bold">1:1 o 16:9</span>
                      </div>

                      <div className="h-44 rounded-2xl bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 overflow-hidden flex items-center justify-center relative shadow-inner">
                        {imagePreviewUrl || prodImagen ? (
                          <img src={imagePreviewUrl || prodImagen} alt="Foto producto" className="w-full h-full object-cover" />
                        ) : (
                          <div className="text-center text-gray-400 p-4">
                            <Utensils className="w-8 h-8 mx-auto mb-1 opacity-50" />
                            <span className="text-xs font-bold">Sin fotografía del platillo</span>
                          </div>
                        )}
                        {uploadingImage && (
                          <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-xs font-bold gap-2">
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span>Subiendo a Cloudinary...</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingImage}
                          className="flex-1 py-2.5 bg-linear-to-r from-[#881337] to-[#9F1239] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                        >
                          <UploadCloud className="w-4 h-4" />
                          <span>{imagePreviewUrl || prodImagen ? "Cambiar Foto desde PC" : "Subir Foto desde PC"}</span>
                        </button>
                        {(imagePreviewUrl || prodImagen) && (
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="px-3 py-2 text-xs text-red-500 hover:text-red-700 font-bold cursor-pointer"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageSelected} className="hidden" />
                    </div>

                    {/* Resumen de Ahorro para el Comensal */}
                    {prodPrecioRegular && prodPrecioEvento && Number(prodPrecioRegular) > Number(prodPrecioEvento) && (
                      <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                        <div>
                          <p className="text-[10px] uppercase font-black text-emerald-800 dark:text-emerald-300">Ahorro para el Comensal</p>
                          <p className="text-sm font-black text-emerald-900 dark:text-emerald-100">
                            -${(Number(prodPrecioRegular) - Number(prodPrecioEvento)).toLocaleString("es-CO")} COP
                          </p>
                        </div>
                        <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-600 text-white shadow-xs">
                          {Math.round(((Number(prodPrecioRegular) - Number(prodPrecioEvento)) / Number(prodPrecioRegular)) * 100)}% OFF
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── PASO 2: ARMADOR DE COMBO O FICHA TÉCNICA DEL PRODUCTO ── */}
              {activeStep === 2 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {prodTipoEvento === "COMBO_ESPECIAL" || configCombo.esCombo ? (
                    /* ── ARMADOR DE COMBO (AGRUPACIÓN VIRTUAL DE PRODUCTOS EXISTENTES) ── */
                    <div className="space-y-4">
                      {/* Banner Pedagógico de Regla de Negocio */}
                      <div className="bg-rose-50 dark:bg-rose-950/40 p-4 sm:p-5 rounded-2xl border border-rose-200 dark:border-rose-900/60 flex items-start gap-3 shadow-xs">
                        <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <StreamlineDoubleBurger className="w-5 h-5 text-white" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-xs font-black uppercase tracking-wider text-rose-950 dark:text-rose-200">
                            Agrupación Virtual de Productos Existentes
                          </h4>
                          <p className="text-xs text-rose-900/80 dark:text-rose-300/80 leading-relaxed">
                            El combo funciona como una <strong>agrupación virtual</strong> que vincula artículos que <strong>ya existen en tu catálogo</strong> (ej. Hamburguesas, Papas, Entradas). No requiere crear una receta de insumos crudos: cuando un comensal lo compra, el sistema descuenta automáticamente cada producto individual de tu inventario.
                          </p>
                        </div>
                      </div>

                      {/* Buscador y Selector de Productos del Menú */}
                      <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-3xl border border-gray-200/80 dark:border-gray-700/80 space-y-4 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div>
                            <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                              <Search className="w-4 h-4 text-rose-600" />
                              <span>Seleccionar Productos para el Combo</span>
                            </label>
                            <p className="text-[11px] text-gray-500">
                              Busca y agrega los platillos que componen este paquete gastronómico
                            </p>
                          </div>
                          <span className="text-xs font-black text-rose-700 dark:text-rose-300 bg-rose-100/70 dark:bg-rose-950/60 px-3 py-1 rounded-xl">
                            {configCombo.productosAsociados?.length || 0} productos vinculados
                          </span>
                        </div>

                        {/* Buscador + Píldoras de Categoría */}
                        <div className="space-y-2.5">
                          <div className="relative">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                              type="text"
                              value={comboSearch}
                              onChange={(e) => setComboSearch(e.target.value)}
                              placeholder="Buscar por nombre (ej. Hamburguesa Clásica, Papas Francesas...)"
                              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-rose-500"
                            />
                            {comboSearch && (
                              <button
                                type="button"
                                onClick={() => setComboSearch("")}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-bold cursor-pointer"
                              >
                                Limpiar
                              </button>
                            )}
                          </div>

                          {categoriasProductosCombo.length > 2 && (
                            <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-1 scrollbar-none">
                              {categoriasProductosCombo.map(cat => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setFiltroCatCombo(cat)}
                                  className={`px-3 py-1 rounded-xl text-[11px] font-bold capitalize transition shrink-0 cursor-pointer ${
                                    filtroCatCombo === cat
                                      ? "bg-rose-600 text-white shadow-xs"
                                      : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 border border-gray-200 dark:border-gray-700"
                                  }`}
                                >
                                  {cat === "todas" ? "Todos los productos" : cat}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Catálogo de Productos Elegibles para Añadir */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto p-1 scrollbar-thin">
                          {productosComboFiltrados.length === 0 ? (
                            <div className="col-span-full py-8 text-center text-xs text-gray-400 bg-gray-50 dark:bg-gray-900/40 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800">
                              No se encontraron platillos disponibles con ese criterio.
                            </div>
                          ) : (
                            productosComboFiltrados.map((prod) => {
                              const pId = prod.id || prod.idProducto;
                              const itemEnCombo = (configCombo.productosAsociados || []).find(
                                (a) => String(a.idProducto || a.id) === String(pId)
                              );
                              return (
                                <div
                                  key={pId}
                                  onClick={() => agregarProductoACombo(prod)}
                                  className={`p-2.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 select-none ${
                                    itemEnCombo
                                      ? "bg-rose-50/80 dark:bg-rose-950/40 border-rose-500 ring-1 ring-rose-400/40 shadow-xs"
                                      : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700/80 hover:border-rose-300 hover:bg-rose-50/30 dark:hover:bg-gray-800"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-rose-100/70 dark:bg-rose-950/50 flex items-center justify-center shrink-0 overflow-hidden border border-rose-200/50 dark:border-rose-800/40">
                                      {prod.imagen && (prod.imagen.startsWith("http") || prod.imagen.startsWith("/")) ? (
                                        <img src={prod.imagen} alt={prod.nombre} className="w-full h-full object-cover" />
                                      ) : (
                                        <FoodIcon name={prod.categoria || prod.nombre} size={18} />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate" title={prod.nombre}>
                                        {prod.nombre}
                                      </p>
                                      <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                                        ${Number(prod.precio || 0).toLocaleString("es-CO")} COP
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {itemEnCombo ? (
                                      <span className="text-[10px] font-black text-rose-800 dark:text-rose-200 bg-rose-100 dark:bg-rose-900/60 px-2 py-0.5 rounded-lg">
                                        {itemEnCombo.cantidad} en combo
                                      </span>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        agregarProductoACombo(prod);
                                      }}
                                      className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition cursor-pointer shadow-xs"
                                      title="Agregar al combo"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Productos ya incluidos en el Combo */}
                      <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-3xl border border-gray-200/80 dark:border-gray-700/80 space-y-3.5 shadow-xs">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                            <Layers className="w-4 h-4 text-rose-600" />
                            <span>Composición del Combo ({configCombo.productosAsociados?.length || 0} artículos)</span>
                          </h4>
                          <span className="text-[11px] text-gray-500">
                            Ajusta la cantidad de cada producto
                          </span>
                        </div>

                        {Array.isArray(configCombo.productosAsociados) && configCombo.productosAsociados.length > 0 ? (
                          <div className="space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {configCombo.productosAsociados.map((item, idx) => {
                                const itemSubtotal = (Number(item.precio || 0) * (item.cantidad || 1));
                                return (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between gap-2.5 p-3 bg-gray-50/80 dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 text-xs shadow-2xs"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-9 h-9 rounded-xl bg-rose-100/70 dark:bg-rose-950/40 flex items-center justify-center shrink-0 overflow-hidden border border-rose-200/50 dark:border-rose-800/40">
                                        {item.imagen && (item.imagen.startsWith("http") || item.imagen.startsWith("/")) ? (
                                          <img src={item.imagen} alt={item.nombre} className="w-full h-full object-cover" />
                                        ) : (
                                          <FoodIcon name={item.nombre} size={18} />
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <span className="font-bold text-gray-900 dark:text-gray-100 block truncate" title={item.nombre}>
                                          {item.nombre}
                                        </span>
                                        <div className="flex items-center gap-1 text-[10.5px] text-gray-500">
                                          <span>${Number(item.precio || 0).toLocaleString("es-CO")} c/u</span>
                                          <span>=</span>
                                          <span className="font-black text-rose-700 dark:text-rose-400 font-mono">
                                            ${itemSubtotal.toLocaleString("es-CO")}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                      <div className="flex items-center gap-1 bg-white dark:bg-gray-800 rounded-xl p-0.5 border border-gray-300 dark:border-gray-700 shadow-2xs">
                                        <button
                                          type="button"
                                          onClick={() => cambiarCantidadProductoCombo(idx, -1)}
                                          className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700 font-black cursor-pointer text-xs"
                                        >
                                          -
                                        </button>
                                        <span className="w-6 text-center font-black text-xs text-gray-900 dark:text-gray-100">
                                          {item.cantidad || 1}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => cambiarCantidadProductoCombo(idx, 1)}
                                          className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700 font-black cursor-pointer text-xs"
                                        >
                                          +
                                        </button>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => quitarProductoDeCombo(idx)}
                                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl cursor-pointer transition"
                                        title="Quitar del combo"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Comparación Económica de la Agrupación */}
                            <div className="p-4 bg-linear-to-r from-rose-50 to-red-50 dark:from-rose-950/45 dark:to-red-950/40 border border-rose-200 dark:border-rose-800/60 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-xs">
                              <div>
                                <p className="font-bold text-gray-700 dark:text-gray-300">
                                  Valor por separado: <span className="font-mono text-gray-900 dark:text-gray-100 font-black">${subtotalProductosCombo.toLocaleString("es-CO")} COP</span>
                                </p>
                                <p className="text-[11px] text-gray-500">
                                  Precio fijado del combo: <span className="font-black text-rose-700 dark:text-rose-300">${Number(prodPrecioEvento || prodPrecioRegular || 0).toLocaleString("es-CO")} COP</span>
                                </p>
                              </div>

                              {subtotalProductosCombo > 0 && prodPrecioEvento && Number(prodPrecioEvento) < subtotalProductosCombo && (
                                <div className="flex items-center gap-2">
                                  <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-emerald-600 text-white shadow-xs">
                                    {Math.round(((subtotalProductosCombo - Number(prodPrecioEvento)) / subtotalProductosCombo) * 100)}% OFF
                                  </span>
                                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-300">
                                    Ahorro comensal: ${(subtotalProductosCombo - Number(prodPrecioEvento)).toLocaleString("es-CO")} COP
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="p-8 text-center bg-gray-50 dark:bg-gray-900/40 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 space-y-2">
                            <StreamlineDoubleBurger className="w-8 h-8 text-gray-400 mx-auto opacity-60" />
                            <p className="text-xs font-bold text-gray-600 dark:text-gray-400">
                              Aún no has vinculado ningún producto a este combo.
                            </p>
                            <p className="text-[11px] text-gray-400">
                              Usa el buscador superior para agregar hamburguesas, acompañamientos o entradas.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* ── FICHA TÉCNICA CLÁSICA (PLATILLO INDIVIDUAL NUEVO) ── */
                    <>
                      <div className="bg-rose-50 dark:bg-rose-950/30 p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 flex items-start gap-3">
                        <ShieldCheck className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-black uppercase tracking-wider text-rose-950 dark:text-rose-200">
                            Ficha Técnica & Receta Obligatoria
                          </h4>
                          <p className="text-xs text-rose-900/80 dark:text-rose-300/80 leading-relaxed mt-0.5">
                            Al tratarse de un platillo gastronómico nuevo para el evento, es requisito registrar su receta con ingredientes, cantidades y pasos de preparación para el control automático de stock en inventario y comandas en cocina.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white dark:bg-gray-850 p-2 sm:p-4 rounded-3xl border border-gray-200/80 dark:border-gray-700/80 shadow-xs">
                        <FichaTecnicaProducto
                          productId={null}
                          productName={prodNombre || "Nuevo Platillo de Festival"}
                          initialData={prodFichaTecnica || null}
                          entityData={{
                            nombre: prodNombre || "Nuevo Platillo de Festival",
                            precio: Number(prodPrecioRegular) || 0,
                            descripcion: prodDescripcion || ""
                          }}
                          onChange={(data) => setProdFichaTecnica(data)}
                          onSave={(data) => setProdFichaTecnica(data)}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ── PASO 3: PRESENTACIONES, ADICIONES & PUBLICACIÓN ── */}
              {activeStep === 3 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in duration-200">
                  <div className="lg:col-span-7 space-y-5">
                    {/* Variantes Opcionales */}
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-3.5 shadow-xs">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                            <Tag className="w-4 h-4 text-rose-600" />
                            <span>Variantes o Presentaciones (Opcional)</span>
                          </label>
                          <p className="text-[11px] text-gray-500">Opciones alternativas (ej. Sabor BBQ, Picante, Tamaño Familiar)</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setProdVariantes(p => [...p, { nombre: "", precio: prodPrecioEvento || prodPrecioRegular || "" }])}
                          className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-black hover:bg-rose-100 cursor-pointer"
                        >
                          + Agregar Variante
                        </button>
                      </div>

                      {prodVariantes.length === 0 ? (
                        <p className="text-xs text-gray-400 italic bg-gray-50 dark:bg-gray-900 p-3 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                          Sin variantes adicionales. El platillo se venderá en su presentación estándar.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {prodVariantes.map((v, idx) => (
                            <div key={idx} className="flex items-center gap-2 p-2 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
                              <input
                                type="text"
                                value={v.nombre}
                                onChange={(e) => setProdVariantes(prev => prev.map((item, i) => i === idx ? { ...item, nombre: e.target.value } : item))}
                                placeholder="Nombre variante (ej. Sabor BBQ, 300g)"
                                className="flex-1 px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold"
                              />
                              <button
                                type="button"
                                onClick={() => setProdVariantes(prev => prev.filter((_, i) => i !== idx))}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Adiciones Disponibles (Con buscador, tarjetas gastronómicas, precios e iconos) */}
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-3.5 shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                              <Layers className="w-4 h-4 text-rose-600" />
                              <span>Adiciones Disponibles para el Platillo</span>
                            </label>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300">
                              {adicionesSeleccionadas.length} de {todasAdiciones.length}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                            Toppings, salsas y extras que el comensal puede añadir al ordenar
                          </p>
                        </div>
                        <div className="flex items-center gap-2 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => {
                              if (adicionesSeleccionadas.length === todasAdiciones.length) {
                                setAdicionesSeleccionadas([]);
                              } else {
                                setAdicionesSeleccionadas(todasAdiciones.map(a => ({ idAdicion: a.idAdicion || a.id, nombre: a.nombre, precio: Number(a.precio || 0) })));
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 transition cursor-pointer border border-rose-200 dark:border-rose-800"
                          >
                            {adicionesSeleccionadas.length === todasAdiciones.length ? "Limpiar todas" : "Seleccionar todas"}
                          </button>
                        </div>
                      </div>

                      {/* Buscador de adiciones */}
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={adicionSearch}
                          onChange={(e) => setAdicionSearch(e.target.value)}
                          placeholder="Buscar adición (ej. tocineta, cheddar, papas, salsa)..."
                          className="w-full pl-8 pr-3 py-1.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500"
                        />
                      </div>

                      {/* Cuadrícula de tarjetas de adiciones organizadas y nítidas */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 sm:max-h-72 overflow-y-auto p-1 scrollbar-thin">
                        {todasAdiciones.filter(a => !adicionSearch.trim() || a.nombre.toLowerCase().includes(adicionSearch.toLowerCase().trim())).length === 0 ? (
                          <div className="col-span-full py-6 text-center text-xs text-gray-400 bg-gray-50/60 dark:bg-gray-900/40 rounded-xl border border-dashed border-gray-200 dark:border-gray-800">
                            No se encontraron adiciones que coincidan con la búsqueda.
                          </div>
                        ) : (
                          todasAdiciones
                            .filter(a => !adicionSearch.trim() || a.nombre.toLowerCase().includes(adicionSearch.toLowerCase().trim()))
                            .map(ad => {
                              const adId = ad.idAdicion || ad.id;
                              const isSel = adicionesSeleccionadas.some(s => (s.idAdicion || s.id) === adId);
                              return (
                                <button
                                  key={adId}
                                  type="button"
                                  onClick={() => {
                                    setAdicionesSeleccionadas(prev =>
                                      isSel
                                        ? prev.filter(s => (s.idAdicion || s.id) !== adId)
                                        : [...prev, { idAdicion: adId, nombre: ad.nombre, precio: Number(ad.precio || 0) }]
                                    );
                                  }}
                                  className={`p-3 rounded-2xl text-left border transition-all cursor-pointer flex items-center justify-between gap-3 select-none ${
                                    isSel
                                      ? "bg-rose-50/90 dark:bg-rose-950/40 border-rose-500 shadow-xs ring-1 ring-rose-500/40 text-rose-950 dark:text-rose-100"
                                      : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700/80 hover:border-gray-300 hover:bg-gray-50/60 dark:hover:bg-gray-800/40 text-gray-700 dark:text-gray-300 shadow-2xs"
                                  }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-9 h-9 rounded-xl bg-rose-100/80 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-200/60 dark:border-rose-800/40 overflow-hidden shadow-2xs">
                                      {ad.imagen && (ad.imagen.startsWith("http") || ad.imagen.startsWith("/")) ? (
                                        <img src={ad.imagen} alt={ad.nombre} className="w-full h-full object-cover" />
                                      ) : (
                                        <FoodIcon name={ad.nombre} size={18} />
                                      )}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate leading-snug" title={ad.nombre}>
                                        {ad.nombre}
                                      </p>
                                      <p className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                        +${Number(ad.precio || 0).toLocaleString("es-CO")} COP
                                      </p>
                                    </div>
                                  </div>
                                  <div className="shrink-0 pl-1">
                                    {isSel ? (
                                      <div className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xs">
                                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                                      </div>
                                    ) : (
                                      <div className="w-5 h-5 rounded-full border-2 border-gray-300 dark:border-gray-600 hover:border-rose-400 transition" />
                                    )}
                                  </div>
                                </button>
                              );
                            })
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Columna Derecha: Vigencia y Resumen Final (5 columnas) */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="bg-white dark:bg-gray-850 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700/80 space-y-4 shadow-xs">
                      <p className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                        <CalendarClock className="w-4 h-4 text-rose-600" />
                        <span>Fechas de la Edición Especial</span>
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-black uppercase text-gray-600 dark:text-gray-400 mb-1">Inicio</label>
                          <input
                            type="date"
                            value={fechaInicio}
                            onChange={(e) => setFechaInicio(e.target.value)}
                            className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-black uppercase text-gray-600 dark:text-gray-400 mb-1">Fin</label>
                          <input
                            type="date"
                            value={fechaFin}
                            onChange={(e) => setFechaFin(e.target.value)}
                            className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold"
                          />
                        </div>
                      </div>

                      {/* Switch Destacado en Menú */}
                      <label className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 cursor-pointer">
                        <div className="flex items-center gap-2">
                          <Crown className="w-4 h-4 text-rose-500" />
                          <div>
                            <p className="text-xs font-bold">Destacado en Menú</p>
                            <p className="text-[10px] text-gray-400">Mostrar badge de festival</p>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={prodDestacadoWeb}
                          onChange={(e) => setProdDestacadoWeb(e.target.checked)}
                          className="w-4 h-4 text-rose-600 rounded focus:ring-rose-500 cursor-pointer"
                        />
                      </label>
                    </div>

                    {/* Resumen del Platillo (Adaptativo a Modo Claro y Modo Oscuro) */}
                    <div className="bg-white dark:bg-linear-to-br dark:from-gray-900 dark:to-gray-950 p-4 sm:p-5 rounded-3xl text-gray-900 dark:text-white shadow-xl border border-gray-200 dark:border-gray-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">Resumen del Platillo</p>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50">
                          {prodTipoEvento === "COMBO_ESPECIAL" ? "Combo" : prodTipoEvento === "2X1" ? "2x1" : prodTipoEvento === "DESCUENTO" ? "Rebajado" : "Especial"}
                        </span>
                      </div>
                      <p className="text-base font-black text-gray-900 dark:text-white truncate">{prodNombre || "Nombre del platillo"}</p>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-100 dark:border-white/10">
                        <span className="text-gray-500 dark:text-gray-400">Precio Festival:</span>
                        <span className="text-base font-black text-rose-600 dark:text-rose-300">
                          ${prodPrecioEvento ? Number(prodPrecioEvento).toLocaleString("es-CO") : "0"} COP
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500 dark:text-gray-400">
                          {configCombo.esCombo || prodTipoEvento === "COMBO_ESPECIAL" ? "Productos en Combo:" : "Insumos en Receta:"}
                        </span>
                        <span className="font-bold text-gray-800 dark:text-white">
                          {configCombo.esCombo || prodTipoEvento === "COMBO_ESPECIAL"
                            ? `${configCombo.productosAsociados?.length || 0} artículos vinculados`
                            : `${prodFichaTecnica?.detalles?.length || prodFichaTecnica?.insumos?.length || 0} ingredientes`}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

        </div>

        {/* ═══ 5. FOOTER FIJO ERGONÓMICO ═══ */}
        <div className="p-3.5 sm:p-5 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-wrap items-center justify-between gap-2.5 shrink-0 shadow-lg">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
          >
            Cancelar
          </button>

          <div className="flex items-center gap-2.5">
            {activeStep > 1 && (
              <button
                type="button"
                onClick={() => setActiveStep(prev => prev - 1)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Anterior</span>
              </button>
            )}

            {activeStep < 3 && (
              <button
                type="button"
                onClick={handleNextStep}
                className="px-5 py-2.5 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-[#881337]/20 active:scale-98"
              >
                <span>Siguiente Paso</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {(activeStep === 3 || isEditing) && (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={saving || uploadingImage}
                className="px-6 py-2.5 rounded-xl text-xs font-black bg-linear-to-r from-[#881337] via-[#9F1239] to-[#D9383A] hover:from-[#70102D] hover:to-[#B91C1C] text-white flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-[#881337]/25 disabled:opacity-50 active:scale-98"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>
                  {saving
                    ? (isEditing ? "Guardando..." : "Creando...")
                    : isEditing
                    ? "Guardar Cambios"
                    : modoCrearProducto
                    ? "Lanzar Platillo de Evento"
                    : "Crear y Publicar Campaña"}
                </span>
              </button>
            )}
          </div>
        </div>

    </ModalOrPageView>
  );
}

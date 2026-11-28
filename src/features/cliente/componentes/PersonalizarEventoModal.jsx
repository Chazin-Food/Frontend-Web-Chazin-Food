import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  X,
  Sparkles,
  Plus,
  Minus,
  ShoppingCart,
  Clock,
  Utensils,
  ShieldCheck,
  Star,
  Sliders,
  Flame,
  ChefHat,
  Info,
  Check,
  Send,
  UtensilsCrossed,
  Lock,
  AlertCircle,
  Pencil,
  Trash2,
  Globe
} from "lucide-react";
import { extractPersonalizables, resolveNutritionalSpecs, isEssentialIngredient, resolveDrinkImage } from "@/shared/components/ui/FastFoodProductModal";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { apiClient } from "@/shared/api/apiClient";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { useCart } from "@/shared/context/CartContext";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { FoodIcon, FoodIconBadge, EventoToppingsCard, EventoTag } from "@/shared/components/ui/FoodIcon";
import { EVENT_UI_THEME } from "@/shared/utils/eventoUtils";
import QuantityStepperInput, { AdicionAvatar } from "@/shared/components/ui/QuantityStepperInput";
import { stripEmojis, formatTipoEvento, parseEventoInsumos, formatEventoToppingsText } from "@/shared/utils/foodEmojiUtils";
import { getDisplayProductVariants, isVariantFromEvent } from "@/shared/utils/productVariantUtils";
import { is2x1PromoEvent, getOrderableStockLimit, buildStockLimitMessage } from "@/shared/utils/stockLimitUtils";
import { buildVariantChangesSummary } from "@/features/ventas/utils/variantFichaUtils";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import {
  resolveAdicionUnitMeta,
  resolveAdicionMaxPortions,
  getAdicionQuantityInCart,
  resolveDrinkUnitBadge,
  resolveValidAdicionImage,
  computeEffectiveAdicionMaxPerDish
} from "@/shared/utils/adicionUtils";
import ProductVariantInspector from "@/shared/components/ui/ProductVariantInspector";

const QUICK_KITCHEN_TAGS = [
  "Salsas aparte",
  "Bien cocido/a",
  "Término medio",
  "Sin sal adicional",
  "Poco picante",
  "Servir caliente"
];

function formatFecha(dateStr) {
  if (!dateStr) return "";
  try {
    const parts = String(dateStr).split("T")[0].split("-");
    if (parts.length === 3) {
      const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
      const m = months[parseInt(parts[1], 10) - 1] || parts[1];
      return `${parseInt(parts[2], 10)} de ${m}`;
    }
    return new Date(dateStr).toLocaleDateString("es-CO", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  } catch {
    return dateStr;
  }
}



export function PersonalizarEventoModal({
  isOpen,
  onClose,
  evento,
  producto: initialProducto,
  productosList = [],
  adicionesList = [],
  allBebidas = [],
  fichasMap = {},
  ratingsMap = {},
  onOpenResenas,
  onReviewChanged = null,
  onAddToCart,
  getProductQuantityInCart
}) {
  const { user, isAuthenticated } = useAuth?.() || {};
  const cartCtx = useCart?.() || {};
  const { warning } = useNotifications();
  const cartItems = cartCtx.cart || [];
  const userRole = Number(user?.idRol || user?.rolId || user?.rol || 0);
  const isReadOnlyReviews = userRole === 1 || userRole === 2 || userRole === 3;

  // List of available products for this event
  const eventProducts = useMemo(() => {
    if (!evento) return [];
    let asociados = [];
    if (Array.isArray(evento.productosAsociados)) {
      asociados = evento.productosAsociados;
    } else if (typeof evento.productosAsociados === "string" && evento.productosAsociados.trim()) {
      try {
        const parsed = JSON.parse(evento.productosAsociados);
        if (Array.isArray(parsed)) asociados = parsed;
      } catch (_) {}
    }

    if (asociados.length > 0) {
      const mapped = asociados
        .map((pa) => {
          const p = productosList.find(
            (prod) => String(prod.id || prod.idProducto) === String(pa.idProducto || pa.id)
          );
          if (p) {
            return {
              ...p,
              eventNuevoPrecio: pa.precioPromocional || pa.nuevoPrecio,
              eventDescuento: pa.descuento
            };
          }
          return null;
        })
        .filter(Boolean);
      if (mapped.length > 0) return mapped;
    }
    if (evento.idProducto) {
      const p = productosList.find(
        (prod) => String(prod.id || prod.idProducto) === String(evento.idProducto)
      );
      return p ? [p] : initialProducto ? [initialProducto] : [];
    }
    return initialProducto ? [initialProducto] : productosList.slice(0, 3);
  }, [evento, productosList, initialProducto]);

  const [selectedProduct, setSelectedProduct] = useState(initialProducto || null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [cantidad, setCantidad] = useState(1);
  const [stockLimitAlert, setStockLimitAlert] = useState(null);
  const stockAlertTimerRef = useRef(null);
  const [activeTab, setActiveTab] = useState("personalizar"); // "personalizar" | "adiciones" | "bebidas" | "resenas"
  const [selectedAdditions, setSelectedAdditions] = useState([]);
  const [removedIngredients, setRemovedIngredients] = useState([]);
  const [selectedDrinks, setSelectedDrinks] = useState([]);
  const [customObservation, setCustomObservation] = useState("");

  // Reviews data & form (100% persistido en BD)
  const [reviewsData, setReviewsData] = useState({ promedio: 0, total: 0, resenas: [] });
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [myReview, setMyReview] = useState(null);
  const [showWriteReview, setShowWriteReview] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [newComment, setNewComment] = useState("");
  const [reviewCommentTouched, setReviewCommentTouched] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [deletingReview, setDeletingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState(null);

  // Initialize and reset on modal open
  useEffect(() => {
    if (isOpen) {
      setCantidad(1);
      setStockLimitAlert(null);
      setActiveTab("personalizar");
      setSelectedAdditions([]);
      setRemovedIngredients([]);
      setSelectedDrinks([]);
      setCustomObservation("");
      setShowWriteReview(false);
      setReviewFeedback(null);
      setReviewCommentTouched(false);
      setMyReview(null);
      if (initialProducto) {
        const initId = String(initialProducto.id || initialProducto.idProducto || "");
        const enrichedMatch = eventProducts.find(
          (ep) => String(ep.id || ep.idProducto || "") === initId
        );
        setSelectedProduct(enrichedMatch || initialProducto);
      } else if (eventProducts.length > 0) {
        setSelectedProduct(eventProducts[0]);
      }
    }
  }, [isOpen, initialProducto, eventProducts]);

  // Keyboard Escape listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Producto resuelto con sus variantes activas desde catálogo o variantesCreadas del evento
  const resolvedProduct = useMemo(() => {
    if (!selectedProduct) return null;
    const pId = Number(selectedProduct.id || selectedProduct.idProducto || 0);
    const catalogMatch = (productosList || []).find((p) => Number(p.id || p.idProducto) === pId);
    const baseMerged = catalogMatch
      ? {
          ...catalogMatch,
          ...selectedProduct,
          variantes:
            Array.isArray(selectedProduct.variantes) && selectedProduct.variantes.length > 0
              ? selectedProduct.variantes
              : (catalogMatch.variantes || []),
          fichaTecnica: selectedProduct.fichaTecnica || catalogMatch.fichaTecnica || null
        }
      : selectedProduct;

    const existingVars = Array.isArray(baseMerged.variantes) ? [...baseMerged.variantes] : [];
    const existingIds = new Set(existingVars.map((v) => Number(v?.idVariante || v?.id || 0)).filter(Boolean));
    const evtCreatedVars = Array.isArray(evento?.variantesCreadas) ? evento.variantesCreadas : [];
    for (const ev of evtCreatedVars) {
      if (!ev || Number(ev.idProducto || pId) !== pId) continue;
      if (ev.estado !== undefined && ev.estado !== null && Number(ev.estado) === 0) continue;
      if (ev.activo === false) continue;
      const vid = Number(ev.idVariante || ev.id || 0);
      if (vid && !existingIds.has(vid)) {
        existingVars.push(ev);
        existingIds.add(vid);
      }
    }

    return existingVars.length !== (baseMerged.variantes || []).length
      ? { ...baseMerged, variantes: existingVars }
      : baseMerged;
  }, [selectedProduct, productosList, evento]);

  const activeFoodVariants = useMemo(
    () => getDisplayProductVariants(resolvedProduct, { includeInactive: false }),
    [resolvedProduct]
  );

  const [heroFallbackToBase, setHeroFallbackToBase] = useState(false);
  const [heroImageError, setHeroImageError] = useState(false);

  // Siempre iniciar en la primera opción (producto padre / receta base), nunca preseleccionando una variante hija
  useEffect(() => {
    setSelectedVariant(null);
  }, [isOpen, resolvedProduct?.id, resolvedProduct?.idProducto, evento?.id, evento?.idEvento]);

  useEffect(() => {
    if (!selectedVariant) return;
    const stillExists = activeFoodVariants.some(
      (v) => String(v.idVariante) === String(selectedVariant.idVariante)
    );
    if (!stillExists) {
      setSelectedVariant(null);
    }
  }, [activeFoodVariants, selectedVariant]);

  useEffect(() => {
    setHeroFallbackToBase(false);
    setHeroImageError(false);
  }, [isOpen, selectedProduct?.id, selectedProduct?.idProducto, selectedVariant]);

  // Nutritional and preparation specs
  const prodId = selectedProduct?.id || selectedProduct?.idProducto;
  const [liveFicha, setLiveFicha] = useState(() => fichasMap[prodId] || selectedProduct?.ficha || null);

  useEffect(() => {
    const cached = fichasMap[prodId] || selectedProduct?.ficha || null;
    if (cached) {
      setLiveFicha(cached);
    } else if (prodId && isOpen) {
      fichasTecnicasService
        .getFichaByProducto(prodId)
        .then((data) => {
          if (data && (data.detalles || data.idFicha || data.idFichaTecnica || data.id || data.procedimiento)) setLiveFicha(data);
        })
        .catch(() => {});
    }
  }, [prodId, fichasMap, selectedProduct, isOpen]);

  const specs = useMemo(() => {
    if (!resolvedProduct) return { peso: "350g", rendimiento: "1 porción", tiempoPrep: 8 };
    return resolveNutritionalSpecs(resolvedProduct, liveFicha);
  }, [resolvedProduct, liveFicha]);

  // Recipe ingredients extraction for Mise en Place (considera variante activa)
  const personalizables = useMemo(() => {
    if (!resolvedProduct) return [];
    return extractPersonalizables(resolvedProduct, liveFicha, selectedVariant);
  }, [resolvedProduct, liveFicha, selectedVariant]);

  const activeVariantSummary = useMemo(
    () =>
      buildVariantChangesSummary(
        selectedVariant,
        resolvedProduct ? { ...resolvedProduct, fichaTecnica: liveFicha || resolvedProduct.fichaTecnica } : null,
        false
      ),
    [selectedVariant, resolvedProduct, liveFicha]
  );

  const baseIngredients = useMemo(
    () => personalizables.filter((i) => i.esencial),
    [personalizables]
  );

  const customizableIngredients = useMemo(
    () => personalizables.filter((i) => !i.esencial),
    [personalizables]
  );

  // Combo composition, child-product ingredients, and preparation steps for "Receta de la Promoción"
  const comboRecipeInfo = useMemo(() => {
    if (!selectedProduct) {
      return { parsedCfg: null, isComboProd: false, comboItems: [], steps: [], includedDrinksCount: 0 };
    }
    let parsedCfg = selectedProduct?.configuracionCombo || null;
    if (typeof parsedCfg === "string") {
      try { parsedCfg = JSON.parse(parsedCfg); } catch { parsedCfg = null; }
    }
    const prodLower = String(selectedProduct?.nombre || "").toLowerCase();
    const catLower = String(selectedProduct?.categoria || selectedProduct?.categoriaNombre || "").toLowerCase();
    const isComboProd = Boolean(
      selectedProduct?.esCombo || parsedCfg?.esCombo || catLower.includes("combo") || prodLower.includes("combo")
    );

    const normalizeText = (txt) =>
      String(txt || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\([^)]*\)/g, " ")
        .replace(/\b([a-z]{3,}[bcdfghjklmnñpqrstvwxyz])es\b/g, "$1")
        .replace(/\b([a-z]{3,}[aeiou])s\b/g, "$1")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const findChildIngredients = (itemId, rawName) => {
      const rawLower = String(rawName || "").toLowerCase();
      if (
        rawLower.includes("gaseosa") ||
        rawLower.includes("bebida") ||
        rawLower.includes("coca-cola") ||
        rawLower.includes("coca cola") ||
        rawLower.includes("postob") ||
        rawLower.includes("pepsi") ||
        rawLower.includes("sprite") ||
        rawLower.includes("quatro") ||
        rawLower.includes("agua")
      ) {
        return [];
      }

      const stripped = String(rawName || "")
        .replace(/^\s*\d+\s*x?\s+/i, "")
        .replace(/\b(a elecci[oó]n|en combo|promocional(?:es)?|individual(?:es)?|grandes?|pequeñ[oa]s?|median[oa]s?|dobles?|crujientes?)\b/gi, "")
        .trim();
      const normTarget = normalizeText(stripped);

      if (Array.isArray(productosList) && productosList.length > 0) {
        const child = productosList.find((p) => {
          const pid = p.id || p.idProducto;
          if (itemId && String(pid) === String(itemId)) return true;
          if (p.esCombo || p.configuracionCombo?.esCombo || String(p.nombre || "").toLowerCase().includes("+ bebida")) return false;
          const normProd = normalizeText(p.nombre);
          if (!normProd || !normTarget || normTarget.length < 4) return false;
          if (normProd === normTarget || normProd.includes(normTarget) || normTarget.includes(normProd)) return true;
          if (normTarget.includes("papa") && normTarget.includes("chili") && normProd.includes("papa") && normProd.includes("chili")) return true;
          if (normTarget.includes("papa") && normTarget.includes("tocineta") && normProd.includes("papa") && normProd.includes("tocineta")) return true;
          if (normTarget.includes("papa") && (normTarget.includes("francesa") || normTarget.includes("porcion")) && normProd.includes("papa") && normProd.includes("francesa")) return true;
          return false;
        });

        if (child) {
          const cid = child.id || child.idProducto;
          const childFicha = fichasMap?.[cid] || child.fichaTecnica || child.ficha || null;
          const extracted = extractPersonalizables(child, childFicha)
            .map((i) => i.nombre)
            .filter(Boolean)
            .slice(0, 6);
          if (extracted.length > 0) return extracted;
        }
      }

      if (normTarget.includes("hamburguesa")) {
        return [
          "Pan Brioche Artesanal",
          "Carne de Res Molida 80/20",
          "Queso Cheddar en Lonchas",
          "Tocineta Ahumada en Tiras",
          "Lechuga Batavia Fresca",
          "Tomate Chonto Maduro"
        ];
      }
      if (normTarget.includes("perro")) {
        return [
          "Pan Perro Americano Suave",
          "Salchicha Americana Premium",
          "Tocineta Ahumada en Tiras",
          "Queso Mozzarella Rallado",
          "Papas Ripio Crocantes",
          "Salsa Tártara Casera Especial"
        ];
      }
      if (normTarget.includes("papa") && normTarget.includes("chili")) {
        return [
          "Papas a la Francesa Corte Delgado",
          "Chili con Carne de Res Artesanal",
          "Guacamole Fresco Artesanal",
          "Queso Cheddar Fundido"
        ];
      }
      if (normTarget.includes("papa") && normTarget.includes("tocineta")) {
        return [
          "Papas a la Francesa Corte Delgado",
          "Tocineta Ahumada en Tiras",
          "Suero Costeño Cremoso Artesanal",
          "Queso Cheddar Fundido"
        ];
      }
      if (normTarget.includes("papa")) {
        return ["Papas a la Francesa Corte Delgado"];
      }
      return [];
    };

    const rawItemsCombo = Array.isArray(selectedProduct?.itemsCombo) && selectedProduct.itemsCombo.length > 0
      ? selectedProduct.itemsCombo
      : Array.isArray(parsedCfg?.itemsCombo) && parsedCfg.itemsCombo.length > 0
      ? parsedCfg.itemsCombo
      : Array.isArray(parsedCfg?.productosAsociados) && parsedCfg.productosAsociados.length > 0
      ? parsedCfg.productosAsociados
      : Array.isArray(selectedProduct?.productosAsociados) && selectedProduct.productosAsociados.length > 0
      ? selectedProduct.productosAsociados
      : [];

    let comboItems = [];
    if (rawItemsCombo.length > 0) {
      comboItems = rawItemsCombo.map((it, idx) => {
        const baseName = it.producto?.nombre || it.nombre || "Producto incluido";
        const qty = Number(it.cantidad || 1);
        return {
          id: it.idDetalleCombo || it.idProducto || it.id || idx,
          nombre: `${qty > 1 ? `${qty}x ` : ""}${baseName}`,
          tag: it.esOpcional ? "Opcional" : "Incluido",
          ingredientes: findChildIngredients(it.idProducto || it.producto?.id || it.id, baseName)
        };
      });
    } else {
      const descSource = String(selectedProduct?.descripcion || "").includes("+")
        ? String(selectedProduct.descripcion)
        : (String(evento?.descripcion || "").includes("+") ? String(evento.descripcion) : "");
      if (descSource) {
        const afterColon = descSource.includes(":") && descSource.indexOf(":") < descSource.indexOf("+")
          ? descSource.slice(descSource.indexOf(":") + 1)
          : descSource;
        comboItems = afterColon
          .replace(/\s+(a\s+un\s+precio|por\s+solo|ahorras|con\s+descuento)\b.*$/i, "")
          .replace(/\s*\(ahorras\b.*$/i, "")
          .replace(/\.$/, "")
          .split("+")
          .map((part, idx) => {
            const rawPart = part.trim();
            const ingredientes = findChildIngredients(null, rawPart);
            let cleanTitle = rawPart;
            if (ingredientes.length > 0) {
              cleanTitle = cleanTitle
                .replace(/\s*\([^)]*,[^)]*\)/g, "")
                .replace(/\s+con\s+(?:queso|tocineta|chili)\b.*$/i, "")
                .trim();
            }
            cleanTitle = cleanTitle.replace(/^(\d+)\s+(?!x\b)/i, "$1x ");
            return {
              id: "desc-" + idx,
              nombre: cleanTitle,
              tag: "Incluido",
              ingredientes
            };
          })
          .filter((it) => Boolean(it.nombre));
      }
    }

    const steps = String(liveFicha?.procedimiento || "")
      .split(/\r?\n/)
      .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
      .filter(Boolean);

    const includedDrinksCount = Number(parsedCfg?.cantidadBebidas || 0) ||
      (isComboProd ? (prodLower.includes("pareja") || prodLower.includes("2 ") ? 2 : prodLower.includes("familiar") ? 4 : 1) : 0);

    return { parsedCfg, isComboProd, comboItems, steps, includedDrinksCount };
  }, [selectedProduct, evento, liveFicha, productosList, fichasMap]);

  const hasRecipeTabContent =
    activeFoodVariants.length > 0 ||
    personalizables.length > 0 ||
    comboRecipeInfo.comboItems.length > 0 ||
    comboRecipeInfo.steps.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    if (!hasRecipeTabContent && activeTab === "personalizar") {
      setActiveTab(
        adicionesList.length > 0 ? "adiciones" : allBebidas.length > 0 ? "bebidas" : "resenas"
      );
    }
  }, [isOpen, hasRecipeTabContent, activeTab, adicionesList.length, allBebidas.length]);

  // Fetch real reviews + user's own review in parallel
  const fetchReviews = useCallback(async () => {
    if (!prodId) return;
    setLoadingReviews(true);
    try {
      const canFetchOwn = Boolean(isAuthenticated && user && !isReadOnlyReviews);
      const [res, ownRes] = await Promise.all([
        apiClient.get(`/resenas/producto/${prodId}`),
        canFetchOwn ? apiClient.get(`/resenas/mia/${prodId}`).catch(() => null) : Promise.resolve(null)
      ]);
      if (res) {
        setReviewsData({
          promedio: Number(res.promedio || 0),
          total: Number(res.total || (res.resenas ? res.resenas.length : 0)),
          resenas: Array.isArray(res.resenas) ? res.resenas : []
        });
      }
      if (canFetchOwn) {
        if (ownRes && (ownRes.id || ownRes.idResena)) {
          const normalizedOwn = {
            id: ownRes.id || ownRes.idResena,
            puntuacion: Number(ownRes.puntuacion || 5),
            comentario: ownRes.comentario || ""
          };
          setMyReview(normalizedOwn);
          setNewRating(normalizedOwn.puntuacion);
          setNewComment(normalizedOwn.comentario);
        } else {
          setMyReview(null);
          setNewRating(5);
          setNewComment("");
        }
      } else {
        setMyReview(null);
      }
    } catch (e) {
      console.warn("No se pudieron cargar reseñas del producto:", e);
    } finally {
      setLoadingReviews(false);
    }
  }, [prodId, isAuthenticated, user, isReadOnlyReviews]);

  useEffect(() => {
    if (isOpen && prodId) {
      fetchReviews();
    }
  }, [isOpen, prodId, fetchReviews]);

  // Create or update real review in DB
  const handleSubmitReview = async (e) => {
    e?.preventDefault();
    if (isReadOnlyReviews) {
      setReviewFeedback({
        type: "error",
        message: "En modo administración/vendedor solo puedes consultar las opiniones registradas por los clientes."
      });
      return;
    }
    if (!isAuthenticated || !user) {
      setReviewFeedback({
        type: "error",
        message: "Inicia sesión con tu cuenta de cliente para publicar una reseña verificada."
      });
      return;
    }
    setReviewCommentTouched(true);
    if (!prodId) return;
    if (newRating < 1 || newRating > 5) {
      setReviewFeedback({ type: "error", message: "Selecciona una calificación de 1 a 5 estrellas." });
      return;
    }
    if (!newComment.trim() || newComment.trim().length < 5) {
      setReviewFeedback({ type: "error", message: "El comentario debe tener al menos 5 caracteres." });
      return;
    }

    setSubmittingReview(true);
    setReviewFeedback(null);

    try {
      if (myReview?.id) {
        await apiClient.put(`/resenas/${myReview.id}`, {
          puntuacion: newRating,
          comentario: newComment.trim()
        });
        setReviewFeedback({ type: "success", message: "¡Tu reseña fue actualizada correctamente!" });
      } else {
        await apiClient.post("/resenas", {
          idProducto: prodId,
          puntuacion: newRating,
          comentario: newComment.trim()
        });
        setReviewFeedback({ type: "success", message: "¡Gracias! Tu reseña ha sido publicada con éxito." });
      }

      setShowWriteReview(false);
      setReviewCommentTouched(false);
      await fetchReviews();
      if (typeof onReviewChanged === "function") onReviewChanged();
    } catch (err) {
      setReviewFeedback({
        type: "error",
        message: err?.message || err?.response?.data?.message || "No se pudo guardar la reseña. Inténtalo de nuevo."
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  // Delete own review in DB
  const handleDeleteReview = async () => {
    if (!myReview?.id || !isAuthenticated || !user || isReadOnlyReviews) return;
    setDeletingReview(true);
    setReviewFeedback(null);
    try {
      await apiClient.delete(`/resenas/${myReview.id}`);
      setMyReview(null);
      setNewRating(5);
      setNewComment("");
      setShowWriteReview(false);
      setReviewCommentTouched(false);
      setReviewFeedback({ type: "success", message: "Tu reseña fue eliminada correctamente." });
      await fetchReviews();
      if (typeof onReviewChanged === "function") onReviewChanged();
    } catch (err) {
      setReviewFeedback({
        type: "error",
        message: err?.message || err?.response?.data?.message || "No se pudo eliminar la reseña."
      });
    } finally {
      setDeletingReview(false);
    }
  };

  // Ratings calculation
  const hasRealRatings = reviewsData.total > 0;
  const effectiveRating = useMemo(() => {
    if (hasRealRatings) {
      return { promedio: reviewsData.promedio, total: reviewsData.total, resenas: reviewsData.resenas };
    }
    const fromMap = selectedProduct ? ratingsMap[selectedProduct.id || selectedProduct.idProducto] : null;
    if (fromMap && fromMap.total > 0) return fromMap;
    return { promedio: 0, total: 0, resenas: [] };
  }, [hasRealRatings, reviewsData, selectedProduct, ratingsMap]);

  // Price Calculation (considerando variante seleccionada + promoción del evento) — debe ir antes del return condicional
  const resolveVariantPricing = useCallback(
    (variantObj) => {
      const prodBase = Number(resolvedProduct?.precio || 0);
      const raw =
        variantObj && Number(variantObj.precio) > 0
          ? Number(variantObj.precio)
          : prodBase;
      let finalP = raw;

      if (resolvedProduct && evento) {
        const evtId = evento.id || evento.idEvento;
        const currProdId = resolvedProduct.id || resolvedProduct.idProducto;
        const isVariantFromThisEvent = Boolean(variantObj && evtId && Number(variantObj.idEvento) === Number(evtId));
        const isCustomPricedVariant = Boolean(variantObj && prodBase > 0 && Math.abs(raw - prodBase) > 0.01);

        let assocMatch = null;
        const rawAsociados = Array.isArray(evento.productosAsociados)
          ? evento.productosAsociados
          : (typeof evento.productosAsociados === "string"
            ? (() => { try { const p = JSON.parse(evento.productosAsociados); return Array.isArray(p) ? p : []; } catch (_) { return []; } })()
            : []);
        if (rawAsociados.length > 0 && currProdId) {
          assocMatch = rawAsociados.find(
            (pa) => String(pa?.idProducto ?? pa?.id) === String(currProdId)
          ) || null;
        }

        const effectiveDesc = Number(
          resolvedProduct.eventDescuento ?? assocMatch?.descuento ?? evento.descuento ?? 0
        );
        const isPrimaryProd = !evento.idProducto || String(evento.idProducto) === String(currProdId);
        const effectiveNuevoPrecio = Number(
          resolvedProduct.eventNuevoPrecio ||
          assocMatch?.precioPromocional ||
          assocMatch?.nuevoPrecio ||
          (isPrimaryProd ? evento.nuevoPrecio : 0) ||
          0
        );

        if (isVariantFromThisEvent && Number(variantObj.precio) > 0) {
          finalP = Number(variantObj.precio);
        } else if (isCustomPricedVariant) {
          if (effectiveDesc > 0 && effectiveDesc < 100) {
            finalP = Math.round(raw * (1 - effectiveDesc / 100));
          } else if (effectiveNuevoPrecio > 0 && prodBase > 0 && effectiveNuevoPrecio < prodBase) {
            finalP = Math.max(0, raw - (prodBase - effectiveNuevoPrecio));
          }
        } else if (effectiveNuevoPrecio > 0) {
          finalP = Math.round(effectiveNuevoPrecio);
        } else if (effectiveDesc > 0 && effectiveDesc < 100) {
          finalP = Math.round(raw * (1 - effectiveDesc / 100));
        }
      }

      return {
        finalPrice: finalP,
        originalPrice: raw,
        hasPromo: finalP < raw
      };
    },
    [resolvedProduct, evento]
  );

  const stockSourceProduct = resolvedProduct || selectedProduct;
  const is2x1Event = is2x1PromoEvent(evento);
  const stockTot = Number(
    stockSourceProduct?.stock !== undefined
      ? stockSourceProduct.stock
      : (stockSourceProduct?.stockActual !== undefined ? stockSourceProduct.stockActual : 0)
  );
  const inCartMainUnits = getProductQuantityInCart
    ? Number(getProductQuantityInCart(stockSourceProduct?.id || stockSourceProduct?.idProducto) || 0)
    : 0;
  const remainingStock = getOrderableStockLimit({
    rawStock: stockTot,
    reservedKitchenUnits: inCartMainUnits,
    is2x1Promo: is2x1Event
  });
  const isEventSoldOut = remainingStock <= 0 || Boolean(stockSourceProduct?.agotado);
  const liveRemainingEventStock = Math.max(0, remainingStock - (remainingStock > 0 ? cantidad : 0));

  useEffect(() => {
    return () => {
      if (stockAlertTimerRef.current) clearTimeout(stockAlertTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (remainingStock > 0 && cantidad > remainingStock) {
      setCantidad(remainingStock);
    }
  }, [remainingStock, cantidad]);

  const triggerEventStockAlert = useCallback(
    (attemptedQty = null, limitQty = remainingStock) => {
      const msg = buildStockLimitMessage({
        productName: stockSourceProduct?.nombre || "este plato",
        attemptedQty,
        maxOrderableQty: limitQty ?? remainingStock,
        is2x1Promo: is2x1Event
      });
      setStockLimitAlert(msg);
      if (stockAlertTimerRef.current) clearTimeout(stockAlertTimerRef.current);
      stockAlertTimerRef.current = setTimeout(() => setStockLimitAlert(null), 6000);
      warning("Cantidad no disponible", msg);
    },
    [remainingStock, stockSourceProduct?.nombre, is2x1Event, warning]
  );

  const handleEventQtyChange = (val) => {
    if (val <= remainingStock) {
      setCantidad(val);
      if (stockLimitAlert && val < remainingStock) setStockLimitAlert(null);
      return;
    }
    triggerEventStockAlert(val, remainingStock);
    if (remainingStock > 0) setCantidad(remainingStock);
  };

  if (!isOpen || !evento) return null;

  const activePricing = resolveVariantPricing(selectedVariant);
  const basePrice = activePricing.originalPrice;
  const promoPrice = activePricing.finalPrice;
  const savings = Math.max(0, basePrice - promoPrice);

  // Additions total
  const additionsTotal = selectedAdditions.reduce(
    (sum, a) => sum + (Number(a.precio) || 0) * (Number(a.cantidad) || 1),
    0
  );

  // Drinks total
  const drinksTotal = selectedDrinks.reduce(
    (sum, d) => sum + (Number(d.precio) || 0) * (Number(d.cantidad) || 1),
    0
  );

  const unitTotal = promoPrice + additionsTotal;
  const grandTotal = unitTotal * cantidad + drinksTotal;

  // Handlers con stock en vivo, límite gastronómico por plato e input numérico directo
  const getAdicionStockMeta = (ad, additionsSnapshot = selectedAdditions) => {
    const adId = ad?.idAdicion || ad?.id;
    const noCtrl =
      ad?.controlarStock === false ||
      String(ad?.descripcion || "").includes("[SIN_CONTROL_STOCK]");
    const totalPortions = noCtrl ? 99 : resolveAdicionMaxPortions(ad);
    const inCartPortions = noCtrl ? 0 : getAdicionQuantityInCart(cartItems, adId);
    const availableBeforeThis = noCtrl ? 99 : Math.max(0, totalPortions - inCartPortions);
    const stockMaxPerDish = noCtrl ? 99 : Math.floor(availableBeforeThis / Math.max(1, cantidad));
    const limitInfo = computeEffectiveAdicionMaxPerDish({
      adicion: ad,
      producto: resolvedProduct,
      stockMaxPerDish,
      currentAdditions: additionsSnapshot
    });
    return {
      ...limitInfo,
      stockMaxPerDish,
      availableBeforeThis,
      noCtrl
    };
  };

  const toggleAdicion = (ad) => {
    const adId = ad.idAdicion || ad.id;
    const exists = selectedAdditions.find((a) => (a.idAdicion || a.id) === adId);
    if (exists) {
      setSelectedAdditions(selectedAdditions.filter((a) => (a.idAdicion || a.id) !== adId));
    } else {
      const { maxPerDish, dishTotalCap, noCtrl, stockMaxPerDish, limitReason } = getAdicionStockMeta(ad, selectedAdditions);
      if (maxPerDish <= 0) {
        if (limitReason === "dish_total") {
          warning(
            "Límite de adiciones por plato",
            `Por calidad de preparación, puedes agregar máximo ${dishTotalCap} porciones de extras en total por plato.`
          );
        } else if (!noCtrl && stockMaxPerDish <= 0) {
          warning("Adición agotada", `No quedan porciones disponibles de "${ad.nombre}".`);
        }
        return;
      }
      setSelectedAdditions([
        ...selectedAdditions,
        {
          idAdicion: adId,
          id: adId,
          nombre: ad.nombre,
          precio: Number(ad.precio) || 0,
          cantidad: 1,
          unidadMedida: ad.unidadMedida,
          porcionMinimaCantidad: ad.porcionMinimaCantidad,
          porcionMinimaUnidad: ad.porcionMinimaUnidad,
          imagen: resolveValidAdicionImage(ad) || "sauce"
        }
      ]);
    }
  };

  const setAdicionExactQty = (ad, exactQty) => {
    const adId = ad.idAdicion || ad.id;
    const cleanQty = Math.floor(Number(exactQty) || 0);
    if (cleanQty <= 0) {
      setSelectedAdditions((prev) => prev.filter((a) => (a.idAdicion || a.id) !== adId));
      return;
    }
    const { maxPerDish } = getAdicionStockMeta(ad);
    const clamped = Math.min(Math.max(1, maxPerDish), cleanQty);
    setSelectedAdditions((prev) =>
      prev.map((a) => ((a.idAdicion || a.id) === adId ? { ...a, cantidad: clamped } : a))
    );
  };

  const toggleRemoveIngredient = (nombre) => {
    if (isEssentialIngredient(nombre, selectedProduct)) return;
    setRemovedIngredients((prev) =>
      prev.includes(nombre) ? prev.filter((i) => i !== nombre) : [...prev, nombre]
    );
  };

  const getDrinkMaxSelectable = (drink) => {
    const dId = drink?.id || drink?.idProducto;
    const dStock = Math.max(0, Math.floor(Number(drink?.stock ?? 0)));
    const inCartD = getProductQuantityInCart ? Number(getProductQuantityInCart(dId) || 0) : 0;
    return Math.max(0, dStock - inCartD);
  };

  const toggleDrink = (drink) => {
    const drinkId = drink.id || drink.idProducto;
    const exists = selectedDrinks.find((d) => (d.id || d.idProducto) === drinkId);
    if (exists) {
      setSelectedDrinks(selectedDrinks.filter((d) => (d.id || d.idProducto) !== drinkId));
    } else {
      const maxD = getDrinkMaxSelectable(drink);
      if (maxD <= 0) {
        warning("Bebida agotada", `No quedan unidades disponibles de "${drink.nombre}".`);
        return;
      }
      setSelectedDrinks([
        ...selectedDrinks,
        {
          id: drinkId,
          idProducto: drinkId,
          nombre: drink.nombre,
          precio: Number(drink.precio) || 0,
          cantidad: 1,
          stock: Number(drink.stock || 0),
          imagen: resolveDrinkImage(drink)
        }
      ]);
    }
  };

  const setDrinkExactQty = (drink, exactQty) => {
    const drinkId = drink.id || drink.idProducto;
    const cleanQty = Math.floor(Number(exactQty) || 0);
    if (cleanQty <= 0) {
      setSelectedDrinks((prev) => prev.filter((d) => (d.id || d.idProducto) !== drinkId));
      return;
    }
    const maxD = getDrinkMaxSelectable(drink);
    const clamped = Math.min(Math.max(1, maxD), cleanQty);
    setSelectedDrinks((prev) =>
      prev.map((d) => ((d.id || d.idProducto) === drinkId ? { ...d, cantidad: clamped } : d))
    );
  };

  const toggleQuickTag = (tag) => {
    setCustomObservation((prev) => {
      if (prev.includes(tag)) {
        return prev
          .replace(tag, "")
          .replace(/,\s*,/g, ",")
          .replace(/^\s*,\s*|\s*,\s*$/g, "")
          .trim();
      }
      const separator = prev.trim() ? ", " : "";
      return `${prev.trim()}${separator}${tag}`;
    });
  };

  const handleConfirmAddToCart = () => {
    if (!selectedProduct) return;

    if (isEventSoldOut) {
      triggerEventStockAlert(cantidad, 0);
      return;
    }

    if (cantidad > remainingStock) {
      triggerEventStockAlert(cantidad, remainingStock);
      setCantidad(Math.max(1, remainingStock));
      return;
    }

    const targetProduct = resolvedProduct || selectedProduct;
    const isBaseSelection = !selectedVariant;
    const eventNameTag = stripEmojis(evento.nombreEvento || evento.nombre || "Evento Especial");
    const is2x1 = is2x1Event;
    const kitchenPrepQty = is2x1 ? cantidad * 2 : cantidad;

    const eventToppings = parseEventoInsumos(evento);

    let kitchenNotes = [
      removedIngredients.length > 0 ? `Sin ${removedIngredients.join(", Sin ")}` : "",
      customObservation.trim()
    ]
      .filter(Boolean)
      .join(". ");

    if (eventToppings.length > 0) {
      const toppingsTag = `Topping Extra Evento (Gratis): ${formatEventoToppingsText(eventToppings)}`;
      kitchenNotes = kitchenNotes ? `${toppingsTag} • ${kitchenNotes}` : toppingsTag;
    }

    if (is2x1) {
      const promoTag = `¡PROMO 2x1!: Preparar ${kitchenPrepQty} unidades (${cantidad} pagada + ${kitchenPrepQty - cantidad} gratis)`;
      kitchenNotes = kitchenNotes ? `${promoTag} • ${kitchenNotes}` : promoTag;
    }

    const varChangesForOrder = (!isBaseSelection && activeVariantSummary?.changes?.length > 0)
      ? activeVariantSummary.changes.map((c) => ({
          tipoAccion: c.kind === "quitado" ? "QUITAR" : c.kind === "reemplazo" ? "REEMPLAZAR" : c.kind === "extra_cantidad" ? "MODIFICAR_CANTIDAD" : "AGREGAR",
          idInsumo: c.idInsumo,
          insumoNombre: c.nombre,
          cantidad: c.diffQty || 1,
          unidadMedida: c.unit || "und",
          texto: c.texto
        }))
      : [];

    const displayName = isBaseSelection
      ? `${targetProduct.nombre} (${eventNameTag})`
      : `${targetProduct.nombre} - ${selectedVariant.nombre} (${eventNameTag})`;

    const itemToAdd = {
      id: targetProduct.id || targetProduct.idProducto,
      idProducto: targetProduct.idProducto || targetProduct.id,
      idVariante: isBaseSelection ? (targetProduct.idVarianteBase || null) : selectedVariant.idVariante,
      esVarianteBase: isBaseSelection,
      varianteNombre: isBaseSelection ? null : selectedVariant.nombre,
      varianteDescripcion: isBaseSelection ? null : (selectedVariant.descripcion || null),
      varianteEspecificaciones: isBaseSelection ? null : (activeVariantSummary?.especificacionesVariante || null),
      varianteCambios: varChangesForOrder,
      esVarianteDeEvento: Boolean(!isBaseSelection && isVariantFromEvent(selectedVariant)),
      nombre: displayName,
      nombreOriginal: targetProduct.nombre,
      precio: promoPrice,
      cantidad: cantidad,
      cantidadCocina: kitchenPrepQty,
      is2x1Promo: is2x1,
      toppingsEvento: eventToppings,
      stock: Number(targetProduct.stock !== undefined ? targetProduct.stock : (targetProduct.stockActual !== undefined ? targetProduct.stockActual : 0)),
      imagen: (!isBaseSelection && selectedVariant?.imagen) ? selectedVariant.imagen : targetProduct.imagen,
      isEvento: true,
      esPromocionEvento: true,
      eventoInfo: {
        idEvento: evento.id || evento.idEvento,
        nombre: eventNameTag,
        tipoEvento: evento.tipoEvento,
        icono: evento.icono || "party"
      },
      adiciones: selectedAdditions.map((a) => ({
        idAdicion: a.idAdicion || a.id,
        nombre: a.nombre,
        precio: Number(a.precio) || 0,
        cantidad: Number(a.cantidad) || 1,
        imagen: a.imagen || "sauce"
      })),
      ingredientesRemovidos: removedIngredients,
      observaciones: kitchenNotes || undefined,
      observacion: kitchenNotes || undefined
    };

    const addResult = onAddToCart(itemToAdd, selectedDrinks);
    if (addResult === false || addResult?.success === false) {
      if (addResult?.message) {
        setStockLimitAlert(addResult.message);
      }
      return;
    }
    onClose();
  };

  const baseProductImage =
    selectedProduct?.imagen ||
    selectedProduct?.imagenUrl ||
    selectedProduct?.urlImagen ||
    selectedProduct?.foto ||
    selectedProduct?.img ||
    "";
  const variantExplicitImage =
    selectedVariant && typeof selectedVariant.imagen === "string" && selectedVariant.imagen.trim()
      ? selectedVariant.imagen.trim()
      : "";
  const rawHeroImage = variantExplicitImage || baseProductImage;
  const effectiveHeroImage =
    heroFallbackToBase && baseProductImage && baseProductImage !== rawHeroImage
      ? baseProductImage
      : rawHeroImage;
  const heroImage = effectiveHeroImage ? getOptimizedImageUrl(effectiveHeroImage, 720) : "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      {/* 
        ESTRUCTURA DE TAMAÑO ESTABLE Y FLUIDA:
        - max-w-2xl w-full: espacio amplio y estilizado idéntico a FastFoodProductModal.
        - max-h-[92dvh] sm:h-[90dvh] sm:max-h-[860px]: fija la altura total de forma consistente y fluida en móvil y escritorio.
        - flex flex-col: el modal no cambia ni salta de tamaño al pasar a "Mise & place" o a otra pestaña.
      */}
      <div className="bg-white dark:bg-gray-900 rounded-3xl sm:rounded-[32px] max-w-2xl w-full shadow-2xl flex flex-col max-h-[94dvh] sm:h-[90dvh] sm:max-h-[860px] border border-gray-100 dark:border-gray-800 overflow-hidden relative transition-colors">
        
        {/* ── 1. Festival Drop Top Ribbon (Evento Activo) ── */}
        <div className="bg-gradient-to-r from-[#0F172A] via-[#881337] to-[#9F1239] text-white px-4 sm:px-6 py-2 flex items-center justify-between text-xs font-black uppercase tracking-wider shadow-md shrink-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <FoodIcon name={evento.icono || "party"} size={16} className="shrink-0 text-rose-200 animate-pulse" />
            <span className="truncate">{stripEmojis(evento.nombreEvento || evento.nombre || "Promoción Especial")}</span>
            <span className="hidden sm:inline-flex bg-white/15 border border-white/20 backdrop-blur-xs text-[10px] px-2 py-0.5 rounded-full font-bold">
              Evento · {formatTipoEvento(evento.tipoEvento) || "Especial"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-200 shrink-0">
            <Clock className="w-3.5 h-3.5 text-rose-200" />
            <span>{evento.fechaFin ? `Hasta ${formatFecha(evento.fechaFin)}` : "Tiempo Limitado"}</span>
          </div>
        </div>

        {/* ── Close Floating Button ── */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-11 right-3.5 z-40 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-all cursor-pointer shadow-lg active:scale-95"
          title="Cerrar modal (Esc)"
        >
          <X className="w-5 h-5 stroke-[2.5]" />
        </button>

        {/* ── Scrollable Body Area (Con altura flexible estable) ── */}
        <div className="overflow-y-auto overflow-x-hidden flex-1 no-scrollbar">
          
          {/* ═══ 2. LUXURY DUAL-STAGE HERO PHOTO (ENCUADRE IMPECABLE) ═══ */}
          <div className="relative w-full h-52 sm:h-64 bg-gray-950 flex items-center justify-center overflow-hidden border-b border-gray-150 dark:border-gray-800">
            {/* Background Ambient Layer */}
            {heroImage && !heroImageError ? (
              <>
                <img
                  src={heroImage}
                  alt=""
                  aria-hidden="true"
                  width="640"
                  height="256"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover blur-3xl scale-125 opacity-40 dark:opacity-50 saturate-200 pointer-events-none"
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `radial-gradient(ellipse at center, rgba(159,18,57,0.28) 0%, rgba(136,19,55,0.12) 45%, transparent 70%)`
                  }}
                />
              </>
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#0F172A] via-[#881337]/40 to-gray-950" />
            )}

            {/* Dark gradient scrim at bottom to ensure 100% text readability */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent pointer-events-none" />

            {/* Dish Photo in Foreground */}
            <div className="relative z-10 w-full h-full flex items-center justify-center p-3 sm:p-5">
              {heroImage && !heroImageError ? (
                <img
                  key={heroImage}
                  src={heroImage}
                  alt={selectedVariant?.nombre ? `${selectedProduct?.nombre} - ${selectedVariant.nombre}` : selectedProduct?.nombre}
                  width="320"
                  height="200"
                  decoding="async"
                  onError={() => {
                    if (!heroFallbackToBase && baseProductImage && effectiveHeroImage !== baseProductImage) {
                      setHeroFallbackToBase(true);
                      return;
                    }
                    setHeroImageError(true);
                  }}
                  className="max-h-full max-w-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.65)] hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <div className="flex items-center justify-center w-28 h-28 rounded-full bg-white/10 backdrop-blur-md border border-white/20 drop-shadow-xl">
                  <FoodIcon name={selectedProduct?.nombre} category={selectedProduct?.categoria} size={64} stroke={1.75} className="text-rose-300" />
                </div>
              )}
            </div>

            {/* Top-Left Badges */}
            <div className="absolute top-3.5 left-3.5 right-14 z-20 flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/20 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md">
                <FoodIcon name={selectedProduct?.nombre} category={selectedProduct?.categoria} size={15} stroke={2} className="text-rose-200" />
                <span>{selectedProduct?.categoria || selectedProduct?.categoriaNombre || "Plato del Evento"}</span>
              </span>
              <span className={`px-3 py-1 rounded-full font-black text-xs uppercase tracking-wider flex items-center gap-1 ${EVENT_UI_THEME.pillSolid}`}>
                <Sparkles className="w-3.5 h-3.5 text-rose-200" />
                <span>
                  Evento · {evento.tipoEvento === "Descuento"
                    ? `-${evento.descuento}% OFF`
                    : formatTipoEvento(evento.tipoEvento) || "Especial"}
                </span>
              </span>
            </div>

            {/* Bottom Overlay Title & Promo Price */}
            <div className="absolute bottom-3 left-3.5 right-3.5 sm:left-4 sm:right-4 z-20 flex items-end justify-between gap-2.5 sm:gap-3 text-white">
              <div className="min-w-0 flex-1">
                <h2 className="text-lg sm:text-2xl font-black leading-tight line-clamp-2 break-words drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] text-white tracking-tight">
                  {selectedProduct?.nombre}
                </h2>
              </div>

              {/* Price Pill */}
              <div className="text-right shrink-0 bg-black/65 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border border-rose-300/35 shadow-xl">
                {savings > 0 && (
                  <span className="block text-[11px] text-gray-300 line-through font-bold">
                    ${basePrice.toLocaleString("es-CO")}
                  </span>
                )}
                <span className="text-base sm:text-xl font-black text-white drop-shadow-md">
                  ${promoPrice.toLocaleString("es-CO")}
                </span>
              </div>
            </div>
          </div>

          {/* ═══ 3. SELECTOR DE PLATOS ASOCIADOS AL EVENTO (SI HAY MÁS DE 1) ═══ */}
          {eventProducts.length > 1 && (
            <div className="px-4 sm:px-6 pt-3 pb-1 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Platos incluidos en la promoción:
                </span>
                <span className="text-[10.5px] font-bold text-gray-400">
                  {eventProducts.length} opciones
                </span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
                {eventProducts.map((p) => {
                  const isSelected = String(p.id || p.idProducto) === String(selectedProduct?.id || selectedProduct?.idProducto);
                  return (
                    <button
                      key={p.id || p.idProducto}
                      type="button"
                      onClick={() => {
                        setSelectedProduct(p);
                        setRemovedIngredients([]);
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                        isSelected
                          ? "border-[#9F1239] bg-rose-50 dark:bg-rose-950/45 text-[#881337] dark:text-rose-200 ring-2 ring-[#9F1239]/25 font-black shadow-xs"
                          : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-750"
                      }`}
                    >
                      <FoodIcon name={p.nombre} size={16} stroke={1.75} />
                      <span className="truncate max-w-[140px]">{p.nombre}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ═══ 4. RATINGS & QUICK SPECS SUB-BAR ═══ */}
          <div className="px-3.5 sm:px-6 py-2.5 bg-gray-50 dark:bg-gray-850/70 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
            <button
              type="button"
              onClick={() => setActiveTab("resenas")}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 font-bold hover:bg-slate-200/80 dark:hover:bg-gray-700 transition cursor-pointer border border-slate-200/80 dark:border-gray-700 shadow-2xs group shrink-0 whitespace-nowrap"
              title="Ver calificaciones de este plato"
            >
              {effectiveRating.total > 0 ? (
                <>
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 group-hover:scale-110 transition-transform shrink-0" />
                  <span>{Number(effectiveRating.promedio || 5).toFixed(1)}</span>
                  <span className="opacity-80 font-semibold">
                    ({effectiveRating.total} {effectiveRating.total === 1 ? "opinión" : "opiniones"})
                  </span>
                </>
              ) : (
                <>
                  <Star className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span className="opacity-80 font-semibold">Sin opiniones aún</span>
                </>
              )}
              <span className="text-[10.5px] text-[#9F1239] dark:text-rose-300 font-black underline ml-1">
                • Calificar
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-bold text-gray-700 dark:text-gray-300">
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 text-[#9F1239] dark:text-rose-400 shrink-0" />
                {specs?.tiempoPrep ? `${specs.tiempoPrep} min` : "8 min"}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Utensils className="w-3.5 h-3.5 text-[#9F1239] dark:text-rose-400 shrink-0" />
                {specs?.rendimiento || "1 porción"}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 whitespace-nowrap tabular-nums">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                {isEventSoldOut ? "Agotado" : `${remainingStock} disp. (${liveRemainingEventStock} rest.)`}
              </span>
            </div>
          </div>

          {/* ═══ 5. DESCRIPCIÓN & PREPARACIÓN (MÁXIMA LEGIBILIDAD) ═══ */}
          {selectedProduct?.descripcion && (
            <div className="mx-4 sm:mx-6 mt-3.5 p-4 rounded-2xl bg-white dark:bg-gray-850 border border-[#9F1239]/30 dark:border-rose-800/50 shadow-sm flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-[#881337] dark:text-rose-300 flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                <UtensilsCrossed className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="font-black text-xs text-[#881337] dark:text-rose-300 uppercase tracking-wider">
                    Descripción & Preparación:
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-[#881337] dark:text-rose-200 border border-[#9F1239]/25 dark:border-rose-800">
                    Receta de la Casa
                  </span>
                </div>
                <p className="text-sm sm:text-[15px] font-medium text-gray-900 dark:text-gray-100 leading-relaxed">
                  {selectedProduct.descripcion}
                </p>
              </div>
            </div>
          )}

          {/* ═══ 6. BENEFICIOS EXCLUSIVOS DEL EVENTO ═══ */}
          <div className={`mx-4 sm:mx-6 mt-3 p-3.5 rounded-2xl border flex items-start gap-3 ${EVENT_UI_THEME.panelBox}`}>
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-sm shadow-xs font-bold mt-0.5 ${EVENT_UI_THEME.iconBox}`}>
              <Sparkles className="w-4 h-4 text-rose-200" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="font-black text-xs text-[#881337] dark:text-rose-200 uppercase tracking-wider">
                  Beneficios de este Evento:
                </span>
                {savings > 0 && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                    Ahorras ${savings.toLocaleString("es-CO")}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-[#881337]/90 dark:text-rose-100/90 leading-relaxed font-medium">
                {evento.descripcion && !/^(test|prueba|asdf)$/i.test(evento.descripcion.trim())
                  ? evento.descripcion
                  : "Disfruta de esta oferta gastronómica especial por tiempo limitado con receta de la casa."}
              </p>
              {parseEventoInsumos(evento).length > 0 && (
                <div className="mt-2 p-2.5 rounded-xl bg-purple-100/80 dark:bg-purple-950/50 border border-purple-300/80 dark:border-purple-800/60 flex items-center gap-2 text-xs">
                  <Flame className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span className="font-black text-purple-950 dark:text-purple-200">
                    Topping Extra Incluido Sin Costo: {formatEventoToppingsText(evento)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* ═══ 7. SEGMENTED TABS NAVIGATION (PRODUCCIÓN & RECETA PROMOCIONAL) ═══ */}
          <div className="px-4 sm:px-6 pt-3 pb-2 sticky top-0 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md z-10 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-gray-800/80 rounded-2xl w-full max-w-full overflow-x-auto no-scrollbar touch-scroll-x">
              {hasRecipeTabContent && (
                <button
                  type="button"
                  onClick={() => setActiveTab("personalizar")}
                  className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0 ${
                    activeTab === "personalizar"
                      ? "bg-white dark:bg-gray-900 text-[#f05454] dark:text-red-400 shadow-sm"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                  }`}
                >
                  <ChefHat className="w-3.5 h-3.5 shrink-0" />
                  <span>{comboRecipeInfo.isComboProd ? "Composición del Combo Promocional" : "Receta de la Promoción"}</span>
                  {removedIngredients.length > 0 && (
                    <span className="h-4 w-4 rounded-full bg-[#f05454] text-white text-[10px] flex items-center justify-center font-black">
                      {removedIngredients.length}
                    </span>
                  )}
                </button>
              )}

              {adicionesList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("adiciones")}
                  className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0 ${
                    activeTab === "adiciones"
                      ? "bg-white dark:bg-gray-900 text-[#881337] dark:text-rose-300 shadow-sm"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-[#9F1239] dark:text-rose-400 shrink-0" />
                  <span>Toppings & Extras</span>
                  {selectedAdditions.length > 0 && (
                    <span className="h-4 min-w-[16px] px-1 rounded-full bg-[#881337] text-white text-[10px] flex items-center justify-center font-black">
                      {selectedAdditions.reduce((sum, a) => sum + (Number(a.cantidad) || 1), 0)}
                    </span>
                  )}
                </button>
              )}

              {allBebidas.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("bebidas")}
                  className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0 ${
                    activeTab === "bebidas"
                      ? "bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-sm"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                  }`}
                >
                  <FoodIcon name="drink" size={13} className="shrink-0" />
                  <span>Bebidas</span>
                  {selectedDrinks.length > 0 && (
                    <span className="h-4 min-w-[16px] px-1 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-black">
                      {selectedDrinks.length}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveTab("resenas")}
                className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0 ${
                  activeTab === "resenas"
                    ? "bg-white dark:bg-gray-900 text-[#881337] dark:text-rose-300 shadow-sm"
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                }`}
              >
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                <span>Reseñas</span>
                {effectiveRating.total > 0 && (
                  <span className="h-4 min-w-[16px] px-1 rounded-full bg-[#881337] text-white text-[10px] flex items-center justify-center font-black">
                    {effectiveRating.total}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* ═══ 8. TAB CONTENT PANELS (ALTO FIJO UNIFORME ENTRE PESTAÑAS) ═══ */}
          <div className="h-[380px] sm:h-[400px] overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-5 scrollbar-thin">
            {activeTab === "personalizar" && <EventoToppingsCard event={evento} />}

            {activeTab === "personalizar" && activeFoodVariants.length > 0 && (
              <ProductVariantInspector
                producto={resolvedProduct ? { ...resolvedProduct, fichaTecnica: liveFicha || resolvedProduct.fichaTecnica } : null}
                variants={activeFoodVariants}
                selectedKey={selectedVariant ? selectedVariant.idVariante : "BASE"}
                onSelect={(key, vObj) => {
                  setSelectedVariant(key === "BASE" || !vObj ? null : vObj);
                  setRemovedIngredients([]);
                }}
                basePrice={Number(resolvedProduct?.precio || 0)}
                getPriceInfo={(vObj) => resolveVariantPricing(vObj)}
                includeBaseOption={true}
                baseOptionLabel="Original del Evento / Receta Base"
                isDrink={false}
                title="Variantes del producto, precios y lo que cambia"
              />
            )}

            {/* ─── TAB 1: PERSONALIZAR (MISE EN PLACE CON LÓGICA HUMANA DE COCINA) ─── */}
            {activeTab === "personalizar" && personalizables.length > 0 && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                      <ChefHat className="w-4 h-4 text-red-500" />
                      Mise & Place & Personalización
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Variante e ingredientes personalizables:
                    </p>
                  </div>
                  {removedIngredients.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRemovedIngredients([])}
                      className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Restablecer todo
                    </button>
                  )}
                </div>

                {/* ── SECCIÓN 1: INGREDIENTES BASE OBLIGATORIOS (PROTEGIDOS POR LÓGICA HUMANA) ── */}
                {baseIngredients.length > 0 && (
                  <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 rounded-2xl p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-black text-amber-800 dark:text-amber-300">
                        <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Base Indispensable del Plato</span>
                      </div>
                      <span className="text-[10px] font-bold bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> No removible
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {baseIngredients.map((baseIng) => (
                        <div
                          key={baseIng.id}
                          className="p-2.5 rounded-xl bg-white/90 dark:bg-gray-800/90 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-2 shadow-2xs select-none"
                          title="Ingrediente base indispensable del plato (no se puede retirar)"
                        >
                          <span className="flex items-center gap-2 truncate text-xs font-bold text-gray-800 dark:text-gray-200">
                            <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-950/70 flex items-center justify-center shrink-0 text-amber-700 dark:text-amber-300">
                              <FoodIcon name={baseIng.icono || baseIng.nombre} size={15} stroke={1.75} />
                            </span>
                            <span className="truncate">{baseIng.nombre}</span>
                          </span>
                          <span className="text-[10px] font-black text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/40 px-1.5 py-0.5 rounded-md uppercase tracking-wider shrink-0 flex items-center gap-1">
                            <Check className="w-3 h-3 stroke-[3]" /> Obligatorio
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── SECCIÓN 2: INGREDIENTES DE LA OFERTA CERRADA (Ítems #8 y #17) ── */}
                {customizableIngredients.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p className="text-xs font-extrabold text-gray-700 dark:text-gray-300">
                        Ingredientes y complementos incluidos en la oferta:
                      </p>
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-900/50">
                        Fórmula cerrada de promoción
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {customizableIngredients.map((ing) => {
                        const isRemoved = removedIngredients.includes(ing.nombre);
                        return (
                          <div
                            key={ing.id}
                            onClick={() => toggleRemoveIngredient(ing.nombre)}
                            className={`p-3 rounded-2xl border flex items-center justify-between gap-2 shadow-2xs select-none cursor-pointer transition-all ${
                              isRemoved
                                ? "border-red-400 bg-red-50/70 dark:bg-red-950/30 opacity-80 ring-1 ring-red-400/30"
                                : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/80 hover:bg-gray-50 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-200"
                            }`}
                            title={isRemoved ? "Clic para volver a incluir este ingrediente" : "Clic para pedir sin este ingrediente"}
                          >
                            <span className="flex items-center gap-2.5 truncate">
                              <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                                isRemoved ? "bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-300" : "bg-gray-100 dark:bg-gray-750 text-gray-700 dark:text-gray-200"
                              }`}>
                                <FoodIcon name={ing.icono || ing.nombre} size={18} stroke={1.75} />
                              </span>
                              <span className={`truncate text-xs font-bold ${
                                isRemoved ? "line-through text-red-600 dark:text-red-400" : "text-gray-800 dark:text-gray-200"
                              }`}>
                                {ing.nombre}
                              </span>
                            </span>
                            {isRemoved ? (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-lg uppercase tracking-wider shrink-0 bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/50 flex items-center gap-1">
                                <X className="w-3 h-3 stroke-[3]" /> Quitado
                              </span>
                            ) : (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-lg uppercase tracking-wider shrink-0 bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40 flex items-center gap-1">
                                <Check className="w-3 h-3 stroke-[3]" /> Incluido
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500 dark:text-gray-400 italic">
                    Este plato se prepara exclusivamente con sus ingredientes base indispensables.
                  </p>
                )}

                {/* Banner de orden personalizada para cocina */}
                {removedIngredients.length > 0 && (
                  <div className="p-3 bg-red-50 dark:bg-red-950/30 rounded-2xl border border-red-200 dark:border-red-900/50 flex items-center gap-2 text-xs">
                    <Info className="w-4 h-4 text-red-600 shrink-0" />
                    <p className="text-red-700 dark:text-red-300 font-bold">
                      Comanda a cocina:{" "}
                      <span className="underline">
                        Sin {removedIngredients.map((r) => r.toLowerCase()).join(", Sin ")}
                      </span>
                    </p>
                  </div>
                )}
              </div>
            )}

            {activeTab === "personalizar" && (comboRecipeInfo.comboItems.length > 0 || comboRecipeInfo.steps.length > 0) && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {comboRecipeInfo.comboItems.length > 0 && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                          <ChefHat className="w-4 h-4 text-red-500 shrink-0" />
                          <span>{comboRecipeInfo.isComboProd ? "Composición del Combo Promocional" : "Componentes de la Promoción"}</span>
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Productos y acompañamientos incluidos en esta oferta:
                        </p>
                      </div>
                      <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 shrink-0">
                        {comboRecipeInfo.comboItems.length} {comboRecipeInfo.comboItems.length === 1 ? "producto" : "productos"}
                      </span>
                    </div>

                    <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 rounded-2xl p-3 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-black text-amber-800 dark:text-amber-300">
                        <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Qué incluye esta promoción</span>
                      </div>
                      <div className="space-y-2">
                        {comboRecipeInfo.comboItems.map((item) => (
                          <div
                            key={item.id}
                            className="w-full p-3 rounded-xl bg-white/95 dark:bg-gray-800/90 border border-amber-200/70 dark:border-amber-900/50 shadow-2xs transition-colors"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="flex items-center gap-2.5 min-w-0 flex-1 text-xs sm:text-[13px] font-bold text-gray-900 dark:text-gray-100 leading-snug">
                                <span className="w-8 h-8 rounded-xl bg-amber-100/90 dark:bg-amber-950/70 flex items-center justify-center shrink-0 text-amber-700 dark:text-amber-300">
                                  <FoodIcon name={item.nombre} size={16} stroke={1.75} />
                                </span>
                                <span>{item.nombre}</span>
                              </span>
                              <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/40 px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0 flex items-center gap-1">
                                <Check className="w-3 h-3 stroke-[3]" /> {item.tag}
                              </span>
                            </div>
                            {Array.isArray(item.ingredientes) && item.ingredientes.length > 0 && (
                              <div className="mt-2 pt-2 border-t border-amber-100/80 dark:border-gray-700/60 pl-10 flex flex-wrap gap-1.5">
                                {item.ingredientes.map((ing, iIdx) => (
                                  <span
                                    key={iIdx}
                                    className="inline-flex items-center text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-amber-50/70 dark:bg-gray-700/80 border border-amber-200/50 dark:border-gray-600/40 text-gray-700 dark:text-gray-200"
                                  >
                                    {ing}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {comboRecipeInfo.steps.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 space-y-2">
                    <p className="text-xs font-black text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      Preparación al momento en cocina
                    </p>
                    <ol className="space-y-1.5 text-xs text-gray-600 dark:text-gray-300 list-decimal list-inside">
                      {comboRecipeInfo.steps.map((step, idx) => (
                        <li key={idx} className="leading-relaxed">{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {comboRecipeInfo.isComboProd && comboRecipeInfo.includedDrinksCount > 0 && allBebidas.length > 0 && (
                  <div className="p-3 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                        <FoodIcon name="drink" size={16} />
                      </span>
                      <p className="text-blue-900 dark:text-blue-200 font-semibold">
                        Elige tus bebidas ({comboRecipeInfo.includedDrinksCount} {comboRecipeInfo.includedDrinksCount === 1 ? "incluida" : "incluidas"}) en la pestaña <strong className="font-black">Bebidas</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("bebidas")}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-[11px] shrink-0 transition cursor-pointer"
                    >
                      Ir a Bebidas
                    </button>
                  </div>
                )}

                {personalizables.length === 0 && (
                  <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/80 flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
                    <Info className="w-4 h-4 text-gray-500 shrink-0 mt-0.5" />
                    <p>
                      Si necesitas retirar o ajustar algún ingrediente puntual (ej. <em>“sin cebolla”</em> o <em>“salsas aparte”</em>), indícalo en <strong>Instrucciones o Notas Especiales</strong> abajo o agrega complementos en <strong>Toppings &amp; Extras</strong>.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ─── TAB 2: ADICIONES GOURMET (TOPPINGS Y EXTRAS CON UNIDAD Y STOCK EN VIVO) ─── */}
            {activeTab === "adiciones" && (
              <div className="space-y-3 animate-in fade-in duration-150">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-amber-500" />
                      Toppings y Extras Gourmet
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Cada extra indica su unidad correspondiente y descuenta disponibilidad en vivo:
                    </p>
                  </div>
                  <span className="text-[11px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                    {adicionesList.length} opciones
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {adicionesList.map((ad) => {
                    const adId = ad.idAdicion || ad.id;
                    const selectedObj = selectedAdditions.find((a) => (a.idAdicion || a.id) === adId);
                    const isSelected = Boolean(selectedObj);
                    const itemQty = Number(selectedObj?.cantidad || 1);
                    const unitMeta = resolveAdicionUnitMeta(ad, itemQty, resolvedProduct);
                    const {
                      maxPerDish,
                      culinaryMax,
                      dishTotalCap,
                      stockMaxPerDish,
                      availableBeforeThis,
                      noCtrl,
                      limitReason
                    } = getAdicionStockMeta(ad);
                    const consumedHere = isSelected ? itemQty * Math.max(1, cantidad) : 0;
                    const liveRemaining = Math.max(0, availableBeforeThis - consumedHere);
                    const isSoldOut = !noCtrl && stockMaxPerDish <= 0 && !isSelected;
                    const isDishCapReached = !isSoldOut && maxPerDish <= 0 && !isSelected;

                    return (
                      <div
                        key={adId}
                        onClick={() => !isSelected && !isSoldOut && toggleAdicion(ad)}
                        className={`p-3 rounded-2xl border text-xs flex flex-col justify-between gap-2.5 transition-all select-none ${
                          isSelected
                            ? "border-[#D9383A] bg-red-50/45 dark:bg-red-950/25 shadow-2xs ring-1 ring-[#D9383A]/20"
                            : isSoldOut || isDishCapReached
                              ? "border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900/50 opacity-65"
                              : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/80 hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer"
                        }`}
                      >
                        <div
                          onClick={(e) => {
                            if (isSelected) {
                              e.stopPropagation();
                              toggleAdicion(ad);
                            }
                          }}
                          className={`flex items-start gap-3 min-w-0 ${isSelected || !isSoldOut ? "cursor-pointer" : ""}`}
                        >
                          <AdicionAvatar adicion={ad} size="md" />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs sm:text-[13px] text-gray-900 dark:text-gray-100 leading-snug line-clamp-2 break-words">
                              {ad.nombre}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 text-[10.5px] font-bold">
                                {unitMeta.badge}
                              </span>
                              <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                                · Máx. {culinaryMax}/plato
                              </span>
                              {isSelected && itemQty > 1 && (
                                <span className="text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-400">
                                  ({unitMeta.formattedQty})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-700/60">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="text-xs font-extrabold text-[#D9383A] dark:text-red-400 tabular-nums whitespace-nowrap">
                              +${Number(ad.precio || 0).toLocaleString("es-CO")}
                            </span>
                            <span
                              className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full tabular-nums whitespace-nowrap ${
                                isSoldOut
                                  ? "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                                  : noCtrl
                                    ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                                    : liveRemaining === 0
                                      ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                                      : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300"
                              }`}
                            >
                              {isSoldOut ? "Agotado" : noCtrl ? "Disponible" : `${liveRemaining} disp.`}
                            </span>
                          </div>

                          {isSelected ? (
                            <QuantityStepperInput
                              value={itemQty}
                              min={1}
                              max={Math.max(1, maxPerDish)}
                              allowZeroRemove={true}
                              ariaLabel={`cantidad de ${ad.nombre}`}
                              onChange={(val) => setAdicionExactQty(ad, val)}
                              onRemove={() => toggleAdicion(ad)}
                              onMaxReached={(limit) => {
                                if (limitReason === "dish_total") {
                                  warning(
                                    "Límite de adiciones en el plato",
                                    `Puedes agregar máximo ${dishTotalCap} porciones de extras en total por plato.`
                                  );
                                } else if (limitReason === "culinary") {
                                  warning(
                                    "Máximo por plato alcanzado",
                                    `Por estándar de cocina, puedes agregar hasta ${culinaryMax} ${culinaryMax === 1 ? unitMeta.singular : unitMeta.plural} de "${ad.nombre}" por plato.`
                                  );
                                } else {
                                  warning(
                                    "Límite de stock disponible",
                                    `Solo quedan ${limit} ${limit === 1 ? unitMeta.singular : unitMeta.plural} disponibles de "${ad.nombre}".`
                                  );
                                }
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              disabled={isSoldOut}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleAdicion(ad);
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 active:scale-95 shrink-0 ${
                                isSoldOut
                                  ? "bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-not-allowed"
                                  : isDishCapReached
                                    ? "bg-gray-100 dark:bg-gray-800 text-gray-500 cursor-pointer"
                                    : "bg-gray-100 dark:bg-gray-800 hover:bg-[#D9383A] hover:text-white text-gray-700 dark:text-gray-200 cursor-pointer"
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{isSoldOut ? "Agotado" : isDishCapReached ? "Tope plato" : "Agregar"}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ─── TAB 3: BEBIDAS & ACOMPAÑANTES (STOCK EN VIVO + INPUT EDITABLE) ─── */}
            {activeTab === "bebidas" && (
              <div className="space-y-3 animate-in fade-in duration-150">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-gray-900 dark:text-gray-100 flex items-center gap-2">
                      <FoodIcon name="drink" size={16} className="shrink-0" />
                      <span>Bebidas Frías & Acompañamientos</span>
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      El maridaje ideal para disfrutar tu pedido al máximo:
                    </p>
                  </div>
                  <span className="text-[11px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                    {allBebidas.length} opciones
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {allBebidas.map((drink) => {
                    const dId = drink.id || drink.idProducto;
                    const selectedObj = selectedDrinks.find((d) => (d.id || d.idProducto) === dId);
                    const isSelected = Boolean(selectedObj);
                    const itemQty = Number(selectedObj?.cantidad || 1);
                    const maxDrinkSelectable = getDrinkMaxSelectable(drink);
                    const liveRemainingDrink = Math.max(0, maxDrinkSelectable - (isSelected ? itemQty : 0));
                    const isDrinkSoldOut = maxDrinkSelectable <= 0 && !isSelected;
                    const imgUrl = getOptimizedImageUrl(resolveDrinkImage(drink), 120);
                    const drinkUnitLabel = resolveDrinkUnitBadge(drink);

                    return (
                      <div
                        key={dId}
                        onClick={() => !isSelected && !isDrinkSoldOut && toggleDrink(drink)}
                        className={`p-3 rounded-2xl border text-xs flex flex-col justify-between gap-2.5 transition-all select-none ${
                          isSelected
                            ? "border-[#D9383A] bg-red-50/45 dark:bg-red-950/25 shadow-2xs ring-1 ring-[#D9383A]/20"
                            : isDrinkSoldOut
                              ? "border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900/50 opacity-65"
                              : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/80 hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer"
                        }`}
                      >
                        <div
                          onClick={(e) => {
                            if (isSelected) {
                              e.stopPropagation();
                              toggleDrink(drink);
                            }
                          }}
                          className={`flex items-start gap-3 min-w-0 ${isSelected || !isDrinkSoldOut ? "cursor-pointer" : ""}`}
                        >
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={drink.nombre}
                              width="44"
                              height="44"
                              loading="lazy"
                              decoding="async"
                              className="w-11 h-11 rounded-xl object-contain p-1 bg-slate-50 dark:bg-gray-900 shrink-0 border border-gray-200/70 dark:border-gray-700"
                            />
                          ) : (
                            <FoodIconBadge name="drink" size="md" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs sm:text-[13px] text-gray-900 dark:text-gray-100 leading-snug line-clamp-2 break-words">
                              {drink.nombre}
                            </p>
                            <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 text-[10.5px] font-bold">
                              {drinkUnitLabel}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-700/60">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="text-xs font-extrabold text-[#D9383A] dark:text-red-400 tabular-nums whitespace-nowrap">
                              +${Number(drink.precio || 0).toLocaleString("es-CO")}
                            </span>
                            <span
                              className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full tabular-nums whitespace-nowrap ${
                                isDrinkSoldOut
                                  ? "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                                  : liveRemainingDrink === 0
                                    ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                                    : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300"
                              }`}
                            >
                              {isDrinkSoldOut ? "Agotado" : `${liveRemainingDrink} disp.`}
                            </span>
                          </div>

                          {isSelected ? (
                            <QuantityStepperInput
                              value={itemQty}
                              min={1}
                              max={Math.max(1, maxDrinkSelectable)}
                              allowZeroRemove={true}
                              ariaLabel={`cantidad de ${drink.nombre}`}
                              onChange={(val) => setDrinkExactQty(drink, val)}
                              onRemove={() => toggleDrink(drink)}
                              onMaxReached={(limit) =>
                                warning(
                                  "Límite de unidades disponible",
                                  `Solo hay ${limit} unidades disponibles de "${drink.nombre}".`
                                )
                              }
                            />
                          ) : (
                            <button
                              type="button"
                              disabled={isDrinkSoldOut}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleDrink(drink);
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 active:scale-95 shrink-0 ${
                                !isDrinkSoldOut
                                  ? "bg-gray-100 dark:bg-gray-800 hover:bg-[#D9383A] hover:text-white text-gray-700 dark:text-gray-200 cursor-pointer"
                                  : "bg-gray-100 text-gray-400 cursor-not-allowed"
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{isDrinkSoldOut ? "Agotado" : "Agregar"}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ─── TAB 4: RESEÑAS Y CALIFICACIONES ─── */}
            {activeTab === "resenas" && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Header Score Card */}
                <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${EVENT_UI_THEME.panelBox}`}>
                  <div className="flex items-center gap-3.5">
                    <div className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center font-black shadow-md shrink-0 ${EVENT_UI_THEME.iconBox}`}>
                      <span className="text-base leading-none">
                        {effectiveRating.total > 0 ? Number(effectiveRating.promedio || 0).toFixed(1) : "—"}
                      </span>
                      <Star className="w-2.5 h-2.5 fill-current opacity-90 mt-0.5" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-gray-100">
                        {effectiveRating.total > 0 ? "Opiniones de Clientes" : "Sé el primero en opinar"}
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {effectiveRating.total > 0
                          ? `Basado en ${effectiveRating.total} ${effectiveRating.total === 1 ? "calificación verificada" : "calificaciones verificadas"}`
                          : "Califica el sabor y presentación de este plato"}
                      </p>
                    </div>
                  </div>

                  {isReadOnlyReviews ? (
                    <div className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold border border-blue-200/70 dark:border-blue-800/60 flex items-center gap-1.5 shrink-0">
                      <Globe className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span>Solo Lectura Web</span>
                    </div>
                  ) : isAuthenticated && user ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewFeedback(null);
                          setReviewCommentTouched(false);
                          if (myReview) {
                            setNewRating(myReview.puntuacion);
                            setNewComment(myReview.comentario || "");
                          }
                          setShowWriteReview((prev) => !prev);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95 shrink-0 flex items-center gap-1.5 ${EVENT_UI_THEME.solidBg}`}
                      >
                        {myReview ? <Pencil className="w-3.5 h-3.5" /> : <Star className="w-3.5 h-3.5 fill-white text-white" />}
                        <span>{showWriteReview ? "Ver Reseñas" : myReview ? "Editar mi reseña" : "Escribir Reseña"}</span>
                      </button>
                      {myReview && (
                        <button
                          type="button"
                          onClick={handleDeleteReview}
                          disabled={deletingReview}
                          title="Eliminar mi reseña"
                          className="p-2 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/60 transition cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Feedback persistente fuera del formulario */}
                {!showWriteReview && reviewFeedback && (
                  <div
                    className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      reviewFeedback.type === "success"
                        ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border border-emerald-300"
                        : "bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-200 border border-red-300"
                    }`}
                  >
                    {reviewFeedback.type === "success" ? <Check className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
                    <span>{reviewFeedback.message}</span>
                  </div>
                )}

                {/* Formulario de Calificación (Solo clientes autenticados) */}
                {!isReadOnlyReviews && isAuthenticated && user && showWriteReview && (
                  <form onSubmit={handleSubmitReview} className="p-4 bg-gray-50 dark:bg-gray-800/80 rounded-2xl border border-amber-300 dark:border-amber-700/60 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-gray-900 dark:text-gray-100">
                        {myReview ? "Editar tu Calificación" : "Tu Calificación"}
                      </span>
                      <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                        {newRating === 5 && "¡Excelente!"}
                        {newRating === 4 && "Muy bueno"}
                        {newRating === 3 && "Bueno"}
                        {newRating === 2 && "Regular"}
                        {newRating === 1 && "No me gustó"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 py-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setNewRating(s)}
                          onMouseEnter={() => setHoverRating(s)}
                          onMouseLeave={() => setHoverRating(0)}
                          className="p-1 cursor-pointer transition-transform hover:scale-125 active:scale-95"
                        >
                          <Star
                            className={`w-6 h-6 transition-colors ${
                              s <= (hoverRating || newRating)
                                ? "fill-amber-400 text-amber-400 drop-shadow-xs"
                                : "text-gray-300 dark:text-gray-600"
                            }`}
                          />
                        </button>
                      ))}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">
                        ¿Qué tal estuvo la preparación y sabor? <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={newComment}
                        onBlur={() => setReviewCommentTouched(true)}
                        onChange={(e) => setNewComment(e.target.value)}
                        placeholder="Comparte tu experiencia con otros clientes..."
                        className={`w-full text-xs p-3 rounded-xl border transition-colors outline-none resize-none ${
                          reviewCommentTouched && (!newComment.trim() || newComment.trim().length < 5)
                            ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-2 focus:ring-red-400"
                            : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 focus:ring-2 focus:ring-amber-400"
                        }`}
                      />
                      {reviewCommentTouched && (!newComment.trim() || newComment.trim().length < 5) && (
                        <p className="flex items-center gap-1 text-[11px] text-red-600 mt-1 font-medium">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                          <span>El comentario debe tener al menos 5 caracteres.</span>
                        </p>
                      )}
                    </div>

                    {reviewFeedback && (
                      <div
                        className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                          reviewFeedback.type === "success"
                            ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border border-emerald-300"
                            : "bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-200 border border-red-300"
                        }`}
                      >
                        {reviewFeedback.type === "success" ? <Check className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
                        <span>{reviewFeedback.message}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowWriteReview(false);
                          setReviewCommentTouched(false);
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black transition-all cursor-pointer shadow-sm active:scale-95 flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {submittingReview ? (
                          <span>Guardando...</span>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            <span>{myReview ? "Guardar Cambios" : "Publicar"}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* Lista de Opiniones Reales */}
                <div className="space-y-2.5">
                  {loadingReviews ? (
                    <div className="py-8 text-center text-xs text-gray-400">
                      Cargando opiniones de clientes...
                    </div>
                  ) : effectiveRating.resenas && effectiveRating.resenas.length > 0 ? (
                    effectiveRating.resenas.map((r, i) => {
                      const authorName =
                        r.nombre ||
                        (r.usuario ? `${r.usuario.nombre || ""} ${r.usuario.apellidos || ""}`.trim() : "") ||
                        "Cliente registrado";
                      const initials =
                        authorName
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((part) => part[0])
                          .join("")
                          .toUpperCase() || "CL";
                      const isOwn = Boolean(
                        user &&
                          (Number(r.idUsuario) === Number(user.idUsuario || user.id) ||
                            (myReview && Number(r.id || r.idResena) === Number(myReview.id)))
                      );

                      return (
                        <div
                          key={r.id || r.idResena || i}
                          className={`p-3 rounded-2xl border space-y-1.5 ${
                            isOwn
                              ? "bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60"
                              : "bg-gray-50 dark:bg-gray-800/70 border-gray-150 dark:border-gray-750"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-red-600 to-amber-500 text-white flex items-center justify-center text-[10px] font-black shrink-0 shadow-2xs">
                                {initials}
                              </div>
                              <span className="text-xs font-black text-gray-900 dark:text-gray-100 truncate">
                                {authorName}
                              </span>
                              <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center gap-0.5 shrink-0">
                                <Check className="w-2.5 h-2.5" /> Compra verificada
                              </span>
                              {isOwn && (
                                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 shrink-0">
                                  Tu reseña
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-gray-400 shrink-0">
                              {formatFecha(r.fecha || r.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 text-amber-500 pl-9">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3 h-3 ${s <= (r.puntuacion || 5) ? "fill-amber-500" : "opacity-25"}`}
                              />
                            ))}
                          </div>

                          {r.comentario && (
                            <p className="text-xs text-gray-700 dark:text-gray-300 pl-9 leading-relaxed font-medium">
                              &ldquo;{r.comentario}&rdquo;
                            </p>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-center py-6 px-4 bg-gray-50/70 dark:bg-gray-800/40 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
                      <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-2">
                        <Star className="w-5 h-5 fill-amber-500 text-amber-500" />
                      </div>
                      <p className="text-xs font-black text-gray-800 dark:text-gray-200">
                        Aún no hay opiniones registradas para este plato
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 max-w-xs mx-auto">
                        {isAuthenticated && user && !isReadOnlyReviews
                          ? "¡Sé el primero en compartir tu experiencia gastronómica y calificar este plato!"
                          : "Las opiniones de clientes que hayan comprado este plato aparecerán aquí."}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ═══ 9. NOTAS ESPECIALES PARA COCINA (SEPARADAS DEL VIEWPORT FIJO DE PESTAÑAS) ═══ */}
          <div className="px-4 sm:px-6 py-3.5 border-t border-gray-150 dark:border-gray-800 space-y-2 bg-white dark:bg-gray-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                <ChefHat className="w-3.5 h-3.5 text-[#881337] dark:text-rose-300" />
                Instrucciones o Notas Especiales
              </span>
              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                Opcional
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_KITCHEN_TAGS.map((tag) => {
                const active = customObservation.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleQuickTag(tag)}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all cursor-pointer select-none active:scale-95 ${
                      active
                        ? "bg-[#881337] border-[#881337] text-white shadow-xs"
                        : "bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200/70"
                    }`}
                  >
                    {active ? `✓ ${tag}` : `+ ${tag}`}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              placeholder="Ej: Término medio, salsas aparte, servilletas adicionales..."
              value={customObservation}
              onChange={(e) => setCustomObservation(e.target.value)}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-800/80 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 outline-none focus:border-red-500 transition"
            />
          </div>
        </div>

        {/* ═══ 10. STICKY ACTION BAR & TOTALIZER FOOTER ═══ */}
        <div className="p-3.5 sm:p-4 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 shadow-2xl flex flex-col gap-2.5 z-30 shrink-0">
          {stockLimitAlert && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/45 px-3 py-2 text-[11.5px] font-bold text-red-700 dark:text-red-300 shadow-2xs animate-in fade-in duration-150"
            >
              <AlertCircle className="w-4 h-4 text-[#D9383A] dark:text-red-400 shrink-0 mt-0.5" />
              <span className="leading-snug">{stockLimitAlert}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Left: Event Product Quantity Stepper Editable */}
            <div className="flex items-center justify-between w-full sm:w-auto gap-3">
              <div className="flex items-center gap-2.5">
                <QuantityStepperInput
                  value={cantidad}
                  min={1}
                  max={Math.max(1, remainingStock)}
                  size="md"
                  ariaLabel={`cantidad de ${selectedProduct?.nombre || "promoción"}`}
                  onChange={handleEventQtyChange}
                  onMaxReached={(limit, attempted) => triggerEventStockAlert(attempted, limit)}
                />
                {!isEventSoldOut && (
                  <span className="hidden md:inline-block text-[11px] font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                    Máx. {remainingStock} disp.
                  </span>
                )}
              </div>

              {/* Breakdown summary on small screens */}
              <div className="sm:hidden text-right">
                <span className="text-[10px] text-gray-400 uppercase font-black tracking-wider block">
                  Total a pagar
                </span>
                <span className="text-lg font-black text-[#f05454] dark:text-red-400">
                  ${grandTotal.toLocaleString("es-CO")}
                </span>
              </div>
            </div>

            {/* Center: Detailed Breakdown on Desktop */}
            <div className="hidden sm:flex flex-col text-right">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-gray-500 dark:text-gray-400 justify-end">
                <span>Promo: ${promoPrice.toLocaleString("es-CO")}</span>
                {additionsTotal > 0 && <span>+ Extras: ${additionsTotal.toLocaleString("es-CO")}</span>}
                {drinksTotal > 0 && <span>+ Bebidas: ${drinksTotal.toLocaleString("es-CO")}</span>}
              </div>
              <div className="flex items-baseline gap-1 justify-end">
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total:</span>
                <span className="text-xl font-black text-[#f05454] dark:text-red-400 leading-none">
                  ${grandTotal.toLocaleString("es-CO")}
                </span>
              </div>
              <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                * El envío a domicilio se paga por aparte al domiciliario.
              </span>
            </div>

            {/* Right: Primary CTA Button */}
            <button
              type="button"
              onClick={handleConfirmAddToCart}
              className={`w-full sm:w-auto px-6 py-3.5 rounded-2xl text-white font-black text-sm transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-[0.98] shrink-0 ${
                isEventSoldOut
                  ? "bg-gray-500 hover:bg-gray-600 dark:bg-gray-700"
                  : "bg-gradient-to-r from-[#881337] via-[#9F1239] to-[#D9383A] hover:from-[#70102D] hover:to-[#B91C1C] shadow-[0_8px_20px_rgba(136,19,55,0.35)]"
              }`}
            >
              <ShoppingCart className="w-4 h-4 stroke-[2.5]" />
              <span>
                {isEventSoldOut ? "Agotado por el momento" : `Aprovechar Promoción • $${grandTotal.toLocaleString("es-CO")}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PersonalizarEventoModal;

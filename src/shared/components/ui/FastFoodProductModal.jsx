import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  X,
  Plus,
  Minus,
  ShoppingCart,
  Zap,
  Star,
  Clock,
  Utensils,
  ShieldCheck,
  Flame,
  ChefHat,
  Sliders,
  Sparkles,
  Layers,
  FileText,
  Info,
  Check,
  MessageSquare,
  ThumbsUp,
  Award,
  Send,
  User as UserIcon,
  UtensilsCrossed,
  Lock,
  AlertCircle,
  Globe,
  Pencil,
  Trash2,
  ArrowUpRight
} from "lucide-react";
import { getProductEmoji, getAdditionEmoji, stripEmojis, isDummyOrBaseVariant, parseEventoInsumos, formatEventoToppingsText } from "@/shared/utils/foodEmojiUtils";
import { isVariantActive, isVariantFromEvent } from "@/shared/utils/productVariantUtils";
import { classifyVariantCategory, classifyVariantIngredientStatus, summarizeVariantExtras, buildVariantChangesSummary } from "@/features/ventas/utils/variantFichaUtils";
import ProductVariantInspector from "@/shared/components/ui/ProductVariantInspector";
import QuantityStepperInput, { AdicionAvatar } from "@/shared/components/ui/QuantityStepperInput";
import { is2x1PromoEvent, getOrderableStockLimit, buildStockLimitMessage } from "@/shared/utils/stockLimitUtils";
import {
  getItemStockBucketKey,
  getBucketReservedUnitsInCart,
  getDrinkRemainingStock,
  resolveComboDrinkConfig
} from "@/shared/utils/comboDrinkUtils";
import { computeLiveAvailableStock } from "@/shared/utils/sharedInventoryUtils";
import { getOptimizedImageUrl } from "@/shared/utils/imageUtils";
import {
  resolveAdicionUnitMeta,
  resolveAdicionMaxPortions,
  getAdicionQuantityInCart,
  resolveDrinkUnitBadge,
  resolveValidAdicionImage,
  resolveAdicionCulinaryLimit,
  resolveDishTotalAdicionesCap,
  computeEffectiveAdicionMaxPerDish
} from "@/shared/utils/adicionUtils";
import { FoodIcon, FoodIconBadge, EventoToppingsCard, EventoTag } from "@/shared/components/ui/FoodIcon";
import { EVENT_UI_THEME, formatTipoEvento, resolveSameEventTypeProducts } from "@/shared/utils/eventoUtils";
import { apiClient } from "@/shared/api/apiClient";
import { useNotifications } from "@/shared/hooks/useNotifications";
import { fichasTecnicasService } from "@/features/fichas-tecnicas/servicios/fichasTecnicasService";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { useCart } from "@/shared/context/CartContext";
import { isEventActiveInColombia, evaluateEventVigencia } from "@/shared/utils/dateUtils";
import {
  isPureDrinkSizeVariant,
  parseDrinkSizeSpec,
  detectDrinkProfile,
  normalizeDrinkFormulaKey,
  getDrinkBottleImageForProfile,
  resolveActiveDrinkContext,
  buildDrinkSizeOptions,
  buildDrinkDisplayDescription,
  detectDrinkSizeIdFromItem,
  buildExclusiveDrinkSizeNotice
} from "@/shared/utils/drinkVariantUtils";
import {
  analyzeKitchenObservation,
  extractAllDishInsumosForValidation,
  mergeRemovedIngredientNames
} from "@/shared/utils/observationInsumoUtils";
import postobonUvaImg from "@/shared/assets/drinks/postobon_uva.webp";
import postobonNaranjaImg from "@/shared/assets/drinks/postobon_naranja.webp";

export const getAdicionDisplayImage = (ad) => {
  return resolveValidAdicionImage(ad);
};

export const OFFICIAL_DRINK_IMAGES = {
  coca_cola: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135864/hynoiytmhuddsnatwcxz.png",
  coca_cola_light: "/images/drinks/coca_cola_light_400ml.png",
  manzana: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135903/lhmojjdrn1bzp3dsz47f.png",
  pepsi: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790135953/upv7fsv9osr2f7ap6cbn.png",
  colombiana: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png",
  sprite: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790136141/cpxa3npdfd0lyxjizicy.png",
  quatro: "/images/drinks/quatro_400ml.png",
  agua: "https://res.cloudinary.com/dckwtknmq/image/upload/v1789342838/pj5qlfpmxeddkkmjauyw.png",
  uva: "https://res.cloudinary.com/dckwtknmq/image/upload/v1790137310/fxidthj8xu1nuvp0khfo.png",
  naranja: "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png"
};

export const resolveDrinkImage = (item) => {
  if (!item) return OFFICIAL_DRINK_IMAGES.coca_cola;
  if (typeof item.imagen === "string" && (item.imagen.startsWith("http") || item.imagen.startsWith("/images/"))) {
    return item.imagen;
  }
  const name = String(item.nombre || item || "").toLowerCase();
  if (name.includes("coca") && (name.includes("sin az") || name.includes("light") || name.includes("zero"))) {
    return OFFICIAL_DRINK_IMAGES.coca_cola_light;
  }
  if (name.includes("coca")) return OFFICIAL_DRINK_IMAGES.coca_cola;
  if (name.includes("manzana")) return OFFICIAL_DRINK_IMAGES.manzana;
  if (name.includes("pepsi")) return OFFICIAL_DRINK_IMAGES.pepsi;
  if (name.includes("colombiana")) return OFFICIAL_DRINK_IMAGES.colombiana;
  if (name.includes("sprite")) return OFFICIAL_DRINK_IMAGES.sprite;
  if (name.includes("quatro") || name.includes("cuatro")) return OFFICIAL_DRINK_IMAGES.quatro;
  if (name.includes("agua") || name.includes("cristal")) return OFFICIAL_DRINK_IMAGES.agua;
  if (name.includes("uva")) return OFFICIAL_DRINK_IMAGES.uva;
  if (name.includes("naranja")) return OFFICIAL_DRINK_IMAGES.naranja;
  return OFFICIAL_DRINK_IMAGES.coca_cola;
};

export const isDrinkProduct = (item) => {
  if (!item) return false;
  const catId = Number(item.idCategoriaProducto !== undefined ? item.idCategoriaProducto : item.categoria);
  const catName = String(item.categoriaNombre || item.categoria?.nombre || (typeof item.categoria === "string" ? item.categoria : "") || "").toLowerCase();
  const name = String(item.nombre || "").toLowerCase();
  const tipo = String(item.tipo || "").toLowerCase();

  // EXCLUSIÓN ESTRICTA: Platos fuertes, combos, hamburguesas, perros y papas NUNCA son bebidas simples
  if (
    catId === 1 || // Hamburguesas
    catId === 2 || // Perros Calientes
    catId === 3 || // Salchipapas Gourmet
    catId === 5 || // Combos
    catName.includes("hamburguesa") ||
    catName.includes("combo") ||
    catName.includes("perro") ||
    catName.includes("salchipapa") ||
    catName.includes("acompañamiento") ||
    name.includes("hamburguesa") ||
    name.includes("burger") ||
    name.includes("combo") ||
    name.includes("perro") ||
    name.includes("salchipapa") ||
    name.includes("papas con") ||
    tipo === "combo" ||
    tipo === "plato fuerte"
  ) {
    return false;
  }

  return (
    catId === 4 ||
    tipo === "bebida" ||
    catName.includes("bebida") ||
    catName.includes("gaseosa") ||
    catName.includes("refresco") ||
    name.includes("gaseosa") ||
    name.includes("coca-cola") ||
    name.includes("coca cola") ||
    name.includes("postobón") ||
    name.includes("postobon") ||
    name.includes("pepsi") ||
    name.includes("colombiana") ||
    name.includes("sprite") ||
    name.includes("cuatro") ||
    name.includes("agua cristal") ||
    name.includes("cristal sin gas") ||
    name.includes("h2oh") ||
    name.includes("mr tea")
  );
};

export const getDrinkBrandMeta = (name = "") => {
  const n = String(name).toLowerCase();
  if ((n.includes("coca") || n.includes("cola")) && (n.includes("light") || n.includes("sin az") || n.includes("zero") || n.includes("cero"))) {
    return { color: "#1F2937", badge: "0% Azúcar", badgeColor: "bg-black text-white border border-gray-700", marca: "The Coca-Cola Company" };
  }
  if (n.includes("coca") || n.includes("cola")) {
    return { color: "#E61C24", badge: "Sabor Original", badgeColor: "bg-red-600 text-white", marca: "The Coca-Cola Company" };
  }
  if (n.includes("pepsi") && (n.includes("light") || n.includes("black") || n.includes("zero") || n.includes("cero"))) {
    return { color: "#0F172A", badge: "0% Azúcar", badgeColor: "bg-gray-900 text-cyan-400 border border-cyan-500/40", marca: "PepsiCo" };
  }
  if (n.includes("pepsi")) {
    return { color: "#004B93", badge: "Pepsi Regular", badgeColor: "bg-blue-700 text-white", marca: "PepsiCo" };
  }
  if (n.includes("uva")) {
    return { color: "#7B1FA2", badge: "Uva Dulce", badgeColor: "bg-purple-600 text-white", marca: "Postobón" };
  }
  if (n.includes("naranja")) {
    return { color: "#FF6D00", badge: "Cítrica", badgeColor: "bg-orange-500 text-white", marca: "Postobón" };
  }
  if (n.includes("manzana")) {
    return { color: "#E11D48", badge: "Rosada", badgeColor: "bg-rose-500 text-white", marca: "Postobón" };
  }
  if (n.includes("colombiana")) {
    return { color: "#EA580C", badge: "La Nuestra", badgeColor: "bg-amber-600 text-white", marca: "Postobón" };
  }
  if (n.includes("sprite")) {
    return { color: "#2f7f5d", badge: "Lima-Limón", badgeColor: "bg-emerald-600 text-white", marca: "The Coca-Cola Company" };
  }
  if (n.includes("cuatro") || n.includes("quatro") || n.includes("toronja")) {
    return { color: "#9f6d26", badge: "Toronja", badgeColor: "bg-amber-600 text-white", marca: "The Coca-Cola Company" };
  }
  if (n.includes("cristal") || n.includes("agua")) {
    return { color: "#0284C7", badge: "100% Pura", badgeColor: "bg-sky-600 text-white", marca: "Postobón" };
  }
  return { color: "#d2414c", badge: "Refrescante", badgeColor: "bg-red-500 text-white", marca: "Bebida Chazin" };
};

export const isWaterProduct = (item) => {
  if (!item) return false;
  const name = String(item.nombre || "").toLowerCase();
  const desc = String(item.descripcion || "").toLowerCase();
  return (
    name.includes("agua") ||
    name.includes("cristal") ||
    desc.includes("agua pura") ||
    desc.includes("agua cristal")
  );
};

export const hasDrinkSizes = (item) => {
  if (!item || !isDrinkProduct(item)) return false;
  if (Array.isArray(item.variantes)) {
    return item.variantes.some((v) => isVariantActive(v) && isPureDrinkSizeVariant(v, item));
  }
  return false;
};

export const STANDARD_DRINK_SIZES = [
  {
    id: "400ml",
    sizeKey: "400",
    label: "400 ml",
    title: "Botella 400 ml",
    tag: "Personal",
    porciones: "1 porción (400ml)",
    subtext: "Personal • 400 ml bien fría",
    defaultPostobonPrice: 4000,
    defaultPremiumPrice: 4500
  },
  {
    id: "1.5L",
    sizeKey: "1.5",
    label: "1.5 Litros",
    title: "Botella 1.5 Litros",
    tag: "Familiar",
    porciones: "4 a 5 vasos (1.5L)",
    subtext: "Familiar • 1.5 L para compartir",
    defaultPostobonPrice: 8500,
    defaultPremiumPrice: 9500
  },
  {
    id: "2.5L",
    sizeKey: "2.5",
    label: "2.5 Litros",
    title: "Mega Botella 2.5 Litros",
    tag: "Mega Familiar",
    porciones: "7 a 8 vasos (2.5L)",
    subtext: "Mega familiar • 2.5 L máximo ahorro",
    defaultPostobonPrice: 12000,
    defaultPremiumPrice: 13500
  }
];

export const getDrinkBottleImage = (sizeId, prod, activeFlavorOrVariant = null, isDiet = false) => {
  const variantName = activeFlavorOrVariant
    ? (typeof activeFlavorOrVariant === "string"
        ? activeFlavorOrVariant.toLowerCase()
        : String(activeFlavorOrVariant.nombre || activeFlavorOrVariant.title || activeFlavorOrVariant.id || "").toLowerCase())
    : "";

  const prodName = String(prod?.nombre || "").toLowerCase();

  const isExplicitlyRegular =
    variantName.includes("con az") ||
    variantName.includes("con azúcar") ||
    variantName.includes("con azucar") ||
    variantName.includes("original") ||
    variantName.includes("regular");

  let dietActive = false;
  if (!isExplicitlyRegular) {
    if (isDiet) {
      dietActive = true;
    } else if (variantName.includes("light") || variantName.includes("sin az") || variantName.includes("zero") || variantName.includes("black")) {
      dietActive = true;
    } else if (prodName.includes("light") || prodName.includes("sin az") || prodName.includes("zero") || prodName.includes("cero")) {
      dietActive = true;
    }
  }

  const hasExplicitFlavor =
    variantName.includes("uva") ||
    variantName.includes("naranja") ||
    variantName.includes("colombiana") ||
    variantName.includes("manzana") ||
    variantName.includes("sprite") ||
    variantName.includes("cuatro") ||
    variantName.includes("quatro") ||
    variantName.includes("pepsi");

  const hasUva = variantName.includes("uva") || (prodName.includes("uva") && !hasExplicitFlavor);
  const hasNaranja = variantName.includes("naranja") || (prodName.includes("naranja") && !hasExplicitFlavor);
  const hasColombiana = variantName.includes("colombiana") || (prodName.includes("colombiana") && !hasExplicitFlavor);
  const hasManzana = variantName.includes("manzana") || (prodName.includes("manzana") && !hasExplicitFlavor);
  const hasCoca = (variantName.includes("coca") || prodName.includes("coca")) && !hasUva && !hasNaranja && !hasColombiana && !hasManzana && !variantName.includes("pepsi") && !variantName.includes("sprite") && !variantName.includes("cuatro") && !variantName.includes("quatro");
  const hasPepsi = (variantName.includes("pepsi") || prodName.includes("pepsi")) && !hasUva && !hasNaranja && !hasColombiana && !hasManzana && !variantName.includes("coca") && !variantName.includes("sprite") && !variantName.includes("cuatro");
  const hasSprite = variantName.includes("sprite") || (prodName.includes("sprite") && !hasExplicitFlavor);
  const hasQuatro = variantName.includes("cuatro") || variantName.includes("quatro") || ((prodName.includes("cuatro") || prodName.includes("quatro")) && !hasExplicitFlavor);

  if (sizeId === "400ml") {
    if (hasUva) return "/images/drinks/uva_postobon-removebg-preview.png";
    if (hasNaranja) return "/images/drinks/images__Gaseosa_naranja_-removebg-preview.png";
    if (hasColombiana) return "https://res.cloudinary.com/dckwtknmq/image/upload/v1789001495/qy8wy9igmgb0wppnjavw.png";
    if (hasManzana) return "/images/drinks/manzana_400ml-removebg-preview.png";
    if (hasCoca) {
      if (dietActive) return "/images/drinks/coca_cola_light_400ml.png";
      return OFFICIAL_DRINK_IMAGES.coca_cola;
    }
    if (hasPepsi) {
      if (dietActive) return "/images/drinks/pepsi_light-removebg-preview.png";
      return "/images/drinks/pepsi_400ml-removebg-preview.png";
    }
    if (hasSprite) return "/images/drinks/sprite-removebg-preview.png";
    if (hasQuatro) return "/images/drinks/quatro_400ml.png";
    return (typeof activeFlavorOrVariant === "object" && activeFlavorOrVariant?.imagen) || prod?.imagen || "/images/drinks/uva_postobon-removebg-preview.png";
  }

  if (sizeId === "1.5L") {
    if (hasUva) return "/images/drinks/bebida-uva-1500ml_00-600x600-removebg-preview.png";
    if (hasNaranja) return "/images/drinks/naranga_1.5-removebg-preview.png";
    if (hasColombiana) return "/images/drinks/colombiana_1.5_L-removebg-preview.png";
    if (hasManzana) return "/images/drinks/manzana_1.5_L-removebg-preview.png";
    if (hasCoca) {
      if (dietActive) return "/images/drinks/coca_cola_zero_1.5L.jpg";
      return "/images/drinks/coca_cola_1.5-LITROS-removebg-preview.png";
    }
    if (hasPepsi) return "/images/drinks/pepsi_1.5-removebg-preview.png";
    if (hasSprite) return "/images/drinks/komx_mx_sprite_15.webp";
    if (hasQuatro) return "/images/drinks/gaseosa-quatro-15-lt-removebg-preview.png";
    return "/images/drinks/manzana_1.5_L-removebg-preview.png";
  }

  if (sizeId === "2.5L") {
    if (hasUva) return "/images/drinks/Uva_mega-removebg-preview.png";
    if (hasNaranja) return "/images/drinks/postob_n_naranja_2.5l_1_-removebg-preview.png";
    if (hasColombiana) return "/images/drinks/colombiana_pet_2.5l-removebg-preview.png";
    if (hasManzana) return "/images/drinks/Manzana-Super-Gigante-25-Litros-223182_a-removebg-preview.png";
    if (hasCoca) {
      if (dietActive) return "/images/drinks/coca_cola_zero_2.5L.jpg";
      return "/images/drinks/mega_coca_cola-removebg-preview.png";
    }
    if (hasPepsi) return "/images/drinks/mega_pepsi-removebg-preview.png";
    if (hasSprite) return "/images/drinks/spr-limalimo-nor-pet-2.5l-removebg-preview.png";
    if (hasQuatro) return "/images/drinks/quatro_mega-removebg-preview.png";
    return "/images/drinks/Manzana-Super-Gigante-25-Litros-223182_a-removebg-preview.png";
  }

  return prod?.imagen || "/images/drinks/manzana_400ml-removebg-preview.png";
};

export const SODA_FLAVORS = [
  { id: "coca-cola", nombre: "Coca-Cola Original", color: "#E61C24" },
  { id: "coca-cola-light", nombre: "Coca-Cola Light", color: "#C0C0C0" },
  { id: "manzana-postobon", nombre: "Manzana Postobón", color: "#E11D48" },
  { id: "uva-postobon", nombre: "Uva Postobón", color: "#7B1FA2" },
  { id: "naranja-postobon", nombre: "Naranja Postobón", color: "#FF6D00" },
  { id: "colombiana-postobon", nombre: "Colombiana Postobón", color: "#EA580C" },
  { id: "pepsi", nombre: "Pepsi", color: "#004B93" },
  { id: "pepsi-light", nombre: "Pepsi Light", color: "#0F172A" },
  { id: "sprite", nombre: "Sprite", color: "#2f7f5d" },
  { id: "cuatro", nombre: "Quatro Toronja", color: "#9f6d26" },
  { id: "agua-cristal", nombre: "Agua Cristal", color: "#0284C7" }
];

export const detectDefaultFlavor = (prod) => {
  if (!prod) return SODA_FLAVORS[0];
  const name = String(prod.nombre || "").toLowerCase();
  if (name.includes("uva")) return SODA_FLAVORS.find((f) => f.id === "uva-postobon") || SODA_FLAVORS[3];
  if (name.includes("naranja")) return SODA_FLAVORS.find((f) => f.id === "naranja-postobon") || SODA_FLAVORS[4];
  if (name.includes("manzana")) return SODA_FLAVORS.find((f) => f.id === "manzana-postobon") || SODA_FLAVORS[2];
  if (name.includes("colombiana")) return SODA_FLAVORS.find((f) => f.id === "colombiana-postobon") || SODA_FLAVORS[5];
  if (name.includes("pepsi") && (name.includes("light") || name.includes("black") || name.includes("zero"))) {
    return SODA_FLAVORS.find((f) => f.id === "pepsi-light") || SODA_FLAVORS[7];
  }
  if (name.includes("pepsi")) return SODA_FLAVORS.find((f) => f.id === "pepsi") || SODA_FLAVORS[6];
  if (name.includes("sprite")) return SODA_FLAVORS.find((f) => f.id === "sprite") || SODA_FLAVORS[8];
  if (name.includes("cuatro")) return SODA_FLAVORS.find((f) => f.id === "cuatro") || SODA_FLAVORS[9];
  if (name.includes("agua") || name.includes("cristal")) return SODA_FLAVORS.find((f) => f.id === "agua-cristal") || SODA_FLAVORS[10];
  if (name.includes("light") || name.includes("zero") || name.includes("sin azucar")) {
    return SODA_FLAVORS.find((f) => f.id === "coca-cola-light") || SODA_FLAVORS[1];
  }
  return SODA_FLAVORS[0];
};

export const isPostobonDrinkProduct = (item) => {
  if (!item) return false;
  const name = String(item.nombre || "").toLowerCase();
  const desc = String(item.descripcion || "").toLowerCase();
  return (
    name.includes("postob") ||
    name.includes("colombiana") ||
    name.includes("manzana") ||
    name.includes("uva") ||
    name.includes("naranja") ||
    desc.includes("postob")
  );
};

export const detectDefaultDrinkSize = (prod) => {
  if (!prod) return "400ml";
  const fallback = isWaterProduct(prod) ? "600ml" : "400ml";
  return parseDrinkSizeSpec(prod?.nombre, fallback).id;
};

import { isEssentialIngredient } from "@/shared/utils/ingredientUtils";
export { isEssentialIngredient };

export const resolveInsumoPersonalizable = (detalleOrInsumo, producto = null) => {
  const rawName = String(
    detalleOrInsumo?.insumo?.nombre ||
    detalleOrInsumo?.nombreInsumo ||
    detalleOrInsumo?.nombre ||
    detalleOrInsumo ||
    ""
  ).trim();

  if (!rawName) return null;
  const n = rawName.toLowerCase();

  // Excluir bebidas o líquidos envasados si vienen en el combo de la ficha
  if (
    n.includes("gaseosa") ||
    n.includes("bebida") ||
    n.includes("refresco") ||
    n.includes("postob") ||
    n.includes("coca") ||
    n.includes("pepsi") ||
    n.includes("sprite") ||
    n.includes("quatro") ||
    n.includes("agua cristal") ||
    n.includes("jugo")
  ) {
    return null;
  }

  // Mapeo semántico de icono vectorial FoodIcon (vegetales e ingredientes frescos primero)
  let icono = "kitchen";
  if (n.includes("lechuga") || n.includes("lettuce")) icono = "lettuce";
  else if (n.includes("suero") || n.includes("suero costeño") || n.includes("suero costeno")) icono = "suero_costeno";
  else if (n.includes("tomate") || n.includes("tomato")) icono = "tomato";
  else if (n.includes("cebolla") || n.includes("onion")) icono = "onion";
  else if (n.includes("salsa de queso") || n.includes("salsa queso") || (n.includes("salsa") && (n.includes("queso") || n.includes("cheddar")))) icono = "salsa_queso";
  else if (n.includes("queso") || n.includes("cheddar") || n.includes("mozzarella") || n.includes("costeño") || n.includes("costeno")) icono = "cheese";
  else if (n.includes("tocineta") || n.includes("bacon") || n.includes("tocino")) icono = "bacon";
  else if (n.includes("aguacate") || n.includes("guacamole") || n.includes("avocado")) icono = "avocado";
  else if (n.includes("jalapeño") || n.includes("jalapeno") || n.includes("chile") || n.includes("picante") || n.includes("pepper")) icono = "pepper";
  else if (n.includes("champiñon") || n.includes("champinon") || n.includes("hongo") || n.includes("mushroom")) icono = "mushroom";
  else if (n.includes("carne") || n.includes("hamburguesa") || n.includes("de res") || /\bres\b/.test(n) || n.includes("patty") || n.includes("beef")) icono = "meat";
  else if (n.includes("pollo") || n.includes("pechuga") || n.includes("alitas") || n.includes("chicken")) icono = "chicken";
  else if (n.includes("salchicha") || n.includes("chorizo") || n.includes("butifarra") || n.includes("sausage")) icono = "sausage";
  else if (n.includes("papa") || n.includes("ripio") || n.includes("francesa") || n.includes("fries")) icono = "fries";
  else if (n.includes("pan") || n.includes("brioche") || n.includes("bread")) icono = "bread";
  else if (n.includes("salsa") || n.includes("mayonesa") || n.includes("tartara") || n.includes("tártara") || n.includes("bbq") || n.includes("mostaza") || n.includes("ketchup")) icono = "sauce";
  else if (n.includes("huevo") || n.includes("codorniz") || n.includes("egg")) icono = "egg";
  else if (n.includes("maiz") || n.includes("maíz") || n.includes("choclo")) icono = "salad";
  else if (n.includes("pepinillo")) icono = "salad";
  else if (n.includes("zanahoria") || n.includes("carrot")) icono = "carrot";

  // ID único normalizado
  const cleanId = rawName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");

  const isEssential = isEssentialIngredient(rawName, producto);

  return {
    id: cleanId,
    nombre: rawName,
    icono,
    esencial: isEssential
  };
};

export const extractPersonalizables = (producto, ficha, selectedVariant = null) => {
  if (!producto || isDrinkProduct(producto)) return [];
  const catName = String(producto.categoria || producto.categoriaNombre || "").toLowerCase();
  if (catName.includes("bebida") || catName.includes("gaseosa") || String(producto.nombre || "").toLowerCase().includes("gaseosa")) {
    return [];
  }

  const varFichaDetalles =
    Array.isArray(selectedVariant?.fichaTecnica?.detalles) && selectedVariant.fichaTecnica.detalles.length > 0
      ? selectedVariant.fichaTecnica.detalles
      : null;
  let detalles = varFichaDetalles
    ? [...varFichaDetalles]
    : (ficha?.detalles ? [...ficha.detalles] : (ficha?.insumos ? [...ficha.insumos] : []));
  const varDeltas = varFichaDetalles ? [] : (selectedVariant?.insumosModificados || []);

  if (varDeltas && varDeltas.length > 0) {
    for (const delta of varDeltas) {
      const accion = String(delta.tipoAccion || "AGREGAR").toUpperCase();
      if (accion === "AGREGAR") {
        detalles.push({
          idInsumo: delta.idInsumo,
          nombre: delta.insumo?.nombre || `Insumo #${delta.idInsumo}`,
          insumo: delta.insumo || { idInsumo: delta.idInsumo, nombre: delta.insumo?.nombre }
        });
      } else if (accion === "REEMPLAZAR") {
        if (delta.idInsumoReemplazado) {
          detalles = detalles.filter(d => Number(d.idInsumo || d.insumo?.idInsumo) !== Number(delta.idInsumoReemplazado));
        }
        detalles.push({
          idInsumo: delta.idInsumo,
          nombre: delta.insumo?.nombre || `Insumo #${delta.idInsumo}`,
          insumo: delta.insumo || { idInsumo: delta.idInsumo, nombre: delta.insumo?.nombre }
        });
      } else if (accion === "QUITAR") {
        detalles = detalles.filter(d => Number(d.idInsumo || d.insumo?.idInsumo) !== Number(delta.idInsumo));
      }
    }
  }

  const items = [];
  const seenNames = new Set();

  // 1. EXTRAER DIRECTAMENTE DE LA FICHA TÉCNICA (DETALLES CON INSUMOS REALES)
  const baseDetallesRef = ficha?.detalles || ficha?.insumos || [];
  const variantDeltasAll = selectedVariant?.insumosModificados || [];

  if (detalles && Array.isArray(detalles) && detalles.length > 0) {
    for (const d of detalles) {
      const item = resolveInsumoPersonalizable(d, producto);
      if (item && !seenNames.has(item.nombre.toLowerCase())) {
        seenNames.add(item.nombre.toLowerCase());
        const variantStatus = (selectedVariant && !selectedVariant.esOriginal)
          ? classifyVariantIngredientStatus(d, baseDetallesRef, variantDeltasAll, false)
          : null;
        items.push({
          ...item,
          variantStatus: variantStatus?.isExtra ? variantStatus : null
        });
      }
    }
  }

  // 2. EXTRAER DE FICHA.INGREDIENTES (SI EXISTE ARRAY DE INGREDIENTES)
  if (items.length === 0 && ficha?.ingredientes && Array.isArray(ficha.ingredientes) && ficha.ingredientes.length > 0) {
    for (const s of ficha.ingredientes) {
      const item = resolveInsumoPersonalizable(s, producto);
      if (item && !seenNames.has(item.nombre.toLowerCase())) {
        seenNames.add(item.nombre.toLowerCase());
        items.push(item);
      }
    }
  }

  // Retornar exclusivamente los insumos reales de la Ficha Técnica en base de datos
  return items;
};

const QUICK_KITCHEN_TAGS = [
  "Salsas aparte",
  "Bien cocido/a",
  "Término medio",
  "Sin sal adicional",
  "Poco picante",
  "Servir caliente"
];

const QUICK_DRINK_TAGS = [
  "Con hielo",
  "Sin hielo",
  "Con pitillo / pajilla",
  "Vaso adicional",
  "Sin azúcar"
];

function formatFechaRelativa(dateStr) {
  if (!dateStr) return "Reciente";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("es-CO", { day: "numeric", month: "short" });
  } catch {
    return "Reciente";
  }
}

export const resolveNutritionalSpecs = (producto, ficha) => {
  const prodName = String(producto?.nombre || ficha?.producto?.nombre || "").toLowerCase();
  const catName = String(producto?.categoriaNombre || producto?.categoria?.nombre || (typeof producto?.categoria === 'string' ? producto.categoria : '') || "").toLowerCase();
  const infoNut = String(ficha?.informacionNutricional || "");
  const rendText = String(ficha?.rendimiento || "");

  // 1. Resolver Rendimiento
  let rendimiento = ficha?.rendimiento;
  if (!rendimiento || rendimiento === "1 porción") {
    if (prodName.includes("agua") || prodName.includes("gaseosa") || prodName.includes("coca") || prodName.includes("pepsi") || prodName.includes("postob") || catName.includes("bebida")) {
      rendimiento = prodName.includes("600ml") ? "1 porción (600ml)" : "1 porción (400ml)";
    } else if (prodName.includes("combo")) {
      rendimiento = "2 personas (1.6 kg combo)";
    } else if (prodName.includes("salchipapa")) {
      rendimiento = "1 porción generosa (560g)";
    } else if (prodName.includes("doble")) {
      rendimiento = "1 porción grande (540g)";
    } else if (prodName.includes("trufada") || prodName.includes("fest")) {
      rendimiento = "1 hamburguesa gourmet (430g)";
    } else if (prodName.includes("espiral")) {
      rendimiento = "1 porción espiral (200g)";
    } else if (prodName.includes("casco") || prodName.includes("corral")) {
      rendimiento = prodName.includes("grande") ? "1 porción grande (240g)" : "1 porción mediana (160g)";
    } else if (prodName.includes("francesa")) {
      rendimiento = "1 porción (150g)";
    } else {
      rendimiento = rendimiento || "1 porción";
    }
  }

  // 2. Resolver Peso
  let peso = ficha?.peso;
  if (!peso || peso === "350g") {
    const rendMatch = rendText.match(/\((\d+(?:\.\d+)?\s*(?:g|kg|ml|oz|l))/i);
    if (rendMatch) {
      peso = rendMatch[1].trim();
    } else if (prodName.includes("agua")) {
      peso = prodName.includes("600ml") ? "600ml" : "500ml";
    } else if (prodName.includes("gaseosa") || prodName.includes("coca") || prodName.includes("pepsi") || prodName.includes("postob") || prodName.includes("sprite") || prodName.includes("quatro") || catName.includes("bebida")) {
      peso = "400ml";
    } else if (prodName.includes("chili")) {
      peso = prodName.includes("bebida") ? "720g (combo)" : "320g";
    } else if (prodName.includes("tocineta") && prodName.includes("papa")) {
      peso = prodName.includes("bebida") ? "700g (combo)" : "300g";
    } else if (prodName.includes("doble")) {
      peso = "540g";
    } else if (prodName.includes("trufada") || prodName.includes("fest")) {
      peso = "430g";
    } else if (prodName.includes("pollo")) {
      peso = "380g";
    } else if (prodName.includes("salchipapa")) {
      peso = "560g";
    } else if (prodName.includes("perro suizo")) {
      peso = "340g";
    } else if (prodName.includes("perro")) {
      peso = "290g";
    } else if (prodName.includes("combo")) {
      peso = "1.6 kg";
    } else if (prodName.includes("espiral")) {
      peso = "200g";
    } else if (prodName.includes("casco") || prodName.includes("corral")) {
      peso = prodName.includes("grande") ? "240g" : "160g";
    } else if (prodName.includes("francesa")) {
      peso = "150g";
    } else if (ficha?.peso) {
      peso = ficha.peso;
    } else {
      peso = "350g";
    }
  }

  // 3. Resolver Calorías
  let calorias = ficha?.calorias;
  if (!calorias || calorias === "~650 kcal" || calorias === "650 kcal") {
    const calMatch = infoNut.match(/(?:calorías|calorias|cal)\s*[:~]?\s*([~]?\s*\d+\s*(?:kcal|cal)?)/i);
    if (calMatch) {
      let val = calMatch[1].trim();
      if (!val.toLowerCase().includes("kcal")) val += " kcal";
      calorias = val;
    } else if (prodName.includes("agua") || prodName.includes("sin azúcar") || prodName.includes("light") || prodName.includes("zero")) {
      calorias = "0 kcal";
    } else if (prodName.includes("gaseosa") || prodName.includes("coca") || prodName.includes("pepsi") || prodName.includes("postob") || prodName.includes("sprite") || prodName.includes("quatro") || catName.includes("bebida")) {
      calorias = "165 kcal";
    } else if (prodName.includes("doble")) {
      calorias = "~980 kcal";
    } else if (prodName.includes("trufada") || prodName.includes("fest")) {
      calorias = "~790 kcal";
    } else if (prodName.includes("combo")) {
      calorias = "~1800 kcal";
    } else if (prodName.includes("salchipapa")) {
      calorias = "~890 kcal";
    } else if (prodName.includes("pollo")) {
      calorias = "~720 kcal";
    } else if (prodName.includes("perro suizo")) {
      calorias = "~680 kcal";
    } else if (prodName.includes("perro")) {
      calorias = "~540 kcal";
    } else if (prodName.includes("chili")) {
      calorias = prodName.includes("bebida") ? "820 kcal" : "680 kcal";
    } else if (prodName.includes("tocineta") && prodName.includes("papa")) {
      calorias = prodName.includes("bebida") ? "830 kcal" : "690 kcal";
    } else if (prodName.includes("corral") || prodName.includes("casco")) {
      calorias = prodName.includes("grande") ? "430 kcal" : "300 kcal";
    } else if (prodName.includes("francesa")) {
      calorias = "380 kcal";
    } else if (ficha?.calorias) {
      calorias = ficha.calorias;
    } else {
      calorias = "~650 kcal";
    }
  }

  // 4. Resolver Tiempo de preparación
  let tiempoPrep = ficha?.tiempoPreparacion;
  if (!tiempoPrep) {
    if (prodName.includes("agua") || prodName.includes("gaseosa") || catName.includes("bebida")) {
      tiempoPrep = 1;
    } else if (prodName.includes("francesa") || prodName.includes("corral") || prodName.includes("casco")) {
      tiempoPrep = 6;
    } else if (prodName.includes("perro")) {
      tiempoPrep = 8;
    } else if (prodName.includes("combo")) {
      tiempoPrep = 14;
    } else {
      tiempoPrep = 10;
    }
  }

  return { peso, calorias, rendimiento, tiempoPrep };
};

export function FastFoodProductModal({
  isOpen,
  onClose,
  producto,
  ficha = null,
  productosList = [],
  fichasMap = null,
  allAdiciones = [],
  allBebidas = [],
  ratingsInfo = null,
  onOpenResenas = null,
  onReviewChanged = null,
  onConfirm,
  mode = "pos", // "pos" | "cliente"
  initialTab = "personalizar",
  asPage = false,
  editingCartItem = null,
  onSwitchProduct = null,
  externalCartItems = null
}) {
  const { warning } = useNotifications();
  const { user, isAuthenticated } = useAuth?.() || {};
  const isDrink = isDrinkProduct(producto);
  const initialDrinkHasPresentation = Boolean(
    isDrink &&
      (hasDrinkSizes(producto) ||
        (Array.isArray(producto?.variantes) &&
          producto.variantes.some((v) => isVariantActive(v) && !isDummyOrBaseVariant(v.nombre, producto?.nombre))))
  );

  // Modo Solo Lectura de Reseñas: En Punto de Venta Rápida (POS) y para roles Administrador (1) o Vendedor (2)
  const userRole = Number(user?.idRol || user?.rolId || user?.rol || 0);
  const isStaffRole = userRole === 1 || userRole === 2 || userRole === 3;
  const isPosMode = mode === "pos";
  const isReadOnlyReviews = isPosMode || isStaffRole;

  const [liveFicha, setLiveFicha] = useState(ficha);

  useEffect(() => {
    setLiveFicha(ficha);
  }, [ficha]);

  useEffect(() => {
    if (isOpen && producto && !isDrink) {
      const prodId = producto.id || producto.idProducto;
      if (prodId && (!liveFicha || !liveFicha.detalles || liveFicha.detalles.length === 0)) {
        fichasTecnicasService
          .getFichaByProducto(prodId)
          .then((f) => {
            if (f && (f.detalles || f.idFicha || f.idFichaTecnica || f.id || f.procedimiento)) setLiveFicha(f);
          })
          .catch((err) => {
            console.warn("Ficha técnica fetch error in modal:", err);
          });
      }
    }
  }, [isOpen, producto, isDrink, liveFicha]);

  const specs = useMemo(() => resolveNutritionalSpecs(producto, liveFicha), [producto, liveFicha]);
  const [activeTab, setActiveTab] = useState(() => {
    if (isDrink) return initialDrinkHasPresentation || isPosMode ? "presentacion" : "resenas";
    return initialTab || "personalizar";
  });
  const [quantity, setQuantity] = useState(1);
  const [stockLimitAlert, setStockLimitAlert] = useState(null);
  const stockAlertTimerRef = useRef(null);
  const [splitSingleUnit, setSplitSingleUnit] = useState(false);
  const [showAllSwitchCategories, setShowAllSwitchCategories] = useState(false);
  const [removedIngredients, setRemovedIngredients] = useState([]);
  const [selectedAdditions, setSelectedAdditions] = useState([]); // [{ idAdicion, nombre, precio, cantidad, imagen }]
  const [selectedDrinks, setSelectedDrinks] = useState([]); // [{ id, nombre, precio, cantidad, imagen }]
  const realVariants = useMemo(() => {
    if (Array.isArray(producto?.variantes) && producto.variantes.length > 0) {
      const visible = producto.variantes.filter(
        (v) => v && (isDummyOrBaseVariant(v.nombre, producto?.nombre) || isVariantActive(v))
      );
      if (visible.length > 0) {
        return visible.map((v) => ({
          idVariante: v.idVariante || v.id,
          idProducto: v.idProducto || producto?.id || producto?.idProducto,
          nombre: v.nombre,
          descripcion: v.descripcion || null,
          especificaciones: v.fichaTecnica?.especificaciones || v.especificaciones || null,
          precio: Number(v.precio || producto.precio || 0),
          imagen: v.imagen || null,
          estado: v.estado ?? 1,
          stock: v.stock !== undefined && v.stock !== null ? Number(v.stock) : undefined,
          agotado: Boolean(v.agotado),
          creadaPorEvento: isVariantFromEvent(v),
          idEvento: v.idEvento || v.eventoOrigen?.idEvento || null,
          eventoOrigen: v.eventoOrigen || null,
          fichaTecnica: v.fichaTecnica || null,
          insumosModificados: Array.isArray(v.insumosModificados) ? v.insumosModificados : []
        }));
      }
    }
    return [
      {
        idVariante: producto?.idVarianteBase || producto?.id || producto?.idProducto || 1,
        idProducto: producto?.id || producto?.idProducto || 1,
        nombre: producto?.nombre || "Estándar",
        descripcion: null,
        precio: Number(producto?.precio || 0),
        imagen: producto?.imagen || null,
        stock: producto?.stock !== undefined ? Number(producto.stock) : undefined,
        agotado: Boolean(producto?.agotado),
        esVarianteBase: true,
        insumosModificados: []
      }
    ];
  }, [producto]);

  // Opción base garantizada para productos de comida (siempre opción #1 / por defecto = producto padre)
  const defaultBaseFoodVariant = useMemo(() => {
    if (isDrink || !producto) return null;
    const vars = Array.isArray(producto?.variantes) ? producto.variantes : [];
    const baseVar = vars.find((v) => isDummyOrBaseVariant(v.nombre, producto?.nombre));
    return {
      idVariante: baseVar?.idVariante || baseVar?.id || producto?.idVarianteBase || "BASE",
      idProducto: producto?.id || producto?.idProducto,
      nombre: "Preparación Clásica / Estándar",
      descripcion: baseVar?.descripcion || "Receta tradicional con los ingredientes originales",
      especificaciones: liveFicha?.especificaciones || producto?.fichaTecnica?.especificaciones || "",
      precio: Number(producto?.precio || baseVar?.precio || 0),
      imagen: producto?.imagen || baseVar?.imagen || null,
      stock: producto?.stock !== undefined && producto?.stock !== null ? Number(producto.stock) : undefined,
      agotado: Boolean(producto?.agotado || (producto?.stock !== undefined && producto?.stock !== null && Number(producto.stock) <= 0)),
      esOriginal: true,
      esVarianteBase: true,
      insumosModificados: []
    };
  }, [isDrink, producto, liveFicha]);

  // Variantes de fórmula/preparación para platos de comida (hamburguesas, perros calientes, etc.)
  const foodVariants = useMemo(() => {
    if (isDrink) return [];
    const vars = Array.isArray(producto?.variantes) ? producto.variantes : [];
    const nonDummy = vars.filter((v) => !isDummyOrBaseVariant(v.nombre, producto?.nombre) && isVariantActive(v));
    if (nonDummy.length === 0) return [];

    const result = [defaultBaseFoodVariant].filter(Boolean);

    nonDummy.forEach((v) => {
      result.push({
        idVariante: v.idVariante || v.id,
        idProducto: v.idProducto || producto?.id || producto?.idProducto,
        nombre: v.nombre,
        descripcion: v.descripcion || "",
        especificaciones: v.fichaTecnica?.especificaciones || v.especificaciones || "",
        precio: Number(v.precio || producto?.precio || 0),
        imagen: typeof v.imagen === "string" && v.imagen.trim() ? v.imagen.trim() : null,
        esOriginal: false,
        esVarianteBase: false,
        estado: 1,
        stock: v.stock !== undefined && v.stock !== null ? Number(v.stock) : (producto?.stock !== undefined ? Number(producto.stock) : undefined),
        agotado: Boolean(v.agotado || (v.stock !== undefined && v.stock !== null && Number(v.stock) <= 0)),
        creadaPorEvento: isVariantFromEvent(v),
        idEvento: v.idEvento || v.eventoOrigen?.idEvento || null,
        eventoOrigen: v.eventoOrigen || null,
        fichaTecnica: v.fichaTecnica || null,
        insumosModificados: Array.isArray(v.insumosModificados) ? v.insumosModificados : []
      });
    });

    return result;
  }, [isDrink, producto, defaultBaseFoodVariant]);

  // Variantes de fórmula o sabor para bebidas (excluyendo tamaños puros como 1.5L, 2.5L)
  const drinkFormulaVariants = useMemo(() => {
    if (!isDrink || !producto) return [];

    const baseName = String(producto?.nombre || "").toLowerCase();
    const cleanBaseName = baseName.replace(/\s*\d+\s*ml/gi, "").trim();
    const isCoca = baseName.includes("coca");
    const isPepsi = baseName.includes("pepsi");

    // Excluir tamaños puros y variantes dummy/base del producto
    const nonSizeVariants = realVariants.filter(
      (v) =>
        !v.esVarianteBase &&
        !isDummyOrBaseVariant(v.nombre, producto?.nombre) &&
        !isPureDrinkSizeVariant(v, producto)
    );

    const distinctFlavorVariants = nonSizeVariants.filter((v) => {
      const vn = String(v.nombre || "").toLowerCase().replace(/\s*\d+\s*ml/gi, "").trim();
      if (!vn || vn === cleanBaseName || vn === baseName || vn === "estándar" || vn === "estandar") return false;
      return true;
    });

    if (distinctFlavorVariants.length === 0) return [];

    const baseProf = detectDrinkProfile(producto);
    const origPid = Number(producto?.id || producto?.idProducto || baseProf.canonicalProductId || 0);
    const origName = baseProf.baseTitle || producto?.nombre || "Sabor Original";
    const origImg =
      (typeof producto?.imagen === "string" && producto.imagen.trim()) ||
      getDrinkBottleImageForProfile("400ml", baseProf);

    const originalOption = {
      idVariante: `ORIG-${origPid}`,
      idProducto: origPid,
      nombre: origName,
      esOriginal: true,
      esVarianteBase: true,
      precio: Number(producto?.precio || 0),
      stock: producto?.stock !== undefined ? Number(producto.stock) : undefined,
      agotado: Boolean(producto?.agotado),
      imagen: origImg
    };

    // Agrupar variantes de la misma fórmula/sabor (ej. si existe "Sin Azúcar 400ml" y "Sin Azúcar 1.5L")
    // conservando la presentación más pequeña como representante de la fórmula.
    const groupedFormulaMap = new Map();
    for (const v of distinctFlavorVariants) {
      const fKey = normalizeDrinkFormulaKey(producto, v);
      const spec = parseDrinkSizeSpec(v.nombre || producto?.nombre, "400ml");
      const existing = groupedFormulaMap.get(fKey);
      if (!existing || (spec.sortMl || 0) < (existing.sortMl || 0)) {
        groupedFormulaMap.set(fKey, { variant: v, sortMl: spec.sortMl || 0 });
      }
    }
    const deduplicatedFlavorVariants = Array.from(groupedFormulaMap.values()).map((entry) => entry.variant);

    const customFlavorVars = deduplicatedFlavorVariants.map((v) => {
      const varProf = detectDrinkProfile(producto, v);
      const vn = String(v.nombre || "").toLowerCase();
      let cleanDisplayName = varProf.baseTitle || v.nombre;

      if (isCoca && !varProf.isDiet && (vn.includes("con az") || vn.includes("azucar") || vn.includes("azúcar"))) {
        cleanDisplayName = "Coca-Cola Original (Con Azúcar)";
      } else if (isPepsi && varProf.isDiet) {
        cleanDisplayName = "Pepsi Light / Black";
      }

      const targetPid = Number(
        varProf.canonicalProductId || v.idProducto || origPid
      );
      const siblingProd = Array.isArray(productosList)
        ? productosList.find((p) => Number(p?.id || p?.idProducto) === targetPid)
        : null;
      const isDistinctSibling = Boolean(siblingProd && targetPid !== origPid);
      const uploadedCustomImg = typeof v.imagen === "string" && v.imagen.trim() ? v.imagen.trim() : null;
      const thumbImg =
        (isDistinctSibling && typeof siblingProd?.imagen === "string" && siblingProd.imagen.trim()) ||
        uploadedCustomImg ||
        getDrinkBottleImageForProfile("400ml", varProf);

      return {
        ...v,
        rawNombre: v.nombre,
        nombre: cleanDisplayName,
        idProducto: targetPid,
        stock: isDistinctSibling
          ? Number(siblingProd.stock ?? v.stock ?? 0)
          : (v.stock !== undefined ? Number(v.stock) : undefined),
        agotado: isDistinctSibling
          ? Boolean(siblingProd.agotado || Number(siblingProd.stock ?? 0) <= 0)
          : Boolean(v.agotado),
        imagen: thumbImg,
        customImagen: uploadedCustomImg,
        esOriginal: false,
        esVarianteBase: false
      };
    });

    return [originalOption, ...customFlavorVars];
  }, [isDrink, realVariants, producto, productosList]);

  const [selectedVariant, setSelectedVariant] = useState(() => {
    if (isDrink && drinkFormulaVariants.length > 0) {
      return drinkFormulaVariants[0];
    }
    if (!isDrink) {
      return foodVariants[0] || defaultBaseFoodVariant;
    }
    return realVariants[0] || null;
  });

  useEffect(() => {
    if (isDrink) return;
    const currentProdId = String(producto?.id || producto?.idProducto || "");
    if (foodVariants.length > 0) {
      setSelectedVariant((prev) => {
        if (!prev) return foodVariants[0];
        const prevProdId = String(prev?.idProducto || "");
        if (prevProdId && currentProdId && prevProdId !== currentProdId) {
          return foodVariants[0];
        }
        const found = foodVariants.find((v) =>
          (prev?.esOriginal && v.esOriginal) ||
          (!v.esOriginal && !prev?.esOriginal && (v.idVariante || v.id) === (prev?.idVariante || prev?.id))
        );
        return found || foodVariants[0];
      });
    } else {
      setSelectedVariant(defaultBaseFoodVariant);
    }
  }, [isDrink, foodVariants, defaultBaseFoodVariant, producto?.id, producto?.idProducto]);

  const activeVariantSummary = useMemo(
    () =>
      buildVariantChangesSummary(
        selectedVariant && !selectedVariant.esOriginal && !selectedVariant.esVarianteBase
          ? selectedVariant
          : null,
        {
          ...producto,
          fichaTecnica: liveFicha || producto?.fichaTecnica
        },
        isDrink
      ),
    [selectedVariant, producto, liveFicha, isDrink]
  );

  const isPostobonDrink = useMemo(() => isDrink && isPostobonDrinkProduct(producto), [isDrink, producto]);
  const [selectedSizeId, setSelectedSizeId] = useState(() => detectDefaultDrinkSize(producto));

  // Contexto activo de bebida: resuelve el producto real del catálogo (propio o hermano por sabor)
  const activeDrinkContext = useMemo(() => {
    if (!isDrink || !producto) return null;
    return resolveActiveDrinkContext(producto, selectedVariant, productosList);
  }, [isDrink, producto, selectedVariant, productosList]);

  const activeDrinkProfile = activeDrinkContext?.profile || null;
  const effectiveDrinkProduct = activeDrinkContext?.activeProduct || producto;

  // Tamaños reales derivados estrictamente del producto/variante activa (nunca cruza sabores)
  const displayedDrinkSizes = useMemo(() => {
    if (!isDrink || !producto) return [];
    return buildDrinkSizeOptions({
      baseProduct: producto,
      selectedFlavorVariant: selectedVariant,
      productosList
    });
  }, [isDrink, producto, selectedVariant, productosList]);

  // Aviso real de presentación única (sin fallbacks): solo aparece cuando la bebida tiene al menos
  // otra variante de fórmula/sabor Y esa otra variante cuenta con tamaños/presentaciones adicionales reales.
  const exclusiveSizeNotice = useMemo(() => {
    if (!isDrink || !producto) return null;
    return buildExclusiveDrinkSizeNotice({
      baseProduct: producto,
      selectedFlavorVariant: selectedVariant,
      formulaVariants: drinkFormulaVariants,
      displayedSizes: displayedDrinkSizes,
      productosList
    });
  }, [isDrink, producto, selectedVariant, drinkFormulaVariants, displayedDrinkSizes, productosList]);

  const drinkHasSizes = Boolean(
    isDrink && (displayedDrinkSizes.length > 1 || Boolean(exclusiveSizeNotice))
  );

  const hasDrinkPresentationTab = Boolean(
    isDrink && (drinkHasSizes || drinkFormulaVariants.length > 1 || realVariants.length > 1)
  );

  // Mantener selectedSizeId siempre alineado con los tamaños reales de la variante activa
  useEffect(() => {
    if (!isDrink || displayedDrinkSizes.length === 0) return;
    if (!displayedDrinkSizes.some((s) => s.id === selectedSizeId)) {
      setSelectedSizeId(displayedDrinkSizes[0].id);
    }
  }, [isDrink, displayedDrinkSizes, selectedSizeId]);

  // Si es una bebida sin tamaños ni variantes (ej. Agua 600ml), en cliente mostrar Reseñas en lugar de panel vacío
  useEffect(() => {
    if (!isDrink) return;
    if (!hasDrinkPresentationTab && activeTab === "presentacion" && !isPosMode) {
      setActiveTab("resenas");
    }
  }, [isDrink, hasDrinkPresentationTab, activeTab, isPosMode]);

  const selectedSizeObj = useMemo(() => {
    if (displayedDrinkSizes.length > 0) {
      return displayedDrinkSizes.find((s) => s.id === selectedSizeId) || displayedDrinkSizes[0];
    }
    return STANDARD_DRINK_SIZES[0];
  }, [displayedDrinkSizes, selectedSizeId]);

  const handleSelectDrinkSize = useCallback((sizeId) => {
    setSelectedSizeId(sizeId);
    if (exclusiveSizeNotice && sizeId !== exclusiveSizeNotice.sizeId) {
      const refVar =
        exclusiveSizeNotice.referenceVariant ||
        drinkFormulaVariants.find((v) => v.esOriginal) ||
        drinkFormulaVariants[0];
      if (refVar) {
        setSelectedVariant(refVar);
      }
    }
  }, [exclusiveSizeNotice, drinkFormulaVariants]);

  const handleSelectDrinkFormula = useCallback((variant) => {
    setSelectedVariant(variant);
    const nextSizes = buildDrinkSizeOptions({
      baseProduct: producto,
      selectedFlavorVariant: variant,
      productosList
    });
    if (nextSizes.length > 0 && !nextSizes.some((s) => s.id === selectedSizeId)) {
      setSelectedSizeId(nextSizes[0].id);
    }
  }, [producto, productosList, selectedSizeId]);

  // Sincronizar selectedVariant cuando cambia producto o drinkFormulaVariants SOLO para bebidas
  useEffect(() => {
    if (!isDrink) return;
    if (drinkFormulaVariants.length > 0) {
      setSelectedVariant((prev) => {
        if (!prev) return drinkFormulaVariants[0];
        const match = drinkFormulaVariants.find(
          (v) =>
            String(v.idVariante || v.id) === String(prev?.idVariante || prev?.id) ||
            (prev.esOriginal && v.esOriginal)
        );
        return match || drinkFormulaVariants[0];
      });
      return;
    }
    setSelectedVariant(null);
  }, [isDrink, drinkFormulaVariants]);

  // Detección si el producto es acompañamiento o plato de papas
  const isPapaOrAccompaniment = useMemo(() => {
    const prodName = String(producto?.nombre || "").toLowerCase();
    const catName = String(producto?.categoria || producto?.categoriaNombre || "").toLowerCase();
    const catId = Number(producto?.idCategoriaProducto || 0);
    return catId === 6 || catName.includes("acompa") || prodName.includes("papa");
  }, [producto]);

  // Filtrado de adiciones: si es papa o acompañamiento, NO ofrecer "Porción Papas a la Francesa" como adición a sí misma
  const filteredAdiciones = useMemo(() => {
    if (!allAdiciones || !Array.isArray(allAdiciones)) return [];
    return allAdiciones.filter((ad) => {
      const adName = (ad.nombre || "").toLowerCase();
      if (isPapaOrAccompaniment && (adName.includes("papas a la francesa") || adName.includes("porcion papas") || adName.includes("porción papas") || adName.includes("papas en casco"))) {
        return false;
      }
      return true;
    });
  }, [allAdiciones, isPapaOrAccompaniment]);

  // Insumos personalizables (Mise & place que considera los deltas de la variante activa)
  const personalizables = useMemo(
    () => extractPersonalizables(producto, liveFicha, selectedVariant),
    [producto, liveFicha, selectedVariant]
  );

  const baseIngredients = useMemo(
    () => personalizables.filter((i) => i.esencial),
    [personalizables]
  );

  const customizableIngredients = useMemo(
    () => personalizables.filter((i) => !i.esencial),
    [personalizables]
  );

  // Imagen específica de variantes conocidas como Coca-Cola Sin Azúcar / Light
  const getVariantImage = useCallback((varName) => {
    const vn = String(varName || "").toLowerCase();
    if (vn.includes("light") || vn.includes("sin azúcar") || vn.includes("sin azucar") || vn.includes("zero")) {
      return OFFICIAL_DRINK_IMAGES.coca_cola_light;
    }
    return null;
  }, []);

  const [selectedFlavor, setSelectedFlavor] = useState(() => isDrink ? detectDefaultFlavor(producto) : null);
  const [customObservation, setCustomObservation] = useState("");
  const [imageError, setImageError] = useState(false);
  const [heroFallbackToBase, setHeroFallbackToBase] = useState(false);

  // Validación dinámica de observaciones contra todos los insumos reales del plato (actuales y nuevos)
  const dishValidationInsumos = useMemo(() => {
    if (isDrink) return [];
    const fromFicha = extractAllDishInsumosForValidation(
      producto,
      liveFicha,
      selectedVariant && !selectedVariant.esOriginal && !selectedVariant.esVarianteBase
        ? selectedVariant
        : null,
      fichasMap
    );
    const merged = [...fromFicha];
    const seen = new Set(merged.map((i) => String(i.nombre || "").toLowerCase()));
    for (const p of personalizables) {
      const k = String(p?.nombre || "").toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      merged.push({
        idInsumo: null,
        nombre: p.nombre,
        esencial: Boolean(p.esencial),
        dishName: producto?.nombre || ""
      });
    }
    return merged;
  }, [isDrink, producto, liveFicha, selectedVariant, fichasMap, personalizables]);

  const observationValidation = useMemo(
    () =>
      analyzeKitchenObservation(customObservation, dishValidationInsumos, {
        isDrink,
        insumosLoaded: Boolean(
          isDrink || liveFicha || producto?.fichaTecnica || personalizables.length > 0
        ),
        scope: "item"
      }),
    [customObservation, dishValidationInsumos, isDrink, liveFicha, producto?.fichaTecnica, personalizables.length]
  );

  // Reiniciar estado de error de imagen al cambiar presentación o variante
  useEffect(() => {
    setImageError(false);
    setHeroFallbackToBase(false);
  }, [selectedSizeId, selectedVariant, producto]);

  // Detección y resolución de configuración de Combo con bebidas incluidas
  const comboConfig = useMemo(() => {
    let raw = producto?.configuracionCombo;
    if (typeof raw === "string") {
      try {
        raw = JSON.parse(raw);
      } catch (e) {
        raw = null;
      }
    }
    if (raw && typeof raw === "object" && raw.esCombo !== undefined) {
      return {
        esCombo: Boolean(raw.esCombo),
        cantidadBebidas: Math.max(1, Number(raw.cantidadBebidas) || 1),
        bebidasPermitidas: Array.isArray(raw.bebidasPermitidas) ? raw.bebidasPermitidas : []
      };
    }
    const pLower = String(producto?.nombre || "").toLowerCase();
    const cLower = String(producto?.categoria || producto?.categoriaNombre || "").toLowerCase();
    const dLower = String(producto?.descripcion || "").toLowerCase();

    const isCombo =
      cLower.includes("combo") ||
      pLower.includes("combo") ||
      pLower.includes("+ bebida") ||
      pLower.includes("+bebida") ||
      pLower.includes("con bebida") ||
      pLower.includes("+ gaseosa") ||
      pLower.includes("+gaseosa") ||
      pLower.includes("con gaseosa") ||
      dLower.includes("+ gaseosa") ||
      dLower.includes("+ bebida") ||
      dLower.includes("bebida a elección") ||
      dLower.includes("gaseosa a elección");

    if (isCombo) {
      let cant = 1;
      if (pLower.includes("familiar") || pLower.includes("4 personas") || pLower.includes("4 pers")) cant = 4;
      else if (pLower.includes("pareja") || pLower.includes("amigos") || pLower.includes("2 personas") || pLower.includes("duo") || pLower.includes("dúo")) cant = 2;
      return { esCombo: true, cantidadBebidas: cant, bebidasPermitidas: [] };
    }
    return { esCombo: false, cantidadBebidas: 0, bebidasPermitidas: [] };
  }, [producto]);

  const isComboWithDrinks = Boolean(comboConfig?.esCombo && (comboConfig?.cantidadBebidas || 0) > 0);
  const requiredDrinkCountPerUnit = isComboWithDrinks ? (Number(comboConfig.cantidadBebidas) || 1) : 0;
  const requiredDrinkCount = isComboWithDrinks
    ? requiredDrinkCountPerUnit * Math.max(1, Number(quantity || 1))
    : 0;

  const availableBebidas = useMemo(() => {
    if (!allBebidas || !Array.isArray(allBebidas)) return [];
    if (isComboWithDrinks && Array.isArray(comboConfig.bebidasPermitidas) && comboConfig.bebidasPermitidas.length > 0) {
      return allBebidas.filter((b) => comboConfig.bebidasPermitidas.includes(b.id || b.idProducto));
    }
    return allBebidas;
  }, [allBebidas, isComboWithDrinks, comboConfig]);

  const totalSelectedDrinkQty = useMemo(() => {
    return selectedDrinks.reduce((sum, d) => sum + (Number(d.cantidad) || 1), 0);
  }, [selectedDrinks]);

  const isComboDrinkComplete = !isComboWithDrinks || totalSelectedDrinkQty >= requiredDrinkCount;

  // Cálculo de costo de bebidas considerando la cuota incluida en el combo
  const drinksTotal = useMemo(() => {
    if (!isComboWithDrinks) {
      return selectedDrinks.reduce((sum, d) => sum + Number(d.precio || 0) * Number(d.cantidad || 1), 0);
    }
    let remainingIncluded = requiredDrinkCount;
    let extraCost = 0;
    for (const d of selectedDrinks) {
      const qty = Number(d.cantidad || 1);
      const price = Number(d.precio || 0);
      const covered = Math.min(remainingIncluded, qty);
      const extras = qty - covered;
      remainingIncluded -= covered;
      extraCost += extras * price;
    }
    return extraCost;
  }, [selectedDrinks, isComboWithDrinks, requiredDrinkCount]);

  // Composición del combo, ingredientes de los productos incluidos y pasos de preparación
  const comboRecipeInfo = useMemo(() => {
    if (!producto) {
      return { parsedCfg: null, isComboProd: false, comboItems: [], steps: [], includedDrinksCount: 0 };
    }
    let parsedCfg = producto?.configuracionCombo || null;
    if (typeof parsedCfg === "string") {
      try { parsedCfg = JSON.parse(parsedCfg); } catch { parsedCfg = null; }
    }
    const prodLower = String(producto?.nombre || "").toLowerCase();
    const catLower = String(producto?.categoria || producto?.categoriaNombre || "").toLowerCase();
    const isComboProd = Boolean(
      producto?.esCombo || comboConfig?.esCombo || parsedCfg?.esCombo || catLower.includes("combo") || prodLower.includes("combo")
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

      // Respaldo garantizado para productos compuestos del menú estándar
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

    const rawItemsCombo = Array.isArray(producto?.itemsCombo) && producto.itemsCombo.length > 0
      ? producto.itemsCombo
      : Array.isArray(parsedCfg?.itemsCombo) && parsedCfg.itemsCombo.length > 0
      ? parsedCfg.itemsCombo
      : Array.isArray(parsedCfg?.productosAsociados) && parsedCfg.productosAsociados.length > 0
      ? parsedCfg.productosAsociados
      : Array.isArray(producto?.productosAsociados) && producto.productosAsociados.length > 0
      ? producto.productosAsociados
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
    } else if (isComboProd) {
      const descSource = String(producto?.descripcion || "").includes("+")
        ? String(producto.descripcion)
        : "";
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

    const steps = String(liveFicha?.procedimiento || producto?.fichaTecnica?.procedimiento || "")
      .split(/\r?\n/)
      .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
      .filter(Boolean);

    const includedDrinksCount = requiredDrinkCount || Number(parsedCfg?.cantidadBebidas || 0) ||
      (isComboProd ? (prodLower.includes("pareja") || prodLower.includes("amigos") || prodLower.includes("2 ") ? 2 : prodLower.includes("familiar") || prodLower.includes("4 ") ? 4 : 1) : 0);

    return { parsedCfg, isComboProd, comboItems, steps, includedDrinksCount };
  }, [producto, comboConfig, liveFicha, productosList, fichasMap, requiredDrinkCount]);

  const hasRecipeTabContent =
    personalizables.length > 0 ||
    foodVariants.length > 0 ||
    comboRecipeInfo.comboItems.length > 0 ||
    comboRecipeInfo.steps.length > 0;

  // Reseñas dinámicas del producto (100% persistidas en BD)
  const [reviewsData, setReviewsData] = useState({ promedio: 0, total: 0, resenas: [] });
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [myReview, setMyReview] = useState(null); // null | { id, puntuacion, comentario }

  // Formulario interactivo para crear / editar reseña dentro del modal
  const [showWriteReview, setShowWriteReview] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [newComment, setNewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [deletingReview, setDeletingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState(null); // { type: 'success'|'error', message: string }
  const [reviewCommentTouched, setReviewCommentTouched] = useState(false);
  const [showFullDesc, setShowFullDesc] = useState(false);

  const prodId = producto?.id || producto?.idProducto;

  // Cargar reseñas reales y reseña propia del usuario en paralelo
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

  // Handler para crear o editar reseña real en BD
  const handleSubmitReview = async (e) => {
    e?.preventDefault();
    if (isReadOnlyReviews) {
      warning("Acción no permitida", "En el punto de venta rápida, los administradores y vendedores solo pueden consultar las opiniones de los clientes de la web.");
      return;
    }
    if (!isAuthenticated || !user) {
      setReviewFeedback({
        type: "error",
        message: "Inicia sesión con tu cuenta de cliente para publicar una reseña verificada."
      });
      return;
    }
    if (!prodId) return;
    setReviewCommentTouched(true);
    if (newRating < 1 || newRating > 5) {
      setReviewFeedback({ type: "error", message: "Por favor selecciona una calificación de 1 a 5 estrellas." });
      return;
    }
    if (!newComment.trim() || newComment.trim().length < 5) {
      setReviewFeedback({ type: "error", message: "Por favor escribe un comentario de al menos 5 caracteres sobre tu experiencia." });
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
        setReviewFeedback({ type: "success", message: "¡Tu reseña ha sido verificada y publicada con éxito!" });
      }

      setShowWriteReview(false);
      setReviewCommentTouched(false);
      await fetchReviews();
      if (typeof onReviewChanged === "function") onReviewChanged();
    } catch (err) {
      console.warn("Error enviando reseña:", err);
      const msg = err?.message || err?.response?.data?.message || "No se pudo guardar la reseña en este momento.";
      setReviewFeedback({ type: "error", message: msg });
    } finally {
      setSubmittingReview(false);
    }
  };

  // Handler para eliminar la reseña propia del cliente en BD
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
      console.warn("Error eliminando reseña:", err);
      const msg = err?.message || err?.response?.data?.message || "No se pudo eliminar la reseña en este momento.";
      setReviewFeedback({ type: "error", message: msg });
    } finally {
      setDeletingReview(false);
    }
  };

  const lastInitKeyRef = useRef(null);
  const fichaInitKeyRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !producto) {
      fichaInitKeyRef.current = null;
      return;
    }
    if (isDrink || (initialTab && initialTab !== "personalizar")) return;
    const key = `${producto.id || producto.idProducto}`;
    if (fichaInitKeyRef.current === key) return;
    if (hasRecipeTabContent) {
      fichaInitKeyRef.current = key;
      setActiveTab("personalizar");
    }
  }, [isOpen, producto, isDrink, initialTab, hasRecipeTabContent]);

  // Re-initialize state only once when a new product is opened or modal opens
  useEffect(() => {
    if (!isOpen || !producto) {
      lastInitKeyRef.current = null;
      return;
    }
    const editKey = editingCartItem?.cartItemId || "";
    const currentKey = `${producto.id || producto.idProducto}_${isOpen}_${editKey}`;
    if (lastInitKeyRef.current !== currentKey) {
      const prevKey = lastInitKeyRef.current;
      lastInitKeyRef.current = currentKey;
      const isNewEditSession = !prevKey || !prevKey.endsWith(`_${editKey}`);
      if (isNewEditSession) {
        setSplitSingleUnit(false);
        setShowAllSwitchCategories(false);
      }

      const drinkMode = isDrinkProduct(producto);
      const hasSizes = hasDrinkSizes(producto);
      const isEditingSameProd = Boolean(
        editingCartItem &&
        String(editingCartItem.idProducto || editingCartItem.id) === String(producto.id || producto.idProducto)
      );

      if (drinkMode) {
        const defFlavor = detectDefaultFlavor(producto);
        setSelectedFlavor(defFlavor);
        if (drinkFormulaVariants.length > 0) {
          if (isEditingSameProd && editingCartItem) {
            const editProf = detectDrinkProfile(editingCartItem);
            const matchedFormula = drinkFormulaVariants.find((fv) => {
              const fvProf = detectDrinkProfile(producto, fv);
              return fvProf.flavor === editProf.flavor && fvProf.isDiet === editProf.isDiet;
            });
            setSelectedVariant(matchedFormula || drinkFormulaVariants[0]);
          } else {
            setSelectedVariant(drinkFormulaVariants[0]);
          }
        }
        if (hasSizes) {
          if (isEditingSameProd && editingCartItem) {
            setSelectedSizeId(detectDrinkSizeIdFromItem(editingCartItem));
          } else {
            setSelectedSizeId(detectDefaultDrinkSize(producto));
          }
        }
        const canShowDrinkPresentation = Boolean(
          hasSizes || drinkFormulaVariants.length > 1 || realVariants.length > 1
        );
        setActiveTab(canShowDrinkPresentation || isPosMode ? "presentacion" : "resenas");
      } else {
        if (isEditingSameProd && editingCartItem) {
          if (!editingCartItem.esVarianteBase && (editingCartItem.idVariante || editingCartItem.varianteNombre)) {
            const targetVarId = String(editingCartItem.idVariante || "");
            const targetVarName = String(editingCartItem.varianteNombre || "").toLowerCase().trim();
            const matchedFv = foodVariants.find((fv) => {
              if (fv.esOriginal) return false;
              if (targetVarId && String(fv.idVariante || fv.id) === targetVarId) return true;
              if (targetVarName && String(fv.nombre || "").toLowerCase().trim() === targetVarName) return true;
              return false;
            });
            setSelectedVariant(matchedFv || foodVariants[0] || defaultBaseFoodVariant);
          } else {
            setSelectedVariant(foodVariants.find((fv) => fv.esOriginal) || foodVariants[0] || defaultBaseFoodVariant);
          }
        } else {
          setSelectedVariant(foodVariants[0] || defaultBaseFoodVariant);
        }
        const canPersonalize = extractPersonalizables(producto, liveFicha).length > 0;
        const hasVarsOrIngs = canPersonalize || foodVariants.length > 0 || hasRecipeTabContent;
        const fallbackTab = isComboWithDrinks && availableBebidas.length > 0 ? "bebidas" : "adiciones";
        setActiveTab(initialTab && initialTab !== "personalizar" ? initialTab : (hasVarsOrIngs ? "personalizar" : fallbackTab));
      }

      if (editingCartItem) {
        const effectiveSplit = isNewEditSession ? false : splitSingleUnit;
        const initQty = effectiveSplit ? 1 : Math.max(1, Number(editingCartItem.cantidad || 1));
        setQuantity(initQty);
        if (isEditingSameProd) {
          setRemovedIngredients(
            Array.isArray(editingCartItem.ingredientesRemovidos)
              ? [...editingCartItem.ingredientesRemovidos]
              : []
          );
          setSelectedAdditions(
            Array.isArray(editingCartItem.adiciones)
              ? editingCartItem.adiciones.map((a) => ({
                  ...a,
                  idAdicion: a.idAdicion || a.id,
                  id: a.idAdicion || a.id,
                  nombre: a.nombre,
                  precio: Number(a.precio || 0),
                  cantidad: Math.max(1, Number(a.cantidad || 1)),
                  imagen: getAdicionDisplayImage(a)
                }))
              : []
          );
          const rawObs = String(editingCartItem.observaciones || editingCartItem.observacion || "");
          const manualParts = rawObs
            .split("•")
            .map((part) => part.trim())
            .filter((part) => {
              if (!part) return false;
              if (/^(¡PROMO 2x1!|Topping Extra Evento|Bebidas combo:|Presentaci[oó]n:|Sabor:|Versi[oó]n:)/i.test(part)) return false;
              const commaTokens = part.split(",").map((t) => t.trim()).filter(Boolean);
              if (commaTokens.length > 0 && commaTokens.every((t) => /^(Sin\s+|Presentaci[oó]n:|Sabor:|Versi[oó]n:)/i.test(t))) {
                return false;
              }
              return true;
            });
          setCustomObservation(manualParts.join(", "));
        } else {
          setRemovedIngredients([]);
          setSelectedAdditions([]);
          setCustomObservation("");
        }
      } else {
        setQuantity(1);
        setRemovedIngredients([]);
        setSelectedAdditions([]);
        setCustomObservation("");
      }

      setSelectedDrinks([]);
      setImageError(false);
      setHeroFallbackToBase(false);
      setShowWriteReview(false);
      setReviewFeedback(null);
      setReviewCommentTouched(false);
      setMyReview(null);
      setShowFullDesc(false);
      setStockLimitAlert(null);
      fetchReviews();
    }
  }, [producto?.id, producto?.idProducto, isOpen, fetchReviews, initialTab, editingCartItem?.cartItemId]);

  // Keyboard shortcut: Escape to close
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const [eventTick, setEventTick] = useState(() => Date.now());
  const hasEventosEnModal = Boolean(isOpen && Array.isArray(producto?.eventos) && producto.eventos.length > 0);
  useEffect(() => {
    if (!hasEventosEnModal) return undefined;
    setEventTick(Date.now());
    const id = setInterval(() => setEventTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasEventosEnModal]);

  // Helper de Evento Activo para el Producto (horario Colombia -05:00)
  const eventInfo = (() => {
    if (!producto) return null;
    const eventos = Array.isArray(producto.eventos) ? producto.eventos : [];
    if (eventos.length === 0) return null;
    const validEvents = eventos.filter((e) => isEventActiveInColombia(e, eventTick));
    if (validEvents.length === 0) return null;
    const evt = validEvents[0];

    const rawPrice = selectedVariant?.precio !== undefined && Number(selectedVariant.precio) > 0
      ? Number(selectedVariant.precio)
      : Number(producto.precio || 0);

    let final = rawPrice;
    if (evt.nuevoPrecio && Number(evt.nuevoPrecio) > 0) {
      final = Number(evt.nuevoPrecio);
    } else if (evt.descuento && Number(evt.descuento) > 0) {
      final = rawPrice * (1 - Number(evt.descuento) / 100);
    }

    const savings = Math.max(0, rawPrice - final);
    const discountPercent = rawPrice > 0 && savings > 0
      ? Math.round((savings / rawPrice) * 100)
      : (evt.descuento ? Math.round(Number(evt.descuento)) : 0);

    const vig = evaluateEventVigencia(evt, eventTick);
    const formattedDate = vig?.formattedDate || "";

    return {
      ...evt,
      insumosAsociados: parseEventoInsumos(evt),
      nombre: stripEmojis(evt.nombreEvento || evt.nombre || "Edición Especial"),
      descripcion: stripEmojis(evt.descripcion) || "Receta conmemorativa de edición limitada con precio y presentación especial.",
      regularPrice: rawPrice,
      eventPrice: final,
      savings,
      discountPercent,
      formattedDate,
      tipo: evt.tipoEvento || "EDICION_LIMITADA",
      vigencia: evt.fechaFin
        ? {
            diasRestantes: vig?.diasRestantes ?? null,
            horasRestantes: vig?.horasRestantes ?? null,
            urgente: Boolean(vig?.urgente),
            label: vig?.label || (formattedDate ? `Hasta el ${formattedDate}` : "Edición Especial")
          }
        : {
            diasRestantes: null,
            horasRestantes: null,
            urgente: false,
            label: "Vigencia Permanente"
          }
    };
  })();

  const is2x1Promo = is2x1PromoEvent(eventInfo);

  const sameEventTypeProducts = useMemo(
    () =>
      resolveSameEventTypeProducts({
        currentProduct: producto,
        currentEvent: eventInfo,
        productosList,
        isEventActiveFn: isEventActiveInColombia,
        nowMs: eventTick
      }),
    [producto, eventInfo, productosList, eventTick]
  );

  const renderSameEventTypeTags = () => {
    if (!eventInfo || sameEventTypeProducts.length === 0) return null;
    const tipoLabel = formatTipoEvento(eventInfo.tipo);
    const hasCrossEvents = sameEventTypeProducts.some((item) => !item.sameEvent);
    const sectionHeading = hasCrossEvents
      ? `Productos en ${tipoLabel}`
      : `También en este evento (${tipoLabel})`;

    return (
      <div className="pt-2.5 border-t border-[#d2414c]/20 dark:border-rose-800/45 space-y-2">
        <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#bf3742] dark:text-rose-300">
          {sectionHeading}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {sameEventTypeProducts.map((item) => {
            const cleanItemName = stripEmojis(item.nombre);
            const tagPromoHint =
              item.discountPercent > 0
                ? `-${item.discountPercent}%`
                : item.promoPrice > 0 && item.promoPrice < item.precio
                  ? `$${item.promoPrice.toLocaleString("es-CO")}`
                  : "";
            const canRedirect = Boolean(onSwitchProduct);

            return (
              <button
                key={item.idProducto}
                type="button"
                disabled={!canRedirect}
                onClick={() => onSwitchProduct?.(item.producto)}
                title={
                  canRedirect
                    ? `Ir a ${cleanItemName}${item.eventName ? ` · ${item.eventName}` : ""}`
                    : cleanItemName
                }
                aria-label={`Ir al producto ${cleanItemName}`}
                className={`group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition-all text-left ${
                  item.agotado
                    ? "bg-white/60 dark:bg-gray-900/50 text-slate-500 dark:text-gray-400 border-slate-300/70 dark:border-gray-700"
                    : "bg-white/95 dark:bg-gray-900/85 text-[#bf3742] dark:text-rose-200 border-[#d2414c]/30 dark:border-rose-700/60 shadow-2xs"
                } ${
                  canRedirect
                    ? "hover:bg-[#bf3742] hover:text-white hover:border-[#bf3742] dark:hover:bg-[#d2414c] dark:hover:text-white cursor-pointer active:scale-95"
                    : "cursor-default"
                }`}
              >
                <FoodIcon name={item.nombre} category={item.categoria} size={12} stroke={2} className="shrink-0" />
                <span className="leading-tight break-words">{cleanItemName}</span>
                {tagPromoHint && !item.agotado && (
                  <span className="text-[10px] font-black opacity-85 group-hover:opacity-100 shrink-0">
                    {tagPromoHint}
                  </span>
                )}
                {item.agotado && (
                  <span className="text-[9.5px] font-bold uppercase opacity-80 shrink-0">(Agotado)</span>
                )}
                {canRedirect && (
                  <ArrowUpRight className="w-3 h-3 shrink-0 opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const resolveFoodVariantPrice = useCallback((vObj) => {
    const prodBase = Number(producto?.precio || 0);
    const raw = vObj && Number(vObj.precio) > 0 ? Number(vObj.precio) : prodBase;
    const isCustomNonBase = Boolean(vObj && !vObj.esOriginal && !vObj.esVarianteBase && !isDummyOrBaseVariant(vObj.nombre, producto?.nombre));
    const isEvtCreatedVar = Boolean(isCustomNonBase && isVariantFromEvent(vObj));

    // Las variantes creadas desde eventos ya traen su precio definitivo guardado en BD
    if (isEvtCreatedVar && Number(vObj?.precio) > 0) {
      return {
        finalPrice: Number(vObj.precio),
        originalPrice: prodBase > Number(vObj.precio) ? prodBase : Number(vObj.precio),
        hasPromo: prodBase > Number(vObj.precio),
        label: vObj?.eventoOrigen?.nombreEvento || "Edición Especial"
      };
    }

    let finalP = raw;
    let label = "";
    let hasPromo = false;

    if (eventInfo && (eventInfo.savings > 0 || eventInfo.discountPercent > 0 || Number(eventInfo.nuevoPrecio) > 0 || Number(eventInfo.descuento) > 0)) {
      if (isCustomNonBase) {
        const pct = Number(eventInfo.descuento || eventInfo.discountPercent || 0);
        if (pct > 0 && !Number(eventInfo.nuevoPrecio)) {
          finalP = Math.round(raw * (1 - pct / 100));
          hasPromo = finalP < raw;
          label = `-${Math.round(pct)}% OFF`;
        } else if (Number(eventInfo.nuevoPrecio) > 0) {
          const fixedDiscount = Math.max(0, prodBase - Number(eventInfo.nuevoPrecio));
          finalP = Math.max(0, raw - fixedDiscount);
          hasPromo = finalP < raw;
          label = "Edición Especial";
        }
      } else if (eventInfo.savings > 0 || eventInfo.discountPercent > 0) {
        finalP = eventInfo.eventPrice;
        hasPromo = true;
        label = eventInfo.savings > 0
          ? `-${eventInfo.discountPercent}% OFF (Ahorro ${Number(eventInfo.savings || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 })})`
          : "Edición Especial";
      }
    } else if (!isCustomNonBase && producto?.precioPromo !== undefined && Number(producto.precioPromo) < raw) {
      finalP = Number(producto.precioPromo);
      hasPromo = true;
      const pct = producto.descuentoPorcentaje || Math.round(((raw - finalP) / raw) * 100);
      label = `-${pct}% OFF`;
    } else if (!isCustomNonBase) {
      const eventos = Array.isArray(producto?.eventos) ? producto.eventos : [];
      const evtPrecio = eventos.find((e) => Number(e.nuevoPrecio) > 0);
      const evtDesc = eventos.find((e) => Number(e.descuento || e.descuentoPorcentaje || e.porcentajeDescuento) > 0);
      if (evtPrecio && Number(evtPrecio.nuevoPrecio) > 0) {
        finalP = Number(evtPrecio.nuevoPrecio);
        hasPromo = finalP < raw;
        label = "Precio Promocional";
      } else if (evtDesc) {
        const desc = Number(evtDesc.descuento || evtDesc.descuentoPorcentaje || evtDesc.porcentajeDescuento);
        if (desc > 0) {
          finalP = Math.round(raw * (1 - desc / 100));
          hasPromo = true;
          label = `-${Math.round(desc)}% OFF`;
        }
      }
    }

    return {
      finalPrice: finalP,
      originalPrice: raw,
      hasPromo,
      label
    };
  }, [producto, eventInfo]);

  // Calculo de precio base con posibles eventos o promociones
  const { basePrice, originalPrice, hasDiscount, discountLabel } = (() => {
    if (!producto) return { basePrice: 0, originalPrice: 0, hasDiscount: false, discountLabel: '' };
    if (isDrink && selectedSizeObj && Number(selectedSizeObj.price) > 0) {
      const rawPrice = Number(selectedSizeObj.price);
      let final = rawPrice;
      let discount = false;
      let label = "";
      if (eventInfo && (eventInfo.savings > 0 || eventInfo.discountPercent > 0)) {
        const pct = Number(eventInfo.descuento || eventInfo.discountPercent || 0);
        if (pct > 0 && !Number(eventInfo.nuevoPrecio)) {
          final = Math.round(rawPrice * (1 - pct / 100));
        } else if (selectedSizeObj.esVarianteBase && Number(eventInfo.eventPrice) > 0 && Number(eventInfo.eventPrice) < rawPrice) {
          final = Number(eventInfo.eventPrice);
        }
        if (final < rawPrice) {
          discount = true;
          const saved = Math.round(rawPrice - final);
          const effectivePct = Math.round((saved / rawPrice) * 100);
          label = saved > 0
            ? `-${effectivePct}% OFF (Ahorro ${saved.toLocaleString("es-CO", { maximumFractionDigits: 0 })})`
            : "Edición Especial";
        }
      } else if (
        selectedSizeObj.esVarianteBase &&
        effectiveDrinkProduct?.precioPromo !== undefined &&
        Number(effectiveDrinkProduct.precioPromo) > 0 &&
        Number(effectiveDrinkProduct.precioPromo) < rawPrice
      ) {
        final = Number(effectiveDrinkProduct.precioPromo);
        discount = true;
        const pct = effectiveDrinkProduct.descuentoPorcentaje || Math.round(((rawPrice - final) / rawPrice) * 100);
        label = `-${pct}% OFF`;
      }
      return { basePrice: final, originalPrice: rawPrice, hasDiscount: discount, discountLabel: label };
    }

    const resolved = resolveFoodVariantPrice(selectedVariant);
    return {
      basePrice: resolved.finalPrice,
      originalPrice: resolved.originalPrice,
      hasDiscount: resolved.hasPromo,
      discountLabel: resolved.label
    };
  })();

  // Stock disponible y descuento en vivo frente al carrito (cliente o POS)
  const cartCtx = useCart?.() || {};
  const hasExternalCart = mode === "pos" && Array.isArray(externalCartItems);
  const cartItems = mode === "pos"
    ? (hasExternalCart ? externalCartItems : [])
    : (cartCtx.cart || []);
  const getExternalProductQty = useCallback(
    (pid, hint = null) => {
      if (!hasExternalCart || !pid) return 0;
      return getBucketReservedUnitsInCart(externalCartItems, pid, { hint });
    },
    [hasExternalCart, externalCartItems]
  );
  const activeStockProdId = isDrink
    ? (selectedSizeObj?.idProducto || effectiveDrinkProduct?.id || effectiveDrinkProduct?.idProducto || producto?.id || producto?.idProducto)
    : (producto?.id || producto?.idProducto);
  const activeStockHint = isDrink
    ? {
        idProducto: activeStockProdId,
        idVariante: selectedSizeObj?.idVariante ?? null,
        esVarianteBase: Boolean(selectedSizeObj?.esVarianteBase),
        sizeId: selectedSizeObj?.id || selectedSizeId || null,
        varianteNombre: selectedSizeObj?.varianteNombre || selectedSizeObj?.label || null,
        nombre: effectiveDrinkProduct?.nombre || producto?.nombre || "",
        isDrink: true
      }
    : null;
  const editingExcludeCartId = editingCartItem && !splitSingleUnit ? editingCartItem.cartItemId : null;
  const activeBucketKey = getItemStockBucketKey(activeStockProdId, activeStockHint);
  const editingSameProdQty =
    editingCartItem &&
    !splitSingleUnit &&
    getItemStockBucketKey(editingCartItem) === activeBucketKey
      ? Number(editingCartItem.cantidad || 0)
      : 0;
  const editingSameProdCredit = editingCartItem?.is2x1Promo ? editingSameProdQty * 2 : editingSameProdQty;
  const stockMaxRaw = isDrink && selectedSizeObj && selectedSizeObj.stock !== undefined
    ? Number(selectedSizeObj.stock)
    : !isDrink && selectedVariant && !selectedVariant.esVarianteBase && selectedVariant.stock !== undefined
      ? Number(selectedVariant.stock)
      : Number(
          (isDrink ? effectiveDrinkProduct : producto)?.stock !== undefined
            ? (isDrink ? effectiveDrinkProduct : producto).stock
            : (isDrink ? effectiveDrinkProduct : producto)?.stockActual !== undefined
              ? (isDrink ? effectiveDrinkProduct : producto).stockActual
              : 0
        );
  const inCartMainQty =
    mode === "pos"
      ? (hasExternalCart ? Math.max(0, getExternalProductQty(activeStockProdId, activeStockHint) - editingSameProdCredit) : 0)
      : Math.max(0, Number(cartCtx.getProductQuantityInCart?.(activeStockProdId, activeStockHint) || 0) - editingSameProdCredit);
  const stockMaxByBucket = getOrderableStockLimit({
    rawStock: stockMaxRaw,
    reservedKitchenUnits: inCartMainQty,
    is2x1Promo
  });
  const sharedMrpCatalog = useMemo(
    () => (Array.isArray(productosList) && productosList.length > 0 ? productosList : [producto].filter(Boolean)),
    [productosList, producto]
  );
  const activeTargetForMrp = useMemo(() => {
    const baseTarget = isDrink ? (effectiveDrinkProduct || producto) : producto;
    if (!baseTarget) return null;
    if (isDrink && selectedSizeObj) {
      return {
        ...baseTarget,
        idVariante: selectedSizeObj.idVariante ?? null,
        esVarianteBase: Boolean(selectedSizeObj.esVarianteBase),
        varianteNombre: selectedSizeObj.varianteNombre || selectedSizeObj.label || null,
        stock: stockMaxRaw
      };
    }
    if (!isDrink && selectedVariant && !selectedVariant.esVarianteBase) {
      return {
        ...baseTarget,
        idVariante: selectedVariant.idVariante ?? selectedVariant.id ?? null,
        esVarianteBase: false,
        varianteNombre: selectedVariant.nombre || null,
        stock: selectedVariant.stock !== undefined ? Number(selectedVariant.stock) : stockMaxRaw
      };
    }
    return baseTarget;
  }, [isDrink, effectiveDrinkProduct, producto, selectedSizeObj, selectedVariant, stockMaxRaw]);
  const sharedMrpCheck = useMemo(() => {
    if (!activeTargetForMrp) return null;
    return computeLiveAvailableStock(activeTargetForMrp, cartItems, sharedMrpCatalog, {
      variant: !isDrink && selectedVariant && !selectedVariant.esVarianteBase ? selectedVariant : null,
      excludeLineId: editingExcludeCartId,
      is2x1Promo,
      removedIngredients: !isDrink ? removedIngredients : null
    });
  }, [
    activeTargetForMrp,
    cartItems,
    sharedMrpCatalog,
    isDrink,
    selectedVariant,
    editingExcludeCartId,
    is2x1Promo,
    removedIngredients
  ]);
  const stockMaxByFood = sharedMrpCheck
    ? Math.min(stockMaxByBucket, sharedMrpCheck.maxOrderable)
    : stockMaxByBucket;
  const totalAvailableComboDrinks = useMemo(() => {
    if (!isComboWithDrinks) return Infinity;
    return availableBebidas.reduce(
      (sum, b) => {
        const byBucket = getDrinkRemainingStock(b, cartItems, { excludeLineId: editingExcludeCartId });
        const byMrp = computeLiveAvailableStock(b, cartItems, sharedMrpCatalog, {
          excludeLineId: editingExcludeCartId
        }).maxOrderable;
        return sum + Math.min(byBucket, byMrp);
      },
      0
    );
  }, [isComboWithDrinks, availableBebidas, cartItems, editingExcludeCartId, sharedMrpCatalog]);
  const maxCombosByDrinks =
    isComboWithDrinks && requiredDrinkCountPerUnit > 0
      ? Math.floor(totalAvailableComboDrinks / requiredDrinkCountPerUnit)
      : Infinity;
  const isComboDrinksExhausted = Boolean(isComboWithDrinks && maxCombosByDrinks <= 0);
  const stockMax = isComboWithDrinks
    ? Math.min(stockMaxByFood, maxCombosByDrinks)
    : stockMaxByFood;
  const activeStateTarget = isDrink ? (effectiveDrinkProduct || producto) : producto;
  const isModalExpired = Boolean(
    activeStateTarget?.vencido ||
      activeStateTarget?.tieneInsumoVencido ||
      activeStateTarget?.motivoAgotado === "INSUMO_VENCIDO" ||
      (isDrink && (selectedSizeObj?.vencido || selectedSizeObj?.tieneInsumoVencido))
  );
  const isModalSoldOut =
    isModalExpired ||
    stockMax <= 0 ||
    isComboDrinksExhausted ||
    Boolean(isDrink && selectedSizeObj?.agotado) ||
    Boolean(!isDrink && selectedVariant?.agotado) ||
    Boolean(activeStateTarget?.agotado) ||
    activeStateTarget?.estado === "Inactivo" ||
    activeStateTarget?.estado === 0;
  const liveRemainingMainStock = Math.max(0, stockMax - (stockMax > 0 ? quantity : 0));

  useEffect(() => {
    return () => {
      if (stockAlertTimerRef.current) clearTimeout(stockAlertTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (stockMax > 0 && quantity > stockMax) {
      setQuantity(stockMax);
    }
  }, [stockMax, quantity]);

  const triggerMainStockAlert = useCallback(
    (attemptedQty = null, limitQty = stockMax) => {
      const effectiveLimit = limitQty ?? stockMax;
      const limitingName = sharedMrpCheck?.isSharedConstrained
        ? sharedMrpCheck?.limitingInsumo?.nombre
        : null;
      const msg = limitingName
        ? (effectiveLimit <= 0
            ? `No puedes agregar "${producto?.nombre || "este producto"}": el ingrediente compartido ${limitingName} ya está reservado al máximo en tu carrito.`
            : `Solo puedes agregar ${effectiveLimit} unidad(es) de "${producto?.nombre || "este producto"}" porque comparte ${limitingName} con otros productos de tu carrito.`)
        : buildStockLimitMessage({
            productName: producto?.nombre || "este producto",
            attemptedQty,
            maxOrderableQty: effectiveLimit,
            is2x1Promo
          });
      setStockLimitAlert(msg);
      if (stockAlertTimerRef.current) clearTimeout(stockAlertTimerRef.current);
      stockAlertTimerRef.current = setTimeout(() => setStockLimitAlert(null), 6000);
      warning("Cantidad no disponible", msg);
    },
    [stockMax, producto?.nombre, is2x1Promo, warning, sharedMrpCheck]
  );

  const handleMainQuantityChange = (val) => {
    if (val <= stockMax) {
      setQuantity(val);
      if (stockLimitAlert && val < stockMax) {
        setStockLimitAlert(null);
      }
      return;
    }
    triggerMainStockAlert(val, stockMax);
    if (stockMax > 0) setQuantity(stockMax);
  };

  // Ajustar automáticamente adiciones seleccionadas únicamente según stock real vigente (sin vencidos)
  useEffect(() => {
    if (selectedAdditions.length === 0) return;
    setSelectedAdditions((prev) => {
      let changed = false;
      const next = prev
        .map((a) => {
          const adId = a.idAdicion || a.id;
          const catalogAd = filteredAdiciones.find((x) => Number(x.idAdicion || x.id) === Number(adId)) || a;
          const isExpiredOrInactive = Boolean(
            catalogAd?.vencido ||
              catalogAd?.motivoNoDisponible === "VENCIDO" ||
              catalogAd?.motivoNoDisponible === "INACTIVO" ||
              catalogAd?.estado === "Inactivo" ||
              catalogAd?.estado === 0
          );
          if (isExpiredOrInactive) {
            changed = true;
            return null;
          }
          const noCtrl = catalogAd?.controlarStock === false || String(catalogAd?.descripcion || "").includes("[SIN_CONTROL_STOCK]");
          const totalPortions = noCtrl ? 999 : resolveAdicionMaxPortions(catalogAd);
          const inCartPortions =
            noCtrl || (mode === "pos" && !hasExternalCart)
              ? 0
              : getAdicionQuantityInCart(cartItems, adId, editingExcludeCartId);
          const stockMaxPerDish = noCtrl
            ? 999
            : Math.floor(Math.max(0, totalPortions - inCartPortions) / Math.max(1, quantity));
          if (stockMaxPerDish <= 0) {
            changed = true;
            return null;
          }
          const currQty = Math.max(1, Number(a.cantidad || 1));
          const finalQty = Math.min(currQty, stockMaxPerDish);
          if (finalQty !== currQty) {
            changed = true;
            return { ...a, cantidad: finalQty };
          }
          return a;
        })
        .filter(Boolean);
      return changed ? next : prev;
    });
  }, [quantity, filteredAdiciones, cartItems, mode, editingExcludeCartId, producto]);

  // Toggle remover ingrediente (protegido por lógica humana de cocina)
  const toggleRemoveIngredient = (nombre) => {
    if (isEssentialIngredient(nombre, producto)) return;
    setRemovedIngredients((prev) =>
      prev.includes(nombre) ? prev.filter((i) => i !== nombre) : [...prev, nombre]
    );
  };

  const getAdditionMaxPerDish = useCallback(
    (ad, additionsSnapshot = selectedAdditions) => {
      const adId = ad?.idAdicion || ad?.id;
      const isExpired = Boolean(ad?.vencido || ad?.motivoNoDisponible === "VENCIDO");
      const isInactive = Boolean(ad?.motivoNoDisponible === "INACTIVO" || ad?.estado === "Inactivo" || ad?.estado === 0);
      const noCtrl = !isExpired && !isInactive && (ad?.controlarStock === false || String(ad?.descripcion || "").includes("[SIN_CONTROL_STOCK]"));
      const totalPortions = isExpired || isInactive ? 0 : (noCtrl ? 999 : resolveAdicionMaxPortions(ad));
      const inCartPortions =
        isExpired || isInactive || noCtrl || (mode === "pos" && !hasExternalCart)
          ? 0
          : getAdicionQuantityInCart(cartItems, adId, editingExcludeCartId);
      const availableBeforeThis = isExpired || isInactive ? 0 : (noCtrl ? 999 : Math.max(0, totalPortions - inCartPortions));
      const stockMaxPerDish = isExpired || isInactive ? 0 : (noCtrl ? 999 : Math.floor(availableBeforeThis / Math.max(1, quantity)));
      const limitInfo = computeEffectiveAdicionMaxPerDish({
        adicion: ad,
        producto,
        stockMaxPerDish,
        currentAdditions: additionsSnapshot
      });
      return {
        ...limitInfo,
        stockMaxPerDish,
        availableBeforeThis,
        noCtrl,
        isExpired,
        isInactive
      };
    },
    [cartItems, mode, quantity, editingExcludeCartId, producto, selectedAdditions]
  );

  // Toggle o cambiar adición
  const toggleAddition = (ad) => {
    const adId = ad.idAdicion || ad.id;
    setSelectedAdditions((prev) => {
      const exists = prev.find((a) => (a.idAdicion || a.id) === adId);
      if (exists) {
        return prev.filter((a) => (a.idAdicion || a.id) !== adId);
      }
      const { maxPerDish, limitReason, isExpired } = getAdditionMaxPerDish(ad, prev);
      if (maxPerDish <= 0) {
        if (isExpired || limitReason === "expired") {
          warning(
            "Insumo vencido",
            `"${ad.nombre}" tiene su fecha de vencimiento superada y no puede agregarse a la venta.`
          );
        } else {
          warning("Adición agotada", `No quedan más porciones disponibles de "${ad.nombre}".`);
        }
        return prev;
      }
      return [
        ...prev,
        {
          idAdicion: adId,
          id: adId,
          nombre: ad.nombre,
          precio: Number(ad.precio || 0),
          cantidad: 1,
          unidadMedida: ad.unidadMedida,
          porcionMinimaCantidad: ad.porcionMinimaCantidad,
          porcionMinimaUnidad: ad.porcionMinimaUnidad,
          imagen: getAdicionDisplayImage(ad)
        }
      ];
    });
  };

  const setAdditionExactQty = (ad, nextQty) => {
    const adId = ad.idAdicion || ad.id;
    const { maxPerDish } = getAdditionMaxPerDish(ad);
    const cleanQty = Math.floor(Number(nextQty) || 0);
    setSelectedAdditions((prev) => {
      if (cleanQty <= 0) {
        return prev.filter((a) => (a.idAdicion || a.id) !== adId);
      }
      const clamped = Math.min(Math.max(1, maxPerDish), cleanQty);
      const exists = prev.some((a) => (a.idAdicion || a.id) === adId);
      if (!exists) {
        return [
          ...prev,
          {
            idAdicion: adId,
            id: adId,
            nombre: ad.nombre,
            precio: Number(ad.precio || 0),
            cantidad: clamped,
            unidadMedida: ad.unidadMedida,
            porcionMinimaCantidad: ad.porcionMinimaCantidad,
            porcionMinimaUnidad: ad.porcionMinimaUnidad,
            imagen: getAdicionDisplayImage(ad)
          }
        ];
      }
      return prev.map((a) => ((a.idAdicion || a.id) === adId ? { ...a, cantidad: clamped } : a));
    });
  };

  const getDrinkMaxSelectable = useCallback(
    (drink) => {
      return getDrinkRemainingStock(drink, cartItems, { excludeLineId: editingExcludeCartId });
    },
    [cartItems, editingExcludeCartId]
  );

  // Toggle o cambiar bebida/acompañante
  const toggleDrink = (drink) => {
    const dId = drink.id || drink.idProducto;
    const maxD = getDrinkMaxSelectable(drink);
    setSelectedDrinks((prev) => {
      const exists = prev.find((d) => (d.id || d.idProducto) === dId);
      if (exists) {
        return prev.filter((d) => (d.id || d.idProducto) !== dId);
      }
      if (maxD <= 0) {
        warning("Bebida agotada", `No quedan más unidades disponibles de "${drink.nombre}".`);
        return prev;
      }
      return [
        ...prev,
        {
          id: dId,
          idProducto: dId,
          nombre: drink.nombre,
          precio: Number(drink.precio || 0),
          cantidad: 1,
          imagen: resolveDrinkImage(drink),
          stock: Number(drink.stock !== undefined ? drink.stock : 0)
        }
      ];
    });
  };

  const setDrinkExactQty = (drink, nextQty) => {
    const dId = drink.id || drink.idProducto;
    const maxD = getDrinkMaxSelectable(drink);
    const cleanQty = Math.floor(Number(nextQty) || 0);
    setSelectedDrinks((prev) => {
      if (cleanQty <= 0) {
        return prev.filter((d) => (d.id || d.idProducto) !== dId);
      }
      const clamped = Math.min(Math.max(1, maxD), cleanQty);
      const exists = prev.some((d) => (d.id || d.idProducto) === dId);
      if (!exists) {
        return [
          ...prev,
          {
            id: dId,
            idProducto: dId,
            nombre: drink.nombre,
            precio: Number(drink.precio || 0),
            cantidad: clamped,
            imagen: resolveDrinkImage(drink),
            stock: Number(drink.stock !== undefined ? drink.stock : 0)
          }
        ];
      }
      return prev.map((d) => ((d.id || d.idProducto) === dId ? { ...d, cantidad: clamped } : d));
    });
  };

  // Quick tag toggle en observación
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

  // Totales en vivo
  const additionsUnitPrice = selectedAdditions.reduce(
    (sum, a) => sum + Number(a.precio || 0) * Number(a.cantidad || 1),
    0
  );

  const finalUnitPrice = basePrice + additionsUnitPrice;
  const grandTotal = finalUnitPrice * quantity + drinksTotal;

  const productImage =
    producto?.imagen ||
    producto?.imagenUrl ||
    producto?.urlImagen ||
    producto?.foto ||
    producto?.img;

  const isPepsi = Boolean(
    activeDrinkProfile?.flavor === "pepsi" ||
      String(producto?.nombre || "").toLowerCase().includes("pepsi")
  );
  const isCoca = Boolean(
    activeDrinkProfile?.flavor === "coca" ||
      String(producto?.nombre || "").toLowerCase().includes("coca")
  );

  const isDietSelected = Boolean(isDrink && activeDrinkProfile?.isDiet);

  // Determinar la imagen principal respetando la imagen exacta del tamaño y sabor/variante activa
  const isCustomVariantSelected = Boolean(
    selectedVariant && !selectedVariant.esOriginal && !selectedVariant.esVarianteBase
  );
  const variantExplicitImage =
    isCustomVariantSelected && typeof selectedVariant?.imagen === "string" && selectedVariant.imagen.trim()
      ? selectedVariant.imagen.trim()
      : null;

  const heroImage = (() => {
    if (isDrink) {
      return (
        selectedSizeObj?.imagen ||
        getDrinkBottleImageForProfile(
          selectedSizeObj?.id || selectedSizeId,
          activeDrinkProfile,
          effectiveDrinkProduct?.imagen || productImage
        ) ||
        effectiveDrinkProduct?.imagen ||
        productImage
      );
    }
    return variantExplicitImage || productImage;
  })();

  const effectiveHeroImage =
    heroFallbackToBase && productImage && productImage !== heroImage
      ? productImage
      : heroImage;
  const optimizedHeroImage = effectiveHeroImage ? getOptimizedImageUrl(effectiveHeroImage, 720) : "";

  useEffect(() => {
    setImageError(false);
    setHeroFallbackToBase(false);
  }, [heroImage]);

  // Título dinámico para bebidas que refleja fielmente el sabor/fórmula y tamaño seleccionados
  const displayDrinkTitle = (() => {
    if (!isDrink) return producto?.nombre || "";
    const baseName =
      activeDrinkProfile?.baseTitle ||
      String(effectiveDrinkProduct?.nombre || producto?.nombre || "Bebida")
        .replace(/\s*\d+\s*ml/gi, "")
        .trim() ||
      "Bebida";
    if (selectedSizeObj?.label) {
      return `${baseName} (${selectedSizeObj.label})`;
    }
    return baseName;
  })();

  // Descripción coherente con el sabor/fórmula y tamaño seleccionados
  const displayDescription = isDrink
    ? buildDrinkDisplayDescription(effectiveDrinkProduct, activeDrinkProfile, selectedSizeObj)
    : producto?.descripcion || "";

  const brandMeta = getDrinkBrandMeta(
    activeDrinkProfile?.baseTitle || selectedVariant?.nombre || producto?.nombre || ""
  );

  // Confirmar y agregar
  const handleConfirm = () => {
    if (isComboDrinksExhausted) {
      setActiveTab("bebidas");
      warning(
        "Combo agotado por falta de bebidas",
        `No hay suficientes bebidas disponibles en inventario para completar las ${requiredDrinkCountPerUnit} bebida(s) incluida(s) en este combo.`
      );
      return;
    }

    if (isModalSoldOut) {
      triggerMainStockAlert(quantity, 0);
      return;
    }

    if (quantity > stockMax) {
      triggerMainStockAlert(quantity, stockMax);
      setQuantity(Math.max(1, stockMax));
      return;
    }

    if (isComboWithDrinks && !isComboDrinkComplete) {
      setActiveTab("bebidas");
      warning(
        "Bebidas requeridas",
        `Por favor selecciona las ${requiredDrinkCount} bebida(s) incluida(s) para ${quantity} unidad(es) de tu combo antes de agregar.`
      );
      return;
    }

    if (!observationValidation.isValid) {
      warning(
        "Observación no válida",
        observationValidation.errorMessage || "Revisa la nota para cocina antes de agregar al carrito."
      );
      return;
    }

    const baseTargetProd = isDrink ? (effectiveDrinkProduct || producto) : producto;
    let targetProdId = Number(baseTargetProd?.id || baseTargetProd?.idProducto || producto?.id || producto?.idProducto);
    let chosenVarId = selectedVariant?.idVariante || null;
    let formulaTitle = "";
    let esVarianteBaseFinal = false;

    if (isDrink && selectedSizeObj) {
      targetProdId = Number(selectedSizeObj.idProducto || targetProdId);
      esVarianteBaseFinal = Boolean(selectedSizeObj.esVarianteBase);
      chosenVarId = esVarianteBaseFinal
        ? (selectedSizeObj.idVarianteBase || baseTargetProd?.idVarianteBase || null)
        : (selectedSizeObj.idVariante || null);
      formulaTitle = activeDrinkProfile?.baseTitle || baseTargetProd?.nombre || producto?.nombre || "Bebida";
    } else if (isDrink) {
      esVarianteBaseFinal = true;
      chosenVarId = baseTargetProd?.idVarianteBase || null;
      formulaTitle = activeDrinkProfile?.baseTitle || baseTargetProd?.nombre || producto?.nombre || "Bebida";
    } else {
      const isBaseFood = Boolean(
        !selectedVariant ||
        selectedVariant.esOriginal ||
        selectedVariant.esVarianteBase ||
        isDummyOrBaseVariant(selectedVariant?.nombre, producto?.nombre)
      );
      esVarianteBaseFinal = isBaseFood;
      if (isBaseFood) {
        chosenVarId = (selectedVariant?.idVariante && selectedVariant.idVariante !== "BASE")
          ? selectedVariant.idVariante
          : (producto?.idVarianteBase || null);
        formulaTitle = null;
      } else {
        chosenVarId = selectedVariant?.idVariante || selectedVariant?.id || null;
        formulaTitle = selectedVariant.nombre;
      }
    }

    const resolvedVarChanges = (!isDrink && !esVarianteBaseFinal && activeVariantSummary?.changes?.length > 0)
      ? activeVariantSummary.changes.map((c) => ({
          tipoAccion: c.kind === "quitado" ? "QUITAR" : c.kind === "reemplazo" ? "REEMPLAZAR" : c.kind === "extra_cantidad" ? "MODIFICAR_CANTIDAD" : "AGREGAR",
          idInsumo: c.idInsumo,
          insumoNombre: c.nombre,
          cantidad: c.diffQty || 1,
          unidadMedida: c.unit || "und",
          texto: c.texto
        }))
      : [];
    const resolvedVarName = isDrink
      ? (esVarianteBaseFinal ? null : (selectedSizeObj?.varianteNombre || selectedSizeObj?.title || null))
      : (!esVarianteBaseFinal
          ? (formulaTitle || (!isDummyOrBaseVariant(selectedVariant?.nombre, producto?.nombre) ? selectedVariant?.nombre : null) || null)
          : null);

    const cleanBaseName = drinkHasSizes ? producto.nombre.replace(/\s*\d+\s*ml/gi, "").trim() : producto.nombre;
    let customName = isDrink
      ? displayDrinkTitle
      : (formulaTitle && formulaTitle !== cleanBaseName ? `${cleanBaseName} (${formulaTitle})` : cleanBaseName);

    const kitchenPrepQty = is2x1Promo ? quantity * 2 : quantity;
    if (is2x1Promo && !customName.toLowerCase().includes("2x1") && !customName.toLowerCase().includes("lleva 2")) {
      customName = `${customName} (Promo 2x1 - Paga 1 Lleva 2)`;
    }

    const safeRemovedIngredients = isDrink
      ? []
      : mergeRemovedIngredientNames(
          removedIngredients,
          observationValidation.matchedRemovable.map((m) => m.nombre)
        ).filter((r) => !isEssentialIngredient(r, producto));

    const isDrinkDietChip = Boolean(
      isDrink &&
      formulaTitle &&
      /sin az|light|zero|black|cero/i.test(formulaTitle) &&
      !String(customName || "").toLowerCase().includes("sin az") &&
      !String(customName || "").toLowerCase().includes("light")
    );

    const personalizacionesFormatted = isDrink
      ? [
          isDrinkDietChip ? `Versión: ${formulaTitle}` : null,
          selectedSizeObj?.label ? `Presentación: ${selectedSizeObj.label}` : null
        ].filter(Boolean)
      : safeRemovedIngredients.map((r) => `Sin ${r}`);

    let fullNotes = [];
    if (is2x1Promo) {
      fullNotes.push(`¡PROMO 2x1!: Preparar ${kitchenPrepQty} unidades (${quantity} pagada + ${kitchenPrepQty - quantity} gratis)`);
    }
    const eventToppingsForNote = eventInfo ? parseEventoInsumos(eventInfo) : [];
    if (eventToppingsForNote.length > 0) {
      fullNotes.push(`Topping Extra Evento (Gratis): ${formatEventoToppingsText(eventToppingsForNote)}`);
    }
    if (isComboWithDrinks && selectedDrinks.length > 0) {
      const drinksSummary = selectedDrinks
        .map((d) => `${d.cantidad || 1}x ${d.nombre}`)
        .join(", ");
      fullNotes.push(`Bebidas combo: ${drinksSummary}`);
    }
    if (personalizacionesFormatted.length > 0) {
      fullNotes.push(personalizacionesFormatted.join(", "));
    }
    if (customObservation.trim()) {
      fullNotes.push(customObservation.trim());
    }
    const finalObservationString = fullNotes.join(" • ");

    onConfirm({
      producto: {
        ...baseTargetProd,
        id: targetProdId,
        idProducto: targetProdId,
        idVariante: chosenVarId,
        idVarianteBase: isDrink
          ? (selectedSizeObj?.idVarianteBase ?? baseTargetProd?.idVarianteBase ?? null)
          : (producto?.idVarianteBase ?? null),
        esVarianteBase: esVarianteBaseFinal,
        varianteNombre: resolvedVarName,
        varianteDescripcion: !isDrink && !esVarianteBaseFinal ? (selectedVariant?.descripcion || null) : null,
        varianteEspecificaciones: !isDrink && !esVarianteBaseFinal ? (activeVariantSummary?.especificacionesVariante || null) : null,
        varianteCambios: resolvedVarChanges,
        esVarianteDeEvento: Boolean(!isDrink && !esVarianteBaseFinal && selectedVariant && isVariantFromEvent(selectedVariant)),
        nombrePersonalizado: customName,
        saborSeleccionado: isDrink ? null : (formulaTitle || cleanBaseName),
        configuracionCombo: comboConfig,
        precio: basePrice,
        stock: stockMaxRaw,
        imagen: effectiveHeroImage || heroImage,
        is2x1Promo,
        cantidadCocina: kitchenPrepQty
      },
      idVariante: chosenVarId,
      idProducto: targetProdId,
      esVarianteBase: esVarianteBaseFinal,
      varianteNombre: resolvedVarName,
      varianteDescripcion: !isDrink && !esVarianteBaseFinal ? (selectedVariant?.descripcion || null) : null,
      varianteEspecificaciones: !isDrink && !esVarianteBaseFinal ? (activeVariantSummary?.especificacionesVariante || null) : null,
      varianteCambios: resolvedVarChanges,
      esVarianteDeEvento: Boolean(!isDrink && !esVarianteBaseFinal && selectedVariant && isVariantFromEvent(selectedVariant)),
      cantidad: quantity,
      cantidadCocina: kitchenPrepQty,
      is2x1Promo,
      adiciones: isDrink ? [] : selectedAdditions,
      bebidas: isDrink ? [] : selectedDrinks,
      bebidasDelCombo: isComboWithDrinks ? selectedDrinks : [],
      isCombo: isComboWithDrinks,
      isComboWithDrinks,
      requiredDrinksPerUnit: requiredDrinkCountPerUnit,
      bebidasPermitidas: comboConfig?.bebidasPermitidas || [],
      sabor: isDrink ? null : (formulaTitle || cleanBaseName),
      personalizaciones: personalizacionesFormatted,
      ingredientesRemovidos: safeRemovedIngredients,
      observacion: finalObservationString,
      totalCalculado: grandTotal,
      splitFromOriginal: Boolean(editingCartItem && splitSingleUnit && Number(editingCartItem.cantidad || 1) > 1)
    });

    onClose();
  };

  const ambientGlowColor = isDrink ? brandMeta.color : "#d2414c";

  const hasRealRatings = reviewsData.total > 0;
  const effectiveRating = hasRealRatings ? reviewsData.promedio : Number(ratingsInfo?.promedio || 0);
  const effectiveReviewsTotal = hasRealRatings ? reviewsData.total : Number(ratingsInfo?.total || 0);

  // Early-return guard AFTER all hooks (React rules of hooks)
  if (!isOpen || !producto) return null;

  const liveSharedLimitBanner =
    !stockLimitAlert &&
    sharedMrpCheck?.isSharedConstrained &&
    sharedMrpCheck?.limitingInsumo ? (() => {
      const lim = sharedMrpCheck.limitingInsumo;
      const compList = Array.isArray(lim.competingProducts) ? lim.competingProducts : [];
      const compText =
        compList.length > 0
          ? `${compList.slice(0, 2).join(", ")}${compList.length > 2 ? ` y ${compList.length - 2} más` : ""}`
          : "otros productos de tu carrito";
      return (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-300/85 dark:border-amber-700/65 bg-amber-50/90 dark:bg-amber-950/40 px-3 py-2 text-[11px] font-semibold text-amber-900 dark:text-amber-200 shadow-2xs animate-in fade-in duration-150"
        >
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span className="leading-snug">
            {stockMax <= 0 ? (
              <>
                Sin cupo disponible ahora: <strong>{lim.nombre}</strong> ya está reservado al máximo en{" "}
                <strong>{compText}</strong>.
              </>
            ) : (
              <>
                Cupo en vivo ajustado a <strong>{stockMax} disp.</strong> por ingrediente compartido (
                <strong>{lim.nombre}</strong> en uso por <strong>{compText}</strong>).
              </>
            )}
          </span>
        </div>
      );
    })() : null;

  const mainStockAlertBanner = stockLimitAlert ? (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/45 px-3 py-2 text-[11.5px] font-bold text-red-700 dark:text-red-300 shadow-2xs animate-in fade-in duration-150"
    >
      <AlertCircle className="w-4 h-4 text-[#d2414c] dark:text-red-400 shrink-0 mt-0.5" />
      <span className="leading-snug">{stockLimitAlert}</span>
    </div>
  ) : liveSharedLimitBanner;

  const modalHeroAndTabs = (
    <>
          {/* ═══ 1. STUDIO EDITORIAL PHOTO STAGE (WARM PORCELAIN & HIGH LEGIBILITY) ═══ */}
          <div className={`relative w-full ${asPage ? "h-72 sm:h-84" : "h-60 sm:h-72"} bg-gradient-to-br from-[#faf5f5] via-[#fff7f7] to-[#f3ebeb] dark:from-[#15181d] dark:via-[#1a1d24] dark:to-[#121417] flex flex-col justify-between overflow-hidden border-b border-gray-200/80 dark:border-gray-800/80`}>
            {/* Subtle Ambient Pastel Glow */}
            {optimizedHeroImage && !imageError && (
              <div
                className="absolute inset-0 pointer-events-none transition-colors duration-500"
                style={{
                  background: `radial-gradient(ellipse at 50% 42%, rgba(210, 65, 76, 0.11) 0%, rgba(255, 255, 255, 0.5) 55%, transparent 78%)`
                }}
              />
            )}

            {/* Top-Left Unified Frosted Badges Row */}
            <div className={`relative z-20 pt-3.5 px-3.5 sm:px-4 ${asPage ? "" : "pr-14"} flex flex-wrap items-center gap-2`}>
              <span className="px-3 py-1 rounded-full bg-white/90 dark:bg-gray-900/85 backdrop-blur-md text-gray-800 dark:text-gray-100 border border-gray-200/80 dark:border-gray-700/80 text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-2xs whitespace-nowrap">
                <FoodIcon name={producto.nombre} category={producto.categoria} size={14} stroke={2} className="text-[#d2414c] shrink-0" />
                <span>{producto.categoria || "Plato Especial"}</span>
              </span>
              {eventInfo && (
                <span className="px-3 py-1 rounded-full bg-[#fff5f5]/95 dark:bg-red-950/85 text-[#bf3742] dark:text-red-200 border border-[#f5d5d5] dark:border-red-800/60 font-bold text-[11px] shadow-2xs inline-flex items-center gap-1.5 backdrop-blur-xs whitespace-nowrap">
                  <Sparkles className="w-3.5 h-3.5 text-[#d2414c] dark:text-red-300 shrink-0" />
                  <span>
                    {eventInfo.nombre}
                    {eventInfo.tipo === "Descuento" && eventInfo.discountPercent
                      ? ` · -${eventInfo.discountPercent}% OFF`
                      : eventInfo.tipo === "Promoción Precio"
                      ? " · Precio Promo"
                      : (eventInfo.tipo === "Añadir Insumos" || String(eventInfo.tipo).toLowerCase().includes("topping") || String(eventInfo.tipo).toLowerCase().includes("insumo"))
                      ? " · + Topping Extra"
                      : eventInfo.tipo === "PROMOCION_2X1"
                      ? " · 2x1"
                      : ""}
                  </span>
                </span>
              )}
              {eventInfo && (eventInfo.vigencia?.label || eventInfo.formattedDate) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/90 dark:bg-gray-900/85 text-gray-600 dark:text-gray-300 backdrop-blur-md border border-gray-200/80 dark:border-gray-700/80 shadow-2xs whitespace-nowrap">
                  <Clock className="w-3 h-3 text-[#d2414c] shrink-0" />
                  <span>{eventInfo.vigencia?.label || `Hasta ${eventInfo.formattedDate}`}</span>
                </span>
              )}
            </div>

            {/* Foreground Crisp Centered Food Stage */}
            <div className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center px-4 py-2">
              {optimizedHeroImage && !imageError ? (
                <img
                  key={optimizedHeroImage}
                  src={optimizedHeroImage}
                  alt={isCustomVariantSelected && selectedVariant?.nombre ? `${producto.nombre} - ${selectedVariant.nombre}` : producto.nombre}
                  width="320"
                  height="200"
                  decoding="async"
                  onError={(e) => {
                    if (isDrink) {
                      const fallback = isDietSelected ? OFFICIAL_DRINK_IMAGES.coca_cola_light : OFFICIAL_DRINK_IMAGES.coca_cola;
                      if (e.currentTarget.src !== fallback) {
                        e.currentTarget.src = fallback;
                        return;
                      }
                    } else if (!heroFallbackToBase && productImage && effectiveHeroImage !== productImage) {
                      setHeroFallbackToBase(true);
                      return;
                    }
                    setImageError(true);
                  }}
                  className={`${asPage ? "max-h-[168px] sm:max-h-[205px]" : "max-h-[132px] sm:max-h-[168px]"} w-auto max-w-[90%] object-contain rounded-2xl drop-shadow-[0_16px_22px_rgba(28,25,26,0.18)] dark:drop-shadow-[0_18px_28px_rgba(0,0,0,0.65)] select-none animate-in zoom-in-95 duration-300`}
                />
              ) : (
                <div className="flex items-center justify-center w-28 h-28 rounded-3xl bg-white/90 dark:bg-gray-800/80 border border-[#f5d5d5] dark:border-gray-700 shadow-sm">
                  <FoodIcon name={producto.nombre} category={producto.categoria} size={58} stroke={1.75} className="text-[#d2414c]" />
                </div>
              )}
            </div>

            {/* Clean Editorial Bottom Strip (Name & Price) */}
            <div className="relative z-20 px-4 sm:px-6 py-3 bg-white/90 dark:bg-gray-900/90 backdrop-blur-md border-t border-gray-200/70 dark:border-gray-800 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-lg sm:text-2xl font-extrabold leading-tight line-clamp-2 break-words text-gray-900 dark:text-white tracking-tight">
                  {isDrink
                    ? displayDrinkTitle
                    : (drinkHasSizes
                        ? `${producto.nombre.replace(/\s*400\s*ml/gi, "").trim()} ${selectedSizeObj.label}`
                        : producto.nombre)}
                </h2>
                {isDrink && (
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#fff5f5] dark:bg-red-950/40 text-[#bf3742] dark:text-red-300 border border-[#f5d5d5] dark:border-red-900/40">
                      {brandMeta.badge}
                    </span>
                    {drinkHasSizes && (
                      <span className="text-xs text-gray-500 dark:text-gray-400 font-semibold flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#d2414c]" />
                        <span>{selectedSizeObj.title}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Crisp Editorial Price Pill */}
              <div className="text-right shrink-0 bg-[#fff5f5] dark:bg-red-950/35 px-3.5 py-1.5 rounded-2xl border border-[#f5d5d5] dark:border-red-900/40">
                {hasDiscount && (
                  <span className="block text-[11px] text-gray-400 dark:text-gray-500 line-through font-semibold">
                    ${originalPrice.toLocaleString("es-CO")}
                  </span>
                )}
                <span className="text-base sm:text-xl font-black text-[#bf3742] dark:text-red-300 tabular-nums">
                  ${basePrice.toLocaleString("es-CO")}
                </span>
              </div>
            </div>
          </div>

          {/* Ratings & Quick Specs Sub-Bar (Clicking stars switches directly to Reseñas tab) */}
          <div className="px-4 sm:px-6 py-2.5 bg-[#faf8f8] dark:bg-gray-900/70 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveTab("resenas");
                setShowWriteReview(isReadOnlyReviews ? false : true);
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 font-semibold hover:bg-gray-50 dark:hover:bg-gray-700 transition cursor-pointer border border-gray-200/80 dark:border-gray-700 shadow-2xs group shrink-0 whitespace-nowrap"
              title={isReadOnlyReviews ? "Ver calificaciones y opiniones de clientes en la web" : "Ver calificaciones y escribir una reseña"}
            >
              {hasRealRatings ? (
                <>
                  <Star className="w-3.5 h-3.5 fill-[#be8636] text-[#be8636] group-hover:scale-110 transition-transform" />
                  <span className="font-extrabold text-gray-900 dark:text-white">{effectiveRating.toFixed(1)}</span>
                  <span className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">
                    ({effectiveReviewsTotal})
                  </span>
                </>
              ) : (
                <>
                  <Star className="w-3.5 h-3.5 text-[#be8636]" />
                  <span className="text-gray-600 dark:text-gray-300 font-medium text-[11px]">Sin opiniones aún</span>
                </>
              )}
              <span className="h-3 w-px bg-gray-200 dark:bg-gray-700 mx-0.5" />
              <span className="text-[11px] text-[#bf3742] dark:text-red-300 font-bold hover:underline">
                {isReadOnlyReviews ? "Ver opiniones" : "Calificar"}
              </span>
            </button>

            {/* Chips de especificaciones neutros y armónicos */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700/70 shadow-2xs whitespace-nowrap" title="Tiempo de preparación artesanal en cocina">
                <Clock className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400 shrink-0" />
                <span>{isDrink ? "Servido frío inmediato" : ficha?.tiempoPreparacion ? `Prep: ${ficha.tiempoPreparacion}-${ficha.tiempoPreparacion + 3} min` : "Prep: 12-15 min"}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700/70 shadow-2xs whitespace-nowrap" title="Rendimiento y porción">
                <Utensils className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400 shrink-0" />
                <span>{isDrink ? selectedSizeObj.porciones : (ficha?.rendimiento || "1 unidad")}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700/70 shadow-2xs whitespace-nowrap" title="Disponibilidad en tiempo real">
                <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${stockMax > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-[#bf3742]"}`} />
                <span className={stockMax > 0 ? "text-emerald-700 dark:text-emerald-400 font-bold tabular-nums" : "text-[#bf3742] font-bold"}>
                  {stockMax > 0 ? `${liveRemainingMainStock} disp.` : "Agotado"}
                </span>
              </span>
            </div>
          </div>

          {/* ═══ DESCRIPCIÓN COMPLETA DEL PLATILLO (ESTILO EDITORIAL SERENO) ═══ */}
          {(displayDescription || (!isDrink && activeVariantSummary?.especificaciones)) && (
            <div className="mx-4 sm:mx-6 mt-3.5 mb-2.5 p-3.5 sm:p-4 rounded-2xl bg-[#faf8f8] dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-700/70 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#fff5f5] dark:bg-red-950/40 border border-[#f5d5d5] dark:border-red-900/40 text-[#bf3742] dark:text-red-300 flex items-center justify-center shrink-0 mt-0.5">
                <UtensilsCrossed className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="font-bold text-[11px] text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Descripción & Especificaciones
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                    {isDrink
                      ? `${activeDrinkProfile?.baseTitle || brandMeta.badge}${selectedSizeObj?.label ? ` · ${selectedSizeObj.label}` : ""}`
                      : (selectedVariant && !selectedVariant.esOriginal && !selectedVariant.esVarianteBase
                          ? `Variante: ${selectedVariant.nombre}`
                          : "Receta de la Casa")}
                  </span>
                </div>
                {displayDescription && (
                  <p className="text-sm font-normal text-gray-700 dark:text-gray-200 leading-relaxed">
                    {displayDescription}
                  </p>
                )}
                {!isDrink && activeVariantSummary?.especificaciones && activeVariantSummary.especificaciones !== displayDescription && (
                  <p className="text-xs font-medium text-gray-600 dark:text-gray-300 mt-1.5 bg-white dark:bg-gray-900/60 px-2.5 py-1.5 rounded-lg border border-gray-200/70 dark:border-gray-700/60">
                    Especificaciones técnicas: {activeVariantSummary.especificaciones}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ═══ BENEFICIOS EXCLUSIVOS DEL EVENTO (UNIFICADO CHAZIN) ═══ */}
          {eventInfo && (
            <div className={`mx-4 sm:mx-6 mt-1 mb-3.5 p-4 rounded-2xl border shadow-xs ${EVENT_UI_THEME.panelBox}`}>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-md shrink-0 ${EVENT_UI_THEME.iconBox}`}>
                    <Sparkles className="w-5 h-5 text-rose-100" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-extrabold text-sm sm:text-base text-gray-900 dark:text-gray-100 leading-snug break-words">
                        {eventInfo.nombre}
                      </h4>
                      <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full shrink-0 ${EVENT_UI_THEME.pillSolid}`}>
                        Evento · {eventInfo.tipo === "Descuento"
                          ? "DESCUENTO"
                          : eventInfo.tipo === "Promoción Precio"
                          ? "PRECIO ESPECIAL"
                          : (eventInfo.tipo === "Añadir Insumos" || String(eventInfo.tipo).toLowerCase().includes("topping") || String(eventInfo.tipo).toLowerCase().includes("insumo"))
                          ? "TOPPING EXTRA GRATIS"
                          : eventInfo.tipo === "COMBO_ESPECIAL"
                          ? "COMBO AHORRO"
                          : eventInfo.tipo === "PROMOCION_2X1"
                          ? "PROMO 2X1"
                          : "ESPECIAL"}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed break-words mt-1">
                      {eventInfo.descripcion && !/^(test|prueba|asdf)$/i.test(eventInfo.descripcion.trim())
                        ? eventInfo.descripcion
                        : "Receta conmemorativa de edición limitada con precio y presentación especial."}
                    </p>
                  </div>
                </div>
              </div>

              {/* Grid simétrico y perfectamente balanceado en altura */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 pt-3 border-t border-[#d2414c]/20 dark:border-rose-800/50">
                {(() => {
                  const eventToppings = parseEventoInsumos(eventInfo);
                  const isToppingType =
                    eventInfo.tipo === "Añadir Insumos" ||
                    String(eventInfo.tipo).toLowerCase().includes("topping") ||
                    String(eventInfo.tipo).toLowerCase().includes("insumo");

                  if (isToppingType) {
                    return (
                      <div className="p-3 rounded-xl bg-white/90 dark:bg-gray-800/90 border border-[#d2414c]/25 dark:border-rose-900/50 sm:col-span-2 flex flex-col justify-center text-center shadow-2xs">
                        <p className="text-[10px] sm:text-[11px] text-[#bf3742] dark:text-rose-300 font-bold uppercase tracking-wider mb-0.5">
                          Toppings Incluidos Sin Costo
                        </p>
                        <p className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 break-words">
                          {eventToppings.length > 0
                            ? formatEventoToppingsText(eventToppings)
                            : "Toppings seleccionados gratis"}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <>
                      <div className="p-2.5 sm:p-3 rounded-xl bg-white/90 dark:bg-gray-800/90 border border-[#d2414c]/20 dark:border-rose-900/40 flex flex-col justify-center text-center shadow-2xs min-h-[66px]">
                        <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 font-semibold mb-0.5">Ahorro Directo</p>
                        <p className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400">
                          {eventInfo.savings > 0 ? `$${eventInfo.savings.toLocaleString('es-CO')} (-${eventInfo.discountPercent}%)` : `${eventInfo.discountPercent}% OFF`}
                        </p>
                      </div>
                      <div className="p-2.5 sm:p-3 rounded-xl bg-white/90 dark:bg-gray-800/90 border border-[#d2414c]/20 dark:border-rose-900/40 flex flex-col justify-center text-center shadow-2xs min-h-[66px]">
                        <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 font-semibold mb-0.5">
                          {eventToppings.length > 0 ? "Topping Extra" : "Receta Exclusiva"}
                        </p>
                        <p className="text-xs sm:text-sm font-black text-[#bf3742] dark:text-rose-200 truncate">
                          {eventToppings.length > 0 ? formatEventoToppingsText(eventToppings) : "100% Gourmet"}
                        </p>
                      </div>
                    </>
                  );
                })()}
                <div className="p-2.5 sm:p-3 rounded-xl bg-white/90 dark:bg-gray-800/90 border border-[#d2414c]/20 dark:border-rose-900/40 flex flex-col justify-center text-center shadow-2xs min-h-[66px]">
                  <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 font-semibold mb-0.5">Disponibilidad</p>
                  <p className={`text-xs sm:text-sm font-black ${eventInfo.vigencia?.urgente ? 'text-rose-600 dark:text-rose-400 animate-pulse' : 'text-[#bf3742] dark:text-rose-300'}`}>
                    {eventInfo.vigencia?.label || (eventInfo.formattedDate || "Limitada")}
                  </p>
                  {eventInfo.formattedDate && eventInfo.vigencia?.diasRestantes > 0 && (
                    <p className="text-[9.5px] text-gray-400 font-medium mt-0.5">Hasta {eventInfo.formattedDate}</p>
                  )}
                </div>
              </div>
              {renderSameEventTypeTags()}
            </div>
          )}

          {/* ═══ 2. TABS NAVIGATION (CONDICIONADO: BEBIDAS TIENEN SABORES; COMIDA TIENE PERSONALIZAR Y ADICIONES) ═══ */}
          {(!isDrink || hasDrinkPresentationTab || !isPosMode) && (
          <div className="px-3 sm:px-4 pt-2.5 pb-2 sticky top-0 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md z-10 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-1 sm:gap-1.5 p-1 bg-gray-100 dark:bg-gray-800/80 rounded-2xl w-full max-w-full overflow-x-auto no-scrollbar touch-scroll-x">
              {isDrink ? (
                <>
                  {hasDrinkPresentationTab && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("presentacion")}
                      className={`flex-1 min-w-0 py-2 px-1.5 sm:px-2.5 rounded-xl text-[11px] sm:text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                        activeTab === "presentacion"
                          ? "bg-white dark:bg-gray-900 text-[#d2414c] dark:text-red-400 shadow-sm"
                          : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{drinkHasSizes ? "Tamaño & Presentación" : "Variantes & Sabor"}</span>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black leading-none whitespace-nowrap inline-flex items-center justify-center transition-colors ${
                          activeTab === "presentacion"
                            ? "bg-[#d2414c] text-white shadow-xs"
                            : "bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300"
                        }`}
                      >
                        {drinkHasSizes ? (selectedSizeObj?.label || "400 ml") : (selectedVariant?.nombre || "Variantes")}
                      </span>
                    </button>
                  )}

                  {!isPosMode && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("resenas")}
                    className={`flex-1 min-w-0 py-2 px-1.5 sm:px-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                      activeTab === "resenas"
                        ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-red-300 shadow-sm"
                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                    }`}
                  >
                    <Star className="w-3.5 h-3.5 fill-[#be8636] text-[#be8636] shrink-0" />
                    <span>Reseñas</span>
                    {effectiveReviewsTotal > 0 && (
                      <span className="shrink-0 min-w-[16px] px-1.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] flex items-center justify-center font-bold leading-none whitespace-nowrap">
                        {effectiveReviewsTotal}
                      </span>
                    )}
                  </button>
                  )}
                </>
              ) : (
                <>
                  {hasRecipeTabContent && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("personalizar")}
                      className={`flex-1 py-2 px-2 sm:px-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0 ${
                        activeTab === "personalizar"
                          ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-red-300 shadow-sm"
                          : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                      }`}
                    >
                      <ChefHat className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {comboRecipeInfo.isComboProd && comboRecipeInfo.comboItems.length > 0
                          ? (eventInfo ? "Composición del Combo Promocional" : "Composición del Combo")
                          : customizableIngredients.length > 0
                            ? `Personalizar (${customizableIngredients.length})`
                            : "Mise & Place"}
                      </span>
                      {removedIngredients.length > 0 && (
                        <span className="shrink-0 min-w-[16px] px-1 py-0.5 rounded-full bg-[#d2414c] text-white text-[9.5px] flex items-center justify-center font-bold leading-none whitespace-nowrap">
                          -{removedIngredients.length}
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab("adiciones")}
                    className={`flex-1 min-w-0 py-2 px-1 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                      activeTab === "adiciones"
                        ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-red-300 shadow-sm"
                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    <span>Adiciones</span>
                    {selectedAdditions.length > 0 && (
                      <span className="shrink-0 min-w-[16px] px-1 py-0.5 rounded-full bg-[#d2414c] text-white text-[9.5px] flex items-center justify-center font-bold leading-none whitespace-nowrap">
                        {selectedAdditions.length}
                      </span>
                    )}
                  </button>

                  {availableBebidas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("bebidas")}
                      className={`flex-1 min-w-0 py-2 px-1 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                        activeTab === "bebidas"
                          ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-red-300 shadow-sm"
                          : isComboWithDrinks && !isComboDrinkComplete
                          ? "text-[#bf3742] dark:text-red-300 bg-[#fff5f5] dark:bg-red-950/30"
                          : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                      }`}
                    >
                      <FoodIcon name="drink" size={13} className="shrink-0" />
                      <span className="truncate">{isComboWithDrinks ? "Bebidas Combo" : "Bebidas"}</span>
                      {isComboWithDrinks ? (
                        <span className={`shrink-0 min-w-[16px] px-1 py-0.5 rounded-full text-[9.5px] flex items-center justify-center font-bold leading-none whitespace-nowrap ${
                          isComboDrinkComplete ? "bg-emerald-600 text-white" : "bg-[#d2414c] text-white"
                        }`}>
                          {totalSelectedDrinkQty}/{requiredDrinkCount}
                        </span>
                      ) : selectedDrinks.length > 0 ? (
                        <span className="shrink-0 min-w-[16px] px-1 py-0.5 rounded-full bg-[#d2414c] text-white text-[9.5px] flex items-center justify-center font-bold leading-none whitespace-nowrap">
                          {selectedDrinks.length}
                        </span>
                      ) : null}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab("resenas")}
                    className={`flex-1 min-w-0 py-2 px-1 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                      activeTab === "resenas"
                        ? "bg-white dark:bg-gray-900 text-[#bf3742] dark:text-red-300 shadow-sm"
                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                    }`}
                  >
                    <Star className="w-3.5 h-3.5 fill-[#be8636] text-[#be8636] shrink-0" />
                    <span>Reseñas</span>
                    {effectiveReviewsTotal > 0 && (
                      <span className="shrink-0 min-w-[16px] px-1 py-0.5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-[9.5px] flex items-center justify-center font-bold leading-none whitespace-nowrap">
                        {effectiveReviewsTotal}
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
          )}
    </>
  );

  const switchableProducts = useMemo(() => {
    if (!editingCartItem || !onSwitchProduct || !Array.isArray(productosList) || productosList.length <= 1) {
      return [];
    }
    const currentCatId = Number(producto?.idCategoriaProducto || producto?.categoriaId || 0);
    const currentCatName = String(producto?.categoriaNombre || producto?.categoria?.nombre || producto?.categoria || "")
      .toLowerCase()
      .trim();
    const activeEligible = productosList.filter((p) => {
      const st = Number(p?.stock !== undefined ? p.stock : p?.stockActual ?? 0);
      const agot = Boolean(p?.agotado || st <= 0 || p?.estado === "Inactivo" || p?.estado === 0);
      return !agot;
    });
    if (showAllSwitchCategories) {
      return activeEligible;
    }
    const sameCategory = activeEligible.filter((p) => {
      if (isDrink) return isDrinkProduct(p);
      if (isDrinkProduct(p)) return false;
      const pCatId = Number(p?.idCategoriaProducto || p?.categoriaId || 0);
      const pCatName = String(p?.categoriaNombre || p?.categoria?.nombre || p?.categoria || "")
        .toLowerCase()
        .trim();
      if (currentCatId > 0 && pCatId > 0) return pCatId === currentCatId;
      if (currentCatName && pCatName) return pCatName === currentCatName || pCatName.includes(currentCatName);
      return true;
    });
    return sameCategory.length > 1 ? sameCategory : activeEligible.filter((p) => (isDrink ? isDrinkProduct(p) : !isDrinkProduct(p)));
  }, [editingCartItem, onSwitchProduct, productosList, producto, isDrink, showAllSwitchCategories]);

  const configuratorPanels = (
          <div
            className={
              asPage
                ? "h-[480px] sm:h-[520px] overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4 scrollbar-thin"
                : "h-[370px] sm:h-[400px] overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4 scrollbar-thin"
            }
          >
            {/* ─── PANEL DE EDICIÓN RÁPIDA DESDE EL CARRITO (CAMBIAR PLATO / VARIANTE / SEPARAR UNIDAD) ─── */}
            {editingCartItem && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-gray-800/80 border border-slate-200/90 dark:border-gray-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#d2414c]/10 text-[#d2414c] dark:text-red-400 flex items-center justify-center shrink-0">
                      <Pencil className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                        Editando de tu carrito: {editingCartItem.nombre}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-gray-400">
                        {isDrink
                          ? "Cambia el tamaño (400 ml, 1.5 L, 2.5 L) o elige otra bebida"
                          : "Cambia de variante, elige otra hamburguesa/plato o ajusta ingredientes"}
                      </p>
                    </div>
                  </div>
                </div>

                {Number(editingCartItem.cantidad || 1) > 1 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSplitSingleUnit(false);
                        setQuantity(Math.max(1, Number(editingCartItem.cantidad || 1)));
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer text-left flex items-center justify-between gap-2 ${
                        !splitSingleUnit
                          ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900 shadow-2xs"
                          : "bg-white dark:bg-gray-900 border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300"
                      }`}
                    >
                      <span>Actualizar las {editingCartItem.cantidad} unidades</span>
                      {!splitSingleUnit && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSplitSingleUnit(true);
                        setQuantity(1);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer text-left flex items-center justify-between gap-2 ${
                        splitSingleUnit
                          ? "bg-[#d2414c] border-[#d2414c] text-white shadow-2xs"
                          : "bg-white dark:bg-gray-900 border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300"
                      }`}
                    >
                      <span>Separar solo 1 unidad diferente</span>
                      {splitSingleUnit && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  </div>
                )}

                {switchableProducts.length > 1 && (
                  <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-gray-700/80">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-gray-300">
                        {isDrink ? "¿Prefieres otra bebida?" : "¿Prefieres cambiar por otro plato?"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllSwitchCategories((prev) => !prev)}
                        className="text-[11px] font-bold text-[#d2414c] dark:text-red-400 hover:underline cursor-pointer"
                      >
                        {showAllSwitchCategories ? "Solo misma categoría" : "Ver todo el menú"}
                      </button>
                    </div>
                    <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1">
                      {switchableProducts.map((cand) => {
                        const candId = cand.id || cand.idProducto;
                        const isCurrentProd = String(candId) === String(producto?.id || producto?.idProducto);
                        const candImg = isDrinkProduct(cand)
                          ? resolveDrinkImage(cand)
                          : cand.imagen || cand.imagenUrl || "";
                        return (
                          <button
                            key={candId}
                            type="button"
                            onClick={() => {
                              if (!isCurrentProd) onSwitchProduct?.(cand);
                            }}
                            className={`shrink-0 w-44 p-2 rounded-xl border text-left flex items-center gap-2 transition cursor-pointer ${
                              isCurrentProd
                                ? "bg-white dark:bg-gray-900 border-[#d2414c] ring-1 ring-[#d2414c]/30 shadow-2xs"
                                : "bg-white/90 dark:bg-gray-900/70 border-slate-200/80 dark:border-gray-700 hover:border-slate-300"
                            }`}
                          >
                            {candImg ? (
                              <img
                                src={getOptimizedImageUrl(candImg, 96)}
                                alt={cand.nombre}
                                width="36"
                                height="36"
                                loading="lazy"
                                decoding="async"
                                className="w-9 h-9 rounded-lg object-cover bg-slate-100 dark:bg-gray-800 shrink-0"
                              />
                            ) : (
                              <FoodIconBadge name={cand.nombre} size="sm" className="shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-bold text-slate-900 dark:text-gray-100 truncate">
                                {cand.nombre}
                              </p>
                              <p className="text-[10.5px] font-extrabold text-[#d2414c] dark:text-red-400 tabular-nums">
                                ${Number(cand.precio || 0).toLocaleString("es-CO")}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
            {/* ─── TAB 0: VARIANTES SIN TAMAÑO PARA BEBIDAS ─── */}
            {!drinkHasSizes && isDrink && activeTab === "presentacion" && (drinkFormulaVariants.length > 1 || realVariants.length > 1) && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <ProductVariantInspector
                  producto={{ ...producto, fichaTecnica: liveFicha || producto?.fichaTecnica }}
                  variants={drinkFormulaVariants.length > 0 ? drinkFormulaVariants : realVariants}
                  selectedKey={selectedVariant?.idVariante || selectedVariant?.id || "BASE"}
                  onSelect={(key, vObj) => {
                    if (vObj) handleSelectDrinkFormula(vObj);
                  }}
                  basePrice={Number(producto?.precio || 0)}
                  includeBaseOption={false}
                  isDrink={true}
                  title="Presentaciones y fórmulas disponibles"
                />
              </div>
            )}

            {/* ─── TAB 0: TAMAÑOS DE BEBIDA (ULTRA PREMIUM FAST FOOD SELECTOR) ─── */}
            {drinkHasSizes && activeTab === "presentacion" && (
              <div className="space-y-5 animate-in fade-in duration-200">
                {/* 1. SECCIÓN: TAMAÑO & PRESENTACIÓN (400 ml, 1.5 Litros, 2.5 Litros) */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div>
                      <h3 className="text-sm font-black text-gray-900 dark:text-gray-100 flex items-center gap-1.5 uppercase tracking-wide">
                        <Layers className="w-4 h-4 text-[#d2414c]" />
                        Tamaño & Presentación
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {exclusiveSizeNotice
                          ? "Presentación disponible para esta versión:"
                          : "Selecciona el tamaño ideal para refrescarte:"}
                      </p>
                    </div>
                    <span className="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-[#d2414c] dark:text-red-400 border border-red-200 dark:border-red-900/40 whitespace-nowrap shrink-0">
                      {selectedSizeObj.label}
                    </span>
                  </div>

                  <div className={`grid grid-cols-1 gap-3 ${displayedDrinkSizes.length === 1 ? "sm:grid-cols-1 max-w-xs" : displayedDrinkSizes.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
                    {displayedDrinkSizes.map((size) => {
                      const isSelected = selectedSizeId === size.id;
                      const displayPrice = Number(size.price || 0);
                      const isSizeSoldOut = Boolean(size.agotado || Number(size.stock ?? 0) <= 0);
                      const bottleImg = getOptimizedImageUrl(
                        size.imagen ||
                          getDrinkBottleImageForProfile(size.id, activeDrinkProfile, effectiveDrinkProduct?.imagen || productImage),
                        120
                      );

                      return (
                        <button
                          key={`${size.idProducto || "p"}-${size.id}`}
                          type="button"
                          disabled={isSizeSoldOut}
                          onClick={() => !isSizeSoldOut && handleSelectDrinkSize(size.id)}
                          className={`text-left p-3.5 rounded-2xl border-2 transition-all select-none relative flex flex-col justify-between group ${
                            isSizeSoldOut
                              ? "border-gray-200 dark:border-gray-800 bg-gray-100/80 dark:bg-gray-900/50 opacity-60 cursor-not-allowed"
                              : isSelected
                                ? "border-[#d2414c] bg-red-50/70 dark:bg-red-950/30 shadow-md ring-2 ring-red-400/30 scale-[1.01] cursor-pointer"
                                : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/80 hover:border-gray-300 dark:hover:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer"
                          }`}
                        >
                          {/* Top Row: Bottle Thumbnail + Tag + Radio Check */}
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className={`w-11 h-14 rounded-xl flex items-center justify-center p-1 border transition-all shrink-0 ${
                                isSelected
                                  ? "bg-white dark:bg-gray-900 border-red-300 dark:border-red-900 shadow-sm"
                                  : "bg-gray-50 dark:bg-gray-850 border-gray-200 dark:border-gray-700"
                              }`}>
                                <img
                                  key={bottleImg}
                                  src={bottleImg}
                                  alt={`${activeDrinkProfile?.baseTitle || producto?.nombre} ${size.label}`}
                                  width="44"
                                  height="56"
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => {
                                    const fallback = getDrinkBottleImageForProfile(size.id, activeDrinkProfile);
                                    if (fallback && e.currentTarget.src !== fallback) {
                                      e.currentTarget.src = fallback;
                                    }
                                  }}
                                  className="max-h-full max-w-full object-contain drop-shadow-md transition-transform duration-200 group-hover:scale-110"
                                />
                              </div>
                              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                                isSelected
                                  ? "bg-[#d2414c] text-white shadow-xs"
                                  : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300"
                              }`}>
                                {size.tag}
                              </span>
                            </div>

                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all shrink-0 ${
                                isSelected
                                  ? "border-[#d2414c] bg-[#d2414c] text-white"
                                  : "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800"
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                          </div>

                          {/* Middle: Title & Subtext */}
                          <div className="my-1">
                            <h4 className="font-black text-sm text-gray-900 dark:text-gray-100">
                              {size.label}
                            </h4>
                            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 line-clamp-1 mt-0.5">
                              {size.subtext}
                            </p>
                          </div>

                          {/* Bottom: Price */}
                          <div className="mt-2.5 pt-2 border-t border-gray-150 dark:border-gray-700/60 flex items-center justify-between">
                            {isSizeSoldOut ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                Agotado
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500">
                                Precio
                              </span>
                            )}
                            <span className="text-sm font-black text-gray-900 dark:text-gray-100 tabular-nums">
                              ${displayPrice.toLocaleString("es-CO")}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Banner explicativo dinámico (sin fallback): aparece solo si esta versión tiene 1 tamaño
                      y al menos otra variante de la misma bebida sí tiene tamaños/presentaciones adicionales */}
                  {exclusiveSizeNotice && (
                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-300 text-xs mt-3 animate-in fade-in duration-200">
                      <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">{exclusiveSizeNotice.title}</p>
                        <p className="text-[11px] text-amber-700/90 dark:text-amber-400/90 mt-0.5">
                          La versión <strong>{exclusiveSizeNotice.currentVersionName}</strong> únicamente está disponible en presentación de {exclusiveSizeNotice.sizeLabel}. {exclusiveSizeNotice.sizesLeadPhrase} a{" "}
                          {exclusiveSizeNotice.isReferenceOriginal ? "la versión tradicional de " : ""}
                          <strong>{exclusiveSizeNotice.referenceVariantName}</strong>.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Variantes de Sabor (ej. Pepsi Regular vs Pepsi Light) */}
                {drinkFormulaVariants.length > 1 && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-sm font-black text-gray-900 dark:text-gray-100 flex items-center gap-1.5 uppercase tracking-wide">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        Variante
                      </h3>
                      <span className="text-[10.5px] font-bold text-gray-500 dark:text-gray-400">
                        {selectedVariant?.nombre || "Selecciona tu variante preferida"}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {drinkFormulaVariants.map((variant) => {
                        const isSelected = String(selectedVariant?.idVariante || selectedVariant?.id) === String(variant.idVariante || variant.id) ||
                          (variant.esOriginal && (!selectedVariant || selectedVariant.esOriginal));
                        const varProf = detectDrinkProfile(producto, variant);
                        const meta = getDrinkBrandMeta(varProf.baseTitle || variant.nombre || producto.nombre);
                        const varSizes = buildDrinkSizeOptions({
                          baseProduct: producto,
                          selectedFlavorVariant: variant,
                          productosList
                        });
                        const varExclusiveNotice = buildExclusiveDrinkSizeNotice({
                          baseProduct: producto,
                          selectedFlavorVariant: variant,
                          formulaVariants: drinkFormulaVariants,
                          displayedSizes: varSizes,
                          productosList
                        });
                        const isSingleExclusiveSize = Boolean(varExclusiveNotice);
                        const sizeSummaryText = varSizes.length > 1
                          ? `Tamaños: ${varSizes.map((s) => s.shortLabel).join(" · ")}`
                          : isSingleExclusiveSize
                            ? `Disponible exclusivamente en ${varExclusiveNotice.sizeLabel}`
                            : "";

                        const varImg =
                          variant.imagen ||
                          getDrinkBottleImageForProfile("400ml", varProf, producto.imagen);

                        const subtitle = isSingleExclusiveSize
                          ? `${varProf.isDiet ? "Cero azúcar • " : ""}${sizeSummaryText}`
                          : variant.esOriginal
                            ? `Sabor clásico tradicional${sizeSummaryText ? ` • ${sizeSummaryText}` : ""}`
                            : `${varProf.isDiet ? "Cero azúcar, sin calorías" : "Sabor refrescante"}${sizeSummaryText ? ` • ${sizeSummaryText}` : ""}`;

                        const isFlavorSoldOut = varSizes.length > 0
                          ? varSizes.every((s) => Boolean(s.agotado || Number(s.stock ?? 0) <= 0))
                          : Boolean(variant.agotado || (variant.stock !== undefined && Number(variant.stock) <= 0));

                        return (
                          <button
                            key={variant.idVariante || variant.id || variant.nombre}
                            type="button"
                            disabled={isFlavorSoldOut}
                            onClick={() => !isFlavorSoldOut && handleSelectDrinkFormula(variant)}
                            className={`w-full text-left p-3 rounded-2xl border text-xs flex items-center justify-between gap-3 transition-all select-none ${
                              isFlavorSoldOut
                                ? "border-gray-200 dark:border-gray-800 bg-gray-100/80 dark:bg-gray-900/50 opacity-60 cursor-not-allowed"
                                : isSelected
                                  ? "border-[#d2414c] bg-red-50/70 dark:bg-red-950/30 shadow-xs ring-2 ring-red-400/40 cursor-pointer active:scale-[0.99]"
                                  : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/80 hover:border-gray-300 hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer active:scale-[0.99]"
                            }`}
                          >
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-gray-800 overflow-hidden shrink-0 border border-gray-200 dark:border-gray-700 flex items-center justify-center p-1">
                                <img
                                  src={getOptimizedImageUrl(varImg, 120)}
                                  alt={variant.nombre}
                                  width="40"
                                  height="40"
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => {
                                    const fallback = getDrinkBottleImageForProfile("400ml", varProf) || productImage;
                                    if (fallback && e.currentTarget.src !== fallback) {
                                      e.currentTarget.src = fallback;
                                    }
                                  }}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-gray-900 dark:text-gray-100 font-black text-xs sm:text-sm truncate">
                                    {variant.nombre}
                                  </p>
                                  {isFlavorSoldOut ? (
                                    <span className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0">
                                      Agotado
                                    </span>
                                  ) : (
                                    <span className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-md shrink-0 ${
                                      isSingleExclusiveSize
                                        ? "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800"
                                        : meta.badgeColor
                                    }`}>
                                      {isSingleExclusiveSize
                                        ? `Solo ${varExclusiveNotice.sizeShortLabel}`
                                        : (variant.esOriginal ? "Original" : (meta.badge || "Especial"))}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">
                                  {isFlavorSoldOut ? "Sin disponibilidad en este momento" : subtitle}
                                </p>
                              </div>
                            </div>
                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                                isSelected && !isFlavorSoldOut
                                  ? "border-[#d2414c] bg-[#d2414c] text-white"
                                  : "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800"
                              }`}
                            >
                              {isSelected && !isFlavorSoldOut && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ─── TAB 1: PERSONALIZAR INGREDIENTES (MISE EN PLACE CON LÓGICA HUMANA DE COCINA) ─── */}
            {!isDrink && activeTab === "personalizar" && eventInfo && (!asPage || parseEventoInsumos(eventInfo).length > 0) && (
              <EventoToppingsCard event={eventInfo} />
            )}
            {!isDrink && activeTab === "personalizar" && !(comboRecipeInfo.isComboProd && comboRecipeInfo.comboItems.length > 0) && (personalizables.length > 0 || foodVariants.length > 0) && (
              <div className={asPage ? "space-y-3.5" : "space-y-5"}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="text-sm font-black text-slate-900 dark:text-gray-100 flex items-center gap-1.5">
                      <ChefHat className="w-4 h-4 text-[#d2414c] dark:text-red-400" />
                      <span>Personalización de Receta</span>
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-gray-400">
                      Elige tu variante y ajusta ingredientes opcionales
                    </span>
                  </div>
                  {removedIngredients.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRemovedIngredients([])}
                      className="text-xs font-bold text-[#d2414c] dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Restablecer receta original
                    </button>
                  )}
                </div>

                {/* ── SECCIÓN 0: SELECTOR E INSPECTOR DE VARIANTES (PRECIO, QUÉ CAMBIA Y ESPECIFICACIONES) ── */}
                {foodVariants.filter((fv) => !fv.esOriginal).length > 0 && (
                  <ProductVariantInspector
                    producto={{ ...producto, fichaTecnica: liveFicha || producto?.fichaTecnica }}
                    variants={foodVariants.filter((fv) => !fv.esOriginal)}
                    selectedKey={selectedVariant && !selectedVariant.esOriginal && !selectedVariant.esVarianteBase ? selectedVariant.idVariante : "BASE"}
                    onSelect={(key, vObj) => {
                      if (key === "BASE" || !vObj) {
                        setSelectedVariant(foodVariants.find((fv) => fv.esOriginal) || null);
                      } else {
                        setSelectedVariant(vObj);
                      }
                    }}
                    basePrice={Number(producto?.precio || 0)}
                    getPriceInfo={(vObj) => resolveFoodVariantPrice(vObj)}
                    includeBaseOption={true}
                    baseOptionLabel={asPage ? "Clásica Original" : "Preparación Clásica / Estándar"}
                    isDrink={false}
                    title="Elige tu versión o variante"
                    wideLayout={asPage}
                  />
                )}

                {/* ── SECCIÓN 1: INGREDIENTES BASE OBLIGATORIOS (BARRA INLINE ULTRA COMPACTA EN MODO PÁGINA) ── */}
                {baseIngredients.length > 0 && (
                  asPage ? (
                    <div className="bg-slate-50/90 dark:bg-gray-800/45 border border-slate-200/80 dark:border-gray-700/70 rounded-xl px-3 py-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-extrabold text-slate-700 dark:text-gray-300 inline-flex items-center gap-1 mr-1 shrink-0">
                        <Lock className="w-3 h-3 text-slate-400" />
                        <span>Base fija:</span>
                      </span>
                      {baseIngredients.map((baseIng) => (
                        <span
                          key={baseIng.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-gray-900/80 border border-slate-200/80 dark:border-gray-700/80 text-[11px] font-bold text-slate-700 dark:text-gray-200"
                        >
                          <FoodIcon name={baseIng.icono || baseIng.nombre} size={13} stroke={1.75} className="text-slate-500 shrink-0" />
                          <span>{baseIng.nombre}</span>
                          {baseIng.variantStatus?.isExtra && (
                            <span className="text-[9.5px] font-extrabold px-1 py-0.2 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
                              {baseIng.variantStatus.shortBadge}
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-slate-50/90 dark:bg-gray-800/45 border border-slate-200/80 dark:border-gray-700/70 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-gray-200">
                          <ShieldCheck className="w-4 h-4 text-slate-600 dark:text-gray-300 shrink-0" />
                          <span>Base esencial de la preparación</span>
                        </div>
                        <span className="text-[10px] font-bold bg-slate-200/80 dark:bg-gray-700 text-slate-700 dark:text-gray-300 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Fijos en cocina
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {baseIngredients.map((baseIng) => (
                          <div
                            key={baseIng.id}
                            className={`p-2.5 rounded-xl flex items-center justify-between gap-2 select-none border ${
                              baseIng.variantStatus?.kind === "reemplazo"
                                ? "bg-slate-100/80 dark:bg-gray-800 border-slate-300 dark:border-gray-600"
                                : baseIng.variantStatus?.isExtra
                                  ? "bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60"
                                  : "bg-white dark:bg-gray-900/70 border-slate-200/80 dark:border-gray-700/70"
                            }`}
                            title={baseIng.variantStatus?.badgeText || "Ingrediente esencial de la receta (no removible)"}
                          >
                            <span className="flex items-center gap-2.5 min-w-0 flex-1 text-xs font-bold text-slate-800 dark:text-gray-200">
                              <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-gray-800 flex items-center justify-center shrink-0 text-slate-700 dark:text-gray-300">
                                <FoodIcon name={baseIng.icono || baseIng.nombre} size={15} stroke={1.75} />
                              </span>
                              <span className="min-w-0 flex-1 text-left">
                                <span className="block truncate">{baseIng.nombre}</span>
                                {baseIng.variantStatus?.isExtra && (
                                  <span
                                    className={`inline-block max-w-full truncate mt-0.5 text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-md border ${
                                      baseIng.variantStatus.kind === "reemplazo"
                                        ? "bg-slate-200/80 text-slate-800 border-slate-300 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600"
                                        : "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700"
                                    }`}
                                  >
                                    {baseIng.variantStatus.shortBadge}
                                  </span>
                                )}
                              </span>
                            </span>
                            <span className="text-[10px] font-bold text-slate-500 dark:text-gray-400 bg-slate-100 dark:bg-gray-800 px-2 py-0.5 rounded-md shrink-0 flex items-center gap-1">
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 stroke-[2.5]" /> Base
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                )}

                {/* ── SECCIÓN 2: INGREDIENTES PERSONALIZABLES (GRILLA DE 3 COLUMNAS EN PANTALLA ANCHA) ── */}
                {customizableIngredients.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p className="text-xs font-extrabold text-slate-800 dark:text-gray-200">
                        Ingredientes opcionales (toca para retirar o incluir)
                      </p>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
                        Sin costo adicional
                      </span>
                    </div>

                    <div className={asPage ? "grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-2" : "grid grid-cols-1 sm:grid-cols-2 gap-2.5"}>
                      {customizableIngredients.map((ing) => {
                        const isRemoved = removedIngredients.includes(ing.nombre);
                        return (
                          <button
                            key={ing.id}
                            type="button"
                            onClick={() => toggleRemoveIngredient(ing.nombre)}
                            className={`${asPage ? "p-2.5 rounded-xl" : "p-3 rounded-2xl"} border text-xs font-bold transition-all flex items-center justify-between gap-2 cursor-pointer active:scale-[0.99] select-none ${
                              isRemoved
                                ? "border-[#d2414c]/60 bg-red-50/60 dark:bg-red-950/30 text-[#bf3742] dark:text-red-300 shadow-2xs ring-1 ring-[#d2414c]/25"
                                : ing.variantStatus?.isExtra
                                  ? "border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/40 dark:bg-emerald-950/20 text-slate-900 dark:text-gray-100 hover:bg-emerald-50/70"
                                  : "border-slate-200/90 dark:border-gray-700/80 bg-white dark:bg-gray-800/80 text-slate-800 dark:text-gray-200 hover:border-slate-300 dark:hover:border-gray-600 hover:bg-slate-50/70 dark:hover:bg-gray-800"
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0 flex-1">
                              <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                isRemoved
                                  ? "bg-red-100 dark:bg-red-950/60 text-[#d2414c] dark:text-red-400"
                                  : "bg-slate-100 dark:bg-gray-700/80 text-slate-700 dark:text-gray-200"
                              }`}>
                                <FoodIcon name={ing.icono || ing.nombre} size={15} stroke={1.75} />
                              </span>
                              <span className="min-w-0 flex-1 text-left">
                                <span className={`block truncate ${isRemoved ? "line-through opacity-75" : ""}`}>
                                  {ing.nombre}
                                </span>
                                {ing.variantStatus?.isExtra && (
                                  <span className="inline-block max-w-full truncate mt-0.5 text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                                    {ing.variantStatus.shortBadge}
                                  </span>
                                )}
                              </span>
                            </span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0 transition-colors ${
                                isRemoved
                                  ? "bg-[#d2414c] text-white"
                                  : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50"
                              }`}
                            >
                              {isRemoved ? "Sin" : "Con"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-gray-400 italic">
                    Este plato se prepara exclusivamente con sus ingredientes esenciales de receta.
                  </p>
                )}

                {/* Banner de orden personalizada para cocina */}
                {removedIngredients.length > 0 && (
                  <div className="p-3 bg-red-50/70 dark:bg-red-950/25 rounded-2xl border border-[#d2414c]/30 dark:border-red-900/50 flex items-center gap-2 text-xs">
                    <Info className="w-4 h-4 text-[#d2414c] dark:text-red-400 shrink-0" />
                    <p className="text-[#bf3742] dark:text-red-300 font-bold">
                      Comanda a cocina:{" "}
                      <span className="underline">
                        Sin {removedIngredients.map((r) => r.toLowerCase()).join(", Sin ")}
                      </span>
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ─── TAB 1B: COMPOSICIÓN DEL COMBO (ESTÁNDAR O PROMOCIONAL) ─── */}
            {!isDrink && activeTab === "personalizar" && (comboRecipeInfo.comboItems.length > 0 || (!personalizables.length && comboRecipeInfo.steps.length > 0)) && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {comboRecipeInfo.comboItems.length > 0 && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-slate-900 dark:text-gray-100 flex items-center gap-1.5">
                          <ChefHat className="w-4 h-4 text-[#d2414c] shrink-0" />
                          <span>
                            {comboRecipeInfo.isComboProd
                              ? (eventInfo ? "Composición del Combo Promocional" : "Composición del Combo")
                              : (eventInfo ? "Componentes de la Promoción" : "Composición del Plato")}
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-gray-400">
                          {eventInfo
                            ? "Productos y acompañamientos incluidos en esta oferta:"
                            : "Productos y acompañamientos incluidos en este combo:"}
                        </p>
                      </div>
                      <span className="text-[10.5px] font-extrabold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border border-slate-200 dark:border-gray-700 shrink-0">
                        {comboRecipeInfo.comboItems.length} {comboRecipeInfo.comboItems.length === 1 ? "producto" : "productos"}
                      </span>
                    </div>

                    <div className="bg-slate-50/90 dark:bg-gray-800/45 border border-slate-200/80 dark:border-gray-700/70 rounded-2xl p-3.5 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-gray-200">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{eventInfo ? "Qué incluye esta promoción" : "Qué incluye este combo"}</span>
                      </div>
                      <div className="space-y-2">
                        {comboRecipeInfo.comboItems.map((item) => (
                          <div
                            key={item.id}
                            className="w-full p-3 rounded-xl bg-white dark:bg-gray-900/80 border border-slate-200/80 dark:border-gray-700/70 shadow-2xs transition-colors"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="flex items-center gap-2.5 min-w-0 flex-1 text-xs sm:text-[13px] font-bold text-slate-900 dark:text-gray-100 leading-snug">
                                <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-gray-800 flex items-center justify-center shrink-0 text-[#d2414c] dark:text-red-400">
                                  <FoodIcon name={item.nombre} size={16} stroke={1.75} />
                                </span>
                                <span>{item.nombre}</span>
                              </span>
                              <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/40 px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0 flex items-center gap-1">
                                <Check className="w-3 h-3 stroke-[3]" /> {item.tag}
                              </span>
                            </div>
                            {Array.isArray(item.ingredientes) && item.ingredientes.length > 0 && (
                              <div className="mt-2 pt-2 border-t border-slate-100 dark:border-gray-800 pl-10 flex flex-wrap gap-1.5">
                                {item.ingredientes.map((ing, iIdx) => (
                                  <span
                                    key={iIdx}
                                    className="inline-flex items-center text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-slate-100/80 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700 text-slate-700 dark:text-gray-300"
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

                {comboRecipeInfo.comboItems.length === 0 && comboRecipeInfo.steps.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-800/70 border border-slate-200 dark:border-gray-700 space-y-2">
                    <p className="text-xs font-black text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#d2414c]" />
                      Preparación al momento en cocina
                    </p>
                    <ol className="space-y-1.5 text-xs text-slate-600 dark:text-gray-300 list-decimal list-inside">
                      {comboRecipeInfo.steps.map((step, idx) => (
                        <li key={idx} className="leading-relaxed">{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {comboRecipeInfo.isComboProd && comboRecipeInfo.includedDrinksCount > 0 && availableBebidas.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-[#d2414c]/10 dark:bg-red-950/60 text-[#d2414c] dark:text-red-400 flex items-center justify-center shrink-0">
                        <FoodIcon name="drink" size={16} />
                      </span>
                      <p className="text-slate-800 dark:text-gray-200 font-semibold">
                        Elige tus bebidas ({comboRecipeInfo.includedDrinksCount} {comboRecipeInfo.includedDrinksCount === 1 ? "incluida" : "incluidas"}) en la pestaña <strong className="font-black">Bebidas</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("bebidas")}
                      className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#d2414c] dark:hover:bg-[#bf3742] text-white font-bold text-xs shrink-0 transition cursor-pointer"
                    >
                      Elegir bebidas →
                    </button>
                  </div>
                )}

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200/80 dark:border-gray-700/80 flex items-start gap-2 text-xs text-slate-600 dark:text-gray-300">
                  <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <p>
                    Si necesitas retirar o ajustar algún ingrediente puntual (ej. <em>“sin cebolla”</em> o <em>“salsas aparte”</em>), indícalo en <strong>Instrucciones o Notas Especiales</strong> abajo o agrega complementos en <strong>Adiciones</strong>.
                  </p>
                </div>
              </div>
            )}

            {/* ─── TAB 2: ADICIONES GOURMET (SIN LÍMITE ARTIFICIAL — CONTROLADAS POR STOCK VIGENTE REAL) ─── */}
            {!isDrink && activeTab === "adiciones" && (
              <div className="space-y-3.5 animate-in fade-in duration-150">
                {(() => {
                  const totalAddsSelected = selectedAdditions.reduce(
                    (sum, x) => sum + Math.max(1, Number(x.cantidad || 1)),
                    0
                  );
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-slate-900 dark:text-gray-100 flex items-center gap-1.5">
                          <Flame className="w-4 h-4 text-[#d2414c] dark:text-red-400" />
                          <span>Toppings y Extras Gourmet</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-gray-400">
                          Agrega todas las porciones que desees según disponibilidad vigente en inventario:
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {totalAddsSelected > 0 && (
                          <span className="text-[11px] font-extrabold text-[#d2414c] dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/60 px-2.5 py-1 rounded-full tabular-nums">
                            {totalAddsSelected} {totalAddsSelected === 1 ? "extra elegido" : "extras elegidos"}
                          </span>
                        )}
                        <span className="text-[11px] font-extrabold text-slate-500 dark:text-gray-400 bg-slate-100 dark:bg-gray-800 px-2.5 py-1 rounded-full">
                          {filteredAdiciones.length} opciones
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {filteredAdiciones.length === 0 ? (
                  <div className="p-6 text-center rounded-2xl bg-slate-50 dark:bg-gray-800/50 border border-dashed border-slate-200 dark:border-gray-700 text-xs text-slate-500 dark:text-gray-400">
                    No hay adiciones disponibles en este momento.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredAdiciones.map((ad) => {
                      const adId = ad.idAdicion || ad.id;
                      const selectedObj = selectedAdditions.find((a) => (a.idAdicion || a.id) === adId);
                      const isSelected = Boolean(selectedObj);
                      const itemQty = Number(selectedObj?.cantidad || 1);
                      const unitMeta = resolveAdicionUnitMeta(ad, itemQty, producto);
                      const {
                        maxPerDish,
                        stockMaxPerDish,
                        availableBeforeThis,
                        noCtrl,
                        isExpired,
                        isInactive
                      } = getAdditionMaxPerDish(ad);
                      const consumedPortions = isSelected ? itemQty * Math.max(1, quantity) : 0;
                      const liveRemaining = Math.max(0, availableBeforeThis - consumedPortions);
                      const isAdUnavailable = (isExpired || isInactive || Boolean(ad.agotado) || (!noCtrl && stockMaxPerDish <= 0)) && !isSelected;
                      const unavailableLabel = isExpired ? "Vencido" : isInactive ? "No disp." : "Agotado";

                      return (
                        <div
                          key={adId}
                          onClick={() => !isSelected && !isAdUnavailable && toggleAddition(ad)}
                          className={`p-3 rounded-2xl border text-xs flex flex-col justify-between gap-2.5 transition-all select-none ${
                            isSelected
                              ? "border-[#d2414c] bg-red-50/45 dark:bg-red-950/25 shadow-2xs ring-1 ring-[#d2414c]/20"
                              : isAdUnavailable
                                ? "border-slate-200 dark:border-gray-800 bg-slate-50/70 dark:bg-gray-900/50 opacity-60 cursor-not-allowed"
                                : "border-slate-200/90 dark:border-gray-700/80 bg-white dark:bg-gray-800/80 hover:border-slate-300 dark:hover:border-gray-600 cursor-pointer"
                          }`}
                        >
                          <div
                            onClick={(e) => {
                              if (isSelected) {
                                e.stopPropagation();
                                toggleAddition(ad);
                              }
                            }}
                            className={`flex items-start gap-3 min-w-0 ${isSelected || !isAdUnavailable ? "cursor-pointer" : "cursor-not-allowed"}`}
                          >
                            <AdicionAvatar adicion={ad} size="md" />
                            <div className="min-w-0 flex-1">
                              <p className="text-slate-900 dark:text-gray-100 font-bold text-xs sm:text-[13px] leading-snug line-clamp-2 break-words">
                                {ad.nombre}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border border-slate-200/80 dark:border-gray-700 text-[10.5px] font-bold">
                                  {unitMeta.badge}
                                </span>
                                {isSelected && itemQty > 1 && (
                                  <span className="text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-400">
                                    ({unitMeta.formattedQty})
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-gray-700/60">
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <span className="text-[#d2414c] dark:text-red-400 font-extrabold text-xs sm:text-[13px] tabular-nums whitespace-nowrap">
                                +${Number(ad.precio).toLocaleString("es-CO")}
                              </span>
                              <span
                                className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full tabular-nums whitespace-nowrap ${
                                  isAdUnavailable
                                    ? isExpired
                                      ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300"
                                      : "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                                    : noCtrl
                                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                                      : liveRemaining === 0
                                        ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                                        : liveRemaining <= 5
                                          ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400"
                                          : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300"
                                }`}
                              >
                                {isAdUnavailable
                                  ? unavailableLabel
                                  : noCtrl
                                    ? "Disponible"
                                    : `${liveRemaining} disp.`}
                              </span>
                            </div>

                            {isSelected ? (
                              <QuantityStepperInput
                                value={itemQty}
                                min={1}
                                max={Math.max(1, maxPerDish)}
                                allowZeroRemove={true}
                                ariaLabel={`cantidad de ${ad.nombre}`}
                                onChange={(val) => setAdditionExactQty(ad, val)}
                                onRemove={() => toggleAddition(ad)}
                                onMaxReached={(limit) => {
                                  warning(
                                    "Límite de stock disponible",
                                    `Solo quedan ${limit} ${limit === 1 ? unitMeta.singular : unitMeta.plural} disponibles de "${ad.nombre}" en inventario.`
                                  );
                                }}
                              />
                            ) : (
                              <button
                                type="button"
                                disabled={isAdUnavailable}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!isAdUnavailable) toggleAddition(ad);
                                }}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1 active:scale-95 shrink-0 ${
                                  isAdUnavailable
                                    ? "bg-slate-100 dark:bg-gray-800 text-slate-400 cursor-not-allowed"
                                    : "bg-slate-100 dark:bg-gray-800 hover:bg-[#d2414c] hover:text-white text-slate-800 dark:text-gray-200 cursor-pointer"
                                }`}
                              >
                                {!isAdUnavailable && <Plus className="w-3.5 h-3.5" />}
                                <span>{isAdUnavailable ? unavailableLabel : "Agregar"}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ─── TAB 3: BEBIDAS & ACOMPAÑANTES (STOCK EN VIVO + INPUT EDITABLE) ─── */}
            {!isDrink && activeTab === "bebidas" && (
              <div className="space-y-3.5 animate-in fade-in duration-150">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-gray-100 flex items-center gap-2">
                      <FoodIcon name="drink" size={18} className="text-[#d2414c] dark:text-red-400 shrink-0" />
                      <span>{isComboWithDrinks ? "Bebidas Incluidas en tu Combo" : "Bebidas Frías & Acompañantes"}</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {isComboWithDrinks
                        ? `Selecciona ${requiredDrinkCount} bebida${requiredDrinkCount > 1 ? "s" : ""} incluida${requiredDrinkCount > 1 ? "s" : ""} en tu combo sin costo extra:`
                        : "Acompaña tu pedido con tu bebida favorita bien fría:"}
                    </p>
                  </div>
                  <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full ${
                    isComboWithDrinks
                      ? (isComboDrinkComplete ? "bg-emerald-600 text-white" : "bg-[#d2414c] text-white animate-pulse")
                      : "bg-slate-100 dark:bg-gray-800 text-slate-500 dark:text-gray-400"
                  }`}>
                    {isComboWithDrinks ? `${totalSelectedDrinkQty} de ${requiredDrinkCount} elegidas` : `${availableBebidas.length} opciones`}
                  </span>
                </div>

                {/* Banner de estado del combo */}
                {isComboWithDrinks && (
                  <div className={`p-3.5 rounded-2xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                    isComboDrinksExhausted
                      ? "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800/70 text-rose-900 dark:text-rose-200"
                      : isComboDrinkComplete
                      ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200"
                      : "bg-red-50/70 dark:bg-red-950/30 border-[#d2414c]/30 dark:border-red-900/50 text-slate-900 dark:text-gray-100"
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <FoodIconBadge name="drink" size="md" />
                      <div>
                        <p className="text-xs font-extrabold">
                          {isComboDrinksExhausted
                            ? "Combo temporalmente agotado (sin bebidas disponibles)"
                            : isComboDrinkComplete
                            ? "¡Bebidas del combo completas!"
                            : `Selecciona ${requiredDrinkCount} bebida${requiredDrinkCount > 1 ? "s" : ""} para ${quantity > 1 ? `${quantity} combos` : "tu combo"}`}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-gray-300">
                          {isComboDrinksExhausted
                            ? `Se requieren al menos ${requiredDrinkCountPerUnit} bebida(s) incluida(s) y actualmente todas las opciones elegibles están agotadas.`
                            : isComboDrinkComplete
                            ? "Incluidas sin costo adicional ($0 COP) en tu combo."
                            : `Faltan ${Math.max(0, requiredDrinkCount - totalSelectedDrinkQty)} bebida(s) por elegir (${requiredDrinkCountPerUnit} por cada combo).`}
                        </p>
                      </div>
                    </div>
                    <span className={`text-xs font-black px-2.5 py-1 rounded-xl shrink-0 ${
                      isComboDrinksExhausted
                        ? "bg-rose-600 text-white"
                        : isComboDrinkComplete
                        ? "bg-emerald-600 text-white"
                        : "bg-[#d2414c] text-white"
                    }`}>
                      {isComboDrinksExhausted ? "Sin stock" : `${totalSelectedDrinkQty} / ${requiredDrinkCount}`}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {availableBebidas.map((drink) => {
                    const dId = drink.id || drink.idProducto;
                    const selectedObj = selectedDrinks.find((d) => (d.id || d.idProducto) === dId);
                    const isSelected = Boolean(selectedObj);
                    const itemQty = Number(selectedObj?.cantidad || 1);
                    const maxDrinkSelectable = getDrinkMaxSelectable(drink);
                    const liveRemainingDrink = Math.max(0, maxDrinkSelectable - (isSelected ? itemQty : 0));
                    const isDrinkExpired = Boolean(drink.vencido || drink.tieneInsumoVencido || drink.motivoAgotado === "INSUMO_VENCIDO");
                    const isDrinkSoldOut = (isDrinkExpired || Boolean(drink.agotado) || maxDrinkSelectable <= 0) && !isSelected;
                    const drinkUnavailableLabel = isDrinkExpired ? "Vencido" : "Agotado";
                    const imgUrl = getOptimizedImageUrl(resolveDrinkImage(drink), 120);
                    const drinkUnitLabel = resolveDrinkUnitBadge(drink);

                    return (
                      <div
                        key={dId}
                        onClick={() => !isSelected && !isDrinkSoldOut && toggleDrink(drink)}
                        className={`p-3 rounded-2xl border text-xs flex flex-col justify-between gap-2.5 transition-all select-none ${
                          isSelected
                            ? "border-[#d2414c] bg-red-50/45 dark:bg-red-950/25 shadow-2xs ring-1 ring-[#d2414c]/20"
                            : isDrinkSoldOut
                              ? "border-slate-200 dark:border-gray-800 bg-slate-50/70 dark:bg-gray-900/50 opacity-65"
                              : "border-slate-200/90 dark:border-gray-700/80 bg-white dark:bg-gray-800/80 hover:border-slate-300 dark:hover:border-gray-600 cursor-pointer"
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
                              onError={(e) => {
                                e.currentTarget.src = OFFICIAL_DRINK_IMAGES.coca_cola;
                              }}
                              className="w-11 h-11 rounded-xl object-contain p-1 bg-slate-50 dark:bg-gray-900 shrink-0 border border-slate-200/70 dark:border-gray-700"
                            />
                          ) : (
                            <FoodIconBadge name={drink.nombre || "drink"} size="md" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-slate-900 dark:text-gray-100 font-bold text-xs sm:text-[13px] leading-snug line-clamp-2 break-words">
                              {drink.nombre}
                            </p>
                            <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 border border-slate-200/80 dark:border-gray-700 text-[10.5px] font-bold">
                              {drinkUnitLabel}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-gray-700/60">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            {isComboWithDrinks ? (
                              <span className="bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50 px-2 py-0.5 rounded-md font-extrabold text-[10.5px] whitespace-nowrap">
                                {isSelected ? "Incluida ($0)" : "Elegir ($0)"}
                              </span>
                            ) : (
                              <span className="text-[#d2414c] dark:text-red-400 font-extrabold text-xs sm:text-[13px] tabular-nums whitespace-nowrap">
                                +${Number(drink.precio).toLocaleString("es-CO")}
                              </span>
                            )}
                            <span
                              className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full tabular-nums whitespace-nowrap ${
                                isDrinkSoldOut
                                  ? "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                                  : liveRemainingDrink === 0
                                    ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                                    : liveRemainingDrink <= 5
                                      ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400"
                                      : "bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300"
                              }`}
                            >
                              {isDrinkSoldOut ? drinkUnavailableLabel : `${liveRemainingDrink} disp.`}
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
                                  `Solo hay ${limit} ${limit === 1 ? "unidad disponible" : "unidades disponibles"} de "${drink.nombre}".`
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
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1 active:scale-95 shrink-0 ${
                                !isDrinkSoldOut
                                  ? "bg-slate-100 dark:bg-gray-800 hover:bg-[#d2414c] hover:text-white text-slate-800 dark:text-gray-200 cursor-pointer"
                                  : "bg-slate-100 text-slate-400 cursor-not-allowed"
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



            {/* ─── TAB 5: RESEÑAS Y OPINIONES DE COMENSALES (ESPACIO DEDICADO) ─── */}
            {activeTab === "resenas" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-gray-100 flex items-center gap-1.5">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      <span>Opiniones de Comensales</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {isReadOnlyReviews
                        ? "Reseñas verificadas de comensales registradas en la web (Modo Consulta POS):"
                        : "Experiencias reales de quienes han probado este plato:"}
                    </p>
                  </div>
                  {isReadOnlyReviews ? (
                    <div className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 text-xs font-bold border border-slate-200 dark:border-gray-700 flex items-center gap-1.5 shrink-0">
                      <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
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
                        className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#d2414c] dark:hover:bg-[#bf3742] text-white text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95 flex items-center gap-1.5 shrink-0"
                      >
                        {myReview ? <Pencil className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}
                        <span>{showWriteReview ? "Cerrar" : myReview ? "Editar mi reseña" : "Escribir reseña"}</span>
                      </button>
                      {myReview && (
                        <button
                          type="button"
                          onClick={handleDeleteReview}
                          disabled={deletingReview}
                          title="Eliminar mi reseña"
                          aria-label="Eliminar mi reseña"
                          className="p-2 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 text-[#d2414c] dark:text-red-400 border border-red-200 dark:border-red-800/60 transition cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Score Summary Card */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/55 border border-slate-200/80 dark:border-gray-700/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex flex-col items-center justify-center h-16 w-16 rounded-2xl bg-slate-900 dark:bg-[#d2414c] text-white shadow-xs shrink-0">
                      {effectiveReviewsTotal > 0 ? (
                        <>
                          <span className="text-2xl font-black leading-none">{effectiveRating.toFixed(1)}</span>
                          <span className="text-[10px] font-bold tracking-widest uppercase mt-0.5 opacity-80">de 5</span>
                        </>
                      ) : (
                        <>
                          <Star className="w-6 h-6 fill-amber-400 text-amber-400" />
                          <span className="text-[9px] font-black tracking-wider uppercase mt-0.5">Nuevo</span>
                        </>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-amber-400">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-4 h-4 ${
                              effectiveReviewsTotal > 0 && s <= Math.round(effectiveRating) ? "fill-amber-400" : "text-slate-300 dark:text-gray-600"
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-gray-100 mt-1">
                        {effectiveReviewsTotal > 0
                          ? `Basado en ${effectiveReviewsTotal} ${effectiveReviewsTotal === 1 ? "opinión verificada" : "opiniones verificadas"}`
                          : "Sin opiniones registradas aún"}
                      </p>
                      {effectiveReviewsTotal > 0 ? (
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1 mt-0.5">
                          <ThumbsUp className="w-3 h-3" />
                          {Math.round(
                            (reviewsData.resenas.filter((r) => (r.puntuacion || 5) >= 4).length / (reviewsData.resenas.length || 1)) * 100
                          )}% de comensales recomiendan este plato
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500 dark:text-gray-400 font-medium flex items-center gap-1 mt-0.5">
                          {isReadOnlyReviews
                            ? "No hay reseñas de clientes en la web todavía."
                            : "Tu opinión ayudará a otros comensales a elegir"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-gray-300 bg-white dark:bg-gray-900 px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-gray-700">
                    <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Opiniones Verificadas</span>
                  </div>
                </div>

                {/* Feedback persistente fuera del formulario */}
                {!showWriteReview && reviewFeedback && (
                  <div
                    className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      reviewFeedback.type === "success"
                        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800"
                        : "bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800"
                    }`}
                  >
                    {reviewFeedback.type === "success" ? (
                      <Check className="w-4 h-4 shrink-0" />
                    ) : (
                      <Info className="w-4 h-4 shrink-0" />
                    )}
                    <span>{reviewFeedback.message}</span>
                  </div>
                )}

                {/* ═══ FORMULARIO INTERACTIVO PARA CREAR / EDITAR RESEÑA (SOLO CLIENTES AUTENTICADOS) ═══ */}
                {!isReadOnlyReviews && isAuthenticated && user && showWriteReview && (
                  <form
                    onSubmit={handleSubmitReview}
                    className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 space-y-3.5 animate-in fade-in zoom-in-95 duration-200"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-200/80 dark:border-gray-700 pb-2.5">
                      <span className="text-xs font-black text-slate-900 dark:text-gray-100 flex items-center gap-1.5">
                        <ChefHat className="w-4 h-4 text-[#d2414c]" />
                        {myReview ? "Editar tu Calificación" : "Deja tu Calificación Gastronómica"}
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 dark:text-gray-300">
                        {newRating === 5 && "¡Excepcional! Lo amé"}
                        {newRating === 4 && "Muy bueno y sabroso"}
                        {newRating === 3 && "Bueno / Aceptable"}
                        {newRating === 2 && "Regular"}
                        {newRating === 1 && "No me gustó"}
                      </span>
                    </div>

                    {/* Interactive Star Picker */}
                    <div>
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-gray-300 mb-1">
                        Puntuación general (haz clic para calificar):
                      </span>
                      <div className="flex items-center gap-2 py-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setNewRating(s)}
                            onMouseEnter={() => setHoverRating(s)}
                            onMouseLeave={() => setHoverRating(0)}
                            className="p-1 cursor-pointer transition-transform hover:scale-125 active:scale-95"
                            title={`Calificar con ${s} estrellas`}
                          >
                            <Star
                              className={`w-6 h-6 transition-colors ${
                                s <= (hoverRating || newRating)
                                  ? "fill-amber-400 text-amber-400 drop-shadow-xs"
                                  : "text-slate-300 dark:text-gray-600"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Comment Textarea */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-gray-300 mb-1">
                        ¿Qué tal estuvo la cocción, temperatura y salsas? <span className="text-[#d2414c]">*</span>
                      </label>
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={newComment}
                        onBlur={() => setReviewCommentTouched(true)}
                        onChange={(e) => setNewComment(e.target.value)}
                        placeholder="Cuéntale a otros comensales qué fue lo que más disfrutaste de este plato..."
                        className={`w-full text-xs p-3 rounded-xl border transition-colors outline-none resize-none ${
                          reviewCommentTouched && (!newComment.trim() || newComment.trim().length < 5)
                            ? "border-[#d2414c] bg-red-50/50 dark:bg-red-950/20 text-red-900 focus:ring-2 focus:ring-[#d2414c]/30"
                            : "border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-slate-800 dark:text-gray-200 focus:border-[#d2414c] focus:ring-2 focus:ring-[#d2414c]/15"
                        }`}
                      />
                      {reviewCommentTouched && (!newComment.trim() || newComment.trim().length < 5) && (
                        <p className="flex items-center gap-1 text-[11px] text-[#d2414c] mt-1 font-medium">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>El comentario debe tener al menos 5 caracteres.</span>
                        </p>
                      )}
                    </div>

                    {reviewFeedback && (
                      <div
                        className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                          reviewFeedback.type === "success"
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200"
                            : "bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-200 border border-red-200"
                        }`}
                      >
                        {reviewFeedback.type === "success" ? (
                          <Check className="w-4 h-4 shrink-0" />
                        ) : (
                          <Info className="w-4 h-4 shrink-0" />
                        )}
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
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-gray-400 hover:bg-slate-200/70 dark:hover:bg-gray-700 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="px-4 py-2 rounded-xl bg-[#d2414c] hover:bg-[#bf3742] text-white text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95 flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {submittingReview ? (
                          <span>Guardando...</span>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            <span>{myReview ? "Guardar Cambios" : "Publicar Reseña"}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* Lista de Reseñas Reales */}
                <div className="space-y-3">
                  {loadingReviews ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Cargando opiniones de clientes...
                    </div>
                  ) : reviewsData.resenas.length > 0 ? (
                    reviewsData.resenas.map((r, i) => {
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
                          className={`p-3.5 rounded-2xl border space-y-1.5 ${
                            isOwn
                              ? "bg-red-50/40 dark:bg-red-950/15 border-[#d2414c]/30 dark:border-red-900/50"
                              : "bg-slate-50/80 dark:bg-gray-800/70 border-slate-200/80 dark:border-gray-700/80"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-7 h-7 rounded-full bg-slate-900 dark:bg-[#d2414c] text-white flex items-center justify-center text-[10px] font-black shrink-0">
                                {initials}
                              </div>
                              <span className="text-xs font-extrabold text-slate-900 dark:text-gray-100 truncate">
                                {authorName}
                              </span>
                              <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50 flex items-center gap-0.5 shrink-0">
                                <Check className="w-2.5 h-2.5" /> Verificada
                              </span>
                              {isOwn && (
                                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-gray-700 text-slate-800 dark:text-gray-200 shrink-0">
                                  Tu reseña
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {formatFechaRelativa(r.fecha || r.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 text-amber-400 pl-9">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3 h-3 ${s <= (r.puntuacion || 5) ? "fill-amber-400" : "text-slate-300 dark:text-gray-600"}`}
                              />
                            ))}
                          </div>

                          {r.comentario && (
                            <p className="text-xs text-slate-700 dark:text-gray-300 pl-9 leading-relaxed font-normal">
                              &ldquo;{r.comentario}&rdquo;
                            </p>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-center py-7 px-4 bg-slate-50/70 dark:bg-gray-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-gray-700">
                      <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-gray-800 text-amber-400 flex items-center justify-center mx-auto mb-2">
                        <Star className="w-5 h-5 fill-amber-400" />
                      </div>
                      <p className="text-xs font-extrabold text-slate-800 dark:text-gray-200">
                        Aún no hay opiniones registradas para este plato
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-1 max-w-xs mx-auto">
                        {isAuthenticated && user && !isReadOnlyReviews
                          ? "¡Sé el primero en compartir tu experiencia gastronómica y calificar este plato!"
                          : "Las opiniones verificadas de nuestros comensales aparecerán aquí."}
                      </p>
                      {!isReadOnlyReviews && isAuthenticated && user && (
                        <button
                          type="button"
                          onClick={() => setShowWriteReview(true)}
                          className="mt-3 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#d2414c] dark:hover:bg-[#bf3742] text-white font-bold text-xs shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span>Escribir Primera Reseña</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
  );

  const kitchenNotesBlock = (
    <div
      className={
        asPage
          ? "xl:hidden bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/80 dark:border-gray-800 p-4 shadow-2xs space-y-2.5"
          : "px-4 sm:px-6 py-3.5 border-t border-slate-100 dark:border-gray-800 space-y-2.5 bg-white dark:bg-gray-900"
      }
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-extrabold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-[#d2414c] dark:text-red-400" />
          <span>Instrucciones o Notas para Cocina</span>
        </span>
        <span className="text-[10.5px] text-slate-400 font-semibold">
          Opcional
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(isDrink ? QUICK_DRINK_TAGS : QUICK_KITCHEN_TAGS).map((tag) => {
          const active = customObservation.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggleQuickTag(tag)}
              className={`text-[11px] font-semibold px-3 py-1.5 rounded-full border transition-all cursor-pointer select-none active:scale-95 ${
                active
                  ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900 shadow-2xs"
                  : "bg-slate-100/90 dark:bg-gray-800 border-slate-200/80 dark:border-gray-700 text-slate-700 dark:text-gray-300 hover:border-slate-300 dark:hover:border-gray-600"
              }`}
            >
              {active ? `✓ ${tag}` : `+ ${tag}`}
            </button>
          );
        })}
      </div>

      <div>
        <input
          type="text"
          maxLength={200}
          placeholder={isDrink ? "Ej: Vaso con hielo adicional, sin pitillo..." : "Ej: Sin cebolla, carne 3/4, salsas en pote aparte..."}
          value={customObservation}
          onChange={(e) => setCustomObservation(e.target.value)}
          className={`w-full text-xs px-3.5 py-2.5 rounded-xl border outline-none transition ${
            !observationValidation.isValid
              ? "border-red-500 bg-red-50/40 dark:bg-red-950/20 text-slate-900 dark:text-gray-100 focus:border-red-600"
              : observationValidation.matchedRemovable.length > 0
                ? "border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20 text-slate-900 dark:text-gray-100 focus:border-emerald-600"
                : customObservation.length > 180
                  ? "border-amber-400 focus:border-amber-500"
                  : "border-slate-200 dark:border-gray-700 bg-slate-50/80 dark:bg-gray-800/80 text-slate-900 dark:text-gray-100 focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-900"
          }`}
        />
        {!observationValidation.isValid && observationValidation.errorMessage && (
          <p role="alert" className="mt-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400 flex items-start gap-1 leading-snug">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{observationValidation.errorMessage}</span>
          </p>
        )}
        {observationValidation.isValid && observationValidation.matchedRemovable.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {observationValidation.matchedRemovable.map((m) => (
              <span
                key={m.idInsumo || m.nombre}
                className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-2 py-0.5 rounded-full"
              >
                <Check className="w-3 h-3 shrink-0" />
                <span>Sin {m.nombre}</span>
              </span>
            ))}
            <span className="text-[10px] text-slate-500 dark:text-gray-400">
              Se avisará en comanda y se omitirá del inventario
            </span>
          </div>
        )}
        {customObservation.length > 0 && (
          <div className="flex justify-end mt-1">
            <span className={`text-[10px] ${customObservation.length > 180 ? "text-amber-500 font-bold" : "text-slate-400"}`}>
              {customObservation.length}/200 caracteres
            </span>
          </div>
        )}
      </div>
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // MODO PÁGINA INDEPENDIENTE (/producto/:id): SPLIT-SCREEN EDITORIAL PREMIUM
  // ═══════════════════════════════════════════════════════════════════════════
  if (asPage) {
    const prepMinutes = Number(liveFicha?.tiempoPreparacion || ficha?.tiempoPreparacion || 0);
    const prepDisplay = isDrink
      ? "Inmediato"
      : prepMinutes > 0
        ? `${prepMinutes}-${prepMinutes + 3} min`
        : "10-14 min";
    const portionDisplay = isDrink
      ? (selectedSizeObj?.porciones || "1 envase")
      : (liveFicha?.rendimiento || ficha?.rendimiento || "1 porción");
    const displayTitle = isDrink
      ? displayDrinkTitle
      : (drinkHasSizes
          ? `${producto.nombre.replace(/\s*400\s*ml/gi, "").trim()} ${selectedSizeObj.label}`
          : producto.nombre);
    const savingsAmount = hasDiscount && originalPrice > basePrice ? Math.round(originalPrice - basePrice) : 0;
    const savingsPct = savingsAmount > 0 && originalPrice > 0
      ? Math.round((savingsAmount / originalPrice) * 100)
      : (eventInfo?.discountPercent || 0);
    const eventToppingsList = eventInfo ? parseEventoInsumos(eventInfo) : [];
    const isSoldOut = isModalSoldOut;

    const scrollToConfigurator = (targetTab) => {
      setActiveTab(targetTab);
      if (targetTab === "resenas" && !isReadOnlyReviews && isAuthenticated && user) {
        setShowWriteReview(true);
      }
      if (typeof document !== "undefined") {
        const el = document.getElementById("chazin-product-configurator");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

    const promoBadgeLabel = eventInfo?.tipo === "PROMOCION_2X1"
      ? "PROMO 2X1"
      : savingsPct > 0
        ? `-${savingsPct}% OFF`
        : eventToppingsList.length > 0
          ? "+ TOPPING GRATIS"
          : hasDiscount
            ? "OFERTA"
            : eventInfo
              ? "EDICIÓN ESPECIAL"
              : null;

    const totalAdditionsCount = selectedAdditions.reduce((acc, a) => acc + Number(a.cantidad || 1), 0);
    const totalDrinksCount = selectedDrinks.reduce((acc, d) => acc + Number(d.cantidad || 1), 0);

    return (
      <div className="w-full pb-24 sm:pb-2">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-start">
          {/* ═══ COLUMNA 1 — IZQUIERDA (3 COLS EN XL): FOTO + INDICADORES + PROMO ACTIVA ═══ */}
          <div className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-20 space-y-3">
            {/* 1. Escenario Fotográfico Sin Barras Negras */}
            <div className="relative w-full aspect-[4/3] lg:aspect-square xl:aspect-[4/3.5] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/80 dark:border-gray-800 shadow-[0_16px_40px_-15px_rgba(15,23,42,0.18)] group">
              {optimizedHeroImage && !imageError ? (
                isDrink ? (
                  <>
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: `radial-gradient(circle at 50% 45%, ${ambientGlowColor}40 0%, rgba(15,23,42,0.92) 72%)`
                      }}
                    />
                    <div className="relative z-10 w-full h-full flex items-center justify-center p-5">
                      <img
                        key={optimizedHeroImage}
                        src={optimizedHeroImage}
                        alt={displayTitle}
                        width="480"
                        height="560"
                        fetchPriority="high"
                        decoding="async"
                        onError={(e) => {
                          const fallback = isDietSelected ? OFFICIAL_DRINK_IMAGES.coca_cola_light : OFFICIAL_DRINK_IMAGES.coca_cola;
                          if (e.currentTarget.src !== fallback) {
                            e.currentTarget.src = fallback;
                            return;
                          }
                          setImageError(true);
                        }}
                        className="max-h-[82%] w-auto max-w-[85%] object-contain drop-shadow-[0_24px_32px_rgba(0,0,0,0.65)] transition-transform duration-500 group-hover:scale-105 select-none"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <img
                      key={optimizedHeroImage}
                      src={optimizedHeroImage}
                      alt={isCustomVariantSelected && selectedVariant?.nombre ? `${producto.nombre} - ${selectedVariant.nombre}` : producto.nombre}
                      width="640"
                      height="640"
                      fetchPriority="high"
                      decoding="async"
                      onError={() => {
                        if (!heroFallbackToBase && productImage && effectiveHeroImage !== productImage) {
                          setHeroFallbackToBase(true);
                          return;
                        }
                        setImageError(true);
                      }}
                      className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03] select-none"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25 pointer-events-none" />
                  </>
                )
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950">
                  <div className="flex items-center justify-center w-28 h-28 rounded-full bg-white/10 backdrop-blur-md border border-white/15">
                    <FoodIcon name={producto.nombre} category={producto.categoria} size={56} stroke={1.75} className="text-white" />
                  </div>
                </div>
              )}

              {/* Pills superiores (Categoría + Descuento) */}
              <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/15 text-[10.5px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm">
                  <FoodIcon name={producto.nombre} category={producto.categoria} size={13} stroke={2} className="text-white shrink-0" />
                  <span className="truncate max-w-[180px]">{producto.categoria || "Especialidad"}</span>
                </span>

                {promoBadgeLabel && (
                  <EventoTag label={`Evento · ${promoBadgeLabel}`} size="sm" />
                )}
              </div>

              {/* Pill inferior de frescura y variante activa */}
              <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-1.5">
                <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/15 text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span>{isDrink ? "Bien frío" : "Preparado al momento"}</span>
                </span>

                {isDrink && selectedSizeObj?.label ? (
                  <span className="px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-[10.5px] font-extrabold shadow-md truncate max-w-[190px]">
                    {selectedSizeObj.label}
                  </span>
                ) : (isCustomVariantSelected && selectedVariant?.nombre) ? (
                  <span className="px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-[10.5px] font-extrabold shadow-md truncate max-w-[160px]">
                    {selectedVariant.nombre}
                  </span>
                ) : null}
              </div>
            </div>

            {/* 2. Franja Compacta de 3 Indicadores Gastronómicos */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white dark:bg-gray-900 border border-slate-200/80 dark:border-gray-800 rounded-xl p-2.5 shadow-2xs flex flex-col justify-between gap-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-gray-500 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#d2414c] dark:text-red-400 shrink-0" />
                  <span>Tiempo</span>
                </span>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {prepDisplay}
                </span>
              </div>

              <div className="bg-white dark:bg-gray-900 border border-slate-200/80 dark:border-gray-800 rounded-xl p-2.5 shadow-2xs flex flex-col justify-between gap-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-gray-500 flex items-center gap-1">
                  <Utensils className="w-3 h-3 text-slate-700 dark:text-gray-300 shrink-0" />
                  <span>Porción</span>
                </span>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate" title={portionDisplay}>
                  {portionDisplay}
                </span>
              </div>

              <div className="bg-white dark:bg-gray-900 border border-slate-200/80 dark:border-gray-800 rounded-xl p-2.5 shadow-2xs flex flex-col justify-between gap-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-gray-500 flex items-center gap-1">
                  <ShieldCheck className={`w-3 h-3 shrink-0 ${isSoldOut ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}`} />
                  <span>Estado</span>
                </span>
                <span className={`text-xs font-extrabold truncate tabular-nums ${isSoldOut ? "text-rose-600 dark:text-rose-400" : liveRemainingMainStock === 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                  {isSoldOut ? "Agotado" : `${liveRemainingMainStock} disp.`}
                </span>
              </div>
            </div>

            {/* 3. Tarjeta de Evento Activo integrada bajo la foto (descripción completa + etiquetas clicables por tipo de evento) */}
            {eventInfo && (
              <div className={`rounded-2xl border p-3.5 shadow-2xs space-y-2.5 ${EVENT_UI_THEME.panelBox}`}>
                <div className="flex items-start gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs mt-0.5 ${EVENT_UI_THEME.iconBox}`}>
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <h2 className="font-extrabold text-xs sm:text-[13px] text-slate-900 dark:text-white leading-snug break-words">
                        {eventInfo.nombre}
                      </h2>
                      <EventoTag label="Evento" size="xs" />
                    </div>
                    <p className="text-[11.5px] text-slate-600 dark:text-gray-300 mt-1 leading-relaxed break-words">
                      {eventInfo.descripcion && !/^(test|prueba|asdf)$/i.test(eventInfo.descripcion.trim())
                        ? eventInfo.descripcion
                        : "Beneficio especial aplicado automáticamente a este producto."}
                    </p>
                  </div>
                </div>
                {eventToppingsList.length > 0 && (
                  <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 text-[11px] font-extrabold">
                    + {formatEventoToppingsText(eventToppingsList)}
                  </div>
                )}
                {renderSameEventTypeTags()}
              </div>
            )}
          </div>

          {/* ═══ COLUMNA 2 — CENTRO AMPLIO (6 COLS EN XL): ENCABEZADO COMPACTO + CONFIGURADOR PANORÁMICO ═══ */}
          <div className="lg:col-span-8 xl:col-span-6 space-y-3.5">
            {/* 1. Encabezado Horizontal Compacto: Identidad a la izquierda + Precio a la derecha */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-gray-800 shadow-2xs space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  {/* Meta chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isPosMode && (
                      <button
                        type="button"
                        onClick={() => scrollToConfigurator("resenas")}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200/80 dark:bg-gray-800 dark:hover:bg-gray-750 text-slate-800 dark:text-gray-200 text-[11px] font-bold transition cursor-pointer border border-slate-200/80 dark:border-gray-700"
                      >
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                        {hasRealRatings ? (
                          <>
                            <span className="font-black">{effectiveRating.toFixed(1)}</span>
                            <span className="text-slate-500 dark:text-gray-400 font-medium">
                              ({effectiveReviewsTotal})
                            </span>
                          </>
                        ) : (
                          <span>Calificar</span>
                        )}
                      </button>
                    )}

                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100/80 dark:bg-gray-800/80 text-slate-600 dark:text-gray-300 text-[11px] font-bold border border-slate-200/60 dark:border-gray-700/70">
                      {isCustomVariantSelected && selectedVariant?.nombre
                        ? `Variante: ${selectedVariant.nombre}`
                        : isDrink
                          ? brandMeta.badge
                          : "Receta de la Casa"}
                    </span>

                    {eventInfo?.vigencia?.label && (
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        eventInfo.vigencia.urgente
                          ? "bg-red-50 dark:bg-red-950/40 text-[#d2414c] dark:text-red-300 border-red-200 dark:border-red-900/50"
                          : "bg-slate-50 dark:bg-gray-800 text-slate-600 dark:text-gray-300 border-slate-200 dark:border-gray-700"
                      }`}>
                        <Clock className="w-3 h-3 text-[#d2414c] dark:text-red-400 shrink-0" />
                        <span>{eventInfo.vigencia.label}</span>
                      </span>
                    )}
                  </div>

                  {/* Título Principal H1 */}
                  <h1 className="text-xl sm:text-2xl xl:text-[26px] font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                    {displayTitle}
                  </h1>
                </div>

                {/* Precio alineado a la derecha para evitar apilar verticalmente */}
                <div className="sm:text-right shrink-0 flex sm:flex-col items-baseline sm:items-end gap-2 sm:gap-0.5">
                  <div className="flex items-baseline gap-2">
                    {hasDiscount && (
                      <span className="text-xs sm:text-sm text-slate-400 dark:text-gray-500 line-through font-semibold tabular-nums">
                        ${originalPrice.toLocaleString("es-CO")}
                      </span>
                    )}
                    <span className="text-2xl sm:text-[28px] font-black text-[#d2414c] dark:text-red-400 tracking-tight tabular-nums leading-none">
                      ${basePrice.toLocaleString("es-CO")}
                    </span>
                  </div>
                  {savingsAmount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 text-[11px] font-extrabold">
                      Ahorras ${savingsAmount.toLocaleString("es-CO")}
                      {savingsPct > 0 ? ` (-${savingsPct}%)` : ""}
                    </span>
                  )}
                </div>
              </div>

              {/* Descripción concisa */}
              {displayDescription && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-gray-300 leading-relaxed">
                  {displayDescription}
                </p>
              )}

              {!isDrink && activeVariantSummary?.especificaciones && activeVariantSummary.especificaciones !== displayDescription && (
                <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-800/70 border border-slate-200/80 dark:border-gray-700/80 text-xs text-slate-700 dark:text-gray-200">
                  <strong className="font-extrabold text-slate-900 dark:text-white">Detalle de variante: </strong>
                  {activeVariantSummary.especificaciones}
                </div>
              )}
            </div>

            {/* 2. Tarjeta de Configuración Panorámica (oculta si es bebida simple en POS sin tamaños ni variantes) */}
            {(!isDrink || hasDrinkPresentationTab || !isPosMode || Boolean(editingCartItem)) && (
            <div
              id="chazin-product-configurator"
              className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/80 dark:border-gray-800 shadow-2xs overflow-hidden scroll-mt-20"
            >
              {/* Barra de Pestañas Segmentadas Compacta */}
              {(!isDrink || hasDrinkPresentationTab || !isPosMode) && (
              <div className="px-3 sm:px-4 py-2.5 border-b border-slate-100 dark:border-gray-800 bg-slate-50/60 dark:bg-gray-900/70">
                <div className="flex items-center gap-1 p-1 bg-slate-200/65 dark:bg-gray-800 rounded-xl w-full overflow-x-auto no-scrollbar touch-scroll-x">
                  {isDrink ? (
                    <>
                      {hasDrinkPresentationTab && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("presentacion")}
                          className={`flex-1 min-w-0 py-2 px-3 rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                            activeTab === "presentacion"
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                              : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5 shrink-0" />
                          <span>{drinkHasSizes ? "Tamaño & Presentación" : "Variantes & Sabor"}</span>
                        </button>
                      )}

                      {!isPosMode && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("resenas")}
                          className={`flex-1 min-w-0 py-2 px-3 rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                            activeTab === "resenas"
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                              : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                          }`}
                        >
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                          <span>Reseñas</span>
                          {effectiveReviewsTotal > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-black leading-none">
                              {effectiveReviewsTotal}
                            </span>
                          )}
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      {hasRecipeTabContent && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("personalizar")}
                          className={`flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0 ${
                            activeTab === "personalizar"
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                              : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                          }`}
                        >
                          <ChefHat className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {comboRecipeInfo.isComboProd && comboRecipeInfo.comboItems.length > 0
                              ? "Incluye"
                              : customizableIngredients.length > 0
                                ? `Personalizar (${customizableIngredients.length})`
                                : "Receta"}
                          </span>
                          {removedIngredients.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-black leading-none">
                              -{removedIngredients.length}
                            </span>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setActiveTab("adiciones")}
                        className={`flex-1 min-w-0 py-2 px-3 rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                          activeTab === "adiciones"
                            ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                            : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                        }`}
                      >
                        <Flame className="w-3.5 h-3.5 shrink-0" />
                        <span>Adiciones</span>
                        {totalAdditionsCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-black leading-none">
                            {totalAdditionsCount}
                          </span>
                        )}
                      </button>

                      {availableBebidas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("bebidas")}
                          className={`flex-1 min-w-0 py-2 px-3 rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                            activeTab === "bebidas"
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                              : isComboWithDrinks && !isComboDrinkComplete
                                ? "text-[#d2414c] dark:text-red-400 bg-red-50/80 dark:bg-red-950/40 animate-pulse"
                                : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                          }`}
                        >
                          <FoodIcon name="drink" size={14} className="shrink-0" />
                          <span>{isComboWithDrinks ? "Bebidas Combo" : "Bebidas"}</span>
                          {isComboWithDrinks ? (
                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                              isComboDrinkComplete ? "bg-emerald-600 text-white" : "bg-[#d2414c] text-white"
                            }`}>
                              {totalSelectedDrinkQty}/{requiredDrinkCount}
                            </span>
                          ) : totalDrinksCount > 0 ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-black leading-none">
                              {totalDrinksCount}
                            </span>
                          ) : null}
                        </button>
                      )}

                      {!isPosMode && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("resenas")}
                          className={`flex-1 min-w-0 py-2 px-3 rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap ${
                            activeTab === "resenas"
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                              : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                          }`}
                        >
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                          <span>Reseñas</span>
                          {effectiveReviewsTotal > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#d2414c] text-white text-[10px] font-black leading-none">
                              {effectiveReviewsTotal}
                            </span>
                          )}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
              )}

              {configuratorPanels}
            </div>
            )}

            {kitchenNotesBlock}

            {/* Dock intermedio solo para tablets (sm..lg); en XL+ el pago vive en la Columna 3 sin tapar nada */}
            <div className="hidden sm:flex xl:hidden flex-col bg-white dark:bg-gray-900 border border-slate-200/90 dark:border-gray-700/90 rounded-2xl p-3.5 shadow-sm gap-2.5">
              {mainStockAlertBanner}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <QuantityStepperInput
                    value={quantity}
                    min={1}
                    max={Math.max(1, stockMax)}
                    size="md"
                    ariaLabel={`cantidad de ${producto.nombre}`}
                    onChange={handleMainQuantityChange}
                    onMaxReached={(limit, attempted) => triggerMainStockAlert(attempted, limit)}
                  />
                  {!isSoldOut && (
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-gray-400 tabular-nums">
                      Máx. {stockMax} disp. ({liveRemainingMainStock} rest.)
                    </span>
                  )}
                </div>

                <div className="flex flex-col text-right ml-auto">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                    Total estimado
                  </span>
                  <span className="text-xl font-black text-slate-900 dark:text-white leading-tight tabular-nums">
                    ${grandTotal.toLocaleString("es-CO")}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isSoldOut}
                  onClick={handleConfirm}
                  className={`px-6 py-3.5 rounded-xl text-white font-extrabold text-sm transition-all flex items-center justify-center gap-2 shrink-0 ${
                    isSoldOut
                      ? "bg-slate-400 dark:bg-gray-700 cursor-not-allowed opacity-85"
                      : "bg-[#d2414c] hover:bg-[#bf3742] shadow-md shadow-[#d2414c]/25 cursor-pointer active:scale-[0.98]"
                  }`}
                >
                  <ShoppingCart className="w-4 h-4 stroke-[2.5]" />
                  <span>
                    {isComboDrinksExhausted
                      ? "Agotado · Sin bebidas"
                      : isSoldOut
                      ? "Agotado"
                      : `Agregar al Carrito · $${grandTotal.toLocaleString("es-CO")}`}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* ═══ COLUMNA 3 — DERECHA DEDICADA (3 COLS EN XL): TU PEDIDO + NOTAS + COMPRA INMEDIATA ═══ */}
          <div className="hidden xl:block xl:col-span-3 xl:sticky xl:top-20">
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-slate-200/85 dark:border-gray-800 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-gray-800">
                <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShoppingCart className="w-4 h-4 text-[#d2414c] dark:text-red-400" />
                  <span>Tu Pedido</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-gray-800 text-slate-800 dark:text-gray-200 text-[11px] font-extrabold">
                  {quantity} {quantity === 1 ? "unidad" : "unidades"}
                </span>
              </div>

              {/* Etiquetas dinámicas de personalización */}
              <div className="flex flex-wrap gap-1.5">
                {isDrink ? (
                  <>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 text-slate-800 dark:text-gray-200 text-[11px] font-bold">
                      {activeDrinkProfile?.baseTitle || displayDrinkTitle}
                    </span>
                    {selectedSizeObj?.label && (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 text-slate-800 dark:text-gray-200 text-[11px] font-bold">
                        {selectedSizeObj.label}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 text-slate-800 dark:text-gray-200 text-[11px] font-bold">
                    {isCustomVariantSelected && selectedVariant?.nombre ? selectedVariant.nombre : "Clásica Original"}
                  </span>
                )}
                {removedIngredients.map((rem) => (
                  <span
                    key={rem}
                    className="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/40 text-[#bf3742] dark:text-red-300 border border-red-200/70 dark:border-red-900/50 text-[10.5px] font-bold"
                  >
                    Sin {rem.toLowerCase()}
                  </span>
                ))}
                {selectedAdditions.map((ad) => {
                  const uMeta = resolveAdicionUnitMeta(ad, ad.cantidad || 1);
                  return (
                    <span
                      key={ad.idAdicion || ad.id}
                      className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-900/50 text-[10.5px] font-bold"
                    >
                      +{uMeta.formattedQty} · {ad.nombre}
                    </span>
                  );
                })}
                {selectedDrinks.map((dr) => (
                  <span
                    key={dr.id || dr.idProducto}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border border-slate-200 dark:border-gray-700 text-[10.5px] font-bold"
                  >
                    +{dr.cantidad || 1}x {dr.nombre}
                  </span>
                ))}
              </div>

              {/* Notas rápidas para cocina integradas en el ticket derecho */}
              <div className="pt-2.5 border-t border-slate-100 dark:border-gray-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-slate-700 dark:text-gray-200 flex items-center gap-1">
                    <FileText className="w-3 h-3 text-[#d2414c] dark:text-red-400" />
                    <span>Notas de cocina</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">Opcional</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(isDrink ? QUICK_DRINK_TAGS : QUICK_KITCHEN_TAGS).map((tag) => {
                    const active = customObservation.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleQuickTag(tag)}
                        className={`text-[10.5px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer select-none ${
                          active
                            ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900"
                            : "bg-slate-50 dark:bg-gray-800 border-slate-200/80 dark:border-gray-700 text-slate-600 dark:text-gray-300 hover:border-slate-300"
                        }`}
                      >
                        {active ? `✓ ${tag}` : `+ ${tag}`}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  maxLength={200}
                  placeholder={isDrink ? "Ej: Hielo extra, sin pitillo..." : "Ej: Sin cebolla, carne 3/4, salsas aparte..."}
                  value={customObservation}
                  onChange={(e) => setCustomObservation(e.target.value)}
                  className={`w-full text-xs px-3 py-2 rounded-xl border outline-none transition ${
                    !observationValidation.isValid
                      ? "border-red-500 bg-red-50/40 dark:bg-red-950/20 text-slate-900 dark:text-gray-100 focus:border-red-600"
                      : observationValidation.matchedRemovable.length > 0
                        ? "border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20 text-slate-900 dark:text-gray-100 focus:border-emerald-600"
                        : "border-slate-200 dark:border-gray-700 bg-slate-50/80 dark:bg-gray-800/80 text-slate-900 dark:text-gray-100 focus:border-[#d2414c] focus:bg-white dark:focus:bg-gray-900"
                  }`}
                />
                {!observationValidation.isValid && observationValidation.errorMessage && (
                  <p role="alert" className="text-[11px] font-semibold text-red-600 dark:text-red-400 flex items-start gap-1 leading-snug">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{observationValidation.errorMessage}</span>
                  </p>
                )}
                {observationValidation.isValid && observationValidation.matchedRemovable.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {observationValidation.matchedRemovable.map((m) => (
                      <span
                        key={m.idInsumo || m.nombre}
                        className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-2 py-0.5 rounded-full"
                      >
                        <Check className="w-3 h-3 shrink-0" />
                        <span>Sin {m.nombre}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Desglose numérico */}
              <div className="pt-2.5 border-t border-slate-100 dark:border-gray-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-gray-400">
                  <span>Producto base ({quantity}x)</span>
                  <span className="font-bold text-slate-900 dark:text-gray-200 tabular-nums">
                    ${(basePrice * quantity).toLocaleString("es-CO")}
                  </span>
                </div>
                {additionsUnitPrice > 0 && (
                  <div className="flex items-center justify-between text-slate-600 dark:text-gray-400">
                    <span>Adiciones ({quantity}x)</span>
                    <span className="font-bold text-slate-900 dark:text-gray-200 tabular-nums">
                      +${(additionsUnitPrice * quantity).toLocaleString("es-CO")}
                    </span>
                  </div>
                )}
                {drinksTotal > 0 && (
                  <div className="flex items-center justify-between text-slate-600 dark:text-gray-400">
                    <span>Bebidas</span>
                    <span className="font-bold text-slate-900 dark:text-gray-200 tabular-nums">
                      +${drinksTotal.toLocaleString("es-CO")}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-100 dark:border-gray-800 flex items-baseline justify-between">
                  <span className="font-extrabold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                    Total a pagar
                  </span>
                  <span className="text-2xl font-black text-[#d2414c] dark:text-red-400 tabular-nums tracking-tight">
                    ${grandTotal.toLocaleString("es-CO")}
                  </span>
                </div>
              </div>

              {/* Selector de Cantidad Editable + Botón Primario */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between bg-slate-50 dark:bg-gray-800/70 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-gray-700/80">
                  <div>
                    <span className="text-xs font-bold text-slate-700 dark:text-gray-300 block">
                      Cantidad
                    </span>
                    {!isSoldOut ? (
                      <span className="text-[10.5px] font-semibold text-slate-400 dark:text-gray-500 tabular-nums">
                        Máx. {stockMax} disp. · {liveRemainingMainStock} rest.
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-bold text-rose-600 dark:text-rose-400">
                        Sin unidades disponibles
                      </span>
                    )}
                  </div>
                  <QuantityStepperInput
                    value={quantity}
                    min={1}
                    max={Math.max(1, stockMax)}
                    size="sm"
                    ariaLabel={`cantidad de ${producto.nombre}`}
                    onChange={handleMainQuantityChange}
                    onMaxReached={(limit, attempted) => triggerMainStockAlert(attempted, limit)}
                  />
                </div>

                {mainStockAlertBanner}

                <button
                  type="button"
                  disabled={isSoldOut}
                  onClick={handleConfirm}
                  className={`w-full py-3.5 px-5 rounded-xl text-white font-extrabold text-sm transition-all flex items-center justify-center gap-2 ${
                    isSoldOut
                      ? "bg-slate-400 dark:bg-gray-700 cursor-not-allowed opacity-85"
                      : "bg-[#d2414c] hover:bg-[#bf3742] shadow-lg shadow-[#d2414c]/25 cursor-pointer active:scale-[0.98]"
                  }`}
                >
                  <ShoppingCart className="w-4 h-4 stroke-[2.5] shrink-0" />
                  <span>
                    {isModalExpired
                      ? "Insumo vencido · No disponible"
                      : isComboDrinksExhausted
                      ? "Agotado · Sin bebidas disponibles"
                      : isSoldOut
                      ? "Agotado por el momento"
                      : `${editingCartItem ? "Guardar Cambios" : isPosMode ? "Agregar al Pedido" : "Agregar al Carrito"} · $${grandTotal.toLocaleString("es-CO")}`}
                  </span>
                </button>
              </div>

              <p className="text-[11px] text-slate-400 dark:text-gray-500 leading-snug flex items-start gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isPosMode
                    ? "Mostrador físico · Las exclusiones y adiciones se sincronizan con cocina e inventario."
                    : "Pago seguro con Wompi o al recibir. El valor del domicilio se cancela aparte al repartidor."}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Barra Inferior Fija Nativa (Móvil) */}
        <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-gray-900/95 backdrop-blur-xl border-t border-slate-200 dark:border-gray-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(15,23,42,0.14)] flex flex-col gap-2">
          {mainStockAlertBanner}
          <div className="flex items-center gap-3">
            <QuantityStepperInput
              value={quantity}
              min={1}
              max={Math.max(1, stockMax)}
              size="sm"
              ariaLabel={`cantidad de ${producto.nombre}`}
              onChange={handleMainQuantityChange}
              onMaxReached={(limit, attempted) => triggerMainStockAlert(attempted, limit)}
            />

            <button
              type="button"
              disabled={isSoldOut}
              onClick={handleConfirm}
              className={`flex-1 py-3.5 px-4 rounded-xl text-white font-extrabold text-sm transition-all flex items-center justify-center gap-2 ${
                isSoldOut
                  ? "bg-slate-400 dark:bg-gray-700 cursor-not-allowed opacity-75"
                  : "bg-[#d2414c] hover:bg-[#bf3742] shadow-md shadow-[#d2414c]/25 cursor-pointer active:scale-[0.98]"
              }`}
            >
              <ShoppingCart className="w-4 h-4 stroke-[2.5] shrink-0" />
              <span className="truncate">
                {isSoldOut ? "Agotado" : `${editingCartItem ? "Guardar" : "Agregar"} · $${grandTotal.toLocaleString("es-CO")}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODO MODAL COMPACTO (POS Vendedor / PersonalizarEventoModal)
  // ═══════════════════════════════════════════════════════════════════════════
  const innerCard = (
    <div className="bg-white dark:bg-gray-900 rounded-3xl sm:rounded-[32px] max-w-2xl sm:max-w-[720px] w-full shadow-2xl flex flex-col h-[92dvh] max-h-[860px] border border-gray-100 dark:border-gray-800 overflow-hidden relative transition-colors">
      <button
        type="button"
        onClick={onClose}
        className="absolute top-3.5 right-3.5 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-all cursor-pointer shadow-lg active:scale-95"
        title="Cerrar modal (Esc)"
      >
        <X className="w-5 h-5 stroke-[2.5]" />
      </button>

      <div className="overflow-y-auto overflow-x-hidden flex-1 no-scrollbar">
        {modalHeroAndTabs}
        {configuratorPanels}
        {kitchenNotesBlock}
      </div>

      <div className="p-3.5 sm:p-4 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 shadow-2xl flex flex-col gap-2.5 z-30">
        {mainStockAlertBanner}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center justify-between w-full sm:w-auto gap-3">
            <div className="flex items-center gap-2.5">
              <QuantityStepperInput
                value={quantity}
                min={1}
                max={Math.max(1, stockMax)}
                size="md"
                ariaLabel={`cantidad de ${producto.nombre}`}
                onChange={handleMainQuantityChange}
                onMaxReached={(limit, attempted) => triggerMainStockAlert(attempted, limit)}
              />
              {!isModalSoldOut && (
                <span className="hidden md:inline-block text-[11px] font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                  {stockMax} disp.
                </span>
              )}
            </div>

            <div className="sm:hidden text-right">
              <span className="text-[10px] text-gray-400 uppercase font-black tracking-wider block">
                Total a pagar
              </span>
              <span className="text-lg font-black text-[#d2414c] dark:text-red-400">
                ${grandTotal.toLocaleString("es-CO")}
              </span>
            </div>
          </div>

          <div className="hidden sm:flex flex-col text-right">
            {drinkHasSizes ? (
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 dark:text-gray-400 justify-end">
                <span className="text-[#d2414c] dark:text-red-400 font-black">
                  {isDrink ? displayDrinkTitle : `${producto.nombre.replace(/\s*400\s*ml/gi, "").trim()} • ${selectedSizeObj.label}`}
                </span>
              </div>
            ) : isDrink ? (
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 dark:text-gray-400 justify-end">
                <span className="text-[#d2414c] dark:text-red-400 font-black">
                  {displayDrinkTitle}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-gray-500 dark:text-gray-400 justify-end">
                <span>Base: ${basePrice.toLocaleString("es-CO")}</span>
                {additionsUnitPrice > 0 && <span>+ Extras: ${additionsUnitPrice.toLocaleString("es-CO")}</span>}
                {drinksTotal > 0 && <span>+ Bebidas: ${drinksTotal.toLocaleString("es-CO")}</span>}
              </div>
            )}
            <div className="flex items-baseline gap-1 justify-end">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total:</span>
              <span className="text-xl font-black text-[#d2414c] dark:text-red-400 leading-none">
                ${grandTotal.toLocaleString("es-CO")}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isModalSoldOut}
            onClick={handleConfirm}
            className={`w-full sm:w-auto px-6 py-3.5 rounded-2xl text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shrink-0 ${
              isModalSoldOut
                ? "bg-gray-500 dark:bg-gray-700 cursor-not-allowed opacity-85"
                : "bg-[#d2414c] hover:bg-[#bf3742] shadow-md shadow-[#d2414c]/20 cursor-pointer active:scale-[0.98]"
            }`}
          >
            <ShoppingCart className="w-4 h-4 stroke-[2.5]" />
            <span>
              {isModalExpired
                ? "Insumo vencido · No disponible"
                : isComboDrinksExhausted
                ? "Agotado · Sin bebidas disponibles"
                : isModalSoldOut
                ? "Agotado por el momento"
                : `${editingCartItem ? "Guardar Cambios" : mode === "pos" ? "Agregar al Pedido" : "Agregar al Carrito"} • $${grandTotal.toLocaleString("es-CO")}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      {innerCard}
    </div>
  );
}

export default FastFoodProductModal;

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  validateDatosReembolso,
  isCambioProductoResolucion,
  isSoloReembolsoResolucion
} from "../features/ventas/utils/datosReembolsoUtils.js";
import { calculateRecipeTotals } from "../features/fichas-tecnicas/utils/costoUtils.js";
import { buildDrinkSizeOptions } from "../shared/utils/drinkVariantUtils.js";
import { getCartDishVariantOptions } from "../shared/utils/cartItemEditUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const readSrc = (relPath) => fs.readFileSync(path.join(rootDir, relPath), "utf8");

// ═══════════════════════════════════════════════════════════════════════════
// MÓDULO 1: GESTIÓN DE DEVOLUCIONES
// ═══════════════════════════════════════════════════════════════════════════

test("M1: helpers distinguen cambio vs solo reembolso y validan Reversión Tarjeta / Wompi", () => {
  assert.equal(isCambioProductoResolucion("Cambio de producto"), true);
  assert.equal(isCambioProductoResolucion("Cambio de producto y devolución de dinero"), true);
  assert.equal(isCambioProductoResolucion("Devolución de dinero"), false);
  assert.equal(isSoloReembolsoResolucion("Devolución de dinero"), true);
  assert.equal(isSoloReembolsoResolucion("Cambio de producto y devolución de dinero"), false);

  const checkWompi = validateDatosReembolso(
    {
      banco: "Reversión Tarjeta / Wompi",
      titularNombre: "Carlos Pérez",
      titularTipoDocumento: "CC",
      titularDocumento: "10203040"
    },
    { allowCash: false }
  );
  assert.equal(checkWompi.valid, true);
  assert.equal(checkWompi.normalized.tipoCuenta, "Reversión Pasarela / Tarjeta");
});

test("M1: NuevaDevolucionModal y SolicitarDevolucionModal aplican flujos condicionales y selector libre de reemplazo", () => {
  const nuevaSrc = readSrc("features/ventas/componentes/devoluciones/NuevaDevolucionModal.jsx");
  const solicitarSrc = readSrc("features/ventas/componentes/devoluciones/SolicitarDevolucionModal.jsx");

  // En ambos modales mostrarCamposCambio SOLO se activa en cambio (nunca por motivo === "Pedido incorrecto")
  assert.match(nuevaSrc, /const mostrarCamposCambio = cant > 0 && esCambio;/);
  assert.doesNotMatch(nuevaSrc, /mostrarCamposCambio.*Pedido incorrecto/);
  assert.match(solicitarSrc, /const mostrarCamposCambio = cant > 0 && esCambio;/);
  assert.doesNotMatch(solicitarSrc, /mostrarCamposCambio.*Pedido incorrecto/);

  // Ambos integran ReemplazoProductoSelector, cantidadDisponibleDevolver y selección individual/total
  assert.match(nuevaSrc, /<ReemplazoProductoSelector/);
  assert.match(nuevaSrc, /cantidadDisponibleDevolver/);
  assert.match(nuevaSrc, /handleToggleSelectAll/);
  assert.match(solicitarSrc, /<ReemplazoProductoSelector/);
  assert.match(solicitarSrc, /checkVentaElegibilidad/);
  assert.match(solicitarSrc, /handleToggleSelectAll/);
});

test("M1: DevolucionDetalleModal, VentaDetalleModal y VentasTable exponen trazabilidad sin alterar la venta original", () => {
  const devDetSrc = readSrc("features/ventas/componentes/devoluciones/DevolucionDetalleModal.jsx");
  const ventaDetSrc = readSrc("features/ventas/componentes/gestion/VentaDetalleModal.jsx");
  const ventasTblSrc = readSrc("features/ventas/componentes/gestion/VentasTable.jsx");

  assert.match(devDetSrc, /productosReemplazo/);
  assert.match(devDetSrc, /ajusteValor/);
  assert.match(ventaDetSrc, /devolucionesAsociadas/);
  assert.match(ventaDetSrc, /Registro de venta original preservado sin alteraciones/);
  assert.match(ventaDetSrc, /productosReemplazoResumen/);
  assert.match(ventasTblSrc, /devolucionesAsociadas/);
  assert.match(ventasTblSrc, /codigoDevolucionAsociada/);
});

// ═══════════════════════════════════════════════════════════════════════════
// MÓDULO 2: COMPRAS, INSUMOS Y RECOMENDACIÓN DE PRECIO EN PRODUCTOS
// ═══════════════════════════════════════════════════════════════════════════

test("M2: calculateRecipeTotals recomienda precio desde precioVenta de insumos asociados o producto directo y conserva fallback 2.5x", () => {
  // 1. Insumo único de venta directa (gaseosa con precioVenta $4.500)
  const directo = calculateRecipeTotals([
    { cantidad: 1, unidadMedida: "und", costoUnitario: 2200, precioVenta: 4500, insumo: { unidadMedida: "und", precioVenta: 4500 } }
  ], 1);
  assert.equal(directo.tienePrecioVentaInsumos, true);
  assert.equal(directo.precioSugerido, 4500);
  assert.equal(directo.origenRecomendacion, "precio_venta_insumos");

  // 2. Receta multi-insumo donde los insumos tienen precioVenta definido
  const recetaConVenta = calculateRecipeTotals([
    { cantidad: 1, unidadMedida: "und", costoUnitario: 2000, precioVenta: 4000, insumo: { unidadMedida: "und", precioVenta: 4000 } },
    { cantidad: 200, unidadMedida: "gr", costoUnitario: 20000, precioVenta: 40000, insumo: { unidadMedida: "kg", precioVenta: 40000 } }
  ], 1);
  // 4000 + (0.2 * 40000 = 8000) = 12000
  assert.equal(recetaConVenta.tienePrecioVentaInsumos, true);
  assert.equal(recetaConVenta.precioSugerido, 12000);

  // 3. Receta sin precioVenta en insumos -> fallback clásico 2.5x redondeado a $500
  const soloCosto = calculateRecipeTotals([
    { cantidad: 1, unidadMedida: "und", costoUnitario: 4000, precioVenta: 0, insumo: { unidadMedida: "und", precioVenta: 0 } }
  ], 1);
  assert.equal(soloCosto.tienePrecioVentaInsumos, false);
  assert.equal(soloCosto.precioSugerido, 10000);
  assert.equal(soloCosto.origenRecomendacion, "margen_costo");
});

test("M2: InsumoModal, useInsumos, Compras y ProductoModal integran precioVenta, esProducto y recomendación editable", () => {
  const insumoModalSrc = readSrc("features/compras/componentes/insumos/InsumoModal.jsx");
  const useInsumosSrc = readSrc("features/compras/hooks/useInsumos.js");
  const nuevaCompraSrc = readSrc("features/compras/componentes/gestion/NuevaCompraModal.jsx");
  const detalleCompraSrc = readSrc("features/compras/componentes/gestion/DetalleCompraModal.jsx");
  const comprasTblSrc = readSrc("features/compras/componentes/gestion/ComprasTable.jsx");
  const productoModalSrc = readSrc("features/ventas/componentes/productos/ProductoModal.jsx");

  assert.match(insumoModalSrc, /También es producto/);
  assert.match(insumoModalSrc, /precioVenta/);
  assert.match(useInsumosSrc, /precioVenta:/);
  assert.match(useInsumosSrc, /esProducto:/);
  assert.match(nuevaCompraSrc, /Precio de Compra/);
  assert.match(nuevaCompraSrc, /precioVenta/);
  assert.match(detalleCompraSrc, /Precio Compra/);
  assert.match(detalleCompraSrc, /Precio Venta/);
  assert.match(comprasTblSrc, /Compra \/ Venta Ref\./);
  assert.match(productoModalSrc, /insumosProductoDirecto/);
  assert.match(productoModalSrc, /precioEditadoManualmente/);
});

// ═══════════════════════════════════════════════════════════════════════════
// MÓDULO 3: BLOQUEO DE STOCK AGOTADO O VENCIDO EN VENTAS
// ═══════════════════════════════════════════════════════════════════════════

test("M3: drinkVariantUtils y cartItemEditUtils no fabrican stock positivo cuando el producto o variante está agotado", () => {
  const drinkSizes = buildDrinkSizeOptions({
    baseProduct: { id: 8, nombre: "Coca-Cola 400ml", precio: 4500, stock: 0, agotado: true }
  });
  assert.ok(drinkSizes.length >= 1);
  for (const s of drinkSizes) {
    assert.equal(s.stock, 0);
    assert.equal(s.agotado, true);
  }

  const varOpts = getCartDishVariantOptions({
    id: 1,
    nombre: "Hamburguesa Chazin",
    precio: 18000,
    stock: 5,
    agotado: false,
    variantes: [
      { idVariante: 10, nombre: "Doble Carne", precio: 24000, stock: 0, agotado: true, estado: 1 }
    ]
  });
  const doble = varOpts.find((v) => v.idVariante === 10);
  assert.equal(doble.agotado, true);
  assert.equal(doble.stock, 0);
});

test("M3: servicios y componentes de ventas deshabilitan y etiquetan como Agotado productos, variantes y adiciones sin stock vigente", () => {
  const adicSrvSrc = readSrc("features/compras/servicios/adicionesService.js");
  const varInspSrc = readSrc("shared/components/ui/ProductVariantInspector.jsx");
  const cartDrawerSrc = readSrc("features/cliente/componentes/CartDrawer.jsx");
  const cartCtxSrc = readSrc("shared/context/CartContext.jsx");
  const agregarModalSrc = readSrc("features/ventas/componentes/gestion/AgregarProductosPedidoModal.jsx");
  const evtCarouselSrc = readSrc("features/cliente/componentes/EventosCarousel.jsx");
  const kioskCarouselSrc = readSrc("features/pos/components/KioskPromoCarousel.jsx");

  assert.doesNotMatch(adicSrvSrc, /ADICIONES_CONTINUITY_FALLBACK/);
  assert.match(varInspSrc, /disabled=\{isVarSoldOut\}/);
  assert.match(varInspSrc, /Agotado/);
  assert.match(cartDrawerSrc, /disabled=\{cartSharedConflicts\.hasConflicts\}/);
  assert.match(cartDrawerSrc, /disabled=\{isOptSoldOut\}/);
  assert.match(cartDrawerSrc, /disabled=\{isVarSoldOut\}/);
  assert.match(cartCtxSrc, /if \(liveAd\.agotado === true\) return null;/);
  assert.match(agregarModalSrc, /isAgotadoProd/);
  assert.match(agregarModalSrc, /isAdSoldOut/);
  assert.match(evtCarouselSrc, /disabled=\{isEvtSoldOut\}/);
  assert.match(kioskCarouselSrc, /isBannerSoldOut/);
});

test("UX/UI Vistas Completas: AgregarProductosPedidoModal y SolicitarDevolucionModal operan como vistas completas panorámicas", () => {
  const agregarSrc = readSrc("features/ventas/componentes/gestion/AgregarProductosPedidoModal.jsx");
  const solicitarSrc = readSrc("features/ventas/componentes/devoluciones/SolicitarDevolucionModal.jsx");
  const reemplazoSrc = readSrc("features/ventas/componentes/devoluciones/ReemplazoProductoSelector.jsx");
  const perfilSrc = readSrc("features/cliente/paginas/ClientePerfil.jsx");
  const gestionVentasSrc = readSrc("features/ventas/paginas/GestionVentas.jsx");
  const ventaDetalleSrc = readSrc("features/ventas/componentes/gestion/VentaDetalleModal.jsx");

  // Soportan ModalOrPageView + asPageView + aprovechamiento completo del espacio
  assert.match(agregarSrc, /ModalOrPageView/);
  assert.match(agregarSrc, /asPageView = false/);
  assert.match(agregarSrc, /xl:grid-cols-3 2xl:grid-cols-4/);
  assert.match(solicitarSrc, /ModalOrPageView/);
  assert.match(solicitarSrc, /asPageView = false/);
  assert.match(solicitarSrc, /lg:grid-cols-12/);
  assert.match(solicitarSrc, /wideLayout=\{asPageView\}/);
  assert.match(reemplazoSrc, /wideLayout = false/);
  assert.match(reemplazoSrc, /categoryTabs/);

  // Integrados como vistas completas en ClientePerfil, GestionVentas y VentaDetalleModal
  assert.match(perfilSrc, /<SolicitarDevolucionModal[\s\S]*asPageView/);
  assert.match(perfilSrc, /<AgregarProductosPedidoModal[\s\S]*asPageView/);
  assert.match(gestionVentasSrc, /<AgregarProductosPedidoModal[\s\S]*asPageView/);
  assert.match(ventaDetalleSrc, /if \(asPageView && agregarProductosOpen\)/);
});

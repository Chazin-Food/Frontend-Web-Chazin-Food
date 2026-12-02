import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "@/features/autenticacion/hooks/useAuth";
import { hasPrivilege, canAccessPosModule } from "@/features/configuracion/utils/privilegiosUtils";
import {
  isAdminUser,
  isPureClienteUser,
  userHasClienteRole,
  userHasRole
} from "@/shared/utils/userRoleUtils";

function safeInternalRedirect(raw) {
  if (typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/login")) {
    return "/";
  }
  return trimmed;
}

function RedirectToLoginPreservingTarget() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const cuenta = String(params.get("cuenta") || "").trim().toLowerCase();
  const target = `${location.pathname}${location.search || ""}`;
  const emailParam = cuenta ? `&email=${encodeURIComponent(cuenta)}` : "";
  return <Navigate to={`/login?redirect=${encodeURIComponent(target)}${emailParam}`} replace />;
}

function SmartLoginRoute({ user }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const requestedEmail = String(params.get("email") || "").trim().toLowerCase();
  const switchAccount = params.get("switchAccount") === "1";
  const currentEmail = String(user?.email || user?.correo || "").trim().toLowerCase();

  const isDifferentRequestedAccount = Boolean(requestedEmail && currentEmail && requestedEmail !== currentEmail);
  const isExplicitGenericSwitch = Boolean(switchAccount && !requestedEmail);

  if (isDifferentRequestedAccount || isExplicitGenericSwitch) {
    return (
      <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
        <Login />
      </Suspense>
    );
  }

  const isClienteCapable = !user || userHasClienteRole(user);
  let target = safeInternalRedirect(params.get("redirect"));
  if (!isClienteCapable && target.startsWith("/perfil") && !requestedEmail) {
    target = "/";
  }
  return <Navigate to={target} replace />;
}

function SmartPerfilRoute({ user, isCliente, staffHomePath = "/" }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const targetCuenta = String(params.get("cuenta") || "").trim().toLowerCase();
  const currentEmail = String(user?.email || user?.correo || "").trim().toLowerCase();

  // Si el enlace de correo pertenece a otra cuenta distinta a la sesión abierta en el navegador,
  // enviar al login para cambiar de cuenta en lugar de abrir el perfil equivocado.
  if (targetCuenta && currentEmail && targetCuenta !== currentEmail) {
    const target = `${location.pathname}${location.search || ""}`;
    return (
      <Navigate
        to={`/login?switchAccount=1&email=${encodeURIComponent(targetCuenta)}&redirect=${encodeURIComponent(target)}`}
        replace
      />
    );
  }

  if (isCliente) {
    return (
      <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
        <ClientePerfil />
      </Suspense>
    );
  }

  // Personal administrativo / operativo: abrir su modal de perfil propio (nunca la vista VIP de cliente)
  const sep = staffHomePath.includes("?") ? "&" : "?";
  return <Navigate to={`${staffHomePath}${sep}abrirPerfil=1`} replace />;
}

// ── ClienteLanding: lazy-loaded para reducir el bundle inicial (≈177KB menos) ──
const ClienteLanding = lazy(() => import("@/features/cliente/paginas/ClienteLanding").then(m => ({ default: m.ClienteLanding })));
const ProductoDetalleCliente = lazy(() => import("@/features/cliente/paginas/ProductoDetalleCliente").then(m => ({ default: m.ProductoDetalleCliente })));
const ClienteCheckout = lazy(() => import("@/features/cliente/paginas/ClienteCheckout").then(m => ({ default: m.ClienteCheckout })));

// ── Code Splitting con React.lazy para ChazinLoader y rutas secundarias ──
const ChazinLoader = lazy(() => import("@/shared/components/ui/ChazinLoader").then(m => ({ default: m.ChazinLoader })));
const Layout = lazy(() => import("@/shared/components/layout/Layout").then(m => ({ default: m.Layout })));
const Dashboard = lazy(() => import("@/features/panel-principal/paginas/Dashboard").then(m => ({ default: m.Dashboard })));
const CategoriaInsumos = lazy(() => import("@/features/compras/paginas/CategoriaInsumos").then(m => ({ default: m.CategoriaInsumos })));
const Insumos = lazy(() => import("@/features/compras/paginas/Insumos").then(m => ({ default: m.Insumos })));
const Proveedores = lazy(() => import("@/features/compras/paginas/Proveedores").then(m => ({ default: m.Proveedores })));
const GestionCompras = lazy(() => import("@/features/compras/paginas/GestionCompras").then(m => ({ default: m.GestionCompras })));
const CategoriaProductos = lazy(() => import("@/features/ventas/paginas/CategoriaProductos").then(m => ({ default: m.CategoriaProductos })));
const Productos = lazy(() => import("@/features/ventas/paginas/Productos").then(m => ({ default: m.Productos })));
const Clientes = lazy(() => import("@/features/ventas/paginas/Clientes").then(m => ({ default: m.Clientes })));
const GestionVentas = lazy(() => import("@/features/ventas/paginas/GestionVentas").then(m => ({ default: m.GestionVentas })));
const Devoluciones = lazy(() => import("@/features/ventas/paginas/Devoluciones"));
const Roles = lazy(() => import("@/features/configuracion/paginas/Roles").then(m => ({ default: m.Roles })));
const Usuarios = lazy(() => import("@/features/configuracion/paginas/Usuarios").then(m => ({ default: m.Usuarios })));
const Login = lazy(() => import("@/features/autenticacion/paginas/Login").then(m => ({ default: m.Login })));
const ForgotPassword = lazy(() => import("@/features/autenticacion/paginas/ForgotPassword").then(m => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import("@/features/autenticacion/paginas/ResetPassword").then(m => ({ default: m.ResetPassword })));
const ActivarCuenta = lazy(() => import("@/features/autenticacion/paginas/ActivarCuenta").then(m => ({ default: m.ActivarCuenta })));
const ClientePerfil = lazy(() => import("@/features/cliente/paginas/ClientePerfil").then(m => ({ default: m.ClientePerfil })));
const CocineroDashboard = lazy(() => import("@/features/cocinero/paginas/CocineroDashboard").then(m => ({ default: m.CocineroDashboard })));
const FichasTecnicas = lazy(() => import("@/features/fichas-tecnicas/paginas/FichasTecnicas").then(m => ({ default: m.FichasTecnicas })));
const GestionProduccion = lazy(() => import("@/features/produccion/paginas/GestionProduccion").then(m => ({ default: m.GestionProduccion })));
const Empleados = lazy(() => import("@/features/produccion/paginas/Empleados").then(m => ({ default: m.Empleados })));
const PosVendedor = lazy(() => import("@/features/pos/paginas/PosVendedor"));

/**
 * Maps permission names (as stored in the DB) to route paths.
 * A user with a given permission + Ver privilege will have access to the corresponding route(s).
 */
const PERMISSION_ROUTE_MAP = {
  "Dashboard": { path: "", element: <Dashboard /> },
  "Categoría Insumos": { path: "compras/categoria-insumos", element: <CategoriaInsumos /> },
  "Insumos": { path: "compras/insumos", element: <Insumos /> },
  "Proveedores": { path: "compras/proveedores", element: <Proveedores /> },
  "Gestión de Compras": { path: "compras/gestion", element: <GestionCompras /> },
  "Categoría Productos": { path: "ventas/categoria-productos", element: <CategoriaProductos /> },
  "Productos": { path: "ventas/productos", element: <Productos /> },
  "Fichas Técnicas": { path: "ventas/fichas-tecnicas", element: <FichasTecnicas /> },
  "Empleados": { path: "produccion/empleados", element: <Empleados /> },
  "Gestión de Empleados": { path: "produccion/empleados", element: <Empleados /> },
  "Gestión de Producción": { path: "produccion/gestion", element: <GestionProduccion /> },
  "Clientes": { path: "ventas/clientes", element: <Clientes /> },
  "Gestión de Ventas": { path: "ventas/gestion-ventas", element: <GestionVentas /> },
  "Devoluciones": { path: "ventas/devoluciones", element: <Devoluciones /> },
  "Punto de Venta": { path: "ventas/pos", element: <PosVendedor /> },
  "Vendedor": { path: "ventas/pos", element: <PosVendedor /> },
  "Roles": { path: "configuracion/roles", element: <Roles /> },
  "Usuarios": { path: "configuracion/usuarios", element: <Usuarios /> },
};

export function AppRoutes() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
        <Route path="/menu" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
        <Route
          path="/producto/:id"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO PRODUCTO..." />}>
              <ProductoDetalleCliente />
            </Suspense>
          }
        />
        <Route
          path="/checkout"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO CHECKOUT..." />}>
              <ClienteCheckout />
            </Suspense>
          }
        />
        <Route
          path="/finalizar-pedido"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO CHECKOUT..." />}>
              <ClienteCheckout />
            </Suspense>
          }
        />
        <Route path="/perfil" element={<RedirectToLoginPreservingTarget />} />
        <Route
          path="/login"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
              <Login />
            </Suspense>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
              <ForgotPassword />
            </Suspense>
          }
        />
        <Route
          path="/reset-password"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
              <ResetPassword />
            </Suspense>
          }
        />
        <Route
          path="/activar-cuenta"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
              <ActivarCuenta />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const hasClienteRole = userHasClienteRole(user);
  const isPureCliente = isPureClienteUser(user);
  const isAdmin = isAdminUser(user);
  const hasCocineroRole = userHasRole(user, "cocinero") || userHasRole(user, 2);
  const hasVendedorRole = userHasRole(user, "vendedor") || userHasRole(user, 3);
  const isCocineroDashboardOnly = hasCocineroRole && !isAdmin && !hasVendedorRole && !canAccessPosModule(user);

  // ── Cliente puro: landing page & perfil ──
  if (isPureCliente) {
    return (
      <Routes>
        <Route path="/" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
        <Route path="/menu" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
        <Route
          path="/producto/:id"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO PRODUCTO..." />}>
              <ProductoDetalleCliente />
            </Suspense>
          }
        />
        <Route
          path="/checkout"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO CHECKOUT..." />}>
              <ClienteCheckout />
            </Suspense>
          }
        />
        <Route
          path="/finalizar-pedido"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO CHECKOUT..." />}>
              <ClienteCheckout />
            </Suspense>
          }
        />
        <Route path="/perfil" element={<SmartPerfilRoute user={user} isCliente={true} />} />
        <Route
          path="/activar-cuenta"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
              <ActivarCuenta />
            </Suspense>
          }
        />
        <Route
          path="/reset-password"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
              <ResetPassword />
            </Suspense>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
              <ForgotPassword />
            </Suspense>
          }
        />
        <Route path="/login" element={<SmartLoginRoute user={user} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // ── Cocinero (solo Cocinero o Cocinero + Cliente): KDS en / y tienda/perfil si también es Cliente ──
  if (isCocineroDashboardOnly) {
    return (
      <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
        <Routes>
          <Route path="/" element={<CocineroDashboard />} />
          <Route path="/menu" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
          <Route path="/tienda" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
          <Route path="/producto/:id" element={<ProductoDetalleCliente />} />
          <Route path="/checkout" element={<ClienteCheckout />} />
          <Route path="/finalizar-pedido" element={<ClienteCheckout />} />
          <Route path="/perfil" element={<SmartPerfilRoute user={user} isCliente={hasClienteRole} />} />
          <Route path="/fichas-tecnicas" element={<FichasTecnicas readOnly />} />
          <Route path="/activar-cuenta" element={<ActivarCuenta />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/login" element={<SmartLoginRoute user={user} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    );
  }

  // ── Administrador / Admin: full access to everything ──
  if (isAdmin) {
    return (
      <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
        <Routes>
          <Route path="/login" element={<SmartLoginRoute user={user} />} />
          <Route path="/activar-cuenta" element={<ActivarCuenta />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/menu" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
          <Route path="/producto/:id" element={<ProductoDetalleCliente />} />
          <Route path="/checkout" element={<ClienteCheckout />} />
          <Route path="/finalizar-pedido" element={<ClienteCheckout />} />
          <Route path="/tienda" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
          <Route path="/cliente" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
          <Route path="/perfil" element={<SmartPerfilRoute user={user} isCliente={false} />} />
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="compras/categoria-insumos" element={<CategoriaInsumos />} />
            <Route path="compras/insumos" element={<Insumos />} />
            <Route path="compras/proveedores" element={<Proveedores />} />
            <Route path="compras/gestion" element={<GestionCompras />} />
            <Route path="produccion/gestion" element={<GestionProduccion />} />
            <Route path="ventas/categoria-productos" element={<CategoriaProductos />} />
            <Route path="ventas/productos" element={<Productos />} />
            <Route path="produccion/empleados" element={<Empleados />} />
            <Route path="ventas/clientes" element={<Clientes />} />
            <Route path="ventas/gestion-ventas" element={<GestionVentas />} />
            <Route path="ventas/devoluciones" element={<Devoluciones />} />
            <Route path="ventas/pos" element={<PosVendedor />} />
            <Route path="ventas/fichas-tecnicas" element={<FichasTecnicas />} />
            <Route path="configuracion/roles" element={<Roles />} />
            <Route path="configuracion/usuarios" element={<Usuarios />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    );
  }

  // ── Any other role (Vendedor u otros roles personalizados): 100% basado en permisos y privilegios reales ──
  const allowedRoutesMap = new Map();
  for (const [perm, routeConfig] of Object.entries(PERMISSION_ROUTE_MAP)) {
    if (perm === "Punto de Venta" || perm === "Vendedor") continue;
    if (hasPrivilege(user, perm, "ver") && !allowedRoutesMap.has(routeConfig.path)) {
      allowedRoutesMap.set(routeConfig.path, routeConfig);
    }
  }
  if (canAccessPosModule(user) && !allowedRoutesMap.has("ventas/pos")) {
    allowedRoutesMap.set("ventas/pos", PERMISSION_ROUTE_MAP["Punto de Venta"]);
  }
  const allowedRoutes = Array.from(allowedRoutesMap.values());
  const nonIndexRoutes = allowedRoutes.filter((r) => r.path !== "");

  const isVendedor = hasVendedorRole;
  const hasDashboard = allowedRoutesMap.has("");
  const hasPos = allowedRoutesMap.has("ventas/pos");
  const hasGestionVentas = allowedRoutesMap.has("ventas/gestion-ventas");

  const defaultPath = isVendedor
    ? hasPos
      ? "ventas/pos"
      : hasGestionVentas
        ? "ventas/gestion-ventas"
        : hasDashboard
          ? ""
          : nonIndexRoutes[0]?.path || ""
    : hasDashboard
      ? ""
      : hasGestionVentas
        ? "ventas/gestion-ventas"
        : hasPos
          ? "ventas/pos"
          : nonIndexRoutes[0]?.path || "";

  const fallbackHomeTarget = defaultPath ? `/${defaultPath}` : "/";

  const noModulesFallback = (
    <div className="p-6 sm:p-10 max-w-lg mx-auto text-center space-y-3">
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-6 shadow-xs space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
          Sin módulos habilitados
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Tu rol actual no tiene permisos de visualización activos. Solicita a un administrador habilitar los módulos correspondientes en Roles y Permisos.
        </p>
      </div>
    </div>
  );

  return (
    <Suspense fallback={<ChazinLoader fullScreen size="lg" text="CARGANDO..." />}>
      <Routes>
        <Route path="/login" element={<SmartLoginRoute user={user} />} />
        <Route path="/activar-cuenta" element={<ActivarCuenta />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/menu" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
        <Route path="/tienda" element={<Suspense fallback={null}><ClienteLanding /></Suspense>} />
        <Route path="/producto/:id" element={<ProductoDetalleCliente />} />
        <Route path="/checkout" element={<ClienteCheckout />} />
        <Route path="/finalizar-pedido" element={<ClienteCheckout />} />
        <Route
          path="/perfil"
          element={<SmartPerfilRoute user={user} isCliente={hasClienteRole} staffHomePath={fallbackHomeTarget} />}
        />
        <Route path="/" element={<Layout />}>
          {hasDashboard ? (
            <Route index element={<Dashboard />} />
          ) : defaultPath ? (
            <Route index element={<Navigate to={`/${defaultPath}`} replace />} />
          ) : (
            <Route index element={noModulesFallback} />
          )}
          {nonIndexRoutes.map((route) => (
            <Route key={route.path} path={route.path} element={route.element} />
          ))}
          <Route path="*" element={<Navigate to={fallbackHomeTarget} replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

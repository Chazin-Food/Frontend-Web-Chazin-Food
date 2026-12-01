import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.resolve(__dirname, "..");

const readSrc = (relPath) => fs.readFileSync(path.join(SRC_DIR, relPath), "utf8");

test("BUG-QA-01: ventasService define getMyOrders con filtrado por propietario y ClienteCheckout lo invoca con user", () => {
  const ventasServiceSrc = readSrc("features/ventas/servicios/ventasService.js");
  const checkoutSrc = readSrc("features/cliente/paginas/ClienteCheckout.jsx");

  assert.match(
    ventasServiceSrc,
    /\bgetMyOrders\s*:\s*async\s*\(\s*currentUser\s*=\s*null\s*\)/,
    "ventasService debe exportar getMyOrders(currentUser = null)"
  );
  assert.match(
    ventasServiceSrc,
    /currentUser\.idUsuario|vUid\s*===\s*uid/,
    "getMyOrders debe filtrar los pedidos por propietario cuando recibe currentUser"
  );
  assert.match(
    checkoutSrc,
    /ventasService\s*\.\s*getMyOrders\s*\(\s*user\s*\)/,
    "ClienteCheckout debe pasar el usuario autenticado a ventasService.getMyOrders(user)"
  );
});

test("BUG-QA-02: productosService define getProductoById y sanitiza marca para carga directa /producto/:id", () => {
  const productosServiceSrc = readSrc("features/ventas/servicios/productosService.js");
  const productoDetalleSrc = readSrc("features/cliente/paginas/ProductoDetalleCliente.jsx");

  assert.match(
    productosServiceSrc,
    /\bgetProductoById\s*:\s*async\s*\(\s*id\s*\)/,
    "productosService debe exportar getProductoById(id)"
  );
  assert.match(
    productosServiceSrc,
    /apiClient\.get\(\s*`\/productos\/\$\{id\}`\s*\)/,
    "getProductoById debe consultar GET /productos/:id"
  );
  assert.match(
    productosServiceSrc,
    /sanitizeCatalogProduct\s*\(/,
    "getProductoById debe sanitizar el producto devuelto"
  );
  assert.match(
    productoDetalleSrc,
    /productosService\.getProductoById\s*\(\s*prodId\s*\)/,
    "ProductoDetalleCliente debe consumir productosService.getProductoById(prodId)"
  );
});

test("OBS-QA-05: AceptacionLegalCheckbox usa botones inline text-left para evitar centrado y salto del asterisco", () => {
  const politicaSrc = readSrc("shared/components/ui/PoliticaDatosModal.jsx");
  const matches = politicaSrc.match(/className="inline text-left font-bold/g) || [];
  assert.equal(
    matches.length,
    2,
    "Ambos botones legales en AceptacionLegalCheckbox deben llevar 'inline text-left'"
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeSalesReportMetrics } from "../features/ventas/utils/ventasReportMetrics.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("devolucionesService usa noCache: true en todas las lecturas transaccionales", () => {
  const src = fs.readFileSync(
    path.join(rootDir, "features/ventas/servicios/devolucionesService.js"),
    "utf8"
  );
  const noCacheCount = (src.match(/noCache:\s*true/g) || []).length;
  assert.ok(noCacheCount >= 5, `Se esperaban >= 5 llamadas con noCache: true, encontradas: ${noCacheCount}`);
});

test("DevolucionesTable sincroniza paginación controlada y acota currentPage para evitar tabla vacía al filtrar", () => {
  const tableSrc = fs.readFileSync(
    path.join(rootDir, "features/ventas/componentes/devoluciones/DevolucionesTable.jsx"),
    "utf8"
  );
  const pageSrc = fs.readFileSync(
    path.join(rootDir, "features/ventas/paginas/Devoluciones.jsx"),
    "utf8"
  );
  assert.match(tableSrc, /Math\.min\(Math\.max\(1,\s*Number\(rawCurrentPage/);
  assert.match(tableSrc, /timeZone:\s*["']America\/Bogota["']/);
  assert.match(pageSrc, /currentPage=\{currentPage\}/);
  assert.match(pageSrc, /onPageChange=\{setCurrentPage\}/);
});

test("DevolucionDetalleModal confirma reembolso antes de completar, envía estado explícito y no duplica toasts", () => {
  const src = fs.readFileSync(
    path.join(rootDir, "features/ventas/componentes/devoluciones/DevolucionDetalleModal.jsx"),
    "utf8"
  );
  assert.match(src, /requiereConfirmarReembolsoEnCierre/);
  assert.match(src, /estado:\s*nextEstado/);
  assert.match(src, /puedeRechazarAprobada/);
  assert.doesNotMatch(src, /notify\.success\("Devolución Rechazada"/);
});

test("NuevaDevolucionModal bloquea envío de ventas no elegibles y distingue reposición ($0) de reembolso", () => {
  const src = fs.readFileSync(
    path.join(rootDir, "features/ventas/componentes/devoluciones/NuevaDevolucionModal.jsx"),
    "utf8"
  );
  assert.match(src, /if\s*\(\s*!ventaInfo\.elegible\s*\)/);
  assert.match(src, /!ventaInfo\.elegible\s*\|\|\s*prodsDevueltos\.length === 0/);
  assert.match(src, /tieneDevolucionActiva/);
});

test("ClienteDevolucionResumen y ClientePerfil permiten reenviar tras rechazo sin deadlock en aprobadas", () => {
  const resumenSrc = fs.readFileSync(
    path.join(rootDir, "features/ventas/componentes/devoluciones/ClienteDevolucionResumen.jsx"),
    "utf8"
  );
  const perfilSrc = fs.readFileSync(
    path.join(rootDir, "features/cliente/paginas/ClientePerfil.jsx"),
    "utf8"
  );
  assert.match(resumenSrc, /Enviar Nueva Solicitud/);
  assert.match(perfilSrc, /String\(d\.estado \|\| ""\)\.toUpperCase\(\) !== "RECHAZADA"/);
  assert.match(perfilSrc, /puedeSolicitar:.*tieneUnidadesDisponibles/);
});

test("computeSalesReportMetrics no descuenta dinero cuando estadoReembolso es NO_VALIDO", () => {
  const res = computeSalesReportMetrics({
    ventas: [
      {
        idVenta: 1,
        numeroVenta: "VEN-0001",
        fechaVenta: "2026-05-10T18:00:00.000Z",
        origen: "ONLINE",
        tipoEntrega: "Domicilio",
        metodoPago: "Wompi",
        total: 50000,
        estadoEntrega: "ENTREGADO",
        estadoAprobacion: "APROBADO",
        detalles: [
          {
            idDetalleVenta: 10,
            idVariante: 5,
            cantidad: 2,
            precioUnitario: 25000,
            subtotal: 50000,
            variante: { nombre: "Clásica", producto: { idProducto: 1, nombre: "Hamburguesa Clásica Chazin" } }
          }
        ]
      }
    ],
    devoluciones: [
      {
        idDevolucion: 77,
        idVenta: 1,
        estado: "APROBADA",
        tipoResolucion: "Cambio de producto y devolución de dinero",
        estadoReembolso: "NO_VALIDO",
        valorDevuelto: 25000,
        productosDevueltos: [
          { idDetalleVenta: 10, idVariante: 5, nombre: "Hamburguesa Clásica Chazin", cantidad: 1, precioUnitario: 25000 }
        ]
      }
    ]
  });

  assert.equal(res.kpis.totalReembolsos, 0);
  assert.equal(res.kpis.ingresosNetos, 50000);
});

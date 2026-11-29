import assert from "node:assert/strict";
import {
  hasPrivilege,
  canAccessPosModule,
  parsePermisosYPrivilegios,
  buildPermisosArray,
  getPlantillaRol
} from "../features/configuracion/utils/privilegiosUtils.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log("=== privilegiosUtils.test.mjs ===");

test("1. Administrador siempre tiene acceso total y POS", () => {
  const adminByRol = { rol: "Administrador", permisos: [] };
  const adminById = { idRol: 1, rol: "Staff", permisos: [] };

  for (const u of [adminByRol, adminById]) {
    assert.equal(hasPrivilege(u, "Dashboard", "ver"), true);
    assert.equal(hasPrivilege(u, "Roles", "eliminar"), true);
    assert.equal(hasPrivilege(u, "Devoluciones", "editar"), true);
    assert.equal(canAccessPosModule(u), true);
  }
});

test("2. Vendedor con solo Gestión de Ventas:Ver NO hereda Devoluciones, Clientes, Producción ni POS", () => {
  const vendedor = {
    idRol: 3,
    rol: "Vendedor",
    permisos: ["Gestión de Ventas", "Gestión de Ventas:Ver"]
  };

  assert.equal(hasPrivilege(vendedor, "Gestión de Ventas", "ver"), true);
  assert.equal(hasPrivilege(vendedor, "Gestión de Ventas", "crear"), false);
  assert.equal(hasPrivilege(vendedor, "Gestión de Ventas", "editar"), false);
  assert.equal(hasPrivilege(vendedor, "Gestión de Ventas", "eliminar"), false);
  assert.equal(canAccessPosModule(vendedor), false);

  // Sin fugas hacia otros módulos ni por ser rol Vendedor
  assert.equal(hasPrivilege(vendedor, "Devoluciones", "ver"), false);
  assert.equal(hasPrivilege(vendedor, "Devoluciones", "crear"), false);
  assert.equal(hasPrivilege(vendedor, "Clientes", "ver"), false);
  assert.equal(hasPrivilege(vendedor, "Categoría Productos", "ver"), false);
  assert.equal(hasPrivilege(vendedor, "Productos", "ver"), false);
  assert.equal(hasPrivilege(vendedor, "Gestión de Producción", "ver"), false);
  assert.equal(hasPrivilege(vendedor, "Empleados", "ver"), false);
  assert.equal(hasPrivilege(vendedor, "Dashboard", "ver"), false);
});

test("3. Activar Crear en Gestión de Ventas habilita Punto de Venta (POS)", () => {
  const vendedorConPos = {
    idRol: 3,
    rol: "Vendedor",
    permisos: ["Gestión de Ventas", "Gestión de Ventas:Ver", "Gestión de Ventas:Crear"]
  };

  assert.equal(hasPrivilege(vendedorConPos, "Gestión de Ventas", "ver"), true);
  assert.equal(hasPrivilege(vendedorConPos, "Gestión de Ventas", "crear"), true);
  assert.equal(canAccessPosModule(vendedorConPos), true);
  assert.equal(hasPrivilege(vendedorConPos, "Gestión de Ventas", "editar"), false);
  assert.equal(hasPrivilege(vendedorConPos, "Devoluciones", "ver"), false);
});

test("4. Compatibilidad con permiso legacy 'Punto de Venta' sin fuga del rol 'Vendedor'", () => {
  const legacyPos = {
    idRol: 3,
    rol: "Vendedor",
    permisos: ["Punto de Venta"]
  };
  assert.equal(canAccessPosModule(legacyPos), true);

  const legacyPosSoloVer = {
    idRol: 3,
    rol: "Vendedor",
    permisos: ["Punto de Venta", "Punto de Venta:Ver"]
  };
  assert.equal(canAccessPosModule(legacyPosSoloVer), false);

  const legacyVendedorString = {
    idRol: 3,
    rol: "Vendedor",
    permisos: ["Vendedor"]
  };
  assert.equal(canAccessPosModule(legacyVendedorString), false);
});

test("5. Quitar o agregar cualquier módulo (Dashboard, Compras, Proveedores, Empleados, Roles) responde dinámicamente", () => {
  const base = {
    idRol: 3,
    rol: "Vendedor",
    permisos: [
      "Dashboard",
      "Dashboard:Ver",
      "Proveedores",
      "Proveedores:Ver",
      "Proveedores:Crear",
      "Empleados",
      "Empleados:Ver",
      "Roles",
      "Roles:Ver"
    ]
  };

  assert.equal(hasPrivilege(base, "Dashboard", "ver"), true);
  assert.equal(hasPrivilege(base, "Proveedores", "ver"), true);
  assert.equal(hasPrivilege(base, "Proveedores", "crear"), true);
  assert.equal(hasPrivilege(base, "Proveedores", "editar"), false);
  assert.equal(hasPrivilege(base, "Proveedores", "eliminar"), false);
  assert.equal(hasPrivilege(base, "Empleados", "ver"), true);
  assert.equal(hasPrivilege(base, "Empleados", "crear"), false);
  assert.equal(hasPrivilege(base, "Roles", "ver"), true);
  assert.equal(hasPrivilege(base, "Roles", "editar"), false);
  assert.equal(hasPrivilege(base, "Usuarios", "ver"), false);
});

test("6. El grupo padre 'Producción' no se filtra a sub-módulos individuales", () => {
  const roleWithLegacyGroup = {
    idRol: 5,
    rol: "Auxiliar",
    permisos: ["Producción", "Ventas", "Compras"]
  };

  assert.equal(hasPrivilege(roleWithLegacyGroup, "Categoría Productos", "ver"), false);
  assert.equal(hasPrivilege(roleWithLegacyGroup, "Productos", "ver"), false);
  assert.equal(hasPrivilege(roleWithLegacyGroup, "Empleados", "ver"), false);
  assert.equal(hasPrivilege(roleWithLegacyGroup, "Gestión de Producción", "ver"), false);
  assert.equal(hasPrivilege(roleWithLegacyGroup, "Devoluciones", "ver"), false);
  assert.equal(hasPrivilege(roleWithLegacyGroup, "Proveedores", "ver"), false);
});

test("7. Alias 'Gestión de Empleados' <-> 'Empleados' funciona en hasPrivilege y parsePermisosYPrivilegios", () => {
  const userAlias = {
    idRol: 6,
    rol: "Supervisor",
    permisos: ["Gestión de Empleados", "Gestión de Empleados:Ver", "Gestión de Empleados:Editar"]
  };

  assert.equal(hasPrivilege(userAlias, "Empleados", "ver"), true);
  assert.equal(hasPrivilege(userAlias, "Empleados", "editar"), true);
  assert.equal(hasPrivilege(userAlias, "Empleados", "eliminar"), false);

  const parsed = parsePermisosYPrivilegios(userAlias.permisos);
  assert.equal(parsed["Empleados"].activo, true);
  assert.equal(parsed["Empleados"].privilegios.ver, true);
  assert.equal(parsed["Empleados"].privilegios.editar, true);
  assert.equal(parsed["Empleados"].privilegios.crear, false);
  assert.equal(parsed["Empleados"].privilegios.eliminar, false);
});

test("8. Roundtrip parsePermisosYPrivilegios + buildPermisosArray y soporte de arrays solo granulares", () => {
  const granularOnly = ["Devoluciones:Ver", "Clientes:Ver", "Clientes:Crear"];
  const parsed = parsePermisosYPrivilegios(granularOnly);

  assert.equal(parsed["Devoluciones"].activo, true);
  assert.deepEqual(parsed["Devoluciones"].privilegios, {
    ver: true,
    crear: false,
    editar: false,
    eliminar: false
  });
  assert.equal(parsed["Clientes"].activo, true);
  assert.deepEqual(parsed["Clientes"].privilegios, {
    ver: true,
    crear: true,
    editar: false,
    eliminar: false
  });
  assert.equal(parsed["Productos"].activo, false);

  // Desactivar Devoluciones y volver a serializar
  parsed["Devoluciones"].activo = false;
  const serialized = buildPermisosArray(parsed);
  assert.equal(serialized.some((p) => p.startsWith("Devoluciones")), false);
  assert.equal(serialized.includes("Clientes"), true);
  assert.equal(serialized.includes("Clientes:Ver"), true);
  assert.equal(serialized.includes("Clientes:Crear"), true);
  assert.equal(serialized.includes("Clientes:Editar"), false);

  const userAfterToggle = { idRol: 3, rol: "Vendedor", permisos: serialized };
  assert.equal(hasPrivilege(userAfterToggle, "Devoluciones", "ver"), false);
  assert.equal(hasPrivilege(userAfterToggle, "Clientes", "crear"), true);
  assert.equal(hasPrivilege(userAfterToggle, "Clientes", "editar"), false);
});

test("9. Plantilla Vendedor tiene los módulos esperados y activar/desactivar Devoluciones cambia el acceso", () => {
  const tpl = getPlantillaRol("vendedor");
  const arr = buildPermisosArray(tpl);
  const u = { idRol: 3, rol: "Vendedor", permisos: arr };

  assert.equal(canAccessPosModule(u), true);
  assert.equal(hasPrivilege(u, "Clientes", "ver"), true);
  assert.equal(hasPrivilege(u, "Clientes", "crear"), true);
  assert.equal(hasPrivilege(u, "Clientes", "editar"), false);
  assert.equal(hasPrivilege(u, "Gestión de Ventas", "crear"), true);
  assert.equal(hasPrivilege(u, "Gestión de Ventas", "editar"), true);
  assert.equal(hasPrivilege(u, "Categoría Productos", "ver"), true);
  assert.equal(hasPrivilege(u, "Categoría Productos", "crear"), false);
  assert.equal(hasPrivilege(u, "Productos", "ver"), true);
  assert.equal(hasPrivilege(u, "Productos", "eliminar"), false);
  assert.equal(hasPrivilege(u, "Devoluciones", "ver"), false);
  assert.equal(hasPrivilege(u, "Roles", "ver"), false);

  // Activar Devoluciones en la matriz -> debe aparecer
  tpl["Devoluciones"] = { activo: true, privilegios: { ver: true, crear: true, editar: false, eliminar: false } };
  const uConDev = { idRol: 3, rol: "Vendedor", permisos: buildPermisosArray(tpl) };
  assert.equal(hasPrivilege(uConDev, "Devoluciones", "ver"), true);
  assert.equal(hasPrivilege(uConDev, "Devoluciones", "crear"), true);
  assert.equal(hasPrivilege(uConDev, "Devoluciones", "editar"), false);

  // Quitar Crear en Gestión de Ventas -> debe desaparecer Punto de Venta (POS)
  tpl["Gestión de Ventas"].privilegios.crear = false;
  const uSinPos = { idRol: 3, rol: "Vendedor", permisos: buildPermisosArray(tpl) };
  assert.equal(hasPrivilege(uSinPos, "Gestión de Ventas", "ver"), true);
  assert.equal(canAccessPosModule(uSinPos), false);
});

if (!process.exitCode) {
  console.log(`\n✅ ${passed}/${passed} pruebas de privilegiosUtils pasaron correctamente.`);
}

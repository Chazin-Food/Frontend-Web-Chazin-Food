import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_ASSIGNABLE_ROLES,
  getUserRoles,
  getUserRoleIds,
  getUserRoleNames,
  userHasRole,
  userHasClienteRole,
  userHasStaffRole,
  isPureClienteUser,
  isDualStaffAndCliente,
  isAdminUser,
  toggleAssignableRoleSelection,
  choosePrimaryAssignableRoleId
} from "../shared/utils/userRoleUtils.js";

const ROLES_CATALOG = [
  { id: 2, nombre: "Cocinero" },
  { id: 3, nombre: "Vendedor" },
  { id: 4, nombre: "Cliente" }
];

test("toggleAssignableRoleSelection: permite hasta 2 roles, bloquea 3ro, bloquea 0 roles y prohíbe Admin", () => {
  assert.equal(MAX_ASSIGNABLE_ROLES, 2);

  // Agregar Cliente (4) a Cocinero (2) -> permitido (2 roles)
  const addClient = toggleAssignableRoleSelection([2], 4);
  assert.equal(addClient.changed, true);
  assert.deepEqual(addClient.ids, [2, 4]);

  // Intentar agregar Vendedor (3) como 3er rol -> bloqueado
  const addThird = toggleAssignableRoleSelection([2, 4], 3);
  assert.equal(addThird.changed, false);
  assert.equal(addThird.reason, "MAX_REACHED");
  assert.deepEqual(addThird.ids, [2, 4]);

  // Quitar uno cuando hay 2 -> permitido
  const removeOne = toggleAssignableRoleSelection([2, 4], 4);
  assert.equal(removeOne.changed, true);
  assert.deepEqual(removeOne.ids, [2]);

  // Intentar quitar el único rol restante -> bloqueado
  const removeLast = toggleAssignableRoleSelection([2], 2);
  assert.equal(removeLast.changed, false);
  assert.equal(removeLast.reason, "MIN_ONE_REQUIRED");
  assert.deepEqual(removeLast.ids, [2]);

  // Intentar asignar Administrador (1) -> prohibido
  const tryAdmin = toggleAssignableRoleSelection([2], 1);
  assert.equal(tryAdmin.changed, false);
  assert.equal(tryAdmin.reason, "ADMIN_FORBIDDEN");
  assert.deepEqual(tryAdmin.ids, [2]);
});

test("choosePrimaryAssignableRoleId: mantiene el rol operativo como principal al combinar con Cliente", () => {
  assert.equal(choosePrimaryAssignableRoleId([4, 2], ROLES_CATALOG), 2);
  assert.equal(choosePrimaryAssignableRoleId([4, 3], ROLES_CATALOG), 3);
  assert.equal(choosePrimaryAssignableRoleId([4], ROLES_CATALOG), 4);
});

test("helpers de roles detectan correctamente empleados duales (Cocinero + Cliente, Vendedor + Cliente) y cliente puro", () => {
  const cocineroCliente = {
    idRol: 2,
    rol: "Cocinero",
    idRoles: [2, 4],
    roles: [
      { idRol: 2, nombre: "Cocinero", estado: 1 },
      { idRol: 4, nombre: "Cliente", estado: 1 }
    ]
  };
  assert.deepEqual(getUserRoleIds(cocineroCliente), [2, 4]);
  assert.deepEqual(getUserRoleNames(cocineroCliente), ["Cocinero", "Cliente"]);
  assert.equal(userHasRole(cocineroCliente, "cocinero"), true);
  assert.equal(userHasRole(cocineroCliente, "cliente"), true);
  assert.equal(userHasClienteRole(cocineroCliente), true);
  assert.equal(userHasStaffRole(cocineroCliente), true);
  assert.equal(isPureClienteUser(cocineroCliente), false);
  assert.equal(isDualStaffAndCliente(cocineroCliente), true);
  assert.equal(isAdminUser(cocineroCliente), false);

  const clientePuro = { idRol: 4, rol: "Cliente" };
  assert.equal(getUserRoles(clientePuro).length, 1);
  assert.equal(isPureClienteUser(clientePuro), true);
  assert.equal(userHasStaffRole(clientePuro), false);
  assert.equal(isDualStaffAndCliente(clientePuro), false);

  const vendedorSolo = { idRol: 3, rol: "Vendedor" };
  assert.equal(userHasStaffRole(vendedorSolo), true);
  assert.equal(userHasClienteRole(vendedorSolo), false);
  assert.equal(isPureClienteUser(vendedorSolo), false);

  const admin = { idRol: 1, rol: "Administrador" };
  assert.equal(isAdminUser(admin), true);
});

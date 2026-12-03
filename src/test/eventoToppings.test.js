import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENT_UI_THEME,
  parseEventoInsumos,
  formatEventoToppingsText,
  isToppingEvento,
  formatTipoEvento,
  normalizeTipoEventoKey,
  parseEventoProductosAsociados,
  resolveSameEventTypeProducts
} from '../shared/utils/eventoUtils.js';

test('parseEventoInsumos handles JSON string, array, and legacy id/unidad keys', () => {
  const fromJson = parseEventoInsumos({
    insumosAsociados: JSON.stringify([
      { id: 3, nombre: 'Tocineta Ahumada', cantidad: 30, unidad: 'g' }
    ])
  });
  assert.deepEqual(fromJson, [
    {
      id: 3,
      idInsumo: 3,
      nombre: 'Tocineta Ahumada',
      cantidad: 30,
      unidad: 'g',
      unidadMedida: 'g'
    }
  ]);

  const fromArray = parseEventoInsumos({
    insumosAsociados: [
      { idInsumo: 8, nombre: 'Queso Cheddar', cantidad: 2, unidadMedida: 'und' }
    ]
  });
  assert.equal(fromArray.length, 1);
  assert.equal(fromArray[0].id, 8);
  assert.equal(fromArray[0].unidad, 'und');
});

test('parseEventoInsumos returns empty array for invalid JSON or empty values', () => {
  assert.deepEqual(parseEventoInsumos({ insumosAsociados: '{malformed' }), []);
  assert.deepEqual(parseEventoInsumos(null), []);
});

test('formatEventoToppingsText and isToppingEvento format and detect courtesy toppings', () => {
  const evt = {
    tipoEvento: 'Añadir Insumos',
    insumosAsociados: [
      { id: 3, nombre: 'Tocineta', cantidad: 30, unidad: 'g' },
      { idInsumo: 9, nombre: 'Queso Mozzarella', cantidad: 1, unidadMedida: 'und' }
    ]
  };
  assert.equal(
    formatEventoToppingsText(evt),
    'Tocineta (30 g) + Queso Mozzarella (1 und)'
  );
  assert.equal(isToppingEvento(evt), true);
  assert.equal(isToppingEvento({ tipoEvento: 'Descuento', insumosAsociados: [] }), false);
  assert.equal(formatTipoEvento('Añadir Insumos'), 'Topping Extra');
});

test('EVENT_UI_THEME keeps unified brand pastel red tokens with no orange/amber classes', () => {
  const allTokens = Object.values(EVENT_UI_THEME).join(' ');
  assert.match(allTokens, /#d2414c/);
  assert.match(allTokens, /#bf3742/);
  assert.doesNotMatch(allTokens, /\b(orange|amber|yellow)-/);
});

test('normalizeTipoEventoKey y parseEventoProductosAsociados normalizan variantes y JSON', () => {
  assert.equal(normalizeTipoEventoKey('Descuento'), 'descuento');
  assert.equal(normalizeTipoEventoKey('descuento_general'), 'descuento');
  assert.equal(normalizeTipoEventoKey('Añadir Insumos'), 'topping_extra');
  assert.equal(normalizeTipoEventoKey('PROMOCION_2X1'), 'promocion_2x1');

  const parsed = parseEventoProductosAsociados({
    productosAsociados: JSON.stringify([
      { idProducto: 1, nombre: 'Hamburguesa Clásica Chazin', descuento: 15 },
      { idProducto: 4, nombre: 'Perro Caliente Especial Americano', descuento: 15 }
    ])
  });
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1].idProducto, 4);
});

test('resolveSameEventTypeProducts agrupa mismo evento primero y luego mismo tipoEvento sin incluir el actual ni inactivos', () => {
  const evtMulti = {
    idEvento: 3,
    nombreEvento: 'Super Fin de Semana Chazin (15% OFF)',
    tipoEvento: 'Descuento',
    descuento: 15,
    estado: 1,
    productosAsociados: [
      { idProducto: 1, nombre: 'Hamburguesa Clásica Chazin', descuento: 15 },
      { idProducto: 4, nombre: 'Perro Caliente Especial Americano', descuento: 15 },
      { idProducto: 6, nombre: 'Salchipapa Salvaje Gourmet', descuento: 15 }
    ]
  };
  const evtOtroDescuento = {
    idEvento: 7,
    idProducto: 2,
    nombreEvento: '20% OFF en Doble Carne & Tocineta',
    tipoEvento: 'Descuento',
    descuento: 20,
    estado: 1
  };
  const evtOtroTipo = {
    idEvento: 8,
    idProducto: 5,
    nombreEvento: 'Festival de Toppings',
    tipoEvento: 'Añadir Insumos',
    estado: 1
  };

  const catalog = [
    { idProducto: 1, nombre: 'Hamburguesa Clásica Chazin', precio: 18000, stock: 10, estado: 'Activo', eventos: [evtMulti] },
    { idProducto: 2, nombre: 'Hamburguesa Doble Carne & Tocineta', precio: 25000, stock: 8, estado: 'Activo', eventos: [evtOtroDescuento] },
    { idProducto: 4, nombre: 'Perro Caliente Especial Americano', precio: 14000, stock: 12, estado: 'Activo', eventos: [evtMulti] },
    { idProducto: 5, nombre: 'Perro Suizo', precio: 17000, stock: 5, estado: 'Activo', eventos: [evtOtroTipo] },
    { idProducto: 6, nombre: 'Salchipapa Salvaje Gourmet', precio: 23000, stock: 0, agotado: true, estado: 'Activo', eventos: [evtMulti] },
    { idProducto: 99, nombre: 'Producto Inactivo', precio: 10000, stock: 5, estado: 'Inactivo', eventos: [evtMulti] }
  ];

  const related = resolveSameEventTypeProducts({
    currentProduct: catalog[0],
    currentEvent: { ...evtMulti, nombre: evtMulti.nombreEvento, tipo: evtMulti.tipoEvento },
    productosList: catalog
  });

  assert.deepEqual(
    related.map((r) => [r.idProducto, r.sameEvent, r.discountPercent, r.agotado]),
    [
      [4, true, 15, false],
      [6, true, 15, true],
      [2, false, 20, false]
    ]
  );
  assert.equal(related.some((r) => r.idProducto === 1), false);
  assert.equal(related.some((r) => r.idProducto === 5), false);
  assert.equal(related.some((r) => r.idProducto === 99), false);
});

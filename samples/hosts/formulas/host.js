/*
 * BasicScript as a language of formulas inside an application. This one keeps a price list in
 * which each price is a formula a person wrote, in BASIC. Every formula is compiled once, when
 * the list is loaded, and then called for each order. A formula that is wrong is reported with
 * its product and does not stop the others. Run it with: node host.js
 */
'use strict';

// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

/* The price list, as a person typed it into the application. */
const PRODUCTS = [
  { name: 'Nails (box)', formula: 'cost * 1.4' },
  { name: 'Paint (tin)', formula: 'IIf(quantity >= 10, cost * 1.2, cost * 1.5)' },
  { name: 'Timber (m)', formula: 'Round(cost * Markup("wood") + Delivery(weight), 2)' },
  { name: 'Glue', formula: 'cost * * 2' },
  { name: 'Sand (bag)', formula: 'cost / (quantity - 5)' }
];

const ORDERS = [
  { product: 'Nails (box)', cost: 2, weight: 0.5, quantity: 3 },
  { product: 'Paint (tin)', cost: 10, weight: 5, quantity: 2 },
  { product: 'Paint (tin)', cost: 10, weight: 5, quantity: 12 },
  { product: 'Timber (m)', cost: 3.1, weight: 40, quantity: 6 },
  { product: 'Glue', cost: 4, weight: 0.2, quantity: 1 },
  { product: 'Sand (bag)', cost: 6, weight: 25, quantity: 5 }
];

/* What every formula may use beside its own numbers: functions written in BASIC, in a file of their own. */
const SHARED = [
  'Option Explicit',
  'Function Markup(ByVal material As String) As Double',
  '    Markup = IIf(material = "wood", 1.25, 1.5)',
  'End Function',
  'Function Delivery(ByVal weight As Double) As Double',
  '    If weight > 20 Then Delivery = 4.5',
  'End Function'
].join('\n');

/* A formula becomes a function with the numbers of an order as its parameters. */
function asFunction(index, formula) {
  return [
    'Option Explicit',
    'Function Price' + index + '(ByVal cost As Double, ByVal weight As Double, ByVal quantity As Double) As Double',
    '    Price' + index + ' = ' + formula,
    'End Function'
  ].join('\n');
}

async function main() {
  // One Runtime for all formulas. A formula is short, so a call gets few statements and little time.
  const runtime = new BasicScript.Runtime({ maxSteps: 1000, maxMs: 100 });
  runtime.load(BasicScript.compile(SHARED, { name: 'Shared.bas' }));

  // Compiled once. A formula that is not BASIC is told to its author and left out.
  const priced = new Map();
  PRODUCTS.forEach(function (product, index) {
    try {
      runtime.load(BasicScript.compile(asFunction(index, product.formula), { name: product.name }));
      priced.set(product.name, 'Price' + index);
    } catch (error) {
      if (!(error instanceof BasicScript.CompileError)) throw error;
      console.log('The formula of ' + product.name + ' is not understood: ' + error.errors[0].message);
    }
  });
  await runtime.run();

  // Called often: no text is read again, only the compiled function runs.
  for (const order of ORDERS) {
    const label = order.quantity + ' x ' + order.product;
    if (!priced.has(order.product)) {
      console.log(label + ': no price');
      continue;
    }
    try {
      const each = await runtime.call(priced.get(order.product), [order.cost, order.weight, order.quantity]);
      console.log(label + ': ' + each.toFixed(2) + ' each, ' + (each * order.quantity).toFixed(2) + ' in all');
    } catch (error) {
      if (!(error instanceof BasicScript.RuntimeError)) throw error;
      console.log(label + ': the formula failed (' + error.message + ')');
    }
  }
}

main();

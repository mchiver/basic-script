/*
 * The page's side. It gives the forms of a script a place in itself, hands the script an object
 * of its own, and shows the script's form. What the form books goes into the page's own list.
 */
(function () {
  'use strict';

  const BasicScript = globalThis.BasicScript;
  const booked = document.getElementById('booked');
  const said = document.getElementById('said');

  const PRICES = { 'City bicycle': 12, 'Mountain bicycle': 18, 'Tandem': 25 };

  /* The object the script sees as "Shop": what the page lets a script know and do. */
  const Shop = {
    Kinds: Object.keys(PRICES),
    PriceOf: function (kind) { return PRICES[kind] || 0; },
    Book: function (name, kind, days, price) {
      const line = document.createElement('li');
      line.textContent = name + ': ' + kind + ', ' + days + (days === 1 ? ' day, ' : ' days, ') + Number(price).toFixed(2);
      booked.appendChild(line);
    }
  };

  async function main() {
    // The forms runtime, told where a form goes when it is shown. One place serves here;
    // a page with several forms gives each its own, by looking at the form it is asked about.
    const forms = BasicScript.forms.create({
      place: function (form) { return document.getElementById('place'); }
    });

    // The Runtime is made by the forms runtime, so that Page blocks have their controls.
    // The options are those of any Runtime.
    const runtime = forms.runtime({
      maxSteps: 1000000,
      globals: { Shop: Shop },
      host: { print: function (line) { console.log(line); } }
    });

    // An event procedure that fails has nobody to throw to: the forms runtime tells it here.
    forms.controls.on('error', function (error) { said.textContent = 'The script failed: ' + error.message; });

    runtime.load(BasicScript.compile(document.getElementById('program').textContent, { name: 'Booking.bas' }));
    await runtime.run();

    // The page decides which form is shown, and when: New Booking, then Show.
    const booking = runtime.hostObjectOf(await runtime.create('Booking', []));
    booking.Show();
  }

  main().catch(function (error) {
    const lines = error instanceof BasicScript.CompileError
      ? error.errors.map(function (e) { return 'Line ' + e.line + ': ' + e.message; })
      : [error.message];
    said.textContent = lines.join('\n');
  });
}());

# page-with-forms

A web page of a bicycle hire. The heading and the list of bookings are the page's; the form that is filled in is a script's, drawn in a place the page gives it.

**Shows:** the forms runtime in a browser: the engine's nine script tags, the five of `forms/`, and `forms.css`; `BasicScript.forms.create({ place })`; `forms.runtime(options)` in place of `new Runtime`; an object of the page handed to the script (a list, a function, a method); the page making the form (`runtime.create`) and showing it; errors of event procedures (`forms.controls.on('error', ...)`).

**Run it:** open `index.html` in a browser, straight from the folder. The program is in the page itself, in a `script` element of type `text/plain`.

It has no `expected.txt`: it is looked at, not compared.

**Read more:** "Turning forms on" and "Forms on screen" in `docs/reference/forms.md`.

# inspector

Shows a lamp, an object of the program that knows nothing of forms. Its properties are changed in a list, its methods are called with a button each, and a log says what was done.

**Shows:** `PropertyGrid` with an object of the script as its `Target`, the word `Automatable` on the `Sub`s that are offered, a property that refuses a value (try 150 for Brightness), a read-only property, the events `PropertyChanged` and `MethodCalled`, and `ComboBox`.

**Run it:** open this folder in the Studio and press F5, or from `editor`:

```
npm run runner -- --folder ../samples/forms/inspector
```

**Read more:** "The palette" in `docs/reference/forms.md`, on property grids; `Automatable` in `docs/reference/language.md`.

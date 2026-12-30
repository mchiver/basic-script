# settings

A form with a button that opens a dialog of options in three tabs, in front of it. OK takes the choices if they are in order; Cancel leaves everything as it was.

**Shows:** `Show vbModal`, and asking the dialog's object after it has closed; `Tabs` and `Tab` (`Current`, `Marked`), `Panel`, `Row` and `Column` with widths; `Validate()` of a whole form, with checks stated by properties (`Required`, `Min`, `Max`) and one of the script's own (`Validating`, `Error`); the choices kept in a class apart from both forms.

**Run it:** open this folder in the Studio and press F5, or from `editor`:

```
npm run runner -- --folder ../samples/forms/settings
```

Tick the newsletter, leave the address without an @, and press OK.

Light or dark is not a matter of the script: the forms follow the computer, or what the page around them says.

**Read more:** "Forms on screen" and "The palette" in `docs/reference/forms.md`.

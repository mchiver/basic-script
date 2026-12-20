# WebStarter BASIC: Page and Control blocks (phase 5, language part)

This extends `docs/basic-spec-objects.md`. It adds the one piece of syntax that is specific to building user interfaces, and the few engine hooks the WebStarter kernel needs to put script classes on screen. The kernel side (how pages are registered, drawn and routed) is not the engine's business and is not specified here.

## 1. Designer blocks

```vb
Page Home
    Title = "Notes"
    Panel pnlEditor
        Caption = "Editor"
        TextBox txtNote
            Label = "Note"
            Rows = 2 + 2
        End TextBox
        Button btnSave
            Caption = "Save"
        End Button
    End Panel

    Private saves As Long

    Sub btnSave_Click()
        saves = saves + 1
        Storage.Disk1.Write "note.txt", txtNote.Text
        Title = "Saved " & saves & " times"
    End Sub

    Sub Page_Load()
        txtNote.SetFocus
    End Sub
End Page
```

- `Page Name ... End Page` and `Control Name ... End Control` at module level each declare a **class** called `Name`. They are classes in every respect of the objects specification (fields, procedures, properties, events, `Implements`, visibility, `Me`, being inherited from), with three additions: a default base class, property lines, and child blocks.
- `Page` and `Control` are keywords only in this position: a line consisting of `[Public | Private] Page <identifier>` or `... Control <identifier>` at module level, and the matching `End Page` / `End Control`. Everywhere else they are ordinary names (the host has a global called `Page`).
- **Base class.** `Inherits X` may be the first statement, as in a class; `X` is a script class or a host class. Without it the base is the host class the runtime names for that kind of block (runtime option `designers`, section 3). A `Page` or `Control` block in a runtime that names no base for it, and has no `Inherits`, is a compile error at link time.
- **Property lines**: `Name = expression` directly in the block body, outside any procedure. Each assigns to a member of the new object when it is created, exactly as `Me.Name = expression` would inside a method (so it reaches the host base object, or a property or field of the class). `Set Name = expression` is allowed for object values. The expression is evaluated at creation time and may use anything visible in the class.
- **Child blocks**: `<Type> <name>` on a line of its own, closed by `End <Type>`, directly in the block body or inside another child block. The body of a child block holds only property lines (assigning to members of the child) and further child blocks. A child block declares `name` as a member of the class for link-time purposes: code in the class may use the bare name `txtNote`, also under `Option Explicit`.
  - `<Type>` is any identifier that is not a keyword; it is passed to the host, which decides what it means. `<name>` must be unique within the class (compile error), ignoring case, and must not be the name of a member the class declares itself.
  - A child block with nothing in it still needs its `End` line.
- Property lines and child blocks are applied **in the order written**, top to bottom, depth first.
- In the block body, anything that is not a declaration a class may contain, a property line, or a child block is a compile error. A line `A B` where the `End A` is missing is reported as an unclosed block at the line of `A B`.
- Child blocks and property lines are allowed only in `Page` and `Control` blocks, not in `Class`.

### Creation order

When an instance of a designer class is created (by `New`, `runtime.create` or `runtime.adopt`):

1. Field defaults for the whole class chain.
2. The host base object is obtained (`create` of the host class, or the object given to `adopt`), and linked to the instance.
3. The designer content, base class first when a base class is itself a designer class: for each item in order, a property line assigns; a child block calls the host class's `addChild(parentHostObject, typeName, name)` (which may return a promise) and then applies the child's own property lines and child blocks to the object it returned, using the ordinary host member rules.
4. `Class_Initialize` (base first), then `Sub New`.
5. Event handlers are bound (objects specification, section 9.4): `<selfName>_Event` for the host base object and `member_Event` for its members.

An error in any step is the error of the creating statement.

## 2. What a host class must provide for designer blocks

```js
hostClasses: {
  FormPage: {
    create:   function (className, args) { ... },              // the host base object
    addChild: function (parent, typeName, name) { ... },       // create a child inside parent and return it; may return a promise
    members:  ['Title', 'Show', 'Close', 'Controls', ...],     // optional: names on the host object that code may use bare
    events:   ['Load', 'Unload'],                              // optional
    selfName: 'Page'
  }
}
```

- `members`: when given, bare names inside the class resolve, at link time, against: locals and parameters; the class's own members and those of its script bases; names declared by child blocks; these host member names; then the module and the rest of the normal order. When not given, a bare name that is none of the others is a compile error under `Option Explicit` and a late-bound host member lookup otherwise. `Me.anything` is always late bound.
- A host class without `addChild` cannot take child blocks (compile error at link time if one is used).
- Instead of listing every host class up front, the runtime accepts `resolveHostClass(name)`, returning such a definition or undefined.

## 3. Runtime additions

| Call or option | Purpose |
|---|---|
| option `designers: { Page: 'FormPage', Control: 'Composite' }` | default host base class for each kind of block |
| option `resolveHostClass(name)` | fallback lookup of host classes by name |
| `runtime.designerClasses()` | `[{ kind: 'Page' | 'Control', name, base }]` for the linked modules, in source order; `base` is the name after `Inherits` or the default |
| `runtime.adopt(className, hostObject [, args])` | like `runtime.create`, but the instance takes `hostObject` as its host base object instead of asking the host class to create one. Resolves to the instance. Used when the host creates the object first (a control type backed by a script class). |
| `runtime.fieldNames(instance)` | names of the instance's public fields (whole chain) |
| `runtime.peek(instance, fieldName)`, `runtime.poke(instance, fieldName, value)` | **synchronous** read and write of a public field, with the usual conversions and the field's declared-type rule on write. No script code runs. Unknown or non-public field: throws a RuntimeError 438. For binding screens to script state. |
| `runtime.peekVariable(name)`, `runtime.pokeVariable(name, value)` | the same for public module-level variables |
| option `host.activity()` | called (with no arguments) each time a thread finishes, fails, or suspends on a promise: "script state may have changed". Must be cheap; the host typically schedules a redraw. |
| `runtime.link()` | already public; resolves (or throws `CompileError`) without running anything, so the host can inspect `designerClasses()` before `run()` |

## 4. Tests

Unit tests with fake host classes for every rule above: parsing (including the error cases and that `Page` / `Control` stay usable as ordinary names), creation order, property lines reaching host members and script members, nested children, `addChild` returning promises, bare child names under `Option Explicit`, `members` lists, `adopt`, `peek` / `poke`, `activity`, inheritance between designer classes, handlers bound to children and to the host base object, `rebind` after children change. Conformance programs are not required for this part (it needs a host).

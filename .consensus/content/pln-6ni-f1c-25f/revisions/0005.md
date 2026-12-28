# Event procedures in the designer, methods in the property grid

## What this is for

The owner's words, 2026-12-27, from the chat:

- "my vision was to be able to fully exercise an object by settings its values, calling its methods, and observing the change in properties. in retrospect, that seems a bit much for the designer."
- "we need to identify the event procedure next to the event in the designer's property editor."
- "which leaves us with adding methods to the application facing property editor. In this case, we can limit the display of methods which are (1) a sub and (2) carry no parameters."
- "i am considering introducing a new keyword `Automatable` which would connote a sub's inclusion in the application's property editor."

As the agent understands them, two separate things come of it:

1. **In the Studio's designer**, the list of a control's events says beside each event which procedure handles it. Nothing else changes there, and no method is called from the designer.
2. **In the `PropertyGrid` control**, the one a program puts on its own forms, an object's methods can be listed and called, so that a person can set its values, call its methods and watch its properties change. A method is listed only where its author marked it with a new word of the language.

## Part 1: The designer names the event procedure

Today, with one control selected, the designer's list ends with the group **Events**: one line for each event, highlighted when a procedure handles it. A click goes to the procedure, and writes it first when there is none.

After this part:

- Each line has two columns, as a property has: the event on the left, the name of its procedure on the right, such as `btnOk_Click`. Where there is none the right side is empty.
- A click does what it does today.
- The description of the event is still shown when the mouse rests on the line.

Nothing is taken away from the list, and a procedure is not deleted from there.

## Part 2: Methods in the property grid

### What a script author writes

```basic
Class Account
    Public Owner As String
    Public Balance As Currency

    Automatable Sub AddInterest()
        Balance = Balance * 1.02
    End Sub

    Automatable Sub Clear()
        Balance = 0
    End Sub

    Private Automatable Sub Recount()   ' reached by automation and by this class, and by no other code
    End Sub

    Sub Audit()                 ' public, and not offered to a person
    End Sub
End Class
```

- The word is `Automatable`. It says more than who sees the `Sub`: it tells whoever has the object before them, a person, a host or an agent, that this `Sub` is meant to be called from outside, as a step of automation. An agent that can reach every member of an object reads from it which ones are meant for it. The list of properties is the first to use it.
- It is written beside the word that says who sees the `Sub`, before it or after it: `Automatable Sub Clear()`, `Private Automatable Sub Clear()`, `Automatable Protected Sub Clear()`. With no such word the `Sub` is public, as any `Sub` is.
- The two say different things. `Public`, `Private`, `Protected` and `Friend` say which code of the script may call the `Sub`. `Automatable` says that it is meant to be called from outside the script, whatever code may do. A `Private Automatable Sub` is reached by automation, and by the code of its own class, and by nothing else.
- It is allowed on a `Sub` of a class that takes no parameters. Anywhere else it is a mistake, said when the script is compiled: on a `Function`, a `Property`, a variable, a `Sub` with parameters, a `Sub` outside a class, or in an `Interface`.
- A `Sub` that overrides an `Automatable` one is `Automatable` too, without saying the word again.
- To code, the word changes nothing. Nothing else in the language changes.

### What the person in front of the form sees

With `Set prgBox.Target = account`:

- Under the properties there is a heading **Methods**, and under it one line for each marked `Sub`: its name, and a button `...` beside it.
- A click on the button calls the `Sub`. While it runs the button cannot be clicked again.
- When it has finished, the list reads the properties again, so what the `Sub` changed is seen at once.
- If the `Sub` ends in an error, the error is said under its line, as a wrong value is said under a property.
- An object with no marked `Sub` has no heading **Methods**, and its list looks as it does today.

### What the program has

- A new event of `PropertyGrid`: `MethodCalled(name As String)`, raised when a `Sub` called from the list has finished without an error.
- `PropertyGrid` has no new property. Whether a method is listed is said by the class, with the word, and not by the grid.

### The three kinds of target

- **An object of a class of the script**: its marked `Sub`s, private and protected ones too, those of its base classes first.
- **A control**: the methods its type marks. A control type is described as data, and a method there can say the same thing as the word says in a script. It is allowed there on a method with no parameters that gives nothing back. No method of the default palette is marked, so the controls that exist list no methods; a host marks what it wants on its own types.
- **An object a host hands the script as it is**: no methods. JavaScript cannot say which of its functions takes no arguments and gives nothing back.

With no `Target`, where the program gives the list itself in `Properties`, there are no methods.

## How it is built

- **The engine** learns the word: the lexer and the parser take it, the compiler refuses it where it does not belong, and `runtime.members` says of each method whether it is marked. The engine gives the mark no meaning of its own: any host can read it and use it for what it likes.
- **The engine opens one door.** A host cannot reach a private or protected member of a script's object, and that stays so, with one exception: a marked `Sub` is listed by `runtime.members` whatever its access, with the access it has, and a host can call it by name.
- **The forms runtime** (`forms/model.js`, `forms/palette.js`, `forms/view.js`, `forms/forms.css`): a method in a type's description can be marked, the description a registry gives says so, and `PropertyGrid` lists, calls and draws.
- **The Studio's language service** (`editor/lang/`): colouring, completion, the outline, the layout of a file and the marking of mistakes know the word, and say the same mistakes the compiler says.
- **The designer** (`editor/src/designer.js`, `editor/src/workbench.css`): the two columns of Part 1.
- **The documents**: `docs/language.md`, `docs/basic-spec-objects.md`, `docs/forms.md`; the form at the bottom of the gallery, which is written in BasicScript, has a property grid over an object with two methods.
- **Conformance programs** in `tests/conformance/` for the word: where it is taken, where it is refused, and that it is public to code.

It is built in the order of the parts, with one build log at the end.

## What stays as it is

- The designer's list of properties, apart from the names in Part 1. It shows public variables and properties that can be set, as today, and no methods.
- Which properties `PropertyGrid` lists: public ones, as today. The word is for a `Sub` only.
- No dependency.

## Not in this plan

- Calling a `Function`, or a method with parameters, from the list.
- Marking a property with the word.
- A `Sub` of a `Page` or `Control` block in the list.
- Methods of an object a host hands over as it is. That waits until a host can declare them.
- Taking a procedure away from an event in the designer.

## Decided by the agent

- **A wrong use of the word is a compile error, not ignored.** A marked `Function` that never shows up in the list would be a puzzle.
- **The word becomes a reserved word**, as `Public` is. A script that uses it as a name of its own no longer compiles.
- **No switch on the grid.** The word at the declaration already says what is offered, and nothing appears in a program written before it.
- **The event is raised only after a call that ended well**, as `PropertyChanged` is raised only when the target took the value.
- **No method of the default palette is marked.** `SetFocus`, `Refresh` and `ScrollIntoView` do nothing a person would want from a list, and `Reset` is a matter for the program.
- **One plan, two parts, one commit.** Part 1 is small and touches the Studio alone.
- A change to the language: published, this would be 0.1.4. That is asked when the build is accepted.

## How it is checked

- Root `npm test`: the conformance programs; `runtime.members` saying the mark, for a class and for one that inherits; a private marked `Sub` listed and called by a host, and a private `Sub` that is not marked still refused; a type's description saying it and refusing it on a method with parameters; the entries of the list for each kind of target; a call that changes a property, seen in the list; a call that ends in an error, said on its line; the event.
- `npm run test:browser`: the heading and the lines drawn; a click calling the `Sub` and the value changing; the error under the line; a grid that is not enabled; light and dark.
- `editor` `npm test`: the word coloured, completed and laid out; its mistakes marked; the designer's list showing a procedure's name beside an event that has one and nothing beside one that has none, and a click writing the procedure and then showing its name.
- By hand: `forms/gallery.html`, and the designer on the sample program.
- The whole suites once at the end.

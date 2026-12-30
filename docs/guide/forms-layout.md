# Laying out a form

Controls on a form follow each other from top to bottom. To put them side by side, in a box, in a grid of cells or on tabs, they go into a **container**: a control that holds others. A container is written around what it holds.

![The sample forms/converter, running: two inputs side by side in a row](../images/form-converter.png)

## Side by side: Row and Column

A `Row` lays its `Column`s out side by side, and each column holds controls one below the other.

```vb forms
Option Explicit

Page Person
    Title = "Person"

    TextBox txtName
        Label = "Name"
    End TextBox

    Row rowWhere
        Column colTown
            Width = 8
            TextBox txtTown
                Label = "Town"
            End TextBox
        End Column
        Column colCode
            Width = 4
            TextBox txtCode
                Label = "Post code"
            End TextBox
        End Column
    End Row

    Row rowButtons
        Column colOK
            Width = 2
            Button btnOK
                Caption = "OK"
                Style = "primary"
            End Button
        End Column
        Column colCancel
            Width = 2
            Button btnCancel
                Caption = "Cancel"
                Style = "secondary"
            End Button
        End Column
    End Row
End Page
```

A column's `Width` is in twelfths of the row: 8 and 4 share it two to one. Columns without a width share the space evenly. Two narrow columns, as for the buttons, leave the rest of the row empty.

## In a box: Panel

A `Panel` groups controls. With a `Caption` it is a box with a heading.

```vb forms
Option Explicit

Page Order
    Title = "Order"

    Panel pnlDelivery
        Caption = "Delivery"
        TextBox txtStreet
            Label = "Street"
        End TextBox
        CheckBox chkExpress
            Caption = "Express"
        End CheckBox
    End Panel

    Panel pnlPayment
        Caption = "Payment"
        ComboBox cboHow
            Label = "Pay by"
        End ComboBox
    End Panel

    Sub Page_Load()
        cboHow.List = Array("Card", "Invoice", "Cash")
        cboHow.ListIndex = 0
    End Sub

    Sub chkExpress_Change()
        pnlPayment.Enabled = Not chkExpress.Value
    End Sub
End Page
```

A container's `Visible` and `Enabled` count for everything in it: the example switches the whole payment box off with one line.

## In cells: Layout

A `Layout` is a grid of columns and rows, and each control in it says which cell it fills. Columns are lettered and rows numbered, as in a spreadsheet.

```vb forms
Option Explicit

Page Converter
    Title = "Converter"

    Layout layMain
        Columns = "120, *, 80"
        Rows = "auto, auto, *"

        Label lblFrom
            Caption = "Celsius"
            Cell = "A1"
        End Label
        NumberBox nbxFrom
            Cell = "B1"
        End NumberBox
        Button btnConvert
            Caption = "Convert"
            Cell = "C1"
        End Button

        Label lblTo
            Caption = "Fahrenheit"
            Cell = "A2"
        End Label
        Label lblResult
            Caption = ""
            Cell = "B2:C2"
        End Label
    End Layout

    Sub btnConvert_Click()
        lblResult.Caption = Format(nbxFrom.Value * 9 / 5 + 32, "0.0")
    End Sub
End Page
```

- **`Columns` and `Rows`** give the sizes, separated by commas: a number of pixels, `auto` for as much as the content needs, a percentage, or `*` for a share of what is left (`2*` is two shares).
- **`Cell`** is a cell (`"B1"`) or a range of them (`"B2:C2"`). A control that names none takes the next free cell.
- A control can also be given an exact place, with `X`, `Y`, `Width` and `Height`.

## One behind the other: Tabs

`Tabs` holds `Tab`s: sheets one behind the other, with a row of captions to choose from.

```vb forms
Option Explicit

Page Options
    Title = "Options"

    Tabs tabsMain
        Tab tabYou
            Caption = "You"
            TextBox txtName
                Label = "Name"
            End TextBox
        End Tab
        Tab tabLook
            Caption = "Look"
            CheckBox chkDark
                Caption = "Dark"
            End CheckBox
        End Tab
    End Tabs

    Sub tabsMain_TabChanged()
        Title = "Options: " & tabsMain.Current
    End Sub
End Page
```

`Current` is the name of the tab in front, and a script sets it to bring a tab forward. A tab behind the others keeps what was typed in it.

## Two panes with a divider: SplitPane

A `SplitPane` holds two controls with a divider between them that a person can drag.

```vb forms
Option Explicit

Page Explorer
    Title = "Explorer"

    SplitPane splMain
        Direction = "Horizontal"
        Position = "30%"
        Height = 300

        Tree treFiles
        End Tree
        Panel pnlDetail
            Label lblPath
                Caption = "Choose a file."
            End Label
        End Panel
    End SplitPane

    Sub Page_Load()
        treFiles.Items = Array("pages/about.html", "pages/index.html", "readme.txt")
    End Sub

    Sub treFiles_ItemSelected(path As String)
        lblPath.Caption = path
    End Sub
End Page
```

To put several controls into one pane, put a container there, as the `Panel` on the right.

## Names

Every control of a form is a member of the form, whatever holds it: `txtTown` in the first example is `txtTown` in code, not `rowWhere.colTown.txtTown`. So names are unique on a form.

## Where to go from here

- [Inputs and checks](forms-inputs.md): the controls a person puts values into.
- [`forms/converter`](../../samples/forms/converter), [`forms/explorer`](../../samples/forms/explorer) and [`forms/settings`](../../samples/forms/settings) lay their forms out these ways.

# Classes and objects

A class describes a kind of object: what each one holds, and what it can do. This page goes from a first class to inheritance, interfaces and events. The syntax is VB.NET's; assigning and calling are Visual Basic's.

## A class

```vb run
Option Explicit

Class Account
    Public Owner As String              ' a field anyone may read and set
    Private money As Double             ' a field only the class sees

    ' The constructor: runs when New makes an object.
    Public Sub New(ByVal owner As String, Optional ByVal opening As Double = 0)
        Me.Owner = owner
        money = opening
    End Sub

    ' A property: read like a field, with code behind it.
    Public Property Get Balance() As Double
        Balance = money
    End Property

    Public Sub Deposit(ByVal amount As Double)
        money = money + amount
    End Sub

    Public Function Describe() As String
        Describe = Owner & " has " & Format(money, "0.00")
    End Function
End Class

Sub Main()
    Dim first As Account, second As Account
    Set first = New Account("Ann", 10)
    Set second = New Account("Bob")
    first.Deposit 5.5
    Debug.Print first.Describe
    Debug.Print second.Describe

    ' Two variables, one object.
    Set second = first
    second.Deposit 100
    Debug.Print first.Balance
    Debug.Print second Is first
End Sub
```

```text
Ann has 15.50
Bob has 0.00
115.5
True
```

- **`Set`** puts an object into a variable. Without it the line is an error.
- **A variable holds a reference**, not a copy: `second` and `first` are the same account after `Set second = first`. `Is` asks whether two variables hold the same object, and `Nothing` is no object.
- **`Me`** is the object the code runs in.
- **`Public`** members are seen by everyone, **`Private`** by the class alone, **`Protected`** by the class and those that inherit from it.

## Properties

A property looks like a field to those who use it, and runs code. `Property Get` reads it; `Property Let` assigns a value; `Property Set` assigns an object. One with only `Get` cannot be assigned.

```vb run
Option Explicit

Class Thermometer
    Private kelvin As Double

    Public Property Get Celsius() As Double
        Celsius = kelvin - 273.15
    End Property

    Public Property Let Celsius(ByVal degrees As Double)
        If degrees < -273.15 Then Err.Raise 5, , "Nothing is colder than -273.15"
        kelvin = degrees + 273.15
    End Property

    Public Property Get Fahrenheit() As Double
        Fahrenheit = Celsius * 9 / 5 + 32
    End Property
End Class

Sub Main()
    Dim t As New Thermometer
    t.Celsius = 20
    Debug.Print t.Celsius & " C is " & t.Fahrenheit & " F"

    On Error Resume Next
    t.Celsius = -300
    Debug.Print Err.Description
End Sub
```

```text
20 C is 68 F
Nothing is colder than -273.15
```

## Inheritance

A class can stand on another. It has everything the other has, adds to it, and may replace what the other marked `Overridable`.

```vb run
Option Explicit

MustInherit Class Shape
    Public Name As String

    Public MustOverride Function Area() As Double

    Public Overridable Function Describe() As String
        Describe = Name & " of " & Format(Area(), "0.00")
    End Function
End Class

Class Circle
    Inherits Shape
    Private radius As Double

    Public Sub New(ByVal radius As Double)
        Name = "Circle"
        Me.radius = radius
    End Sub

    Public Overrides Function Area() As Double
        Area = 3.14159265 * radius * radius
    End Function
End Class

Class Square
    Inherits Shape
    Private side As Double

    Public Sub New(ByVal side As Double)
        Name = "Square"
        Me.side = side
    End Sub

    Public Overrides Function Area() As Double
        Area = side * side
    End Function

    Public Overrides Function Describe() As String
        Describe = MyBase.Describe() & ", with four corners"
    End Function
End Class

Sub Main()
    Dim shapes As New Collection, shape As Variant
    shapes.Add New Circle(1)
    shapes.Add New Square(2)
    For Each shape In shapes
        Debug.Print shape.Describe
    Next
    Debug.Print TypeName(shapes(1)) & ", a Shape: " & (TypeOf shapes(1) Is Shape)
End Sub
```

```text
Circle of 3.14
Square of 4.00, with four corners
Circle, a Shape: True
```

- **`Inherits`** names the class this one stands on. A class inherits from one class.
- **`Overridable`** lets a class that inherits replace a member; **`Overrides`** replaces it; **`MyBase`** reaches the one that was replaced.
- **`MustInherit`** is a class that only serves to be inherited from, and **`MustOverride`** a member each such class must write.
- A constructor calls the one below it with `MyBase.New`, where that takes arguments.

## Interfaces

An interface is a list of members a class promises to have. A variable of the interface holds any object that keeps the promise.

```vb run
Option Explicit

Interface Printable
    Function Line() As String
End Interface

Class Invoice
    Implements Printable
    Public Function Line() As String
        Line = "Invoice 17"
    End Function
End Class

Class Letter
    Implements Printable
    Public Function Line() As String
        Line = "Dear Ann"
    End Function
End Class

Sub PrintAll(ParamArray things() As Variant)
    Dim thing As Variant, item As Printable
    For Each thing In things
        Set item = thing
        Debug.Print item.Line
    Next
End Sub

Sub Main()
    PrintAll New Invoice, New Letter
End Sub
```

```text
Invoice 17
Dear Ann
```

A class implements an interface by having public members of its names. There is nothing to write on each member.

## Events

An object can tell whoever listens that something happened, without knowing who listens. The class declares an `Event` and raises it; the listener declares a variable `WithEvents` and writes a procedure named after the variable and the event.

```vb run
Option Explicit

Class Stock
    Public Event RunningLow(ByVal item As String, ByVal left As Long)
    Private amounts As New Dictionary

    Public Sub Put(ByVal item As String, ByVal amount As Long)
        amounts(item) = amounts(item) + amount
    End Sub

    Public Sub Take(ByVal item As String, ByVal amount As Long)
        amounts(item) = amounts(item) - amount
        If amounts(item) < 5 Then RaiseEvent RunningLow(item, amounts(item))
    End Sub
End Class

Dim WithEvents shelf As Stock

Sub shelf_RunningLow(ByVal item As String, ByVal left As Long)
    Debug.Print "Order more " & item & ": only " & left & " left"
End Sub

Sub Main()
    Set shelf = New Stock
    shelf.Put "tea", 12
    shelf.Take "tea", 4
    shelf.Take "tea", 5
End Sub
```

```text
Order more tea: only 3 left
```

The procedure runs inside the `RaiseEvent`, before the line after it. Objects the host hands a script raise events the same way, and a script hears them the same way.

## Enums

An `Enum` gives names to numbers that belong together.

```vb run
Option Explicit

Enum Level
    Low = 1
    Middle
    High
End Enum

Sub Main()
    Dim now As Level
    now = Level.Middle
    If now > Level.Low Then Debug.Print "Level " & now & " of " & Level.High
End Sub
```

```text
Level 2 of 3
```

## Where to go from here

- [Classes and objects](../reference/language.md#classes-and-objects) in the reference has every rule, with `Collection` and `Dictionary`.
- [`language/bank`](../../samples/language/bank) and [`language/shapes`](../../samples/language/shapes) are programs built of classes.

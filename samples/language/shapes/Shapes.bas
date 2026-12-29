' Shapes.bas: classes that inherit from one another, and an interface that classes
' of different families share.
Option Explicit

Const Pi = 3.14159265358979

' An interface lists members without code. A class that Implements it must have them.
Interface IDrawable
    Function Outline() As String
End Interface

' MustInherit: no object is made of Shape itself, only of the classes that inherit from it.
MustInherit Class Shape
    Public Name As String

    Public Sub New(ByVal name As String)
        Me.Name = name
    End Sub

    ' MustOverride: every shape has an area, and each kind works it out its own way.
    Public MustOverride Function Area() As Double

    ' Overridable: a kind of shape may replace this, and need not.
    Public Overridable Function Describe() As String
        Describe = Name & ", area " & Format(Area(), "0.00")       ' Area() of the object it really is
    End Function
End Class

Class Circle
    Inherits Shape
    Implements IDrawable
    Private radius As Double

    Public Sub New(ByVal radius As Double)
        MyBase.New "circle"                 ' the base class's New, first
        Me.radius = radius
    End Sub

    Public Overrides Function Area() As Double
        Area = Pi * radius * radius
    End Function

    Public Function Outline() As String
        Outline = "( )"
    End Function
End Class

Class Rectangle
    Inherits Shape
    Implements IDrawable
    Protected width As Double               ' Protected: seen by this class and those that inherit from it
    Protected height As Double

    Public Sub New(ByVal width As Double, ByVal height As Double)
        MyBase.New "rectangle"
        Me.width = width
        Me.height = height
    End Sub

    Public Overrides Function Area() As Double
        Area = width * height
    End Function

    Public Overridable Function Outline() As String
        Outline = "[   ]"
    End Function
End Class

' A square is a rectangle: it inherits the area, and replaces two things.
Class Square
    Inherits Rectangle

    Public Sub New(ByVal side As Double)
        MyBase.New side, side
        Name = "square"
    End Sub

    Public Overrides Function Describe() As String
        Describe = MyBase.Describe() & ", side " & width      ' the base's text, and more
    End Function

    Public Overrides Function Outline() As String
        Outline = "[ ]"
    End Function
End Class

' Not a shape at all, and drawable all the same.
Class Signature
    Implements IDrawable
    Public Function Outline() As String
        Outline = "~~~"
    End Function
End Class

Sub Main()
    Dim shapes As New Collection, drawn As New Collection
    Dim item, s As Shape, d As IDrawable, total As Double

    shapes.Add New Circle(1)
    shapes.Add New Rectangle(2, 3)
    shapes.Add New Square(2)

    ' One variable of the base type holds each kind in turn, and each answers in its own way.
    For Each item In shapes
        Set s = item
        Debug.Print s.Describe()
        total = total + s.Area()
    Next
    Debug.Print "Together: " & Format(total, "0.00")

    ' TypeOf asks what an object is. A square is a Square, a Rectangle and a Shape.
    Set s = shapes(3)
    Debug.Print TypeName(s) & ": a Rectangle " & (TypeOf s Is Rectangle) & ", a Circle " & (TypeOf s Is Circle)

    ' Through the interface, shapes and a signature are drawn by the same loop.
    For Each item In shapes
        drawn.Add item
    Next
    drawn.Add New Signature
    For Each item In drawn
        Set d = item
        Debug.Print TypeName(d) & " " & d.Outline()
    Next
End Sub

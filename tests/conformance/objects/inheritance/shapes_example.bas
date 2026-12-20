' The example of the specification, section 2.
MustInherit Class Shape
    Public Name As String
    Public Sub New(ByVal name As String)
        Me.Name = name
    End Sub
    Public MustOverride Function Area() As Double
    Public Overridable Function Describe() As String
        Describe = Name & " with area " & Area()
    End Function
End Class

Class Circle
    Inherits Shape
    Private r As Double
    Public Sub New(ByVal radius As Double)
        MyBase.New "circle"
        r = radius
    End Sub
    Public Overrides Function Area() As Double
        Area = Round(3.14159265358979 * r * r, 2)
    End Function
    Public Overrides Function Describe() As String
        Describe = MyBase.Describe() & "!"
    End Function
End Class

Class Rectangle
    Inherits Shape
    Private w As Double, h As Double
    Public Sub New(ByVal width As Double, ByVal height As Double)
        MyBase.New "rectangle"
        w = width : h = height
    End Sub
    Public Overrides Function Area() As Double
        Area = w * h
    End Function
End Class

Dim shapes(1) As Shape, s
Set shapes(0) = New Circle(1)
Set shapes(1) = New Rectangle(2, 3.5)
For Each s In shapes
    Debug.Print s.Describe()
Next

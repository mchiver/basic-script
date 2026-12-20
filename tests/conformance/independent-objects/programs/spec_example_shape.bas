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
        Area = 3.14159265358979 * r * r
    End Function
    Public Overrides Function Describe() As String
        Describe = MyBase.Describe() & "!"
    End Function
End Class

Dim shape As Shape
Set shape = New Circle(1)
Debug.Print shape.Describe()
Debug.Print shape.Name & " " & TypeName(shape)

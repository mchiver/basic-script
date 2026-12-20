MustInherit Class Shape
    Public Title As String
    Public Sub New(ByVal title As String)
        Me.Title = title
    End Sub
    Public MustOverride Function Area() As Double
    Public Overridable Function Describe() As String
        Describe = Title & " with area " & Area()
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
Class Rect
    Inherits Shape
    Private w As Double, h As Double
    Public Sub New(ByVal width1 As Double, ByVal height1 As Double)
        MyBase.New("rect")
        w = width1
        h = height1
    End Sub
    Public Overrides Function Area() As Double
        Area = w * h
    End Function
End Class
Dim s As Shape
Set s = New Circle(1)
Debug.Print s.Describe()
Set s = New Rect(2, 3.5)
Debug.Print s.Describe()
Debug.Print s.Area()
Debug.Print TypeName(s)

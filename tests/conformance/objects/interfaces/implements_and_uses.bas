Interface IShape
    Function Area() As Double
    Property Get Name() As String
End Interface
Interface IResizable
    Inherits IShape
    Sub Scale(ByVal factor As Double)
End Interface

Class Square
    Implements IResizable
    Private side As Double
    Public Sub New(ByVal s As Double)
        side = s
    End Sub
    Public Function Area() As Double
        Area = side * side
    End Function
    Public Property Get Name() As String
        Name = "square"
    End Property
    Public Sub Scale(ByVal factor As Double)
        side = side * factor
    End Sub
End Class
Class Dot
    Implements IShape
    Public Function Area() As Double
    End Function
    Public Property Get Name() As String
        Name = "dot"
    End Property
End Class

Function Describe(ByVal s As IShape) As String
    Describe = s.Name & ":" & s.Area()
    If TypeOf s Is IResizable Then Describe = Describe & " (resizable)"
End Function

Dim r As IResizable, items As New Collection, s
Set r = New Square(2)
r.Scale 1.5
items.Add r : items.Add New Dot
For Each s In items
    Debug.Print Describe(s)
Next
Debug.Print TypeOf r Is IShape; TypeOf New Dot Is IResizable; TypeName(r)

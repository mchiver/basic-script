Interface IShape
    Function Area() As Double
    Sub Draw(ByVal target)
    Property Get Name() As String
    Property Let Name(ByVal value As String)
End Interface

Class Square
    Implements IShape
    Private mName As String
    Private side As Double
    Public Sub New(ByVal side As Double)
        Me.side = side
        mName = "square"
    End Sub
    Public Function Area() As Double
        Area = side * side
    End Function
    Public Sub Draw(ByVal target)
        Debug.Print "drawing " & Name & " on " & target
    End Sub
    Public Property Get Name() As String
        Name = mName
    End Property
    Public Property Let Name(ByVal value As String)
        mName = value
    End Property
End Class

Dim s As IShape
Set s = New Square(1.5)
s.Draw "paper"
s.Name = "tile"
s.Draw "floor"
Debug.Print s.Name & " " & s.Area() & " " & (TypeOf s Is IShape)

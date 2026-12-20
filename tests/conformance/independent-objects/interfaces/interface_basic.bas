Interface IShape
    Function Area() As Double
    Sub Draw(ByVal target)
    Property Get Title() As String
    Property Let Title(ByVal value As String)
End Interface
Class Square
    Implements IShape
    Private side As Double
    Private mTitle As String
    Public Sub New(ByVal s As Double)
        side = s
        mTitle = "square"
    End Sub
    Public Function Area() As Double
        Area = side * side
    End Function
    Public Sub Draw(ByVal target)
        Debug.Print "drawing " & mTitle & " on " & target
    End Sub
    Public Property Get Title() As String
        Title = mTitle
    End Property
    Public Property Let Title(ByVal value As String)
        mTitle = value
    End Property
End Class
Dim s As IShape
Set s = New Square(3)
Debug.Print s.Area()
s.Draw "paper"
s.Title = "box"
Debug.Print s.Title
s.Draw "screen"
Debug.Print TypeName(s)

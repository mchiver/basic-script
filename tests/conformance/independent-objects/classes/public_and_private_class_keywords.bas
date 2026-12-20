Public Class Shown
    Public N As Long
End Class
Private Class Hidden
    Public N As Long
End Class
Public MustInherit Class Base1
    Public Function Kind() As String
        Kind = TypeName(Me)
    End Function
End Class
Private Class Leaf
    Inherits Base1
End Class
Dim a As New Shown, b As New Hidden, c As Base1
a.N = 1
b.N = 2
Set c = New Leaf
Debug.Print a.N + b.N & " " & c.Kind()

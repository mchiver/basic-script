Class Money
    Private cents As Long
    Public Sub New(ByVal c As Long)
        cents = c
    End Sub
    Public Function Plus(ByVal other As Money) As Money
        Set Plus = New Money(cents + other.cents)
    End Function
    Public Function Equals1(ByVal other As Money) As Boolean
        Equals1 = (cents = other.cents)
    End Function
    Public Function Show1() As String
        Show1 = cents & "c"
    End Function
End Class
Dim a As Money, b As Money
Set a = New Money(150)
Set b = New Money(275)
Debug.Print a.Plus(b).Show1()
Debug.Print a.Equals1(b)
Debug.Print a.Equals1(New Money(150))

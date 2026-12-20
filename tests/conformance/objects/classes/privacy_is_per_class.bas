Class Money
    Private cents As Long
    Public Sub New(ByVal amount As Double)
        cents = amount * 100
    End Sub
    Public Function Plus(ByVal other As Money) As Money
        Set Plus = New Money(0)
        Plus.cents = cents + other.cents
    End Function
    Public Function Text() As String
        Text = Format(cents / 100, "0.00")
    End Function
End Class

Dim a As New Money(1.25), b As New Money(2.5)
Debug.Print a.Plus(b).Text(); " "; a.Plus(a).Plus(b).Text()

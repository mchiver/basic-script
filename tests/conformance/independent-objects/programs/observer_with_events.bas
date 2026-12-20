Class Stock
    Public Symbol As String
    Private mPrice As Currency
    Public Event PriceChanged(ByVal oldPrice As Currency, ByVal newPrice As Currency, ByRef veto As Boolean)
    Public Sub New(ByVal symbol As String, ByVal price As Currency)
        Me.Symbol = symbol
        mPrice = price
    End Sub
    Public Property Get Price() As Currency
        Price = mPrice
    End Property
    Public Property Let Price(ByVal value As Currency)
        Dim veto As Boolean
        If value = mPrice Then Exit Property
        RaiseEvent PriceChanged(mPrice, value, veto)
        If veto Then
            Debug.Print Symbol & ": change to " & value & " vetoed"
        Else
            mPrice = value
        End If
    End Property
End Class

Class Logger
    Private WithEvents watched As Stock
    Public Changes As Long
    Public Sub Watch(ByVal s As Stock)
        Set watched = s
    End Sub
    Private Sub watched_PriceChanged(ByVal oldPrice As Currency, ByVal newPrice As Currency, ByRef veto As Boolean)
        Changes = Changes + 1
        Debug.Print "log: " & watched.Symbol & " " & oldPrice & " -> " & newPrice
    End Sub
End Class

Class Guard
    Private WithEvents watched As Stock
    Public MaxJump As Currency
    Public Sub Watch(ByVal s As Stock)
        Set watched = s
    End Sub
    Private Sub watched_PriceChanged(ByVal oldPrice As Currency, ByVal newPrice As Currency, ByRef veto As Boolean)
        If Abs(newPrice - oldPrice) > MaxJump Then veto = True
    End Sub
End Class

Dim acme As New Stock("ACME", 10)
Dim log1 As New Logger, guard1 As New Guard
guard1.MaxJump = 5
log1.Watch acme
guard1.Watch acme
acme.Price = 12.5
acme.Price = 12.5
acme.Price = 30
acme.Price = 9.25
Debug.Print acme.Price & " after " & log1.Changes & " notifications"
guard1.Watch Nothing
acme.Price = 100
Debug.Print acme.Price

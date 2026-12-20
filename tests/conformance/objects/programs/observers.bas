' A subject with several observers of different classes, attached and detached while it runs.
Class Stock
    Public Symbol As String
    Private mPrice As Double
    Public Event PriceChanged(ByVal stock As Stock, ByVal oldPrice As Double, ByRef halt As Boolean)
    Public Sub New(ByVal symbol As String, ByVal price As Double)
        Me.Symbol = symbol
        mPrice = price
    End Sub
    Public Property Get Price() As Double
        Price = mPrice
    End Property
    Public Property Let Price(ByVal value As Double)
        Dim old As Double, halt As Boolean
        old = mPrice
        mPrice = value
        RaiseEvent PriceChanged(Me, old, halt)
        If halt Then
            mPrice = old
            Debug.Print "  (trading halted, price stays " & old & ")"
        End If
    End Property
End Class

Class Ticker
    Public WithEvents Feed As Stock
    Private Sub Feed_PriceChanged(ByVal stock As Stock, ByVal oldPrice As Double, ByRef halt As Boolean)
        Debug.Print "  ticker: " & stock.Symbol & " " & oldPrice & " -> " & stock.Price
    End Sub
End Class

Class Guard
    Public WithEvents Feed As Stock
    Public MaxMove As Double
    Private Sub Feed_PriceChanged(ByVal stock As Stock, ByVal oldPrice As Double, ByRef halt As Boolean)
        If Abs(stock.Price - oldPrice) > MaxMove Then halt = True
    End Sub
End Class

Dim acme As New Stock("ACME", 10), ticker As New Ticker, guard As New Guard
guard.MaxMove = 5
Debug.Print "nobody listens"
acme.Price = 11
Set ticker.Feed = acme
Set guard.Feed = acme
Debug.Print "ticker and guard listen"
acme.Price = 12.5
acme.Price = 30
Set guard.Feed = Nothing
Debug.Print "guard left"
acme.Price = 30
Debug.Print "final price " & acme.Price

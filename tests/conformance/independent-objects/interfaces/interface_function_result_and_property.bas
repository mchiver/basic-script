Interface IValue
    Property Get Amount() As Long
    Property Let Amount(ByVal v As Long)
End Interface
Class Cell
    Implements IValue
    Private n As Long
    Public Property Get Amount() As Long
        Amount = n
    End Property
    Public Property Let Amount(ByVal v As Long)
        n = v
    End Property
End Class
Function MakeValue(ByVal start As Long) As IValue
    Dim c As New Cell
    c.Amount = start
    Set MakeValue = c
End Function
Dim v As IValue
Set v = MakeValue(5)
v.Amount = v.Amount + 1
Debug.Print v.Amount
Debug.Print MakeValue(40).Amount

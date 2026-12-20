Class SafeDivider
    Public Divisor As Long
    Public Property Get Quotient(ByVal n As Long) As Long
        On Error GoTo H
        Quotient = n \ Divisor
        Exit Property
H:
        Quotient = -1
    End Property
End Class
Dim d As New SafeDivider
Debug.Print d.Quotient(10)
d.Divisor = 5
Debug.Print d.Quotient(10)
Debug.Print Err.Number

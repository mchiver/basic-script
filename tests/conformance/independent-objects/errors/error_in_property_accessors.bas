Class Temp
    Private mC As Double
    Public Property Let Celsius(ByVal v As Double)
        If v < -273.15 Then Err.Raise 6
        mC = v
    End Property
    Public Property Get Celsius() As Double
        Celsius = mC
    End Property
    Public Property Get Inverse() As Double
        Inverse = 1 / mC
    End Property
End Class
Sub Work()
    Dim t As New Temp
    On Error GoTo H
    t.Celsius = 20
    t.Celsius = -300
    Debug.Print "kept " & t.Celsius
    t.Celsius = 0
    Debug.Print t.Inverse
    Debug.Print "end"
    Exit Sub
H:
    Debug.Print "error " & Err.Number
    Resume Next
End Sub
Work

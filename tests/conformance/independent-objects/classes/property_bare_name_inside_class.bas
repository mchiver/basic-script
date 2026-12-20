Class Temp
    Private mC As Double
    Public Property Get Celsius() As Double
        Celsius = mC
    End Property
    Public Property Let Celsius(ByVal v As Double)
        Debug.Print "let " & v
        mC = v
    End Property
    Public Function Fahrenheit() As Double
        Fahrenheit = Celsius * 9 / 5 + 32
    End Function
    Public Sub Freeze()
        Celsius = 0
    End Sub
    Public Sub Warm()
        Celsius = Celsius + 10
    End Sub
End Class
Dim t As Temp
Set t = New Temp
t.Celsius = 100
Debug.Print t.Fahrenheit()
t.Freeze
Debug.Print t.Fahrenheit()
t.Warm
Debug.Print t.Celsius

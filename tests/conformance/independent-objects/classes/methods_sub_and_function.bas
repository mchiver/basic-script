Class Calc
    Public Total As Long
    Public Sub AddTo(ByVal n As Long)
        Total = Total + n
    End Sub
    Public Function Doubled() As Long
        Doubled = Total * 2
    End Function
    Sub Clear1()
        Total = 0
    End Sub
End Class
Dim c As Calc
Set c = New Calc
c.AddTo 3
Call c.AddTo(4)
Debug.Print c.Total
Debug.Print c.Doubled()
Debug.Print c.Doubled + 1
c.Doubled
c.Clear1
Debug.Print c.Total

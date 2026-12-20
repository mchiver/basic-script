Class Cup
    Public Level As Long
End Class
Function MakeCup(ByVal level As Long) As Cup
    Dim c As Cup
    Set c = New Cup
    c.Level = level
    Set MakeCup = c
End Function
Function Fuller(ByVal a As Cup, ByVal b As Cup) As Cup
    If a.Level >= b.Level Then Set Fuller = a Else Set Fuller = b
End Function
Function NoCup() As Cup
End Function
Dim p As Cup, q As Cup
Set p = MakeCup(3)
Set q = MakeCup(8)
Debug.Print Fuller(p, q).Level
Debug.Print Fuller(p, q) Is q
Debug.Print MakeCup(5).Level
Debug.Print NoCup() Is Nothing

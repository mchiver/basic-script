Class Cup
    Public Level As Long
End Class
Sub Swap1(ByRef a As Cup, ByRef b As Cup)
    Dim t As Cup
    Set t = a
    Set a = b
    Set b = t
End Sub
Sub Replace1(c As Cup)
    Set c = New Cup
    c.Level = 99
End Sub
Dim x As Cup, y As Cup
Set x = New Cup
Set y = New Cup
x.Level = 1
y.Level = 2
Swap1 x, y
Debug.Print x.Level & " " & y.Level
Replace1 x
Debug.Print x.Level & " " & y.Level

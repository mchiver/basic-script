Sub Fill(ByRef n As Long, ByRef t As String)
    n = 5
    t = "partly"
    Err.Raise 9
    n = 10
    t = "fully"
End Sub
On Error Resume Next
Dim x As Long, s As String
Fill x, s
Debug.Print x & " " & s & " " & Err.Number

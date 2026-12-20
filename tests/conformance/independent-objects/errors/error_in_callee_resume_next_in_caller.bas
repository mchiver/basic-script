Function Risky(ByVal n As Long) As Long
    Debug.Print "risky " & n
    Risky = 100 \ n
    Debug.Print "risky ok"
End Function
On Error Resume Next
Dim r As Long
r = -1
r = Risky(5)
Debug.Print r & " " & Err.Number
r = Risky(0)
Debug.Print r & " " & Err.Number

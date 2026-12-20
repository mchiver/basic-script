Sub Fails()
    Debug.Print "fails starts"
    Err.Raise 5
    Debug.Print "not reached"
End Sub
Function FailsToo() As Long
    Err.Raise 6
    FailsToo = 1
End Function
On Error Resume Next
Dim v As Long
v = 10
Fails
Debug.Print "after call " & Err.Number
v = FailsToo() + 1
Debug.Print "after function " & Err.Number & " v=" & v
Call Fails
Debug.Print "after second call " & Err.Number

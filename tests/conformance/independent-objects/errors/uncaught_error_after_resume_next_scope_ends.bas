Sub Safe()
    On Error Resume Next
    Err.Raise 5
    Debug.Print "safe continues"
End Sub
Sub Unsafe()
    Debug.Print "unsafe starts"
    Err.Raise 6
    Debug.Print "not reached"
End Sub
Safe
Unsafe
Debug.Print "not reached"

Sub Guarded()
    On Error Resume Next
    Dim z As Long
    z = 1 \ z
    Debug.Print "guarded survived"
End Sub
Guarded
Dim y As Long
Debug.Print "back"
y = 1 \ y
Debug.Print "not reached"

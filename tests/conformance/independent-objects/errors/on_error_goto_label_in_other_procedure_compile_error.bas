Sub First1()
Handler:
    Debug.Print "x"
End Sub
Sub Second1()
    On Error GoTo Handler
End Sub
Debug.Print "never printed"

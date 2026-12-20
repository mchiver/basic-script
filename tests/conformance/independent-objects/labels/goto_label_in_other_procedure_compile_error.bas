Sub First1()
Target:
    Debug.Print "first"
End Sub
Sub Second1()
    GoTo Target
End Sub
Debug.Print "never printed"

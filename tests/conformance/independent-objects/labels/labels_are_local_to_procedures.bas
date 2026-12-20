Sub First1()
    GoTo Done
    Debug.Print "never"
Done:
    Debug.Print "first done"
End Sub
Sub Second1()
    GoTo Done
    Debug.Print "never"
Done:
    Debug.Print "second done"
End Sub
First1
Second1
GoTo Done
Debug.Print "never"
Done:
Debug.Print "module done"

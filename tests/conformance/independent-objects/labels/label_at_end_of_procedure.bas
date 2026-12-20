Sub Work(ByVal quit As Boolean)
    If quit Then GoTo Leave
    Debug.Print "working"
Leave:
End Sub
Work False
Work True
Debug.Print "end"

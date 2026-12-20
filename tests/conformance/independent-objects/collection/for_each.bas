Dim c As New Collection, x, total As Long
For Each x In c
    Debug.Print "never"
Next
c.Add 10
c.Add 20
c.Add 30, "thirty"
For Each x In c
    total = total + x
    Debug.Print x
Next
Debug.Print total
For Each x In c
    If x = 20 Then Exit For
Next
Debug.Print "stopped at " & x

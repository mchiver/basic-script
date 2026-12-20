On Error Resume Next
Dim i As Long, z As Long, n As Long, x
For i = 1 To 3
    Debug.Print "for " & i
    z = i \ 0
Next
Debug.Print "after for, i=" & i
Do While n < 2
    n = n + 1
    Debug.Print "do " & n
    z = n \ 0
Loop
Debug.Print "after do, n=" & n
For Each x In Array("a", "b")
    Debug.Print "each " & x
    z = 1 \ 0
Next
Debug.Print "after each"

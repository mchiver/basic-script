Class Bag
End Class
Dim b As New Bag, v, i As Long, z As Long, j As Long
On Error Resume Next
For i = 1 To 2
    For Each v In b
        Debug.Print "each body, outer " & i
    Next
    For j = 1 To 5 \ z
        Debug.Print "for body, outer " & i
    Next
    Debug.Print "outer " & i
Next
Debug.Print "end " & i

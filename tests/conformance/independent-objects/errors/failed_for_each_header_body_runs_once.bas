Class Bag
End Class
Dim b As New Bag, v, n As Long
On Error Resume Next
For Each v In b
    n = n + 1
    Debug.Print "body " & n & " err " & Err.Number
Next
Debug.Print "after " & n & " err " & Err.Number

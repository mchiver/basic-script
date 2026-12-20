Class Bag
End Class
Dim b As New Bag, x
On Error Resume Next
For Each x In b
    Debug.Print "in body, err " & Err.Number
    Exit For
Next
Debug.Print "after"

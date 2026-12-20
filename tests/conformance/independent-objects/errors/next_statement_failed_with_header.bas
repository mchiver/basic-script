Dim c As New Collection
On Error Resume Next
With c("nokey")
    Debug.Print "inside with, err " & Err.Number
End With
Debug.Print "after"

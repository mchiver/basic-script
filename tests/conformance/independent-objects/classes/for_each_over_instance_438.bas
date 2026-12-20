Class Bag
    Public Count As Long
End Class
Dim b, x
Set b = New Bag
Debug.Print "start"
For Each x In b
    Debug.Print "not reached"
Next

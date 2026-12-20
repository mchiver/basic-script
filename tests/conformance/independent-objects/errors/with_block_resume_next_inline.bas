Class Pt
    Public X As Long
End Class
Dim p As Object
Set p = New Pt
On Error Resume Next
With p
    .X = 3
    .X = .X \ 0
    Debug.Print .X & " " & Err.Number
    .Missing = 1
    Debug.Print .X & " " & Err.Number
End With

Class Fragile
    Public Sub New(ByVal ok As Boolean)
        Debug.Print "constructing"
        If Not ok Then Err.Raise 700
        Debug.Print "constructed"
    End Sub
End Class
Function Make(ByVal ok As Boolean) As Fragile
    On Error GoTo H
    Set Make = New Fragile(ok)
    Exit Function
H:
    Debug.Print "make failed " & Err.Number
End Function
Debug.Print Make(True) Is Nothing
Debug.Print Make(False) Is Nothing

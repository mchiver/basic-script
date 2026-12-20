Class Pet
    Public Title As String
    Public Sub New(ByVal t As String)
        Title = t
    End Sub
End Class
Dim pets(1 To 3) As Pet
Dim i As Long
Debug.Print pets(1) Is Nothing
Set pets(1) = New Pet("Rex")
Set pets(2) = New Pet("Tom")
Set pets(3) = pets(1)
For i = 1 To 3
    Debug.Print i & " " & pets(i).Title
Next
pets(3).Title = "Max"
Debug.Print pets(1).Title
Dim p
For Each p In pets
    Debug.Print p.Title;
    Debug.Print ".";
Next
Debug.Print

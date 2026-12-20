Class Animal
    Public Sub New(ByVal legs As Long)
        If legs < 0 Then Err.Raise 5, "Animal", "legs"
        Debug.Print "animal with " & legs
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Sub New(ByVal legs As Long)
        MyBase.New legs
        Debug.Print "dog made"
    End Sub
End Class
Dim d As Dog
On Error Resume Next
Set d = New Dog(4)
Debug.Print (d Is Nothing) & " " & Err.Number
Dim keep As Dog
Set keep = d
Set d = New Dog(-1)
Debug.Print (d Is keep) & " " & Err.Number & " " & Err.Source

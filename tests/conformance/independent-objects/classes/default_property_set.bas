Class Pet
    Public Title As String
End Class
Class Kennel
    Private pens(3) As Pet
    Public Default Property Get Pen(ByVal i As Long) As Pet
        Set Pen = pens(i)
    End Property
    Public Property Set Pen(ByVal i As Long, ByVal p As Pet)
        Set pens(i) = p
    End Property
End Class
Dim k As Kennel, p As Pet
Set k = New Kennel
Set p = New Pet
p.Title = "Rex"
Set k(1) = p
Debug.Print k(1).Title
Debug.Print k(1) Is p
Debug.Print k(2) Is Nothing

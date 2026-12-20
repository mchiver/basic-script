Class Pet
    Public Title As String
    Public Sub New(ByVal t As String)
        Title = t
    End Sub
End Class
Class Kennel
    Private pens(1 To 2, 1 To 2) As Pet
    Public Property Get Pen(ByVal r As Long, ByVal c As Long) As Pet
        Set Pen = pens(r, c)
    End Property
    Public Property Set Pen(ByVal r As Long, ByVal c As Long, ByVal p As Pet)
        Set pens(r, c) = p
    End Property
End Class
Dim k As New Kennel
Set k.Pen(1, 2) = New Pet("Rex")
Set k.Pen(2, 1) = k.Pen(1, 2)
Debug.Print k.Pen(2, 1).Title
Debug.Print k.Pen(1, 1) Is Nothing
Debug.Print k.Pen(1, 2) Is k.Pen(2, 1)

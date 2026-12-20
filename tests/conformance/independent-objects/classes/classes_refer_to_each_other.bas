Class Parent1
    Public Kid As Child1
    Public Title As String
    Public Sub Adopt(ByVal c As Child1)
        Set Kid = c
        Set c.Owner = Me
    End Sub
End Class
Class Child1
    Public Owner As Parent1
    Public Function OwnerTitle() As String
        OwnerTitle = Owner.Title
    End Function
End Class
Dim p As Parent1, c As Child1
Set p = New Parent1
Set c = New Child1
p.Title = "pa"
p.Adopt c
Debug.Print c.OwnerTitle()
Debug.Print p.Kid.Owner Is p

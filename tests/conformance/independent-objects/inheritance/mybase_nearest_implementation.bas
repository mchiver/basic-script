Class A1
    Public Overridable Function Who() As String
        Who = "A"
    End Function
End Class
Class B1
    Inherits A1
End Class
Class C1
    Inherits B1
    Public Overrides Function Who() As String
        Who = "C>" & MyBase.Who()
    End Function
End Class
Class D1
    Inherits C1
    Public Overrides Function Who() As String
        Who = "D>" & MyBase.Who()
    End Function
End Class
Dim x As A1
Set x = New D1
Debug.Print x.Who()
Set x = New C1
Debug.Print x.Who()
Set x = New B1
Debug.Print x.Who()

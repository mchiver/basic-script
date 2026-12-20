Class A1
    Public Overridable Function Who() As String
        Who = "A"
    End Function
End Class
Class B1
    Inherits A1
    Public Overrides Function Who() As String
        Who = "B"
    End Function
    Public Function BaseWho() As String
        BaseWho = MyBase.Who()
    End Function
    Public Function MyWho() As String
        MyWho = Who()
    End Function
End Class
Class C1
    Inherits B1
    Public Overrides Function Who() As String
        Who = "C"
    End Function
End Class
Dim x As B1
Set x = New C1
Debug.Print x.Who()
Debug.Print x.MyWho()
Debug.Print x.BaseWho()

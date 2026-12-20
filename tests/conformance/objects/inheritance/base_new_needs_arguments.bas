Class Base
    Public Sub New(ByVal name As String)
    End Sub
End Class
Class Derived
    Inherits Base
    Public Sub New()
        Debug.Print "no MyBase.New"
    End Sub
End Class

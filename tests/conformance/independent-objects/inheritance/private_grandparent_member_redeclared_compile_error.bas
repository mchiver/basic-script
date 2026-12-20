Class A1
    Private tag As String
End Class
Class B1
    Inherits A1
End Class
Class C1
    Inherits B1
    Public tag As String
End Class
Debug.Print "never printed"

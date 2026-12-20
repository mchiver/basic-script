Debug.Print "never printed"
Class Thing
    Public Shared Function Make() As Thing
        Set Make = New Thing
    End Function
End Class

Class Wrong
    Public Default Property Get Item(ByVal i As Long) As Long
        Item = i
    End Property
    Public Default Function Other(ByVal i As Long) As Long
        Other = i
    End Function
End Class
Debug.Print "never printed"

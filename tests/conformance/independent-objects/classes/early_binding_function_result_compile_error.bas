Class Thing
    Public Size As Long
End Class
Function Make() As Thing
    Set Make = New Thing
End Function
Debug.Print "never printed"
Debug.Print Make().Weight

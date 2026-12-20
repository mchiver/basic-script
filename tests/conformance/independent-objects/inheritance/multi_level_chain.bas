Class Grand
    Public G As Long
    Public Function FromGrand() As String
        FromGrand = "grand"
    End Function
End Class
Class Parent1
    Inherits Grand
    Public P As Long
    Public Function FromParent() As String
        FromParent = "parent+" & FromGrand()
    End Function
End Class
Class Kid
    Inherits Parent1
    Public K As Long
    Public Function Sum() As Long
        Sum = G + P + K
    End Function
End Class
Dim kid1 As Kid
Set kid1 = New Kid
kid1.G = 1
kid1.P = 20
kid1.K = 300
Debug.Print kid1.Sum()
Debug.Print kid1.FromParent()
Debug.Print kid1.FromGrand()
Dim grand1 As Grand
Set grand1 = kid1
Debug.Print grand1.G
Debug.Print TypeName(grand1)

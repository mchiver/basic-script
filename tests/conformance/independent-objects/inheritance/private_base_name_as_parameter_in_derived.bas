Class Animal
    Private secret As Long
    Public Function Peek() As Long
        secret = secret + 1
        Peek = secret
    End Function
End Class
Class Dog
    Inherits Animal
    Public Function Trick(ByVal secret As Long) As Long
        Dim doubled As Long
        doubled = secret * 2
        Trick = doubled + Peek()
    End Function
End Class
Dim d As New Dog
Debug.Print d.Trick(10)
Debug.Print d.Peek()

Class Greeter
    Sub Hello()
        Debug.Print "hello"
    End Sub
    Function Word() As String
        Word = "word"
    End Function
    Friend Sub Wave()
        Debug.Print "wave"
    End Sub
    Friend Function Five() As Long
        Five = 5
    End Function
End Class
Dim g As Greeter
Set g = New Greeter
g.Hello
Debug.Print g.Word()
g.Wave
Debug.Print g.Five()

Class Sink
    Private mLast As String
    Public Property Let Entry(ByVal s As String)
        mLast = s
        Debug.Print "got " & s
    End Property
End Class
Dim k
Set k = New Sink
k.Entry = "a"
Debug.Print k.Entry

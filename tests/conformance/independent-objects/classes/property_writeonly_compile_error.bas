Class Sink
    Private mLast As String
    Public Property Let Entry(ByVal s As String)
        mLast = s
    End Property
End Class
Dim k As Sink
Set k = New Sink
k.Entry = "a"
Debug.Print "never printed"
Debug.Print k.Entry

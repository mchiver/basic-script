Interface IReader
    Function ReadIt() As String
End Interface
Interface IWriter
    Sub WriteIt(ByVal s As String)
End Interface
Interface IStore
    Inherits IReader, IWriter
    Function Size() As Long
End Interface
Class Memo
    Implements IStore
    Private buf As String
    Public Function ReadIt() As String
        ReadIt = buf
    End Function
    Public Sub WriteIt(ByVal s As String)
        buf = buf & s
    End Sub
    Public Function Size() As Long
        Size = Len(buf)
    End Function
End Class
Dim st As IStore, r As IReader, w As IWriter
Set st = New Memo
Set w = st
Set r = st
w.WriteIt "abc"
st.WriteIt "de"
Debug.Print r.ReadIt() & " " & st.Size()

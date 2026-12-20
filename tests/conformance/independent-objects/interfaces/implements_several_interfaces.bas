Interface IReader
    Function ReadIt() As String
End Interface
Interface IWriter
    Sub WriteIt(ByVal s As String)
End Interface
Interface ICounter
    Function Size() As Long
End Interface
Class Memo
    Implements IReader, IWriter
    Implements ICounter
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
Dim m As Memo, r As IReader, w As IWriter, c As ICounter
Set m = New Memo
Set r = m
Set w = m
Set c = m
w.WriteIt "xy"
Debug.Print r.ReadIt() & c.Size()
Debug.Print (r Is w) & " " & (c Is m)

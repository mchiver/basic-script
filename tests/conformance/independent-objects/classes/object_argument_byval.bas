Class Cup
    Public Level As Long
End Class
Sub Fill(ByVal c As Cup)
    c.Level = c.Level + 10
    Set c = New Cup
    c.Level = 99
End Sub
Dim mine As Cup
Set mine = New Cup
Fill mine
Debug.Print mine.Level
Fill mine
Debug.Print mine.Level

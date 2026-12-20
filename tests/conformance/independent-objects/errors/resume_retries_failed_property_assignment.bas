Class Gauge
    Public Limit As Long
    Private mLevel As Long
    Public Property Get Level() As Long
        Level = mLevel
    End Property
    Public Property Let Level(ByVal v As Long)
        If v > Limit Then Err.Raise 6
        mLevel = v
    End Property
End Class
Sub Work()
    Dim g As New Gauge, tries As Long
    g.Limit = 10
    On Error GoTo Widen
    tries = tries + 1
    g.Level = 25
    Debug.Print "level " & g.Level & " limit " & g.Limit & " tries " & tries
    Exit Sub
Widen:
    g.Limit = g.Limit + 10
    Resume
End Sub
Work

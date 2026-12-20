Class Gauge
    Private mLevel As Long
    Public Property Get Level() As Long
        Level = mLevel
    End Property
    Public Property Let Level(ByVal v As Long)
        If v > 100 Then Err.Raise 6, "Gauge", "too high"
        mLevel = v
    End Property
End Class
Dim g As New Gauge
On Error Resume Next
g.Level = 40
g.Level = 500
Debug.Print g.Level & " " & Err.Number & " " & Err.Source & " " & Err.Description
Err.Clear
g.Level = "high"
Debug.Print g.Level & " " & Err.Number

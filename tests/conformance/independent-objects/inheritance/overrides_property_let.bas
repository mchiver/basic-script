Class Gauge
    Protected mLevel As Long
    Public Property Get Level() As Long
        Level = mLevel
    End Property
    Public Overridable Property Let Level(ByVal v As Long)
        mLevel = v
    End Property
End Class
Class CappedGauge
    Inherits Gauge
    Public Overrides Property Let Level(ByVal v As Long)
        If v > 100 Then v = 100
        MyBase.Level = v
    End Property
End Class
Dim g As Gauge
Set g = New CappedGauge
g.Level = 250
Debug.Print g.Level
g.Level = 40
Debug.Print g.Level
Set g = New Gauge
g.Level = 250
Debug.Print g.Level

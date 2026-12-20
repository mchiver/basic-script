Class Sensor
    Public Event Reading(ByVal value As Long)
    Public Sub Measure(ByVal value As Long)
        RaiseEvent Reading(value)
    End Sub
End Class
Class Alarm
    Private WithEvents probe As Sensor
    Public Event Alert(ByVal message As String)
    Public Limit As Long
    Public Sub Watch(ByVal s As Sensor)
        Set probe = s
    End Sub
    Private Sub probe_Reading(ByVal value As Long)
        If value > Limit Then RaiseEvent Alert("value " & value & " over " & Limit)
    End Sub
End Class
Dim s As New Sensor
Dim WithEvents alarm1 As Alarm
Sub alarm1_Alert(ByVal message As String)
    Debug.Print "ALERT: " & message
End Sub
Set alarm1 = New Alarm
alarm1.Limit = 50
alarm1.Watch s
s.Measure 10
s.Measure 75
s.Measure 50
s.Measure 51

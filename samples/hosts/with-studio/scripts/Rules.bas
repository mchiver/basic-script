' Rules.bas: when the heating is switched. The application hands this script the object
' Thermostat and calls nothing but Started; everything else happens through the event.
Option Explicit

Const Margin = 1.5              ' how far below the target it may get before the heating starts

' WithEvents on an object of the host: device_Measured is called for its event Measured.
Dim WithEvents device As Object

' Called once by the application, if it is here.
Sub Started()
    Thermostat.Target = 20.5
    Thermostat.Log "target " & Thermostat.Target & ", heating starts " & Margin & " below it"
    Set device = Thermostat         ' from here on the event is heard
End Sub

Sub device_Measured(ByVal degrees As Double)
    If Not Thermostat.Heating And degrees < Thermostat.Target - Margin Then
        Thermostat.Switch True
    ElseIf Thermostat.Heating And degrees >= Thermostat.Target Then
        Thermostat.Switch False
    End If
End Sub

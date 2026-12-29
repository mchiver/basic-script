' Forever.bas: a loop that never ends. On Error does not help it: a script cannot catch
' the errors of the limits, nor being stopped by the application.
Option Explicit

Sub Main()
    Dim n As Double
    On Error Resume Next
    Do
        n = n + 1
    Loop
    Debug.Print "This line is not reached"
End Sub

' Fails.bas: an error nothing handles. The application is told the number,
' the message, and the procedures the script was in.
Option Explicit

Function Share(ByVal amount As Double, ByVal people As Long) As Double
    Share = amount / people
End Function

Sub Main()
    Debug.Print "Each of four pays " & Share(100, 4)
    Debug.Print "Each of none pays " & Share(100, 0)
    Debug.Print "This line is not reached"
End Sub

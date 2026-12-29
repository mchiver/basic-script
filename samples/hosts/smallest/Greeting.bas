' Greeting.bas: the script the smallest host runs.
Option Explicit

Dim greeted As Long

' Code outside procedures runs when the host calls runtime.run().
Debug.Print "The script is loaded"

' The host calls this with one argument and gets the text back.
Function Greet(ByVal who As String) As String
    greeted = greeted + 1
    Greet = "Hello, " & who & "!"
End Function

Sub Farewell()
    Debug.Print "Goodbye after " & greeted & " greeting"
End Sub

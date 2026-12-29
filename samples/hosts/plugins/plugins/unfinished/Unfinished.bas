' A plugin somebody is still writing. It does not compile, so the room leaves
' it out, says why, and loads the others.
Option Explicit

Sub Message(ByVal who As String, ByVal text As String)
    If text = "ping" Then
        Room.Say "pong"
End Sub

' The halver: answers "half of 84?". It trusts that a number follows, and fails
' when none does. The room reports that and carries on with the other plugins.
Option Explicit

Sub Message(ByVal who As String, ByVal text As String)
    Dim amount As Double
    If Not LCase(text) Like "half of *[?]" Then Exit Sub
    ' "half of the cake?" is error 13 here: nothing in this plugin handles it.
    amount = CDbl(Mid(text, 9, Len(text) - 9))
    Room.Say "Half of " & amount & " is " & amount / 2 & "."
End Sub

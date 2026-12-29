' The tally: counts the words each person has said, and tells when asked "tally".
Option Explicit

' Module-level variables live as long as the plugin is loaded. When the room
' loads the plugin again, after a change to this file, the count starts at nothing.
Dim words As New Dictionary

Sub Message(ByVal who As String, ByVal text As String)
    Dim name, report As String
    If LCase(text) = "tally" Then
        For Each name In words.Keys
            report = report & name & " " & words(name) & " words. "
        Next
        Room.Say IIf(report = "", "Nobody has said anything.", Trim(report))
        Exit Sub
    End If
    words(who) = words(who) + UBound(Split(text, " ")) + 1
End Sub

' The greeter: welcomes whoever joins. A plugin of two files, which see each other.
Option Explicit

' Called by the room, if a plugin has it, when somebody comes in.
Sub Joined(ByVal who As String)
    Room.Say Greeting(who) & " We talk about " & Room.Topic & "."
End Sub

' Called by the room for everything that is said.
Sub Message(ByVal who As String, ByVal text As String)
    ' The first thing anybody says becomes the topic. Room.Topic belongs to the
    ' room, so the other plugins read the same value through their own Room.
    If Room.Topic = "nothing yet" Then Room.Topic = text
End Sub

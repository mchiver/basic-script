Option Explicit

Dim WithEvents button As Object
Public Clicks As Long

Sub button_Click()
    Clicks = Clicks + 1
    Debug.Print "click " & Clicks
End Sub

Set button = OkButton

Enum Light
    Red
    Green
    Amber
End Enum
Class TrafficLight
    Private state As Light
    Public Event Changed(ByVal fromState As Light, ByVal toState As Light)
    Public Sub Advance()
        Dim old As Light
        old = state
        Select Case state
            Case Red
                state = Green
            Case Green
                state = Amber
            Case Else
                state = Red
        End Select
        RaiseEvent Changed(old, state)
    End Sub
    Public Property Get Current() As Light
        Current = state
    End Property
End Class
Function LightName(ByVal l As Light) As String
    Select Case l
        Case Light.Red
            LightName = "red"
        Case Light.Green
            LightName = "green"
        Case Light.Amber
            LightName = "amber"
        Case Else
            Err.Raise 5, "LightName", "no such light " & l
    End Select
End Function
Dim WithEvents tl As TrafficLight
Dim transitions As New Dictionary
Sub tl_Changed(ByVal fromState As Light, ByVal toState As Light)
    Dim key1 As String
    key1 = LightName(fromState) & ">" & LightName(toState)
    transitions(key1) = transitions(key1) + 1
End Sub
Set tl = New TrafficLight
Dim i As Long, k
For i = 1 To 7
    tl.Advance
Next
Debug.Print "now " & LightName(tl.Current)
For Each k In transitions
    Debug.Print k & " x" & transitions(k)
Next
On Error GoTo Bad
Debug.Print LightName(Amber + 1)
Debug.Print "not reached"
GoTo Finish
Bad:
Debug.Print "error: " & Err.Description
Resume Finish
Finish:
Debug.Print "done " & Err.Number

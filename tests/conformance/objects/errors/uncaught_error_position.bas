Class Parser
    Public Function Number(ByVal text As String) As Long
        Number = CLng(text)
    End Function
End Class

Sub Load(ByVal text As String)
    Dim p As New Parser
    Debug.Print p.Number(text)
End Sub

Load "12"
Load "twelve"
Debug.Print "not reached"

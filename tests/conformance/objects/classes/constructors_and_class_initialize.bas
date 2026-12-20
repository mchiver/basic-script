Class Ticket
    Public Number As Long
    Public Label As String
    Private Sub Class_Initialize()
        Debug.Print "Class_Initialize: Number is " & Number
        Label = "new"
    End Sub
    Public Sub New(Optional ByVal n As Long = 100, Optional ByVal text As String)
        Debug.Print "New: Label is " & Label
        Number = n
        If text <> "" Then Label = text
    End Sub
End Class

Dim a As New Ticket
Dim b As New Ticket(7, "seven")
Dim c As Ticket
Set c = New Ticket(text:="named")
Debug.Print a.Number; a.Label; b.Number; b.Label; c.Number; c.Label
Debug.Print New Ticket(3).Number

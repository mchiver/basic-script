Class Form
    Public Event Closing(ByRef cancel As Boolean, ByRef reasons As String)
    Public Function TryClose() As String
        Dim cancel As Boolean, reasons As String
        RaiseEvent Closing(cancel, reasons)
        If cancel Then TryClose = "stays open:" & reasons Else TryClose = "closed"
    End Function
End Class

Dim WithEvents f As Form, WithEvents g As Form
Public unsaved As Boolean, busy As Boolean
Sub f_Closing(ByRef cancel As Boolean, ByRef reasons As String)
    If unsaved Then cancel = True : reasons = reasons & " unsaved work"
End Sub
Sub g_Closing(ByRef cancel As Boolean, ByRef reasons As String)
    If busy Then cancel = True : reasons = reasons & " busy"
End Sub

Set f = New Form
Set g = f
unsaved = True : busy = True
Debug.Print f.TryClose()
unsaved = False
Debug.Print f.TryClose()
busy = False
Debug.Print f.TryClose()

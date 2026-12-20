Class Validator
    Public Event Check(ByVal text As String, ByRef ok As Boolean, ByRef reason As String)
    Public Function Accept(ByVal text As String) As String
        Dim ok As Boolean, reason As String
        ok = True
        RaiseEvent Check(text, ok, reason)
        If ok Then Accept = text & ": accepted" Else Accept = text & ": rejected, " & reason
    End Function
End Class
Dim WithEvents v As Validator
Sub v_Check(ByVal text As String, ByRef ok As Boolean, ByRef reason As String)
    If Len(text) > 3 Then
        ok = False
        reason = "too long"
    End If
End Sub
Set v = New Validator
Debug.Print v.Accept("abc")
Debug.Print v.Accept("abcdef")

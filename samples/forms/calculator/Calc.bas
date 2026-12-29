' Calc.bas: the calculator itself. It knows nothing of forms: it is told which
' key was pressed and says what its display shows, so it can be tried without one.
Option Explicit

Class Calc
    Private entry As String             ' the number being typed, as text
    Private total As Double             ' what was worked out so far
    Private pending As String           ' the operator waiting for its second number
    Private fresh As Boolean            ' True when the next digit starts a new number
    Private failed As Boolean

    Public Sub New()
        Clear
    End Sub

    Public Property Get Display() As String
        If failed Then
            Display = "Error"
        ElseIf entry <> "" Then
            Display = entry
        Else
            Display = CStr(total)
        End If
    End Property

    ' One key: a digit, the point, an operator, "=" or "C".
    Public Sub Press(ByVal key As String)
        If failed And key <> "C" Then Exit Sub
        Select Case key
            Case "0" To "9"
                If fresh Then entry = ""
                fresh = False
                If entry = "0" Then entry = ""
                entry = entry & key
            Case "."
                If fresh Or entry = "" Then entry = "0"
                fresh = False
                If InStr(entry, ".") = 0 Then entry = entry & "."
            Case "+", "-", "*", "/"
                Work
                pending = key
            Case "="
                Work
                pending = ""
            Case "C"
                Clear
        End Select
    End Sub

    Private Sub Clear()
        entry = "0"
        total = 0
        pending = ""
        fresh = True
        failed = False
    End Sub

    ' Does the operator that was waiting, now that its second number is there.
    Private Sub Work()
        Dim value As Double
        On Error GoTo Wrong
        If entry <> "" Then
            value = CDbl(entry)
            Select Case pending
                Case "":  total = value
                Case "+": total = total + value
                Case "-": total = total - value
                Case "*": total = total * value
                Case "/": total = total / value         ' by nothing: error 11
            End Select
        End If
        entry = ""
        fresh = True
        Exit Sub

    Wrong:
        failed = True
    End Sub
End Class

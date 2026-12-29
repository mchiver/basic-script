' Tidy.bas: a script that reads and throws away notes of the application.
' It cannot know beforehand what it will be allowed: it asks by trying.
Option Explicit

Sub Main()
    Look "shopping"
    Look "diary"
    Discard "shopping"
    Discard "diary"
    Debug.Print "Notes left: " & Join(Cupboard.Names(), ", ")
End Sub

Sub Look(ByVal name As String)
    On Error GoTo Refused
    Debug.Print name & " says: " & Cupboard.Read(name)
    Exit Sub

Refused:
    ' A refusal is error 70, Permission denied, at the statement that asked.
    If Err.Number = 70 Then
        Debug.Print "Not allowed to read " & name
    Else
        Err.Raise Err.Number, Err.Source, Err.Description
    End If
End Sub

Sub Discard(ByVal name As String)
    On Error GoTo Refused
    Cupboard.Discard name
    Debug.Print "Threw away " & name
    Exit Sub

Refused:
    If Err.Number = 70 Then
        Debug.Print "Not allowed to throw away " & name
    Else
        Err.Raise Err.Number, Err.Source, Err.Description
    End If
End Sub

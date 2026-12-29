' Words.bas: cuts the text of a sum into its words: numbers, names and signs.
' A file is a module. What it declares is public unless it says Private.
Option Explicit

' Private: a constant of this file only. Reader.bas cannot see it.
Private Const Signs = "+-*/^(),"

' Public without a word: every file of the program may call it.
' "2*(3+4)" becomes the array "2", "*", "(", "3", "+", "4", ")".
Function WordsOf(ByVal text As String)
    Dim words(), count As Long, at As Long, letter As String, word As String
    at = 1
    Do While at <= Len(text)
        letter = Mid(text, at, 1)
        If letter = " " Then
            at = at + 1
        ElseIf InStr(Signs, letter) > 0 Then
            Keep words, count, letter
            at = at + 1
        ElseIf IsDigit(letter) Then
            word = Run(text, at, "0123456789.")
            Keep words, count, word
            at = at + Len(word)
        ElseIf letter Like "[A-Za-z]" Then
            word = Run(text, at, "abcdefghijklmnopqrstuvwxyz")
            Keep words, count, LCase(word)
            at = at + Len(word)
        Else
            Err.Raise vbObjectError + 1, "Words", "'" & letter & "' is not part of a sum"
        End If
    Loop
    WordsOf = words
End Function

' Public as well, since Reader.bas asks it too.
Function IsDigit(ByVal letter As String) As Boolean
    IsDigit = letter Like "[0-9]"
End Function

' Private: helpers no other file has a use for.
' The letters from a place onwards that are all among those allowed.
Private Function Run(ByVal text As String, ByVal from As Long, ByVal allowed As String) As String
    Dim at As Long
    at = from
    Do While at <= Len(text)
        If InStr(allowed, LCase(Mid(text, at, 1))) = 0 Then Exit Do
        at = at + 1
    Loop
    Run = Mid(text, from, at - from)
End Function

Private Sub Keep(words(), count As Long, ByVal word As String)
    ReDim Preserve words(count)
    words(count) = word
    count = count + 1
End Sub

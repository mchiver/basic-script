' Main.bas: works out sums from their text. A larger program in three files:
' Words.bas cuts a text into words, Reader.bas reads them, and this one asks.
Option Explicit

Dim reader As New Reader            ' a class of Reader.bas, used here without a word of import

Sub Work(ByVal text As String)
    On Error GoTo Wrong
    Debug.Print Format(text, "!@@@@@@@@@@@@@@@@@@@@@@") & "= " & reader.ValueOf(text)
    Exit Sub

Wrong:
    ' The words and the reader raise errors of their own; division by zero is the engine's.
    Debug.Print Format(text, "!@@@@@@@@@@@@@@@@@@@@@@") & "? " & Err.Description
End Sub

Sub Main()
    reader.Names("rate") = 0.07

    Work "1 + 2 * 3"
    Work "(1 + 2) * 3"
    Work "2 * (3 + 4) ^ 2"
    Work "-2 ^ 2"
    Work "2 ^ -1"
    Work "10 / 4 - 0.5"
    Work "sqr(16) + abs(-3)"
    Work "int(2 * pi * 10)"
    Work "200 * (1 + rate)"

    Work "2 * (3 + 4"
    Work "2 $ 3"
    Work "7 / (3 - 3)"
    Work "2 * width"
    Work "1.2.3 + 1"
End Sub

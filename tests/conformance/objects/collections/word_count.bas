Function Tally(ByVal text As String) As Dictionary
    Dim word, d As New Dictionary
    d.CompareMode = vbTextCompare
    For Each word In Split(text, " ")
        If word <> "" Then d(word) = d(word) + 1
    Next
    Set Tally = d
End Function

Dim counts As Dictionary, w, best As String
Set counts = Tally("the cat and the hat and The bat")
For Each w In counts
    Debug.Print w & ": " & counts(w)
    If best = "" Then best = w
    If counts(w) > counts(best) Then best = w
Next
Debug.Print "most frequent: " & best

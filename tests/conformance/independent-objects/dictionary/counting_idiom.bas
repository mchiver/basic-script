Dim d As New Dictionary, words, w, k, s As String
words = Split("the cat and the dog and the bird", " ")
For Each w In words
    d(w) = d(w) + 1
Next
For Each k In d
    s = s & k & "=" & d(k) & " "
Next
Debug.Print Trim(s)
Debug.Print d.Count

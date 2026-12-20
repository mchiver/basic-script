Dim d As New Dictionary, k, s As String
d.Add 1, "number one"
d.Add "1", "text one"
d(2) = "number two"
Debug.Print d.Count
Debug.Print d(1)
Debug.Print d("1")
Debug.Print d.Exists(2) & " " & d.Exists("2")
For Each k In d
    s = s & TypeName(k) & ":" & k & " "
Next
Debug.Print Trim(s)

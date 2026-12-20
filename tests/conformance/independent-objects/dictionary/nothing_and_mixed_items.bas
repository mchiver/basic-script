Dim d As New Dictionary
Set d("none") = Nothing
d("n") = 5
d("b") = True
d("nul") = Null
Debug.Print d("none") Is Nothing
Debug.Print d("n") & " " & d("b") & " " & IsNull(d("nul"))
Debug.Print d.Count

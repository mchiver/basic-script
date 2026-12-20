Dim d As New Dictionary
d("x") = 1
d.Item("y") = 2
Debug.Print d.Count & " " & d("x") & " " & d("y")
d("x") = "replaced"
Debug.Print d.Count & " " & d("x")
d("x") = d("x") & "!"
Debug.Print d("x")

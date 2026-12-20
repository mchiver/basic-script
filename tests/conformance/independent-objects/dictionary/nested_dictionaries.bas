Dim d As New Dictionary
Set d("a") = New Dictionary
d("a")("x") = 1
d("a")("y") = d("a")("x") + 1
d.Item("a").Add "z", 3
Debug.Print d.Count & " " & d("a").Count
Debug.Print d("a")("x") & d("a")("y") & d("a")("z")
Debug.Print Join(d("a").Keys, ",")

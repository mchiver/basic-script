Dim d As New Dictionary
d.Add "a", 1
d.Add "b", 2
d.Add "c", 3
d.Remove "b"
Debug.Print d.Count & " " & d.Exists("b")
Debug.Print Join(d.Keys, ",")
d.Add "b", 22
Debug.Print Join(d.Keys, ",")
Debug.Print d("b")

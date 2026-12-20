Dim d As New Dictionary
d.CompareMode = vbTextCompare
d.Add "Alpha", 1
d("ALPHA") = 2
d("beta") = 3
Debug.Print Join(d.Keys, ",")

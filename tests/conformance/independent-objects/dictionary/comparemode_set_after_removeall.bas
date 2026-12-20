Dim d As New Dictionary
d.Add "a", 1
d.RemoveAll
d.CompareMode = vbTextCompare
d.Add "a", 1
Debug.Print d.Exists("A")
d.Remove "A"
d.CompareMode = vbBinaryCompare
d.Add "a", 1
Debug.Print d.Exists("A")

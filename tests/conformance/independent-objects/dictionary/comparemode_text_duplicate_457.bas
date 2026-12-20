Dim d As New Dictionary
d.CompareMode = vbTextCompare
d.Add "Key", 1
Debug.Print d.Count
d.Add "KEY", 2
Debug.Print "not reached"

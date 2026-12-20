Dim d As New Dictionary
d.CompareMode = vbTextCompare
Debug.Print d.CompareMode = vbTextCompare
d.Add "Key", 1
Debug.Print d.Exists("KEY") & " " & d.Exists("key")
d("KEY") = 5
Debug.Print d.Count & " " & d("key")
d.Remove "kEy"
Debug.Print d.Count

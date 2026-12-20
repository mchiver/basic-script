Dim d As New Dictionary
Debug.Print d.CompareMode = vbBinaryCompare
d.Add "Key", 1
d.Add "KEY", 2
d("key") = 3
Debug.Print d.Count
Debug.Print d("Key") & d("KEY") & d("key")
Debug.Print d.Exists("kEY")

Dim d As New Dictionary
d.Add "a", 1
d.Add "b", 2
d.RemoveAll
Debug.Print d.Count & " " & d.Exists("a")
d.Add "a", 9
Debug.Print d.Count & " " & d("a")
d.RemoveAll
d.RemoveAll
Debug.Print d.Count

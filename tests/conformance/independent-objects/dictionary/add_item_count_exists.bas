Dim d As Dictionary
Set d = New Dictionary
Debug.Print d.Count
d.Add "a", 1
d.Add "b", "two"
d.Add "c", 3.5
Debug.Print d.Count
Debug.Print d.Item("a")
Debug.Print d("b")
Debug.Print d("c") * 2
Debug.Print d.Exists("a") & " " & d.Exists("z")
Debug.Print d.Count
Debug.Print TypeName(d)

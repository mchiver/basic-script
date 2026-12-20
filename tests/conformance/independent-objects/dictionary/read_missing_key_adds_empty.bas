Dim d As New Dictionary, v
d.Add "a", 1
v = d("missing")
Debug.Print IsEmpty(v)
Debug.Print d.Count
Debug.Print d.Exists("missing")
Debug.Print "[" & d("other") & "]"
Debug.Print d.Count
Debug.Print IsEmpty(d.Item("missing"))
Debug.Print d.Count

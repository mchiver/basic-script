Debug.Print Join(Array("a", "b", "c"), "-")
Debug.Print Join(Array("a", "b", "c"))
Debug.Print Join(Array("a", "b", "c"), "")
Debug.Print Join(Array(1, 2, 3), ", ")
Debug.Print Join(Array("only"), ",")
Debug.Print "[" & Join(Array(), ",") & "]"
Debug.Print Join(Split("a b c", " "), "+")
Dim parts(1 To 3) As String
parts(1) = "x" : parts(2) = "y" : parts(3) = "z"
Debug.Print Join(parts, "")
Debug.Print Join(Array(1.5, True, "s"), "|")

Dim a As New Collection, b As Collection
Set b = a
b.Add "x"
Debug.Print a.Count
Debug.Print a Is b
Dim outer As New Collection
outer.Add a, "inner"
outer("inner").Add "y"
Debug.Print a.Count & " " & outer(1)(2)
Debug.Print outer(1).Count

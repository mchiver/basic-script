Function Fresh() As Collection
    Set Fresh = New Collection
End Function
Dim a As Collection, b As Collection
Set a = Fresh()
Set b = Fresh()
a.Add 1
Debug.Print a.Count & " " & b.Count
Debug.Print a Is b

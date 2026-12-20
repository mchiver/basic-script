Dim grid(1 To 2, 1 To 3), r, c, v, out
For r = 1 To 2
  For c = 1 To 3
    grid(r, c) = r & c
  Next
Next
For Each v In grid
  out = out & v & " "
Next
Debug.Print out
Dim list
list = Array("x", "y", "z")
For Each v In list
  Debug.Print v;
  If v = "y" Then list(2) = "changed while looping"
Next
Debug.Print
For Each v In Array()
  Debug.Print "never"
Next
For Each v In Split("one two three")
  Debug.Print UCase(Left(v, 1)); Mid(v, 2); " ";
Next
Debug.Print
For Each v In Array(Array(1, 2), Array(3))
  Debug.Print UBound(v);
Next
Debug.Print

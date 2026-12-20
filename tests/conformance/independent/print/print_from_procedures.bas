Sub Part(s)
  Debug.Print s;
End Sub
Function Show(x)
  Debug.Print "<"; x; ">";
  Show = x
End Function
Part "a"
Part "b"
Debug.Print
Dim r
r = Show(1) + Show(2)
Debug.Print "="; r

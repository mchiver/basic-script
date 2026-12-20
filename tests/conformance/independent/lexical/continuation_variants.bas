Dim x
x = 5
If x = 5 Then _
  Debug.Print "single-line if continued"
Debug.Print "a" & _
  "b" & _
  "c"
Dim total _
  As Integer
total = x _
  + 1
Debug.Print total
Sub Show(a, _
         b)
  Debug.Print a; _
    b
End Sub
Show 1, _
     2
Debug.Print "under_score"; 1 _
  ; 2

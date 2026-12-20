Function Yes(tag)
  Debug.Print "yes:" & tag
  Yes = True
End Function
Function No(tag)
  Debug.Print "no:" & tag
  No = False
End Function
If No(1) And Yes(2) Then Debug.Print "and-true" Else Debug.Print "and-false"
If Yes(3) Or No(4) Then Debug.Print "or-true" Else Debug.Print "or-false"
Dim r
r = No(5) And No(6) And Yes(7)
Debug.Print r

Sub ShowBefore()
  Debug.Print "before: "; total
  total = total + 1
End Sub
total = 5
ShowBefore
ShowAfter
Debug.Print total
Sub ShowAfter()
  Debug.Print "after: "; total
  total = total * 2
End Sub

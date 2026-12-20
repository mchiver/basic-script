Dim shared, shadowed
shared = "module": shadowed = "module"
Sub ChangeShared()
  shared = shared & "+sub"
End Sub
Sub Shadow()
  Dim shadowed
  Debug.Print "["; shadowed; "]";
  shadowed = "local"
  Debug.Print shadowed
End Sub
Sub UsedBeforeDim()
  late = "assigned before its Dim"
  Debug.Print late
  Dim late
End Sub
Sub Fresh()
  Dim n
  n = n + 1
  Debug.Print n;
End Sub
Sub Implicit()
  onlyHere = onlyHere + 1
  Debug.Print onlyHere;
End Sub
ChangeShared
ChangeShared
Debug.Print shared
Shadow
Shadow
Debug.Print shadowed
UsedBeforeDim
Fresh
Fresh
Fresh
Debug.Print
Implicit
Call Implicit
Debug.Print
Debug.Print IsEmpty(neverAssigned); neverAssigned + 1; "["; neverAssigned & ""; "]"
Dim i
For i = 1 To 2
  Dim inLoop
  inLoop = inLoop + 10
Next
Debug.Print inLoop, "Dim inside a loop does not reset the variable"

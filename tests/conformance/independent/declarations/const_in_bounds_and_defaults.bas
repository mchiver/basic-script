Const Size = 3
Const Start = 1
Const DefaultName = "anon"
Dim a(Size)
Dim b(Start To Size * 2)
Debug.Print UBound(a); LBound(b); UBound(b)
Sub Greet(Optional who = DefaultName, Optional times = Size - 1)
  Debug.Print who; times
End Sub
Greet
Greet "Bo", 5
Select Case 3
  Case Size
    Debug.Print "size"
  Case Else
    Debug.Print "else"
End Select

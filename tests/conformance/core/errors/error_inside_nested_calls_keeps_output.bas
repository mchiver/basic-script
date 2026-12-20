Sub Level1()
  Debug.Print "level 1"
  Level2
  Debug.Print "back in level 1"
End Sub
Sub Level2()
  Debug.Print "level 2";
  Dim a(3)
  a(Level3()) = 1
End Sub
Function Level3()
  Debug.Print " -> level 3"
  Level3 = 99
End Function
Level1

Const Pi = 3.14159
Const Greeting = "Hello", Answer As Integer = 41.6
Const TwoPi = Pi * 2, Shout = Greeting & "!", IsBig = Answer > 40
Const Tab2 = vbTab & vbTab, Code = Asc("A") + 1, Letter = Chr(66), Root = Sqr(16), Cut = Left("constant", 5)
Const Mask = &HFF And Not 15, Day1 = #1/1/2026#, Nope = Empty
Private Const Hidden = "module only"
Debug.Print Pi; " "; TwoPi; " "; Greeting; " "; Shout; " "; Answer; " "; TypeName(Answer); " "; IsBig
Debug.Print Len(Tab2); Code; Letter; Root; Cut; Mask; " "; Day1 + 1; IsEmpty(Nope)
Sub Local()
  Const Pi = 3, LocalOnly = "local " & Hidden
  Debug.Print Pi; " "; TwoPi; " "; LocalOnly
End Sub
Local
Debug.Print Later
Const Later = Earlier + 1, Earlier = 10

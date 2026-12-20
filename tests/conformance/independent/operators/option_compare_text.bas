Option Compare Text
Debug.Print "abc" = "ABC"
Debug.Print "a" < "B"
Debug.Print "B" > "a"
Debug.Print "abc" <> "ABD"
Debug.Print "Hello" = "hello "
Dim s
s = "YES"
If s = "yes" Then Debug.Print "match" Else Debug.Print "no match"
Select Case "Apple"
  Case "apple" : Debug.Print "case match"
  Case Else : Debug.Print "case else"
End Select

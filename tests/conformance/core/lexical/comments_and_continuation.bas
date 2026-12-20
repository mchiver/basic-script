' A comment on its own line
Rem Another kind of comment
Dim total ' a trailing comment
total = 1 + _
        2 + _
        3
Debug.Print total : Rem after a colon
Debug.Print "It's ""quoted"" text"   ' the apostrophe inside the string is not a comment
Debug.Print "a" & _
  "b" _
  & "c"
If total = 6 _
   Then Debug.Print "continued condition"
Debug.Print "Rem is not a comment here"
Dim remark
remark = 5
Debug.Print remark

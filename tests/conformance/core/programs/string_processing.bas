Option Explicit
Function IsPalindrome(ByVal text As String) As Boolean
  Dim clean As String, i As Long, ch As String
  For i = 1 To Len(text)
    ch = LCase(Mid(text, i, 1))
    If ch Like "[a-z0-9]" Then clean = clean & ch
  Next
  IsPalindrome = (clean = StrReverse(clean)) And Len(clean) > 0
End Function
Function Capitalise(ByVal text As String) As String
  Dim words, i As Long
  words = Split(LCase(text), " ")
  For i = 0 To UBound(words)
    If Len(words(i)) > 0 Then words(i) = UCase(Left(words(i), 1)) & Mid(words(i), 2)
  Next
  Capitalise = Join(words, " ")
End Function
Function CountOf(ByVal text As String, ByVal find As String) As Long
  Dim at As Long
  at = InStr(text, find)
  Do While at > 0
    CountOf = CountOf + 1
    at = InStr(at + Len(find), text, find)
  Loop
End Function
Function Caesar(ByVal text As String, ByVal shift As Long) As String
  Dim i As Long, code As Long
  For i = 1 To Len(text)
    code = Asc(Mid(text, i, 1))
    If code >= 65 And code <= 90 Then
      code = (code - 65 + shift + 26) Mod 26 + 65
    ElseIf code >= 97 And code <= 122 Then
      code = (code - 97 + shift + 26) Mod 26 + 97
    End If
    Caesar = Caesar & Chr(code)
  Next
End Function
Function PadLeft(ByVal text, ByVal width As Long) As String
  If Len(text) >= width Then PadLeft = text Else PadLeft = Space(width - Len(text)) & text
End Function
Debug.Print IsPalindrome("A man, a plan, a canal: Panama"); IsPalindrome("Not a palindrome"); IsPalindrome("")
Debug.Print Capitalise("the qUICK brown  fox")
Debug.Print CountOf("banana", "an"); CountOf("aaaa", "aa"); CountOf("abc", "x")
Debug.Print Caesar("Hello, World!", 3); " "; Caesar(Caesar("Hello, World!", 3), -3)
Dim item, total As Currency
For Each item In Array("Widget|4|3.5", "Gadget|10|12.25", "Thing|1|0.99")
  Dim fields
  fields = Split(item, "|")
  Debug.Print fields(0); PadLeft(fields(1), 10 - Len(fields(0))); PadLeft(Format(fields(1) * fields(2), "0.00"), 9)
  total = total + fields(1) * fields(2)
Next
Debug.Print "Total"; PadLeft(Format(total, "#,##0.00"), 14)
Dim csv As String, parts, i As Long
csv = "name, age ,city"
parts = Split(csv, ",")
For i = 0 To UBound(parts): parts(i) = "<" & Trim(parts(i)) & ">": Next
Debug.Print Join(parts, "")
Debug.Print Replace(Replace("a  b   c", "  ", " "), "  ", " "); "|"; String(3, "ab"); "|"; Right("00000" & 42, 5)

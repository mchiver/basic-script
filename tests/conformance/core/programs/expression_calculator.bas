' A recursive-descent calculator: numbers, + - * / ^, parentheses, unary minus.
Option Explicit
Dim source As String, position As Long

Function Evaluate(ByVal text As String)
  source = text
  position = 1
  Evaluate = ParseSum()
End Function

Function Peek() As String
  Do While Mid(source, position, 1) = " "
    position = position + 1
  Loop
  Peek = Mid(source, position, 1)
End Function

Function ParseSum()
  Dim value, op As String
  value = ParseProduct()
  Do
    op = Peek()
    If op <> "+" And op <> "-" Then Exit Do
    position = position + 1
    If op = "+" Then value = value + ParseProduct() Else value = value - ParseProduct()
  Loop
  ParseSum = value
End Function

Function ParseProduct()
  Dim value, op As String
  value = ParsePower()
  Do
    op = Peek()
    If op <> "*" And op <> "/" Then Exit Do
    position = position + 1
    If op = "*" Then value = value * ParsePower() Else value = value / ParsePower()
  Loop
  ParseProduct = value
End Function

Function ParsePower()
  Dim base
  base = ParseUnary()
  If Peek() = "^" Then
    position = position + 1
    ParsePower = base ^ ParsePower()
  Else
    ParsePower = base
  End If
End Function

Function ParseUnary()
  If Peek() = "-" Then
    position = position + 1
    ParseUnary = -ParseUnary()
  ElseIf Peek() = "(" Then
    position = position + 1
    ParseUnary = ParseSum()
    position = position + 1
  Else
    Dim start As Long
    start = position
    Do While Mid(source, position, 1) Like "[0-9.]"
      position = position + 1
    Loop
    ParseUnary = CDbl(Mid(source, start, position - start))
  End If
End Function

Dim expression
For Each expression In Array("1 + 2 * 3", "(1 + 2) * 3", "2 ^ 3 ^ 2", "-4 + 10 / 4", "2 * (3 + (4 - 1)) ^ 2", "10 - 4 - 3", "1.5 * 4", "-(2 + 3) * -2")
  Debug.Print expression; " = "; Evaluate(expression)
Next

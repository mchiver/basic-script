Sub Hanoi(n, source, target, spare)
  If n = 0 Then Exit Sub
  Hanoi n - 1, source, spare, target
  moves = moves + 1
  If n = 3 Then Debug.Print "move the largest disk from "; source; " to "; target; " at move"; moves
  Hanoi n - 1, spare, target, source
End Sub
Function Gcd(a, b)
  If b = 0 Then Gcd = a Else Gcd = Gcd(b, a Mod b)
End Function
Function Power(base, exponent)
  If exponent = 0 Then
    Power = 1
  ElseIf exponent Mod 2 = 0 Then
    Power = Power(base, exponent \ 2) ^ 2
  Else
    Power = base * Power(base, exponent - 1)
  End If
End Function
Function Reverse(s)
  If Len(s) <= 1 Then Reverse = s Else Reverse = Reverse(Mid(s, 2)) & Left(s, 1)
End Function
Function IsEven(n)
  If n = 0 Then IsEven = True Else IsEven = IsOdd(n - 1)
End Function
Function IsOdd(n)
  If n = 0 Then IsOdd = False Else IsOdd = IsEven(n - 1)
End Function
Function Ackermann(m, n)
  If m = 0 Then
    Ackermann = n + 1
  ElseIf n = 0 Then
    Ackermann = Ackermann(m - 1, 1)
  Else
    Ackermann = Ackermann(m - 1, Ackermann(m, n - 1))
  End If
End Function
Function Depth(n)
  If n = 0 Then Depth = 0 Else Depth = 1 + Depth(n - 1)
End Function
Dim moves
Hanoi 3, "A", "C", "B"
Debug.Print moves
Debug.Print Gcd(1071, 462); Gcd(17, 5); Gcd(0, 9)
Debug.Print Power(2, 10); Power(3, 5); Power(7, 0)
Debug.Print Reverse("recursion")
Debug.Print IsEven(10); IsOdd(7); IsEven(7)
Debug.Print Ackermann(2, 3); Ackermann(3, 3)
Debug.Print Depth(400)

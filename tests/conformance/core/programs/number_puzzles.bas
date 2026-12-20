Function Collatz(ByVal n As Long) As Long
  Do While n <> 1
    If n Mod 2 = 0 Then n = n \ 2 Else n = 3 * n + 1
    Collatz = Collatz + 1
  Loop
End Function
Function ToBase(ByVal n As Long, ByVal radix As Long) As String
  Const Digits = "0123456789ABCDEF"
  If n = 0 Then ToBase = "0"
  Do While n > 0
    ToBase = Mid(Digits, n Mod radix + 1, 1) & ToBase
    n = n \ radix
  Loop
End Function
Function Roman(ByVal n As Long) As String
  Dim values, symbols, i
  values = Array(1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1)
  symbols = Array("M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I")
  For i = 0 To UBound(values)
    Do While n >= values(i)
      Roman = Roman & symbols(i)
      n = n - values(i)
    Loop
  Next
End Function
Function DigitSum(ByVal n)
  Do While n > 0
    DigitSum = DigitSum + n Mod 10
    n = n \ 10
  Loop
End Function
Function Fibonacci(n)
  Dim a, b, t, i
  a = 0: b = 1
  For i = 1 To n
    t = a + b: a = b: b = t
  Next
  Fibonacci = a
End Function
Debug.Print Collatz(27); Collatz(1); Collatz(6)
Debug.Print ToBase(255, 2); " "; ToBase(255, 16); " "; ToBase(8, 8); " "; ToBase(0, 2); " "; ToBase(2026, 16) = Hex(2026)
Debug.Print Roman(1994); " "; Roman(2026); " "; Roman(4); " "; Roman(3999)
Debug.Print DigitSum(2026); DigitSum(999999); Fibonacci(10); Fibonacci(50); Fibonacci(80)
Dim i, fizz
For i = 1 To 15
  If i Mod 15 = 0 Then
    fizz = fizz & "FizzBuzz "
  ElseIf i Mod 3 = 0 Then
    fizz = fizz & "Fizz "
  ElseIf i Mod 5 = 0 Then
    fizz = fizz & "Buzz "
  Else
    fizz = fizz & i & " "
  End If
Next
Debug.Print fizz
Dim perfect
For i = 2 To 500
  Dim d, sum
  sum = 0
  For d = 1 To i \ 2
    If i Mod d = 0 Then sum = sum + d
  Next
  If sum = i Then perfect = perfect & i & " "
Next
Debug.Print perfect
Debug.Print 2 ^ 31; 2 ^ 53; 2 ^ 53 + 1; 1 / 3 * 3 = 1; 0.1 * 3 = 0.3

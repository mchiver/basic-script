Debug.Print UCase(Left(Trim("  hello world  "), 5)) & "!"
Debug.Print Len(Replace(Space(5), " ", "ab"))
Debug.Print Mid("abcdef", InStr("abcdef", "c"), Len("xy"))
Debug.Print Join(Split(StrReverse("c-b-a"), "-"), "+")
Debug.Print Right(String(5, "0") & 42, 5)
Debug.Print Val(Mid("id=123;", InStr("id=123;", "=") + 1))
Debug.Print Abs(Int(-2.5)) + Sgn(-4) * Fix(3.9)
Debug.Print CInt(Right("abc42", 2)) * 2

Debug.Print Replace("hello", "l", "L")
Debug.Print Replace("a.b.c", ".", "")
Debug.Print Replace("abc", "x", "y")
Debug.Print Replace("aaa", "aa", "b")
Debug.Print Replace("a.b", ".", "-")
Debug.Print Replace("a$b", "$", "S")
Debug.Print Replace("abc", "b", "$&$&")
Debug.Print Replace("a+b+c", "+", " plus ")
Debug.Print Replace("(x)", "(", "[")
Debug.Print Replace("Hello", "L", "x")
Debug.Print "[" & Replace("", "a", "b") & "]"
Debug.Print Replace("abab", "ab", "")  & "|"

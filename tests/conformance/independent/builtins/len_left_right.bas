Debug.Print Len("abc"); Len(""); Len("a b"); Len("  ")
Debug.Print Left("hello", 2); "|"; Left("hello", 5); "|"; Left("hello", 10); "|"; Left("hello", 0); "|"
Debug.Print Right("hello", 2); "|"; Right("hello", 5); "|"; Right("hello", 10); "|"; Right("hello", 0); "|"
Debug.Print Left("", 3) & "|" & Right("", 3) & "|"
Debug.Print Left(12345, 2); Right(12345, 2)
Debug.Print TypeName(Left(12345, 2))

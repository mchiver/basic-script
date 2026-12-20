Dim s
s = "héllo wörld"
Debug.Print s
Debug.Print Len(s)
Debug.Print UCase(s)
Debug.Print Left(s, 2); "|"; Mid(s, 7, 2); "|"; Right(s, 3)
Debug.Print StrReverse("añb")
Debug.Print InStr(s, "ö")
Debug.Print Len("日本語"); Left("日本語", 1)
Debug.Print Asc("é"); Chr(233) = "é"
' comment with ünïcödé
Debug.Print "done"

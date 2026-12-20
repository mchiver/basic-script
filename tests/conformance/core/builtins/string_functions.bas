Dim s
s = "The quick brown fox"
Debug.Print Len(s); Left(s, 3); "|"; Right(s, 3); "|"; Mid(s, 5, 5); "|"; Mid(s, 17)
Debug.Print InStr(s, "quick"); InStr(s, "QUICK"); InStr(1, s, "QUICK", vbTextCompare); InStr(6, s, "o"); InStrRev(s, "o")
Debug.Print UCase(s); " "; LCase(s)
Debug.Print "["; Trim("  padded  "); "]["; LTrim("  padded  "); "]["; RTrim("  padded  "); "]"
Debug.Print Replace(s, "quick", "slow"); "|"; Replace(s, "o", "0", 1, 1); "|"; Replace(s, " ", "")
Debug.Print StrReverse("abc"); String(3, "*"); Space(2); "|"; String(2, 65)
Debug.Print StrComp("a", "b"); StrComp("b", "a"); StrComp("a", "a"); StrComp("A", "a"); StrComp("A", "a", vbTextCompare)
Debug.Print Asc("A"); Chr(97); Asc(Chr(255)); Len(Chr(0) & Chr(9))
Debug.Print Val("3.14abc"); Val("  42"); Val("abc"); Val("1 000"); Val("-.5e1"); Val("&H1F")
Debug.Print "["; Str(42); "]["; Str(-42); "]["; Str(0.25); "]"
Debug.Print Hex(255); " "; Hex(-1); " "; Oct(64); " "; Hex(65535); " "; Hex(65536)
Dim words, w, longest
words = Split(s, " ")
For Each w In words
  If Len(w) > Len(longest) Then longest = w
Next
Debug.Print UBound(words) + 1; longest; " "; Join(words, "_")
Debug.Print Join(Split("a,b;c", ","), "|"); UBound(Split("a,,b", ",")); UBound(Split("abc", "x")); UBound(Split("", ","))
Debug.Print Mid("abcdef", 3, 100); "|"; Left("abc", 0); "|"; Right("abc", 10); "|"; Mid("abc", 4); "|"
Debug.Print "a" & vbTab & "b"; Len(vbCrLf); Asc(vbCr); Asc(vbLf); "["; vbNullString; "]"
Debug.Print LCase("ÀÉ") = "àé"; Len("日本語"); StrReverse("日本"); UCase("straße") <> ""

Dim e
Debug.Print Len(e); "[" & UCase(e) & "]"; "[" & Trim(e) & "]"; "[" & Left(e, 2) & "]"
Debug.Print InStr(e, "a"); Val(e); Int(e); Abs(e); Sqr(e); Round(e); Sgn(e)
Debug.Print Hex(e); "[" & Replace(e, "a", "b") & "]"; "[" & StrReverse(e) & "]"
Debug.Print CDbl(e); CLng(e); CBool(e); "[" & CStr(e) & "]"
Debug.Print UBound(Split(e, ","))

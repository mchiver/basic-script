Dim pattern, text
pattern = Replace(String(16, "x"), "x", "*a") & "*b"
text = String(40, "a")
Debug.Print Len(pattern)
Debug.Print text Like pattern
Debug.Print (text & "b") Like pattern
Debug.Print (text & "bc") Like pattern
Debug.Print (text & "bc") Like pattern & "*"
Debug.Print String(200, "a") Like String(60, "*") & "b"
Debug.Print String(200, "a") Like Replace(String(60, "x"), "x", "?*") & "a"

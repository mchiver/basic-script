Option Compare Text
Debug.Print "ABC" Like "abc"
Debug.Print "Hello" Like "h*O"
Debug.Print InStr("ABC", "b")
Debug.Print InStr(1, "ABC", "b", vbBinaryCompare)
Debug.Print StrComp("abc", "ABC")

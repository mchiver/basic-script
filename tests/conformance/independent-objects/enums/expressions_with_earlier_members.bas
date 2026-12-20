Enum Flags
    None1 = 0
    CanRead = 1
    CanWrite = CanRead * 2
    CanDelete = CanWrite * 2
    All1 = CanRead Or CanWrite Or CanDelete
    AfterAll
    Big = &H100
    Negative = -5
    AfterNegative
    Mixed = Big + 2 ^ 3
End Enum
Debug.Print CanWrite & " " & CanDelete & " " & All1 & " " & AfterAll
Debug.Print Big & " " & Negative & " " & AfterNegative & " " & Mixed

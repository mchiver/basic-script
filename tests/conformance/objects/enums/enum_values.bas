Enum Colour
    Red = 1
    Green          ' 2
    Blue = 10
    Violet         ' 11
End Enum
Enum Weekday1
    Monday
    Tuesday
    Wednesday
End Enum
Enum Flags
    None = 0
    CanRead = 1
    CanWrite = CanRead * 2
    CanDelete = CanWrite * 2
    All = CanRead Or CanWrite Or CanDelete
End Enum

Debug.Print Red; Green; Blue; Violet
Debug.Print Colour.Red; Colour.Violet; Monday; Wednesday; Weekday1.Tuesday
Debug.Print All; All And Not CanWrite; (CanRead Or CanDelete) = 5

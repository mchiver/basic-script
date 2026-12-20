Debug.Print IsNumeric("12"); IsNumeric("12.5"); IsNumeric("-3"); IsNumeric("1e3"); IsNumeric(" 5 ")
Debug.Print IsNumeric("abc"); IsNumeric(""); IsNumeric("12abc"); IsNumeric("1.2.3")
Debug.Print IsNumeric(5); IsNumeric(1.5); IsNumeric(0)
Debug.Print IsNumeric(Null); IsNumeric(DateSerial(2026, 1, 1)); IsNumeric(Array(1))

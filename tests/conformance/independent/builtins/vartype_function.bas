Dim v
Debug.Print VarType(v); VarType(Null); VarType(5); VarType(40000); VarType(1.5)
Debug.Print VarType("a"); VarType(True); VarType(DateSerial(2026, 1, 1))
Debug.Print VarType(v) = vbEmpty; VarType(Null) = vbNull; VarType(5) = vbInteger; VarType(40000) = vbLong
Debug.Print VarType(1.5) = vbDouble; VarType("a") = vbString; VarType(True) = vbBoolean; VarType(Now) = vbDate
Debug.Print vbEmpty; vbNull; vbInteger; vbLong; vbSingle; vbDouble; vbCurrency; vbDate; vbString; vbObject
Debug.Print vbBoolean; " "; vbVariant; " "; vbByte; " "; vbArray

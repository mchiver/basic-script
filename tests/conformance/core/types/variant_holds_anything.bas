Dim v
Debug.Print IsEmpty(v); " ["; v; "] "; v + 1; " ["; v & ""; "]"
v = 5: Debug.Print TypeName(v); VarType(v)
v = v / 2: Debug.Print TypeName(v); VarType(v)
v = "five": Debug.Print TypeName(v); VarType(v)
v = True: Debug.Print TypeName(v); VarType(v)
v = Null: Debug.Print TypeName(v); VarType(v)
v = Now: Debug.Print TypeName(v); VarType(v)
v = Array(1, 2): Debug.Print TypeName(v); VarType(v)
v = Empty: Debug.Print TypeName(v); VarType(v)
Set v = Nothing: Debug.Print TypeName(v); VarType(v)
v = 70000: Debug.Print TypeName(v); VarType(v)
v = 3000000000: Debug.Print TypeName(v); VarType(v)

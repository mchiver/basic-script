Debug.Print VarType(Array(1, 2))
Debug.Print VarType(Array(1, 2)) = vbArray + vbVariant
Debug.Print (VarType(Array()) And vbArray) = vbArray

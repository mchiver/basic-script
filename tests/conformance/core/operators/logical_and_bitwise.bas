Dim flags
flags = 0
flags = flags Or 1 Or 4
Debug.Print flags; (flags And 4) <> 0; (flags And 2) <> 0
flags = flags And Not 1
Debug.Print flags; flags Xor 255; Not flags
Debug.Print 12 And 10; 12 Or 10; 12 Xor 10; 12 Eqv 10; 12 Imp 10
Debug.Print True And True; True And 1; 3 And True; False Or 0
Debug.Print TypeName(True And True); " "; TypeName(True And 1)
Debug.Print Not 0; Not -1; Not 2.5; Not 3.5; Not "7"
Debug.Print &HF0 And &H3C; &HF0 Or &H0F; Hex(&HFF Xor &H0F)
Debug.Print (1 < 2) And (2 < 3); (1 < 2) + (2 < 3); -(5 > 3)
Debug.Print 2147483647 And 1; -2147483648 Or 0; Not 2147483647

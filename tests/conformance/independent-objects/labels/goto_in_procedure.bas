Function Classify(ByVal n As Long) As String
    If n < 0 Then GoTo Negative
    If n = 0 Then GoTo Zero
    Classify = "positive"
    GoTo Finish
Negative:
    Classify = "negative"
    GoTo Finish
Zero:
    Classify = "zero"
Finish:
    Classify = Classify & "."
End Function
Debug.Print Classify(5)
Debug.Print Classify(-5)
Debug.Print Classify(0)

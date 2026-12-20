Dim i, j, n, count
For i = 1 To 5: Debug.Print i;: Next
Debug.Print " after:"; i
For i = 5 To 1 Step -1: Debug.Print i;: Next
Debug.Print " after:"; i
For i = 1 To 10 Step 3: Debug.Print i;: Next
Debug.Print " after:"; i
For i = 0 To 1 Step 0.25: Debug.Print i; " ";: Next
Debug.Print "after:"; i
For i = 5 To 1: Debug.Print "never": Next
Debug.Print "skipped, i ="; i
For i = 1 To 1: Debug.Print "once";: Next
Debug.Print i
n = 3
For i = 1 To n
  n = 10
  count = count + 1
Next
Debug.Print "limit is evaluated once:"; count
count = 0
n = 1
For i = 1 To 10 Step n
  n = 5
  count = count + 1
Next
Debug.Print "step is evaluated once:"; count
For i = 1 To 10
  If i = 3 Then i = 8
  Debug.Print i;
Next
Debug.Print
For i = 1 To 3
  For j = i To 3
    Debug.Print i & j & " ";
  Next j
Next i
Debug.Print
Dim k As Integer
For k = 1 To 3: Next k
Debug.Print k; TypeName(k)
For i = 3 To 1 Step -1
  For j = 1 To i: Debug.Print "*";: Next
  Debug.Print
Next
For i = 1.5 To 3: Debug.Print i;: Next
Debug.Print
For i = "2" To "4": Debug.Print i;: Next
Debug.Print TypeName(i)

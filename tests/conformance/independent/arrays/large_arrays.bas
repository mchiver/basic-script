Dim big(100000) As Long, i, total
For i = 0 To 100000 Step 1000
  big(i) = i
Next
For i = 0 To 100000
  total = total + big(i)
Next
Debug.Print total
Dim grid(199, 199), r, c
For r = 0 To 199
  For c = 0 To 199
    grid(r, c) = r * c
  Next
Next
Debug.Print grid(199, 199); grid(0, 199); grid(10, 20)
Debug.Print UBound(big); UBound(grid, 2)

Dim grid(1 To 3, 0 To 2)
Dim r, c
For r = 1 To 3
  For c = 0 To 2
    grid(r, c) = r * 10 + c
  Next
Next
Debug.Print grid(1, 0); ","; grid(2, 1); ","; grid(3, 2)
Debug.Print LBound(grid); UBound(grid)
Debug.Print LBound(grid, 1); UBound(grid, 1); LBound(grid, 2); UBound(grid, 2)
Dim cube(1, 2, 3) As Integer
cube(1, 2, 3) = 42
Debug.Print cube(1, 2, 3); cube(0, 0, 0); UBound(cube, 3)

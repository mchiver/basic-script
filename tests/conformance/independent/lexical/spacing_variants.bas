Sub   Show  ( a ,  b )
  Debug.Print a ; b
End   Sub
Function  Twice ( n )
  Twice  =  n  *  2
End  Function
Show   1 ,2
Call  Show ( 3 , 4 )
Dim x
x   =   Twice ( 5 )
If  x  =  10  Then
  Debug.Print   "ten"
End  If
Select  Case  x
  Case  10
    Debug.Print "case ten"
End  Select

Sub Change(ByVal v)
  v(0) = "changed"
  Debug.Print v(0)
End Sub
Dim data
data = Array("original", 2)
Change data
Debug.Print data(0)

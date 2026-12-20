Dim c As Collection
Set c = New Collection
Debug.Print c.Count
c.Add "apple"
c.Add 42
c.Add 1.5
c.Add True
Debug.Print c.Count
Debug.Print c.Item(1)
Debug.Print c.Item(2) + 1
Debug.Print c(3) * 2
Debug.Print c(4)
Debug.Print TypeName(c)
Debug.Print TypeName(c(1)) & " " & TypeName(c(2)) & " " & TypeName(c(4))

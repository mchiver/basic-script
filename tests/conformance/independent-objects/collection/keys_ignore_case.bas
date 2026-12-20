Dim c As New Collection
c.Add "red", "Colour"
Debug.Print c("colour")
Debug.Print c("COLOUR")
Debug.Print c("cOlOuR")
c.Remove "COLOUR"
Debug.Print c.Count

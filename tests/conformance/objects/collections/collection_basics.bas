Dim c As New Collection, v, text
c.Add "one" : c.Add "two" : c.Add "three"
Debug.Print c.Count; c(1); c.Item(3); c(2.4)
c.Remove 2
For Each v In c
    text = text & v & " "
Next
Debug.Print text; c.Count
c.Add Nothing
c.Add Array(1, 2, 3)
c.Add c
Debug.Print c(3) Is Nothing; c(4)(2); c(5).Count; TypeName(c)

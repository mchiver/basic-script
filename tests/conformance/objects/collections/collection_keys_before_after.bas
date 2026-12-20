Dim c As New Collection, v, order
c.Add "b", "kb"
c.Add "d", "KD"
c.Add "a", , 1
c.Add "c", , "kd"
c.Add "e", "ke", , "Kd"
c.Add item:="z", key:="kz", before:=1
For Each v In c
    order = order & v
Next
Debug.Print order; c("KB"); c("kd"); c.Item("Ke"); c("kz")
c.Remove "kd"
c.Remove 1
Debug.Print c.Count; c(1); c(c.Count)

Dim store(2)
Function Snapshot()
  Snapshot = store
End Function
Dim c
store(0) = "a"
c = Snapshot()
store(0) = "b"
Debug.Print c(0); store(0)
c(0) = "z"
Debug.Print Snapshot()(0)

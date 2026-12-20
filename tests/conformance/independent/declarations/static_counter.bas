Function Counter()
  Static n As Long
  n = n + 1
  Counter = n
End Function
Debug.Print Counter(); Counter(); Counter()
Sub Tick()
  Static calls
  Dim fresh
  calls = calls + 1
  fresh = fresh + 1
  Debug.Print calls; "/"; fresh
End Sub
Tick
Tick
Debug.Print Counter()

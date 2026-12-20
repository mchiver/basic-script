Dim groups As New Dictionary, names, n, k
names = Array("apple", "avocado", "banana", "blueberry", "cherry")
For Each n In names
    k = Left(n, 1)
    If Not groups.Exists(k) Then Set groups(k) = New Collection
    groups(k).Add n
Next
For Each k In groups
    Debug.Print k & ": " & groups(k).Count & " first " & groups(k)(1)
Next

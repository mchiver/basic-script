Dim moves
Sub Hanoi(n, from, via, dest)
  If n = 0 Then Exit Sub
  Hanoi n - 1, from, dest, via
  moves = moves + 1
  If n = 3 Then Debug.Print "disk 3: "; from; "->"; dest
  Hanoi n - 1, via, from, dest
End Sub
Function Find(sorted, target)
  Dim lo, hi, mid
  lo = LBound(sorted) : hi = UBound(sorted)
  Find = -1
  Do While lo <= hi
    mid = (lo + hi) \ 2
    If sorted(mid) = target Then
      Find = mid
      Exit Function
    ElseIf sorted(mid) < target Then
      lo = mid + 1
    Else
      hi = mid - 1
    End If
  Loop
End Function
Hanoi 5, "A", "B", "C"
Debug.Print moves
Dim data
data = Array(2, 3, 5, 7, 11, 13, 17, 19)
Debug.Print Find(data, 2); Find(data, 19); Find(data, 11); Find(data, 4)

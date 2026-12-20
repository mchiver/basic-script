Option Explicit
Sub BubbleSort(items())
  Dim i As Long, j As Long, swapped As Boolean, t
  For i = UBound(items) To LBound(items) + 1 Step -1
    swapped = False
    For j = LBound(items) To i - 1
      If items(j) > items(j + 1) Then
        t = items(j): items(j) = items(j + 1): items(j + 1) = t
        swapped = True
      End If
    Next j
    If Not swapped Then Exit For
  Next i
End Sub
Sub QuickSort(items(), ByVal low As Long, ByVal high As Long)
  Dim pivot, i As Long, j As Long, t
  If low >= high Then Exit Sub
  pivot = items((low + high) \ 2)
  i = low: j = high
  Do While i <= j
    Do While items(i) < pivot: i = i + 1: Loop
    Do While items(j) > pivot: j = j - 1: Loop
    If i <= j Then
      t = items(i): items(i) = items(j): items(j) = t
      i = i + 1: j = j - 1
    End If
  Loop
  QuickSort items, low, j
  QuickSort items, i, high
End Sub
Function BinarySearch(items(), target) As Long
  Dim low As Long, high As Long, middle As Long
  low = LBound(items): high = UBound(items)
  BinarySearch = -1
  Do While low <= high
    middle = (low + high) \ 2
    If items(middle) = target Then
      BinarySearch = middle
      Exit Function
    ElseIf items(middle) < target Then
      low = middle + 1
    Else
      high = middle - 1
    End If
  Loop
End Function
Dim numbers(), words(), i As Long
numbers = Array(34, 7, 23, 32, 5, 62, 32, -4, 0, 15.5)
BubbleSort numbers
Debug.Print Join(numbers, " ")
words = Split("pear apple fig banana cherry Apple")
QuickSort words, LBound(words), UBound(words)
Debug.Print Join(words, " ")
Debug.Print BinarySearch(numbers, 23); BinarySearch(numbers, 62); BinarySearch(numbers, -4); BinarySearch(numbers, 8)
ReDim numbers(1 To 200)
For i = 1 To 200: numbers(i) = (i * 7919) Mod 1009: Next
QuickSort numbers, 1, 200
Dim sorted As Boolean
sorted = True
For i = 2 To 200
  If numbers(i - 1) > numbers(i) Then sorted = False
Next
Debug.Print sorted; numbers(1); numbers(200)

' Sorting.bas: sorts the same numbers in three ways, and counts what each way costs.
Option Explicit

Dim compared As Long            ' how often two numbers were compared, by the sort that ran last

' Fills a dynamic array: it has no size until ReDim gives it one, and ReDim Preserve
' makes it longer without losing what it holds.
Sub Fill(list() As Long, ByVal howMany As Long)
    Dim n As Long, value As Long
    value = 7
    ReDim list(0)
    list(0) = value
    For n = 1 To howMany - 1
        value = (value * 37 + 11) Mod 101          ' always the same "random" numbers
        ReDim Preserve list(n)
        list(n) = value
    Next
End Sub

' True if the first is larger. Every sort asks through here, so the asking is counted.
Function Larger(ByVal first As Long, ByVal second As Long) As Boolean
    compared = compared + 1
    Larger = first > second
End Function

' An array is passed by reference: the procedure sorts the caller's own array.
Sub Swap(list() As Long, ByVal i As Long, ByVal j As Long)
    Dim held As Long
    held = list(i)
    list(i) = list(j)
    list(j) = held
End Sub

' Bubble sort: neighbours that are the wrong way round change places, again and again.
Sub BubbleSort(list() As Long)
    Dim i As Long, last As Long, swapped As Boolean
    last = UBound(list)
    Do
        swapped = False
        For i = LBound(list) To last - 1
            If Larger(list(i), list(i + 1)) Then
                Swap list, i, i + 1
                swapped = True
            End If
        Next
        last = last - 1
    Loop While swapped
End Sub

' Insertion sort: each number is moved back to its place among those before it.
Sub InsertionSort(list() As Long)
    Dim i As Long, j As Long
    For i = LBound(list) + 1 To UBound(list)
        j = i
        Do While j > LBound(list)
            If Not Larger(list(j - 1), list(j)) Then Exit Do
            Swap list, j - 1, j
            j = j - 1
        Loop
    Next
End Sub

' Quicksort: the numbers smaller than one of them go before it, the larger ones after,
' and each of the two parts is sorted the same way, by the procedure calling itself.
Sub QuickSort(list() As Long, ByVal first As Long, ByVal last As Long)
    Dim pivot As Long, i As Long, border As Long
    If first >= last Then Exit Sub
    pivot = list(last)
    border = first
    For i = first To last - 1
        If Larger(pivot, list(i)) Then
            Swap list, i, border
            border = border + 1
        End If
    Next
    Swap list, border, last
    QuickSort list, first, border - 1
    QuickSort list, border + 1, last
End Sub

Function Shown(list() As Long) As String
    Dim n, text As String
    For Each n In list
        text = text & " " & n
    Next
    Shown = Trim(text)
End Function

Sub Try(ByVal name As String, numbers() As Long)
    Dim list() As Long
    list = numbers                  ' assigning an array copies it: the original stays unsorted
    compared = 0
    Select Case name
        Case "bubble":    BubbleSort list
        Case "insertion": InsertionSort list
        Case "quick":     QuickSort list, LBound(list), UBound(list)
    End Select
    Debug.Print Format(name, "!@@@@@@@@@@") & Format(compared, "@@@@") & " comparisons: " & Shown(list)
End Sub

Sub Main()
    Dim numbers() As Long
    Fill numbers, 12
    Debug.Print "Unsorted: " & Shown(numbers)
    Try "bubble", numbers
    Try "insertion", numbers
    Try "quick", numbers
    Debug.Print "Still unsorted: " & Shown(numbers)
End Sub

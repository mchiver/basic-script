' Calendar.bas: prints the calendar of a month, and a few facts about it.
Option Explicit

Const ColumnWidth = 4

' A number or a word in a column, pushed to the right.
Function Cell(ByVal text As String) As String
    Cell = Right(Space(ColumnWidth) & text, ColumnWidth)
End Function

' The last day of a month: day 0 of the month after it. DateSerial carries over
' what lies outside a month, so month 13 is January of the next year.
Function LastDay(ByVal year As Long, ByVal month As Long) As Date
    LastDay = DateSerial(year, month + 1, 0)
End Function

' What kind of day a date is. Select Case takes several values and ranges in one Case.
Function KindOfDay(ByVal d As Date) As String
    Select Case Weekday(d, vbMonday)        ' 1 is Monday, 7 is Sunday
        Case 1 To 5
            KindOfDay = "working day"
        Case 6, 7
            KindOfDay = "weekend"
    End Select
End Function

Sub PrintMonth(ByVal year As Long, ByVal month As Long)
    Dim first As Date, last As Date, d As Date
    Dim line As String, i As Long, working As Long

    first = DateSerial(year, month, 1)
    last = LastDay(year, month)

    Debug.Print MonthName(month) & " " & year

    ' The names of the days, Monday first, three letters each.
    For i = 1 To 7
        line = line & Cell(WeekdayName(i, True, vbMonday))
    Next
    Debug.Print line

    ' Empty columns for the days of the week before the first of the month.
    line = Space(ColumnWidth * (Weekday(first, vbMonday) - 1))

    ' A Date can be counted with: one more is the next day.
    For d = first To last
        line = line & Cell(Day(d))
        If KindOfDay(d) = "working day" Then working = working + 1
        If Weekday(d, vbMonday) = 7 Then
            Debug.Print line
            line = ""
        End If
    Next
    If line <> "" Then Debug.Print line

    Debug.Print Day(last) & " days, " & working & " of them working days"
    Debug.Print "It begins on a " & WeekdayName(Weekday(first)) & " and ends on a " & Format(last, "dddd") & "."
    Debug.Print
End Sub

Sub Main()
    Dim launch As Date
    PrintMonth 2027, 2
    PrintMonth 2028, 2                      ' a leap year

    ' Dates are written between # signs, and counted with DateDiff and DateAdd.
    launch = #2027-02-15#
    Debug.Print "From " & Format(launch, "d mmmm yyyy") & " to the end of the year: " & DateDiff("d", launch, #2027-12-31#) & " days"
    Debug.Print "Six weeks later is " & Format(DateAdd("ww", 6, launch), "dddd, d mmmm")
    Debug.Print "A month after 31 January is " & Format(DateAdd("m", 1, #2027-01-31#), "d mmmm")
End Sub

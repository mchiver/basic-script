' LikeVB.bas: one small task, a stock list, and next to each part of it the way
' Visual Basic 5 would write it. For someone who brings a program over.
Option Explicit

' ---------------------------------------------------------------------------
' 1. A record.
'
'    Visual Basic:      Type Article
'                           Name As String
'                           Stock As Long
'                           Price As Currency
'                       End Type
'
' There is no Type. A class with public fields does the same, and it can have
' a constructor with arguments, Sub New, which Visual Basic 5 has not.
' ---------------------------------------------------------------------------
Class Article
    Public Name As String
    Public Stock As Long
    Public Price As Currency

    Public Sub New(ByVal name As String, ByVal stock As Long, ByVal price As Currency)
        Me.Name = name
        Me.Stock = stock
        Me.Price = price
    End Sub

    Public Function Worth() As Currency
        Worth = Stock * Price
    End Function
End Class

' ---------------------------------------------------------------------------
' 2. Classes are written in any file, between Class and End Class. There are no
'    .cls files and no project file. A class can inherit, which Visual Basic 5 cannot.
' ---------------------------------------------------------------------------
Class Perishable
    Inherits Article
    Public Days As Long             ' how long it keeps

    Public Sub New(ByVal name As String, ByVal stock As Long, ByVal price As Currency, ByVal days As Long)
        MyBase.New name, stock, price
        Me.Days = days
    End Sub
End Class

' ---------------------------------------------------------------------------
' 3. Statements outside any procedure run when the program is loaded.
'    Visual Basic allows only declarations here.
'
'    Visual Basic:      Set articles = CreateObject("Scripting.Dictionary")
'
' Dictionary is built in. "As New" makes the object at once, not at its first use.
' ---------------------------------------------------------------------------
Dim articles As New Dictionary
Debug.Print "Loaded, with " & articles.Count & " articles."

' ---------------------------------------------------------------------------
' 4. Reading the list.
'
'    Visual Basic:      Open "stock.txt" For Input As #1
'                       Do Until EOF(1)
'                           Line Input #1, text
'                           ...
'                       Loop
'                       Close #1
'
' A script has no files of its own: it reaches them through an object the
' application hands it, if it hands it one. Here the lines are in the program.
' ---------------------------------------------------------------------------
Sub ReadStock()
    Dim line, fields
    For Each line In Array("nails;200;0.02", "paint;12;9.5", "milk;30;1.2;6", "glue;0;3.25")
        fields = Split(line, ";")
        If UBound(fields) = 3 Then
            Set articles(fields(0)) = New Perishable(fields(0), fields(1), fields(2), fields(3))
        Else
            Set articles(fields(0)) = New Article(fields(0), fields(1), fields(2))
        End If
    Next
End Sub

' ---------------------------------------------------------------------------
' 5. Printing.
'
'    Visual Basic:      Print "nails"; 200          gives   nails 200
'
' There is only Debug.Print, and it writes a number as it is, with no space
' before or after it. Format makes columns.
' ---------------------------------------------------------------------------
Sub PrintStock()
    Dim name, article As Article
    For Each name In articles.Keys
        Set article = articles(name)
        Debug.Print Format(name, "!@@@@@@@") & Format(article.Stock, "@@@@@") & Format(Format(article.Worth(), "0.00"), "@@@@@@@@") & "  " & Advice(article)
    Next
    Debug.Print "Stock"; 200; "pieces"
End Sub

' ---------------------------------------------------------------------------
' 6. Branching on a number.
'
'    Visual Basic:      On level GoTo Low, Middle, High
'                       GoSub PrintLine ... Return
'
' Neither is there. Select Case and a Sub or Function of its own do the work.
' TypeOf ... Is tells a class from the one it inherits. A variable declared with a class is
' checked when the file is compiled: article.Days would be refused, since an Article has none.
' ---------------------------------------------------------------------------
Function Advice(ByVal article As Article) As String
    Dim fresh As Perishable
    Select Case article.Stock
        Case 0:         Advice = "order now"
        Case 1 To 20:   Advice = "running low"
        Case Else:      Advice = "enough"
    End Select
    If TypeOf article Is Perishable Then
        Set fresh = article
        Advice = Advice & ", keeps " & fresh.Days & " days"
    End If
End Function

' ---------------------------------------------------------------------------
' 7. Changing part of a text.
'
'    Visual Basic:      Mid(code, 1, 1) = "X"
'
' Mid is a function only. A text is put together from its parts.
' ---------------------------------------------------------------------------
Function Marked(ByVal code As String) As String
    Marked = "X" & Mid(code, 2)
End Function

' ---------------------------------------------------------------------------
' 8. Numbers.
'
' While a sum is worked out every number is a Double; the type counts when the
' value is stored. So 32767 + 1 is no overflow, but storing it in an Integer is.
' ---------------------------------------------------------------------------
Sub Numbers()
    Dim small As Integer
    Debug.Print "32767 + 1 = " & (32767 + 1) & ", a " & TypeName(32767 + 1)
    On Error Resume Next
    small = 32767 + 1
    Debug.Print "Stored in an Integer: error " & Err.Number & ", " & Err.Description
    On Error GoTo 0
End Sub

' ---------------------------------------------------------------------------
' 9. Where an error happened.
'
'    Visual Basic:      Debug.Print "Error in line " & Erl       (with numbered lines)
'
' Lines have no numbers of their own, and there is no Erl. Err.Line gives the
' line of the file.
' ---------------------------------------------------------------------------
Sub Sell(ByVal name As String, ByVal pieces As Long)
    Dim article As Article
    On Error GoTo Failed
    Set article = articles(name)
    If pieces > article.Stock Then Err.Raise vbObjectError + 1, "Stock", "Only " & article.Stock & " of " & name & " left"
    article.Stock = article.Stock - pieces
    Debug.Print "Sold " & pieces & " of " & name
    Exit Sub

Failed:
    Debug.Print "Not sold (" & Err.Description & "), found on line " & Err.Line & " of this file"
End Sub

' ---------------------------------------------------------------------------
' 10. Sub Main is called when the application that runs the script calls it.
'     There is no "startup object" to choose.
' ---------------------------------------------------------------------------
Sub Main()
    ReadStock
    PrintStock
    Debug.Print "Code " & Marked("A100")
    Numbers
    Sell "paint", 2
    Sell "glue", 1
End Sub

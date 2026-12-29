' Queue.bas: a shop with two tills, minute by minute. People arrive by chance,
' wait in one queue, and go to the till that is free.
Option Explicit

Const Minutes = 30

Class Customer
    Public Number As Long
    Public Arrived As Long          ' the minute of arriving
    Public Items As Long            ' each item takes a till one minute

    Public Sub New(ByVal minute As Long)
        ' Static: the variable keeps its value from one call to the next,
        ' and all customers share it. So each gets the next number.
        Static last As Long
        last = last + 1
        Number = last
        Arrived = minute
        Items = Int(Rnd * 4) + 1    ' 1 to 4
    End Sub
End Class

Class Till
    Public Name As String
    Public Served As Long           ' how many customers so far
    Public Busy As Long             ' minutes it was at work

    Private current As Customer     ' Nothing while the till is free
    Private left As Long            ' minutes the current customer still takes

    Public Sub New(ByVal name As String)
        Me.Name = name
    End Sub

    Public Property Get IsFree() As Boolean
        IsFree = current Is Nothing
    End Property

    Public Sub Take(ByVal who As Customer)
        Set current = who
        left = who.Items
    End Sub

    ' One minute of work. Says so when a customer is done.
    Public Sub Tick(ByVal minute As Long)
        If current Is Nothing Then Exit Sub
        Busy = Busy + 1
        left = left - 1
        If left = 0 Then
            Debug.Print Format(minute, "00") & "  " & Name & " has served customer " & current.Number
            Served = Served + 1
            Set current = Nothing
        End If
    End Sub
End Class

Sub Main()
    Dim waiting As New Collection       ' the queue: add at the end, take from the front
    Dim tills As New Collection
    Dim minute As Long, item, till As Till, who As Customer
    Dim waited As Long, started As Long, longest As Long

    ' A seed makes Rnd give the same numbers every time, so the shop has the same day twice.
    Randomize 7

    tills.Add New Till("Till A")
    tills.Add New Till("Till B")

    For minute = 1 To Minutes
        ' On average a customer every second minute.
        If Rnd < 0.5 Then
            Set who = New Customer(minute)
            waiting.Add who
            Debug.Print Format(minute, "00") & "  customer " & who.Number & " arrives with " & who.Items & IIf(who.Items = 1, " item", " items")
        End If

        For Each item In tills
            Set till = item
            If till.IsFree And waiting.Count > 0 Then
                Set who = waiting(1)
                waiting.Remove 1
                till.Take who
                waited = waited + (minute - who.Arrived)
                started = started + 1
            End If
            till.Tick minute
        Next

        If waiting.Count > longest Then longest = waiting.Count
    Next

    Debug.Print
    For Each item In tills
        ' With: the members of one object, written with a dot in front.
        With item
            Debug.Print .Name & ": " & .Served & " served, busy " & Format(.Busy / Minutes, "0%") & " of the time"
        End With
    Next
    Debug.Print "The queue was " & longest & " long at most, and " & waiting.Count & " still wait at closing time."
    Debug.Print "A customer waited " & Format(waited / started, "0.0") & " minutes on average."
End Sub

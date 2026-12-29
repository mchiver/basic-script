' WordCount.bas: counts the words of a text and prints the most frequent ones.
Option Explicit

Const Shown = 5             ' how many words the list has

Const Sample = "The quick brown fox jumps over the lazy dog. The dog sleeps; the fox does not. " & _
               "A quick fox is a happy fox, and a lazy dog is a happy dog."

' The text in small letters, with everything that is not a letter turned into a space.
Function Cleaned(ByVal text As String) As String
    Dim i As Long, letter As String, result As String
    text = LCase(text)
    For i = 1 To Len(text)
        letter = Mid(text, i, 1)
        If letter Like "[a-z]" Then
            result = result & letter
        Else
            result = result & " "
        End If
    Next
    Cleaned = result
End Function

' How often each word occurs: the word is the key, the count the item.
Function Counted(ByVal text As String) As Dictionary
    Dim counts As New Dictionary, word
    For Each word In Split(Cleaned(text), " ")
        ' Two spaces in a row give an empty word between them.
        If word <> "" Then counts(word) = counts(word) + 1
    Next
    Set Counted = counts
End Function

' Puts the words in order: the most frequent first, and those of equal count by the alphabet.
' The array is changed where it is, since arrays are passed by reference.
Sub Sort(words, ByVal counts As Dictionary)
    Dim i As Long, j As Long, held
    For i = LBound(words) + 1 To UBound(words)
        held = words(i)
        j = i - 1
        Do While j >= LBound(words)
            If Not Before(held, words(j), counts) Then Exit Do
            words(j + 1) = words(j)
            j = j - 1
        Loop
        words(j + 1) = held
    Next
End Sub

Function Before(ByVal first As String, ByVal second As String, ByVal counts As Dictionary) As Boolean
    If counts(first) <> counts(second) Then
        Before = counts(first) > counts(second)
    Else
        Before = first < second
    End If
End Function

Sub Main()
    Dim counts As Dictionary, words, i As Long, total As Long, word
    Set counts = Counted(Sample)
    words = counts.Keys
    Sort words, counts

    For Each word In words
        total = total + counts(word)
    Next
    Debug.Print total & " words, " & counts.Count & " different"

    For i = 0 To Shown - 1
        If i > UBound(words) Then Exit For
        Debug.Print Format(counts(words(i)), "0") & " x " & words(i)
    Next
End Sub

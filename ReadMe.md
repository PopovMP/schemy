# Minimal Scheme

A small Scheme interpreter written in TypeScript/JavaScript.

## Use on server

    npm install
    npm run build
    npm run test

Execute code:

```javascript
const { Schemy } = require('./assets/js/schemy.js')
const schemy = new Schemy()

const code = `(define a 5)
              (+ a a)`

const res = schemy.evaluate(code)
console.log(res) // -> 10
```

### Command line

Run a Scheme source file with Node:

```console
node schemy.js ./my/script.scm
```

The CLI writes `display` and `newline` output as the program runs. If the program's final
expression returns a value, that value is written after evaluation using Scheme notation.
After installing the package, the same entry point is available as `schemy ./my/script.scm`.

## Use in browser

```javascript
<script src="js/schemy.js"></script>
<script>
	const schemy = new Schemy()

	const code = `(define a 5)
	              (+ a a)`

	const res = schemy.evaluate(code)
	console.log(res) // -> 10
</script>
```

## Options

`schemy.evaluate(code, options, callback)` accepts an optional `options` object:

```javascript
const schemy = new Schemy()

const res = schemy.evaluate('(scale 5)', {
  libs: ['core-lib', 'ext-lib', 'list-lib', 'vector-lib', 'string-lib', 'char-lib', 'symbol-lib'],
  printer: (text) => console.log(text), // default: console.log
  extContext: { factor: 3 },
  extFunctions: {
    scale(n) {
      return n * this.factor
    }
  }
})
```

Available libraries: `core-lib`, `list-lib`, `vector-lib`, `string-lib`, `char-lib`, `symbol-lib`, `ext-lib` (functions passed via `extFunctions`).
If `callback` is provided, the result (or an error message) is passed to it instead of being returned.
The callback's second argument is `true` for evaluation errors and `false` for successful results.
Without a callback, evaluation errors are returned as a string starting with `Error:`.

Each `evaluate` call starts with a fresh top-level environment: definitions do not persist
between separate calls. Let bindings inside the code behave normally.

For project layout and interpreter internals, see [docs/DESIGN.md](docs/DESIGN.md).

### JavaScript value mapping

Scheme strings are returned as JS strings. Symbols and characters are tagged runtime objects
because JavaScript has no distinct equivalent:

```javascript
const { Schemy, SchemeSymbol, SchemeChar } = require('./assets/js/schemy.js')

const schemy = new Schemy()

schemy.evaluate('"hello"') // 'hello' (JS string)
schemy.evaluate("'hello") // SchemeSymbol { name: 'hello' }
schemy.evaluate('#\\a') // SchemeChar { codePoint: 97, value: 'a' }
schemy.evaluate("(symbol->string 'hello)") // 'hello'
```

The exported constructors `SchemeSymbol.intern(name)` and `new SchemeChar(codePoint)` can
be used by extension functions and JavaScript callers. Extension functions receive Scheme
values: JS strings for Scheme strings, and `SchemeSymbol` / `SchemeChar` objects for the
corresponding Scheme types.

## Syntax

```scheme
; Line comment

#| Range comment
   (can be nested) |#

#t                          ; boolean true
#f                          ; boolean false
42  -3.5  .5                ; numbers
1e3  -2.5E-2                ; scientific notation
#xFF  #b1010  #o17          ; radix numbers (hex, binary, octal)
"Hello\nworld"              ; strings (\a, \b, \t, \n, \r, \", \\, \|, \x<hex>; escapes)
#\a  #\space  #\newline    ; character literals
#\x41                       ; character by Unicode code point
|symbol with spaces|        ; escaped symbol literal
'()  (1 2 3)  [1 2 3]       ; lists, () [] {} are interchangeable
#(1 2 3)                    ; vector literal
'symbol  '(1 2 3)           ; quote abbreviation
`(a ,x ,@xs)                ; quasiquote, unquote, unquote-splicing abbreviations
(λ (x) x)                   ; alias for lambda
```

## Special forms

### Definitions and assignment

#### `define`

```scheme
(define a 5)
(define (add x y) (+ x y))
(define (all . args) args)   ; rest parameter
```

#### `define-values`

Binds multiple identifiers to values produced by `values`.

```scheme
(define-values (a b) (values 3 4))
(+ a b) ; => 7
```

#### `set!`

Assigns a new value to an existing identifier.

```scheme
(define a 1)
(set! a 2)
a ; => 2
```

### Procedures and values

#### `lambda`

Accepts zero or more bound parameters. A dotted parameter list or a single symbol binds a rest argument.

```scheme
(lambda (x y) (+ x y))
(lambda () 42)
(lambda (x . rest) rest)
```

#### `apply`

Calls a procedure with leading arguments followed by a final list of arguments.

```scheme
(apply + '(1 2 3))     ; => 6
(apply + 1 2 '(3 4))   ; => 10
```

#### `values`

Returns multiple values. Used with `define-values`, `let-values`, and `let*-values`.

```scheme
(define-values (a b) (values 1 2))
(values)          ; zero values
(values 1 2 3)    ; three values
```

#### `call-with-values`

Calls a producer procedure and passes the produced values to a consumer procedure.

```scheme
(call-with-values (lambda () (values 3 4)) +) ; => 7
```

### Conditionals

#### `if`

```scheme
(if (> 2 1) 'yes 'no)  ; => yes
(if #f 1)              ; => undefined
```

#### `cond`

Supports `=>` clauses, which pass the test value to the procedure.

```scheme
(cond
  ([< x 0] 'negative)
  ([= x 0] 'zero)
  ([else 'positive]))

(cond
  ([(assoc 'b '((a 1) (b 2))) => cadr]
   [else 'none])) ; => 2
```

#### `case`

Matches a key against lists of datums. `else` is the fallback clause.

```scheme
(case 2
  ((0 2 4 6 8) 'even)
  ((1 3 5 7 9) 'odd)
  (else 'unknown)) ; => even

(case 5
  ((1 2) 'small)
  ((5) => (lambda (x) (* x 2)))
  (else 'other)) ; => 10
```

#### `when` and `unless`

Evaluate the body only when the test is true (`when`) or false (`unless`).

```scheme
(when #t 1 2 3)  ; => 3
(when #f 5)      ; => undefined
(unless #f 1 2)  ; => 2
```

#### `and` and `or`

Short-circuit logical forms.

```scheme
(and 1 2 3)      ; => 3
(and 1 #f 3)     ; => #f
(or #f #f 7 8)   ; => 7
(or #f #f)       ; => #f
```

### Local bindings and iteration

#### `let`

Bindings are evaluated in the outer scope; the body sees all bindings.

```scheme
(let ([a 1] [b 2])
  (+ a b)) ; => 3
```

#### Named `let`

Creates a local procedure and calls it with the initial values.

```scheme
(let loop ([n 5] [acc 1])
  (if (= n 0)
      acc
      (loop (- n 1) (* acc n)))) ; => 120
```

#### `let*`

Bindings are evaluated sequentially, each seeing the previous ones.

```scheme
(let* ([a 5] [b (+ a 1)])
  (* a b)) ; => 30
```

#### `letrec` and `letrec*`

Define mutually recursive local bindings. `letrec*` evaluates and assigns each binding in order.

```scheme
(letrec ([even? (lambda (n) (if (= n 0) #t (odd? (- n 1))))]
         [odd?  (lambda (n) (if (= n 0) #f (even? (- n 1))))])
  (even? 10)) ; => #t

(letrec* ([x 1] [y (+ x 1)])
  y) ; => 2
```

#### `let-values` and `let*-values`

Bind multiple values. `let-values` evaluates all value expressions in the outer scope; `let*-values` lets each binding see the previous ones.

```scheme
(let-values ([(a b) (values 3 4)])
  (+ a b)) ; => 7

(let*-values ([(a) (values 1)]
              [(b) (values (+ a 1))])
  b) ; => 2
```

#### `do`

Iteration with local bindings, a test clause, and an optional body. Step expressions are evaluated simultaneously.

```scheme
(do ([i 1 (+ i 1)]
     [sum 0 (+ sum i)])
    ([> i 5] sum)) ; => 15
```

#### Tail calls

Calls in tail position are optimized, so tail-recursive procedures run in constant stack space.
Tail positions include the last expression of a procedure body, `begin`, `let`, `cond`, `case`,
`when`, `unless`, `and`, `or`, and the branches of `if`.

```scheme
(define (countdown n)
  (if (= n 0)
      'done
      (countdown (- n 1))))
(countdown 100000) ; => done
```

### Quoting, evaluation, and sequencing

#### `quote`

```scheme
(quote (1 2 3)) ; => (1 2 3)
'(1 2 3)        ; same as above
```

#### `quasiquote`

Allows unquoting and splicing inside a template.

```scheme
(define x 10)
`(a ,x ,@(list 1 2) b) ; => (a 10 1 2 b)
```

#### `begin`

Evaluates expressions in order and returns the last value.

```scheme
(begin
  (define a 1)
  (set! a (+ a 1))
  a) ; => 2
```

#### `eval`

Evaluates a parsed code tree at runtime.

```scheme
(eval '(+ 1 2)) ; => 3
```

#### `parse`

Parses Scheme source text into a code tree (used with `eval`).

```scheme
(eval (parse "(+ 1 2)")) ; => 3
```

### Input, output, and diagnostics

#### `display`

Prints a value using the configured printer.

```scheme
(display "Hello") ; prints: Hello
```

#### `newline`

Prints a line break.

```scheme
(newline)
```

#### `format`

Formats a string. `~S` replaces the next argument with its readable form (strings quoted, chars as `#\a`),
`~A` replaces it with its display form, `~%` inserts a newline, and `~~` inserts a literal `~`.
With `#t` as the first argument, it prints the result instead of returning it.

```scheme
(format "~S + ~S = ~S" 1 2 3) ; => "1 + 2 = 3"
(format "~A~%" 42)            ; => "42\n"
(format #t "value: ~S" 42)    ; prints: value: 42
```

#### `debug`

Prints the current environment and the next evaluated expression.

```scheme
(define a 1)
(debug)
(+ a 2)
```

#### `raise` and `error`

`raise` throws a value. `error` throws a formatted message.

```scheme
(raise "Something went wrong")
(error "Unexpected value:" 42) ; => "Unexpected value: 42"
```

### Libraries

#### `import`

Loads a library from a URL or local storage. The imported code is inserted in place of the
`import` form before evaluation, so its definitions are available to the following code.
Because loading is asynchronous, `import` requires calling `evaluate` with a callback:

```javascript
schemy.evaluate(`(import (my-lib https://example.com/my-lib.scm)) (my-func 1)`, {}, (result) => {
  console.log(result)
})
```

The URL can be written as a bare token or as a string literal:

```scheme
(import (my-lib https://example.com/my-lib.scm))
(import (my-lib "https://example.com/my-lib.scm"))
```

Fetched source text is cached in localStorage (or `./schemy-local-storage/storage.json` under
Node). Calling `import` without a callback returns an error.

## Standard procedures

### Core library (`core-lib`)

#### Type predicates

```scheme
(atom? 1)      ; => #t
(atom? '())    ; => #t
(boolean? #t)  ; => #t
(number? 3.14) ; => #t
(string? "hi") ; => #t
(symbol? 'hi) ; => #t
(char? #\a)   ; => #t
(null? '())    ; => #t
(pair? '(1))   ; => #t
(list? '())    ; => #t
(vector? '#(1 2)) ; => #t
```

#### Arithmetic

```scheme
(+ 1 2 3)    ; => 6
(- 5 2)      ; => 3
(* 2 3 4)    ; => 24
(/ 8 2)      ; => 4
(modulo 7 3) ; => 1
(quotient 7 2)  ; => 3
(remainder 7 2) ; => 1
(zero? 0)       ; => #t
(even? 4)       ; => #t
(odd? 3)        ; => #t
(positive? 1)   ; => #t
(negative? -1)  ; => #t
(abs -5)        ; => 5
(min 3 1 2)     ; => 1
(max 3 1 2)     ; => 3
(expt 2 10)     ; => 1024
(sqrt 9)        ; => 3
```

#### Numeric comparisons

```scheme
(= 2 2)    ; => #t
(!= 2 3)   ; => #t
(> 3 2)    ; => #t
(>= 3 3)   ; => #t
(< 2 3)    ; => #t
(<= 3 3)   ; => #t
```

#### Equality and logic

```scheme
(eq? 'a 'a)            ; => #t
(eqv? #\a #\a)         ; => #t
(equal? '(1 2) '(1 2)) ; => #t
(not #f)               ; => #t
```

#### Procedures

```scheme
(procedure? +)              ; => #t
(procedure? (lambda () 1))  ; => #t
(procedure? 5)              ; => #f

(call-with-values (lambda () (values 3 4)) +) ; => 7
```

### List library (`list-lib`)

#### Construction and access

```scheme
(list 1 2 3)            ; => (1 2 3)
(cons 1 '(2 3))         ; => (1 2 3)
(car '(1 2 3))          ; => 1
(cdr '(1 2 3))          ; => (2 3)
```

#### Composed accessors

```scheme
(caar '((1 2) 3))        ; => 1
(cadr '(1 2 3))          ; => 2
(cdar '((1 2) 3))        ; => (2)
(cddr '(1 2 3 4))        ; => (3 4)
(caddr '(1 2 3))         ; => 3
(cadddr '(1 2 3 4))      ; => 4
(caddddr '(1 2 3 4 5))   ; => 5
```

#### List operations

```scheme
(append '(1 2) '(3 4))   ; => (1 2 3 4)
(length '(1 2 3))        ; => 3
(reverse '(1 2 3))       ; => (3 2 1)
(list-ref '(a b c) 1)    ; => b
(list-tail '(1 2 3 4) 2) ; => (3 4)
(make-list 3 'x)         ; => (x x x)
(list-copy '(1 2 3))     ; => (1 2 3)
(last '(1 2 3))          ; => 3
(take '(1 2 3) 2)        ; => (1 2)
(drop '(1 2 3) 1)        ; => (2 3)
(map (lambda (x) (* x 2)) '(1 2 3)) ; => (2 4 6)
(map + '(1 2) '(10 20))             ; => (11 22)
(filter odd? '(1 2 3 4))            ; => (1 3)
(for-each display '(1 2 3))         ; prints 123
(member 2 '(1 2 3))                 ; => (2 3)
(memq 'b '(a b c))                  ; => (b c)
(assoc 'b '((a 1) (b 2)))           ; => (b 2)
(assq 'b '((a 1) (b 2)))            ; => (b 2)
```

### Vector library (`vector-lib`)

Vectors are fixed-length mutable sequences. Vector literals are written `#(...)` and are
printed in the same notation. `make-vector` fills with an unspecified value when `fill`
is omitted.

#### Construction and access

```scheme
(vector 1 2 3)               ; => #(1 2 3)
'#(1 2 3)                    ; => #(1 2 3)
(make-vector 3 'x)           ; => #(x x x)
(make-vector 2)              ; => #(#<unspecified> #<unspecified>)
(vector-length '#(1 2 3))    ; => 3
(vector-ref '#(a b c) 1)     ; => b
(let ((v (vector 1 2 3)))
  (vector-set! v 1 9)
  v)                         ; => #(1 9 3)
```

#### Conversion

```scheme
(vector->list '#(1 2 3))           ; => (1 2 3)
(vector->list '#(1 2 3 4) 1 3)     ; => (2 3)
(list->vector '(1 2 3))            ; => #(1 2 3)
(vector->string '#(#\a #\b #\c))   ; => "abc"
(vector->string '#(#\a #\b #\c) 1) ; => "bc"
(string->vector "abc")             ; => #(#\a #\b #\c)
(string->vector "abc" 1 2)         ; => #(#\b)
```

#### Copying and filling

```scheme
(vector-copy '#(1 2 3 4) 1 3)         ; => #(2 3)
(vector-append '#(1 2) '#(3 4))       ; => #(1 2 3 4)
(let ((v (vector 1 2 3 4)))
  (vector-copy! v 1 '#(8 9))
  v)                                  ; => #(1 8 9 4)
(let ((v (vector 1 2 3 4)))
  (vector-fill! v 0 1 3)
  v)                                  ; => #(1 0 0 4)
```

#### Iteration

```scheme
(vector-map (lambda (x) (* x 2)) '#(1 2 3)) ; => #(2 4 6)
(vector-map + '#(1 2) '#(10 20))            ; => #(11 22)
(vector-for-each display '#(1 2 3))         ; prints 123
(let ((acc '()))
  (vector-for-each (lambda (x) (set! acc (cons x acc))) '#(1 2 3))
  (reverse acc))                            ; => (1 2 3)
```

### String library (`string-lib`)

String procedures use Unicode code-point indexing. Strings are immutable.

```scheme
(string #\h #\e #\l #\l #\o)        ; => "hello"
(make-string 3 #\x)                 ; => "xxx"
(string-append "Hello" " " "world") ; => "Hello world"
(string-length "hé😀")              ; => 3
(string->number "42")               ; => 42
(string->number "abc")              ; => #f
(string->number "ff" 16)            ; => 255
(number->string 255 16)             ; => "ff"
(string->uppercase "Hello")         ; => "HELLO"
(string-upcase "Hello")             ; => "HELLO"
(string->downcase "Hello")          ; => "hello"
(string-downcase "Hello")           ; => "hello"
(substring "hello" 1 4)             ; => "ell"
(string-ref "hello" 1)              ; => #\e
(string->list "abc")                ; => (#\a #\b #\c)
(list->string '(#\a #\b #\c))       ; => "abc"
(string=? "a" "a")                  ; => #t
(string<? "a" "b")                  ; => #t
(string>? "b" "a")                  ; => #t
(string<=? "a" "a")                 ; => #t
(string>=? "a" "a")                 ; => #t
(string-ci=? "Hello" "hello")       ; => #t
(string-split "a,b,c" ",")          ; => ("a" "b" "c")
(string-join '("a" "b" "c") "-")    ; => "a-b-c"
(string-trim "  hi  ")              ; => "hi"
(starts-with? "hello" "he")         ; => #t
(ends-with? "hello" "lo")           ; => #t
```

### Character library (`char-lib`)

```scheme
(char=? #\a #\a)                  ; => #t
(char<? #\a #\b)                  ; => #t
(char>? #\b #\a)                  ; => #t
(char<=? #\a #\a)                 ; => #t
(char>=? #\a #\a)                 ; => #t
(char-ci=? #\A #\a)               ; => #t
(char-ci<? #\A #\b)               ; => #t
(char-ci>? #\b #\A)               ; => #t
(char->integer #\A)               ; => 65
(integer->char 66)                ; => #\B
(char->string #\a)                ; => "a"
(char-upcase #\a)                 ; => #\A
(char-downcase #\A)               ; => #\a
(char-alphabetic? #\a)            ; => #t
(char-numeric? #\1)               ; => #t
(char-whitespace? #\space)        ; => #t
(char-upper-case? #\A)            ; => #t
(char-lower-case? #\a)            ; => #t
```

### Symbol library (`symbol-lib`)

```scheme
(symbol=? 'a 'a)                   ; => #t
(symbol=? 'a 'b)                   ; => #f
(symbol->string 'hello)            ; => "hello"
(string->symbol "hello")           ; => hello
(eq? (string->symbol "abc") 'abc)  ; => #t
```

### Extension library (`ext-lib`)

Exposes JavaScript functions passed via the `extFunctions` option. Scheme strings are
passed as JS strings; symbols and characters are passed as `SchemeSymbol` and `SchemeChar`
objects.

```javascript
const schemy = new Schemy()
const result = schemy.evaluate('(scale 5)', {
  extContext: { factor: 3 },
  extFunctions: {
    scale: function (n) {
      return n * this.factor
    }
  }
})
// result => 15
```

## Data types

### Symbol

Interned symbol value. Printed readably, with `|...|` escaping when needed.

```scheme
'symbol
'|symbol with spaces|
(string->symbol "hello")
```

### Number

```scheme
1 3.14 +42.5 -22.5
```

### Boolean

```scheme
#t #f
```

### Lambda

```scheme
(lambda () expr)
(lambda (p1 p2 ... pn) expr)
```

### List

```scheme
'()
(list)

'(1 2 3)
(list 1 2 3)
(cons 1 (cons 2 (cons 3 '())))
```

### Vector

Fixed-length mutable sequence. Vectors are written with `#(...)` and are a distinct type
from lists.

```scheme
'#(1 2 3)
(vector 1 2 3)
(make-vector 3 0)
```

### String

Immutable sequence of Unicode characters.

```scheme
"Hello world!"
(string #\H #\i)
```

### Character

A single Unicode code point.

```scheme
#\a
#\space
#\newline
#\x41
(integer->char 65)
```

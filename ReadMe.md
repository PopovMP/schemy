# Minimal Scheme

A small Scheme interpreter written in TypeScript/JavaScript.

## Use on server

    npm install
    npm run build
    npm run test

Execute code:

```javascript
const Schemy = require('../bin/schemy.js').Schemy
const schemy = new Schemy()

const code = `(define a 5)
              (+ a a)`

const res = schemy.evaluate(code)
console.log(res) // -> 10
```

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
  libs: ['core-lib', 'ext-lib', 'list-lib', 'string-lib'],
  printer: (text) => console.log(text), // default: console.log
  extContext: { factor: 3 },
  extFunctions: {
    scale(n) {
      return n * this.factor
    }
  }
})
```

Available libraries: `core-lib`, `list-lib`, `string-lib`, `ext-lib` (functions passed via `extFunctions`).
If `callback` is provided, the result (or an error message) is passed to it instead of being returned.

## Syntax

```scheme
; Line comment

#| Range comment
   (can be nested) |#

#t                          ; boolean true
#f                          ; boolean false
42  -3.5  .5                ; numbers
"Hello\nworld"              ; strings (\n, \t, \r, "" escapes)
'()  (1 2 3)  [1 2 3]       ; lists, () [] {} are interchangeable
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

Calls a procedure with a list of arguments.

```scheme
(apply + '(1 2 3)) ; => 6
```

#### `values`

Returns multiple values. Used with `define-values`, `let-values`, and `let*-values`.

```scheme
(define-values (a b) (values 1 2))
(values)          ; zero values
(values 1 2 3)    ; three values
```

### Conditionals

#### `if`

```scheme
(if (> 2 1) 'yes 'no)  ; => yes
(if #f 1)              ; => undefined
```

#### `cond`

```scheme
(cond
  ([< x 0] 'negative)
  ([= x 0] 'zero)
  ([else 'positive]))
```

#### `case`

Matches a key against lists of datums. `else` is the fallback clause.

```scheme
(case 2
  ((0 2 4 6 8) 'even)
  ((1 3 5 7 9) 'odd)
  (else 'unknown)) ; => even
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

Formats a string. Each `~` placeholder is replaced by the next argument. With `#t` as the first argument, it prints the result instead of returning it.

```scheme
(format "~S + ~S = ~S" 1 2 3) ; => "1 + 2 = 3"
(format #t "value: ~S" 42)    ; prints: value: 42
```

#### `debug`

Prints the current environment and the next evaluated expression.

```scheme
(define a 1)
(debug)
(+ a 2)
```

#### `raise`

Raises an error with the given value.

```scheme
(raise "Something went wrong")
```

### Libraries

#### `import`

Loads a library from a URL or local storage (when evaluation is invoked with a callback).

```scheme
(import (my-lib https://example.com/my-lib.scm))
```

## Standard procedures

### Core library (`core-lib`)

#### Type predicates

```scheme
(atom? 1)      ; => #t
(atom? '())    ; => #t
(boolean? #t)  ; => #t
(number? 3.14) ; => #t
(string? "hi") ; => #t
(null? '())    ; => #t
(pair? '(1))   ; => #t
(list? '())    ; => #t
```

#### Arithmetic

```scheme
(+ 1 2 3)  ; => 6
(- 5 2)    ; => 3
(* 2 3 4)  ; => 24
(/ 8 2)    ; => 4
(modulo 7 3) ; => 1
(zero? 0)    ; => #t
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
(equal? '(1 2) '(1 2)) ; => #t
(not #f)               ; => #t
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
(map (lambda (x) (* x 2)) '(1 2 3)) ; => (2 4 6)
```

### String library (`string-lib`)

```scheme
(string "hello")                    ; => "hello"
(string-append "Hello" " " "world") ; => "Hello world"
(string-length "hello")             ; => 5
(string->number "42")               ; => 42
(string->uppercase "Hello")         ; => "HELLO"
(string->downcase "Hello")          ; => "hello"
```

### Extension library (`ext-lib`)

Exposes JavaScript functions passed via the `extFunctions` option.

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

```scheme
'symbol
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

### String

```scheme
"Hello world!"
```

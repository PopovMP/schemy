'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy, SchemeVector, SchemeChar, Printer } = require('../assets/js/schemy.js')

const schemy = new Schemy()
const vec = (...items) => new SchemeVector(items)
const chr = (text) => new SchemeChar(text.codePointAt(0))

describe('vector lib', function () {
  describe('(vector? obj)', function () {
    it('is true for vectors and false for other values', function () {
      assert.strictEqual(schemy.evaluate(`(vector? '#(1 2))`), true)
      assert.strictEqual(schemy.evaluate('(vector? (vector))'), true)
      assert.strictEqual(schemy.evaluate(`(vector? '(1 2))`), false)
      assert.strictEqual(schemy.evaluate(`(vector? '())`), false)
      assert.strictEqual(schemy.evaluate('(vector? "abc")'), false)
      assert.strictEqual(schemy.evaluate('(vector? 1)'), false)
      assert.strictEqual(schemy.evaluate('(vector? #f)'), false)
    })
  })

  describe('(vector obj ...)', function () {
    it('creates an empty vector', function () {
      assert.deepStrictEqual(schemy.evaluate('(vector)'), vec())
    })

    it('creates a vector from its arguments', function () {
      assert.deepStrictEqual(schemy.evaluate('(vector 1 2 3)'), vec(1, 2, 3))
    })

    it('evaluates its arguments', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector (+ 1 2) 'a (vector 4))`), vec(3, schemy.evaluate(`'a`), vec(4)))
    })
  })

  describe('vector literals', function () {
    it('quotes a vector literal', function () {
      assert.deepStrictEqual(schemy.evaluate(`'#(1 2 3)`), vec(1, 2, 3))
    })

    it('quotes an empty vector literal', function () {
      assert.deepStrictEqual(schemy.evaluate(`'#()`), vec())
    })

    it('quotes nested vector literals', function () {
      assert.deepStrictEqual(schemy.evaluate(`'#(1 #(2 3) (4 5))`), vec(1, vec(2, 3), [4, 5]))
    })

    it('evaluates an unquoted vector literal to itself', function () {
      assert.deepStrictEqual(schemy.evaluate('#(1 (+ 2 3))'), schemy.evaluate(`'#(1 (+ 2 3))`))
    })
  })

  describe('(make-vector k [fill])', function () {
    it('creates a vector of the given length filled with the fill value', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`(make-vector 3 'x)`),
        vec(schemy.evaluate(`'x`), schemy.evaluate(`'x`), schemy.evaluate(`'x`))
      )
    })

    it('creates a vector of unspecified values when fill is omitted', function () {
      assert.deepStrictEqual(schemy.evaluate('(make-vector 2)'), vec(null, null))
      assert.strictEqual(Printer.write(schemy.evaluate('(make-vector 1)')), '#(#<unspecified>)')
    })

    it('creates an empty vector for size 0', function () {
      assert.deepStrictEqual(schemy.evaluate('(make-vector 0 1)'), vec())
    })

    it('rejects a negative or non-integer size', function () {
      assert.strictEqual(
        schemy.evaluate('(make-vector -1 0)'),
        "Error: 'make-vector' requires a non-negative integer size. Given: -1"
      )
      assert.strictEqual(
        schemy.evaluate('(make-vector 1.5 0)'),
        "Error: 'make-vector' requires a non-negative integer size. Given: 1.5"
      )
    })
  })

  describe('(vector-length vector)', function () {
    it('returns the number of elements', function () {
      assert.strictEqual(schemy.evaluate(`(vector-length '#(1 2 3))`), 3)
      assert.strictEqual(schemy.evaluate('(vector-length (vector))'), 0)
    })

    it('requires a vector', function () {
      assert.strictEqual(
        schemy.evaluate(`(vector-length '(1 2))`),
        "Error: 'vector-length' requires vector. Given: list (1 2)"
      )
    })
  })

  describe('(vector-ref vector k)', function () {
    it('returns the element at the index', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector-ref '#(a b c) 1)`), schemy.evaluate(`'b`))
      assert.strictEqual(schemy.evaluate(`(vector-ref '#(10 20 30) 0)`), 10)
      assert.strictEqual(schemy.evaluate(`(vector-ref '#(10 20 30) 2)`), 30)
    })

    it('rejects an index out of range', function () {
      assert.strictEqual(schemy.evaluate(`(vector-ref '#(1 2) 2)`), "Error in 'vector-ref': Index out of range: 2")
      assert.strictEqual(schemy.evaluate(`(vector-ref '#(1 2) -1)`), "Error in 'vector-ref': Index out of range: -1")
      assert.strictEqual(schemy.evaluate(`(vector-ref '#() 0)`), "Error in 'vector-ref': Index out of range: 0")
    })
  })

  describe('(vector-set! vector k obj)', function () {
    it('replaces the element at the index', function () {
      assert.deepStrictEqual(schemy.evaluate(`(let ((v (vector 1 2 3))) (vector-set! v 1 9) v)`), vec(1, 9, 3))
    })

    it('mutates the vector in place', function () {
      assert.strictEqual(
        schemy.evaluate(`(let ((v (vector 1 2))) (let ((w v)) (vector-set! w 0 9) (vector-ref v 0)))`),
        9
      )
    })

    it('returns an unspecified value', function () {
      assert.strictEqual(schemy.evaluate(`(let ((v (vector 1 2))) (vector-set! v 0 9))`), undefined)
    })

    it('rejects an index out of range', function () {
      assert.strictEqual(
        schemy.evaluate('(let ((v (vector 1 2))) (vector-set! v 5 0))'),
        "Error in 'vector-set!': Index out of range: 5"
      )
    })
  })

  describe('(vector->list vector [start [end]])', function () {
    it('converts the whole vector to a list', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector->list '#(1 2 3))`), [1, 2, 3])
    })

    it('converts a range', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector->list '#(1 2 3 4) 1)`), [2, 3, 4])
      assert.deepStrictEqual(schemy.evaluate(`(vector->list '#(1 2 3 4) 1 3)`), [2, 3])
      assert.deepStrictEqual(schemy.evaluate(`(vector->list '#(1 2 3 4) 2 2)`), [])
    })

    it('returns a fresh list', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`(let ((v (vector 1 2))) (let ((l (vector->list v))) (vector-set! v 0 9) l))`),
        [1, 2]
      )
    })

    it('rejects an invalid range', function () {
      assert.strictEqual(
        schemy.evaluate(`(vector->list '#(1 2) 0 3)`),
        "Error in 'vector->list': Index out of range: 3"
      )
      assert.strictEqual(
        schemy.evaluate(`(vector->list '#(1 2) 2 1)`),
        "Error in 'vector->list': Index out of range: 2 1"
      )
    })
  })

  describe('(list->vector list)', function () {
    it('converts a list to a vector', function () {
      assert.deepStrictEqual(schemy.evaluate(`(list->vector '(1 2 3))`), vec(1, 2, 3))
      assert.deepStrictEqual(schemy.evaluate(`(list->vector '())`), vec())
    })

    it('requires a list', function () {
      assert.strictEqual(
        schemy.evaluate(`(list->vector '#(1 2))`),
        "Error: 'list->vector' requires list. Given: vector #(1 2)"
      )
    })
  })

  describe('(vector->string vector [start [end]]) and (string->vector string [start [end]])', function () {
    it('converts between strings and char vectors', function () {
      assert.deepStrictEqual(schemy.evaluate('(string->vector "abc")'), vec(chr('a'), chr('b'), chr('c')))
      assert.strictEqual(schemy.evaluate(`(vector->string '#(#\\a #\\b #\\c))`), 'abc')
    })

    it('supports ranges', function () {
      assert.deepStrictEqual(schemy.evaluate('(string->vector "abcde" 1 4)'), vec(chr('b'), chr('c'), chr('d')))
      assert.strictEqual(schemy.evaluate(`(vector->string '#(#\\a #\\b #\\c #\\d) 1 3)`), 'bc')
    })

    it('indexes strings by Unicode code point', function () {
      assert.deepStrictEqual(schemy.evaluate('(string->vector "hé😀" 2)'), vec(chr('😀')))
      assert.strictEqual(schemy.evaluate('(vector->string (string->vector "hé😀"))'), 'hé😀')
    })

    it('rejects non-character vector elements', function () {
      assert.strictEqual(
        schemy.evaluate(`(vector->string '#(#\\a 1))`),
        "Error: 'vector->string' requires a vector of chars. Given: number 1"
      )
    })
  })

  describe('(vector-copy vector [start [end]])', function () {
    it('returns an independent copy', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`(let ((v (vector 1 2 3))) (let ((w (vector-copy v))) (vector-set! w 0 9) (list v w)))`),
        [vec(1, 2, 3), vec(9, 2, 3)]
      )
    })

    it('copies a range', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector-copy '#(1 2 3 4) 1 3)`), vec(2, 3))
      assert.deepStrictEqual(schemy.evaluate(`(vector-copy '#(1 2 3 4) 2)`), vec(3, 4))
    })
  })

  describe('(vector-copy! to at from [start [end]])', function () {
    it('copies a range into the destination vector', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`(let ((to (vector 0 0 0 0))) (vector-copy! to 1 (vector 1 2 3 4) 1 3) to)`),
        vec(0, 2, 3, 0)
      )
    })

    it('copies within the same vector when ranges overlap', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`(let ((v (vector 1 2 3 4 5))) (vector-copy! v 1 v 0 3) v)`),
        vec(1, 1, 2, 3, 5)
      )
      assert.deepStrictEqual(
        schemy.evaluate(`(let ((v (vector 1 2 3 4 5))) (vector-copy! v 0 v 2 4) v)`),
        vec(3, 4, 3, 4, 5)
      )
    })

    it('allows copying zero elements at the end of the destination', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`(let ((to (vector 1 2))) (vector-copy! to 2 (vector 3 4) 0 0) to)`),
        vec(1, 2)
      )
    })

    it('returns an unspecified value', function () {
      assert.strictEqual(schemy.evaluate('(let ((to (vector 1 2))) (vector-copy! to 0 (vector 3 4)))'), undefined)
    })

    it('rejects a destination index out of range', function () {
      assert.strictEqual(
        schemy.evaluate('(let ((to (vector 1 2))) (vector-copy! to 1 (vector 3 4)))'),
        "Error in 'vector-copy!': Index out of range: 1 2"
      )
      assert.strictEqual(
        schemy.evaluate('(let ((to (vector 1 2))) (vector-copy! to 3 (vector 3 4)))'),
        "Error in 'vector-copy!': Index out of range: 3"
      )
    })
  })

  describe('(vector-append vector ...)', function () {
    it('concatenates vectors', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector-append '#(1 2) '#() '#(3 4))`), vec(1, 2, 3, 4))
    })

    it('returns an empty vector when called without arguments', function () {
      assert.deepStrictEqual(schemy.evaluate('(vector-append)'), vec())
    })

    it('returns a fresh vector', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`(let ((v (vector 1 2))) (let ((w (vector-append v))) (vector-set! w 0 9) (list v w)))`),
        [vec(1, 2), vec(9, 2)]
      )
    })
  })

  describe('(vector-fill! vector fill [start [end]])', function () {
    it('fills the whole vector', function () {
      assert.deepStrictEqual(schemy.evaluate(`(let ((v (vector 1 2 3))) (vector-fill! v 0) v)`), vec(0, 0, 0))
    })

    it('fills a range', function () {
      assert.deepStrictEqual(schemy.evaluate(`(let ((v (vector 1 2 3 4))) (vector-fill! v 0 1 3) v)`), vec(1, 0, 0, 4))
    })

    it('returns an unspecified value', function () {
      assert.strictEqual(schemy.evaluate('(let ((v (vector 1 2))) (vector-fill! v 0))'), undefined)
    })

    it('rejects an invalid range', function () {
      assert.strictEqual(
        schemy.evaluate('(let ((v (vector 1 2))) (vector-fill! v 0 2 1))'),
        "Error in 'vector-fill!': Index out of range: 2 1"
      )
    })
  })

  describe('(vector-map proc vector1 vector2 ...)', function () {
    it('maps a procedure over the vector', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector-map (lambda (x) (* x 2)) '#(1 2 3))`), vec(2, 4, 6))
    })

    it('maps a procedure over several vectors', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector-map + '#(1 2) '#(10 20))`), vec(11, 22))
    })

    it('returns an empty vector for an empty input', function () {
      assert.deepStrictEqual(schemy.evaluate(`(vector-map (lambda (x) x) '#())`), vec())
    })

    it('requires vectors of equal length', function () {
      assert.strictEqual(
        schemy.evaluate(`(vector-map + '#(1 2) '#(1))`),
        "Error: 'vector-map' requires vectors of equal length."
      )
    })

    it('requires at least one vector', function () {
      assert.strictEqual(
        schemy.evaluate('(vector-map +)'),
        "Error: 'vector-map' requires at least 2 arguments. Given: 1 argument"
      )
    })

    it('returns closures that keep their captured scope', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
          (define fs (vector-map (lambda (x) (lambda () x)) '#(1 2 3)))
          (list ((vector-ref fs 0)) ((vector-ref fs 1)) ((vector-ref fs 2)))
        `),
        [1, 2, 3]
      )
    })

    it('evaluates the procedure expression once', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
          (define calls 0)
          (define make-proc (lambda () (begin (set! calls (+ calls 1)) (lambda (x) (* x 2)))))
          (define mapped (vector-map (make-proc) '#(1 2 3)))
          (list calls (vector-ref mapped 0) (vector-ref mapped 2))
        `),
        [1, 2, 6]
      )
    })
  })

  describe('(vector-for-each proc vector1 vector2 ...)', function () {
    it('applies a procedure for its side effects in order', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
          (let ((acc '()))
            (vector-for-each (lambda (x) (set! acc (cons x acc))) '#(1 2 3))
            (reverse acc))
        `),
        [1, 2, 3]
      )
    })

    it('iterates over several vectors', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
          (let ((acc '()))
            (vector-for-each (lambda (a b) (set! acc (cons (+ a b) acc))) '#(1 2) '#(10 20))
            (reverse acc))
        `),
        [11, 22]
      )
    })

    it('requires vectors of equal length', function () {
      assert.strictEqual(
        schemy.evaluate(`(vector-for-each + '#(1 2) '#(1))`),
        "Error: 'vector-for-each' requires vectors of equal length."
      )
    })
  })

  describe('equality', function () {
    it('equal? compares vectors element-wise', function () {
      assert.strictEqual(schemy.evaluate(`(equal? '#(1 2 3) '#(1 2 3))`), true)
      assert.strictEqual(schemy.evaluate(`(equal? '#(1 #(2 3)) (vector 1 (vector 2 3)))`), true)
      assert.strictEqual(schemy.evaluate(`(equal? '#(1 2) '#(1 3))`), false)
      assert.strictEqual(schemy.evaluate(`(equal? '#(1 2) '#(1 2 3))`), false)
    })

    it('equal? does not equate vectors with lists', function () {
      assert.strictEqual(schemy.evaluate(`(equal? '#(1 2) '(1 2))`), false)
      assert.strictEqual(schemy.evaluate(`(equal? '(1 2) '#(1 2))`), false)
    })

    it('eq? compares vectors by identity', function () {
      assert.strictEqual(schemy.evaluate(`(let ((v (vector 1 2))) (eq? v v))`), true)
      assert.strictEqual(schemy.evaluate(`(eq? (vector 1 2) (vector 1 2))`), false)
      assert.strictEqual(schemy.evaluate(`(eq? '#(1 2) '#(1 2))`), false)
    })
  })

  describe('quasiquote', function () {
    it('unquotes inside a vector literal', function () {
      assert.deepStrictEqual(schemy.evaluate('(define x 10) `#(1 ,x ,(+ x 1))'), vec(1, 10, 11))
    })

    it('splices a list inside a vector literal', function () {
      assert.deepStrictEqual(schemy.evaluate('`#(1 ,@(list 2 3) 4)'), vec(1, 2, 3, 4))
    })

    it('supports nested vectors', function () {
      assert.deepStrictEqual(schemy.evaluate('(define x 2) `#(1 #(,x ,@(list x 3)))'), vec(1, vec(2, 2, 3)))
    })
  })
})

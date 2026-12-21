'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('scope', function () {
  it('function accesses vars defined before the function definition', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (define a 1)
            (define fun
                 (lambda () a))
            (fun)               `),
      1
    )
  })

  it('function accesses vars defined after the function definition but before the call', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (define fun
                 (lambda () a))
            (define a 1)
            (fun)                `),
      1
    )
  })

  it("The vars defined in the function body doesn't override vars defined before the function", function () {
    assert.strictEqual(
      schemy.evaluate(`
            (define a 1)
            (define fun
                (lambda ()
                    (begin
                        (define a 2)
                        (define b a))))
            (fun) 
            a                    `),
      1
    )
  })
})

describe('scope and closures', function () {
  it('let returns a closure with its bindings', function () {
    assert.strictEqual(schemy.evaluate('((let ([a 1]) (lambda () a)))'), 1)
  })

  it('keeps let bindings for closures nested in a list', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define pair (let ([a 4]) (list (lambda () a) (lambda (x) (+ a x)))))
        (list ((car pair)) ((cadr pair) 3))
      `),
      [4, 7]
    )
  })

  it('keeps function parameters for closures nested in data', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define (make x)
          (vector (list (lambda () x)) (lambda () (+ x 1))))
        (define data (make 10))
        (list ((car (vector-ref data 0))) ((vector-ref data 1)))
      `),
      [10, 11]
    )
  })

  it('keeps letrec bindings for closures returned inside a list', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define pair
          (letrec ([even? (lambda (n) (if (= n 0) #t (odd? (- n 1))))]
                   [odd?  (lambda (n) (if (= n 0) #f (even? (- n 1))))])
            (list even? odd?)))
        (list ((car pair) 6) ((cadr pair) 6))
      `),
      [true, false]
    )
  })

  it('keeps do bindings for closures nested in a list', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define fs (do ([i 0 (+ i 1)])
                       ((= i 2) (list (lambda () i) (lambda () (+ i 1))))))
        (list ((car fs)) ((cadr fs)))
      `),
      [2, 3]
    )
  })

  it('does not leak let bindings into the outer scope', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define f (car (let ([a 1]) (list (lambda () a)))))
        a
      `),
      'Error: Unbound identifier: a'
    )
    assert.strictEqual(
      schemy.evaluate(`
        (let ([x 1]) (lambda () x))
        (define x 2)
        x
      `),
      2
    )
  })

  it('let-values returns a closure with its bindings', function () {
    assert.strictEqual(schemy.evaluate('((let-values ([(a b) (values 2 3)]) (lambda () (+ a b))))'), 5)
  })

  it('cond returns a closure with its scope', function () {
    assert.strictEqual(schemy.evaluate('((cond [#t (define a 6) (lambda () a)]))'), 6)
  })

  it('case returns a closure with its scope', function () {
    assert.strictEqual(schemy.evaluate('((case 1 ((1) (define a 7) (lambda () a))))'), 7)
  })

  it('do returns a closure with its bindings', function () {
    assert.strictEqual(schemy.evaluate('((do ([a 5]) ((= a 5) (lambda () a))))'), 5)
  })

  it('local procedure shadows a library procedure', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define (car x) 99)
        (car '(1 2))
      `),
      99
    )
  })

  it('let binding shadows a library procedure', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (let ([+ (lambda (a b) (* a b))])
          (+ 3 4))
      `),
      12
    )
  })

  it('library procedure is restored after the local scope', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (let ([+ (lambda (a b) (* a b))])
          (+ 3 4))
        (+ 3 4)
      `),
      7
    )
  })

  it('variable alias to another closure', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define f (lambda (x) x))
        (define g f)
        (g 5)
      `),
      5
    )
  })

  it('quoted symbol is data, not a procedure alias', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define f (lambda (x) x))
        (define g 'f)
        (g 5)
      `),
      'Error: Improper function application. Given: f'
    )
  })

  it('self referencing quoted symbol is not a procedure', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define a 'a)
        (a)
      `),
      'Error: Improper function application. Given: a'
    )
  })
})

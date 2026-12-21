'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()
const DEEP = 10000

describe('tail-call optimization', function () {
  it('runs deep tail recursion without stack overflow', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define (sum n acc)
          (if (= n 0)
              acc
              (sum (- n 1) (+ acc n))))
        (sum ${DEEP} 0)
      `),
      (DEEP * (DEEP + 1)) / 2
    )
  })

  it('runs mutual tail recursion without stack overflow', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define (my-even? n) (if (= n 0) #t (my-odd? (- n 1))))
        (define (my-odd? n) (if (= n 0) #f (my-even? (- n 1))))
        (list (my-even? ${DEEP}) (my-odd? ${DEEP}))
      `),
      [true, false]
    )
  })

  it('optimizes tail positions in begin, let, cond and case', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define (count n)
          (cond
            [(= n 0) 0]
            [else
              (let ([next (- n 1)])
                (begin
                  (case next
                    [(0) 'zero]
                    [else 'other])
                  (count next)))]))
        (count ${DEEP})
      `),
      0
    )
  })

  it('optimizes tail positions in and, or, when, unless and apply', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define (loop n acc)
          (if (= n 0)
              acc
              (apply loop (list (- n 1) (+ acc n)))))
        (loop ${DEEP} 0)
      `),
      (DEEP * (DEEP + 1)) / 2
    )

    assert.strictEqual(
      schemy.evaluate(`
        (define (logic n)
          (when #t
            (unless #f
              (and #t (or #f (if (= n 0) 42 (logic (- n 1))))))))
        (logic ${DEEP})
      `),
      42
    )
  })

  it('optimizes named let and preserves closures returned from tail frames', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (let loop ([n ${DEEP}] [acc 0])
          (if (= n 0)
              acc
              (loop (- n 1) (+ acc n))))
      `),
      (DEEP * (DEEP + 1)) / 2
    )

    assert.strictEqual(
      schemy.evaluate(`
        (define (make-adder n)
          (if (= n 0)
              (begin
                (define base 42)
                (lambda (x) (+ base x)))
              (make-adder (- n 1))))
        ((make-adder ${DEEP}) 8)
      `),
      50
    )
  })

  it('returns closures nested in data after deep tail recursion', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define (make n)
          (if (= n 0)
              (let ([base 42]) (list (lambda () base)))
              (let ([step n]) (make (- n 1)))))
        ((car (make ${DEEP})))
      `),
      42
    )
  })
})

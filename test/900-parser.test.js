'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Parser, Printer } = require('../assets/js/schemy.js')

const parser = new Parser()

describe('Parser', function () {
  describe('tokenize expression', function () {
    it('one digit', function () {
      assert.deepStrictEqual(parser.tokenize('1'), [1])
    })

    it('define - number', function () {
      assert.deepStrictEqual(parser.tokenize('(define n 25)'), ['(', 'define', 'n', 25, ')'])
    })

    it('define - list', function () {
      assert.deepStrictEqual(parser.tokenize('(define lst (cons 1 2))'), [
        '(',
        'define',
        'lst',
        '(',
        'cons',
        1,
        2,
        ')',
        ')'
      ])
    })

    it('define - quote', function () {
      assert.deepStrictEqual(parser.tokenize("(define lst '(1 2 3))"), [
        '(',
        'define',
        'lst',
        "'",
        '(',
        1,
        2,
        3,
        ')',
        ')'
      ])
    })

    it('code in parenthesis', function () {
      assert.deepStrictEqual(parser.tokenize('(+ a b)'), ['(', '+', 'a', 'b', ')'])
    })

    it('Multiple expr', function () {
      assert.deepStrictEqual(parser.tokenize('1 2'), [1, 2])
    })

    it('e-notation numbers', function () {
      assert.deepStrictEqual(parser.tokenize('1e3 -2.5E-2 +4e+1'), [1000, -0.025, 40])
    })

    it('radix numbers', function () {
      assert.deepStrictEqual(parser.tokenize('#xFF #b1010 #o17 #x-1F'), [255, 10, 15, -31])
    })
  })

  describe('tokenize comments', function () {
    it('comment at new line', function () {
      assert.deepStrictEqual(parser.tokenize(';; me comment'), [])
    })

    it('comment after code', function () {
      assert.deepStrictEqual(parser.tokenize('(define foo 1) ;; comment'), ['(', 'define', 'foo', 1, ')'])
    })
  })

  describe('parser', function () {
    it('parse 1', function () {
      const codeText = '1'
      assert.deepStrictEqual(parser.parse(codeText), [1])
    })

    it('parse 2', function () {
      const codeText = '1 2 a'
      assert.deepStrictEqual(parser.parse(codeText), [1, 2, 'a'])
    })

    it('parse 3 - 1', function () {
      const codeText = '(a) (b)'
      assert.deepStrictEqual(parser.parse(codeText), [['a'], ['b']])
    })

    it('parse two lists', function () {
      const codeText = '(list 1 2) (list 3 4)'
      assert.deepStrictEqual(parser.parse(codeText), [
        ['list', 1, 2],
        ['list', 3, 4]
      ])
    })

    it('parse two quotes', function () {
      const codeText = "'(1 2) '(3 4)"
      assert.deepStrictEqual(parser.parse(codeText), [
        ['quote', [1, 2]],
        ['quote', [3, 4]]
      ])
    })

    it('parse 4', function () {
      const codeText = `
                (define fac
                   (lambda (n)
                     (if (= n 0)
                         1
                         (* (fac (- n 1))  n))))
                (fac 5)
            `

      const ilCode = [
        ['define', 'fac', ['lambda', ['n'], ['if', ['=', 'n', 0], 1, ['*', ['fac', ['-', 'n', 1]], 'n']]]],
        ['fac', 5]
      ]

      assert.deepStrictEqual(parser.parse(codeText), ilCode)

      const printText = `((define fac (lambda (n) (if (= n 0) 1 (* (fac (- n 1)) n)))) (fac 5))`

      assert.deepStrictEqual(Printer.stringify(ilCode), printText)
    })
  })
})

describe('Parser strings and escapes', function () {
  it('tokenizes string as a dedicated token', function () {
    assert.deepStrictEqual(parser.tokenize('"abc"'), [{ type: 'string', value: 'abc' }])
  })

  it('parses empty string', function () {
    assert.deepStrictEqual(parser.parse('""'), [['string', '']])
  })

  it('parses string in a list', function () {
    assert.deepStrictEqual(parser.parse('(list "a" "b")'), [['list', ['string', 'a'], ['string', 'b']]])
  })

  it('parses a call to string with a string argument', function () {
    assert.deepStrictEqual(parser.parse('(string "x")'), [['string', ['string', 'x']]])
  })

  it('does not replace (string) with an empty string', function () {
    assert.deepStrictEqual(parser.parse('(string)'), [['string']])
  })

  it('parses brackets in a string', function () {
    assert.deepStrictEqual(parser.parse('"("'), [['string', '(']])
    assert.deepStrictEqual(parser.parse('")"'), [['string', ')']])
    assert.deepStrictEqual(parser.parse('"["'), [['string', '[']])
  })

  it('parses escaped newline and tab', function () {
    assert.deepStrictEqual(parser.parse('"a\\nb"'), [['string', 'a\nb']])
    assert.deepStrictEqual(parser.parse('"a\\tb"'), [['string', 'a\tb']])
  })

  it('parses escaped double quote', function () {
    assert.deepStrictEqual(parser.parse('"a\\"b"'), [['string', 'a"b']])
  })

  it('parses doubled double quote', function () {
    assert.deepStrictEqual(parser.parse('"a""b"'), [['string', 'a"b']])
  })

  it('unterminated string throws', function () {
    assert.throws(() => parser.parse('"abc'), /Unterminated string!/)
  })
})

describe('Parser comments and lambda abbreviation', function () {
  it('range comment', function () {
    assert.deepStrictEqual(parser.parse('#| comment |# 42'), [42])
  })

  it('nested range comment', function () {
    assert.deepStrictEqual(parser.parse('#| a #| nested |# b |# 1'), [1])
  })

  it('unterminated range comment throws', function () {
    assert.throws(() => parser.parse('#| comment'), /Unterminated range comment!/)
  })

  it('lambda character', function () {
    assert.deepStrictEqual(parser.parse('(λ (x) x)'), [['lambda', ['x'], 'x']])
  })
})

describe('Parser numbers and brackets', function () {
  it('parses number forms', function () {
    assert.deepStrictEqual(parser.parse('42 3.14 +42.5 -22.5 .5 1.'), [42, 3.14, 42.5, -22.5, 0.5, 1])
  })

  it('does not parse invalid number as number', function () {
    assert.deepStrictEqual(parser.parse('1.2.3'), ['1.2.3'])
  })

  it('signs alone are symbols', function () {
    assert.deepStrictEqual(parser.parse('+ -'), ['+', '-'])
  })

  it('parses booleans', function () {
    assert.deepStrictEqual(parser.parse('#t #f'), [true, false])
  })

  it('parses mixed brackets', function () {
    assert.deepStrictEqual(parser.parse('[a {b (c)}]'), [['a', ['b', ['c']]]])
  })

  it('empty input', function () {
    assert.deepStrictEqual(parser.parse('   '), [])
  })

  it('quoted empty list', function () {
    assert.deepStrictEqual(parser.parse("'()"), [['quote', []]])
  })

  it('mismatched brackets throw', function () {
    assert.throws(() => parser.parse('([)]'), /Non-matching/)
    assert.throws(() => parser.parse('(]'), /Non-matching/)
    assert.throws(() => parser.parse('('), /Non-matching/)
    assert.throws(() => parser.parse(')'), /Non-matching/)
  })

  it('quasiquote abbreviations', function () {
    assert.deepStrictEqual(parser.parse('`(a ,x ,@y)'), [
      ['quasiquote', ['a', ['unquote', 'x'], ['unquote-splicing', 'y']]]
    ])
  })
})

describe('Printer', function () {
  it('prints undefined', function () {
    assert.strictEqual(Printer.stringify(undefined), 'undefined')
  })

  it('prints null as empty list', function () {
    assert.strictEqual(Printer.stringify(null), "'()")
  })

  it('prints booleans', function () {
    assert.strictEqual(Printer.stringify(true), '#t')
    assert.strictEqual(Printer.stringify(false), '#f')
  })

  it('prints numbers and strings', function () {
    assert.strictEqual(Printer.stringify(42), '42')
    assert.strictEqual(Printer.stringify('abc'), 'abc')
  })

  it('prints empty and non-empty lists', function () {
    assert.strictEqual(Printer.stringify([]), '()')
    assert.strictEqual(Printer.stringify([1, 'a', true]), '(1 a #t)')
  })

  it('prints string literals in a list', function () {
    assert.strictEqual(Printer.stringify([['string', 'hello']]), '("hello")')
  })

  it('prints quotes in a list', function () {
    assert.strictEqual(Printer.stringify([['quote', ['a', 1]]]), "('(a 1))")
  })
})

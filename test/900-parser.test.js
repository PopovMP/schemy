'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Parser, Printer, SchemeSymbol, SchemeChar, SchemeVector } = require('../assets/js/schemy.js')

const parser = new Parser()
const sym = (name) => SchemeSymbol.intern(name)
const chr = (text) => new SchemeChar(text.codePointAt(0))

describe('Parser', function () {
  describe('tokenize expression', function () {
    it('one digit', function () {
      assert.deepStrictEqual(parser.tokenize('1'), [1])
    })

    it('define - number', function () {
      assert.deepStrictEqual(parser.tokenize('(define n 25)'), ['(', sym('define'), sym('n'), 25, ')'])
    })

    it('define - list', function () {
      assert.deepStrictEqual(parser.tokenize('(define lst (cons 1 2))'), [
        '(',
        sym('define'),
        sym('lst'),
        '(',
        sym('cons'),
        1,
        2,
        ')',
        ')'
      ])
    })

    it('define - quote', function () {
      assert.deepStrictEqual(parser.tokenize("(define lst '(1 2 3))"), [
        '(',
        sym('define'),
        sym('lst'),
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
      assert.deepStrictEqual(parser.tokenize('(+ a b)'), ['(', sym('+'), sym('a'), sym('b'), ')'])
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

    it('tokenizes characters', function () {
      assert.deepStrictEqual(parser.tokenize('#\\a #\\space #\\newline #\\x41'), [
        chr('a'),
        chr(' '),
        chr('\n'),
        chr('A')
      ])
    })

    it('tokenizes vector literals', function () {
      assert.deepStrictEqual(parser.tokenize("'#(1 2)"), ["'", '#(', 1, 2, ')'])
    })
  })

  describe('tokenize comments', function () {
    it('comment at new line', function () {
      assert.deepStrictEqual(parser.tokenize(';; me comment'), [])
    })

    it('comment after code', function () {
      assert.deepStrictEqual(parser.tokenize('(define foo 1) ;; comment'), ['(', sym('define'), sym('foo'), 1, ')'])
    })
  })

  describe('parser', function () {
    it('parse 1', function () {
      const codeText = '1'
      assert.deepStrictEqual(parser.parse(codeText), [1])
    })

    it('parse 2', function () {
      const codeText = '1 2 a'
      assert.deepStrictEqual(parser.parse(codeText), [1, 2, sym('a')])
    })

    it('parse 3 - 1', function () {
      const codeText = '(a) (b)'
      assert.deepStrictEqual(parser.parse(codeText), [[sym('a')], [sym('b')]])
    })

    it('parse two lists', function () {
      const codeText = '(list 1 2) (list 3 4)'
      assert.deepStrictEqual(parser.parse(codeText), [
        [sym('list'), 1, 2],
        [sym('list'), 3, 4]
      ])
    })

    it('parse two quotes', function () {
      const codeText = "'(1 2) '(3 4)"
      assert.deepStrictEqual(parser.parse(codeText), [
        [sym('quote'), [1, 2]],
        [sym('quote'), [3, 4]]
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
        [
          sym('define'),
          sym('fac'),
          [
            sym('lambda'),
            [sym('n')],
            [sym('if'), [sym('='), sym('n'), 0], 1, [sym('*'), [sym('fac'), [sym('-'), sym('n'), 1]], sym('n')]]
          ]
        ],
        [sym('fac'), 5]
      ]

      assert.deepStrictEqual(parser.parse(codeText), ilCode)

      const printText = `((define fac (lambda (n) (if (= n 0) 1 (* (fac (- n 1)) n)))) (fac 5))`

      assert.deepStrictEqual(Printer.stringify(ilCode), printText)
    })
  })
})

describe('Parser strings and escapes', function () {
  it('parses a string literal as a JS string', function () {
    assert.deepStrictEqual(parser.parse('"abc"'), ['abc'])
  })

  it('parses empty string', function () {
    assert.deepStrictEqual(parser.parse('""'), [''])
  })

  it('parses string in a list', function () {
    assert.deepStrictEqual(parser.parse('(list "a" "b")'), [[sym('list'), 'a', 'b']])
  })

  it('keeps string and symbol distinct', function () {
    assert.deepStrictEqual(parser.parse('(list "a" (quote a))'), [[sym('list'), 'a', [sym('quote'), sym('a')]]])
    assert.notStrictEqual(parser.parse('"a"')[0], parser.parse('a')[0])
  })

  it('parses brackets in a string', function () {
    assert.deepStrictEqual(parser.parse('"("'), ['('])
    assert.deepStrictEqual(parser.parse('")"'), [')'])
    assert.deepStrictEqual(parser.parse('"["'), ['['])
  })

  it('parses escapes', function () {
    assert.deepStrictEqual(parser.parse('"a\\nb"'), ['a\nb'])
    assert.deepStrictEqual(parser.parse('"a\\tb"'), ['a\tb'])
    assert.deepStrictEqual(parser.parse('"a\\"b"'), ['a"b'])
    assert.deepStrictEqual(parser.parse('"a\\\\b"'), ['a\\b'])
    assert.deepStrictEqual(parser.parse('"a\\x41;b"'), ['aAb'])
  })

  it('does not treat doubled quotes as one string', function () {
    assert.deepStrictEqual(parser.parse('"a""b"'), ['a', 'b'])
  })

  it('unterminated string throws', function () {
    assert.throws(() => parser.parse('"abc'), /Unterminated string!/)
  })
})

describe('Parser characters', function () {
  it('parses single character literals', function () {
    assert.deepStrictEqual(parser.parse('#\\a'), [chr('a')])
    assert.deepStrictEqual(parser.parse('#\\('), [chr('(')])
    assert.deepStrictEqual(parser.parse('#\\;'), [chr(';')])
  })

  it('parses named character literals', function () {
    assert.deepStrictEqual(parser.parse('#\\space'), [chr(' ')])
    assert.deepStrictEqual(parser.parse('#\\newline'), [chr('\n')])
    assert.deepStrictEqual(parser.parse('#\\tab'), [chr('\t')])
    assert.deepStrictEqual(parser.parse('#\\return'), [chr('\r')])
    assert.deepStrictEqual(parser.parse('#\\null'), [chr('\0')])
  })

  it('parses hex character literals', function () {
    assert.deepStrictEqual(parser.parse('#\\x41'), [chr('A')])
    assert.deepStrictEqual(parser.parse('#\\x1f600'), [chr('😀')])
  })

  it('rejects unknown character names and unterminated literals', function () {
    assert.throws(() => parser.parse('#\\unknown'), /Unknown character name/)
    assert.throws(() => parser.parse('#\\'), /Unterminated character literal/)
  })

  it('parses symbols with bars', function () {
    assert.deepStrictEqual(parser.parse('|hello world|'), [sym('hello world')])
    assert.deepStrictEqual(parser.parse('|a\\|b|'), [sym('a|b')])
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
    assert.deepStrictEqual(parser.parse('(λ (x) x)'), [[sym('lambda'), [sym('x')], sym('x')]])
  })
})

describe('Parser numbers and brackets', function () {
  it('parses number forms', function () {
    assert.deepStrictEqual(parser.parse('42 3.14 +42.5 -22.5 .5 1.'), [42, 3.14, 42.5, -22.5, 0.5, 1])
  })

  it('does not parse invalid number as number', function () {
    assert.deepStrictEqual(parser.parse('1.2.3'), [sym('1.2.3')])
  })

  it('signs alone are symbols', function () {
    assert.deepStrictEqual(parser.parse('+ -'), [sym('+'), sym('-')])
  })

  it('parses booleans', function () {
    assert.deepStrictEqual(parser.parse('#t #f'), [true, false])
  })

  it('parses mixed brackets', function () {
    assert.deepStrictEqual(parser.parse('[a {b (c)}]'), [[sym('a'), [sym('b'), [sym('c')]]]])
  })

  it('empty input', function () {
    assert.deepStrictEqual(parser.parse('   '), [])
  })

  it('quoted empty list', function () {
    assert.deepStrictEqual(parser.parse("'()"), [[sym('quote'), []]])
  })

  it('quoted vector literal', function () {
    assert.deepStrictEqual(parser.parse("'#(1 2)"), [[sym('quote'), new SchemeVector([1, 2])]])
  })

  it('empty vector literal', function () {
    assert.deepStrictEqual(parser.parse("'#()"), [[sym('quote'), new SchemeVector([])]])
  })

  it('nested vector literals', function () {
    assert.deepStrictEqual(parser.parse("'#(1 #(2) (3))"), [
      [sym('quote'), new SchemeVector([1, new SchemeVector([2]), [3]])]
    ])
  })

  it('vector literal in a quoted list', function () {
    assert.deepStrictEqual(parser.parse("'(a #(1 2)) "), [[sym('quote'), [sym('a'), new SchemeVector([1, 2])]]])
  })

  it('mismatched brackets throw', function () {
    assert.throws(() => parser.parse('([)]'), /Non-matching/)
    assert.throws(() => parser.parse('(]'), /Non-matching/)
    assert.throws(() => parser.parse('('), /Non-matching/)
    assert.throws(() => parser.parse(')'), /Non-matching/)
    assert.throws(() => parser.parse('#(1 2'), /Non-matching/)
    assert.throws(() => parser.parse('#(1 2]'), /Non-matching/)
  })

  it('quasiquote abbreviations', function () {
    assert.deepStrictEqual(parser.parse('`(a ,x ,@y)'), [
      [sym('quasiquote'), [sym('a'), [sym('unquote'), sym('x')], [sym('unquote-splicing'), sym('y')]]]
    ])
  })
})

describe('Printer', function () {
  it('prints undefined', function () {
    assert.strictEqual(Printer.stringify(undefined), 'undefined')
  })

  it('prints null as unspecified', function () {
    assert.strictEqual(Printer.stringify(null), '#<unspecified>')
  })

  it('prints booleans', function () {
    assert.strictEqual(Printer.stringify(true), '#t')
    assert.strictEqual(Printer.stringify(false), '#f')
  })

  it('prints numbers, strings, symbols and chars', function () {
    assert.strictEqual(Printer.write(42), '42')
    assert.strictEqual(Printer.write('abc'), '"abc"')
    assert.strictEqual(Printer.display('abc'), 'abc')
    assert.strictEqual(Printer.write(sym('abc')), 'abc')
    assert.strictEqual(Printer.write(sym('a b')), '|a b|')
    assert.strictEqual(Printer.write(chr('a')), '#\\a')
    assert.strictEqual(Printer.write(chr(' ')), '#\\space')
    assert.strictEqual(Printer.write(chr('\n')), '#\\newline')
    assert.strictEqual(Printer.display(chr('a')), 'a')
  })

  it('escapes strings when writing', function () {
    assert.strictEqual(Printer.write('a\nb"c\\d'), '"a\\nb\\"c\\\\d"')
    assert.strictEqual(Printer.display('a\nb"c\\d'), 'a\nb"c\\d')
  })

  it('prints empty and non-empty lists', function () {
    assert.strictEqual(Printer.write([]), '()')
    assert.strictEqual(Printer.write([1, sym('a'), true]), '(1 a #t)')
    assert.strictEqual(Printer.write([1, 'a', true]), '(1 "a" #t)')
  })

  it('prints vectors readably and in display mode', function () {
    assert.strictEqual(Printer.write(new SchemeVector([1, sym('a'), true])), '#(1 a #t)')
    assert.strictEqual(Printer.write(new SchemeVector([1, 'a', true])), '#(1 "a" #t)')
    assert.strictEqual(Printer.display(new SchemeVector([1, 'a', true])), '#(1 a #t)')
    assert.strictEqual(Printer.write(new SchemeVector([])), '#()')
  })

  it('round-trips printed data through the parser', function () {
    const value = [sym('a'), 'b', chr('c'), [1, 2]]
    const printed = Printer.write(value)
    assert.strictEqual(printed, '(a "b" #\\c (1 2))')
    assert.deepStrictEqual(parser.parse(printed)[0], value)
  })

  it('round-trips printed vectors through the parser', function () {
    const value = new SchemeVector([sym('a'), 'b', chr('c'), new SchemeVector([1, 2])])
    const printed = Printer.write(value)
    assert.strictEqual(printed, '#(a "b" #\\c #(1 2))')
    assert.deepStrictEqual(parser.parse(printed)[0], value)
  })
})

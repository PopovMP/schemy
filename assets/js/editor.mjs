import { basicSetup } from 'codemirror'
import { completeFromList } from '@codemirror/autocomplete'
import { indentWithTab } from '@codemirror/commands'
import { HighlightStyle, StreamLanguage, indentRange, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { Tag, tags } from '@lezer/highlight'

const COMMENT = 'comment'
const STRING = 'string'
const ATOM = 'atom'
const NUMBER = 'number'
const BRACKET = 'bracket'
const KEYWORD = 'keyword'
const BUILTIN = 'builtin'
const VARIABLE = 'variable'

const schemyAtomTag = Tag.define()

const DIGIT = /\d/
const SYMBOL_CHAR = /[\w!$%&*+\-./:<=>?@^~#\xa1-\uffff]/

function makeKeywords(str) {
  return new Set(str.split(' '))
}

const constants = makeKeywords("'() #t #f #args #name")

const keywords = makeKeywords(
  "' ` , @ . define define-values values λ lambda begin apply set! " +
    'let let* letrec letrec* let-values let*-values do ' +
    'and or if when unless cond case else ' +
    'display newline format error ' +
    'quote quasiquote ' +
    'parse eval debug raise'
)

const builtinFunc = makeKeywords(
  // Core lib
  'atom? boolean? number? string? symbol? char? null? pair? list? zero? ' +
    'even? odd? positive? negative? ' +
    '+ - * / = != > >= < <= ' +
    'eq? eqv? equal? not modulo quotient remainder abs min max expt sqrt ' +
    'procedure? call-with-values ' +
    // List lib
    'list cons car cdr caar cadr cdar cddr caddr cadddr caddddr ' +
    'append length list-ref list-tail make-list map reverse ' +
    'for-each filter member memq assoc assq list-copy last take drop ' +
    // String lib
    'string make-string string-append string-length string->number number->string ' +
    'string->uppercase string-upcase string->downcase string-downcase ' +
    'substring string-ref string->list list->string ' +
    'string=? string<? string>? string<=? string>=? string-copy ' +
    'string-ci=? string-ci<? string-ci>? string-ci<=? string-ci>=? ' +
    'string-split string-join string-trim starts-with? ends-with? ' +
    // Char lib
    'char=? char<? char>? char<=? char>=? char-ci=? char-ci<? char-ci>? char-ci<=? char-ci>=? ' +
    'char->integer integer->char char->string char-upcase char-downcase ' +
    'char-alphabetic? char-numeric? char-whitespace? char-upper-case? char-lower-case? ' +
    // Symbol lib
    'symbol=? symbol->string string->symbol ' +
    // Vector lib
    'vector? vector make-vector vector-length vector-ref vector-set! ' +
    'vector->list list->vector vector->string string->vector ' +
    'vector-copy vector-copy! vector-append vector-fill! ' +
    'vector-map vector-for-each'
)

const indentKeys = makeKeywords('begin define if lambda parse eval λ')

const punctuationTokens = new Set(["'", '`', ',', '@', '.'])

const completionWords = Array.from(new Set([...keywords, ...builtinFunc])).filter(
  (word) => !punctuationTokens.has(word)
)

function isNumber(ch, stream) {
  if ((ch === '+' || ch === '-') && DIGIT.test(stream.peek() || '')) {
    stream.eatWhile(DIGIT)
    if (stream.peek() === '.') {
      stream.next()
      stream.eatWhile(DIGIT)
    }
    return true
  }

  if (DIGIT.test(ch)) {
    stream.eatWhile(DIGIT)
    if (stream.peek() === '.') {
      stream.next()
      stream.eatWhile(DIGIT)
    }
    return true
  }

  return false
}

function pushStack(state, indent, type) {
  state.indentStack = { indent, type, prev: state.indentStack }
}

function popStack(state) {
  if (state.indentStack) state.indentStack = state.indentStack.prev
}

const schemyLanguage = StreamLanguage.define({
  name: 'schemy',

  tokenTable: {
    atom: schemyAtomTag,
    keyword: tags.keyword,
    comment: tags.comment,
    string: tags.string,
    number: tags.number,
    bracket: tags.bracket
  },

  languageData: {
    commentTokens: { line: ';' },
    closeBrackets: { brackets: ['(', '[', '{', '"'], before: ')]}:;>' },
    autocomplete: completeFromList(completionWords)
  },

  startState(unit) {
    return {
      indentStack: null,
      indentation: 0,
      indentUnit: unit || 4,
      mode: null
    }
  },

  token(stream, state) {
    if (state.indentStack == null && stream.sol()) {
      state.indentation = stream.indentation()
    }

    if (state.mode !== 'string' && stream.eatSpace()) {
      return null
    }

    if (state.mode === 'string') {
      let next
      let escaped = false

      while ((next = stream.next()) != null) {
        if (next === '"' && !escaped) {
          state.mode = null
          break
        }
        escaped = !escaped && next === '\\'
      }

      return STRING
    }

    const ch = stream.next()

    if (ch === '"') {
      state.mode = 'string'
      return STRING
    }

    if (ch === ';') {
      stream.skipToEnd()
      return COMMENT
    }

    if (ch === '#' && stream.peek() === '\\') {
      stream.next()
      if (stream.eat(SYMBOL_CHAR)) stream.eatWhile(SYMBOL_CHAR)
      else stream.next()
      return ATOM
    }

    if (ch === '|') {
      let escaped = false
      let next

      while ((next = stream.next()) != null) {
        if (next === '|' && !escaped) break
        escaped = !escaped && next === '\\'
      }

      return VARIABLE
    }

    if (isNumber(ch, stream)) {
      return NUMBER
    }

    if (ch === '(' || ch === '[' || ch === '{') {
      let keyWord = ''
      const indentTemp = stream.column()
      let letter

      if (ch === '(') {
        while ((letter = stream.eat(SYMBOL_CHAR)) != null) {
          keyWord += letter
        }
      }

      if (keyWord.length > 0 && indentKeys.has(keyWord)) {
        pushStack(state, indentTemp + state.indentUnit, ch)
      } else {
        stream.eatSpace()

        if (stream.eol() || stream.peek() === ';') {
          pushStack(state, indentTemp + state.indentUnit, ch)
        } else {
          pushStack(state, indentTemp + stream.current().length, ch)
        }
      }

      stream.backUp(stream.current().length - 1)
      return BRACKET
    }

    if (ch === ')' || ch === ']' || ch === '}') {
      const open = ch === ')' ? '(' : ch === ']' ? '[' : '{'

      if (state.indentStack != null && state.indentStack.type === open) {
        popStack(state)
      }

      return BRACKET
    }

    if (ch === "'" || ch === '`' || ch === ',') {
      if (ch === ',' && stream.peek() === '@') {
        stream.next()
      }
      return KEYWORD
    }

    stream.eatWhile(SYMBOL_CHAR)
    const word = stream.current()

    if (keywords.has(word)) return KEYWORD
    if (builtinFunc.has(word)) return BUILTIN
    if (constants.has(word)) return ATOM

    return VARIABLE
  },

  indent(state, textAfter) {
    if (state.indentStack == null) {
      return state.indentation
    }

    if (/^[)\]}]/.test(textAfter) && state.indentStack.prev) {
      return state.indentStack.prev.indent
    }

    return state.indentStack.indent
  }
})

const schemyHighlightStyle = HighlightStyle.define([
  { tag: tags.comment, color: '#a86' },
  { tag: tags.keyword, fontWeight: 'bold', color: '#00f' },
  { tag: tags.string, color: '#a22' },
  { tag: tags.standard(tags.variableName), fontWeight: 'bold', color: '#085' },
  { tag: tags.variableName, color: '#000' },
  { tag: [tags.number, schemyAtomTag], color: '#f50' },
  { tag: tags.meta, color: '#555' },
  { tag: tags.link, color: '#3a3' },
  { tag: tags.bracket, color: '#aaa' }
])

const schemyTheme = EditorView.theme({
  '&': { backgroundColor: '#fff', color: '#000' },
  '.cm-gutters': { backgroundColor: '#f5f5f5', color: '#999', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'rgba(0, 0, 0, 0.04)' },
  '.cm-activeLineGutter': { backgroundColor: 'rgba(0, 0, 0, 0.04)' },
  '.cm-matchingBracket': { fontWeight: 'bold', color: 'red' },
  '.cm-nonmatchingBracket': { fontWeight: 'bold', color: '#3f51b5' },
  '&.cm-focused': { outline: 'none' }
})

export function formatCode(view) {
  const changes = indentRange(view.state, 0, view.state.doc.length)
  if (changes.empty) return false
  view.dispatch({ changes })
  return true
}

export function createEditor(parent, onChange) {
  const extensions = [
    basicSetup,
    schemyLanguage,
    syntaxHighlighting(schemyHighlightStyle),
    schemyTheme,
    indentUnit.of('    '),
    EditorState.tabSize.of(4),
    keymap.of([
      indentWithTab,
      {
        key: 'Mod-Shift-f',
        run(view) {
          formatCode(view)
          return true
        }
      }
    ])
  ]

  if (typeof onChange === 'function') {
    extensions.push(
      EditorView.updateListener.of((update) => {
        if (update.docChanged) onChange()
      })
    )
  }

  return new EditorView({
    parent,
    state: EditorState.create({ extensions })
  })
}

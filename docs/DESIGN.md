# Schemy design notes

Schemy is a small Scheme interpreter built for learning. This note describes the moving
parts that are easiest to lose track of when reading the source.

## Build layout

`npm run build` compiles the TypeScript sources in `src/` with `tsc` using `outFile`, so all
files share one global script scope in `assets/js/schemy.js`. There are no imports between
source files; helper classes and functions are simply visible across files. The emitted order
is alphabetical by path, which is why shared values used at class-definition time (such as
`SCOPE_TAG` in `src/env.ts`) live in the same file as their first use. The browser playground
is a separate bundle: `assets/js/editor.mjs` is bundled with esbuild into
`assets/codemirror/editor.js`, and `assets/js/index.js` uses the global `Schemy` class.

## Pipeline

```
source text
  -> Parser.tokenize             flat tokens (numbers, strings, symbols, punctuation)
  -> Parser.checkMatchingParens
  -> Parser.expandAbbreviations  ' ` , ,@ -> (quote ...) / (quasiquote ...)
  -> Parser.nest                 nested arrays, vectors, string values
  -> Interpreter.evalCodeTree
  -> Printer
```

`Parser.readEscape` is shared by string literals and `|pipe symbols|`.

## Values and expressions

- Scheme lists are plain JavaScript arrays.
- Strings are JavaScript strings.
- Symbols and characters are `SchemeSymbol` / `SchemeChar` objects because JS has no distinct
  equivalent. Symbols are interned: `SchemeSymbol.intern(name)` always returns the same object.
- Vectors are `SchemeVector` wrappers around an array.
- Procedures are `Closure` (params, body, captured env) or `BuiltinProc` (interned by name).
- Multiple `values` are wrapped in `MultipleValues`.
- `LiteralExpr` wraps an already-evaluated runtime value so it can be spliced into an
  expression tree. This is how `apply`, `map`, `cond =>` and `call-with-values` pass computed
  values to procedures without re-evaluating them as source code.

Expression trees are mostly raw arrays: a list expression is `[operator, ...operands]`.
Special forms and library procedures inspect those arrays directly. This keeps the interpreter
small at the cost of fewer static types on dynamically built syntax.

## Environments

An environment is `Env = Cell[]`, a flat chain of `[key, value]` cells. A `SCOPE_TAG` sentinel
cell marks the beginning of a new scope frame:

- `Env.add` walks backwards and stops at the nearest sentinel, so a binding may shadow an outer
  scope but cannot be defined twice in the same frame.
- `Env.lookup` walks the whole chain, then falls back to the loaded libraries.
- `letrec` installs `null` placeholders whose lookup fails with "Unspecified value" until the
  bindings are initialized.

Temporary scopes are opened by `Interpreter.evalInScope`. When the body finishes normally the
scope is removed with `Env.clear`. If the body returns a `Closure`, the scope is kept: the
closure's captured environment still points at those cells, so later calls can resolve its
free variables.

## Tail calls and the trampoline

Eager evaluation returns ordinary values. Tail positions instead return a `TailCall` holding
the next expression, its environment, and any scope frames that must be cleaned up after the
call finishes. `Interpreter.evalExpr` runs a `while` loop (the trampoline):

1. Evaluate one expression with `evalExprOnce`.
2. If the result is a `TailCall`, record its frames and continue with its expression/environment.
3. Otherwise clean up recorded frames (keeping retained frames when the result is a closure)
   and return the value.

This gives proper tail recursion without growing the JavaScript stack, including tail calls
through `if`, `cond`, `case`, `and`, `or`, `begin`, `let`, `do`, `apply` and procedure
application. Whenever a new tail expression is produced, remember whether an open scope frame
must be carried along.

## Special forms vs libraries

`Interpreter.specialForms` holds forms that need unevaluated arguments or control over
evaluation: `if`, `lambda`, `define`, `let`, `quote`, `quasiquote`, `and`, `or`, `cond`, `case`,
`do`, `begin`, `set!`, `define-values`, `let-values` and friends. A few entries (`apply`,
`values`, `parse`, `eval`, `display`, `newline`, `format`, `error`, `raise`, `debug`) are
semantically procedures but are implemented here because they manipulate evaluation, values or
output directly. Builtin libraries (`src/lib/*.ts`) share a `BuiltinLib` base class that owns
the name map and `libEvalExpr` dispatch; `LibManager` wires them up in the requested order.

Special-form names cannot be shadowed by local bindings; library procedure names can, because
the interpreter checks local bindings before falling back to the libraries.

## Evaluation API semantics

- `new Schemy().evaluate(code, options?, callback?)` builds a fresh `Parser` and `Interpreter`
  and evaluates with an empty top-level environment. Definitions do **not** persist between
  separate `evaluate` calls.
- Without a callback, errors are caught and returned as an error string (for example
  `"Error: Unbound identifier: list"`). With a callback, the result or error string is passed to
  the callback instead of being returned.
- `import` is asynchronous and therefore requires the callback form. Imported library code is
  inserted in place of the `import` form before evaluation. Fetched source text is cached in
  browser localStorage, or in `./schemy-local-storage/storage.json` under Node.
- Options are parsed leniently by `Options.parse`: unknown or invalid fields fall back to the
  defaults (`printer = console.log`, the full library list, an empty extension object).

## Error messages

Errors are thrown as plain strings so they cross both interpreter and library code without a
custom error hierarchy. `src/errors.ts` centralizes the common formatting for argument counts,
type errors and truncated value descriptions; `src/lib/validators.ts` holds the shared type
checks used by the string, character and vector libraries.

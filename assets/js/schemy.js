"use strict";
class Env {
    static SCOPE_TAG = { scopeTag: true };
    static add(symbol, value, modifier, env) {
        if (value === undefined)
            throw `Error: Cannot set unspecified value to identifier: ${symbol.name}.`;
        for (let i = env.length - 1; i > -1; --i) {
            const cellKey = env[i][0];
            if (cellKey === Env.SCOPE_TAG)
                break;
            if (cellKey === symbol)
                throw `Error: Identifier already defined: ${symbol.name}`;
        }
        env.push([symbol, value, modifier]);
    }
    static set(symbol, value, modifier, env) {
        if (value === undefined)
            throw `Error: Cannot set unspecified value to identifier: ${symbol.name}.`;
        for (let i = env.length - 1; i > -1; --i) {
            if (env[i][0] === symbol) {
                env[i][1] = value;
                env[i][2] = modifier;
                return;
            }
        }
        throw `Error: Identifier is not defined: ${symbol.name}`;
    }
    static lookup(symbol, env, libs) {
        for (let i = env.length - 1; i > -1; --i) {
            if (symbol === env[i][0]) {
                const val = env[i][1];
                if (val === null)
                    throw `Error: Unspecified value of identifier: ${symbol.name}`;
                return val;
            }
        }
        for (const lib of libs)
            if (lib.builtinHash[symbol.name])
                return BuiltinProc.intern(symbol.name);
        throw `Error: Unbound identifier: ${symbol.name}`;
    }
    static has(symbol, env, libs) {
        if (Env.hasLocal(symbol, env))
            return true;
        for (const lib of libs)
            if (lib.builtinHash[symbol.name])
                return true;
        return false;
    }
    static hasLocal(symbol, env) {
        for (let i = env.length - 1; i > -1; --i)
            if (symbol === env[i][0])
                return true;
        return false;
    }
    static clear(tag, env) {
        let cell;
        do
            cell = env.pop();
        while (cell[0] !== tag);
    }
}
class TailCall {
    expr;
    env;
    frames;
    constructor(expr, env, frames = []) {
        this.expr = expr;
        this.env = env;
        this.frames = frames;
    }
}
class Interpreter {
    isDebug;
    libs;
    specialForms = {
        and: this.evalAnd,
        apply: this.evalApply,
        begin: this.evalBegin,
        case: this.evalCase,
        cond: this.evalCond,
        debug: this.evalDebug,
        define: this.evalDefine,
        'define-values': this.evalDefineValues,
        display: this.evalDisplay,
        do: this.evalDo,
        error: this.evalError,
        eval: this.evalEval,
        format: this.evalFormat,
        if: this.evalIf,
        lambda: this.evalLambda,
        let: this.evalLet,
        'let*': this.evalLet,
        'let*-values': this.evalLet,
        'let-values': this.evalLet,
        letrec: this.evalLet,
        'letrec*': this.evalLet,
        newline: this.evalNewline,
        or: this.evalOr,
        parse: this.evalParse,
        quasiquote: this.evalQuasiquote,
        quote: this.evalQuote,
        raise: this.evalRaise,
        'set!': this.evalSet,
        unless: this.evalUnless,
        values: this.evalValues,
        when: this.evalWhen
    };
    builtinHash = {};
    options;
    constructor() {
        this.isDebug = false;
        this.libs = [];
        this.options = new Options();
        for (const form of Object.keys(this.specialForms))
            this.builtinHash[form] = true;
    }
    evalCodeTree(codeTree, options, callback) {
        this.options = options;
        this.libs.length = 0;
        this.libs.push(...LibManager.getBuiltinLibs(options.libs, this));
        if (typeof callback === 'function') {
            LibManager.manageImports(codeTree, (resolvedCodeTree) => callback(this.evalExprList(resolvedCodeTree, [])));
        }
        else {
            return this.evalExprList(codeTree, []);
        }
    }
    evalExprList(exprLst, env) {
        let res;
        for (let i = 0; i < exprLst.length; ++i)
            res = this.evalExpr(exprLst[i], env);
        return res;
    }
    evalTailList(exprLst, env) {
        if (exprLst.length === 0)
            return undefined;
        for (let i = 0; i < exprLst.length - 1; ++i)
            this.evalExpr(exprLst[i], env);
        return new TailCall(exprLst[exprLst.length - 1], env);
    }
    mapExprList(exprLst, env) {
        const res = new Array(exprLst.length);
        for (let i = 0; i < exprLst.length; ++i)
            res[i] = this.evalExpr(exprLst[i], env);
        return res;
    }
    evalExpr(expr, env) {
        const frames = [];
        let currentExpr = expr;
        let currentEnv = env;
        let result;
        while (true) {
            result = this.evalExprOnce(currentExpr, currentEnv);
            if (!(result instanceof TailCall))
                break;
            for (const frame of result.frames)
                frames.push(frame);
            currentExpr = result.expr;
            currentEnv = result.env;
        }
        for (let i = frames.length - 1; i >= 0; --i) {
            const frame = frames[i];
            if (isClosure(result))
                frame.env.splice(frame.scopeStart, 1);
            else
                Env.clear(Env.SCOPE_TAG, frame.env);
        }
        return result;
    }
    evalExprOnce(expr, env) {
        if (expr === null)
            return null;
        if (isLiteralExpr(expr))
            return expr.value;
        if (isSymbol(expr))
            return Env.lookup(expr, env, this.libs);
        if (!Array.isArray(expr))
            return expr;
        if (this.isDebug) {
            this.isDebug = false;
            this.dumpExpression(expr);
        }
        const form = expr[0];
        if (form === undefined)
            throw 'Error: Improper function application. Probably: ()';
        if (isSymbol(form)) {
            const name = form.name;
            if (this.builtinHash[name])
                return this.specialForms[name].call(this, expr, env);
            if (Env.hasLocal(form, env))
                return this.evalApplication(expr, env);
            for (let i = 0; i < this.libs.length; ++i)
                if (this.libs[i].builtinHash[name])
                    return this.libs[i].libEvalExpr(expr, env);
        }
        return this.evalApplication(expr, env);
    }
    evalArgs(argTypes, expr, env) {
        const optionalCount = argTypes.filter(Array.isArray).length;
        this.assertArity(expr, argTypes.length, optionalCount);
        const args = new Array(argTypes.length);
        for (let i = 0; i < argTypes.length; ++i) {
            const argType = argTypes[i];
            const isRequired = !Array.isArray(argType);
            args[i] = isRequired || i + 1 < expr.length ? this.evalExpr(expr[i + 1], env) : argTypes[i][1];
            this.assertArgType(expr[0], args[i], (isRequired ? argType : argType[0]));
        }
        return args;
    }
    assertType(arg, argType) {
        switch (argType) {
            case 'any':
                return true;
            case 'list':
                return Array.isArray(arg);
            case 'vector':
                return isVector(arg);
            case 'string':
                return typeof arg === 'string';
            case 'symbol':
                return isSymbol(arg);
            case 'char':
                return isChar(arg);
            case 'number':
                return typeof arg === 'number';
            case 'boolean':
                return typeof arg === 'boolean';
            case 'procedure':
                return this.isProcedure(arg);
            case 'scalar':
                return ['string', 'number'].includes(typeof arg) || isChar(arg) || isSymbol(arg);
            default:
                return typeof arg === argType;
        }
    }
    isTrue(obj) {
        return typeof obj !== 'boolean' || obj;
    }
    literalExpr(value) {
        return new LiteralExpr(value);
    }
    isProcedure(value) {
        return isClosure(value) || isBuiltinProc(value);
    }
    getProcId(procExpr) {
        if (isSymbol(procExpr))
            return procExpr.name;
        if (Array.isArray(procExpr) && isSymbolNamed(procExpr[0], 'lambda'))
            return 'lambda';
        return 'expression';
    }
    evalApplication(expr, env) {
        const procExpr = expr[0];
        const procId = this.getProcId(procExpr);
        const value = isSymbol(procExpr) ? Env.lookup(procExpr, env, this.libs) : this.evalExpr(procExpr, env);
        if (isBuiltinProc(value)) {
            const name = value.name;
            const callExpr = [SchemeSymbol.intern(name), ...expr.slice(1)];
            for (const lib of this.libs)
                if (lib.builtinHash[name])
                    return lib.libEvalExpr(callExpr, env);
            throw `Error: Unbound identifier: ${name}`;
        }
        if (!isClosure(value))
            throw `Error: Improper function application. Given: ${Printer.write(value)}`;
        const args = [];
        for (let i = 1; i < expr.length; ++i)
            args[i - 1] = this.evalExpr(expr[i], env);
        const params = value.params;
        const body = value.body;
        const closureEnv = value.env.concat([
            [Env.SCOPE_TAG, procId],
            [SchemeSymbol.intern('#args'), args],
            [SchemeSymbol.intern('#name'), SchemeSymbol.intern(procId)]
        ]);
        const scopeStart = closureEnv.length - 3;
        this.validateParams(params, procId);
        const argsCount = args.length;
        if (Array.isArray(params)) {
            const paramsCount = params.length;
            const dotIndex = params.findIndex((param) => isSymbolNamed(param, '.'));
            if (dotIndex >= 0) {
                if (dotIndex > argsCount)
                    throw `Error: Wrong count of arguments of proc ${procId}. Required min ${dotIndex} but given: ${argsCount}`;
            }
            else if (argsCount !== paramsCount) {
                throw `Error: Wrong count of arguments of proc ${procId}. Required ${paramsCount} but given: ${argsCount}`;
            }
            for (let i = 0; i < params.length; ++i) {
                if (isSymbolNamed(params[i], '.')) {
                    Env.add(params[i + 1], args.slice(i), 'arg', closureEnv);
                    break;
                }
                Env.add(params[i], args[i], 'arg', closureEnv);
            }
        }
        else {
            Env.add(params, args, 'arg', closureEnv);
        }
        for (let i = 0; i < body.length - 1; ++i)
            this.evalExpr(body[i], closureEnv);
        return new TailCall(body[body.length - 1], closureEnv, [{ env: closureEnv, scopeStart }]);
    }
    validateParams(params, procId) {
        if (isSymbol(params))
            return;
        if (!Array.isArray(params))
            throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.write(params)}`;
        let dotIndex = -1;
        for (let i = 0; i < params.length; ++i) {
            if (!isSymbol(params[i]))
                throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.write(params)}`;
            if (params[i].name === '.') {
                if (dotIndex >= 0)
                    throw `Error: Unexpected dot (.) in proc ${procId}.`;
                dotIndex = i;
            }
        }
        if (dotIndex >= 0) {
            if (dotIndex === 0)
                throw `Error: Unexpected dot (.) as a first param in ${procId}.`;
            if (dotIndex === params.length - 1)
                throw `Error: Unexpected dot (.) as a last param in ${procId}.`;
            if (dotIndex !== params.length - 2)
                throw `Error: Unexpected param after the rest param in proc ${procId}.`;
        }
    }
    evalInScope(scope, env, body) {
        env.push([Env.SCOPE_TAG, scope]);
        const scopeStart = env.length - 1;
        const res = body();
        const frame = { env, scopeStart };
        if (res instanceof TailCall)
            return new TailCall(res.expr, res.env, [frame, ...res.frames]);
        if (isClosure(res))
            env.splice(scopeStart, 1);
        else
            Env.clear(Env.SCOPE_TAG, env);
        return res;
    }
    evalDefine(expr, env) {
        if (expr.length < 2)
            throw `Error: Improper 'define' syntax. Given: ${Printer.write(expr)}`;
        if (isSymbol(expr[1])) {
            const name = expr[1];
            const value = this.evalExpr(expr[2], env);
            Env.add(name, value, 'define', env);
        }
        else if (Array.isArray(expr[1]) && expr[1].length > 0 && isSymbol(expr[1][0])) {
            const name = expr[1][0];
            const params = isSymbolNamed(expr[1][1], '.') ? expr[1][2] : expr[1].slice(1);
            const body = expr.slice(2);
            const lambda = [SchemeSymbol.intern('lambda'), params, ...body];
            const closure = this.evalExpr(lambda, env);
            Env.add(name, closure, 'closure', env);
        }
        else {
            throw `Error: Improper 'define' syntax. Given: ${Printer.write(expr)}`;
        }
    }
    evalDefineValues(expr, env) {
        if (expr.length !== 3 || !Array.isArray(expr[1]))
            throw `Error: Improper 'define-values' syntax. Given: ${Printer.write(expr)}`;
        const formals = expr[1];
        for (const formal of formals)
            if (!isSymbol(formal))
                throw `Error: Improper 'define-values' syntax. Given: ${Printer.write(expr)}`;
        const result = this.evalExpr(expr[2], env);
        const values = this.extractMultipleValues(result, formals.length, 'define-values');
        for (let i = 0; i < formals.length; ++i)
            Env.add(formals[i], values[i], 'define-values', env);
    }
    evalSet(expr, env) {
        if (!isSymbol(expr[1]))
            throw `Error: Improper 'set!' syntax. Given: ${Printer.write(expr)}`;
        const name = expr[1];
        const value = this.evalExpr(expr[2], env);
        Env.set(name, value, 'set!', env);
    }
    evalLambda(expr, env) {
        if (expr.length < 3)
            throw `Error: Improper lambda. Given: ${Printer.write(expr)}`;
        this.validateParams(expr[1], 'lambda');
        return new Closure(expr[1], expr.slice(2), env);
    }
    evalBegin(expr, env) {
        if (expr.length === 1)
            throw 'Error: Empty begin';
        return this.evalInScope('begin', env, () => this.evalTailList(expr.slice(1), env));
    }
    evalApply(expr, env) {
        if (expr.length < 3) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: 'apply' requires at least 2 arguments. Given: ${givenText}`;
        }
        const proc = expr[1];
        const leadingArgs = [];
        for (let i = 2; i < expr.length - 1; ++i)
            leadingArgs.push(this.evalExpr(expr[i], env));
        const listArgs = this.evalExpr(expr[expr.length - 1], env);
        if (!Array.isArray(listArgs))
            throw `Error: 'apply' requires a list of arguments. Given: ${typeName(listArgs)} ${this.argToStr(listArgs)}`;
        const callExpr = [proc];
        for (const arg of [...leadingArgs, ...listArgs])
            callExpr.push(this.literalExpr(arg));
        return new TailCall(callExpr, env);
    }
    evalLet(expr, env) {
        const proc = isSymbol(expr[0]) ? expr[0].name : '';
        if (expr.length < 3)
            throw `Error: Improper '${proc}' syntax. Missing body.`;
        if (proc === 'let' && isSymbol(expr[1]) && Array.isArray(expr[2]))
            return this.evalNamedLet(expr, env);
        if (!Array.isArray(expr[1]))
            throw `Error: Improper '${proc}' bindings. Given: ${Printer.write(expr[1])}`;
        return this.evalInScope(proc, env, () => {
            if (proc === 'let-values')
                this.bindLetValues(expr[1], env, 'let-values');
            else if (proc === 'let*-values')
                this.bindLetStarValues(expr[1], env, 'let*-values');
            else
                this.bindLetVariables(proc, expr[1], env);
            return this.evalTailList(expr.slice(2), env);
        });
    }
    evalNamedLet(expr, env) {
        if (expr.length < 4)
            throw "Error: Improper named 'let' syntax. Missing body.";
        const name = expr[1];
        const bindings = expr[2].map((binding) => this.parseVariableBinding(binding, 'let'));
        const vars = bindings.map((binding) => binding[0]);
        const values = bindings.map((binding) => binding[1]);
        const body = expr.slice(3);
        const begin = [
            SchemeSymbol.intern('begin'),
            [SchemeSymbol.intern('define'), name, [SchemeSymbol.intern('lambda'), [...vars], ...body]],
            [name, ...values]
        ];
        return this.evalBegin(begin, env);
    }
    parseVariableBinding(binding, form) {
        if (!Array.isArray(binding) || binding.length !== 2 || !isSymbol(binding[0]))
            throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`;
        return binding;
    }
    bindLetVariables(form, bindings, env) {
        const parsedBindings = bindings.map((binding) => this.parseVariableBinding(binding, form));
        switch (form) {
            case 'let': {
                const values = parsedBindings.map((binding) => this.evalExpr(binding[1], env));
                for (let i = 0; i < parsedBindings.length; ++i)
                    Env.add(parsedBindings[i][0], values[i], form, env);
                break;
            }
            case 'let*': {
                for (const binding of parsedBindings)
                    Env.add(binding[0], this.evalExpr(binding[1], env), form, env);
                break;
            }
            case 'letrec': {
                for (const binding of parsedBindings)
                    Env.add(binding[0], null, form, env);
                const values = parsedBindings.map((binding) => this.evalExpr(binding[1], env));
                for (let i = 0; i < parsedBindings.length; ++i)
                    Env.set(parsedBindings[i][0], values[i], form, env);
                break;
            }
            case 'letrec*': {
                for (const binding of parsedBindings)
                    Env.add(binding[0], null, form, env);
                for (const binding of parsedBindings)
                    Env.set(binding[0], this.evalExpr(binding[1], env), form, env);
                break;
            }
        }
    }
    parseValuesBinding(binding, form) {
        if (!Array.isArray(binding) || binding.length !== 2 || !Array.isArray(binding[0]))
            throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`;
        const formals = binding[0];
        for (const formal of formals)
            if (!isSymbol(formal))
                throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`;
        return [formals, binding[1]];
    }
    extractMultipleValues(result, count, form) {
        if (!isMultipleValues(result))
            throw `Error: Multiple values required in '${form}'`;
        if (result.values.length !== count)
            throw `Error: Values count does not match. Required: ${count}, got: ${result.values.length}`;
        return result.values;
    }
    bindLetValues(bindings, env, form) {
        const parsed = bindings.map((binding) => this.parseValuesBinding(binding, form));
        const evaluated = parsed.map(([formals, valueExpr]) => {
            const result = this.evalExpr(valueExpr, env);
            return [formals, this.extractMultipleValues(result, formals.length, form)];
        });
        for (const [formals, values] of evaluated)
            for (let i = 0; i < formals.length; ++i)
                Env.add(formals[i], values[i], form, env);
    }
    bindLetStarValues(bindings, env, form) {
        for (const binding of bindings) {
            const [formals, valueExpr] = this.parseValuesBinding(binding, form);
            const result = this.evalExpr(valueExpr, env);
            const values = this.extractMultipleValues(result, formals.length, form);
            for (let i = 0; i < formals.length; ++i)
                Env.add(formals[i], values[i], form, env);
        }
    }
    evalDo(expr, env) {
        if (expr.length < 3)
            throw `Error: Improper 'do' syntax. Given: ${Printer.write(expr)}`;
        if (!Array.isArray(expr[1]))
            throw `Error: Improper 'do' bindings. Given: ${Printer.write(expr[1])}`;
        if (!Array.isArray(expr[2]) || expr[2].length === 0)
            throw `Error: Improper 'do' test clause. Given: ${Printer.write(expr[2])}`;
        const bindings = expr[1].map((binding) => {
            if (!Array.isArray(binding) || binding.length < 2 || binding.length > 3 || !isSymbol(binding[0]))
                throw `Error: Improper 'do' binding. Given: ${Printer.write(binding)}`;
            return binding;
        });
        return this.evalInScope('do', env, () => {
            const inits = bindings.map((binding) => this.evalExpr(binding[1], env));
            for (let i = 0; i < bindings.length; ++i)
                Env.add(bindings[i][0], inits[i], 'init', env);
            while (!this.isTrue(this.evalExpr(expr[2][0], env))) {
                if (expr.length > 3)
                    this.evalExprList(expr.slice(3), env);
                const stepValues = [];
                for (const binding of bindings) {
                    if (binding.length === 3)
                        stepValues.push(this.evalExpr(binding[2], env));
                }
                let stepIndex = 0;
                for (const binding of bindings) {
                    if (binding.length === 3)
                        Env.set(binding[0], stepValues[stepIndex++], 'step', env);
                }
            }
            const resultExprs = expr[2].slice(1);
            if (resultExprs.length === 0)
                return undefined;
            return this.evalTailList(resultExprs, env);
        });
    }
    evalAnd(expr, env) {
        if (expr.length === 1)
            return true;
        for (let i = 1; i < expr.length - 1; ++i) {
            const result = this.evalExpr(expr[i], env);
            if (!this.isTrue(result))
                return result;
        }
        return new TailCall(expr[expr.length - 1], env);
    }
    evalOr(expr, env) {
        if (expr.length === 1)
            return false;
        for (let i = 1; i < expr.length - 1; ++i) {
            const result = this.evalExpr(expr[i], env);
            if (this.isTrue(result))
                return result;
        }
        return new TailCall(expr[expr.length - 1], env);
    }
    evalIf(expr, env) {
        if (expr.length < 3 || expr.length > 4) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: 'if' requires 2 or 3 arguments. Given: ${givenText}`;
        }
        return this.isTrue(this.evalExpr(expr[1], env)) ? new TailCall(expr[2], env) : new TailCall(expr[3], env);
    }
    evalUnless(expr, env) {
        if (expr.length === 1)
            throw "Error: Empty 'unless'";
        if (expr.length === 2)
            throw "Error: Empty 'unless' body";
        if (this.isTrue(this.evalExpr(expr[1], env)))
            return undefined;
        return this.evalInScope('unless', env, () => this.evalTailList(expr.slice(2), env));
    }
    evalValues(expr, env) {
        return new MultipleValues(this.mapExprList(expr.slice(1), env));
    }
    evalWhen(expr, env) {
        if (expr.length === 1)
            throw "Error: Empty 'when'";
        if (expr.length === 2)
            throw "Error: Empty 'when' body";
        if (!this.isTrue(this.evalExpr(expr[1], env)))
            return undefined;
        return this.evalInScope('when', env, () => this.evalTailList(expr.slice(2), env));
    }
    evalCond(expr, env) {
        const clauses = expr.slice(1);
        return this.evalInScope('cond', env, () => {
            for (const clause of clauses) {
                if (!Array.isArray(clause) || clause.length === 0)
                    throw `Error: Improper 'cond' clause. Given: ${Printer.write(clause)}`;
                const test = isSymbolNamed(clause[0], 'else') ? true : this.evalExpr(clause[0], env);
                if (!this.isTrue(test))
                    continue;
                if (isSymbolNamed(clause[1], '=>')) {
                    if (clause.length !== 3)
                        throw `Error: Improper 'cond' clause. Given: ${Printer.write(clause)}`;
                    return new TailCall([clause[2], this.literalExpr(test)], env);
                }
                return clause.length === 2 ? new TailCall(clause[1], env) : this.evalTailList(clause.slice(1), env);
            }
            return undefined;
        });
    }
    evalCase(expr, env) {
        const key = this.evalExpr(expr[1], env);
        const clauses = expr.slice(2);
        return this.evalInScope('case', env, () => {
            for (const clause of clauses) {
                if (!Array.isArray(clause) || clause.length === 0)
                    throw `Error: Improper 'case' clause. Given: ${Printer.write(clause)}`;
                const datum = clause[0];
                const isElseClause = isSymbolNamed(datum, 'else');
                if (!Array.isArray(datum) && !isElseClause)
                    throw `Error: 'case' requires datum to be in a list. Given: ${Printer.write(datum)}`;
                if (clause.length <= 1)
                    throw `Error: 'case' requires a clause with one or more expressions.`;
                const isMatch = isElseClause || datum.some((e) => valueEqv(e, key));
                if (!isMatch)
                    continue;
                if (isSymbolNamed(clause[1], '=>')) {
                    if (clause.length !== 3)
                        throw `Error: 'case' requires a clause with one or more expressions.`;
                    return new TailCall([clause[2], this.literalExpr(key)], env);
                }
                return clause.length === 2 ? new TailCall(clause[1], env) : this.evalTailList(clause.slice(1), env);
            }
            return undefined;
        });
    }
    evalDisplay(expr, env) {
        const [obj] = this.evalArgs(['any'], expr, env);
        this.options.printer(Printer.display(obj));
    }
    evalNewline(expr, env) {
        this.evalArgs([], expr, env);
        this.options.printer('\r\n');
    }
    evalQuote(expr) {
        if (expr.length !== 2)
            throw "Error: 'quote' requires 1 argument. Given: " + (expr.length - 1);
        return expr[1];
    }
    evalQuasiquote(expr, env) {
        if (expr.length !== 2)
            throw `Error: 'quasiquote' requires 1 argument. Given: ${expr.length - 1}`;
        return this.quasiquoteEval(expr[1], env, 1);
    }
    quasiquoteEval(datum, env, depth) {
        if (isVector(datum))
            return new SchemeVector(this.quasiquoteElements(datum.items, env, depth));
        if (!Array.isArray(datum))
            return datum;
        if (datum.length === 2) {
            if (isSymbolNamed(datum[0], 'unquote')) {
                if (depth === 1)
                    return this.evalExpr(datum[1], env);
                return [SchemeSymbol.intern('unquote'), this.quasiquoteEval(datum[1], env, depth - 1)];
            }
            if (isSymbolNamed(datum[0], 'unquote-splicing')) {
                if (depth === 1)
                    throw "Error: 'unquote-splicing' requires a list context.";
                return [SchemeSymbol.intern('unquote-splicing'), this.quasiquoteEval(datum[1], env, depth - 1)];
            }
            if (isSymbolNamed(datum[0], 'quasiquote'))
                return [SchemeSymbol.intern('quasiquote'), this.quasiquoteEval(datum[1], env, depth + 1)];
        }
        return this.quasiquoteElements(datum, env, depth);
    }
    quasiquoteElements(elements, env, depth) {
        const result = [];
        for (const element of elements) {
            if (depth === 1 && Array.isArray(element) && element.length === 2 && isSymbolNamed(element[0], 'unquote')) {
                result.push(this.evalExpr(element[1], env));
                continue;
            }
            if (depth === 1 &&
                Array.isArray(element) &&
                element.length === 2 &&
                isSymbolNamed(element[0], 'unquote-splicing')) {
                const value = this.evalExpr(element[1], env);
                if (!Array.isArray(value))
                    throw `Error: 'unquote-splicing' requires a list. Given: ${typeName(value)} ${this.argToStr(value)}`;
                result.push(...value);
                continue;
            }
            result.push(this.quasiquoteEval(element, env, depth));
        }
        return result;
    }
    evalFormat(expr, env) {
        if (expr.length < 2)
            throw "Error: 'format' requires a pattern.";
        const form = this.mapExprList(expr.slice(1), env);
        const isPrint = form[0] === true;
        const patternIndex = typeof form[0] === 'string' ? 0 : 1;
        const pattern = form[patternIndex];
        if (pattern === undefined)
            throw "Error: 'format' requires a pattern.";
        if (typeof pattern !== 'string')
            throw `Error: 'format' requires a string pattern. Given: ${typeName(pattern)} ${this.argToStr(pattern)}`;
        const values = form.slice(patternIndex + 1);
        let index = 0;
        let text = '';
        for (let i = 0; i < pattern.length; ++i) {
            if (pattern[i] !== '~') {
                text += pattern[i];
                continue;
            }
            if (i + 1 >= pattern.length)
                throw "Error: 'format' has an incomplete placeholder.";
            const spec = pattern[++i];
            if (spec === '~') {
                text += '~';
                continue;
            }
            if (spec === '%') {
                text += '\n';
                continue;
            }
            if (spec !== 'S' && spec !== 's' && spec !== 'A' && spec !== 'a')
                throw `Error: 'format' has an unknown placeholder: ~${spec}`;
            if (index >= values.length)
                throw "Error: 'format' has not enough arguments for the pattern.";
            const value = values[index++];
            text += spec === 'S' || spec === 's' ? Printer.write(value) : Printer.display(value);
        }
        if (!isPrint)
            return text;
        this.options.printer(text);
    }
    evalDebug(_expr, env) {
        this.isDebug = true;
        const maxLen = 500;
        const envDumpList = [];
        for (let i = Math.min(env.length - 1, 20); i > -1; --i) {
            const keyText = isSymbol(env[i][0]) ? env[i][0].name : String(env[i][0]);
            const envText = Printer.write(env[i][1]);
            const textLine = envText.length > maxLen ? envText.slice(0, maxLen) + '...' : envText;
            envDumpList.push(`${keyText} = ${textLine}`);
        }
        this.options.printer(`Environment:\n${envDumpList.join('\n')}\n`);
    }
    evalRaise(expr, env) {
        if (expr.length !== 2)
            throw `Error: 'raise' requires 1 argument. Given: ${expr.length - 1}`;
        throw this.evalExpr(expr[1], env);
    }
    evalError(expr, env) {
        if (expr.length < 2)
            throw `Error: 'error' requires at least 1 argument. Given: 0 arguments`;
        const args = this.mapExprList(expr.slice(1), env);
        throw args.map((arg) => Printer.display(arg)).join(' ');
    }
    evalParse(expr, env) {
        const [scr] = this.evalArgs(['string'], expr, env);
        return new Parser().parse(scr);
    }
    evalEval(expr, env) {
        const [obj] = this.evalArgs(['any'], expr, env);
        if (Array.isArray(obj) && obj.length > 0 && Array.isArray(obj[0]))
            return this.evalTailList(obj, []);
        return new TailCall(obj, []);
    }
    dumpExpression(expr) {
        this.options.printer(`Expression:\n${Printer.write(expr)}\n`);
    }
    assertArity(expr, argsCount, optionalCount) {
        const formName = isSymbol(expr[0]) ? expr[0].name : String(expr[0]);
        const argText = (count) => (count === 1 ? '1 argument' : count + ' arguments');
        if (optionalCount === 0 && expr.length !== argsCount + 1)
            throw `Error: '${formName}' requires ${argText(argsCount)}. Given: ${argText(expr.length - 1)}`;
        if (optionalCount !== 0 && (expr.length - 1 < argsCount - optionalCount || expr.length - 1 > argsCount)) {
            throw (`Error: '${formName}' requires from ${argText(argsCount - optionalCount)} to ${argText(argsCount)}.` +
                ` Given: ${argText(expr.length - 1)}`);
        }
    }
    assertArgType(name, arg, argType) {
        const formName = isSymbol(name) ? name.name : String(name);
        if (!this.assertType(arg, argType))
            throw `Error: '${formName}' requires ${argType}. Given: ${typeName(arg)} ${this.argToStr(arg)}`;
    }
    argToStr(arg) {
        const maxLength = 25;
        const argText = Printer.display(arg);
        return argText.length > maxLength ? argText.substring(0, maxLength) + '...' : argText;
    }
}
class FileLocalStorage {
    dirPath;
    filePath;
    constructor(dirPath) {
        this.dirPath = dirPath;
        this.filePath = dirPath + '/storage.json';
    }
    getItem(key) {
        const storage = this.readStorage();
        return Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null;
    }
    setItem(key, value) {
        const storage = this.readStorage();
        storage[key] = String(value);
        this.writeStorage(storage);
    }
    readStorage() {
        const fs = require('node:fs');
        if (!fs.existsSync(this.filePath))
            return {};
        const text = fs.readFileSync(this.filePath, 'utf8');
        if (text.trim().length === 0)
            return {};
        try {
            const parsed = JSON.parse(text);
            return parsed && typeof parsed === 'object' ? parsed : {};
        }
        catch {
            return {};
        }
    }
    writeStorage(storage) {
        const fs = require('node:fs');
        fs.mkdirSync(this.dirPath, { recursive: true });
        fs.writeFileSync(this.filePath, JSON.stringify(storage, null, 2), 'utf8');
    }
}
let localStorageLib = null;
function getLocalStorage() {
    if (localStorageLib)
        return localStorageLib;
    if (typeof window !== 'undefined' && window.localStorage)
        localStorageLib = window.localStorage;
    else
        localStorageLib = new FileLocalStorage('./schemy-local-storage');
    return localStorageLib;
}
class HttpClient {
    static get(url, callback) {
        if (typeof window === 'undefined')
            HttpClient.nodeGet(url, callback);
        else
            HttpClient.browserGet(url, callback);
    }
    static nodeGet(url, callback) {
        const lib = url.startsWith('https:') ? require('node:https') : require('node:http');
        const request = lib.get(url, (response) => {
            if (response.statusCode !== 200) {
                response.resume();
                throw `Error: GET: ${url}, status code: ${response.statusCode}`;
            }
            let body = '';
            response.setEncoding('utf8');
            response.on('data', (chunk) => (body += chunk));
            response.on('end', () => callback(body));
        });
        request.on('error', (e) => {
            throw `Error: GET: ${url}, ${e.message}`;
        });
    }
    static browserGet(url, callback) {
        fetch(url)
            .then((response) => {
            if (!response.ok)
                throw new Error(`status code: ${response.status}`);
            return response.text();
        })
            .then((text) => callback(text))
            .catch((e) => {
            throw `Error: GET: ${url}, ${e.message}`;
        });
    }
}
class IoService {
    static get(url, callback) {
        HttpClient.get(url, callback);
    }
    static setItemToLocalStorage(key, item) {
        try {
            if (typeof item === 'string')
                getLocalStorage().setItem(key, item);
            else
                getLocalStorage().setItem(key, JSON.stringify(item));
        }
        catch (e) {
            throw `Error: Set item to local storage: ${key}, ${e.message}`;
        }
    }
    static getItemFromLocalStorage(key) {
        try {
            const value = getLocalStorage().getItem(key);
            return value && JSON.parse(value);
        }
        catch (e) {
            throw 'Error: Get item to local storage: ' + key + ', ' + e.message;
        }
    }
}
class LibManager {
    static getBuiltinLibs(libList, inter) {
        return libList.map((lib) => LibManager.createLib(lib, inter));
    }
    static createLib(libName, inter) {
        switch (libName) {
            case 'core-lib':
                return new CoreLib(inter);
            case 'ext-lib':
                return new ExtLib(inter);
            case 'list-lib':
                return new ListLib(inter);
            case 'vector-lib':
                return new VectorLib(inter);
            case 'string-lib':
                return new StringLib(inter);
            case 'char-lib':
                return new CharLib(inter);
            case 'symbol-lib':
                return new SymbolLib(inter);
            default:
                throw `Error: Unknown lib: ${libName}`;
        }
    }
    static manageImports(codeTree, callback) {
        const code = [];
        let currentCodeIndex = 0;
        searchImports(currentCodeIndex);
        function searchImports(index) {
            for (let i = index; i < codeTree.length; i++) {
                const expr = codeTree[i];
                if (Array.isArray(expr) && expr[0] === 'import') {
                    currentCodeIndex = i;
                    const libUrl = expr[1][1];
                    LibManager.importLibrary(libUrl, libManager_import_ready);
                    return;
                }
                else {
                    code.push(expr);
                }
            }
            callback(code);
        }
        function libManager_import_ready(libCodeTree) {
            code.push(...libCodeTree);
            searchImports(currentCodeIndex + 1);
        }
    }
    static importLibrary(libUrl, callback) {
        if (typeof libUrl !== 'string' || libUrl.length === 0)
            throw 'Error: Empty library name';
        const storedLib = IoService.getItemFromLocalStorage(libUrl);
        if (Array.isArray(storedLib) && storedLib.length > 0) {
            callback(storedLib);
            return;
        }
        const libName = libUrl.substring(libUrl.lastIndexOf('/') + 1);
        IoService.get(libUrl, ioService_get_ready);
        function ioService_get_ready(libText) {
            if (typeof libText !== 'string')
                throw 'Error: Cannot load library content: ' + libName;
            const parser = new Parser();
            const libCode = parser.parse(libText);
            IoService.setItemToLocalStorage(libUrl, libCode);
            callback(libCode);
        }
    }
}
class Options {
    printer = console.log;
    libs = ['core-lib', 'ext-lib', 'list-lib', 'vector-lib', 'string-lib', 'char-lib', 'symbol-lib'];
    extContext = this;
    extFunctions = {};
    constructor() { }
    static parse(options) {
        const evalOptions = new Options();
        if (typeof options.printer === 'function')
            evalOptions.printer = options.printer;
        if (Array.isArray(options.libs))
            evalOptions.libs = options.libs.slice();
        if (options.extContext)
            evalOptions.extContext = options.extContext;
        if (options.extFunctions)
            evalOptions.extFunctions = options.extFunctions;
        return evalOptions;
    }
}
class StringToken {
    value;
    constructor(value) {
        this.value = value;
    }
}
class Parser {
    isOpenParen = (ch) => ['(', '[', '{'].includes(ch);
    isOpenVector = (ch) => ch === '#(';
    isOpenBracket = (ch) => this.isOpenParen(ch) || this.isOpenVector(ch);
    isCloseParen = (ch) => [')', ']', '}'].includes(ch);
    isDelimiter = (ch) => ['(', ')', '[', ']', '{', '}', "'", '`', ',', '"'].includes(ch);
    isWhiteSpace = (ch) => [' ', '\t', '\r', '\n'].includes(ch);
    isLineComment = (ch) => ch === ';';
    isTokenTerminator = (ch) => this.isWhiteSpace(ch) || this.isDelimiter(ch) || this.isLineComment(ch);
    isTextNumber = (tx) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(tx);
    parseNumberLexeme = (tx) => {
        if (this.isTextNumber(tx))
            return Number(tx);
        const radixMatch = /^#([xXbBoO])([+-]?)([0-9a-fA-F]+)$/.exec(tx);
        if (!radixMatch)
            return null;
        const prefix = radixMatch[1].toLowerCase();
        const sign = radixMatch[2];
        const digits = radixMatch[3];
        const radix = prefix === 'x' ? 16 : prefix === 'b' ? 2 : 8;
        const validDigits = radix === 16 ? /^[0-9a-fA-F]+$/ : radix === 2 ? /^[01]+$/ : /^[0-7]+$/;
        if (!validDigits.test(digits))
            return null;
        return parseInt(sign + digits, radix);
    };
    isStringToken(token) {
        return token instanceof StringToken;
    }
    isPunctuationToken(token) {
        return typeof token === 'string';
    }
    parse(codeText) {
        const abbrevList = [
            ["'", 'quote'],
            ['`', 'quasiquote'],
            [',@', 'unquote-splicing'],
            [',', 'unquote']
        ];
        const codeList = this.tokenize(codeText);
        this.checkMatchingParens(codeList);
        const abbrevResolved = this.expandAbbreviations(codeList, abbrevList);
        return this.nest(abbrevResolved);
    }
    expandAbbreviations(codeList, abbrevList) {
        const abbreviations = new Map(abbrevList);
        const expandDatum = (index) => {
            const token = codeList[index];
            const fullForm = this.isPunctuationToken(token) ? abbreviations.get(token) : undefined;
            if (fullForm !== undefined) {
                const [inner, nextIndex] = expandDatum(index + 1);
                return [['(', SchemeSymbol.intern(fullForm), ...inner, ')'], nextIndex];
            }
            if (this.isPunctuationToken(token) && this.isOpenBracket(token)) {
                const output = [token];
                let i = index + 1;
                while (i < codeList.length) {
                    const nextToken = codeList[i];
                    if (this.isPunctuationToken(nextToken) && this.isCloseParen(nextToken)) {
                        output.push(nextToken);
                        return [output, i + 1];
                    }
                    const [expanded, nextIndex] = expandDatum(i);
                    output.push(...expanded);
                    i = nextIndex;
                }
                return [output, i];
            }
            return [[token], index + 1];
        };
        const result = [];
        let i = 0;
        while (i < codeList.length) {
            const [expanded, nextIndex] = expandDatum(i);
            result.push(...expanded);
            i = nextIndex;
        }
        return result;
    }
    readString(code, start) {
        const chars = [];
        let closed = false;
        let j = start + 1;
        while (j < code.length) {
            const c = code[j];
            if (c === '"') {
                closed = true;
                ++j;
                break;
            }
            if (c === '\\') {
                const escaped = code[j + 1];
                if (escaped === undefined)
                    break;
                switch (escaped) {
                    case 'a':
                        chars.push('\x07');
                        j += 2;
                        break;
                    case 'b':
                        chars.push('\b');
                        j += 2;
                        break;
                    case 't':
                        chars.push('\t');
                        j += 2;
                        break;
                    case 'n':
                        chars.push('\n');
                        j += 2;
                        break;
                    case 'r':
                        chars.push('\r');
                        j += 2;
                        break;
                    case '"':
                        chars.push('"');
                        j += 2;
                        break;
                    case '\\':
                        chars.push('\\');
                        j += 2;
                        break;
                    case '|':
                        chars.push('|');
                        j += 2;
                        break;
                    case 'x': {
                        let k = j + 2;
                        let hex = '';
                        while (k < code.length && /[0-9a-fA-F]/.test(code[k])) {
                            hex += code[k];
                            ++k;
                        }
                        if (hex.length === 0 || code[k] !== ';')
                            throw 'Invalid hex string escape!';
                        chars.push(new SchemeChar(parseInt(hex, 16)).value);
                        j = k + 1;
                        break;
                    }
                    default:
                        throw `Unknown string escape sequence: \\${escaped}`;
                }
                continue;
            }
            chars.push(c);
            ++j;
        }
        if (!closed)
            throw 'Unterminated string!';
        return [chars.join(''), j];
    }
    readCharLiteral(code, start) {
        const j = start + 2;
        if (j >= code.length)
            throw 'Unterminated character literal!';
        const firstCodePoint = code.codePointAt(j);
        const firstChar = String.fromCodePoint(firstCodePoint);
        if (this.isWhiteSpace(firstChar))
            throw 'Invalid character literal!';
        if (this.isTokenTerminator(firstChar))
            return [new SchemeChar(firstCodePoint), j + firstChar.length];
        let k = j;
        while (k < code.length && !this.isTokenTerminator(code[k]))
            ++k;
        const lexeme = code.slice(j, k);
        const chars = Array.from(lexeme);
        if (chars.length === 1)
            return [new SchemeChar(chars[0].codePointAt(0)), k];
        const lower = lexeme.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(CHAR_NAME_TO_CODE, lower))
            return [new SchemeChar(CHAR_NAME_TO_CODE[lower]), k];
        if ((lexeme[0] === 'x' || lexeme[0] === 'X') && /^[0-9a-fA-F]+$/.test(lexeme.slice(1)))
            return [new SchemeChar(parseInt(lexeme.slice(1), 16)), k];
        throw `Unknown character name: #\\${lexeme}`;
    }
    readPipeSymbol(code, start) {
        const chars = [];
        let closed = false;
        let j = start + 1;
        while (j < code.length) {
            const c = code[j];
            if (c === '|') {
                closed = true;
                ++j;
                break;
            }
            if (c === '\\') {
                const escaped = code[j + 1];
                if (escaped === undefined)
                    break;
                switch (escaped) {
                    case 'a':
                        chars.push('\x07');
                        j += 2;
                        break;
                    case 'b':
                        chars.push('\b');
                        j += 2;
                        break;
                    case 't':
                        chars.push('\t');
                        j += 2;
                        break;
                    case 'n':
                        chars.push('\n');
                        j += 2;
                        break;
                    case 'r':
                        chars.push('\r');
                        j += 2;
                        break;
                    case '|':
                        chars.push('|');
                        j += 2;
                        break;
                    case '\\':
                        chars.push('\\');
                        j += 2;
                        break;
                    case 'x': {
                        let k = j + 2;
                        let hex = '';
                        while (k < code.length && /[0-9a-fA-F]/.test(code[k])) {
                            hex += code[k];
                            ++k;
                        }
                        if (hex.length === 0 || code[k] !== ';')
                            throw 'Invalid hex symbol escape!';
                        chars.push(new SchemeChar(parseInt(hex, 16)).value);
                        j = k + 1;
                        break;
                    }
                    default:
                        throw `Unknown symbol escape sequence: \\${escaped}`;
                }
                continue;
            }
            chars.push(c);
            ++j;
        }
        if (!closed)
            throw 'Unterminated symbol!';
        return [SchemeSymbol.intern(chars.join('')), j];
    }
    tokenize(code) {
        const output = [];
        let lexeme = '';
        const flushLexeme = () => {
            if (lexeme === '')
                return;
            const numberValue = this.parseNumberLexeme(lexeme);
            if (numberValue !== null)
                output.push(numberValue);
            else if (lexeme === '#t')
                output.push(true);
            else if (lexeme === '#f')
                output.push(false);
            else if (lexeme === 'λ')
                output.push(SchemeSymbol.intern('lambda'));
            else
                output.push(SchemeSymbol.intern(lexeme));
            lexeme = '';
        };
        let i = 0;
        while (i < code.length) {
            const ch = code[i];
            if (ch === '"') {
                flushLexeme();
                const [value, nextIndex] = this.readString(code, i);
                output.push(new StringToken(value));
                i = nextIndex;
                continue;
            }
            if (ch === '#' && code[i + 1] === '\\') {
                flushLexeme();
                const [charValue, nextIndex] = this.readCharLiteral(code, i);
                output.push(charValue);
                i = nextIndex;
                continue;
            }
            if (ch === '|') {
                flushLexeme();
                const [symbolValue, nextIndex] = this.readPipeSymbol(code, i);
                output.push(symbolValue);
                i = nextIndex;
                continue;
            }
            if (ch === '#' && code[i + 1] === '(' && lexeme === '') {
                output.push('#(');
                i += 2;
                continue;
            }
            if (this.isLineComment(ch)) {
                flushLexeme();
                while (i < code.length && code[i] !== '\n')
                    ++i;
                continue;
            }
            if (ch === '#' && code[i + 1] === '|') {
                flushLexeme();
                let depth = 1;
                i += 2;
                while (i < code.length && depth > 0) {
                    if (code[i] === '#' && code[i + 1] === '|') {
                        ++depth;
                        i += 2;
                        continue;
                    }
                    if (code[i] === '|' && code[i + 1] === '#') {
                        --depth;
                        i += 2;
                        continue;
                    }
                    ++i;
                }
                if (depth > 0)
                    throw 'Unterminated range comment!';
                continue;
            }
            if (this.isWhiteSpace(ch)) {
                flushLexeme();
                ++i;
                continue;
            }
            if (ch === ',' && code[i + 1] === '@') {
                flushLexeme();
                output.push(',@');
                i += 2;
                continue;
            }
            if (this.isDelimiter(ch)) {
                flushLexeme();
                output.push(ch);
                ++i;
                continue;
            }
            lexeme += ch;
            ++i;
        }
        flushLexeme();
        return output;
    }
    expandSymbolAbbreviation(input, abbrevChar, fullForm) {
        const output = [];
        for (let i = 0; i < input.length; ++i) {
            const curr = input[i];
            const next = input[i + 1];
            if (curr === abbrevChar && !this.isOpenBracket(next) && next !== abbrevChar) {
                output.push('(', SchemeSymbol.intern(fullForm), next, ')');
                ++i;
            }
            else {
                output.push(curr);
            }
        }
        return output;
    }
    expandListAbbreviation(input, abbrevChar, fullForm) {
        const output = [];
        for (let i = 0, paren = 0, flag = false; i < input.length; i++) {
            const curr = input[i];
            const next = input[i + 1];
            if (!flag && curr === abbrevChar && this.isOpenBracket(next)) {
                output.push('(', SchemeSymbol.intern(fullForm));
                flag = true;
                continue;
            }
            output.push(curr);
            if (flag && this.isOpenBracket(curr))
                ++paren;
            if (flag && this.isCloseParen(curr))
                --paren;
            if (flag && paren === 0) {
                output.push(')');
                flag = false;
            }
        }
        return output.length > input.length ? this.expandListAbbreviation(output, abbrevChar, fullForm) : output;
    }
    nest(input) {
        const root = [];
        const stack = [root];
        for (const token of input) {
            if (this.isStringToken(token)) {
                stack[stack.length - 1].push(token.value);
                continue;
            }
            if (this.isPunctuationToken(token) && this.isOpenBracket(token)) {
                const items = [];
                stack[stack.length - 1].push(this.isOpenVector(token) ? new SchemeVector(items) : items);
                stack.push(items);
                continue;
            }
            if (this.isPunctuationToken(token) && this.isCloseParen(token)) {
                stack.pop();
                continue;
            }
            stack[stack.length - 1].push(token);
        }
        return root;
    }
    checkMatchingParens(codeList) {
        const matchingClose = { '(': ')', '[': ']', '{': '}', '#(': ')' };
        const braceName = {
            '(': 'round',
            ')': 'round',
            '[': 'square',
            ']': 'square',
            '{': 'curly',
            '}': 'curly',
            '#(': 'vector'
        };
        const stack = [];
        for (const token of codeList) {
            if (!this.isPunctuationToken(token))
                continue;
            if (this.isOpenBracket(token)) {
                stack.push(token);
                continue;
            }
            if (!this.isCloseParen(token))
                continue;
            const open = stack.pop();
            if (open === undefined || matchingClose[open] !== token)
                throw `Non-matching ${braceName[token]} braces!`;
        }
        if (stack.length > 0)
            throw `Non-matching ${braceName[stack[stack.length - 1]]} braces!`;
    }
}
if (typeof module === 'object')
    module.exports.Parser = Parser;
class Printer {
    static escapeString(text) {
        let result = '"';
        for (const ch of text) {
            const codePoint = ch.codePointAt(0);
            switch (ch) {
                case '"':
                    result += '\\"';
                    break;
                case '\\':
                    result += '\\\\';
                    break;
                case '\x07':
                    result += '\\a';
                    break;
                case '\b':
                    result += '\\b';
                    break;
                case '\t':
                    result += '\\t';
                    break;
                case '\n':
                    result += '\\n';
                    break;
                case '\r':
                    result += '\\r';
                    break;
                default:
                    result += codePoint < 0x20 || codePoint === 0x7f ? `\\x${codePoint.toString(16)};` : ch;
            }
        }
        return result + '"';
    }
    static escapeSymbol(name) {
        if (isPlainSymbolName(name))
            return name;
        let result = '|';
        for (const ch of name) {
            const codePoint = ch.codePointAt(0);
            switch (ch) {
                case '|':
                    result += '\\|';
                    break;
                case '\\':
                    result += '\\\\';
                    break;
                case '\x07':
                    result += '\\a';
                    break;
                case '\b':
                    result += '\\b';
                    break;
                case '\t':
                    result += '\\t';
                    break;
                case '\n':
                    result += '\\n';
                    break;
                case '\r':
                    result += '\\r';
                    break;
                default:
                    result += codePoint < 0x20 || codePoint === 0x7f ? `\\x${codePoint.toString(16)};` : ch;
            }
        }
        return result + '|';
    }
    static writeChar(char) {
        const name = CHAR_CODE_TO_NAME[char.codePoint];
        if (name !== undefined)
            return `#\\${name}`;
        if (char.codePoint < 0x20 || char.codePoint === 0x7f)
            return `#\\x${char.codePoint.toString(16)}`;
        return `#\\${char.value}`;
    }
    static formatValue(input, displayMode) {
        if (input === undefined)
            return 'undefined';
        if (input === null)
            return '#<unspecified>';
        if (typeof input === 'boolean')
            return input ? '#t' : '#f';
        if (typeof input === 'number')
            return String(input);
        if (typeof input === 'string')
            return displayMode ? input : Printer.escapeString(input);
        if (isChar(input))
            return displayMode ? input.value : Printer.writeChar(input);
        if (isSymbol(input))
            return Printer.escapeSymbol(input.name);
        if (isClosure(input))
            return '#<procedure>';
        if (isBuiltinProc(input))
            return `#<procedure:${input.name}>`;
        if (isMultipleValues(input))
            return `#<values ${input.values.map((v) => Printer.formatValue(v, false)).join(' ')}>`;
        if (Array.isArray(input)) {
            const parts = input.map((item) => Printer.formatValue(item, displayMode));
            return `(${parts.join(' ')})`;
        }
        if (isVector(input)) {
            const parts = input.items.map((item) => Printer.formatValue(item, displayMode));
            return `#(${parts.join(' ')})`;
        }
        if (isLiteralExpr(input))
            return Printer.formatValue(input.value, displayMode);
        return String(input);
    }
    static write(input) {
        return Printer.formatValue(input, false);
    }
    static display(input) {
        return Printer.formatValue(input, true);
    }
    static stringify(input) {
        return Printer.write(input);
    }
}
if (typeof module === 'object')
    module.exports.Printer = Printer;
class Schemy {
    constructor() { }
    evaluate(codeText, optionsParam, callback) {
        const options = optionsParam ? Options.parse(optionsParam) : new Options();
        const parser = new Parser();
        const interpreter = new Interpreter();
        try {
            const ilCode = parser.parse(codeText);
            return interpreter.evalCodeTree(ilCode, options, callback);
        }
        catch (e) {
            if (typeof callback === 'function')
                callback(e.toString());
            else
                return e.toString();
        }
    }
}
if (typeof module === 'object')
    module.exports.Schemy = Schemy;
class SchemeSymbol {
    static pool = new Map();
    name;
    constructor(name) {
        this.name = name;
    }
    static intern(name) {
        let symbol = SchemeSymbol.pool.get(name);
        if (symbol === undefined) {
            symbol = new SchemeSymbol(name);
            SchemeSymbol.pool.set(name, symbol);
        }
        return symbol;
    }
    toString() {
        return this.name;
    }
}
class SchemeChar {
    codePoint;
    value;
    constructor(codePoint) {
        if (!Number.isInteger(codePoint) ||
            codePoint < 0 ||
            codePoint > 0x10ffff ||
            (codePoint >= 0xd800 && codePoint <= 0xdfff))
            throw `Error: Invalid character code point: ${codePoint}`;
        this.codePoint = codePoint;
        this.value = String.fromCodePoint(codePoint);
    }
    static fromString(text) {
        if (text.length === 0)
            throw 'Error: Empty character literal.';
        return new SchemeChar(text.codePointAt(0));
    }
    toString() {
        return this.value;
    }
}
class SchemeVector {
    items;
    constructor(items) {
        this.items = items;
    }
}
class Closure {
    params;
    body;
    env;
    constructor(params, body, env) {
        this.params = params;
        this.body = body;
        this.env = env;
    }
}
class BuiltinProc {
    static pool = new Map();
    name;
    constructor(name) {
        this.name = name;
    }
    static intern(name) {
        let proc = BuiltinProc.pool.get(name);
        if (proc === undefined) {
            proc = new BuiltinProc(name);
            BuiltinProc.pool.set(name, proc);
        }
        return proc;
    }
    toString() {
        return `#<procedure:${this.name}>`;
    }
}
class MultipleValues {
    values;
    constructor(values) {
        this.values = values;
    }
}
class LiteralExpr {
    value;
    constructor(value) {
        this.value = value;
    }
}
const CHAR_NAME_TO_CODE = {
    alarm: 0x07,
    backspace: 0x08,
    delete: 0x7f,
    escape: 0x1b,
    newline: 0x0a,
    null: 0x00,
    nul: 0x00,
    return: 0x0d,
    space: 0x20,
    tab: 0x09
};
const CHAR_CODE_TO_NAME = {
    0x07: 'alarm',
    0x08: 'backspace',
    0x7f: 'delete',
    0x1b: 'escape',
    0x0a: 'newline',
    0x00: 'null',
    0x0d: 'return',
    0x20: 'space',
    0x09: 'tab'
};
function isSymbol(value) {
    return value instanceof SchemeSymbol;
}
function isChar(value) {
    return value instanceof SchemeChar;
}
function isVector(value) {
    return value instanceof SchemeVector;
}
function isClosure(value) {
    return value instanceof Closure;
}
function isBuiltinProc(value) {
    return value instanceof BuiltinProc;
}
function isMultipleValues(value) {
    return value instanceof MultipleValues;
}
function isLiteralExpr(value) {
    return value instanceof LiteralExpr;
}
function isSymbolNamed(value, name) {
    return value instanceof SchemeSymbol && value.name === name;
}
function typeName(value) {
    if (value === undefined)
        return 'undefined';
    if (value === null)
        return 'null';
    if (isSymbol(value))
        return 'symbol';
    if (isChar(value))
        return 'char';
    if (isVector(value))
        return 'vector';
    if (isClosure(value) || isBuiltinProc(value))
        return 'procedure';
    if (isMultipleValues(value))
        return 'values';
    if (Array.isArray(value))
        return 'list';
    return typeof value;
}
function valueEq(obj1, obj2) {
    if (obj1 === obj2)
        return true;
    if (isSymbol(obj1) && isSymbol(obj2))
        return obj1.name === obj2.name;
    if (isChar(obj1) && isChar(obj2))
        return obj1.codePoint === obj2.codePoint;
    return Array.isArray(obj1) && obj1.length === 0 && Array.isArray(obj2) && obj2.length === 0;
}
function valueEqv(obj1, obj2) {
    return valueEq(obj1, obj2);
}
function itemsEqual(items1, items2) {
    if (items1.length !== items2.length)
        return false;
    for (let i = 0; i < items1.length; ++i)
        if (!valueEqual(items1[i], items2[i]))
            return false;
    return true;
}
function valueEqual(obj1, obj2) {
    if (valueEqv(obj1, obj2))
        return true;
    if (isVector(obj1) || isVector(obj2))
        return isVector(obj1) && isVector(obj2) && itemsEqual(obj1.items, obj2.items);
    if (!Array.isArray(obj1) || !Array.isArray(obj2))
        return false;
    return itemsEqual(obj1, obj2);
}
function isPlainSymbolName(name) {
    if (name.length === 0)
        return false;
    if (name === 'λ')
        return false;
    if (name.startsWith('#'))
        return false;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(name))
        return false;
    if (/[\s()[\]{}'`,";|\\]/.test(name))
        return false;
    return true;
}
if (typeof module === 'object') {
    module.exports.SchemeSymbol = SchemeSymbol;
    module.exports.SchemeChar = SchemeChar;
    module.exports.SchemeVector = SchemeVector;
    module.exports.Closure = Closure;
    module.exports.BuiltinProc = BuiltinProc;
    module.exports.MultipleValues = MultipleValues;
    module.exports.LiteralExpr = LiteralExpr;
    module.exports.isSymbol = isSymbol;
    module.exports.isChar = isChar;
    module.exports.isVector = isVector;
    module.exports.typeName = typeName;
    module.exports.valueEq = valueEq;
    module.exports.valueEqv = valueEqv;
    module.exports.valueEqual = valueEqual;
}
class CharLib {
    inter;
    methods = {
        'char=?': this.charEqual,
        'char<?': this.charLower,
        'char>?': this.charGreater,
        'char<=?': this.charLowerOrEqual,
        'char>=?': this.charGreaterOrEqual,
        'char-ci=?': this.charCaseInsensitiveEqual,
        'char-ci<?': this.charCaseInsensitiveLower,
        'char-ci>?': this.charCaseInsensitiveGreater,
        'char-ci<=?': this.charCaseInsensitiveLowerOrEqual,
        'char-ci>=?': this.charCaseInsensitiveGreaterOrEqual,
        'char->integer': this.charToInteger,
        'integer->char': this.integerToChar,
        'char->string': this.charToString,
        'char-upcase': this.charUpcase,
        'char-downcase': this.charDowncase,
        'char-alphabetic?': this.charAlphabetic,
        'char-numeric?': this.charNumeric,
        'char-whitespace?': this.charWhitespace,
        'char-upper-case?': this.charUpperCase,
        'char-lower-case?': this.charLowerCase
    };
    builtinFunc;
    builtinHash = {};
    constructor(interpreter) {
        this.inter = interpreter;
        this.builtinFunc = Object.keys(this.methods);
        for (const func of this.builtinFunc)
            this.builtinHash[func] = true;
    }
    libEvalExpr(expr, env) {
        const name = isSymbol(expr[0]) ? expr[0].name : String(expr[0]);
        return this.methods[name].call(this, expr, env);
    }
    requireChar(form, value) {
        if (!isChar(value))
            throw `Error: '${form}' requires char. Given: ${typeName(value)} ${Printer.display(value)}`;
        return value;
    }
    compareChars(form, expr, env, foldCase, compare) {
        if (expr.length - 1 < 2) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: '${form}' requires at least 2 arguments. Given: ${givenText}`;
        }
        const chars = this.inter
            .mapExprList(expr.slice(1), env)
            .map((value) => this.requireChar(form, value));
        const codes = chars.map((char) => {
            if (!foldCase)
                return char.codePoint;
            const folded = char.value.toLowerCase();
            return folded.codePointAt(0);
        });
        for (let i = 0; i < codes.length - 1; ++i)
            if (!compare(codes[i], codes[i + 1]))
                return false;
        return true;
    }
    charEqual(expr, env) {
        return this.compareChars('char=?', expr, env, false, (a, b) => a === b);
    }
    charLower(expr, env) {
        return this.compareChars('char<?', expr, env, false, (a, b) => a < b);
    }
    charGreater(expr, env) {
        return this.compareChars('char>?', expr, env, false, (a, b) => a > b);
    }
    charLowerOrEqual(expr, env) {
        return this.compareChars('char<=?', expr, env, false, (a, b) => a <= b);
    }
    charGreaterOrEqual(expr, env) {
        return this.compareChars('char>=?', expr, env, false, (a, b) => a >= b);
    }
    charCaseInsensitiveEqual(expr, env) {
        return this.compareChars('char-ci=?', expr, env, true, (a, b) => a === b);
    }
    charCaseInsensitiveLower(expr, env) {
        return this.compareChars('char-ci<?', expr, env, true, (a, b) => a < b);
    }
    charCaseInsensitiveGreater(expr, env) {
        return this.compareChars('char-ci>?', expr, env, true, (a, b) => a > b);
    }
    charCaseInsensitiveLowerOrEqual(expr, env) {
        return this.compareChars('char-ci<=?', expr, env, true, (a, b) => a <= b);
    }
    charCaseInsensitiveGreaterOrEqual(expr, env) {
        return this.compareChars('char-ci>=?', expr, env, true, (a, b) => a >= b);
    }
    charToInteger(expr, env) {
        const [char] = this.inter.evalArgs(['char'], expr, env);
        return char.codePoint;
    }
    integerToChar(expr, env) {
        const [codePoint] = this.inter.evalArgs(['number'], expr, env);
        if (!Number.isInteger(codePoint))
            throw `Error: 'integer->char' requires an integer. Given: ${codePoint}`;
        return new SchemeChar(codePoint);
    }
    charToString(expr, env) {
        const [char] = this.inter.evalArgs(['char'], expr, env);
        return char.value;
    }
    mapCharCase(form, expr, env, toUpper) {
        const [char] = this.inter.evalArgs(['char'], expr, env);
        const mapped = toUpper ? char.value.toUpperCase() : char.value.toLowerCase();
        const chars = Array.from(mapped);
        if (chars.length !== 1)
            return char;
        return new SchemeChar(chars[0].codePointAt(0));
    }
    charUpcase(expr, env) {
        return this.mapCharCase('char-upcase', expr, env, true);
    }
    charDowncase(expr, env) {
        return this.mapCharCase('char-downcase', expr, env, false);
    }
    charAlphabetic(expr, env) {
        const [char] = this.inter.evalArgs(['char'], expr, env);
        return /^\p{L}$/u.test(char.value);
    }
    charNumeric(expr, env) {
        const [char] = this.inter.evalArgs(['char'], expr, env);
        return /^\p{Nd}$/u.test(char.value);
    }
    charWhitespace(expr, env) {
        const [char] = this.inter.evalArgs(['char'], expr, env);
        return /^\s$/u.test(char.value);
    }
    charUpperCase(expr, env) {
        const [char] = this.inter.evalArgs(['char'], expr, env);
        return /^\p{Lu}$/u.test(char.value);
    }
    charLowerCase(expr, env) {
        const [char] = this.inter.evalArgs(['char'], expr, env);
        return /^\p{Ll}$/u.test(char.value);
    }
}
class CoreLib {
    inter;
    methods = {
        'atom?': this.isAtom,
        'boolean?': this.isBoolean,
        'number?': this.isNumber,
        'string?': this.isString,
        'symbol?': this.isSymbol,
        'char?': this.isChar,
        'null?': this.isNull,
        'pair?': this.isPair,
        'list?': this.isList,
        'vector?': this.isVector,
        '+': this.add,
        '-': this.subtract,
        '*': this.multiply,
        '/': this.divide,
        modulo: this.modulo,
        quotient: this.quotient,
        remainder: this.remainder,
        'zero?': this.isZero,
        'even?': this.isEven,
        'odd?': this.isOdd,
        'positive?': this.isPositive,
        'negative?': this.isNegative,
        abs: this.abs,
        min: this.min,
        max: this.max,
        expt: this.expt,
        sqrt: this.sqrt,
        '=': this.numEqual,
        '!=': this.numNotEqual,
        '>': this.numGreater,
        '>=': this.numGreaterOrEqual,
        '<': this.numLower,
        '<=': this.numLowerOrEqual,
        'eq?': this.isEq,
        'eqv?': this.isEqv,
        'equal?': this.isEqual,
        not: this.not,
        'procedure?': this.isProcedure,
        'call-with-values': this.callWithValues
    };
    builtinFunc;
    builtinHash = {};
    constructor(interpreter) {
        this.inter = interpreter;
        this.builtinFunc = Object.keys(this.methods);
        for (const func of this.builtinFunc)
            this.builtinHash[func] = true;
    }
    libEvalExpr(expr, env) {
        const name = isSymbol(expr[0]) ? expr[0].name : String(expr[0]);
        return this.methods[name].call(this, expr, env);
    }
    isAtom(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return !Array.isArray(obj) || obj.length === 0;
    }
    isBoolean(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return typeof obj === 'boolean';
    }
    isNumber(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return typeof obj === 'number';
    }
    isString(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return typeof obj === 'string';
    }
    isSymbol(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return isSymbol(obj);
    }
    isChar(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return isChar(obj);
    }
    isNull(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return Array.isArray(obj) && obj.length === 0;
    }
    isPair(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return Array.isArray(obj) && obj.length > 0;
    }
    isList(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return Array.isArray(obj);
    }
    isVector(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return isVector(obj);
    }
    add(expr, env) {
        let sum = 0;
        for (let i = 1; i < expr.length; ++i) {
            const num = this.inter.evalExpr(expr[i], env);
            if (typeof num !== 'number')
                throw `Error: '+' requires number. Given: ${typeName(num)} ${Printer.display(num)}`;
            sum += num;
        }
        return sum;
    }
    subtract(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        return num1 - num2;
    }
    multiply(expr, env) {
        let res = 1;
        for (let i = 1; i < expr.length; ++i) {
            const num = this.inter.evalExpr(expr[i], env);
            if (typeof num !== 'number')
                throw `Error: '*' requires number. Given: ${typeName(num)} ${Printer.display(num)}`;
            res *= num;
        }
        return res;
    }
    divide(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        if (num2 === 0)
            throw "Error: '/' division by zero.";
        return num1 / num2;
    }
    modulo(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        if (num2 === 0)
            throw "Error: 'modulo' division by zero.";
        return num1 % num2;
    }
    isZero(expr, env) {
        const [num] = this.inter.evalArgs(['number'], expr, env);
        return num === 0;
    }
    quotient(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        if (num2 === 0)
            throw "Error: 'quotient' division by zero.";
        return Math.trunc(num1 / num2);
    }
    remainder(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        if (num2 === 0)
            throw "Error: 'remainder' division by zero.";
        return num1 % num2;
    }
    isEven(expr, env) {
        const [num] = this.inter.evalArgs(['number'], expr, env);
        return num % 2 === 0;
    }
    isOdd(expr, env) {
        const [num] = this.inter.evalArgs(['number'], expr, env);
        return Math.abs(num % 2) === 1;
    }
    isPositive(expr, env) {
        const [num] = this.inter.evalArgs(['number'], expr, env);
        return num > 0;
    }
    isNegative(expr, env) {
        const [num] = this.inter.evalArgs(['number'], expr, env);
        return num < 0;
    }
    abs(expr, env) {
        const [num] = this.inter.evalArgs(['number'], expr, env);
        return Math.abs(num);
    }
    min(expr, env) {
        return this.numericAggregate('min', expr, env, Math.min);
    }
    max(expr, env) {
        return this.numericAggregate('max', expr, env, Math.max);
    }
    numericAggregate(form, expr, env, fn) {
        if (expr.length < 2)
            throw `Error: '${form}' requires at least 1 argument. Given: 0 arguments`;
        const nums = this.inter.mapExprList(expr.slice(1), env);
        for (const num of nums)
            if (typeof num !== 'number')
                throw `Error: '${form}' requires number. Given: ${typeName(num)} ${Printer.display(num)}`;
        return fn(...nums);
    }
    expt(expr, env) {
        const [base, exponent] = this.inter.evalArgs(['number', 'number'], expr, env);
        return Math.pow(base, exponent);
    }
    sqrt(expr, env) {
        const [num] = this.inter.evalArgs(['number'], expr, env);
        return Math.sqrt(num);
    }
    numEqual(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        return num1 === num2;
    }
    numGreater(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        return num1 > num2;
    }
    numLower(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        return num1 < num2;
    }
    numNotEqual(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        return num1 !== num2;
    }
    numGreaterOrEqual(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        return num1 >= num2;
    }
    numLowerOrEqual(expr, env) {
        const [num1, num2] = this.inter.evalArgs(['number', 'number'], expr, env);
        return num1 <= num2;
    }
    isEq(expr, env) {
        const [obj1, obj2] = this.inter.evalArgs(['any', 'any'], expr, env);
        return valueEq(obj1, obj2);
    }
    isEqv(expr, env) {
        const [obj1, obj2] = this.inter.evalArgs(['any', 'any'], expr, env);
        return valueEqv(obj1, obj2);
    }
    isEqual(expr, env) {
        const [obj1, obj2] = this.inter.evalArgs(['any', 'any'], expr, env);
        return valueEqual(obj1, obj2);
    }
    not(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return !this.inter.isTrue(obj);
    }
    isProcedure(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return this.inter.isProcedure(obj);
    }
    callWithValues(expr, env) {
        this.inter.assertArity(expr, 2, 0);
        const produced = this.inter.evalExpr([expr[1]], env);
        const values = isMultipleValues(produced) ? produced.values : [produced];
        return this.inter.evalExpr([expr[2], ...values.map((value) => this.inter.literalExpr(value))], env);
    }
}
class ExtLib {
    inter;
    builtinFunc = [];
    builtinHash = {};
    constructor(interpreter) {
        this.inter = interpreter;
        for (const funcName of Object.keys(this.inter.options.extFunctions)) {
            this.builtinFunc.push(funcName);
            this.builtinHash[funcName] = true;
        }
    }
    libEvalExpr(expr, env) {
        const funcName = isSymbol(expr[0]) ? expr[0].name : String(expr[0]);
        const argsList = this.inter.mapExprList(expr.slice(1), env);
        return this.inter.options.extFunctions[funcName].apply(this.inter.options.extContext, argsList);
    }
}
class ListLib {
    inter;
    methods = {
        list: this.list,
        cons: this.cons,
        car: this.car,
        cdr: this.cdr,
        caar: this.caar,
        cadr: this.cadr,
        cdar: this.cdar,
        cddr: this.cddr,
        caddr: this.caddr,
        cadddr: this.cadddr,
        caddddr: this.caddddr,
        append: this.append,
        length: this.length,
        'list-ref': this.listRef,
        'list-tail': this.listTail,
        'make-list': this.makeList,
        map: this.map,
        'for-each': this.forEach,
        filter: this.filter,
        member: this.member,
        memq: this.memq,
        assoc: this.assoc,
        assq: this.assq,
        'list-copy': this.listCopy,
        last: this.last,
        take: this.take,
        drop: this.drop,
        reverse: this.reverse
    };
    builtinFunc;
    builtinHash = {};
    constructor(interpreter) {
        this.inter = interpreter;
        this.builtinFunc = Object.keys(this.methods);
        for (const func of this.builtinFunc) {
            this.builtinHash[func] = true;
        }
    }
    libEvalExpr(expr, env) {
        const name = isSymbol(expr[0]) ? expr[0].name : String(expr[0]);
        return this.methods[name].call(this, expr, env);
    }
    list(expr, env) {
        if (expr.length === 1)
            return [];
        return this.inter.mapExprList(expr.slice(1), env);
    }
    cons(expr, env) {
        const [obj1, obj2] = this.inter.evalArgs(['any', 'any'], expr, env);
        return Array.isArray(obj2) ? (obj2.length === 0 ? [obj1] : [obj1, ...obj2]) : [obj1, obj2];
    }
    car(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length === 0)
            throw `Error in 'car': Incorrect list structure: ${Printer.write(obj)}`;
        return obj[0];
    }
    cdr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length === 0)
            throw `Error in 'cdr': Incorrect list structure: ${Printer.write(obj)}`;
        return obj.slice(1);
    }
    caar(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || !Array.isArray(obj[0]) || obj[0].length === 0)
            throw `Error in 'caar': Incorrect list structure: ${Printer.write(obj)}`;
        return obj[0][0];
    }
    cdar(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || !Array.isArray(obj[0]) || obj[0].length === 0)
            throw `Error in 'cdar': Incorrect list structure: ${Printer.write(obj)}`;
        return obj[0].slice(1);
    }
    cadr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 2)
            throw `Error in 'cadr': Incorrect list structure: ${Printer.write(obj)}`;
        return obj[1];
    }
    cddr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 2)
            throw `Error in 'cddr': Incorrect list structure: ${Printer.write(obj)}`;
        return obj.slice(2);
    }
    caddr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 3)
            throw `Error in 'caddr': Incorrect list structure: ${Printer.write(obj)}`;
        return obj[2];
    }
    cadddr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 4)
            throw `Error in 'cadddr': Incorrect list structure: ${Printer.write(obj)}`;
        return obj[3];
    }
    caddddr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 5)
            throw `Error in 'caddddr': Incorrect list structure: ${Printer.write(obj)}`;
        return obj[4];
    }
    append(expr, env) {
        if (expr.length === 1)
            return [];
        const items = this.inter.mapExprList(expr.slice(1), env);
        let result = items[0];
        for (let i = 1; i < items.length; ++i) {
            if (!Array.isArray(result))
                throw `Error: 'append' requires list. Given: ${typeName(result)} ${Printer.display(result)}`;
            const item = items[i];
            result = result.length === 0 ? item : result.concat(item);
        }
        return result;
    }
    length(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        return list.length;
    }
    reverse(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        return [...list].reverse();
    }
    makeList(expr, env) {
        const [size, fill] = this.inter.evalArgs(['number', 'any'], expr, env);
        if (!Number.isInteger(size) || size < 0)
            throw `Error: 'make-list' requires a non-negative integer size. Given: ${size}`;
        return new Array(size).fill(fill);
    }
    assertListIndex(form, k, max) {
        if (!Number.isInteger(k) || k < 0 || k > max)
            throw `Error in '${form}': Index out of range: ${k}`;
    }
    listTail(expr, env) {
        const [lst, k] = this.inter.evalArgs(['list', 'number'], expr, env);
        this.assertListIndex('list-tail', k, lst.length);
        return lst.slice(k);
    }
    listRef(expr, env) {
        const [lst, k] = this.inter.evalArgs(['list', 'number'], expr, env);
        this.assertListIndex('list-ref', k, lst.length - 1);
        return lst[k];
    }
    map(expr, env) {
        const proc = expr[1];
        const lists = this.evalLists('map', expr, env);
        const result = [];
        for (let i = 0; i < lists[0].length; ++i) {
            const args = lists.map((list) => this.inter.literalExpr(list[i]));
            result.push(this.inter.evalExpr([proc, ...args], env));
        }
        return result;
    }
    forEach(expr, env) {
        const proc = expr[1];
        const lists = this.evalLists('for-each', expr, env);
        for (let i = 0; i < lists[0].length; ++i) {
            const args = lists.map((list) => this.inter.literalExpr(list[i]));
            this.inter.evalExpr([proc, ...args], env);
        }
    }
    evalLists(form, expr, env) {
        if (expr.length < 3) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: '${form}' requires 2 arguments. Given: ${givenText}`;
        }
        const lists = [];
        for (let i = 2; i < expr.length; ++i) {
            const list = this.inter.evalExpr(expr[i], env);
            if (!Array.isArray(list))
                throw `Error: '${form}' requires a list. Given: ${typeName(list)} ${Printer.display(list)}`;
            lists.push(list);
        }
        const length = lists[0].length;
        if (lists.some((list) => list.length !== length))
            throw `Error: '${form}' requires lists of equal length.`;
        return lists;
    }
    filter(expr, env) {
        this.inter.assertArity(expr, 2, 0);
        const proc = expr[1];
        const list = this.inter.evalExpr(expr[2], env);
        if (!Array.isArray(list))
            throw `Error: 'filter' requires a list. Given: ${typeName(list)} ${Printer.display(list)}`;
        const result = [];
        for (const item of list) {
            const itemExpr = this.inter.literalExpr(item);
            if (this.inter.isTrue(this.inter.evalExpr([proc, itemExpr], env)))
                result.push(item);
        }
        return result;
    }
    member(expr, env) {
        const [obj, list] = this.inter.evalArgs(['any', 'list'], expr, env);
        for (let i = 0; i < list.length; ++i)
            if (valueEqual(obj, list[i]))
                return list.slice(i);
        return false;
    }
    memq(expr, env) {
        const [obj, list] = this.inter.evalArgs(['any', 'list'], expr, env);
        for (let i = 0; i < list.length; ++i)
            if (valueEq(obj, list[i]))
                return list.slice(i);
        return false;
    }
    assoc(expr, env) {
        const [key, alist] = this.inter.evalArgs(['any', 'list'], expr, env);
        for (const entry of alist)
            if (Array.isArray(entry) && entry.length > 0 && valueEqual(entry[0], key))
                return entry;
        return false;
    }
    assq(expr, env) {
        const [key, alist] = this.inter.evalArgs(['any', 'list'], expr, env);
        for (const entry of alist)
            if (Array.isArray(entry) && entry.length > 0 && valueEq(entry[0], key))
                return entry;
        return false;
    }
    listCopy(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        return [...list];
    }
    last(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        if (list.length === 0)
            throw `Error in 'last': Incorrect list structure: ${Printer.write(list)}`;
        return list[list.length - 1];
    }
    take(expr, env) {
        const [list, k] = this.inter.evalArgs(['list', 'number'], expr, env);
        this.assertListIndex('take', k, list.length);
        return list.slice(0, k);
    }
    drop(expr, env) {
        const [list, k] = this.inter.evalArgs(['list', 'number'], expr, env);
        this.assertListIndex('drop', k, list.length);
        return list.slice(k);
    }
}
class StringLib {
    inter;
    methods = {
        string: this.string,
        'make-string': this.makeString,
        'string-append': this.stringAppend,
        'string-length': this.stringLength,
        'string->number': this.stringToNumber,
        'number->string': this.numberToString,
        'string->uppercase': this.stringToUppercase,
        'string-upcase': this.stringToUppercase,
        'string->downcase': this.stringToDowncase,
        'string-downcase': this.stringToDowncase,
        substring: this.substring,
        'string-ref': this.stringRef,
        'string->list': this.stringToList,
        'list->string': this.listToString,
        'string=?': this.stringEqual,
        'string<?': this.stringLower,
        'string>?': this.stringGreater,
        'string<=?': this.stringLowerOrEqual,
        'string>=?': this.stringGreaterOrEqual,
        'string-copy': this.stringCopy,
        'string-ci=?': this.stringEqualCaseInsensitive,
        'string-ci<?': this.stringCaseInsensitiveLower,
        'string-ci>?': this.stringCaseInsensitiveGreater,
        'string-ci<=?': this.stringCaseInsensitiveLowerOrEqual,
        'string-ci>=?': this.stringCaseInsensitiveGreaterOrEqual,
        'string-split': this.stringSplit,
        'string-join': this.stringJoin,
        'string-trim': this.stringTrim,
        'starts-with?': this.startsWith,
        'ends-with?': this.endsWith
    };
    builtinFunc;
    builtinHash = {};
    constructor(interpreter) {
        this.inter = interpreter;
        this.builtinFunc = Object.keys(this.methods);
        for (const func of this.builtinFunc)
            this.builtinHash[func] = true;
    }
    libEvalExpr(expr, env) {
        const name = isSymbol(expr[0]) ? expr[0].name : String(expr[0]);
        return this.methods[name].call(this, expr, env);
    }
    requireString(form, value) {
        if (typeof value !== 'string')
            throw `Error: '${form}' requires string. Given: ${typeName(value)} ${Printer.display(value)}`;
        return value;
    }
    requireChar(form, value) {
        if (!isChar(value))
            throw `Error: '${form}' requires char. Given: ${typeName(value)} ${Printer.display(value)}`;
        return value;
    }
    requireInteger(form, value) {
        if (typeof value !== 'number' || !Number.isInteger(value))
            throw `Error: '${form}' requires integer. Given: ${typeName(value)} ${Printer.display(value)}`;
        return value;
    }
    charIndex(form, value, length) {
        const index = this.requireInteger(form, value);
        if (index < 0 || index > length)
            throw `Error in '${form}': Index out of range: ${index}`;
        return index;
    }
    compareCodePoints(str1, str2) {
        const chars1 = Array.from(str1);
        const chars2 = Array.from(str2);
        const length = Math.min(chars1.length, chars2.length);
        for (let i = 0; i < length; ++i) {
            const cp1 = chars1[i].codePointAt(0);
            const cp2 = chars2[i].codePointAt(0);
            if (cp1 !== cp2)
                return cp1 < cp2 ? -1 : 1;
        }
        return chars1.length === chars2.length ? 0 : chars1.length < chars2.length ? -1 : 1;
    }
    string(expr, env) {
        const args = this.inter.mapExprList(expr.slice(1), env);
        const chars = [];
        for (const arg of args)
            chars.push(this.requireChar('string', arg).value);
        return chars.join('');
    }
    makeString(expr, env) {
        const [size, fill] = (this.inter.evalArgs(['number', ['char', new SchemeChar(0x20)]], expr, env));
        if (!Number.isInteger(size) || size < 0)
            throw `Error: 'make-string' requires a non-negative integer size. Given: ${size}`;
        return fill.value.repeat(size);
    }
    stringAppend(expr, env) {
        const args = this.inter.mapExprList(expr.slice(1), env);
        let result = '';
        for (const arg of args)
            result += this.requireString('string-append', arg);
        return result;
    }
    stringLength(expr, env) {
        const [str] = this.inter.evalArgs(['string'], expr, env);
        return Array.from(str).length;
    }
    stringToNumber(expr, env) {
        const [str, radix] = this.inter.evalArgs(['string', ['number', 10]], expr, env);
        if (![2, 8, 10, 16].includes(radix))
            throw `Error: 'string->number' requires radix 2, 8, 10, or 16. Given: ${radix}`;
        return this.parseNumberString(str, radix);
    }
    parseNumberString(text, radix) {
        let tx = text;
        let base = radix;
        const prefixMatch = /^#([bBoOdDxX])/.exec(tx);
        if (prefixMatch) {
            const prefix = prefixMatch[1].toLowerCase();
            base = prefix === 'b' ? 2 : prefix === 'o' ? 8 : prefix === 'd' ? 10 : 16;
            tx = tx.slice(2);
        }
        if (base === 10 && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(tx))
            return Number(tx);
        const integerMatch = /^([+-]?)([0-9a-fA-F]+)$/.exec(tx);
        if (!integerMatch)
            return false;
        const sign = integerMatch[1];
        const digits = integerMatch[2];
        const validDigits = base === 16 ? /^[0-9a-fA-F]+$/ : base === 2 ? /^[01]+$/ : base === 8 ? /^[0-7]+$/ : /^\d+$/;
        if (!validDigits.test(digits))
            return false;
        const value = parseInt(digits, base);
        return sign === '-' ? -value : value;
    }
    numberToString(expr, env) {
        const [num, radix] = this.inter.evalArgs(['number', ['number', 10]], expr, env);
        if (![2, 8, 10, 16].includes(radix))
            throw `Error: 'number->string' requires radix 2, 8, 10, or 16. Given: ${radix}`;
        if (radix !== 10 && !Number.isInteger(num))
            throw `Error: 'number->string' requires an integer for radix ${radix}. Given: ${num}`;
        return num.toString(radix);
    }
    stringToUppercase(expr, env) {
        const [str] = this.inter.evalArgs(['string'], expr, env);
        return str.toUpperCase();
    }
    stringToDowncase(expr, env) {
        const [str] = this.inter.evalArgs(['string'], expr, env);
        return str.toLowerCase();
    }
    substring(expr, env) {
        const [str, start, end] = (this.inter.evalArgs(['string', 'number', 'number'], expr, env));
        const chars = Array.from(str);
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > chars.length)
            throw `Error in 'substring': Index out of range: ${start} ${end}`;
        return chars.slice(start, end).join('');
    }
    stringRef(expr, env) {
        const [str, k] = this.inter.evalArgs(['string', 'number'], expr, env);
        const chars = Array.from(str);
        if (!Number.isInteger(k) || k < 0 || k >= chars.length)
            throw `Error in 'string-ref': Index out of range: ${k}`;
        return new SchemeChar(chars[k].codePointAt(0));
    }
    stringToList(expr, env) {
        if (expr.length < 2 || expr.length > 4) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: 'string->list' requires from 1 argument to 3 arguments. Given: ${givenText}`;
        }
        const str = this.requireString('string->list', this.inter.evalExpr(expr[1], env));
        const chars = Array.from(str);
        const start = expr.length > 2 ? this.charIndex('string->list', this.inter.evalExpr(expr[2], env), chars.length) : 0;
        const end = expr.length > 3 ? this.charIndex('string->list', this.inter.evalExpr(expr[3], env), chars.length) : chars.length;
        if (end < start)
            throw `Error in 'string->list': Index out of range: ${start} ${end}`;
        return chars.slice(start, end).map((ch) => new SchemeChar(ch.codePointAt(0)));
    }
    listToString(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        const parts = [];
        for (const item of list) {
            const char = this.requireChar('list->string', item);
            parts.push(char.value);
        }
        return parts.join('');
    }
    requireStrings(form, expr, env, minimum) {
        if (expr.length - 1 < minimum) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: '${form}' requires at least ${minimum} arguments. Given: ${givenText}`;
        }
        return this.inter.mapExprList(expr.slice(1), env).map((value) => this.requireString(form, value));
    }
    compareStrings(form, expr, env, test) {
        const strings = this.requireStrings(form, expr, env, 2);
        for (let i = 0; i < strings.length - 1; ++i)
            if (!test(this.compareCodePoints(strings[i], strings[i + 1])))
                return false;
        return true;
    }
    stringEqual(expr, env) {
        return this.compareStrings('string=?', expr, env, (c) => c === 0);
    }
    stringLower(expr, env) {
        return this.compareStrings('string<?', expr, env, (c) => c < 0);
    }
    stringGreater(expr, env) {
        return this.compareStrings('string>?', expr, env, (c) => c > 0);
    }
    stringLowerOrEqual(expr, env) {
        return this.compareStrings('string<=?', expr, env, (c) => c <= 0);
    }
    stringGreaterOrEqual(expr, env) {
        return this.compareStrings('string>=?', expr, env, (c) => c >= 0);
    }
    stringCopy(expr, env) {
        if (expr.length < 2 || expr.length > 4) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: 'string-copy' requires from 1 argument to 3 arguments. Given: ${givenText}`;
        }
        const str = this.requireString('string-copy', this.inter.evalExpr(expr[1], env));
        const chars = Array.from(str);
        const start = expr.length > 2 ? this.charIndex('string-copy', this.inter.evalExpr(expr[2], env), chars.length) : 0;
        const end = expr.length > 3 ? this.charIndex('string-copy', this.inter.evalExpr(expr[3], env), chars.length) : chars.length;
        if (end < start)
            throw `Error in 'string-copy': Index out of range: ${start} ${end}`;
        return chars.slice(start, end).join('');
    }
    compareStringsCaseInsensitive(form, expr, env, test) {
        const strings = this.requireStrings(form, expr, env, 2).map((str) => str.toLowerCase());
        for (let i = 0; i < strings.length - 1; ++i)
            if (!test(this.compareCodePoints(strings[i], strings[i + 1])))
                return false;
        return true;
    }
    stringEqualCaseInsensitive(expr, env) {
        return this.compareStringsCaseInsensitive('string-ci=?', expr, env, (c) => c === 0);
    }
    stringCaseInsensitiveLower(expr, env) {
        return this.compareStringsCaseInsensitive('string-ci<?', expr, env, (c) => c < 0);
    }
    stringCaseInsensitiveGreater(expr, env) {
        return this.compareStringsCaseInsensitive('string-ci>?', expr, env, (c) => c > 0);
    }
    stringCaseInsensitiveLowerOrEqual(expr, env) {
        return this.compareStringsCaseInsensitive('string-ci<=?', expr, env, (c) => c <= 0);
    }
    stringCaseInsensitiveGreaterOrEqual(expr, env) {
        return this.compareStringsCaseInsensitive('string-ci>=?', expr, env, (c) => c >= 0);
    }
    stringSplit(expr, env) {
        const [str, sep] = this.inter.evalArgs(['string', 'string'], expr, env);
        return sep === '' ? Array.from(str) : str.split(sep);
    }
    stringJoin(expr, env) {
        const [list, sep] = this.inter.evalArgs(['list', 'string'], expr, env);
        const parts = [];
        for (const item of list)
            parts.push(this.requireString('string-join', item));
        return parts.join(sep);
    }
    stringTrim(expr, env) {
        const [str] = this.inter.evalArgs(['string'], expr, env);
        return str.trim();
    }
    startsWith(expr, env) {
        const [str, prefix] = this.inter.evalArgs(['string', 'string'], expr, env);
        return str.startsWith(prefix);
    }
    endsWith(expr, env) {
        const [str, suffix] = this.inter.evalArgs(['string', 'string'], expr, env);
        return str.endsWith(suffix);
    }
}
class SymbolLib {
    inter;
    methods = {
        'symbol=?': this.symbolEqual,
        'symbol->string': this.symbolToString,
        'string->symbol': this.stringToSymbol
    };
    builtinFunc;
    builtinHash = {};
    constructor(interpreter) {
        this.inter = interpreter;
        this.builtinFunc = Object.keys(this.methods);
        for (const func of this.builtinFunc)
            this.builtinHash[func] = true;
    }
    libEvalExpr(expr, env) {
        const name = isSymbol(expr[0]) ? expr[0].name : String(expr[0]);
        return this.methods[name].call(this, expr, env);
    }
    symbolEqual(expr, env) {
        if (expr.length - 1 < 2) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: 'symbol=?' requires at least 2 arguments. Given: ${givenText}`;
        }
        const symbols = this.inter.mapExprList(expr.slice(1), env);
        for (const symbol of symbols)
            if (!isSymbol(symbol))
                throw `Error: 'symbol=?' requires symbol. Given: ${typeName(symbol)} ${Printer.display(symbol)}`;
        for (let i = 0; i < symbols.length - 1; ++i)
            if (symbols[i].name !== symbols[i + 1].name)
                return false;
        return true;
    }
    symbolToString(expr, env) {
        const [symbol] = this.inter.evalArgs(['symbol'], expr, env);
        return symbol.name;
    }
    stringToSymbol(expr, env) {
        const [str] = this.inter.evalArgs(['string'], expr, env);
        return SchemeSymbol.intern(str);
    }
}
class VectorLib {
    inter;
    methods = {
        vector: this.vector,
        'make-vector': this.makeVector,
        'vector-length': this.vectorLength,
        'vector-ref': this.vectorRef,
        'vector-set!': this.vectorSet,
        'vector->list': this.vectorToList,
        'list->vector': this.listToVector,
        'vector->string': this.vectorToString,
        'string->vector': this.stringToVector,
        'vector-copy': this.vectorCopy,
        'vector-copy!': this.vectorCopyTo,
        'vector-append': this.vectorAppend,
        'vector-fill!': this.vectorFill,
        'vector-map': this.vectorMap,
        'vector-for-each': this.vectorForEach
    };
    builtinFunc;
    builtinHash = {};
    constructor(interpreter) {
        this.inter = interpreter;
        this.builtinFunc = Object.keys(this.methods);
        for (const func of this.builtinFunc)
            this.builtinHash[func] = true;
    }
    libEvalExpr(expr, env) {
        const name = isSymbol(expr[0]) ? expr[0].name : String(expr[0]);
        return this.methods[name].call(this, expr, env);
    }
    requireVector(form, value) {
        if (!isVector(value))
            throw `Error: '${form}' requires vector. Given: ${typeName(value)} ${Printer.display(value)}`;
        return value;
    }
    requireInteger(form, value) {
        if (typeof value !== 'number' || !Number.isInteger(value))
            throw `Error: '${form}' requires integer. Given: ${typeName(value)} ${Printer.display(value)}`;
        return value;
    }
    requireSize(form, value) {
        if (!Number.isInteger(value) || value < 0)
            throw `Error: '${form}' requires a non-negative integer size. Given: ${value}`;
        return value;
    }
    requireElementIndex(form, value, length) {
        const index = this.requireInteger(form, value);
        if (index < 0 || index >= length)
            throw `Error in '${form}': Index out of range: ${index}`;
        return index;
    }
    requireBoundaryIndex(form, value, length) {
        const index = this.requireInteger(form, value);
        if (index < 0 || index > length)
            throw `Error in '${form}': Index out of range: ${index}`;
        return index;
    }
    evalVector(form, expr, env, index) {
        return this.requireVector(form, this.inter.evalExpr(expr[index], env));
    }
    evalRange(form, expr, env, first, length) {
        const start = expr.length > first ? this.requireBoundaryIndex(form, this.inter.evalExpr(expr[first], env), length) : 0;
        const end = expr.length > first + 1
            ? this.requireBoundaryIndex(form, this.inter.evalExpr(expr[first + 1], env), length)
            : length;
        if (end < start)
            throw `Error in '${form}': Index out of range: ${start} ${end}`;
        return [start, end];
    }
    vector(expr, env) {
        return new SchemeVector(this.inter.mapExprList(expr.slice(1), env));
    }
    makeVector(expr, env) {
        const [size, fill] = this.inter.evalArgs(['number', ['any', null]], expr, env);
        return new SchemeVector(new Array(this.requireSize('make-vector', size)).fill(fill));
    }
    vectorLength(expr, env) {
        const [vec] = this.inter.evalArgs(['vector'], expr, env);
        return vec.items.length;
    }
    vectorRef(expr, env) {
        const [vec, k] = (this.inter.evalArgs(['vector', 'number'], expr, env));
        const index = this.requireElementIndex('vector-ref', k, vec.items.length);
        return vec.items[index];
    }
    vectorSet(expr, env) {
        const [vec, k, obj] = (this.inter.evalArgs(['vector', 'number', 'any'], expr, env));
        const index = this.requireElementIndex('vector-set!', k, vec.items.length);
        vec.items[index] = obj;
    }
    vectorToList(expr, env) {
        this.inter.assertArity(expr, 3, 2);
        const vec = this.evalVector('vector->list', expr, env, 1);
        const [start, end] = this.evalRange('vector->list', expr, env, 2, vec.items.length);
        return vec.items.slice(start, end);
    }
    listToVector(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        return new SchemeVector([...list]);
    }
    vectorToString(expr, env) {
        this.inter.assertArity(expr, 3, 2);
        const vec = this.evalVector('vector->string', expr, env, 1);
        const [start, end] = this.evalRange('vector->string', expr, env, 2, vec.items.length);
        const chars = [];
        for (const item of vec.items.slice(start, end)) {
            if (!isChar(item))
                throw `Error: 'vector->string' requires a vector of chars. Given: ${typeName(item)} ${Printer.display(item)}`;
            chars.push(item.value);
        }
        return chars.join('');
    }
    stringToVector(expr, env) {
        this.inter.assertArity(expr, 3, 2);
        const str = this.inter.evalExpr(expr[1], env);
        if (typeof str !== 'string')
            throw `Error: 'string->vector' requires string. Given: ${typeName(str)} ${Printer.display(str)}`;
        const chars = Array.from(str);
        const [start, end] = this.evalRange('string->vector', expr, env, 2, chars.length);
        const items = chars
            .slice(start, end)
            .map((ch) => new SchemeChar(ch.codePointAt(0)));
        return new SchemeVector(items);
    }
    vectorCopy(expr, env) {
        this.inter.assertArity(expr, 3, 2);
        const vec = this.evalVector('vector-copy', expr, env, 1);
        const [start, end] = this.evalRange('vector-copy', expr, env, 2, vec.items.length);
        return new SchemeVector(vec.items.slice(start, end));
    }
    vectorCopyTo(expr, env) {
        this.inter.assertArity(expr, 5, 2);
        const to = this.evalVector('vector-copy!', expr, env, 1);
        const atValue = this.inter.evalExpr(expr[2], env);
        const from = this.evalVector('vector-copy!', expr, env, 3);
        const [start, end] = this.evalRange('vector-copy!', expr, env, 4, from.items.length);
        const at = this.requireBoundaryIndex('vector-copy!', atValue, to.items.length);
        if (at + end - start > to.items.length)
            throw `Error in 'vector-copy!': Index out of range: ${at} ${end - start}`;
        const copied = from.items.slice(start, end);
        for (let i = 0; i < copied.length; ++i)
            to.items[at + i] = copied[i];
    }
    vectorAppend(expr, env) {
        const vectors = this.inter
            .mapExprList(expr.slice(1), env)
            .map((value) => this.requireVector('vector-append', value));
        const items = [];
        for (const vec of vectors)
            for (const item of vec.items)
                items.push(item);
        return new SchemeVector(items);
    }
    vectorFill(expr, env) {
        this.inter.assertArity(expr, 4, 2);
        const vec = this.evalVector('vector-fill!', expr, env, 1);
        const fill = this.inter.evalExpr(expr[2], env);
        const [start, end] = this.evalRange('vector-fill!', expr, env, 3, vec.items.length);
        for (let i = start; i < end; ++i)
            vec.items[i] = fill;
    }
    evalVectorProcedureArguments(form, expr, env) {
        if (expr.length < 3) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: '${form}' requires at least 2 arguments. Given: ${givenText}`;
        }
        const proc = expr[1];
        const vectors = this.inter
            .mapExprList(expr.slice(2), env)
            .map((value) => this.requireVector(form, value));
        const length = vectors[0].items.length;
        if (vectors.some((vec) => vec.items.length !== length))
            throw `Error: '${form}' requires vectors of equal length.`;
        return { proc, vectors, length };
    }
    applyToVectorElements(proc, vectors, index, env) {
        const args = vectors.map((vec) => this.inter.literalExpr(vec.items[index]));
        return this.inter.evalExpr([proc, ...args], env);
    }
    vectorMap(expr, env) {
        const { proc, vectors, length } = this.evalVectorProcedureArguments('vector-map', expr, env);
        const items = [];
        for (let i = 0; i < length; ++i)
            items.push(this.applyToVectorElements(proc, vectors, i, env));
        return new SchemeVector(items);
    }
    vectorForEach(expr, env) {
        const { proc, vectors, length } = this.evalVectorProcedureArguments('vector-for-each', expr, env);
        for (let i = 0; i < length; ++i)
            this.applyToVectorElements(proc, vectors, i, env);
    }
}
//# sourceMappingURL=schemy.js.map
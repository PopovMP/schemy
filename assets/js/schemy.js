"use strict";
class Env {
    static add(symbol, value, modifier, env) {
        if (value === undefined)
            throw `Error: Cannot set unspecified value to identifier: ${symbol}.`;
        for (let i = env.length - 1; i > -1; --i) {
            const cellKey = env[i][0];
            if (cellKey === '#scope')
                break;
            if (cellKey === symbol)
                throw `Error: Identifier already defined: ${symbol}`;
        }
        env.push([symbol, value, modifier]);
    }
    static set(symbol, value, modifier, env) {
        if (value === undefined)
            throw `Error: Cannot set unspecified value to identifier: ${symbol}.`;
        for (let i = env.length - 1; i > -1; --i) {
            if (env[i][0] === symbol) {
                env[i][1] = value;
                env[i][2] = modifier;
                return;
            }
        }
        throw `Error: Identifier is not defined: ${symbol}`;
    }
    static lookup(symbol, env, libs) {
        for (let i = env.length - 1; i > -1; --i) {
            if (symbol === env[i][0]) {
                const val = env[i][1];
                if (val === null)
                    throw `Error: Unspecified value of identifier: ${symbol}`;
                return val;
            }
        }
        for (const lib of libs)
            if (lib.builtinHash[symbol])
                return symbol;
        throw `Error: Unbound identifier: ${symbol}`;
    }
    static has(symbol, env, libs) {
        if (Env.hasLocal(symbol, env))
            return true;
        for (const lib of libs)
            if (lib.builtinHash[symbol])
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
    mapExprList(exprLst, env) {
        const res = new Array(exprLst.length);
        for (let i = 0; i < exprLst.length; ++i)
            res[i] = this.evalExpr(exprLst[i], env);
        return res;
    }
    evalExpr(expr, env) {
        if (expr === null)
            return null;
        switch (typeof expr) {
            case 'number':
            case 'boolean':
            case 'undefined':
                return expr;
            case 'string':
                return Env.lookup(expr, env, this.libs);
        }
        if (this.isDebug) {
            this.isDebug = false;
            this.dumpExpression(expr);
        }
        const form = expr[0];
        if (form === undefined)
            throw 'Error: Improper function application. Probably: ()';
        if (typeof form === 'string') {
            if (this.builtinHash[form])
                return this.specialForms[form].call(this, expr, env);
            if (Env.hasLocal(form, env))
                return this.evalApplication(expr, env);
            for (let i = 0; i < this.libs.length; ++i)
                if (this.libs[i].builtinHash[form])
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
            case 'scalar':
                return ['string', 'number'].includes(typeof arg);
            default:
                return typeof arg === argType;
        }
    }
    isTrue(obj) {
        return typeof obj !== 'boolean' || obj;
    }
    literalExpr(value) {
        if (typeof value === 'string')
            return ['string', value];
        if (Array.isArray(value) && value[0] === 'string' && value.length === 2 && typeof value[1] === 'string')
            return value;
        if (Array.isArray(value))
            return ['quote', value];
        return value;
    }
    isProcedure(value, env) {
        if (this.isClosure(value))
            return true;
        return typeof value === 'string' && Env.has(value, env, this.libs);
    }
    evalCallArgs(expr, env) {
        const args = Array.isArray(expr) && expr[0] === 'list' ? expr.slice(1) : this.evalExpr(expr, env);
        if (!Array.isArray(args))
            return args;
        for (let i = 0; i < args.length; ++i) {
            const arg = args[i];
            if (typeof arg === 'string')
                args[i] = ['string', arg];
        }
        return args;
    }
    evalApplication(expr, env) {
        const procExpr = expr[0];
        const procId = typeof procExpr === 'string'
            ? procExpr
            : Array.isArray(procExpr) && procExpr[0] === 'lambda'
                ? 'lambda'
                : 'expression';
        const value = typeof procExpr === 'string' ? Env.lookup(procExpr, env, this.libs) : this.evalExpr(procExpr, env);
        const closure = this.resolveAlias(value, env);
        if (typeof closure === 'string' && Env.has(closure, env, this.libs))
            return this.evalExpr([closure, ...expr.slice(1)], env);
        if (!this.isClosure(closure))
            throw `Error: Improper function application. Given: ${Printer.stringify(closure)}`;
        const args = [];
        for (let i = 1; i < expr.length; ++i)
            args[i - 1] = this.evalExpr(expr[i], env);
        const params = closure[1];
        const body = closure[2];
        const closureEnv = closure[3].concat([
            ['#scope', procId],
            ['#args', args],
            ['#name', procId]
        ]);
        const scopeStart = closureEnv.length - 1;
        this.validateParams(params, procId);
        const argsCount = args.length;
        if (Array.isArray(params)) {
            const paramsCount = params.length;
            const dotIndex = params.indexOf('.');
            if (dotIndex >= 0) {
                if (dotIndex > argsCount)
                    throw `Error: Wrong count of arguments of proc ${procId}. Required min ${dotIndex} but given: ${argsCount}`;
            }
            else if (argsCount !== paramsCount) {
                throw `Error: Wrong count of arguments of proc ${procId}. Required ${paramsCount} but given: ${argsCount}`;
            }
            for (let i = 0; i < params.length; ++i) {
                if (params[i] === '.') {
                    Env.add(params[i + 1], args.slice(i), 'arg', closureEnv);
                    break;
                }
                Env.add(params[i], args[i], 'arg', closureEnv);
            }
        }
        else {
            Env.add(params, args, 'arg', closureEnv);
        }
        const res = this.evalExprList(body, closureEnv);
        if (this.isClosure(res)) {
            closureEnv.splice(scopeStart, 1);
        }
        else {
            Env.clear('#scope', closureEnv);
        }
        return res;
    }
    resolveAlias(closure, env) {
        const seen = new Set();
        let current = closure;
        while (typeof current === 'string' && Env.has(current, env, this.libs)) {
            if (seen.has(current)) {
                if (!Env.hasLocal(current, env))
                    break;
                throw `Error: Circular identifier reference: ${current}`;
            }
            seen.add(current);
            const value = Env.lookup(current, env, this.libs);
            if (value === current) {
                if (Env.hasLocal(current, env))
                    throw `Error: Circular identifier reference: ${current}`;
                break;
            }
            current = value;
        }
        return current;
    }
    isClosure(value) {
        return Array.isArray(value) && value[0] === 'closure';
    }
    validateParams(params, procId) {
        if (typeof params === 'string')
            return;
        if (!Array.isArray(params))
            throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.stringify(params)}`;
        let dotIndex = -1;
        for (let i = 0; i < params.length; ++i) {
            if (typeof params[i] !== 'string')
                throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.stringify(params)}`;
            if (params[i] === '.') {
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
        env.push(['#scope', scope]);
        const scopeStart = env.length - 1;
        const res = body();
        if (this.isClosure(res))
            env.splice(scopeStart, 1);
        else
            Env.clear('#scope', env);
        return res;
    }
    evalDefine(expr, env) {
        if (expr.length < 2)
            throw `Error: Improper 'define' syntax. Given: ${Printer.stringify(expr)}`;
        if (typeof expr[1] === 'string') {
            const name = expr[1];
            const value = this.evalExpr(expr[2], env);
            Env.add(name, value, 'define', env);
        }
        else if (Array.isArray(expr[1]) && typeof expr[1][0] === 'string') {
            const name = expr[1][0];
            const params = expr[1][1] === '.' ? expr[1][2] : expr[1].slice(1);
            const body = expr.slice(2);
            const lambda = ['lambda', params, ...body];
            const closure = this.evalExpr(lambda, env);
            Env.add(name, closure, 'closure', env);
        }
        else {
            throw `Error: Improper 'define' syntax. Given: ${Printer.stringify(expr)}`;
        }
    }
    evalDefineValues(expr, env) {
        if (expr.length !== 3 || !Array.isArray(expr[1]))
            throw `Error: Improper 'define-values' syntax. Given: ${Printer.stringify(expr)}`;
        const formals = expr[1];
        for (const formal of formals)
            if (typeof formal !== 'string')
                throw `Error: Improper 'define-values' syntax. Given: ${Printer.stringify(expr)}`;
        const result = this.evalExpr(expr[2], env);
        const values = this.extractMultipleValues(result, formals.length, 'define-values');
        for (let i = 0; i < formals.length; ++i)
            Env.add(formals[i], values[i + 1], 'define-values', env);
    }
    evalSet(expr, env) {
        const name = expr[1];
        const value = this.evalExpr(expr[2], env);
        Env.set(name, value, 'set!', env);
    }
    evalLambda(expr, env) {
        if (expr.length < 3)
            throw `Error: Improper lambda. Given: ${Printer.stringify(expr)}`;
        this.validateParams(expr[1], 'lambda');
        return ['closure', expr[1], expr.slice(2), env];
    }
    evalBegin(expr, env) {
        if (expr.length === 1)
            throw 'Error: Empty begin';
        return this.evalInScope('begin', env, () => this.evalExprList(expr.slice(1), env));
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
            throw `Error: 'apply' requires a list of arguments. Given: ${typeof listArgs} ${this.argToStr(listArgs)}`;
        const callExpr = [proc];
        for (const arg of [...leadingArgs, ...listArgs])
            callExpr.push(this.literalExpr(arg));
        return this.evalExpr(callExpr, env);
    }
    evalLet(expr, env) {
        const proc = expr[0];
        if (expr.length < 3)
            throw `Error: Improper '${proc}' syntax. Missing body.`;
        if (proc === 'let' && typeof expr[1] === 'string' && Array.isArray(expr[2]))
            return this.evalNamedLet(expr, env);
        if (!Array.isArray(expr[1]))
            throw `Error: Improper '${proc}' bindings. Given: ${Printer.stringify(expr[1])}`;
        return this.evalInScope(proc, env, () => {
            if (proc === 'let-values')
                this.bindLetValues(expr[1], env, 'let-values');
            else if (proc === 'let*-values')
                this.bindLetStarValues(expr[1], env, 'let*-values');
            else
                this.bindLetVariables(proc, expr[1], env);
            return this.evalExprList(expr.slice(2), env);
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
        const begin = ['begin', ['define', name, ['lambda', [...vars], ...body]], [name, ...values]];
        return this.evalBegin(begin, env);
    }
    parseVariableBinding(binding, form) {
        if (!Array.isArray(binding) || binding.length !== 2 || typeof binding[0] !== 'string')
            throw `Error: Improper '${form}' binding. Given: ${Printer.stringify(binding)}`;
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
            throw `Error: Improper '${form}' binding. Given: ${Printer.stringify(binding)}`;
        const formals = binding[0];
        for (const formal of formals)
            if (typeof formal !== 'string')
                throw `Error: Improper '${form}' binding. Given: ${Printer.stringify(binding)}`;
        return [formals, binding[1]];
    }
    extractMultipleValues(result, count, form) {
        if (!Array.isArray(result) || result[0] !== 'values')
            throw `Error: Multiple values required in '${form}'`;
        if (result.length - 1 !== count)
            throw `Error: Values count does not match. Required: ${count}, got: ${result.length - 1}`;
        return result;
    }
    bindLetValues(bindings, env, form) {
        const parsed = bindings.map((binding) => this.parseValuesBinding(binding, form));
        const evaluated = parsed.map(([formals, valueExpr]) => {
            const result = this.evalExpr(valueExpr, env);
            return [formals, this.extractMultipleValues(result, formals.length, form)];
        });
        for (const [formals, values] of evaluated)
            for (let i = 0; i < formals.length; ++i)
                Env.add(formals[i], values[i + 1], form, env);
    }
    bindLetStarValues(bindings, env, form) {
        for (const binding of bindings) {
            const [formals, valueExpr] = this.parseValuesBinding(binding, form);
            const result = this.evalExpr(valueExpr, env);
            const values = this.extractMultipleValues(result, formals.length, form);
            for (let i = 0; i < formals.length; ++i)
                Env.add(formals[i], values[i + 1], form, env);
        }
    }
    evalDo(expr, env) {
        if (expr.length < 3)
            throw `Error: Improper 'do' syntax. Given: ${Printer.stringify(expr)}`;
        if (!Array.isArray(expr[1]))
            throw `Error: Improper 'do' bindings. Given: ${Printer.stringify(expr[1])}`;
        if (!Array.isArray(expr[2]) || expr[2].length === 0)
            throw `Error: Improper 'do' test clause. Given: ${Printer.stringify(expr[2])}`;
        const bindings = expr[1].map((binding) => {
            if (!Array.isArray(binding) || binding.length < 2 || binding.length > 3 || typeof binding[0] !== 'string')
                throw `Error: Improper 'do' binding. Given: ${Printer.stringify(binding)}`;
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
            return resultExprs.length === 1 ? this.evalExpr(resultExprs[0], env) : this.evalExprList(resultExprs, env);
        });
    }
    evalAnd(expr, env) {
        let result = true;
        for (let i = 1; i < expr.length; ++i) {
            result = this.evalExpr(expr[i], env);
            if (!this.isTrue(result))
                return result;
        }
        return result;
    }
    evalOr(expr, env) {
        let result = false;
        for (let i = 1; i < expr.length; ++i) {
            result = this.evalExpr(expr[i], env);
            if (this.isTrue(result))
                return result;
        }
        return result;
    }
    evalIf(expr, env) {
        if (expr.length < 3 || expr.length > 4) {
            const given = expr.length - 1;
            const givenText = given === 1 ? '1 argument' : `${given} arguments`;
            throw `Error: 'if' requires 2 or 3 arguments. Given: ${givenText}`;
        }
        return this.isTrue(this.evalExpr(expr[1], env)) ? this.evalExpr(expr[2], env) : this.evalExpr(expr[3], env);
    }
    evalUnless(expr, env) {
        if (expr.length === 1)
            throw "Error: Empty 'unless'";
        if (expr.length === 2)
            throw "Error: Empty 'unless' body";
        if (this.isTrue(this.evalExpr(expr[1], env)))
            return undefined;
        return this.evalInScope('unless', env, () => this.evalExprList(expr.slice(2), env));
    }
    evalValues(expr, env) {
        return ['values', ...this.mapExprList(expr.slice(1), env)];
    }
    evalWhen(expr, env) {
        if (expr.length === 1)
            throw "Error: Empty 'when'";
        if (expr.length === 2)
            throw "Error: Empty 'when' body";
        if (!this.isTrue(this.evalExpr(expr[1], env)))
            return undefined;
        return this.evalInScope('when', env, () => this.evalExprList(expr.slice(2), env));
    }
    evalCond(expr, env) {
        const clauses = expr.slice(1);
        return this.evalInScope('cond', env, () => {
            for (const clause of clauses) {
                if (!Array.isArray(clause) || clause.length === 0)
                    throw `Error: Improper 'cond' clause. Given: ${Printer.stringify(clause)}`;
                const test = clause[0] === 'else' ? true : this.evalExpr(clause[0], env);
                if (!this.isTrue(test))
                    continue;
                if (clause[1] === '=>') {
                    if (clause.length !== 3)
                        throw `Error: Improper 'cond' clause. Given: ${Printer.stringify(clause)}`;
                    return this.evalExpr([clause[2], this.literalExpr(test)], env);
                }
                return clause.length === 2 ? this.evalExpr(clause[1], env) : this.evalExprList(clause.slice(1), env);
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
                    throw `Error: Improper 'case' clause. Given: ${Printer.stringify(clause)}`;
                const datum = clause[0];
                if (!Array.isArray(datum) && datum !== 'else')
                    throw `Error: 'case' requires datum to be in a list. Given: ${Printer.stringify(datum)}`;
                if (clause.length <= 1)
                    throw `Error: 'case' requires a clause with one or more expressions.`;
                const isMatch = datum === 'else' || datum.some((e) => e === key || (e[0] === 'string' && e[1] === key));
                if (!isMatch)
                    continue;
                if (clause[1] === '=>') {
                    if (clause.length !== 3)
                        throw `Error: 'case' requires a clause with one or more expressions.`;
                    return this.evalExpr([clause[2], this.literalExpr(key)], env);
                }
                return clause.length === 2 ? this.evalExpr(clause[1], env) : this.evalExprList(clause.slice(1), env);
            }
            return undefined;
        });
    }
    evalDisplay(expr, env) {
        const [obj] = this.evalArgs(['any'], expr, env);
        this.options.printer(Printer.stringify(obj));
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
        if (!Array.isArray(datum))
            return datum;
        if (datum.length === 2) {
            if (datum[0] === 'unquote') {
                if (depth === 1)
                    return this.evalExpr(datum[1], env);
                return ['unquote', this.quasiquoteEval(datum[1], env, depth - 1)];
            }
            if (datum[0] === 'unquote-splicing') {
                if (depth === 1)
                    throw "Error: 'unquote-splicing' requires a list context.";
                return ['unquote-splicing', this.quasiquoteEval(datum[1], env, depth - 1)];
            }
            if (datum[0] === 'quasiquote')
                return ['quasiquote', this.quasiquoteEval(datum[1], env, depth + 1)];
        }
        const result = [];
        for (const element of datum) {
            if (depth === 1 && Array.isArray(element) && element.length === 2 && element[0] === 'unquote') {
                result.push(this.evalExpr(element[1], env));
                continue;
            }
            if (depth === 1 && Array.isArray(element) && element.length === 2 && element[0] === 'unquote-splicing') {
                const value = this.evalExpr(element[1], env);
                if (!Array.isArray(value))
                    throw `Error: 'unquote-splicing' requires a list. Given: ${typeof value} ${Printer.stringify(value)}`;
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
        const isPrint = typeof form[0] === 'boolean' && form[0];
        const patternIndex = typeof form[0] === 'string' ? 0 : 1;
        const pattern = form[patternIndex];
        if (pattern === undefined)
            throw "Error: 'format' requires a pattern.";
        if (typeof pattern !== 'string')
            throw `Error: 'format' requires a string pattern. Given: ${typeof pattern} ${this.argToStr(pattern)}`;
        const values = form.slice(patternIndex + 1);
        let index = 0;
        let text = '';
        for (let i = 0; i < pattern.length; ++i) {
            if (pattern[i] !== '~') {
                text += pattern[i];
                continue;
            }
            if (i + 1 >= pattern.length)
                throw `Error: 'format' has an incomplete placeholder.`;
            const spec = pattern[++i];
            if (spec === '~') {
                text += '~';
                continue;
            }
            if (spec === '%') {
                text += '\n';
                continue;
            }
            if (index >= values.length)
                throw `Error: 'format' has not enough arguments for the pattern.`;
            text += Printer.stringify(values[index++]);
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
            const envText = Printer.stringify(env[i][1]);
            const textLine = envText.length > maxLen ? envText.slice(0, maxLen) + '...' : envText;
            envDumpList.push(`${env[i][0]} = ${textLine}`);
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
        throw args.map((arg) => Printer.stringify(arg)).join(' ');
    }
    evalParse(expr, env) {
        const [scr] = this.evalArgs(['string'], expr, env);
        return new Parser().parse(scr);
    }
    evalEval(expr, env) {
        const [obj] = this.evalArgs(['any'], expr, env);
        return this.evalCodeTree(obj, this.options);
    }
    dumpExpression(expr) {
        this.options.printer(`Expression:\n${Printer.stringify(expr)}\n`);
    }
    assertArity(expr, argsCount, optionalCount) {
        const argText = (count) => (count === 1 ? '1 argument' : count + ' arguments');
        if (optionalCount === 0 && expr.length !== argsCount + 1)
            throw `Error: '${expr[0]}' requires ${argText(argsCount)}. Given: ${argText(expr.length - 1)}`;
        if (optionalCount !== 0 && (expr.length - 1 < argsCount - optionalCount || expr.length - 1 > argsCount)) {
            throw (`Error: '${expr[0]}' requires from ${argText(argsCount - optionalCount)} to ${argText(argsCount)}.` +
                ` Given: ${argText(expr.length - 1)}`);
        }
    }
    assertArgType(name, arg, argType) {
        if (!this.assertType(arg, argType))
            throw `Error: '${name}' requires ${argType}. Given: ${typeof arg} ${this.argToStr(arg)}`;
    }
    argToStr(arg) {
        const maxLength = 25;
        const argText = Printer.stringify(arg);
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
            case 'string-lib':
                return new StringLib(inter);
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
    libs = ['core-lib', 'ext-lib', 'list-lib', 'string-lib'];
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
class Parser {
    isOpenParen = (ch) => ['(', '[', '{'].includes(ch);
    isCloseParen = (ch) => [')', ']', '}'].includes(ch);
    isDelimiter = (ch) => ['(', ')', '[', ']', '{', '}', "'", '`', ','].includes(ch);
    isWhiteSpace = (ch) => [' ', '\t', '\r', '\n'].includes(ch);
    isLineComment = (ch) => ch === ';';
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
        return token !== null && typeof token === 'object' && token.type === 'string';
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
            const fullForm = typeof token === 'string' ? abbreviations.get(token) : undefined;
            if (fullForm !== undefined) {
                const [inner, nextIndex] = expandDatum(index + 1);
                return [['(', fullForm, ...inner, ')'], nextIndex];
            }
            if (typeof token === 'string' && this.isOpenParen(token)) {
                const output = [token];
                let i = index + 1;
                while (i < codeList.length) {
                    const nextToken = codeList[i];
                    if (typeof nextToken === 'string' && this.isCloseParen(nextToken)) {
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
    tokenize(code) {
        const output = [];
        let lexeme = '';
        const flushLexeme = () => {
            if (lexeme === '')
                return;
            const numberValue = this.parseNumberLexeme(lexeme);
            const value = numberValue !== null
                ? numberValue
                : lexeme === '#t'
                    ? true
                    : lexeme === '#f'
                        ? false
                        : lexeme === 'λ'
                            ? 'lambda'
                            : lexeme;
            output.push(value);
            lexeme = '';
        };
        let i = 0;
        while (i < code.length) {
            const ch = code[i];
            if (ch === '"') {
                flushLexeme();
                const chars = [];
                let closed = false;
                let j = i + 1;
                while (j < code.length) {
                    const c = code[j];
                    if (c === '\\') {
                        const escaped = code[j + 1];
                        if (escaped === undefined)
                            break;
                        switch (escaped) {
                            case 'n':
                                chars.push('\n');
                                break;
                            case 't':
                                chars.push('\t');
                                break;
                            case 'r':
                                chars.push('\r');
                                break;
                            default:
                                chars.push(escaped);
                        }
                        j += 2;
                        continue;
                    }
                    if (c === '"') {
                        if (code[j + 1] === '"') {
                            chars.push('"');
                            j += 2;
                            continue;
                        }
                        closed = true;
                        ++j;
                        break;
                    }
                    chars.push(c);
                    ++j;
                }
                if (!closed)
                    throw 'Unterminated string!';
                output.push({ type: 'string', value: chars.join('') });
                i = j;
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
            if (curr === abbrevChar && !this.isOpenParen(next) && next !== abbrevChar) {
                output.push('(', fullForm, next, ')');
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
            if (!flag && curr === abbrevChar && this.isOpenParen(next)) {
                output.push('(', fullForm);
                flag = true;
                continue;
            }
            output.push(curr);
            if (flag && this.isOpenParen(curr))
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
                stack[stack.length - 1].push(['string', token.value]);
                continue;
            }
            if (typeof token === 'string' && this.isOpenParen(token)) {
                const list = [];
                stack[stack.length - 1].push(list);
                stack.push(list);
                continue;
            }
            if (typeof token === 'string' && this.isCloseParen(token)) {
                stack.pop();
                continue;
            }
            stack[stack.length - 1].push(token);
        }
        return root;
    }
    checkMatchingParens(codeList) {
        const matchingClose = { '(': ')', '[': ']', '{': '}' };
        const braceName = {
            '(': 'round',
            ')': 'round',
            '[': 'square',
            ']': 'square',
            '{': 'curly',
            '}': 'curly'
        };
        const stack = [];
        for (const token of codeList) {
            if (typeof token !== 'string')
                continue;
            if (this.isOpenParen(token)) {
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
    static stringify(input) {
        const texts = [];
        const isOpenParen = (c) => ['{', '[', '('].includes(c);
        const isQuoteAbbrev = (c) => c === "'";
        const lastChar = () => texts[texts.length - 1][texts[texts.length - 1].length - 1];
        const space = () => texts[texts.length - 1].length === 0 || isOpenParen(lastChar()) || isQuoteAbbrev(lastChar()) ? '' : ' ';
        function printClosure(closure) {
            texts.push('lambda (');
            if (Array.isArray(closure[1]))
                loop(closure[1]);
            else
                texts.push(String(closure[1]));
            texts.push(')');
            loop(closure[2]);
        }
        function printQuote(obj) {
            if (Array.isArray(obj)) {
                texts.push(space() + "'(");
                loop(obj);
                texts.push(')');
            }
            else {
                texts.push(space() + "'" + obj);
            }
        }
        function loop(lst) {
            if (lst.length === 0)
                return;
            const element = lst[0];
            if (element === 'closure') {
                printClosure(lst);
                return;
            }
            if (Array.isArray(element)) {
                if (element[0] === 'string') {
                    texts.push(space() + '"' + element[1] + '"');
                }
                else if (element[0] === 'quote') {
                    printQuote(element[1]);
                }
                else {
                    texts.push(space() + '(');
                    loop(element);
                    texts.push(')');
                }
            }
            else {
                const val = String(element);
                const finalVal = val === 'true' ? '#t' : val === 'false' ? '#f' : val;
                texts.push(space() + finalVal);
            }
            loop(lst.slice(1));
        }
        const type = typeof input;
        if (input === undefined)
            return 'undefined';
        if (input === null)
            return `'()`;
        if (type === 'boolean')
            return input ? '#t' : '#f';
        if (type === 'number')
            return String(input);
        if (type === 'string')
            return input;
        if (Array.isArray(input)) {
            if (input.length === 0)
                return '()';
            texts.push('(');
            loop(input);
            texts.push(')');
            return texts.join('');
        }
        return JSON.stringify(input) ?? String(input);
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
class CoreLib {
    inter;
    methods = {
        'atom?': this.isAtom,
        'boolean?': this.isBoolean,
        'number?': this.isNumber,
        'string?': this.isString,
        'null?': this.isNull,
        'pair?': this.isPair,
        'list?': this.isList,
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
        return this.methods[expr[0]].call(this, expr, env);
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
    add(expr, env) {
        let sum = 0;
        for (let i = 1; i < expr.length; ++i) {
            const num = this.inter.evalExpr(expr[i], env);
            if (typeof num !== 'number')
                throw `Error: '+' requires number. Given: ${typeof num} ${Printer.stringify(num)}`;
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
                throw `Error: '*' requires number. Given: ${typeof num} ${Printer.stringify(num)}`;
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
                throw `Error: '${form}' requires number. Given: ${typeof num} ${Printer.stringify(num)}`;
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
        return obj1 === obj2 || (Array.isArray(obj1) && obj1.length === 0 && Array.isArray(obj2) && obj2.length === 0);
    }
    isEqual(expr, env) {
        const [obj1, obj2] = this.inter.evalArgs(['any', 'any'], expr, env);
        return Array.isArray(obj1) || Array.isArray(obj2)
            ? Printer.stringify(obj1) === Printer.stringify(obj2)
            : obj1 === obj2;
    }
    not(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return !this.inter.isTrue(obj);
    }
    isProcedure(expr, env) {
        const [obj] = this.inter.evalArgs(['any'], expr, env);
        return this.inter.isProcedure(obj, env);
    }
    callWithValues(expr, env) {
        this.inter.assertArity(expr, 2, 0);
        const produced = this.inter.evalExpr([expr[1]], env);
        const values = Array.isArray(produced) && produced[0] === 'values' ? produced.slice(1) : [produced];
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
        const funcName = expr[0];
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
        return this.methods[expr[0]].call(this, expr, env);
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
            throw `Error in 'car': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj[0];
    }
    cdr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length === 0)
            throw `Error in 'cdr': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj.slice(1);
    }
    caar(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || !Array.isArray(obj[0]) || obj[0].length === 0)
            throw `Error in 'caar': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj[0][0];
    }
    cdar(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || !Array.isArray(obj[0]) || obj[0].length === 0)
            throw `Error in 'cdar': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj[0].slice(1);
    }
    cadr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 2)
            throw `Error in 'cadr': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj[1];
    }
    cddr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 2)
            throw `Error in 'cddr': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj.slice(2);
    }
    caddr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 3)
            throw `Error in 'caddr': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj[2];
    }
    cadddr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 4)
            throw `Error in 'cadddr': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj[3];
    }
    caddddr(expr, env) {
        const [obj] = this.inter.evalArgs(['list'], expr, env);
        if (!Array.isArray(obj) || obj.length < 5)
            throw `Error in 'caddddr': Incorrect list structure: ${Printer.stringify(obj)}`;
        return obj[4];
    }
    append(expr, env) {
        if (expr.length === 1)
            return [];
        const items = this.inter.mapExprList(expr.slice(1), env);
        let result = items[0];
        for (let i = 1; i < items.length; ++i) {
            if (!Array.isArray(result))
                throw `Error: 'append' requires list. Given: ${typeof result} ${Printer.stringify(result)}`;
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
                throw `Error: '${form}' requires a list. Given: ${typeof list} ${Printer.stringify(list)}`;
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
            throw `Error: 'filter' requires a list. Given: ${typeof list} ${Printer.stringify(list)}`;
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
        const key = this.unwrapString(obj);
        for (let i = 0; i < list.length; ++i)
            if (this.isEqual(key, this.unwrapString(list[i])))
                return list.slice(i);
        return false;
    }
    memq(expr, env) {
        const [obj, list] = this.inter.evalArgs(['any', 'list'], expr, env);
        const key = this.unwrapString(obj);
        for (let i = 0; i < list.length; ++i)
            if (this.isEq(key, this.unwrapString(list[i])))
                return list.slice(i);
        return false;
    }
    assoc(expr, env) {
        const [key, alist] = this.inter.evalArgs(['any', 'list'], expr, env);
        const lookup = this.unwrapString(key);
        for (const entry of alist)
            if (Array.isArray(entry) && entry.length > 0 && this.isEqual(this.unwrapString(entry[0]), lookup))
                return entry;
        return false;
    }
    assq(expr, env) {
        const [key, alist] = this.inter.evalArgs(['any', 'list'], expr, env);
        const lookup = this.unwrapString(key);
        for (const entry of alist)
            if (Array.isArray(entry) && entry.length > 0 && this.isEq(this.unwrapString(entry[0]), lookup))
                return entry;
        return false;
    }
    unwrapString(item) {
        if (Array.isArray(item) && item.length === 2 && item[0] === 'string' && typeof item[1] === 'string')
            return item[1];
        return item;
    }
    listCopy(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        return [...list];
    }
    last(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        if (list.length === 0)
            throw `Error in 'last': Incorrect list structure: ${Printer.stringify(list)}`;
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
    isEq(obj1, obj2) {
        return obj1 === obj2 || (Array.isArray(obj1) && obj1.length === 0 && Array.isArray(obj2) && obj2.length === 0);
    }
    isEqual(obj1, obj2) {
        return Array.isArray(obj1) || Array.isArray(obj2)
            ? Printer.stringify(obj1) === Printer.stringify(obj2)
            : obj1 === obj2;
    }
}
class StringLib {
    inter;
    methods = {
        string: this.string,
        'string-append': this.stringAppend,
        'string-length': this.stringLength,
        'string->number': this.stringToNumber,
        'string->uppercase': this.stringToUppercase,
        'string->downcase': this.stringToDowncase,
        substring: this.substring,
        'string-ref': this.stringRef,
        'string->list': this.stringToList,
        'list->string': this.listToString,
        'string=?': this.stringEqual,
        'string<?': this.stringLower,
        'string>?': this.stringGreater,
        'string-ci=?': this.stringEqualCaseInsensitive,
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
        return this.methods[expr[0]].call(this, expr, env);
    }
    string(expr, env) {
        if (expr.length !== 2)
            throw "Error: 'string' requires 1 argument. Given: " + (expr.length - 1);
        if (typeof expr[1] === 'string')
            return expr[1];
        const value = this.inter.evalExpr(expr[1], env);
        if (typeof value !== 'string')
            throw `Error: 'string' requires string. Given: ${typeof value} ${Printer.stringify(value)}`;
        return value;
    }
    stringAppend(expr, env) {
        return this.inter
            .mapExprList(expr.slice(1), env)
            .map(Printer.stringify)
            .reduce((acc, e) => acc + e, '');
    }
    stringLength(expr, env) {
        const [str] = this.inter.evalArgs(['string'], expr, env);
        return str.length;
    }
    stringToNumber(expr, env) {
        const [str] = this.inter.evalArgs(['string'], expr, env);
        return Number(str);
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
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > str.length)
            throw `Error in 'substring': Index out of range: ${start} ${end}`;
        return str.slice(start, end);
    }
    stringRef(expr, env) {
        const [str, k] = this.inter.evalArgs(['string', 'number'], expr, env);
        if (!Number.isInteger(k) || k < 0 || k >= str.length)
            throw `Error in 'string-ref': Index out of range: ${k}`;
        return str[k];
    }
    stringToList(expr, env) {
        const [str] = this.inter.evalArgs(['string'], expr, env);
        return Array.from(str);
    }
    listToString(expr, env) {
        const [list] = this.inter.evalArgs(['list'], expr, env);
        const parts = [];
        for (const item of list) {
            const str = this.itemToString(item);
            if (str === null)
                throw `Error: 'list->string' requires a list of strings. Given: ${Printer.stringify(list)}`;
            parts.push(str);
        }
        return parts.join('');
    }
    stringEqual(expr, env) {
        const [str1, str2] = this.inter.evalArgs(['string', 'string'], expr, env);
        return str1 === str2;
    }
    stringLower(expr, env) {
        const [str1, str2] = this.inter.evalArgs(['string', 'string'], expr, env);
        return str1 < str2;
    }
    stringGreater(expr, env) {
        const [str1, str2] = this.inter.evalArgs(['string', 'string'], expr, env);
        return str1 > str2;
    }
    stringEqualCaseInsensitive(expr, env) {
        const [str1, str2] = this.inter.evalArgs(['string', 'string'], expr, env);
        return str1.toLowerCase() === str2.toLowerCase();
    }
    stringSplit(expr, env) {
        const [str, sep] = this.inter.evalArgs(['string', 'string'], expr, env);
        return str.split(sep);
    }
    stringJoin(expr, env) {
        const [list, sep] = this.inter.evalArgs(['list', 'string'], expr, env);
        const parts = [];
        for (const item of list) {
            const str = this.itemToString(item);
            if (str === null)
                throw `Error: 'string-join' requires a list of strings. Given: ${Printer.stringify(list)}`;
            parts.push(str);
        }
        return parts.join(sep);
    }
    itemToString(item) {
        if (typeof item === 'string')
            return item;
        if (Array.isArray(item) && item.length === 2 && item[0] === 'string' && typeof item[1] === 'string')
            return item[1];
        return null;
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
//# sourceMappingURL=schemy.js.map
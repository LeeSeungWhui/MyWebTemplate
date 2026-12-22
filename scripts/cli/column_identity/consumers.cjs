// Babel only parses the selected sources. No project imports are loaded or evaluated.
'use strict';
const fs = require('node:fs');
const path = require('node:path').posix;
const parser = require(process.argv[2]);
const { sources, operations } = JSON.parse(fs.readFileSync(0, 'utf8'));
const findings = [], blocked = [];
const location = node => [node.loc.filename, node.loc.start.line];
const block = (node, reason) => blocked.push([...location(node), reason]);
const name = node => node?.name ?? (node?.type === 'StringLiteral' ? node.value : undefined);
const member = node => node?.type === 'MemberExpression' || node?.type === 'OptionalMemberExpression';
const key = node => node?.computed && node.property?.type !== 'StringLiteral' ? undefined : name(node?.property ?? node);
const func = node => ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression', 'ClassMethod'].includes(node?.type);
const props = node => node?.type === 'ObjectExpression' || node?.type === 'ObjectPattern' ? node.properties : [];
const prop = (node, field) => props(node).find(p => name(p.key) === field)?.value;
const unwrap = node => ['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression'].includes(node?.type)
  ? unwrap(node.expression) : node;
const literal = node => node?.type === 'StringLiteral' ? node.value : undefined;
const clean = value => typeof value === 'string' && /^[\w$.<>-]{1,96}$/.test(value) ? value : '<unlinked>';
const entries = value => Object.entries(value ?? {});
const unknown = { kind: 'unknown' };
const field = (kind, key, edge, node) => ({kind, key, edge, node});
const obj = () => ({kind: 'object', fields: new Map()});
const get = (value, k) => value?.fields?.get(k)?.value;
const put = (value, k, item, node) => value.fields.set(k, {value: item, node});
const first = value => Object.values(value)[0];
const output = op => ({kind: op.groups.length ? 'result' : 'row', op, path:[]});
const source = (op, group) => ({kind: 'input', op, group});
const packet = op => ({kind: 'packet', op});
const seen = new Set();
const parents = new WeakMap();
const origins = value => value?.choices ?? [value ?? unknown];
const opaque = node => ({kind:'opaque',node});
const absent = {kind:'absent'};
const listMethods = new Set(['map','slice','sort','toSorted','find','filter','some']);
const linkedList = value => value?.kind === 'list' || value?.choices?.some(v => v.kind === 'list');
const linkedRow = value => value?.kind === 'row' || value?.rowOp ||
  value?.choices?.some(v => v.kind === 'row' || v.rowOp);
function listPattern(pattern, value) {
  if (!linkedList(value)) return false;
  if (pattern.type === 'ArrayPattern' || pattern.type === 'ObjectPattern' &&
      props(pattern).some(p => p.computed || name(p.key) !== 'length')) {
    block(pattern,'unresolved list destructuring');
    return true;
  }
  return false;
}
function arrayValue(node, read, collect) {
  // Only a single spread is an identity-preserving defensive copy. Preserve
  // the projected row as well as the owner through sort/filter/map.
  const elements = collect ? [] : null;
  for (const part of node.elements) {
    if (!collect && part?.type !== 'SpreadElement') continue;
    const spread = part?.type === 'SpreadElement';
    const value = read(spread ? part.argument : part);
    if (spread && (linkedList(value) || linkedRow(value))) {
      if (node.elements.length === 1 && value.kind === 'list') return value;
      block(part,'unresolved list spread');
      return unknown;
    }
    elements?.push(value);
  }
  return elements ? {kind:'array',elements} : unknown;
}
function listArgument(node, args) {
  if (!args.some(linkedList)) return false;
  if (name(node.callee.object) !== 'Array' || key(node.callee) !== 'isArray')
    block(node,'unresolved list argument');
  return true;
}
const constant = n => ['NullLiteral','NumericLiteral','StringLiteral','BooleanLiteral'].includes(n?.type);
const nullish = n => n?.type === 'NullLiteral' || name(n) === 'undefined';
const fallback = n => nullish(n) || n?.type === 'NumericLiteral' && n.value === 0 ||
  n?.type === 'StringLiteral' && n.value === '' || n?.type === 'ArrayExpression' && !n.elements.length;
function known(n, env) {
  if (constant(n)) return Boolean(n.value);
  const bound = n?.type === 'Identifier' && env?.get(n.name);
  if (bound?.kind === 'literal') return Boolean(bound.value);
  if (n?.type === 'UnaryExpression' && n.operator === '!') {
    const arg = known(n.argument,env);
    if (arg !== undefined) return !arg;
  }
  return undefined;
}
function logicalArm(n, env) {
  const bound = n.left.type === 'Identifier' && env?.get(n.left.name);
  if (n.operator === '??') {
    if (bound?.kind === 'literal') return bound.value == null ? n.right : n.left;
    return nullish(n.left) ? n.right : constant(n.left) ? n.left : null;
  }
  const test = known(n.left,env);
  return test === undefined ? null : test === (n.operator === '||') ? n.left : n.right;
}
// Join record fields independently; branches do not fan out into path products.
function join(left, right, node) {
  if (left === undefined || left === right) return right;
  if (right === undefined) return left;
  if (left.fields && right.fields) {
    const result = obj();
    result.node = node;
    result.search = left.search || right.search;
    result.unresolved = left.unresolved ?? right.unresolved;
    const keys = new Set([...left.fields.keys(),...right.fields.keys()]);
    for (const k of keys) {
      const a = left.fields.get(k), b = right.fields.get(k);
      put(result,k,join(a?.value ?? absent,b?.value ?? absent,node),b?.node ?? a.node);
    }
    return result;
  }
  const choices = new Map();
  for (const v of [...origins(left), ...origins(right)]) {
    const id = v.fields || ['opaque','literal'].includes(v.kind) ? v :
      [v.kind,v.key,v.group,v.op?.route,v.edge?.statement,v.edge?.column].join(':');
    choices.set(id,v);
  }
  return choices.size === 1 ? choices.values().next().value : {kind:'choice',choices:[...choices.values()],node};
}
function fork(env) {
  const copied = new Map();
  function clone(value) {
    if (!value?.fields) return value;
    if (copied.has(value)) return copied.get(value);
    const copy = {...value,fields:new Map()};
    copied.set(value,copy);
    for (const [key,slot] of value.fields) put(copy,key,clone(slot.value),slot.node);
    return copy;
  }
  return new Map([...env].map(([k,v]) => [k,clone(v)]));
}
function issue(op, stage, expected, actual, node, edge, candidates = []) {
  if (edge) candidates = op.alternatives[`${edge.role}:${edge.column}`] ?? candidates;
  const hit = [operations.indexOf(op), stage, expected, clean(actual), ...location(node), edge ?? null, candidates];
  // Two expressions on the same source line are distinct observations. A
  // second walk of the same AST node through an alias is not.
  const id = `${node?.start}:${JSON.stringify(hit)}`;
  if (!seen.has(id)) findings.push(hit);
  seen.add(id);
}
function *walk(node, nested = true, parent) {
  if (!node?.type) return;
  if (parent && !parents.has(node)) parents.set(node, parent);
  yield node;
  if (!nested && func(node)) return;
  for (const [k,v] of Object.entries(node)) {
    if (['loc','extra','leadingComments','trailingComments','innerComments','typeAnnotation','returnType'].includes(k)) continue;
    if (Array.isArray(v)) for (const child of v) yield* walk(child, nested, node);
    else if (v?.type) yield* walk(v, nested, node);
  }
}
function missing(op, stage, expected, present, node) {
  const absent = Object.keys(expected).filter(k => !present.has(k));
  for (const k of absent) issue(op, stage, k, '<missing>', node, expected[k]);
}
function linked(op, group, k) {
  const expected = group === 'response' ? op.outputs : op.inputs[group];
  return Object.hasOwn(expected,k) ? expected[k] : Object.hasOwn(op.links[group] ?? {},k) ? op.links[group][k] : null;
}
function canonical(op, group, k) {
  const edge = linked(op,group,k);
  return edge ? camel(edge.column) : k;
}
function rejectsMismatch(node) {
  let p = parents.get(node);
  while (p?.type === 'LogicalExpression' && p.operator === '||') p = parents.get(p);
  if (p?.type !== 'IfStatement') return false;
  const exit = p.consequent.type === 'BlockStatement' ? p.consequent.body.at(-1) : p.consequent;
  return exit?.type === 'ThrowStatement';
}
function queryIdentity(value) {
  return value?.group === 'query' && value.edge && `${value.op.route}:${value.key}:${value.edge.column}`;
}
function guardFor(test, truth) {
  if (test?.operator === '!') return guardFor(test.argument,!truth);
  if (['===','!==','==','!='].includes(test?.operator) && nullish(test.right))
    return guardFor(test.left, ['!=','!=='].includes(test.operator) === truth);
  return {guard:test,truth};
}
function sameBinding(a, b) {
  return a?.type === 'Identifier' && b?.type === 'Identifier' && a.name === b.name && binding(a)?.id === binding(b)?.id;
}
function local(node) {
  const seen = new Set();
  while (node?.type === 'Identifier' && !seen.has(node)) {
    seen.add(node);
    const d = binding(node);
    if (!d?.init || d.mutable || d.property || d.index !== undefined) break;
    node = d.init;
  }
  return node;
}
function compareField(op, expected, k, node, stage, candidate) {
  if (Object.hasOwn(expected, k)) return expected[k];
  // Observed service and caller links identify the offending origin, never
  // authorize a different spelling. Don't guess the first of unrelated columns.
  const group = op.outputs === expected ? 'response' : Object.keys(op.inputs).find(g => op.inputs[g] === expected);
  const observed = op.links[group];
  const observedEdge = observed && Object.hasOwn(observed,k) ? observed[k] : null;
  if (op.incomplete && !observedEdge && !candidate) return;
  const edge = observedEdge ?? candidate ?? (Object.keys(expected).length === 1 ? first(expected) : null);
  issue(op, stage, edge ? camel(edge.column) : 'not accepted', k, node, edge, edge ? [] : Object.values(expected));
}
function camel(column) {
  return column.toLowerCase().replace(/_([a-z0-9])/g, (_, ch) => ch.toUpperCase());
}
function checkObject(op, kind, value, node, stage, complete) {
  const expected = op.inputs[kind];
  if (value?.choices) {
    for (const actual of value.choices) checkObject(op,kind,actual,node,stage,complete);
    return;
  }
  if (value?.kind === 'opaque') { block(value.node,'unresolved request projection'); return; }
  if (value?.kind === 'input' && value.group === kind) return;
  if (value?.unresolved) block(value.unresolved, 'unresolved request spread');
  if (!value?.fields) {
    if (complete && first(expected)) issue(op, stage, kind, '<missing>', node, first(expected));
    return;
  }
  if (complete) missing(op, stage, expected, value.fields, node);
  for (const [k, slot] of value.fields) {
    if (kind === 'query' && op.controls.includes(k)) continue;
    for (const v of origins(slot.value)) {
      if (v.kind === 'opaque') { block(v.node,'unresolved request field'); continue; }
      if (v.kind === 'absent' && (kind === 'query' || kind === 'body' && op.partial)) continue;
      const edge = compareField(op, expected, k, slot.node, stage, v.edge);
      if (edge && v.group && v.group !== kind)
        issue(op, `${stage} source`, `${kind}.${k}`, `${v.group}.${v.key}`, slot.node, edge);
      else if (edge && (v.key && v.key !== k || complete && !['field','read','input'].includes(v.kind)))
        issue(op, `${stage} value`, k, v.key === k ? '<unlinked>' : v.key, slot.node, edge);
    }
  }
}

// Resolve only constants and parameters in the lexical scope of a call. No
// global name registry: two components may both call a local variable `body`.
function binding(ref) {
  if (ref?.type !== 'Identifier') return null;
  let closure = false;
  for (let p = parents.get(ref); p; p = parents.get(p)) {
    if (p.type === 'BlockStatement' || p.type === 'Program') {
      for (const stmt of p.body) {
        if (stmt.type === 'FunctionDeclaration' && name(stmt.id) === ref.name) return {init:stmt,id:stmt.id};
        if (stmt.type !== 'VariableDeclaration' || !closure && stmt.start >= ref.start) continue;
        for (const d of stmt.declarations) {
          if (name(d.id) === ref.name) return {id:d.id,init:unwrap(d.init), mutable:stmt.kind !== 'const'};
          if (d.id.type === 'ArrayPattern') {
            const index = d.id.elements.findIndex(p => name(p) === ref.name);
            if (index >= 0) return {id:d.id.elements[index],init:unwrap(d.init),index,mutable:stmt.kind !== 'const'};
          }
          for (const entry of props(d.id)) if (name(entry.value) === ref.name)
            return {id:entry.value,init:unwrap(d.init), property:name(entry.key), mutable:stmt.kind !== 'const'};
        }
      }
    }
    if (func(p)) {
      closure = true;
      for (const [index,param] of p.params.entries()) {
        if (name(param) === ref.name) return {id:param,fn:p,index};
        for (const entry of props(param)) if (name(entry.value) === ref.name)
          return {id:entry.value,fn:p,index,property:name(entry.key)};
      }
    }
  }
  return null;
}
function submittedForm(fn) {
  const p = parents.get(fn);
  if (name(p?.key) !== 'onSubmit') return;
  const options = parents.get(p);
  if (key(parents.get(options)?.callee) === 'useAppForm') return options;
}

class ActualInput {
  constructor(program, op, stage, roots = new Set(), dispatch) {
    this.program = program;
    this.op = op;
    this.stage = stage;
    this.roots = roots;
    this.dispatch = dispatch;
    this.seeds = new Map();
    this.changes = new Map();
    this.tracing = new Set();
    this.formKeys = null;
  }
  // The submit callback and simple single-caller helpers preserve a finite
  // shape. An arbitrary expression, even after an explicit property, may
  // overwrite an earlier field and therefore cannot be ignored.
  shape(raw) {
    const node = unwrap(raw);
    if (!node) return new Map();
    if (this.tracing.has(node)) { block(node,'cyclic request projection'); return new Map(); }
    this.tracing.add(node);
    try {
      if (node.type === 'ConditionalExpression') {
        const test = this.branch(node.test);
        if (test !== undefined) return this.shape(test ? node.consequent : node.alternate);
        const left = this.shape(node.consequent), right = this.shape(node.alternate);
        const fields = new Map();
        for (const k of new Set([...left.keys(),...right.keys()])) {
          const choices = [left.get(k),right.get(k)].flatMap(slot => slot?.choices ?? [slot]);
          fields.set(k,{node,choices});
        }
        return fields;
      }
      if (node.type === 'ObjectExpression') {
        const fields = new Map();
        for (const p of props(node)) {
          if (p.type === 'SpreadElement') {
            // A spread transfers slots, it does not declare them. The last
            // property wins; diagnose surviving slots only, at their origin.
            for (const [k,slot] of this.shape(p.argument)) fields.set(k,slot);
          } else {
            const k = p.computed ? literal(p.key) : name(p.key);
            if (!k || p.type !== 'ObjectProperty') block(p,'dynamic request field');
            else fields.set(k,{node:p,expr:p.value});
          }
        }
        return fields;
      }
      if (node.type === 'Identifier') {
        const d = binding(node);
        if (d?.id) this.roots.add(d.id);
        if (this.seeds.has(d?.id)) return this.seeds.get(d.id);
        if (d?.init && !d.mutable && !d.property) return this.shape(d.init);
        if (d?.fn) {
          if (this.args?.has(d.id)) return this.shape(this.args.get(d.id));
          const form = submittedForm(d.fn);
          if (form && d.property === 'value') {
            const shape = this.declared(prop(form,'defaultValues'));
            this.formKeys = new Set(shape.keys());
            return shape;
          }
          const holder = parents.get(d.fn);
          const token = name(d.fn.id ?? holder?.id);
          const calls = this.program.calls.filter(c => token && name(c.callee) === token && binding(c.callee)?.init === d.fn);
          if (calls.length === 1 && calls[0].arguments[d.index]) return this.shape(calls[0].arguments[d.index]);
        }
      }
      if (node.type === 'CallExpression' && key(node.callee) === 'parse') {
        const schema = this.program.resolve(node.callee.object);
        if (key(schema?.callee) === 'object') {
          const fields = this.declared(schema.arguments[0]);
          const source = binding(node.arguments[0]);
          const form = source?.fn && submittedForm(source.fn);
          if (form) this.formKeys = new Set(this.declared(prop(form,'defaultValues')).keys());
          return fields;
        }
      }
      if (this.stage === 'rn submit' && node.type === 'LogicalExpression' && node.operator === '??' &&
          node.right.type === 'CallExpression') {
        const fallback = this.draft(node.right);
        if (fallback) return this.retained(node, fallback);
      }
      if (node.type === 'CallExpression') {
        const f = this.program.resolve(local(node.callee));
        if (func(f)) {
          const returned = this.returned(f);
          if (returned) {
            const args = new Map();
            for (const [i,param] of f.params.entries()) if (node.arguments[i]) args.set(param,node.arguments[i]);
            const prior = this.args;
            this.args = args;
            try { return this.shape(returned); } finally { this.args = prior; }
          }
        }
      }
      block(node,'unresolved request object');
      return new Map();
    } finally {
      this.tracing.delete(node);
    }
  }
  branch(test) {
    if (test?.operator === '!') {
      const value = this.branch(test.argument);
      return value === undefined ? undefined : !value;
    }
    if (sameBinding(test,this.dispatch?.guard)) return this.dispatch.truth;
    return known(test);
  }
  returned(fn, present) {
    if (fn.body.type !== 'BlockStatement') return fn.body;
    for (const node of fn.body.body) {
      if (node.type === 'ReturnStatement') return node.argument;
      if (node.type !== 'IfStatement') continue;
      const test = node.test;
      const target = test.operator === '!' ? test.argument : test;
      let condition = this.branch(test);
      if (present !== undefined && binding(target)?.id === fn.params[0])
        condition = test.operator === '!' ? !present : present;
      if (condition === undefined) return;
      const arm = condition ? node.consequent : node.alternate;
      const exit = arm?.type === 'BlockStatement' ? arm.body.at(-1) : arm;
      if (exit?.type === 'ReturnStatement') return exit.argument;
    }
  }
  draft(call) {
    const fn = this.program.resolve(local(call.callee));
    if (!func(fn)) return;
    const existing = !!first(this.op.inputs.path);
    const result = this.returned(fn,existing);
    if (result?.type !== 'ObjectExpression') return;
    const fields = this.declared(result);
    for (const slot of fields.values()) slot.draft = true;
    for (const p of props(result)) {
      const k = name(p.key);
      compareField(this.op,this.op.inputs.body,k,p,'rn draft');
      if (!existing) continue;
      const source = this.source(p.value);
      if (source && source !== k)
        issue(this.op,'rn draft value',k,source,p,linked(this.op,'body',k));
      const value = p.value.type === 'CallExpression' ? p.value.arguments[0] : p.value;
      const d = binding(value);
      if (d?.property && binding(d.init)?.id === fn.params[0]) {
        const reads = this.program.draftSources.get(call) ?? [];
        reads.push({op:this.op,property:d.property,node:d.id});
        this.program.draftSources.set(call,reads);
      }
    }
    return fields;
  }
  retained(node, fallback) {
    const declaration = parents.get(node);
    const cache = member(node.left) && binding(node.left.object);
    const state = cache?.init;
    const path = key(node.left);
    if (declaration?.type !== 'VariableDeclarator' || !path || key(state?.callee) !== 'useState') {
      block(node,'unresolved retained draft');
      return fallback;
    }
    const variants = [fallback];
    this.seeds.set(declaration.id,fallback);
    for (const call of this.program.calls) {
      const setter = binding(call.callee);
      if (setter?.init !== state || setter.index !== 1 || nullish(call.arguments[0])) continue;
      const saved = local(call.arguments[0]);
      const record = prop(saved,path);
      if (!record) { block(call,'unresolved cached draft field'); continue; }
      if (record.type === 'ObjectExpression') {
        const fields = new Map();
        for (const p of props(record)) {
          if (p.type !== 'SpreadElement') { fields.set(name(p.key),{node:p,expr:p.value}); continue; }
          const parameter = binding(p.argument);
          if (parameter?.fn) {
            const patches = this.program.calls.filter(c => binding(c.callee)?.init === parameter.fn);
            if (!patches.length) block(p,'unresolved draft update');
            const variants = patches.map(patch => this.shape(patch.arguments[parameter.index]));
            for (const k of new Set(variants.flatMap(v => [...v.keys()]))) {
              const choices = variants.flatMap(change => {
                const slot = change.get(k);
                if (!slot) return fields.get(k)?.choices ?? [fields.get(k)];
                return (slot.choices ?? [slot]).map(item => item && {...item,change:true});
              });
              fields.set(k,{node:p,choices});
            }
          } else for (const [k,slot] of this.shape(p.argument)) fields.set(k,slot);
        }
        variants.push(fields);
      } else variants.push(this.shape(record));
    }
    if (variants.length === 1) block(node,'unresolved retained draft source');
    const fields = new Map();
    for (const k of new Set(variants.flatMap(v => [...v.keys()]))) {
      const choices = [...new Set(variants.flatMap(v => v.get(k)?.choices ?? [v.get(k)]))];
      fields.set(k,{node,choices});
    }
    // An explicit validated property can replace its spread slot while
    // still reading that very draft field. Keep the source slots by binding.
    this.seeds.set(declaration.id,fields);
    return fields;
  }
  declared(node) {
    const result = this.shape(node);
    for (const [k,slot] of result) result.set(k,{node:slot.node,source:k});
    return result;
  }
  rejectValue(node, reason, change) {
    // A shared draft has multiple operations, but only one unresolved site.
    if (change) {
      if (this.program.blockedChanges.has(node)) return;
      this.program.blockedChanges.add(node);
    }
    block(node,reason);
  }
  source(raw, change) {
    const n = unwrap(raw);
    if (!n) return;
    if (n.type === 'ConditionalExpression') {
      const test = this.branch(n.test);
      if (test !== undefined) return this.source(test ? n.consequent : n.alternate,change);
      return [this.source(n.consequent,change),this.source(n.alternate,change)].flat();
    }
    if (n.type === 'LogicalExpression') {
      const arm = logicalArm(n);
      return arm ? this.source(arm,change) : [this.source(n.left,change),this.source(n.right,change)].flat();
    }
    if (member(n)) {
      const id = binding(n.object)?.id;
      if (id) this.roots.add(id);
      if (['CallExpression','OptionalCallExpression'].includes(n.object.type))
        this.rejectValue(n.object,'unresolved request source',change);
      const k = key(n);
      if (!k) this.rejectValue(n,'dynamic request value',change);
      if (!change) {
        for (const slot of this.seeds.get(id)?.get(k)?.choices ?? [])
          if (slot?.change) this.changes.set(slot.node,{key:k,expr:slot.expr});
      }
      return k;
    }
    if (n.type === 'Identifier') {
      const d = binding(n);
      if (d?.mutable) { this.rejectValue(n,'mutable request value',change); return; }
      if (change?.control && d?.fn === change.control && d.id === change.control.params[0]) return;
      if (d?.property) return d.property;
      if (d?.init && !func(d.init)) return this.source(d.init,change);
      return n.name;
    }
    if (n.type === 'CallExpression') {
      if (change?.control) {
        // Ignore only the bound event parameter itself. Inspect every operand
        // of a supported normalization so mixed field reads are not excused.
        const {callee,arguments:args} = n;
        if (name(callee) === 'parseFloat' && args.length === 1 && !binding(callee) &&
            !this.program.units.get(location(callee)[0]).imports.has(callee.name))
          return this.source(args[0],change);
        if (member(callee) && key(callee) === 'trim' && !args.length)
          return this.source(callee.object,change);
        if (member(callee) && key(callee) === 'replace' && args.length === 2)
          return [callee.object,...args].flatMap(part => this.source(part,change));
      }
      if (['Number','String','Boolean'].includes(name(n.callee)) || key(n.callee) === 'parse')
        return this.source(n.arguments[0],change);
      const validation = this.program.validation(n);
      if (validation) return this.source(validation.input,change);
    }
    if (n.type.endsWith('Literal') && n.type !== 'TemplateLiteral') return;
    this.rejectValue(n,'unresolved request value',change);
  }
  check(group, expr, site) {
    const expected = this.op.inputs[group];
    const fields = this.shape(expr);
    if (group === 'path') missing(this.op,this.stage,expected,fields,expr ?? site);
    for (const [k,field] of fields) {
      if (group === 'query' && this.op.controls.includes(k)) continue;
      for (const slot of field.choices ?? [field]) {
        if (!slot) {
          if (group !== 'query' && !this.op.partial && Object.hasOwn(expected,k) &&
              (!this.op.optional.includes(k) || this.formKeys?.has(k)))
            issue(this.op,this.stage,k,'<missing>',field.node,expected[k]);
          continue;
        }
        if (slot.draft) continue;
        if (slot.change) {
          this.changes.set(slot.node,{key:k,expr:slot.expr});
          continue;
        }
        if (slot.expr?.type === 'Identifier' && slot.expr.name === 'undefined' &&
            this.op.optional.includes(canonical(this.op,group,k))) continue;
        const values = slot.source ?? this.source(slot.expr);
        for (const src of new Set(Array.isArray(values) ? values : [values])) {
          const candidate = Object.hasOwn(expected,src) ? expected[src] : null;
          const edge = compareField(this.op,expected,k,slot.node,this.stage,candidate);
          if (edge && src && src !== k) issue(this.op,`${this.stage} value`,k,src,slot.node,edge);
        }
      }
    }
    if (group === 'body' && !this.op.partial) {
      const exposed = new Set([...this.formKeys ?? []].map(k => canonical(this.op,'body',k)));
      for (const [k,slot] of fields) if (slot.expr?.name !== 'undefined') exposed.add(canonical(this.op,'body',k));
      if (this.stage === 'rn submit') for (const {value} of this.program.controls)
        if (this.roots.has(binding(value.object)?.id)) exposed.add(canonical(this.op,'body',key(value)));
      for (const [k,edge] of entries(expected)) {
        if (this.op.optional.includes(k) && !exposed.has(k)) continue;
        if (!fields.has(k) || fields.get(k)?.expr?.name === 'undefined')
          issue(this.op,this.stage,k,'<missing>',expr ?? site,edge);
      }
    }
  }
  checkChanges() {
    const expected = this.op.inputs.body;
    for (const [node,change] of this.changes) {
      const {key:k,expr,control} = change;
      if (!control) compareField(this.op,expected,k,node,'rn retained change');
      const values = this.source(expr,change);
      const edge = linked(this.op,'body',k);
      if (!edge) continue;
      for (const src of new Set(Array.isArray(values) ? values : [values])) {
        if (src && canonical(this.op,'body',src) !== camel(edge.column))
          issue(this.op,'rn retained change value',camel(edge.column),src,node,edge);
      }
    }
  }
  envelope(arg, site) {
    const sections = this.shape(arg);
    for (let p = arg && parents.get(arg); p; p = parents.get(p)) {
      const form = func(p) && submittedForm(p);
      if (form) {
        this.formKeys = new Set(this.declared(prop(form,'defaultValues')).keys());
        break;
      }
    }
    for (const group of ['body','path','query']) {
      const section = sections.get(group);
      if (section || group !== 'query' && first(this.op.inputs[group])) {
        for (const slot of section?.choices ?? [section]) this.check(group,slot?.expr,slot?.node ?? site);
      }
    }
  }
}

class Program {
  constructor(files, kind) {
    this.kind = kind;
    this.units = new Map();
    this.calls = [];
    this.methods = new Map();
    this.policies = [];
    this.functions = [];
    this.transforms = new Set();
    this.registrations = new Map();
    this.responses = new Map();
    this.dispatch = new Map();
    this.provenEchoes = new Set();
    this.controls = [];
    this.draftSources = new Map();
    this.blockedChanges = new WeakSet();
    for (const [file, text] of entries(files)) {
      let tree;
      try {
        tree = parser.parse(text, {sourceFilename: file, sourceType: 'module',
          plugins: file.endsWith('.tsx') ? ['typescript','jsx'] : ['typescript']}).program;
      } catch (error) {
        blocked.push([file, error.loc?.line || 1, 'TypeScript parse failure']);
        continue;
      }
      const unit = {tree, defs: new Map(), imports: new Map()};
      this.units.set(file, unit);
      for (let node of tree.body) {
        node = node.declaration ?? node;
        if (node.type === 'ImportDeclaration') {
          for (const spec of node.specifiers) if (spec.imported)
            unit.imports.set(spec.local.name, [node.source.value, name(spec.imported)]);
        } else if (node.type === 'VariableDeclaration') {
          for (const d of node.declarations) {
            const init = unwrap(d.init);
            if (d.id.type !== 'Identifier' || !init) continue;
            unit.defs.set(d.id.name, init);
            if (func(init)) this.functions.push(init);
            if (init.type === 'ArrayExpression') for (const entry of init.elements)
              if (prop(entry, 'operation') && prop(entry, 'input') && prop(entry, 'accept')) this.policies.push(entry);
          }
        } else if (node.type === 'FunctionDeclaration' && node.id) {
          unit.defs.set(node.id.name, node);
          this.functions.push(node);
        } else if (node.type === 'ClassDeclaration') {
          if (node.id) unit.defs.set(node.id.name,node);
          for (const fn of node.body.body) if (fn.type === 'ClassMethod') {
            const methods = this.methods.get(name(fn.key)) ?? [];
            methods.push(fn);
            this.methods.set(name(fn.key), methods);
          }
        } else if (['TSInterfaceDeclaration','TSTypeAliasDeclaration'].includes(node.type)) {
          unit.defs.set(node.id.name, node);
        }
      }
      for (const node of walk(tree)) {
        if (node.type === 'CallExpression') this.calls.push(node);
        if (node.type !== 'JSXOpeningElement') continue;
        const value = node.attributes.find(a => name(a.name) === 'value')?.value?.expression;
        const change = node.attributes.find(a => ['onChangeText','choose'].includes(name(a.name)))?.value?.expression;
        if (member(value) && change) this.controls.push({value,change});
      }
    }
  }
  resolve(node) {
    if (!node || !['Identifier','JSXIdentifier'].includes(node.type)) return node;
    const file = location(node)[0], unit = this.units.get(file);
    if (unit.defs.has(node.name)) return unit.defs.get(node.name);
    const pair = unit.imports.get(node.name);
    if (!pair) return null;
    const [source, token] = pair;
    const base = path.normalize(path.join(path.dirname(file), source));
    for (const suffix of ['', '.ts','.tsx','/index.ts','/index.tsx']) {
      const target = this.units.get(base + suffix);
      if (target) return target.defs.get(token);
    }
    return null;
  }
  sessionCall(n) {
    const receiver = local(n?.callee?.object);
    const ref = binding(receiver);
    if (!ref) return false;
    if (ref.property === 'session') return true;
    const type = ref.id.typeAnnotation?.typeAnnotation;
    if (type?.type !== 'TSTypeReference') return false;
    const target = this.resolve(type.typeName);
    return target?.type === 'ClassDeclaration' && target.body.body.some(method =>
      this.methods.get(key(n.callee))?.includes(method));
  }
  validation(call) {
    // Preserve the input to a bound schema parser wrapped by a hook from
    // this unit's imports. Local names of both the validator and hook may vary.
    const hook = binding(call?.callee)?.init;
    const check = call?.arguments?.[0];
    if (hook?.type !== 'CallExpression' || check?.type !== 'CallExpression') return;
    const factory = local(hook.callee);
    if (!this.units.get(location(factory)[0]).imports.has(name(factory))) return;
    const parse = this.resolve(local(check.callee));
    if (key(parse) === 'safeParse' && check.arguments.length === 1)
      return {input:check.arguments[0],schema:this.resolve(parse.object)};
  }
  member(value, k, node, display = false) {
    if (value.kind === 'opaque') return value;
    if (value.choices) return value.choices.map(v => this.member(v,k,node,display)).reduce((a,b) => join(a,b,node));
    if (!k) {
      if (['input','row','object','request','result','metadata','list'].includes(value.kind)) block(node, 'dynamic consumer key');
      return unknown;
    }
    const op = value.op;
    if (value.kind === 'metadata' || value.kind === 'result') {
      const path = [...value.path, k];
      const nested = op.echoes.find(e => path.every((part,i) => e.path[i] === part));
      if (nested) return {kind:'metadata',op,path};
      const echo = op.echoes.find(e => e.path.length === value.path.length && e.path.every((p,i) => p === value.path[i]));
      if (echo && !echo.controls.includes(k) && !op.groups.includes(k)) {
        const actual = echo.keys[k] ?? canonical(op,'query',k);
        const edge = op.inputs.query[actual];
        compareField(op,op.inputs.query,k,node,`${this.kind} ${display ? 'displayed' : 'response'} echo`,edge);
        return {...field('echo',k,edge,node),op,echo};
      }
      if (op.groups.includes(k)) return {kind:'list',op};
      return unknown;
    }
    if (value.fields && !value.rowOp && !value.echo) return get(value,k) ?? unknown;
    if (value.fields && value.echo) return this.member({kind:'metadata',op,path:value.echo.path},k,node,display);
    if (value.kind === 'request' && ['query','path','body'].includes(k)) return source(op, k);
    if (value.kind === 'packet' && k === 'result') return output(op);
    if (value.kind === 'queryResult' && k === 'data') return value.response;
    if (value.kind === 'row' || value.rowOp) {
      const owner = value.rowOp ?? op;
      if (owner.derived.includes(k)) return {kind:'derived'};
      const edge = compareField(owner,owner.outputs,k,node,`${this.kind} ${display ? 'displayed value' : 'response read'}`);
      if (edge && owner === this.op && !display) this.touched?.add(k);
      return {...field('read', k, edge ?? linked(owner,'response',k), node),op:owner};
    }
    if (value.kind === 'input') {
      const expected = op.inputs[value.group];
      if (value.group !== 'query' || !op.controls.includes(k))
        compareField(op, expected, k, node, `${this.kind} ${value.group} input`);
      return {...field('field', k, linked(op,value.group,k), node), group:value.group,op};
    }
    if (value.kind === 'parameter') return field('field', k, null, node);
    return unknown;
  }
  bind(pattern, value, env) {
    if (!pattern || listPattern(pattern,value)) return;
    if (pattern.type === 'AssignmentPattern') return this.bind(pattern.left, value, env);
    if (pattern.type === 'Identifier') env.set(pattern.name, value);
    else if (pattern.type === 'ObjectPattern') {
      for (const p of pattern.properties) {
        if (p.type === 'RestElement') { this.bind(p.argument, value, env); continue; }
        const k = p.computed ? literal(p.key) : name(p.key);
        const item = this.member(value, k, p);
        if (item.edge && name(p.value) && name(p.value) !== k && value.kind === 'row')
          issue(value.op, `${this.kind} response destructure`, k, name(p.value), p, item.edge);
        this.bind(p.value, item, env);
      }
    } else if (pattern.type === 'ArrayPattern') {
      for (const [index, part] of pattern.elements.entries()) this.bind(part, value.elements?.[index] ?? unknown, env);
    }
  }
  run(fn, args, extra = new Map(), project = true) {
    if (!func(fn)) return unknown;
    if (this.transforms.has(fn)) { block(fn, 'recursive consumer transform'); return unknown; }
    this.transforms.add(fn);
    const env = new Map(extra);
    fn.params.forEach((p, i) => {
      const arg = args[i] ?? unknown;
      this.bind(p, arg, env);
      if (arg.kind === 'input') this.typed(p.typeAnnotation?.typeAnnotation, arg.op, arg.group);
    });
    const previous = this.rowInput;
    this.rowInput = project && this.touched && args.find(value => value.kind === 'row')?.op;
    let result;
    if (fn.body.type === 'BlockStatement') {
      const {returned,live} = this.statements(fn.body.body,env);
      result = returned && live ? join(returned,absent,fn.body) : returned;
      if (live && this.rowInput) this.checkRow(this.rowInput,absent,fn.body);
    } else {
      result = this.value(fn.body,env);
      if (this.rowInput) this.checkRow(this.rowInput,result,fn.body);
    }
    if (this.rowInput && result?.fields) result.rowOp = this.rowInput;
    this.rowInput = previous;
    this.transforms.delete(fn);
    return result ?? unknown;
  }
  checkRow(op, result, site) {
    if (!first(op.outputs)) return;
    if (result?.choices) {
      for (const branch of result.choices) this.checkRow(op,branch,site);
      return;
    }
    if (result?.kind === 'opaque') { block(result.node,'unresolved response projection'); return; }
    if (result?.kind === 'row') {
      for (const k of Object.keys(op.outputs)) this.touched?.add(k);
      return;
    }
    if (result?.unresolved) block(result.unresolved,'unresolved response spread');
    for (const [k,edge] of entries(op.outputs)) {
      const slot = result?.fields?.get(k);
      if (!slot) issue(op, `${this.kind} returned row`, k, '<missing>', result?.node ?? site, edge);
      else for (const value of origins(slot.value)) {
        if (value.kind === 'opaque') block(value.node,'unresolved returned field');
        else if (value.kind !== 'read' || value.key !== k)
          issue(op, `${this.kind} returned value`, k, value.key && value.key !== k ? value.key : '<not read>', slot.node, edge);
      }
    }
  }
  typed(type, op, group) {
    if (!type) return;
    if (type.type === 'TSTypeReference') type = this.resolve(type.typeName);
    const members = type?.body?.body ?? type?.members;
    if (!members) return;
    const keys = new Set();
    for (const p of members) if (p.type === 'TSPropertySignature') {
      const k = name(p.key);
      keys.add(k);
      if (group !== 'query' || !op.controls.includes(k)) compareField(op,op.inputs[group],k,p,`${this.kind} input type`);
    }
    missing(op,`${this.kind} input type`,op.inputs[group],keys,type);
  }
  statements(nodes, env) {
    let returned;
    for (const node of nodes) {
      if (node.type === 'VariableDeclaration') {
        for (const d of node.declarations) this.bind(d.id, this.value(d.init, env), env);
      } else if (node.type === 'ReturnStatement') {
        const value = this.value(node.argument, env);
        if (this.rowInput) this.checkRow(this.rowInput,value,node);
        return {returned:join(returned,value,node),live:false};
      } else if (node.type === 'ThrowStatement') {
        return {returned,live:false};
      } else if (node.type === 'ExpressionStatement') this.value(node.expression, env);
      else if (node.type === 'IfStatement') {
        this.value(node.test, env);
        let test = known(node.test,env);
        // A native save method dispatches two targets; only one may answer the
        // operation being scanned. This is independent of ordinary data joins.
        if (test === undefined && this.endpoint && parents.get(parents.get(node))?.type === 'ClassMethod') {
          const nested = [...walk(node.consequent)].filter(n => n.type === 'CallExpression' && key(n.callee) === 'authorized');
          if (nested.length) test = nested.includes(this.endpoint);
        }
        const arms = test === undefined ? [node.consequent,node.alternate] : [test ? node.consequent : node.alternate];
        const live = [];
        for (const arm of arms) {
          const state = arms.length === 1 ? env : fork(env);
          const branch = this.statements(arm ? [arm] : [],state);
          returned = join(returned,branch.returned,node);
          if (branch.live) live.push(state);
        }
        if (!live.length) return {returned,live:false};
        for (const [key] of env) {
          const next = live.length === 1 ? live[0].get(key) : join(live[0].get(key),live[1].get(key),node);
          env.set(key,next);
          if (next?.search) this.search = next;
        }
      } else if (node.type === 'BlockStatement' || node.type === 'TryStatement') {
        const block = this.statements(node.block?.body ?? node.body, env);
        returned = join(returned,block.returned,node);
        if (!block.live) return {returned,live:false};
      } else {
        if (node.type === 'ForOfStatement' && linkedList(this.value(node.right,env)))
          block(node.right,'unresolved list iteration');
        for (const part of walk(node,false)) {
          if (part.type === 'ReturnStatement') returned = join(returned,opaque(part),node);
          if (part.type === 'AssignmentExpression') {
            const target = name(part.left.object ?? part.left);
            if (env.has(target)) env.set(target,opaque(part));
          }
        }
      }
    }
    return {returned,live:true};
  }
  value(arg, env) {
    const n = unwrap(arg);
    if (!n) return unknown;
    if (constant(n)) return {kind:'literal',value:n.value};
    if (n.type === 'AwaitExpression') return this.value(n.argument, env);
    if (n.type === 'LogicalExpression') {
      const arm = logicalArm(n,env);
      if (arm) return this.value(arm,env);
      const left = this.value(n.left,env);
      if (n.operator !== '&&' && fallback(n.right)) return left;
      return join(left,this.value(n.right,env),n);
    }
    if (n.type === 'BinaryExpression') {
      const left = this.value(n.left,env), right = this.value(n.right,env);
      if (['!==','!='].includes(n.operator)) {
        const [meta,input] = left.kind === 'echo' ? [left,right] : [right,left];
        if (meta.kind === 'echo' && meta.edge && rejectsMismatch(n)) {
          if (input.op === meta.op && input.group === 'query' && input.edge?.column === meta.edge.column)
            this.provenEchoes.add(queryIdentity(input));
          else issue(meta.op,`${this.kind} echo comparison`,camel(meta.edge.column),input.key ?? '<wrong origin>',n,meta.edge);
        }
      }
      return opaque(n);
    }
    if (n.type === 'ConditionalExpression') {
      const test = known(n.test,env);
      if (test !== undefined) return this.value(test ? n.consequent : n.alternate,env);
      const yes = this.value(n.consequent,env), no = this.value(n.alternate,env);
      const compare = n.test.type === 'BinaryExpression' && nullish(n.test.right);
      const checked = this.value(compare ? n.test.left : n.test,env);
      const match = value => value.key && value.key === checked.key && value.kind === checked.kind && value.group === checked.group;
      if (!compare && match(yes) && fallback(n.alternate)) return yes;
      if (compare) {
        if (['==','==='].includes(n.test.operator) && fallback(n.consequent) && match(no)) return no;
        if (['!=','!=='].includes(n.test.operator) && fallback(n.alternate) && match(yes)) return yes;
      }
      return join(yes,no,n);
    }
    if (n.type === 'Identifier') return env.get(n.name) ?? unknown;
    if (n.type === 'ArrayExpression') return arrayValue(n,v => this.value(v,env),true);
    if (n.type === 'SpreadElement') {
      if (linkedList(this.value(n.argument,env))) block(n,'unresolved list spread');
      return opaque(n);
    }
    if (member(n)) return this.member(this.value(n.object, env), key(n), n);
    if (n.type === 'AssignmentExpression' && ['ArrayPattern','ObjectPattern'].includes(n.left.type)) {
      const value = this.value(n.right,env);
      this.bind(n.left,value,env);
      return value;
    }
    if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier') {
      const value = n.operator === '=' ? this.value(n.right,env) : opaque(n);
      env.set(n.left.name,value);
      return value;
    }
    if (n.type === 'AssignmentExpression' && member(n.left)) {
      const target = this.value(n.left.object, env);
      if (target.fields) {
        const k = key(n.left);
        if (k) put(target, k, n.operator === '=' ? this.value(n.right, env) : opaque(n), n.left);
        else block(n.left, 'dynamic assignment');
      }
      return target;
    }
    if (n.type === 'ObjectExpression') {
      const result = obj();
      for (const p of n.properties) {
        if (p.type === 'SpreadElement') {
          const spread = this.value(p.argument, env);
          if (linkedList(spread) || linkedRow(spread) && (n.properties.length !== 1 || spread.choices)) {
            block(p,'unresolved row spread');
            continue;
          }
          if (linkedRow(spread)) result.rowOp = spread.rowOp ?? spread.op;
          if (spread.fields) {
            result.unresolved ??= spread.unresolved;
            for (const [k, item] of spread.fields) result.fields.set(k, item);
          }
          else if (spread.kind === 'input') for (const [k,e] of entries(spread.op.inputs[spread.group]))
            put(result, k, {...field('field', k, e, p),group:spread.group}, p);
          else if (spread.kind === 'row') for (const [k,e] of entries(spread.op.outputs)) {
            this.touched?.add(k);
            put(result, k, field('read', k, e, p), p);
          }
          else if (spread.kind !== 'packet') result.unresolved = p;
          continue;
        }
        const k = p.computed ? literal(p.key) : name(p.key);
        if (!k) { block(p, 'dynamic object key'); continue; }
        const value = this.value(p.value, env);
        for (const origin of origins(value)) {
          if (origin.edge && origin.kind === 'read' && origin.key !== k)
            issue(origin.op ?? this.op, `${this.kind} response projection`, origin.key, k, p, origin.edge);
        }
        put(result, k, value, p);
      }
      result.node = n;
      return result;
    }
    if (n.type === 'NewExpression' && name(n.callee) === 'URLSearchParams') {
      const value = this.value(n.arguments[0], env);
      if (value.fields) value.search = true;
      this.search = value;
      return value;
    }
    if (n.type === 'NewExpression') listArgument(n,n.arguments.map(a => this.value(a,env)));
    if (n.type !== 'CallExpression' && n.type !== 'OptionalCallExpression') return opaque(n);
    const call = key(n.callee);
    if (n === this.endpoint) {
      const opts = this.value(n.arguments[3], env);
      for (const option of origins(opts)) {
        if (option.unresolved || option.kind === 'opaque')
          block(option.unresolved ?? option.node,'unresolved native request envelope');
        else checkObject(this.op, 'body', get(option, 'body'), n, 'rn body', true);
      }
      if (n.arguments[1]?.type === 'CallExpression') this.value(n.arguments[1], env);
      return packet(this.op);
    }
    if (call === 'authorized') return unknown;
    if (n.callee.object?.type === 'ThisExpression') {
      const targets = operations.filter(o => o.rn === call && o.method === 'GET');
      if (targets.length === 1) return this.responses.get(targets[0]) ?? output(targets[0]);
    }
    const args = n.arguments.map(a => this.value(a, env));
    const base = member(n.callee) ? this.value(n.callee.object, env) : unknown;
    if (call === 'all' && name(n.callee.object) === 'Promise' && !linkedList(args[0])) return args[0];
    if (call === 'set' && base.fields && base.search) {
      const k = literal(n.arguments[0]);
      if (k) put(base, k, args[1], n);
      else block(n, 'dynamic search parameter');
      return base;
    }
    const from = call === 'from' && name(n.callee.object) === 'Array';
    const list = from ? args[0] : base;
    if (list?.kind === 'list' && (from || listMethods.has(call))) {
      const item = list.row ?? {kind:'row',op:list.op};
      const arg = n.arguments[from ? 1 : 0];
      const callback = this.resolve(local(arg));
      if (call === 'slice' || !arg && ['sort','toSorted','from'].includes(call)) return list;
      if (!func(callback)) { block(n,'unresolved list consumer'); return unknown; }
      const map = from || call === 'map';
      const row = this.run(callback, ['sort','toSorted'].includes(call) ? [item,item] : [item],env,map);
      if (map) return {kind:'list',op:list.op,row};
      return call === 'find' ? item : call === 'some' ? unknown : list;
    }
    if (linkedList(list)) { block(n,'unresolved list consumer'); return unknown; }
    if (args.some(linkedList)) {
      const helper = this.resolve(local(n.callee));
      if (func(helper)) return this.run(helper,args,env);
      listArgument(n,args);
      return unknown;
    }
    if (from || call === 'map') return list ?? unknown;
    if (['readSuccess','readObject','String','Number','parseFloat','parseInt'].includes(call)) return args[0] ?? unknown;
    if (n.callee.type === 'Identifier') {
      const fn = this.resolve(n.callee);
      if (func(fn) && args.some(a => ['row','packet','input','request','result','list','parameter'].includes(a.kind)))
        return this.run(fn, args);
    }
    if (call === 'parse' && args[0]) return args[0];
    return opaque(n);
  }
  web(op) {
    const policies = this.policies.filter(p => name(prop(p, 'operation')) === op.web);
    if (policies.length !== 1) { block(this.units.values().next().value.tree, 'missing or duplicate operation policy'); return; }
    const entry = policies[0], token = prop(entry, 'operation');
    const registration = this.resolve(token);
    if (key(registration?.callee) !== 'freeze' || name(registration.callee.object) !== 'Object') {
      block(entry, 'unresolved operation constant'); return;
    }
    this.registrations.set(registration, op);
    const descriptor = registration.arguments[0];
    const method = literal(prop(descriptor, 'method')), route = literal(prop(descriptor, 'path'));
    if (route == null || !method) { block(entry, 'dynamic operation target'); return; }
    if (route.replace(/\{\w+\}/g, '{}') !== op.path || method !== op.method)
      issue(op, 'web operation', op.web, '<wrong target>', registration);
    this.pathKeys(op, [...route.matchAll(/\{(\w+)\}/g)].map(m => m[1]), registration);
    const input = this.resolve(prop(entry,'input')), accept = this.resolve(prop(entry,'accept'));
    if (!func(input) || !func(accept)) { block(entry, 'unresolved policy function'); return; }
    const request = this.run(input, [{kind:'request',op}]);
    for (const envelope of origins(request)) {
      if (envelope.unresolved || envelope.kind === 'opaque')
        block(envelope.unresolved ?? envelope.node, 'unresolved request envelope');
      else for (const group of ['body','path','query'])
        checkObject(op, group, get(envelope, group), input, `web ${group}`, true);
    }
    this.touched = new Set();
    const accepted = this.run(accept, [packet(op), {kind:'request',op}]);
    this.checkReturn(op, accepted, accept);
    this.responses.set(op, accepted);
    missing(op, 'web response', op.outputs, this.touched, accept);
    this.touched = null;
    const calls = this.calls.filter(n => ['usePost','useGet','loadData','queryKey'].includes(key(n.callee)) &&
      this.resolve(n.arguments[key(n.callee) === 'loadData' ? 1 : 0]) === registration);
    if (!calls.some(n => ['usePost','useGet','loadData'].includes(key(n.callee))))
      issue(op, 'web call', op.web, '<missing>', entry);
    for (const call of calls) {
      const method = key(call.callee);
      if ((method === 'usePost') !== (op.method === 'POST')) issue(op,'web method',op.method,method,call);
      const arg = call.arguments[method === 'loadData' ? 2 : 1];
      if (method !== 'usePost' && (arg || method !== 'queryKey'))
        new ActualInput(this, op, method).envelope(arg, call);
    }
    for (const call of this.calls) {
      if (call.arguments.length && ['query','path'].includes(key(call.arguments[0])) &&
          name(call.arguments[0].object) === 'request' && call.callee.type === 'Identifier') {
        const group = key(call.arguments[0]);
        const owner = this.enclosing(call);
        if (owner === 'queryKey' && (op.method !== 'GET' || !this.guardedBy(call, registration))) continue;
        if (first(op.inputs[group]) && ['queryKey','sendRequest'].includes(owner)) {
          const reader = this.resolve(call.callee);
          if (!func(reader)) block(call,'unresolved cache input');
          else checkObject(op, group, this.run(reader, [source(op,group)]), call, 'web cache key', true);
        }
      }
    }
    if (first(op.inputs.path)) this.transport(op,registration,entry);
  }
  // Follow the descriptor argument from a concrete registration, or from a
  // facade parameter whose policy lookup actually searches this registration.
  transport(op, registration, entry) {
    const table = parents.get(entry);
    const calls = this.calls.filter(c => c.callee.type === 'Identifier');
    const lookups = calls.filter(c => {
      if (literal(c.arguments[1]) !== op.method) return false;
      const lookup = this.resolve(local(c.callee));
      return func(lookup) && [...walk(lookup.body)].some(n => key(n.callee) === 'find' &&
        this.resolve(n.callee.object) === table);
    });
    for (const invocation of calls) {
      const fn = this.resolve(local(invocation.callee));
      if (!func(fn)) continue;
      for (const [index,arg] of invocation.arguments.entries()) {
        if (arg.type !== 'Identifier') continue;
        const owner = lookups.find(c => c !== invocation && sameBinding(local(c.arguments[0]),local(arg)));
        if (!owner && this.resolve(local(arg)) !== registration) continue;
        let requestIndex = -1;
        if (requestIndex < 0 && invocation.arguments.length === 2) requestIndex = 1 - index;
        if (requestIndex < 0 && owner) {
          // The reply and the accepted request must belong to the same call.
          const parent = parents.get(invocation);
          const reply = parents.get(parent?.type === 'AwaitExpression' ? parent : invocation)?.id;
          const sinks = reply && this.calls.filter(c => member(c.callee) && local(c.callee.object) === owner &&
            binding(c.arguments[0])?.id === reply && c.arguments[1]);
          if (sinks?.length === 1) requestIndex = invocation.arguments.findIndex(a => sameBinding(a,sinks[0].arguments[1]));
        }
        this.transportBody(op,fn,index,requestIndex,new Set());
      }
    }
  }
  transportBody(op, fn, index, requestIndex, active) {
    if (active.has(fn)) { block(fn,'cyclic transport helper'); return; }
    active.add(fn);
    const parameterPath = raw => {
      const n = local(unwrap(raw));
      if (member(n)) {
        const prefix = parameterPath(n.object);
        return prefix && [...prefix,key(n)];
      }
      const d = binding(n);
      if (d?.fn === fn) return d.property ? [d.index,d.property] : [d.index];
      if (d?.init && d.property && !d.mutable) {
        const prefix = parameterPath(d.init);
        return prefix && [...prefix,d.property];
      }
    };
    for (const call of walk(fn.body)) {
      if (call.type !== 'CallExpression') continue;
      if (call.callee.type === 'Identifier') {
        const helper = this.resolve(local(call.callee));
        if (func(helper)) {
          const args = call.arguments.map(arg => parameterPath(arg));
          const argIndex = args.findIndex(p => p?.length === 1 && p[0] === index);
          if (argIndex >= 0) this.transportBody(op,helper,argIndex,
            args.findIndex(p => p?.length === 1 && p[0] === requestIndex),active);
        }
      }
      if (key(call.callee) !== 'replace') continue;
      const path = parameterPath(call.callee.object);
      if (!path || path[0] !== index || path.length !== 2) continue;
      if (!path[1]) { block(call,'dynamic transport receiver'); continue; }
      if (path[1] !== 'path') continue;
      const token = literal(local(call.arguments[0]));
      if (token === undefined) block(call,'dynamic transport path');
      else {
        const keyName = /^\{(\w+)\}$/.exec(token)?.[1] ?? '<invalid>';
        compareField(op,op.inputs.path,keyName,call.arguments[0],'web path token');
      }
      let data = local(call.arguments[1]);
      if (data?.type === 'CallExpression' && ['String','encodeURIComponent'].includes(name(data.callee)))
        data = local(data.arguments[0]);
      const ref = parameterPath(data);
      if (!ref || requestIndex < 0 || !ref[2]) block(call,'unresolved transport path value');
      else if (ref.length !== 3 || ref[0] !== requestIndex || ref[1] !== 'path')
        issue(op,'web path value','path','<wrong origin>',data,first(op.inputs.path));
      else compareField(op,op.inputs.path,ref[2],data,'web path value');
    }
    active.delete(fn);
  }
  checkReturn(op, result, site) {
    if (!first(op.outputs)) return;
    if (result.choices) {
      for (const branch of result.choices) this.checkReturn(op,branch,site);
      return;
    }
    if (result.kind === 'opaque') { block(result.node,'unresolved operation result'); return; }
    const value = get(result, 'result') ?? result;
    if (value.choices || value.kind === 'opaque') {
      this.checkReturn(op,value,site);
      return;
    }
    if (value.unresolved) block(value.unresolved,'unresolved returned spread');
    if (op.groups.length) {
      for (const echo of op.echoes) this.checkEcho(op,value,echo,site);
      const lists = [];
      function collect(obj) {
        if (obj.kind === 'list') lists.push(obj);
        else if (obj.fields) for (const [key,{value}] of obj.fields) {
          if (op.groups.includes(key)) {
            for (const variant of origins(value)) {
              if (variant.kind === 'opaque') block(variant.node,'unresolved list projection');
              else if (variant.kind !== 'list') missing(op,'returned list',op.outputs,new Set(),obj.node ?? site);
            }
          }
          collect(value);
        } else if (obj.choices) for (const variant of obj.choices) collect(variant);
      }
      collect(value);
      if (!lists.some(list => list.op === op))
        missing(op, `${this.kind} returned list`, op.outputs, new Set(), value.node ?? site);
      return;
    }
    // A command may intentionally return only its validated ID or void.
    if (value.fields || op.method === 'GET') this.checkRow(op,value,value.node ?? site);
  }
  checkEcho(op, result, echo, site) {
    let meta = result;
    for (const k of echo.path) meta = get(meta,k);
    if (meta?.kind === 'metadata' || meta?.kind === 'result') return;
    if (meta?.kind === 'opaque' || meta?.unresolved) {
      block(meta.unresolved ?? meta.node,'unresolved response metadata');
      return;
    }
    if (meta?.fields) {
      meta.echo = echo;
      meta.op = op;
    }
    for (const [key,canonicalKey] of entries(echo.keys)) {
      const edge = op.inputs.query[canonicalKey];
      const field = meta?.fields?.get(key) ?? meta?.fields?.get(canonicalKey);
      if (!field) issue(op,`${this.kind} returned echo`,canonicalKey,'<missing>',meta?.node ?? result.node ?? site,edge);
      else {
        const actual = meta.fields.has(key) ? key : canonicalKey;
        if (actual !== canonicalKey) issue(op,`${this.kind} returned echo`,canonicalKey,actual,field.node,edge);
        for (const value of origins(field.value)) {
          if (value.kind === 'opaque') block(value.node,'unresolved returned metadata field');
          else if (value.edge?.column !== edge.column || value.op !== op ||
              !(value.kind === 'echo' && value.echo === echo || this.provenEchoes.has(queryIdentity(value))))
            issue(op,`${this.kind} returned echo value`,canonicalKey,
              value.key && value.key !== canonicalKey ? value.key : '<wrong origin>',field.node,edge);
        }
      }
    }
    if (meta?.fields) for (const [k,slot] of meta.fields)
      if (!echo.controls.includes(k) && !Object.hasOwn(echo.keys,k) && !Object.values(echo.keys).includes(k))
        compareField(op,op.inputs.query,k,slot.node,`${this.kind} returned echo`,slot.value.edge);
  }
  guardedBy(node, registration) {
    for (let p = parents.get(node); p && !func(p); p = parents.get(p)) {
      if (p.type !== 'IfStatement') continue;
      for (const test of walk(p.test)) {
        if (test.type !== 'BinaryExpression' || !['===','=='].includes(test.operator)) continue;
        const token = name(test.left) === 'operation' ? test.right : name(test.right) === 'operation' ? test.left : null;
        if (token && this.resolve(token) !== registration) return false;
      }
    }
    return true;
  }
  enclosing(node) {
    const unit = this.units.get(location(node)[0]);
    for (const [id, fn] of unit.defs) if (func(fn) && fn.start <= node.start && fn.end >= node.end) return id;
  }
  pathKeys(op, keys, node) {
    for (const k of keys) compareField(op, op.inputs.path, k, node, `${this.kind} path`);
    missing(op, `${this.kind} path`, op.inputs.path, new Set(keys), node);
  }
  rn(op) {
    const methods = this.methods.get(op.rn) ?? [];
    if (methods.length !== 1) { block(this.units.values().next().value.tree, 'missing or ambiguous native entry'); return; }
    const fn = methods[0];
    const endpoints = [...walk(fn.body)].filter(n => n.type === 'CallExpression' && key(n.callee) === 'authorized');
    let matched = false;
    for (const call of endpoints) {
      const method = literal(call.arguments[0]);
      let target = call.arguments[1];
      if (target?.type === 'CallExpression') {
        const helper = this.resolve(target.callee);
        if (!func(helper)) { block(call, 'unresolved URL helper'); continue; }
        target = [...walk(helper.body)].find(n => n.type === 'ReturnStatement')?.argument;
      }
      let route = literal(target);
      const ids = [];
      let unresolved = false;
      if (target?.type === 'TemplateLiteral') {
        route = target.quasis.map(q => q.value.cooked).join('{}').split('?')[0];
        for (const value of target.expressions.slice(0, route.split('{}').length - 1)) {
          const src = new ActualInput(this,op,'rn path').source(value);
          for (const id of Array.isArray(src) ? src : [src]) {
            if (!id) { block(value,'unresolved native path argument'); unresolved = true; }
            else ids.push(id);
          }
        }
      }
      if (!route || !method) { block(call, 'dynamic native target'); continue; }
      const relative = op.path.replace(/^\/api\/v\d+\//, '');
      if (method !== op.method || ![op.path,relative].includes(route)) continue;
      if (matched) { block(call, 'ambiguous native dispatch'); continue; }
      matched = true;
      if (!unresolved) this.pathKeys(op, ids, call);
      this.endpoint = call;
      this.search = null;
      this.touched = new Set();
      const args = fn.params.map((p,i) => {
        if (i === 0 && op.method === 'GET' && first(op.inputs.query)) return source(op, 'query');
        if (first(op.inputs.body) && !ids.includes(name(p)) && (i === 0 || ids.includes(name(fn.params[0]))))
          return source(op, 'body');
        return {kind:'parameter'};
      });
      const accepted = this.run(fn, args);
      this.checkReturn(op, accepted, fn);
      this.responses.set(op, accepted);
      this.nativeDispatch(op,fn,call);
      if (first(op.inputs.query)) checkObject(op, 'query', this.search, fn, 'rn search', true);
      missing(op, 'rn response', op.outputs, this.touched, fn);
      this.endpoint = null;
      this.touched = null;
    }
    if (!matched) issue(op, 'rn operation', op.rn, '<wrong target>', endpoints.length === 1 ? endpoints[0] : fn,
      null,[...Object.values(op.inputs.path),...Object.values(op.outputs)]);
  }
  nativeDispatch(op, fn, endpoint) {
    if (!operations.some(other => other !== op && other.rn === op.rn)) return;
    for (const statement of fn.body.body) {
      if (statement.type !== 'IfStatement') continue;
      const positive = statement.test.operator !== '!';
      const test = positive ? statement.test : statement.test.argument;
      if (test?.operator !== 'in' || !literal(test.left)) continue;
      const index = fn.params.findIndex(p => binding(test.right)?.id === p);
      const calls = [...walk(statement.consequent)].filter(n => key(n.callee) === 'authorized');
      if (index < 0 || !calls.length) continue;
      const selector = literal(test.left);
      const present = calls.includes(endpoint) === positive;
      const types = fn.params[index].typeAnnotation?.typeAnnotation.types ?? [];
      const arms = types.filter(t => t.type === 'TSTypeLiteral')
        .map(t => t.members.filter(m => m.type === 'TSPropertySignature' && !m.optional).map(m => name(m.key)))
        .filter(keys => keys.includes(selector) === present);
      this.dispatch.set(op,{index,key:selector,present,required:arms.length === 1 ? arms[0] : []});
      return;
    }
    block(endpoint,'unresolved native target discriminator');
  }
  nativeTargets(call) {
    const targets = operations.filter(o => o.rn === key(call.callee));
    if (targets.length < 2) return targets.map(op => ({op}));
    const choices = [];
    const match = (expr, guard, truth) => {
      const value = local(expr);
      if (value?.type === 'ConditionalExpression') {
        const test = known(value.test);
        if (test !== false) match(value.consequent,value.test,true);
        if (test !== true) match(value.alternate,value.test,false);
        return;
      }
      if (value?.type !== 'ObjectExpression' || props(value).some(p => p.computed || p.type === 'SpreadElement')) {
        block(value ?? call,'unresolved native target');
        return;
      }
      const selected = targets.filter(op => {
        const dispatch = this.dispatch.get(op);
        return dispatch && Boolean(prop(value,dispatch.key)) === dispatch.present;
      });
      if (selected.length !== 1) { block(value,'ambiguous native target'); return; }
      let op = selected[0];
      const {required} = this.dispatch.get(op);
      if (required.some(k => !prop(value,k))) {
        // A misspelled path selector would silently route to the fallback.
        // Reassign only when the selector value itself proves this branch.
        const path = targets.filter(t => first(t.inputs.path) && props(value).some(p =>
          name(p.value) === this.dispatch.get(t).key || sameBinding(p.value,guard)));
        if (path.length !== 1) { block(value,'unresolved native target shape'); return; }
        [op] = path;
      }
      if (first(op.inputs.path)) {
        for (const p of props(value)) {
          const k = name(p.key);
          const edge = compareField(op,op.inputs.path,k,p,'rn path');
          if (edge && name(p.value) && name(p.value) !== k)
            issue(op,'rn path value',k,name(p.value),p,edge);
        }
      }
      choices.push({op,...guardFor(guard,truth)});
    };
    const target = this.dispatch.get(targets[0]);
    if (target) match(call.arguments[target.index]);
    return choices;
  }
  submittedOperations(submit, mutations, visited = new Set()) {
    const result = new Set();
    if (!func(submit) || visited.has(submit)) return result;
    visited.add(submit);
    for (const node of walk(submit.body)) {
      if (node.type !== 'CallExpression') continue;
      if (key(node.callee) === 'mutateAsync') {
        const op = mutations.get(binding(node.callee.object)?.id);
        if (op) result.add(op);
      } else if (node.callee.type === 'Identifier') {
        const nested = binding(node.callee)?.init;
        for (const op of this.submittedOperations(nested,mutations,visited)) result.add(op);
      }
    }
    return result;
  }
  views() {
    this.op = null;
    for (const fn of this.functions) {
      const nodes = [...walk(fn.body)];
      const calls = nodes.filter(n => n.type === 'CallExpression');
      const mutations = new Map(), forms = [], queries = [], loads = new Map(), writes = new Map();
      for (const node of nodes) {
        if (node.type !== 'VariableDeclarator') continue;
        const init = unwrap(node.init);
        const call = key(init?.callee);
        if (['usePost','useGet'].includes(call)) {
          const token = init.arguments[0];
          const op = this.registrations.get(this.resolve(token));
          if (!op) {
            if (token?.type !== 'Identifier' || binding(token)?.init?.type === 'CallExpression')
              block(init,'unresolved operation dispatch');
            continue;
          }
          if (call === 'usePost') mutations.set(node.id,op);
          else {
            loads.set(init,{kind:'queryResult',response:this.responses.get(op)});
            if (first(op.inputs.query)) queries.push({op,query:prop(init.arguments[1],'query')});
          }
        } else if (call === 'useAppForm') {
          const defaults = prop(init.arguments[0],'defaultValues');
          const submit = prop(init.arguments[0],'onSubmit');
          if (defaults && func(submit)) forms.push({id:node.id,defaults,submit,options:init.arguments[0]});
        } else if (this.kind === 'rn' && call === 'useLoad') {
          const entries = [...walk(init)].filter(n => n.type === 'CallExpression' && this.sessionCall(n));
          const targets = operations.filter(o => o.method === 'GET' && entries.some(n => key(n.callee) === o.rn));
          if (targets.length === 1) loads.set(init,{kind:'queryResult',response:this.responses.get(targets[0])});
          else if (targets.length > 1) block(init,'ambiguous native load');
        }
      }
      for (const form of forms) form.targets = this.submittedOperations(form.submit,mutations);
      const nativeQueries = new Set();
      for (const call of calls) {
        const method = key(call.callee);
        if (method === 'mutateAsync') {
          const op = mutations.get(binding(call.callee.object)?.id);
          if (op) {
            const input = new ActualInput(this,op,'web mutation');
            const owners = forms.filter(form => form.targets.has(op));
            if (owners.length === 1) input.formKeys = new Set(input.shape(owners[0].defaults).keys());
            input.envelope(call.arguments[0],call);
            loads.set(call,this.responses.get(op));
          }
        } else if (this.kind === 'rn' && this.sessionCall(call)) {
          const targets = this.nativeTargets(call);
          if (targets.length) loads.set(call,{kind:'dispatch',targets});
          for (const dispatch of targets) {
            const {op} = dispatch;
            if (first(op.inputs.body)) {
              const roots = new Set();
              const index = first(op.inputs.path) && !this.dispatch.has(op) ? 1 : 0;
              const input = new ActualInput(this,op,'rn submit',roots,dispatch);
              input.check('body',call.arguments[index],call);
              writes.set(call,roots);
              this.nativeControls(op,roots,'body',input.changes);
              input.checkChanges();
            } else if (first(op.inputs.query)) {
              nativeQueries.add(op);
              const query = call.arguments[0];
              const initial = binding(query)?.init;
              if (key(initial?.callee) === 'useState') this.nativeFilters(op,query,nodes,calls);
              else if (query) new ActualInput(this,op,'rn query').check('query',query,call);
            }
          }
        }
      }
      for (const form of forms) {
        for (const op of form.targets) if (first(op.inputs.body)) this.webForm(form,op,nodes,'body');
        for (const {op,query} of queries) this.searchForm(form,op,query,nodes);
      }
      if (!loads.size) continue;
      // A native screen may receive the list as a prop instead of a useLoad
      // result. Restrict that boundary to its own single linked list request.
      const passed = new Map();
      if (nativeQueries.size === 1 && ![...loads.values()].some(value => value?.kind === 'queryResult')) {
        const [op] = nativeQueries;
        const candidates = new Set();
        for (const n of nodes) if (member(n) && op.groups.includes(key(n))) {
          const receiver = binding(local(n.object));
          if (receiver?.fn === fn && receiver.property && ![...writes.values()].some(roots => roots.has(receiver.id)))
            candidates.add(receiver.id);
        }
        if (candidates.size === 1) passed.set([...candidates][0],this.responses.get(op));
        else if (candidates.size > 1) block(fn,'ambiguous native list prop');
      }
      new ViewTrace(this,loads).scan(fn,passed);
    }
    // A draft constructor may consume a tracked detail response. In that
    // case the destructure belongs to the read; only its return is a write.
    for (const reads of this.draftSources.values()) for (const {op,property,node} of reads)
      compareField(op,op.inputs.body,property,node,'rn draft source');
  }
  webForm(form, op, nodes, group, controls = new Set()) {
    const expected = op.inputs[group];
    const registered = new Map();
    const initial = new ActualInput(this,op,'web default').shape(form.defaults);
    for (const node of nodes) if (node.type === 'JSXOpeningElement' && name(node.name.object) === name(form.id)) {
      const attr = node.attributes.find(a => name(a.name) === 'name');
      if (!attr) continue;
      const k = literal(attr.value) ?? literal(attr.value?.expression);
      if (!k) { block(attr, 'dynamic form field'); continue; }
      if (!controls.has(k)) registered.set(k,attr);
    }
    const absent = [...initial.keys()].filter(k => !registered.has(k) && linked(op,group,k));
    const unmatched = [...registered.keys()].filter(k => !linked(op,group,k));
    const replacement = absent.length === 1 && unmatched.length === 1 && !op.incomplete
      ? linked(op,group,absent[0]) : null;
    for (const [k,node] of registered)
      compareField(op,expected,k,node,'web form name',k === unmatched[0] ? replacement : null);
    for (const [k,slot] of initial) {
      if (controls.has(k)) continue;
      const edge = compareField(op,expected,k,slot.node,'web default') ?? linked(op,group,k);
      if (!registered.has(k)) issue(op,'web form name',canonical(op,group,k),'<missing>',slot.node,edge);
      for (const source of walk(slot.expr)) if (member(source) && name(source.object) && key(source) !== k)
        issue(op,'web default value',k,key(source),source,edge);
    }
    const schemas = new Set([this.resolve(prop(prop(form.options,'validators'),'onSubmit'))]);
    for (const call of walk(form.submit.body)) if (call.type === 'CallExpression' && key(call.callee) === 'parse' &&
        binding(call.arguments[0])?.fn === form.submit) schemas.add(this.resolve(call.callee.object));
    for (const schema of schemas) if (key(schema?.callee) === 'object') {
      for (const p of props(schema.arguments[0])) {
        const k = name(p.key);
        if (!controls.has(k)) compareField(op,expected,k,p,'web form schema');
      }
    }
  }
  querySetter(getter, setter) {
    if (!setter) return false;
    if (getter.init && setter.init === getter.init && setter.index === 1) return true;
    if (!getter.property || !setter.property || getter.fn !== setter.fn || !getter.fn) return false;
    const annotation = getter.fn.params[getter.index].typeAnnotation?.typeAnnotation;
    const type = annotation?.type === 'TSTypeReference' ? this.resolve(annotation.typeName) : annotation;
    const members = type?.body?.body ?? type?.members;
    if (!members) return;
    const field = k => members.find(m => name(m.key) === k)?.typeAnnotation?.typeAnnotation;
    const state = field(getter.property);
    const arg = field(setter.property)?.parameters?.[0]?.typeAnnotation?.typeAnnotation;
    if (!state?.typeName || !arg?.typeName) return;
    return name(state.typeName) === name(arg.typeName);
  }
  searchForm(form,op,query,nodes) {
    const getters = props(local(query)).filter(p => member(p.value) && linked(op,'query',name(p.key)));
    for (const read of getters) {
      const getter = binding(read.value.object);
      if (!getter) continue;
      const controls = new Set();
      for (const call of walk(form.submit.body)) {
        if (call.type !== 'CallExpression' || !name(call.callee)) continue;
        const set = binding(local(call.callee));
        const matches = this.querySetter(getter,set);
        if (matches === false) continue;
        const next = local(call.arguments[0]);
        if (matches === undefined) {
          if (props(next).some(p => name(p.key) === key(read.value))) block(call,'unresolved query setter');
          continue;
        }
        if (next?.type !== 'ObjectExpression') { block(call,'unresolved query form submission'); continue; }
        for (const p of props(next)) {
          const k = name(p.key);
          const refs = [...walk(p.value)].filter(n => member(n) && (binding(n.object)?.fn === form.submit ||
            binding(binding(n.object)?.init?.arguments?.[0])?.fn === form.submit));
          const control = props(local(query)).find(field => member(field.value) && key(field.value) === k &&
            sameBinding(field.value.object,read.value.object) && op.controls.includes(name(field.key)));
          if (control) {
            for (const ref of refs) controls.add(key(ref));
            continue;
          }
          if (!refs.length && k !== key(read.value)) continue;
          compareField(op,op.inputs.query,k,p,'web query submit');
          for (const ref of refs) {
            if (!key(ref)) block(ref,'dynamic query form value');
            else compareField(op,op.inputs.query,key(ref),ref,'web query value');
          }
        }
        this.webForm(form,op,nodes,'query',controls);
        return;
      }
    }
  }
  nativeControls(op,roots,group,changes) {
    for (const {value,change} of this.controls) {
      if (!roots.has(binding(value.object)?.id)) continue;
      const k = key(value);
      if (!k) { block(value,'dynamic native input'); continue; }
      if (group === 'query' && op.controls.includes(k)) continue;
      const stage = group === 'body' ? 'rn input' : 'rn query input';
      const edge = compareField(op,op.inputs[group],k,value,stage) ?? linked(op,group,k);
      for (const p of walk(change)) if (p.type === 'ObjectProperty') {
        if (p.computed && !literal(p.key)) { block(p,'dynamic native change'); continue; }
        const retained = changes?.get(p);
        if (retained) retained.control = change;
        const target = name(p.key);
        compareField(op,op.inputs[group],target,p,`${stage} change`,edge);
        if (target !== k && Object.hasOwn(op.inputs[group],target)) issue(op,`${stage} change value`,k,target,p,edge);
      }
    }
  }
  nativeFilters(op,query,nodes,calls) {
    const state = binding(query);
    for (const n of nodes) if (member(n) && sameBinding(n.object,query)) {
      if (!key(n)) block(n,'dynamic native filter');
      else if (!op.controls.includes(key(n))) compareField(op,op.inputs.query,key(n),n,'rn query state');
    }
    for (const call of calls) {
      const setter = binding(call.callee);
      if (setter?.init !== state.init || setter.index !== 1) continue;
      const validate = local(call.arguments[0]);
      if (validate?.type !== 'CallExpression') continue;
      const parsed = this.validation(validate);
      if (!parsed) { block(validate,'unresolved native filter schema'); continue; }
      const draft = binding(parsed.input);
      if (draft?.id) this.nativeControls(op,new Set([draft.id]),'query');
      let schema = parsed.schema;
      while (schema?.type === 'CallExpression' && key(schema.callee) !== 'object') schema = schema.callee.object;
      if (!schema?.arguments?.[0]) { block(validate,'unresolved native filter fields'); continue; }
      for (const field of props(schema.arguments[0])) if (!op.controls.includes(name(field.key)))
        compareField(op,op.inputs.query,name(field.key),field,'rn query schema');
    }
  }
}

// View expressions need lexical bindings, not a global map of variable names.
// Trace only values reachable from an accepted operation, a loader or its cache.
class ViewTrace {
  constructor(program,loads) {
    this.program = program;
    this.loads = loads;
    this.active = new Set();
  }
  bind(pattern, value, scope, display = true) {
    if (!pattern || !value || value === unknown) return;
    if (listPattern(pattern,value)) return;
    if (pattern.type === 'Identifier') scope.set(pattern,value);
    else if (pattern.type === 'AssignmentPattern') this.bind(pattern.left,value,scope,display);
    else for (const p of props(pattern)) {
      if (p.type === 'RestElement') this.bind(p.argument,value,scope,display);
      else {
        const k = p.computed ? literal(p.key) : name(p.key);
        const item = this.program.member(value,k,p,display);
        if (item.kind === 'read' && item.edge && name(p.value) && name(p.value) !== k)
          issue(item.op,`${this.program.kind} response destructure`,k,name(p.value),p,item.edge);
        this.bind(p.value,item,scope,display);
      }
    }
  }
  scan(fn, outer, args = []) {
    if (!func(fn)) return unknown;
    if (this.active.has(fn)) { block(fn,'cyclic view projection'); return unknown; }
    this.active.add(fn);
    const scope = new Map(outer);
    fn.params.forEach((p,i) => this.bind(p,args[i],scope));
    const memo = new Map();
    const value = n => {
      if (!n) return unknown;
      if (memo.has(n)) return memo.get(n);
      memo.set(n,unknown);
      const result = this.expression(unwrap(n),scope,value);
      memo.set(n,result);
      return result;
    };
    for (const n of walk(fn.body)) {
      if (n.type === 'VariableDeclarator') this.bind(n.id,value(n.init),scope,false);
      if (n.type === 'AssignmentExpression' && ['ArrayPattern','ObjectPattern'].includes(n.left.type))
        this.bind(n.left,value(n.right),scope,false);
      if (n.type === 'ForOfStatement' && linkedList(value(n.right))) block(n.right,'unresolved list iteration');
      if (member(n) || ['CallExpression','OptionalCallExpression','NewExpression'].includes(n.type)) value(n);
      if (n.type !== 'JSXOpeningElement') continue;
      const component = this.program.resolve(n.name);
      if (!func(component)) continue;
      const params = obj();
      for (const attr of n.attributes) {
        const item = value(attr.value?.expression);
        if (this.linked(item)) put(params,name(attr.name),item,attr);
      }
      if (params.fields.size) this.scan(component,scope,[params]);
    }
    const returns = fn.body.type === 'BlockStatement'
      ? [...walk(fn.body,false)].filter(n => n.type === 'ReturnStatement').map(n => value(n.argument))
      : [value(fn.body)];
    this.active.delete(fn);
    return returns.filter(v => v !== unknown).reduce((a,b) => join(a,b,fn),undefined) ?? unknown;
  }
  linked(value) {
    return value?.fields || ['packet','result','row','list','metadata','queryResult'].includes(value?.kind);
  }
  selected(targets, site) {
    const matches = targets.filter(({guard,truth}) => {
      if (!guard) return true;
      for (let child = site, p = parents.get(site); p; child = p,p = parents.get(p)) {
        if (!['IfStatement','ConditionalExpression'].includes(p.type)) continue;
        const arm = guardFor(p.test,p.consequent === child);
        if (sameBinding(guard,arm.guard)) return arm.truth === truth;
      }
      return true;
    });
    return matches.map(({op}) => this.program.responses.get(op)).reduce((a,b) => join(a,b,site),undefined) ?? unknown;
  }
  expression(n,scope,value) {
    if (!n) return unknown;
    if (this.loads.has(n)) return this.loads.get(n) ?? unknown;
    if (n.type === 'Identifier') {
      const ref = binding(n);
      const item = scope.get(ref?.id);
      if (item?.kind === 'dispatch') return this.selected(item.targets,n);
      return item ?? unknown;
    }
    if (n.type === 'AwaitExpression') return value(n.argument);
    if (n.type === 'ArrayExpression') return arrayValue(n,value,false);
    if (n.type === 'ObjectExpression') {
      for (const part of n.properties) if (part.type === 'SpreadElement') {
        const spread = value(part.argument);
        if (n.properties.length === 1 && linkedRow(spread)) return spread;
        if (linkedList(spread) || linkedRow(spread)) block(part,'unresolved row spread');
      }
      return unknown;
    }
    if (n.type === 'SpreadElement') {
      if (linkedList(value(n.argument))) block(n,'unresolved list spread');
      return unknown;
    }
    if (n.type === 'NewExpression') { listArgument(n,n.arguments.map(value)); return unknown; }
    if (member(n)) {
      const base = value(n.object);
      if (base.kind === 'opaque') { block(base.node,'unresolved view projection'); return unknown; }
      if (base.kind === 'list' && n.computed && n.property.type === 'NumericLiteral')
        return base.row ?? {kind:'row',op:base.op};
      return this.program.member(base,key(n),n,true);
    }
    if (n.type === 'LogicalExpression' || n.type === 'ConditionalExpression') {
      const left = value(n.left ?? n.consequent), right = value(n.right ?? n.alternate);
      if (left === unknown || n.operator === '&&') return right;
      return right === unknown ? left : join(left,right,n);
    }
    if (n.type !== 'CallExpression' && n.type !== 'OptionalCallExpression') return unknown;
    const call = key(n.callee);
    if (call === 'setQueriesData' || call === 'setQueryData') {
      const query = local(prop(n.arguments[0],'queryKey') ?? n.arguments[0]);
      const op = key(query?.callee) === 'queryKey' && this.program.registrations.get(this.program.resolve(query.arguments[0]));
      if (op) this.scan(this.program.resolve(local(n.arguments[1])),scope,[this.program.responses.get(op)]);
      return unknown;
    }
    const from = call === 'from' && name(n.callee.object) === 'Array';
    const base = value(from ? n.arguments[0] : n.callee.object);
    if (base.kind === 'list' && (from || listMethods.has(call))) {
      const item = base.row ?? {kind:'row',op:base.op};
      const arg = n.arguments[from ? 1 : 0];
      if (call === 'slice' || !arg && ['sort','toSorted','from'].includes(call)) return base;
      const callback = this.program.resolve(local(arg));
      if (!func(callback)) { block(n,'unresolved view callback'); return unknown; }
      const row = this.scan(callback,scope,['sort','toSorted'].includes(call) ? [item,item] : [item]);
      if (call === 'map' || from) return {kind:'list',op:base.op,row};
      return call === 'find' ? item : call === 'some' ? unknown : base;
    }
    if (linkedList(base)) { block(n,'unresolved list consumer'); return unknown; }
    const args = n.arguments.map(a => value(a));
    if (args.some(v => this.linked(v) || linkedList(v))) {
      const helper = this.program.resolve(local(n.callee));
      if (func(helper)) {
        if (linkedRow(args[0])) this.program.draftSources.delete(n);
        return this.scan(helper,scope,args);
      }
      if (listArgument(n,args)) return unknown;
      if (args.some(linkedRow)) return opaque(n);
    }
    return unknown;
  }
}
for (const [kind, files] of entries(sources)) {
  const program = new Program(files, kind);
  if (!program.units.size) continue;
  for (const op of operations) {
    program.op = op;
    program[kind](op);
  }
  program.views();
}
process.stdout.write(JSON.stringify({findings, blocked}));

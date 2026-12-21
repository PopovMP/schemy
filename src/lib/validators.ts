// Type validators shared by the built-in libraries.

function requireString(form: string, value: SchemeValue): string {
  if (typeof value !== 'string') throw typeError(form, 'string', value)

  return value
}

function requireChar(form: string, value: SchemeValue): SchemeChar {
  if (!isChar(value)) throw typeError(form, 'char', value)

  return value
}

function requireInteger(form: string, value: SchemeValue): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) throw typeError(form, 'integer', value)

  return value
}

function requireVector(form: string, value: SchemeValue): SchemeVector {
  if (!isVector(value)) throw typeError(form, 'vector', value)

  return value
}

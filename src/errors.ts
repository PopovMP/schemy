// Shared error-message formatting so the interpreter and every library report
// arity and type mismatches in the same shape.

function formatArgumentCount(count: number): string {
  return count === 1 ? '1 argument' : `${count} arguments`
}

function truncateValue(value: SchemeValue): string {
  const maxLength: number = 25
  const text: string = Printer.display(value)

  return text.length > maxLength ? text.substring(0, maxLength) + '...' : text
}

function typeError(form: string, expected: string, value: SchemeValue): string {
  return `Error: '${form}' requires ${expected}. Given: ${typeName(value)} ${truncateValue(value)}`
}

function arityError(form: string, message: string, count: number): string {
  return `Error: '${form}' ${message}. Given: ${formatArgumentCount(count)}`
}

export function isStringError(data, name = "data") {
  if (typeof data !== "string") return new Error(`${name} not a string`);
  if (data.length === 0) return new Error(`${name} is empty`);
  return null;
}

export function isNumberError(data, name = "data") {
  if (isNaN(data)) return new Error(`${name} is not a number`);
  return null;
}

export function isPositiveNumberError(data, name = "data") {
  if (isNaN(data)) return new Error(`${name} is not a number`);
  if (data < 0) return new Error(`${name} is negative`);
  return null;
}

export function isNegativeNumberError(data, name = "data") {
  if (isNaN(data)) return new Error(`${name} is not a number`);
  if (data >= 0) return new Error(`${name} is positive`);
  return null;
}

export function isArrayError(data, name = "data") {
  if (!Array.isArray(data)) return new Error(`${name} is not an array`);
  return null;
}

export function isArrayEmptyError(data, name = "data") {
  const arrayError = isArrayError(data);
  if (arrayError) return arrayError;
  if (!data.length) return new Error(`${name} is empty`);
  return null;
}

export function isBooleanError(data, name = "data") {
  if (typeof data !== "boolean") return new Error(`${name} is not a boolean`);
  return null;
}

export function isNullError(data, name = "data") {
  if (data === null || data === undefined)
    return new Error(`${name} is null or undefined`);
  return null;
}

export enum ErrorEnum {
    General = "General",
    Prohibited = "Prohibited",
    NotFound = "Not found",
    BadRequest = "Bad request",
}

export function newError(type: ErrorEnum) {
    return new Error(type);
}

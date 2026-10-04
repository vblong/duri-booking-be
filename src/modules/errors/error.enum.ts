export enum ErrorEnum {
    General = "General",
    Prohibited = "Prohibited",
    NotFound = "Not found",
    BadRequest = "Bad request",
    Unauthenticated = "Unauthenticated",
}

export function newError(type: ErrorEnum) {
    return new Error(type);
}

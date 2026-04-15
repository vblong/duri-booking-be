export enum ErrorEnum {
    General = "General",
    Prohibited = "Prohibited",
    NotFound = "Not found",
}

export function newError(type: ErrorEnum) {
    return new Error(type);
}

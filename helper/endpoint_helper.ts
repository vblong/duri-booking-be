import { StatusError } from "../src/modules/errors/status-error.js";

export function endpointBoolean(res: any, result = false) {
  if (result) return endpointSuccess(res);
  return endpointBadRequest(res);
}

export function endpointSuccess(res: any, message = "success") {
  return res.status(200).json({ message: message });
}
export function endpointBadRequest(res: any, message = "bad request") {
  return res.status(400).json({ message: message });
}

export function endpointError(
  res: any,
  error: Error | null,
  message = "An error has occured",
) {
  if (error) return res.status(500).json({ message: error.message });
  return res.status(500).json({ message: message });
}

// Answers a StatusError with its own status (400 bad input, 404, ...), anything else as 500
export function endpointStatusError(res: any, error: Error | null) {
  if (error instanceof StatusError)
    return res.status(error.status).json({ message: error.message });
  return endpointError(res, error);
}

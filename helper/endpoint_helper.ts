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

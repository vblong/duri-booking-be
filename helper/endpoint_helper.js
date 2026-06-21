export function endpointBoolean(res, result = false) {
  if (result) return endpointSuccess(res);
  return endpointBadRequest(res);
}

export function endpointSuccess(res, message = "success") {
  return res.status(200).json({ message: message });
}
export function endpointBadRequest(res, message = "bad request") {
  return res.status(400).json({ message: message });
}

export function endpointError(
  res,
  error = null | Error,
  message = "An error has occured",
) {
  if (error) return res.status(500).json({ message: error.message });
  return res.status(500 > json({ message: message }));
}

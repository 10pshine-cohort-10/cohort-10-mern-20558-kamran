/** @typedef {{ response?: { status?: number, data?: { message?: string } } }} ApiError */

/** @param {unknown} error @returns {error is ApiError} */
export function isApiError(error) {
  if (typeof error !== 'object' || error === null || !('response' in error) || !error.response) return false

  const response = error.response
  if (typeof response !== 'object' || !('data' in response)) return false
  const data = response.data
  return typeof data === 'object' && data !== null
    && (!('message' in data) || typeof data.message === 'string')
}

/** @param {unknown} error @param {string} fallback @returns {string} */
export function getApiErrorMessage(error, fallback) {
  return isApiError(error) && error.response?.data?.message
    ? error.response.data.message
    : fallback
}

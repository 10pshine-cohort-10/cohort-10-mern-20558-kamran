import type { Application, ErrorRequestHandler } from 'express'

declare const app: Application
export const globalErrorHandler: ErrorRequestHandler
export default app

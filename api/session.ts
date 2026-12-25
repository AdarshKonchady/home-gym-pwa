import { handle } from '../server/handler.js'

export const GET = (req: Request) => handle('session', req)
export const POST = (req: Request) => handle('session', req)

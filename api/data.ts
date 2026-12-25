import { handle } from '../server/handler.js'

export const GET = (req: Request) => handle('data', req)
export const POST = (req: Request) => handle('data', req)

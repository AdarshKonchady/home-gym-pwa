import { handle } from '../server/handler.js'

export const GET = (req: Request) => handle('logout', req)
export const POST = (req: Request) => handle('logout', req)

import { handle } from '../server/handler.js'

export const GET = (req: Request) => handle('op', req)
export const POST = (req: Request) => handle('op', req)

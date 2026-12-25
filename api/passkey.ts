import { handle } from '../server/handler.js'

export const GET = (req: Request) => handle('passkey', req)
export const POST = (req: Request) => handle('passkey', req)

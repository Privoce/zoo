import { createZoo, publicOrigin } from '../src/server.js'

export default createZoo({ base: publicOrigin, hosted: true }).app

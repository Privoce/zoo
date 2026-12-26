import { productionInbox } from '../src/inbox.js'
import { createZoo, publicOrigin } from '../src/server.js'

export default createZoo({ base: publicOrigin, hosted: true, inbox: productionInbox() }).app

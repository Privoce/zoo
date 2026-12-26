import { productionInbox } from '../src/inbox.js'
import { reviewEndpoint } from '../src/review.js'

export default reviewEndpoint(productionInbox())

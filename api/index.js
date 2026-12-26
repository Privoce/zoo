import { get, head, put } from '@vercel/blob'
import { createSnapshotHandler } from '../src/snapshot.js'

// The SDK retries transport failures internally. A lost PUT response followed
// by a retry can look like a competing write and replay the original action.
// Leave retries to the snapshot handler's explicit precondition checks.
process.env.VERCEL_BLOB_RETRIES ??= '0'

export default createSnapshotHandler({ get, head, put })

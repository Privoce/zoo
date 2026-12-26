import { cpSync, copyFileSync, rmSync, writeFileSync } from 'node:fs'
import { loadCreators } from '../src/creators.js'

const creators = loadCreators()
rmSync('dist', { recursive: true, force: true })
cpSync('public', 'dist', { recursive: true })
writeFileSync('dist/creators.json', JSON.stringify(creators))
copyFileSync('node_modules/p5/lib/p5.min.js', 'dist/p5.min.js')

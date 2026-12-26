import { cpSync, copyFileSync, rmSync } from 'node:fs'
import './verify-animals.mjs'

rmSync('dist', { recursive: true, force: true })
cpSync('public', 'dist', { recursive: true })
copyFileSync('node_modules/p5/lib/p5.min.js', 'dist/p5.min.js')

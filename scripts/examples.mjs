import { writeFileSync, mkdirSync } from 'node:fs'
import { sketch } from '../src/game.js'
import { species } from '../public/animals.js'

const pet = (name, s) => ({ name, species: s, color: species[s][1], level: 1 })
const solo = pet('栗子', 'capybara')
const destination = new URL('../examples/', import.meta.url)
mkdirSync(destination, { recursive: true })
writeFileSync(new URL('sketch.js', destination), sketch([solo]))
writeFileSync(new URL('duet.js', destination), sketch([solo, pet('桃桃', 'flamingo')]))

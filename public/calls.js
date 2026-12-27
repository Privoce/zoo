// Each syllable glides between pitches in Hz. The timing follows an animal's
// call, with a softer range for the high whistles and trumpets.
const note = (start, duration, pitch, level = 1) => ({ start, duration, pitch, level })
const calls = {
  cat: [note(0, 0.49, [362, 405, 577, 616, 569, 510, 416, 359, 335])],
  dog: [note(0, 0.19, [245, 391, 271, 184, 155]), note(0.23, 0.2, [232, 332, 225, 153, 140], 0.72)],
  capybara: [note(0, 0.16, [690, 1030, 825], 0.65), note(0.23, 0.18, [785, 938, 621], 0.52)],
  frog: [note(0, 0.17, [148, 227, 178]), note(0.18, 0.21, [190, 146, 104], 0.84)],
  rabbit: [note(0, 0.1, [635, 745, 676], 0.5), note(0.15, 0.15, [720, 877, 740], 0.54)],
  flamingo: [note(0, 0.12, [326, 426, 353], 0.74), note(0.14, 0.26, [292, 423, 397, 283], 0.81)],
  fox: [note(0, 0.15, [495, 790, 570], 0.73), note(0.17, 0.2, [580, 753, 505], 0.6)],
  panda: [note(0, 0.5, [165, 227, 252, 255, 248, 185])],
  deer: [note(0, 0.5, [492, 587, 618, 614, 586, 538], 0.7)],
  orangutan: [note(0, 0.19, [217, 291, 223]), note(0.26, 0.24, [149, 203, 156], 0.86)],
  penguin: [note(0, 0.32, [378, 542, 551, 504, 381, 267], 0.78)],
  axolotl: [note(0, 0.14, [187, 276, 551]), note(0.18, 0.15, [294, 489, 740], 0.7)],
  elephant: [note(0, 0.52, [347, 454, 614, 648, 649, 578, 405], 0.74)],
}

const rate = 24000
const tau = Math.PI * 2
const buffers = new Map()

// Render once per species. Keeping phase continuous between control points
// turns the old individual beeps into one rounded, vowel-like sound.
export function animalVoice(audio, species) {
  if (!Object.hasOwn(calls, species)) return
  if (buffers.has(species)) return buffers.get(species)
  const notes = calls[species]
  const last = notes.at(-1)
  const buffer = audio.createBuffer(1, Math.round((last.start + last.duration) * rate), rate)
  const samples = buffer.getChannelData(0)
  const bleat = species === 'panda' || species === 'deer'
  const reed = species === 'flamingo' || species === 'penguin' || species === 'elephant'
  const attack = species === 'cat' ? 0.34 : 0.18
  for (const { start, duration, pitch, level } of notes) {
    const offset = Math.round(start * rate)
    const length = Math.round(duration * rate)
    let phase = 0
    for (let i = 0; i < length; i++) {
      const t = i / (length - 1)
      const step = t * (pitch.length - 1)
      const k = Math.min(Math.floor(step), pitch.length - 2)
      const u = step - k
      let hz = pitch[k] + (pitch[k + 1] - pitch[k]) * u * u * (3 - 2 * u)
      const open = Math.sin(Math.PI * t)
      const wobble = Math.sin((tau * 6 * i) / rate)
      hz *= 1 + wobble * open * (bleat ? 0.026 : 0.005)
      phase += (tau * hz) / rate
      // Move the meow's emphasis from a bright "ee" to a rounded "ow".
      const second = species === 'cat' ? 0.5 * open * t : reed ? 0.34 : 0.12
      const third =
        species === 'cat' ? 0.52 * open * (1 - t) : species === 'dog' || species === 'frog' ? 0.3 : 0.07
      const tone = Math.sin(phase) + second * Math.sin(2 * phase) + third * Math.sin(3 * phase)
      const pulse = species === 'frog' ? 0.78 + 0.22 * Math.cos((tau * 27 * i) / rate) : 1
      // The old chirp's quick attack and soft decay, with room for the meow to open up.
      const envelope =
        t < attack
          ? Math.sin(((Math.PI / 2) * t) / attack)
          : Math.cos(((Math.PI / 2) * (t - attack)) / (1 - attack)) ** 2
      samples[offset + i] = 0.68 * level * envelope * pulse * tone
    }
  }
  buffers.set(species, buffer)
  return buffer
}

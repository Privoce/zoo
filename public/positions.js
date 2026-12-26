// The first six are the original desktop anchors. Extra slots fill the gaps
// without shifting anybody already in the park when another animal arrives.
const positions = [
  [0.495, 0.51],
  [0.167, 0.38],
  [0.325, 0.757],
  [0.785, 0.323],
  [0.772, 0.764],
  [0.399, 0.159],
  [0.655, 0.56],
  [0.126, 0.662],
  [0.886, 0.54],
  [0.605, 0.154],
  [0.316, 0.472],
  [0.542, 0.829],
  [0.172, 0.138],
  [0.87, 0.131],
  [0.092, 0.882],
  [0.918, 0.867],
  [0.448, 0.334],
  [0.613, 0.346],
  [0.278, 0.267],
  [0.26, 0.612],
  [0.46, 0.679],
  [0.695, 0.895],
  [0.918, 0.363],
  [0.086, 0.523],
]

export function initialPosition(slot) {
  return [...positions[slot % positions.length]]
}

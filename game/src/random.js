// A small seeded random source (xorshift32 with a splitmix-style seed scramble): the same
// seed gives the same route, which is what makes the screenshot scenes repeatable. The
// generator keeps its state in a closure and hands out numbers in [0, 1).

export function createRandom(seed) {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  if (state === 0) state = 0x2545f491;
  return function random() {
    state ^= (state << 13) >>> 0;
    state ^= state >>> 17;
    state ^= (state << 5) >>> 0;
    state >>>= 0;
    return state / 4294967296;
  };
}

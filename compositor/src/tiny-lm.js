const DIMENSIONS = 12;
const MAX_VOCABULARY = 96;

export function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) || []).filter((token) => token.length > 1);
}

export function createTinyLanguageModel(documents) {
  const sequences = documents.map((document) => tokenize(document.text)).filter((tokens) => tokens.length > 1);
  const frequencies = new Map();
  sequences.flat().forEach((token) => frequencies.set(token, (frequencies.get(token) || 0) + 1));
  const vocabulary = ["<unk>", ...Array.from(frequencies.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_VOCABULARY - 1)
    .map(([token]) => token)];
  const tokenToId = new Map(vocabulary.map((token, index) => [token, index]));
  const inputWeights = vocabulary.map((_, row) =>
    Array.from({ length: DIMENSIONS }, (__, column) => Math.sin((row + 1) * (column + 2) * 0.173) * 0.08));
  const outputWeights = vocabulary.map((_, row) =>
    Array.from({ length: DIMENSIONS }, (__, column) => Math.cos((row + 2) * (column + 1) * 0.119) * 0.04));
  let epochs = 0;
  let updates = 0;
  let latestLoss = null;

  function idFor(token) {
    return tokenToId.get(token) ?? 0;
  }

  function trainEpoch(learningRate = 0.08) {
    if (!Number.isFinite(learningRate) || learningRate <= 0 || learningRate > 1) {
      throw new RangeError("Learning rate must be greater than 0 and at most 1.");
    }
    let totalLoss = 0;
    let pairs = 0;
    for (const sequence of sequences) {
      for (let index = 0; index < sequence.length - 1; index += 1) {
        const inputId = idFor(sequence[index]);
        const targetId = idFor(sequence[index + 1]);
        const input = inputWeights[inputId];
        const logits = outputWeights.map((output) =>
          output.reduce((sum, weight, dimension) => sum + weight * input[dimension], 0));
        const maximum = Math.max(...logits);
        const probabilities = logits.map((logit) => Math.exp(logit - maximum));
        const normalizer = probabilities.reduce((sum, probability) => sum + probability, 0);
        for (let tokenId = 0; tokenId < probabilities.length; tokenId += 1) {
          probabilities[tokenId] /= normalizer;
        }
        totalLoss -= Math.log(Math.max(probabilities[targetId], 1e-12));
        const inputGradient = new Array(DIMENSIONS).fill(0);
        for (let tokenId = 0; tokenId < vocabulary.length; tokenId += 1) {
          const error = probabilities[tokenId] - (tokenId === targetId ? 1 : 0);
          const oldOutput = outputWeights[tokenId].slice();
          for (let dimension = 0; dimension < DIMENSIONS; dimension += 1) {
            inputGradient[dimension] += error * oldOutput[dimension];
            outputWeights[tokenId][dimension] -= learningRate * error * input[dimension];
          }
        }
        for (let dimension = 0; dimension < DIMENSIONS; dimension += 1) {
          inputWeights[inputId][dimension] -= learningRate * inputGradient[dimension];
        }
        pairs += 1;
      }
    }
    if (!pairs || !Number.isFinite(totalLoss)) throw new Error("Tiny language-model training produced no finite updates.");
    epochs += 1;
    updates += pairs;
    latestLoss = totalLoss / pairs;
    return { epoch: epochs, updates, pairs, loss: latestLoss, learningRate };
  }

  function vectorFor(text) {
    const ids = tokenize(text).map(idFor).filter((id) => id !== 0);
    if (!ids.length) return new Array(DIMENSIONS).fill(0);
    return inputWeights[ids.reduce((sum, id) => sum + id, 0) % vocabulary.length]
      .map((_, dimension) => ids.reduce((sum, id) => sum + inputWeights[id][dimension], 0) / ids.length);
  }

  function predictNext(text) {
    const tokens = tokenize(text);
    const id = tokens.length ? idFor(tokens[tokens.length - 1]) : 0;
    const input = inputWeights[id];
    const ranked = outputWeights.map((output, tokenId) => ({
      token: vocabulary[tokenId],
      score: output.reduce((sum, weight, dimension) => sum + weight * input[dimension], 0)
    })).sort((a, b) => b.score - a.score);
    return { contextToken: vocabulary[id], candidates: ranked.slice(0, 5), trainedEpochs: epochs };
  }

  function snapshot() {
    const words = vocabulary.slice(0, 18);
    return {
      dimensions: DIMENSIONS,
      vocabularySize: vocabulary.length,
      epochs,
      updates,
      loss: latestLoss,
      rows: words.map((token) => ({
        token,
        weights: inputWeights[tokenToId.get(token)].slice(0, 8).map((weight) => Number(weight.toFixed(5)))
      }))
    };
  }

  return { trainEpoch, vectorFor, predictNext, snapshot, tokenize };
}

export function cosineSimilarity(left, right) {
  if (left.length !== right.length) throw new RangeError("Vector dimensions must match.");
  const dot = left.reduce((sum, value, index) => sum + value * right[index], 0);
  const leftNorm = Math.sqrt(left.reduce((sum, value) => sum + value * value, 0));
  const rightNorm = Math.sqrt(right.reduce((sum, value) => sum + value * value, 0));
  if (!leftNorm || !rightNorm) return 0;
  return dot / (leftNorm * rightNorm);
}
